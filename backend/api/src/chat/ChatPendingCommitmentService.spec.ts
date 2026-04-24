import { ForbiddenException } from "@nestjs/common";

import { ChatPendingCommitmentService } from "./ChatPendingCommitmentService";
import { ChatRepository } from "./ChatRepository";

describe("ChatPendingCommitmentService", () => {
  const repo = { createCommitmentOpen: jest.fn() };
  const redis = { get: jest.fn(), del: jest.fn() };

  beforeEach(() => jest.clearAllMocks());

  function svc() {
    return new ChatPendingCommitmentService(repo as unknown as ChatRepository, redis as never);
  }

  it("confirm returns ok when key missing", async () => {
    redis.get.mockResolvedValue(null);
    const out = await svc().confirm("u1", { token: "t", accept: true } as never);
    expect(out).toEqual({ ok: true });
  });

  it("confirm ignores invalid json", async () => {
    redis.get.mockResolvedValue("{");
    const out = await svc().confirm("u1", { token: "t", accept: false } as never);
    expect(out.ok).toBe(true);
    expect(redis.del).toHaveBeenCalled();
  });

  it("confirm rejects wrong user", async () => {
    redis.get.mockResolvedValue(JSON.stringify({ user_id: "other", title: "T" }));
    await expect(svc().confirm("u1", { token: "t", accept: true } as never)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("confirm accepts and creates commitment", async () => {
    redis.get.mockResolvedValue(JSON.stringify({ user_id: "u1", title: "Do it" }));
    await svc().confirm("u1", { token: "t", accept: true } as never);
    expect(repo.createCommitmentOpen).toHaveBeenCalledWith("u1", "Do it");
    expect(redis.del).toHaveBeenCalledWith("pc:t");
  });
});
