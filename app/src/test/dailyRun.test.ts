import { describe, expect, it } from "vitest";
import { REST_DAYS, addDaysToDateKey, computeDailyStreak, isPastEdition } from "../../convex/lib/whosOlderRetention";

const TODAY = "2026-12-20";
/** Dates by how many days ago: ago(0) is today. */
const ago = (...n: number[]) => n.map((d) => addDaysToDateKey(TODAY, -d));
const run = (days: string[], late: string[] = []) => computeDailyStreak(days, TODAY, late);

describe("the streak every daily game shares", () => {
  it("starts with two rest days", () => {
    expect(run(ago(0))).toEqual({ current: 1, best: 1, playedToday: true, rest: REST_DAYS, rested: 0, wonBack: false, winBack: null });
  });

  it("covers a missed day by itself and never counts it as played", () => {
    expect(run(ago(3, 2, 0))).toMatchObject({ current: 3, rest: 1, rested: 1 });
    expect(run(ago(4, 1, 0))).toMatchObject({ current: 3, rest: 0, rested: 0 });
  });

  it("does not call today missed while it is still open", () => {
    expect(run(ago(2, 1))).toMatchObject({ current: 2, playedToday: false, rest: 2, rested: 0 });
    expect(run(ago(3, 2))).toMatchObject({ current: 2, playedToday: false, rest: 1, rested: 1 });
    expect(run(ago(4, 3))).toMatchObject({ current: 2, playedToday: false, rest: 0, rested: 2 });
  });

  it("breaks once the rest days cannot cover the gap", () => {
    expect(run(ago(6, 5))).toMatchObject({ current: 0, best: 2, winBack: null });
  });

  it("earns a rest day back on every seventh day played, never past two", () => {
    expect(run(ago(8, 7, 6, 4, 3, 2)).rest).toBe(0); // one inside, one yesterday
    expect(run(ago(8, 7, 6, 5, 4, 3, 1)).rest).toBe(2);
    expect(run(ago(6, 5, 4, 3, 2, 1, 0)).rest).toBe(REST_DAYS);
  });

  it("offers a run broken by one day back for yesterday's game", () => {
    const [yesterday] = ago(1);
    expect(run(ago(5, 4))).toMatchObject({ current: 0, winBack: { days: 2, dateKey: yesterday } });
    // Already back today, with a new run begun: the old one is still on offer.
    expect(run(ago(5, 4, 0))).toMatchObject({ current: 1, winBack: { days: 2, dateKey: yesterday } });
    // One day played is nothing to win back.
    expect(run(ago(4)).winBack).toBeNull();
  });

  it("wins it back without counting the late game as a day", () => {
    expect(run(ago(5, 4), ago(1))).toMatchObject({ current: 2, rest: 0, wonBack: true, winBack: null });
    expect(run(ago(5, 4, 0), ago(1))).toMatchObject({ current: 3, best: 3, rest: 0, winBack: null });
    // Two days too many is beyond it.
    expect(run(ago(6, 5, 0), ago(1))).toMatchObject({ current: 1, winBack: null });
  });
});

describe("past editions", () => {
  it("are real dates from the first day to yesterday", () => {
    const ok = (d: string) => isPastEdition(d, "2026-09-28", TODAY);
    expect(ok("2026-09-28")).toBe(true);
    expect(ok(ago(1)[0])).toBe(true);
    for (const d of [TODAY, "2026-09-27", "2026-11-31", "2026-13-01", "yesterday", ""]) expect(ok(d)).toBe(false);
  });
});
