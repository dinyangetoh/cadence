import { PrismaService } from "../common/libs/prisma/PrismaService";
import { InteractionRepository } from "./InteractionRepository";

describe("InteractionRepository", () => {
  it("findManyForUser without personId", async () => {
    const prisma = {
      person: { findFirst: jest.fn() },
      interaction: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
    };
    const repo = new InteractionRepository(prisma as unknown as PrismaService);
    await repo.findManyForUser("u1");
    expect(prisma.interaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { user_id: "u1" },
      }),
    );
  });

  it("findManyForUser with personId", async () => {
    const prisma = {
      person: { findFirst: jest.fn() },
      interaction: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
    };
    const repo = new InteractionRepository(prisma as unknown as PrismaService);
    await repo.findManyForUser("u1", "p1");
    expect(prisma.interaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { user_id: "u1", person_id: "p1" },
      }),
    );
  });

  it("findPersonByIdAndUser, findManyForPerson, create", async () => {
    const prisma = {
      person: { findFirst: jest.fn().mockResolvedValue({ id: "p1" }) },
      interaction: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: "i1" }),
      },
    };
    const repo = new InteractionRepository(prisma as unknown as PrismaService);
    await repo.findPersonByIdAndUser("p1", "u1");
    await repo.findManyForPerson("p1", "u1");
    await repo.create({
      user_id: "u1",
      person_id: "p1",
      channel: "web",
      summary: "s",
      sentiment: null,
    });
    expect(prisma.interaction.create).toHaveBeenCalled();
  });
});
