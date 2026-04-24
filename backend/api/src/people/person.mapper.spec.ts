import { mapPersonToOut } from "./person.mapper";

describe("mapPersonToOut", () => {
  it("maps row to API shape with health", () => {
    const row = {
      id: "p1",
      name: "Ada",
      relationship_type: "client",
      priority: "high",
      contact_cadence_days: 7,
      last_contact_date: new Date(Date.UTC(2026, 3, 20)),
      aum_usd: { toString: () => "1000.5" },
      risk_level: "green",
      life_event_notes: null,
      cultural_context: null,
      notes: "n",
      renewal_date: new Date(Date.UTC(2026, 5, 1)),
    };
    const out = mapPersonToOut(row);
    expect(out.id).toBe("p1");
    expect(out.last_contact_date).toBe("2026-04-20");
    expect(out.aum_usd).toBe("1000.5");
    expect(out.renewal_date).toBe("2026-06-01");
    expect(out.health).toBeDefined();
  });

  it("handles null dates and aum", () => {
    const out = mapPersonToOut({
      id: "p2",
      name: "Bob",
      relationship_type: "friend",
      priority: "low",
      contact_cadence_days: 14,
      last_contact_date: null,
      aum_usd: null,
      risk_level: null,
      life_event_notes: null,
      cultural_context: null,
      notes: null,
      renewal_date: null,
    });
    expect(out.last_contact_date).toBeNull();
    expect(out.aum_usd).toBeNull();
    expect(out.renewal_date).toBeNull();
    expect(out.health).toBe("unknown");
  });
});
