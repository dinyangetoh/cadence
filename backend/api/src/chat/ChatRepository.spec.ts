import { PrismaService } from "../common/libs/prisma/PrismaService";
import { ChatRepository } from "./ChatRepository";

describe("ChatRepository", () => {
  const prisma = {
    chatThread: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: "t1" }),
      findFirst: jest.fn(),
    },
    chatMessage: { findMany: jest.fn().mockResolvedValue([]) },
    commitment: { create: jest.fn() },
    $transaction: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    const msg = { id: "m1" };
    const tx = {
      chatMessage: { create: jest.fn().mockResolvedValue(msg) },
      chatThread: { update: jest.fn().mockResolvedValue({}) },
    };
    prisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
  });

  it("findThreadsForUserWeb createThreadWeb findThreadOwned findMessages", async () => {
    const repo = new ChatRepository(prisma as unknown as PrismaService);
    await repo.findThreadsForUserWeb("u1");
    await repo.createThreadWeb("u1", "title");
    await repo.findThreadOwned("t1", "u1");
    await repo.findMessagesForThread("t1", "u1");
    expect(prisma.chatThread.findMany).toHaveBeenCalled();
    expect(prisma.chatThread.create).toHaveBeenCalled();
    expect(prisma.chatThread.findFirst).toHaveBeenCalled();
    expect(prisma.chatMessage.findMany).toHaveBeenCalled();
  });

  it("createCommitmentOpen", async () => {
    const repo = new ChatRepository(prisma as unknown as PrismaService);
    await repo.createCommitmentOpen("u1", "Do");
    expect(prisma.commitment.create).toHaveBeenCalled();
  });

  it("createUserMessageAndTouchThread runs transaction", async () => {
    const msg = { id: "m1" };
    const tx = {
      chatMessage: { create: jest.fn().mockResolvedValue(msg) },
      chatThread: { update: jest.fn().mockResolvedValue({}) },
    };
    prisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
    const repo = new ChatRepository(prisma as unknown as PrismaService);
    const out = await repo.createUserMessageAndTouchThread({
      thread_id: "t1",
      user_id: "u1",
      content: "hi",
    });
    expect(out).toEqual(msg);
    expect(tx.chatMessage.create).toHaveBeenCalled();
    expect(tx.chatThread.update).toHaveBeenCalled();
  });
});
