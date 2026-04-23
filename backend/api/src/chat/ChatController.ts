import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import { IsBoolean, IsOptional, IsString, IsUUID, MinLength } from "class-validator";
import * as http from "http";
import * as https from "https";
import { Inject } from "@nestjs/common";
import type Redis from "ioredis";
import { URL } from "url";
import { ulid } from "ulid";

import { AiBackendService } from "../ai-backend/AiBackendService";
import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { PrismaService } from "../common/libs/prisma/PrismaService";
import { REDIS } from "../common/redis/RedisModule";

class ThreadCreateDto {
  @IsOptional() @IsString() title?: string | null;
}

class MessageCreateDto {
  @IsUUID() thread_id!: string;
  @IsString() @MinLength(1) text!: string;
  @IsOptional() @IsString() idempotency_key?: string | null;
}

class PendingCommitConfirmDto {
  @IsString() token!: string;
  @IsBoolean() accept!: boolean;
}

class HitlResumeDto {
  @IsUUID() thread_id!: string;
  /** Passed to LangGraph Command(resume=…) — boolean for confirm-before-research. */
  @IsBoolean() resume!: boolean;
}

@Controller("chat")
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiBackendService,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly config: ConfigService,
  ) {}

  @Get("threads")
  async listThreads(@CurrentUser() user: AuthUser) {
    const threads = await this.prisma.chatThread.findMany({
      where: { user_id: user.id, channel: "web" },
      orderBy: [{ last_message_at: "desc" }, { created_at: "desc" }],
      include: {
        messages: { orderBy: { created_at: "desc" }, take: 1 },
      },
    });
    return threads.map((t) => ({
      thread_id: t.id,
      title: t.title,
      last_message_at: t.last_message_at ? t.last_message_at.toISOString() : null,
      preview: t.messages[0]?.content?.slice(0, 140) ?? null,
    }));
  }

  @Post("threads")
  async createThread(@CurrentUser() user: AuthUser, @Body() body: ThreadCreateDto) {
    const t = await this.prisma.chatThread.create({
      data: {
        user_id: user.id,
        channel: "web",
        title: body.title?.trim() || null,
      },
    });
    return { thread_id: t.id };
  }

  @Get("threads/:threadId/messages")
  async listMessages(
    @CurrentUser() user: AuthUser,
    @Param("threadId") threadId: string,
  ) {
    const thread = await this.prisma.chatThread.findFirst({
      where: { id: threadId, user_id: user.id },
    });
    if (!thread) throw new NotFoundException("Thread not found");
    const rows = await this.prisma.chatMessage.findMany({
      where: { thread_id: threadId, user_id: user.id },
      orderBy: { created_at: "asc" },
    });
    return rows.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      created_at: m.created_at.toISOString(),
      agent_run_id: m.agent_run_id,
    }));
  }

  @Post("messages")
  async postMessage(@CurrentUser() user: AuthUser, @Body() body: MessageCreateDto) {
    const thread = await this.prisma.chatThread.findFirst({
      where: { id: body.thread_id, user_id: user.id },
    });
    if (!thread) throw new NotFoundException("Thread not found");

    if (body.idempotency_key) {
      const cacheKey = `idem:chat:${user.id}:${body.idempotency_key}`;
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as { message_id: string; run_id: string };
        return {
          message_id: parsed.message_id,
          run_id: parsed.run_id,
          stream_url: `/chat/stream?run_id=${encodeURIComponent(parsed.run_id)}`,
        };
      }
    }

    const msg = await this.prisma.chatMessage.create({
      data: {
        thread_id: body.thread_id,
        user_id: user.id,
        role: "user",
        content: body.text,
        channel: "web",
      },
    });
    await this.prisma.chatThread.update({
      where: { id: body.thread_id },
      data: { last_message_at: new Date() },
    });

    const runId = ulid();
    await this.ai.invoke({
      user_id: user.id,
      thread_id: body.thread_id,
      text: body.text,
      channel: "web",
      run_id: runId,
    });

    const out = {
      message_id: msg.id,
      run_id: runId,
      stream_url: `/chat/stream?run_id=${encodeURIComponent(runId)}`,
    };
    if (body.idempotency_key) {
      await this.redis.set(
        `idem:chat:${user.id}:${body.idempotency_key}`,
        JSON.stringify({ message_id: msg.id, run_id: runId }),
        "EX",
        3600,
      );
    }
    return out;
  }

  @Post("resume")
  async resumeHitl(@CurrentUser() user: AuthUser, @Body() body: HitlResumeDto) {
    const thread = await this.prisma.chatThread.findFirst({
      where: { id: body.thread_id, user_id: user.id },
    });
    if (!thread) throw new NotFoundException("Thread not found");
    const runId = ulid();
    await this.ai.resume({
      user_id: user.id,
      thread_id: body.thread_id,
      channel: "web",
      run_id: runId,
      resume: body.resume,
    });
    return {
      run_id: runId,
      stream_url: `/chat/stream?run_id=${encodeURIComponent(runId)}`,
    };
  }

  @Post("commitments/confirm")
  async confirmPending(@CurrentUser() user: AuthUser, @Body() body: PendingCommitConfirmDto) {
    const key = `pc:${body.token}`;
    const raw = await this.redis.get(key);
    if (!raw) return { ok: true };
    let payload: { user_id?: string; title?: string };
    try {
      payload = JSON.parse(raw) as { user_id?: string; title?: string };
    } catch {
      await this.redis.del(key);
      return { ok: true };
    }
    if (String(payload.user_id) !== user.id) throw new ForbiddenException("Not allowed");
    if (body.accept) {
      await this.prisma.commitment.create({
        data: {
          user_id: user.id,
          title: String(payload.title ?? "Commitment").slice(0, 512),
          type: "personal",
          priority: "medium",
          status: "open",
        },
      });
    }
    await this.redis.del(key);
    return { ok: true };
  }

  @Get("stream")
  stream(
    @Query("run_id") runId: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): void {
    if (!runId?.trim()) throw new BadRequestException("run_id required");
    const backend = this.config.getOrThrow<string>("backendOrigin");
    const secret = this.config.get<string>("internalApiSecret") ?? "";
    const u = new URL("/internal/stream", backend);
    u.searchParams.set("run_id", runId);
    const headers: Record<string, string> = {};
    if (secret) headers["x-internal-secret"] = secret;
    const lid = req.headers["last-event-id"] ?? req.headers["Last-Event-ID"];
    if (lid) headers["Last-Event-ID"] = String(lid);
    const lib = u.protocol === "https:" ? https : http;
    const upstream = lib.request(
      u,
      { method: "GET", headers },
      (up) => {
        res.status(up.statusCode ?? 502);
        const hop = ["content-type", "cache-control", "connection", "x-accel-buffering"];
        for (const h of hop) {
          const v = up.headers[h];
          if (v) res.setHeader(h, v);
        }
        up.pipe(res);
        up.on("error", () => {
          if (!res.headersSent) res.status(502).end();
        });
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.status(502).end();
    });
    upstream.end();
  }
}
