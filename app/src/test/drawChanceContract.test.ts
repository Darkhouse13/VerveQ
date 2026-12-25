/**
 * "7 in 10 chance" must mean that seven such teams in ten win. The old meter
 * said SAFE to teams that lost. Played here on the real cards, the real rules
 * and the real form, for whole boards.
 */
import { describe, expect, it } from "vitest";
import raw from "../../convex/data/drawCardsReal.candidates.v5.json";
import * as rulesets from "@/lib/drawEngine/configs/c13v2";
import { generateBoard } from "@/lib/drawEngine/board";
import { formHint } from "@/lib/drawEngine/hints";
import { scoreRound } from "@/lib/drawEngine/scoring";
import type { Card, EngineConfig, FormHint } from "@/lib/drawEngine";
import type { DrawRules } from "@/lib/drawApi/types";
import { bestBench, inTen } from "@/components/draw/chance";
import { AGES, clubName, shortName } from "@/components/draw/words";
import { DRAW_CLUB_NAMES } from "../../convex/lib/drawClubNames";
import en from "@/i18n/locales/en/draw.json";
import fr from "@/i18n/locales/fr/draw.json";
import es from "@/i18n/locales/es/draw.json";

type Raw = { cardId: string; name: string; rating: number; clubs: { tag: string }[]; nation: string; eraLabel: string; eraIndex: number; position: Card["position"] };
const list = (Array.isArray(raw) ? raw : ((raw as { cards?: unknown }).cards ?? Object.values(raw)[0])) as Raw[];
const cards = list.map((c) => ({
  id: c.cardId, name: c.name, rating: c.rating, clubs: c.clubs.map((k) => k.tag), nation: c.nation, era: c.eraLabel, eraIndex: c.eraIndex, position: c.position,
})) as Card[];
const config = Object.values(rulesets).find((x) => x && typeof x === "object" && "hints" in x) as EngineConfig & { hints: { hintReliability: number } };
const rules = { ...config, hintReliability: config.hints.hintReliability } as unknown as DrawRules;

describe("the chance on the screen", () => {
  it("comes true as often as it says", { timeout: 30_000 }, () => {
    const seen: Record<string, [number, number]> = {};
    let seed = 7;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    for (let b = 0; b < 500; b++) {
      const board = generateBoard(`chance-${b}`, cards, config);
      const squad = board.rows.map((row) => row[Math.floor(rnd() * 3)]);
      for (const fixture of board.fixtures) {
        const hints = Object.fromEntries(squad.map((c) => [c.id, formHint(board.seed, c.id, fixture.index, config.hints.hintReliability)])) as Record<string, FormHint>;
        const { bench, chance } = bestBench(squad, fixture, rules, hints);
        const won = scoreRound(board.seed, squad.filter((_, i) => i !== bench), fixture, config).cleared;
        const group = chance >= 0.95 ? "sure" : chance < 0.05 ? "none" : chance < 0.35 ? "low" : chance < 0.65 ? "even" : "good";
        const s = (seen[group] ??= [0, 0]);
        s[0]++;
        s[1] += won ? 1 : 0;
      }
    }
    const rate = (g: string) => seen[g][1] / seen[g][0];
    expect(rate("sure")).toBeGreaterThan(0.95);
    expect(rate("none")).toBeLessThan(0.05);
    expect(rate("low")).toBeGreaterThan(0.08);
    expect(rate("low")).toBeLessThan(0.32);
    expect(rate("even")).toBeGreaterThan(0.38);
    expect(rate("even")).toBeLessThan(0.62);
    expect(rate("good")).toBeGreaterThan(0.7);
    expect(rate("good")).toBeLessThan(0.93);
  });

  it("never rounds a real risk away", () => {
    expect([0, 0.04, 0.06, 0.5, 0.72, 0.94, 0.96, 1].map(inTen)).toEqual([0, 0, 1, 5, 7, 9, 10, 10]);
  });
});

describe("the words on a card", () => {
  it("every club has a name of its own, never a tag or a code", () => {
    const tags = new Set(list.flatMap((c) => c.clubs.map((k) => k.tag)));
    for (const tag of tags) expect(DRAW_CLUB_NAMES[tag], tag).toBeTruthy();
    expect(new Set(Object.values(DRAW_CLUB_NAMES)).size).toBe(Object.keys(DRAW_CLUB_NAMES).length);
    expect(clubName("paris-saint-germain")).toBe("Paris Saint-Germain");
    expect(clubName("chelsea-f-c")).toBe("Chelsea");
  });

  it("names the four age groups the cards really have, in every language", () => {
    expect(new Set(cards.map((c) => c.eraIndex))).toEqual(new Set([0, 1, 2, 3]));
    for (const words of [en, fr, es]) {
      expect(Object.keys(words.age)).toHaveLength(AGES);
      expect(Object.keys(words.ageUntil)).toHaveLength(AGES - 1);
      expect(Object.keys(words.ageFrom)).toHaveLength(AGES - 1);
    }
    // "At least group 3" is the 2010s on: it once said "90s and later".
    expect(en.ageFrom["3"]).toContain("2010s");
    expect(en.ageUntil["2"]).toContain("2000s");
  });

  it("shortens a name the way a crowd would", () => {
    expect(["Virgil van Dijk", "Kevin De Bruyne", "Pelé", "Lionel Messi", "Vinícius Júnior"].map(shortName)).toEqual(["van Dijk", "De Bruyne", "Pelé", "Messi", "Vinícius Júnior"]);
  });
});
