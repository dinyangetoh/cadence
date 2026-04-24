import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type Redis from "ioredis";
import { ulid } from "ulid";

import { AiBackendService } from "../ai-backend/AiBackendService";
import { REDIS } from "../common/redis/RedisModule";
import type { HitlResumeDto } from "./dto/HitlResumeDto";
import type { MessageCreateDto } from "./dto/MessageCreateDto";
import { ChatRepository } from "./ChatRepository";

@Injectable()
export class ChatRunService {
  constructor(
    private readonly repo: ChatRepository,
    private readonly ai: AiBackendService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async postMessage(userId: string, body: MessageCreateDto) {
    const thread = await this.repo.findThreadOwned(body.thread_id, userId);
    if (!thread) throw new NotFoundException("Thread not found");

    if (body.idempotency_key) {
      const cacheKey = `idem:chat:${userId}:${body.idempotency_key}`;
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

    const msg = await this.repo.createUserMessageAndTouchThread({
      thread_id: body.thread_id,
      user_id: userId,
      content: body.text,
    });

    const runId = ulid();
    await this.ai.invoke({
      user_id: userId,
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
        `idem:chat:${userId}:${body.idempotency_key}`,
        JSON.stringify({ message_id: msg.id, run_id: runId }),
        "EX",
        3600,
      );
    }
    return out;
  }

  async resumeHitl(userId: string, body: HitlResumeDto) {
    const thread = await this.repo.findThreadOwned(body.thread_id, userId);
    if (!thread) throw new NotFoundException("Thread not found");
    const runId = ulid();
    await this.ai.resume({
      user_id: userId,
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
}
