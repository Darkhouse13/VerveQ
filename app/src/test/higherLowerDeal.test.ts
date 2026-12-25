import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dealRun, gapAt, isFollowed, setsToTry, shownName } from "../../convex/lib/higherLowerDeal";

const famous = (JSON.parse(readFileSync("convex/data/gridPeople.json", "utf8")) as { famous: [string, string, number][] }).famous;
const fact = (entityId: string, value: number, entityType = "player") => ({
  externalId: `${entityId}_x`,
  entityType,
  entityId,
  entityName: "J. Someone",
  statKey: "goals",
  value,
});
const stars = famous.slice(0, 60).map(([id], i) => fact(id, (i * 7) % 31));
const nobodies = Array.from({ length: 200 }, (_, i) => fact(`fb_nobody_${i}`, i % 20));

describe("what a Higher or Lower run asks", () => {
  it("never asks about a player people do not know, and uses his full name", () => {
    const run = dealRun([...nobodies, ...stars])!;
    const known = new Set(stars.map((f) => f.entityId));
    expect(run.length).toBeGreaterThan(40);
    expect(run.every((f) => known.has(f.entityId))).toBe(true);
    expect(shownName(run[0])).not.toBe("J. Someone");
    expect(shownName(nobodies[0])).toBe("J. Someone");
  });

  it("starts with wide gaps, never a tie, nobody twice", () => {
    for (let n = 0; n < 50; n++) {
      const run = dealRun(stars)!;
      for (let i = 1; i < run.length; i++) expect(run[i].value).not.toBe(run[i - 1].value);
      for (let i = 1; i <= 6; i++) {
        const [a, b] = [run[i - 1].value, run[i].value];
        expect(Math.abs(a - b) / Math.max(a, b)).toBeGreaterThanOrEqual(gapAt(i - 1));
      }
      expect(new Set(run.map((f) => f.entityId)).size).toBe(run.length);
    }
    expect(gapAt(0)).toBeGreaterThan(gapAt(20));
  });

  it("keeps a player with none for after everyone who has some", () => {
    const run = dealRun(stars)!;
    const firstNone = run.findIndex((f) => f.value === 0);
    if (firstNone >= 0) expect(run.slice(firstNone + 1).every((f) => f.value === 0)).toBe(true);
  });

  it("asks about every club, and passes on a set with too few known players", () => {
    const clubs = Array.from({ length: 20 }, (_, i) => fact(`fb_team_${i}`, i + 3, "team"));
    expect(dealRun(clubs)).toHaveLength(20);
    expect(dealRun([...nobodies, ...stars.slice(0, 5)])).toBeNull();
  });

  it("leaves minutes, cards and draws to Hard, and tries players and clubs in turn", () => {
    expect(["player_goals_league:fb_39_2016", "team_wins_league:fb_2_2018", "team_goalsFor_league:fb_39_2020"].every(isFollowed)).toBe(true);
    expect(["player_minutes_x", "player_cardsYellow_x", "player_appearances_x", "team_draws_x", "team_goalsAgainst_x"].some(isFollowed)).toBe(false);
    const sets = ["player_a", "team_a", "player_b", "team_b", "team_c"].map((externalId) => ({ externalId }));
    expect(setsToTry(sets, () => 0)[0].externalId).toBe("player_a");
    expect(setsToTry(sets, () => 0.9)[0].externalId).toBe("team_a");
    expect(setsToTry(sets, () => 0)).toHaveLength(4);
  });
});
