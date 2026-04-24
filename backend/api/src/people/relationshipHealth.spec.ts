import { relationshipHealth } from "./relationshipHealth";

describe("relationshipHealth", () => {
  const today = new Date(Date.UTC(2026, 3, 24));

  it("returns unknown when last_contact_date is null", () => {
    expect(relationshipHealth({ last_contact_date: null, contact_cadence_days: 14 }, today)).toBe(
      "unknown",
    );
  });

  it("returns ok when within cadence minus 4 days", () => {
    const last = new Date(Date.UTC(2026, 3, 20));
    expect(relationshipHealth({ last_contact_date: last, contact_cadence_days: 14 }, today)).toBe(
      "ok",
    );
  });

  it("returns due when past ok window but within cadence", () => {
    const last = new Date(Date.UTC(2026, 3, 12));
    expect(relationshipHealth({ last_contact_date: last, contact_cadence_days: 14 }, today)).toBe(
      "due",
    );
  });

  it("returns overdue when beyond cadence", () => {
    const last = new Date(Date.UTC(2026, 3, 1));
    expect(relationshipHealth({ last_contact_date: last, contact_cadence_days: 14 }, today)).toBe(
      "overdue",
    );
  });
});
