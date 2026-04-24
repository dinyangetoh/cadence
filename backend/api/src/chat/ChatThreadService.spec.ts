import { NotFoundException } from "@nestjs/common";

import { ChatThreadService } from "./ChatThreadService";
import { ChatRepository } from "./ChatRepository";

describe("ChatThreadService", () => {
  const repo = {
    findThreadsForUserWeb: jest.fn(),
    createThreadWeb: jest.fn(),
    findThreadOwned: jest.fn(),
    findMessagesForThread: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it("listThreads maps summaries", async () => {
    repo.findThreadsForUserWeb.mockResolvedValue([
      {
        id: "t1",
        title: "Hi",
        last_message_at: new Date(),
        messages: [{ content: "m" }],
      },
    ]);
    const svc = new ChatThreadService(repo as unknown as ChatRepository);
    const out = await svc.listThreads("u1");
    expect(out[0].thread_id).toBe("t1");
  });

  it("createThread trims title", async () => {
    repo.createThreadWeb.mockResolvedValue({ id: "new" });
    const svc = new ChatThreadService(repo as unknown as ChatRepository);
    const out = await svc.createThread("u1", "  x  ");
    expect(out.thread_id).toBe("new");
    expect(repo.createThreadWeb).toHaveBeenCalledWith("u1", "x");
  });

  it("listMessages throws when thread not owned", async () => {
    repo.findThreadOwned.mockResolvedValue(null);
    const svc = new ChatThreadService(repo as unknown as ChatRepository);
    await expect(svc.listMessages("u1", "t1")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("listMessages returns mapped messages", async () => {
    repo.findThreadOwned.mockResolvedValue({ id: "t1" });
    repo.findMessagesForThread.mockResolvedValue([
      {
        id: "m1",
        role: "user",
        content: "hi",
        created_at: new Date(Date.UTC(2026, 0, 1)),
        agent_run_id: null,
      },
    ]);
    const svc = new ChatThreadService(repo as unknown as ChatRepository);
    const out = await svc.listMessages("u1", "t1");
    expect(out).toHaveLength(1);
    expect(out[0].content).toBe("hi");
  });
});
