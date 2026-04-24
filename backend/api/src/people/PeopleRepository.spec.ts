import { PrismaService } from "../common/libs/prisma/PrismaService";
import { PeopleRepository } from "./PeopleRepository";

describe("PeopleRepository", () => {
  const prisma = {
    person: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: "p" }),
      findFirst: jest.fn(),
      update: jest.fn().mockResolvedValue({ id: "p" }),
    },
  };

  beforeEach(() => jest.clearAllMocks());

  it("findManyForUser", async () => {
    const repo = new PeopleRepository(prisma as unknown as PrismaService);
    await repo.findManyForUser("u1");
    expect(prisma.person.findMany).toHaveBeenCalledWith({ where: { user_id: "u1" } });
  });

  it("createForUser", async () => {
    const repo = new PeopleRepository(prisma as unknown as PrismaService);
    await repo.createForUser("u1", {
      name: "N",
      relationship_type: "friend",
      priority: "low",
      contact_cadence_days: 7,
      last_contact_date: null,
      aum_usd: null,
      risk_level: null,
      life_event_notes: null,
      cultural_context: null,
      notes: null,
      renewal_date: null,
    });
    expect(prisma.person.create).toHaveBeenCalled();
  });

  it("findFirstByIdAndUser and updateById", async () => {
    const repo = new PeopleRepository(prisma as unknown as PrismaService);
    await repo.findFirstByIdAndUser("p1", "u1");
    await repo.updateById("p1", { name: "X" });
    expect(prisma.person.findFirst).toHaveBeenCalled();
    expect(prisma.person.update).toHaveBeenCalled();
  });
});
