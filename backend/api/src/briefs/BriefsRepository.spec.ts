import { PrismaService } from "../common/libs/prisma/PrismaService";
import { BriefsRepository } from "./BriefsRepository";

describe("BriefsRepository", () => {
  it("findDailyBriefForUserDay", async () => {
    const prisma = { dailyBrief: { findFirst: jest.fn() } };
    const repo = new BriefsRepository(prisma as unknown as PrismaService);
    const d = new Date();
    await repo.findDailyBriefForUserDay("u1", d);
    expect(prisma.dailyBrief.findFirst).toHaveBeenCalledWith({
      where: { user_id: "u1", day: d },
    });
  });
});
