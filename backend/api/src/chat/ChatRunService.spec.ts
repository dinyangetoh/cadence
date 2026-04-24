import { NotFoundException } from "@nestjs/common";

import { AiBackendService } from "../ai-backend/AiBackendService";
import { ChatRunService } from "./ChatRunService";
import { ChatRepository } from "./ChatRepository";

describe("ChatRunService", () => {
  const repo = {
    findThreadOwned: jest.fn(),
    createUserMessageAndTouchThread: jest.fn(),
  };
  const ai = { invoke: jest.fn(), resume: jest.fn() };
  const redis = { get: jest.fn(), set: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    ai.invoke.mockResolvedValue({ run_id: "x" });
    ai.resume.mockResolvedValue({ run_id: "x" });
  });

  function svc() {
    return new ChatRunService(
      repo as unknown as ChatRepository,
      ai as unknown as AiBackendService,
      redis as never,
    );
  }

  it("postMessage throws when thread missing", async () => {
    repo.findThreadOwned.mockResolvedValue(null);
    await expect(
      svc().postMessage("u1", { thread_id: "t1", text: "hi" } as never),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("postMessage returns cached idempotency hit", async () => {
    repo.findThreadOwned.mockResolvedValue({ id: "t1" });
    redis.get.mockResolvedValue(JSON.stringify({ message_id: "m1", run_id: "r1" }));
    const out = await svc().postMessage("u1", {
      thread_id: "t1",
      text: "hi",
      idempotency_key: "k1",
    } as never);
    expect(out.message_id).toBe("m1");
    expect(out.run_id).toBe("r1");
    expect(ai.invoke).not.toHaveBeenCalled();
  });

  it("postMessage invokes ai and caches idempotency", async () => {
    repo.findThreadOwned.mockResolvedValue({ id: "t1" });
    redis.get.mockResolvedValue(null);
    repo.createUserMessageAndTouchThread.mockResolvedValue({ id: "msg1" });
    const out = await svc().postMessage("u1", {
      thread_id: "t1",
      text: "hi",
      idempotency_key: "k2",
    } as never);
    expect(out.message_id).toBe("msg1");
    expect(ai.invoke).toHaveBeenCalled();
    expect(redis.set).toHaveBeenCalled();
  });

  it("resumeHitl calls ai.resume", async () => {
    repo.findThreadOwned.mockResolvedValue({ id: "t1" });
    const out = await svc().resumeHitl("u1", { thread_id: "t1", resume: { ok: true } } as never);
    expect(out.stream_url).toContain("run_id=");
    expect(ai.resume).toHaveBeenCalled();
  });
});
