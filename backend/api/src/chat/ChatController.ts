import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { ChatPendingCommitmentService } from "./ChatPendingCommitmentService";
import { ChatRunService } from "./ChatRunService";
import { ChatSseProxyService } from "./ChatSseProxyService";
import { ChatThreadService } from "./ChatThreadService";
import { HitlResumeDto } from "./dto/HitlResumeDto";
import { MessageCreateDto } from "./dto/MessageCreateDto";
import { PendingCommitConfirmDto } from "./dto/PendingCommitConfirmDto";
import { ThreadCreateDto } from "./dto/ThreadCreateDto";

@Controller("chat")
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(
    private readonly threads: ChatThreadService,
    private readonly runs: ChatRunService,
    private readonly pendingCommitments: ChatPendingCommitmentService,
    private readonly sseProxy: ChatSseProxyService,
  ) {}

  @Get("threads")
  listThreads(@CurrentUser() user: AuthUser) {
    return this.threads.listThreads(user.id);
  }

  @Post("threads")
  createThread(@CurrentUser() user: AuthUser, @Body() body: ThreadCreateDto) {
    return this.threads.createThread(user.id, body.title ?? null);
  }

  @Get("threads/:threadId/messages")
  listMessages(@CurrentUser() user: AuthUser, @Param("threadId") threadId: string) {
    return this.threads.listMessages(user.id, threadId);
  }

  @Post("messages")
  postMessage(@CurrentUser() user: AuthUser, @Body() body: MessageCreateDto) {
    return this.runs.postMessage(user.id, body);
  }

  @Post("resume")
  resumeHitl(@CurrentUser() user: AuthUser, @Body() body: HitlResumeDto) {
    return this.runs.resumeHitl(user.id, body);
  }

  @Post("commitments/confirm")
  confirmPending(@CurrentUser() user: AuthUser, @Body() body: PendingCommitConfirmDto) {
    return this.pendingCommitments.confirm(user.id, body);
  }

  @Get("stream")
  stream(
    @Query("run_id") runId: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): void {
    this.sseProxy.proxyInternalStream(runId, req, res);
  }
}
