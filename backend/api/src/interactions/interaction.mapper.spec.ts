import { mapInteractionToOut } from "./interaction.mapper";

describe("mapInteractionToOut", () => {
  it("maps interaction", () => {
    const d = new Date(Date.UTC(2026, 2, 3, 8, 0, 0));
    const out = mapInteractionToOut({
      id: "i1",
      person_id: "p1",
      channel: "web",
      summary: "Call",
      sentiment: "positive",
      occurred_at: d,
    });
    expect(out.occurred_at).toBe("2026-03-03T08:00:00.000Z");
    expect(out.sentiment).toBe("positive");
  });
});
