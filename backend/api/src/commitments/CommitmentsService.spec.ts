import { NotFoundException } from "@nestjs/common";

import { CommitmentsService } from "./CommitmentsService";
import { CommitmentsRepository } from "./CommitmentsRepository";

describe("CommitmentsService", () => {
  const repo = {
    findManyForUser: jest.fn(),
    createForUser: jest.fn(),
    findFirstByIdAndUser: jest.fn(),
    updateById: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it("create persists", async () => {
    repo.createForUser.mockResolvedValue({
      id: "c1",
      title: "Hello",
      type: "personal",
      priority: "medium",
      due_date: null,
      status: "open",
      notes: null,
    });
    const svc = new CommitmentsService(repo as unknown as CommitmentsRepository);
    const out = await svc.create("u1", { title: "  Hello  " } as never);
    expect(out.title).toBe("Hello");
    expect(repo.createForUser).toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({ title: "Hello" }),
    );
  });

  it("list maps commitments", async () => {
    repo.findManyForUser.mockResolvedValue([]);
    const svc = new CommitmentsService(repo as unknown as CommitmentsRepository);
    expect(await svc.list("u1", "open")).toEqual([]);
    expect(repo.findManyForUser).toHaveBeenCalledWith("u1", "open");
  });

  it("patch throws when missing", async () => {
    repo.findFirstByIdAndUser.mockResolvedValue(null);
    const svc = new CommitmentsService(repo as unknown as CommitmentsRepository);
    await expect(svc.patch("u1", "c1", {})).rejects.toBeInstanceOf(NotFoundException);
  });

  it("patch updates", async () => {
    repo.findFirstByIdAndUser.mockResolvedValue({ id: "c1" });
    repo.updateById.mockResolvedValue({
      id: "c1",
      title: "T",
      type: "personal",
      priority: "low",
      due_date: null,
      status: "done",
      notes: null,
    });
    const svc = new CommitmentsService(repo as unknown as CommitmentsRepository);
    const out = await svc.patch("u1", "c1", { status: "done" } as never);
    expect(out.status).toBe("done");
  });

  it("patch merges multiple fields", async () => {
    repo.findFirstByIdAndUser.mockResolvedValue({ id: "c1" });
    repo.updateById.mockResolvedValue({
      id: "c1",
      title: "X",
      type: "work",
      priority: "high",
      due_date: new Date(Date.UTC(2026, 0, 1)),
      status: "open",
      notes: "n",
    });
    const svc = new CommitmentsService(repo as unknown as CommitmentsRepository);
    await svc.patch("u1", "c1", {
      title: "  X  ",
      type: "work",
      priority: "high",
      due_date: "2026-01-01",
      status: "open",
      notes: "n",
    } as never);
    expect(repo.updateById).toHaveBeenCalledWith(
      "c1",
      expect.objectContaining({
        title: "X",
        type: "work",
        priority: "high",
        status: "open",
        notes: "n",
      }),
    );
  });

  it("patch clears due_date when null", async () => {
    repo.findFirstByIdAndUser.mockResolvedValue({ id: "c1" });
    repo.updateById.mockResolvedValue({
      id: "c1",
      title: "T",
      type: "personal",
      priority: "low",
      due_date: null,
      status: "open",
      notes: null,
    });
    const svc = new CommitmentsService(repo as unknown as CommitmentsRepository);
    await svc.patch("u1", "c1", { due_date: null } as never);
    expect(repo.updateById).toHaveBeenCalledWith("c1", expect.objectContaining({ due_date: null }));
  });
});
