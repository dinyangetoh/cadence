import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import type Redis from "ioredis";

import { REDIS } from "../common/redis/RedisModule";
import type { PendingCommitConfirmDto } from "./dto/PendingCommitConfirmDto";
import { ChatRepository } from "./ChatRepository";

@Injectable()
export class ChatPendingCommitmentService {
  constructor(
    private readonly repo: ChatRepository,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async confirm(userId: string, body: PendingCommitConfirmDto) {
    const key = `pc:${body.token}`;
    const raw = await this.redis.get(key);
    if (!raw) return { ok: true as const };
    let payload: { user_id?: string; title?: string };
    try {
      payload = JSON.parse(raw) as { user_id?: string; title?: string };
    } catch {
      await this.redis.del(key);
      return { ok: true as const };
    }
    if (String(payload.user_id) !== userId) throw new ForbiddenException("Not allowed");
    if (body.accept) {
      await this.repo.createCommitmentOpen(
        userId,
        String(payload.title ?? "Commitment").slice(0, 512),
      );
    }
    await this.redis.del(key);
    return { ok: true as const };
  }
}
