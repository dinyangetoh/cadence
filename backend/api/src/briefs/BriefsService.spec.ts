import { BriefsService } from "./BriefsService";
import { BriefsRepository } from "./BriefsRepository";

describe("BriefsService", () => {
  it("today returns has_brief false when missing", async () => {
    const repo = { findDailyBriefForUserDay: jest.fn().mockResolvedValue(null) };
    const svc = new BriefsService(repo as unknown as BriefsRepository);
    const out = await svc.today("u1");
    expect(out).toEqual({ has_brief: false, day: null, body: null });
  });

  it("today returns brief when row exists", async () => {
    const day = new Date(Date.UTC(2026, 3, 24));
    const repo = {
      findDailyBriefForUserDay: jest.fn().mockResolvedValue({
        day,
        body: "Hello",
      }),
    };
    const svc = new BriefsService(repo as unknown as BriefsRepository);
    const out = await svc.today("u1");
    expect(out).toEqual({ has_brief: true, day: "2026-04-24", body: "Hello" });
  });
});
