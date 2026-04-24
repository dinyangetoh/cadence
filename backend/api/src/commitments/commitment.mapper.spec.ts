import { mapCommitmentToOut } from "./commitment.mapper";

describe("mapCommitmentToOut", () => {
  it("formats dates and fields", () => {
    const out = mapCommitmentToOut({
      id: "c1",
      title: "Task",
      type: "work",
      priority: "high",
      due_date: new Date(Date.UTC(2026, 4, 10)),
      status: "open",
      notes: "n",
    });
    expect(out.due_date).toBe("2026-05-10");
    expect(out.notes).toBe("n");
  });

  it("handles null due_date", () => {
    const out = mapCommitmentToOut({
      id: "c2",
      title: "T",
      type: "personal",
      priority: "low",
      due_date: null,
      status: "done",
      notes: null,
    });
    expect(out.due_date).toBeNull();
  });
});
