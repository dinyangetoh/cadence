import { NotFoundException } from "@nestjs/common";

import { InteractionService } from "./InteractionService";
import { InteractionRepository } from "./InteractionRepository";

describe("InteractionService", () => {
  const repo = {
    findPersonByIdAndUser: jest.fn(),
    findManyForUser: jest.fn(),
    findManyForPerson: jest.fn(),
    create: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it("list with person_id validates person", async () => {
    repo.findPersonByIdAndUser.mockResolvedValue(null);
    const svc = new InteractionService(repo as unknown as InteractionRepository);
    await expect(svc.list("u1", "p1")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("list returns mapped rows", async () => {
    repo.findManyForUser.mockResolvedValue([]);
    const svc = new InteractionService(repo as unknown as InteractionRepository);
    const out = await svc.list("u1");
    expect(out).toEqual([]);
  });

  it("create rejects unknown person", async () => {
    repo.findPersonByIdAndUser.mockResolvedValue(null);
    const svc = new InteractionService(repo as unknown as InteractionRepository);
    await expect(
      svc.create("u1", { person_id: "p1", summary: "s" } as never),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("list with person_id returns when person exists", async () => {
    repo.findPersonByIdAndUser.mockResolvedValue({ id: "p1" });
    repo.findManyForUser.mockResolvedValue([]);
    const svc = new InteractionService(repo as unknown as InteractionRepository);
    await svc.list("u1", "p1");
    expect(repo.findManyForUser).toHaveBeenCalledWith("u1", "p1");
  });

  it("create inserts interaction", async () => {
    repo.findPersonByIdAndUser.mockResolvedValue({ id: "p1" });
    repo.create.mockResolvedValue({
      id: "i1",
      person_id: "p1",
      channel: "email",
      summary: "s",
      sentiment: "neutral",
      occurred_at: new Date(),
    });
    const svc = new InteractionService(repo as unknown as InteractionRepository);
    const out = await svc.create("u1", {
      person_id: "p1",
      summary: "met",
      channel: "email",
      sentiment: "neutral",
    } as never);
    expect(out.id).toBe("i1");
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "u1",
        person_id: "p1",
        channel: "email",
        sentiment: "neutral",
      }),
    );
  });

  it("listForPerson maps rows", async () => {
    repo.findPersonByIdAndUser.mockResolvedValue({ id: "p1" });
    repo.findManyForPerson.mockResolvedValue([]);
    const svc = new InteractionService(repo as unknown as InteractionRepository);
    expect(await svc.listForPerson("u1", "p1")).toEqual([]);
  });

  it("createForPerson creates row", async () => {
    repo.findPersonByIdAndUser.mockResolvedValue({ id: "p1" });
    repo.create.mockResolvedValue({
      id: "i1",
      person_id: "p1",
      channel: "web",
      summary: "s",
      sentiment: null,
      occurred_at: new Date(),
    });
    const svc = new InteractionService(repo as unknown as InteractionRepository);
    const out = await svc.createForPerson("u1", "p1", { summary: "s" } as never);
    expect(out.id).toBe("i1");
  });
});
