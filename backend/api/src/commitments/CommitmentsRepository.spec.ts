import { PrismaService } from "../common/libs/prisma/PrismaService";
import { CommitmentsRepository } from "./CommitmentsRepository";

describe("CommitmentsRepository", () => {
  it("findManyForUser applies status filter", async () => {
    const prisma = {
      commitment: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
    };
    const repo = new CommitmentsRepository(prisma as unknown as PrismaService);
    await repo.findManyForUser("u1");
    await repo.findManyForUser("u1", "open");
    expect(prisma.commitment.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { user_id: "u1" },
      }),
    );
    expect(prisma.commitment.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { user_id: "u1", status: "open" },
      }),
    );
    await repo.findFirstByIdAndUser("c1", "u1");
    await repo.updateById("c1", { status: "done" });
    expect(prisma.commitment.findFirst).toHaveBeenCalled();
    expect(prisma.commitment.update).toHaveBeenCalled();
    await repo.createForUser("u1", {
      title: "T",
      type: "personal",
      priority: "medium",
      due_date: null,
      notes: null,
    });
    expect(prisma.commitment.create).toHaveBeenCalled();
  });
});
