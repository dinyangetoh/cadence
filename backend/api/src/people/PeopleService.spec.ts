import { BadRequestException, NotFoundException } from "@nestjs/common";

import { PeopleService } from "./PeopleService";
import { PeopleRepository } from "./PeopleRepository";

const baseRow = {
  id: "p1",
  name: "A",
  relationship_type: "client",
  priority: "high",
  contact_cadence_days: 14,
  last_contact_date: null as Date | null,
  aum_usd: null as { toString(): string } | null,
  risk_level: "green" as string | null,
  life_event_notes: null as string | null,
  cultural_context: null as string | null,
  notes: null as string | null,
  renewal_date: null as Date | null,
};

describe("PeopleService", () => {
  const repo = {
    findManyForUser: jest.fn(),
    createForUser: jest.fn(),
    findFirstByIdAndUser: jest.fn(),
    updateById: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it("list sorts and maps", async () => {
    repo.findManyForUser.mockResolvedValue([
      { ...baseRow, id: "a", risk_level: "green", name: "Z" },
      { ...baseRow, id: "b", risk_level: "red", name: "Y" },
    ]);
    const svc = new PeopleService(repo as unknown as PeopleRepository);
    const out = await svc.list("u1");
    expect(out.length).toBe(2);
    expect(out[0].id).toBe("b");
  });

  it("list sorts by name when risk renewal and aum tie", async () => {
    repo.findManyForUser.mockResolvedValue([
      { ...baseRow, id: "b", risk_level: "green", renewal_date: null, aum_usd: null, name: "Bob" },
      { ...baseRow, id: "a", risk_level: "green", renewal_date: null, aum_usd: null, name: "Ann" },
    ]);
    const svc = new PeopleService(repo as unknown as PeopleRepository);
    const out = await svc.list("u1");
    expect(out[0].name).toBe("Ann");
    expect(out[1].name).toBe("Bob");
  });

  it("list sorts by renewal_date then aum then name", async () => {
    const d1 = new Date(Date.UTC(2026, 0, 1));
    const d2 = new Date(Date.UTC(2026, 6, 1));
    repo.findManyForUser.mockResolvedValue([
      {
        ...baseRow,
        id: "late",
        risk_level: "amber",
        renewal_date: d2,
        aum_usd: { toString: () => "100" },
        name: "B",
      },
      {
        ...baseRow,
        id: "early",
        risk_level: "amber",
        renewal_date: d1,
        aum_usd: { toString: () => "200" },
        name: "A",
      },
    ]);
    const svc = new PeopleService(repo as unknown as PeopleRepository);
    const out = await svc.list("u1");
    expect(out[0].id).toBe("early");
    expect(out[1].id).toBe("late");
  });

  it("create delegates to repo", async () => {
    repo.createForUser.mockResolvedValue({ ...baseRow, id: "new" });
    const svc = new PeopleService(repo as unknown as PeopleRepository);
    await svc.create("u1", {
      name: "  Trim  ",
      relationship_type: "friend",
      priority: "medium",
      contact_cadence_days: 7,
    } as never);
    expect(repo.createForUser).toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({ name: "Trim" }),
    );
  });

  it("patch throws when person missing", async () => {
    repo.findFirstByIdAndUser.mockResolvedValue(null);
    const svc = new PeopleService(repo as unknown as PeopleRepository);
    await expect(svc.patch("u1", "p1", {})).rejects.toBeInstanceOf(NotFoundException);
  });

  it("patch rejects invalid risk_level", async () => {
    repo.findFirstByIdAndUser.mockResolvedValue({ ...baseRow });
    const svc = new PeopleService(repo as unknown as PeopleRepository);
    await expect(svc.patch("u1", "p1", { risk_level: "purple" } as never)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("patch updates", async () => {
    repo.findFirstByIdAndUser.mockResolvedValue({ ...baseRow });
    repo.updateById.mockResolvedValue({ ...baseRow, name: "Updated" });
    const svc = new PeopleService(repo as unknown as PeopleRepository);
    const out = await svc.patch("u1", "p1", { name: " Updated " });
    expect(out.name).toBe("Updated");
  });

  it("patch clears risk_level when null", async () => {
    repo.findFirstByIdAndUser.mockResolvedValue({ ...baseRow });
    repo.updateById.mockResolvedValue({ ...baseRow, risk_level: null });
    const svc = new PeopleService(repo as unknown as PeopleRepository);
    await svc.patch("u1", "p1", { risk_level: null } as never);
    expect(repo.updateById).toHaveBeenCalledWith("p1", expect.objectContaining({ risk_level: null }));
  });
});
