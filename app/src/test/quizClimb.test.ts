import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BLITZ_STEPS, QUIZ_STEPS, climb, planBlitz } from "../../convex/lib/quizPick";
import { seededShuffle } from "../../convex/lib/daily";

const ease = JSON.parse(readFileSync("convex/data/quizEase.json", "utf8")) as Record<string, number>;

/** A pool with every ease from 30 to 95, pictures and words, spread over subjects. */
const pool = Array.from({ length: 1320 }, (_, i) => ({
  checksum: `q${i}`,
  category: `c${i % 41}`,
  correctAnswer: `a${i % 97}`,
  imageId: i % 3 === 0 ? "img" : undefined,
}));
const known = Object.fromEntries(pool.map((q, i) => [q.checksum, 30 + (i % 66)]));

describe("the Daily Quiz climbs from easy to hard", () => {
  it("fills ten steps, each inside its range, one per subject and no answer twice", () => {
    for (let day = 1; day <= 60; day++) {
      const ten = climb(seededShuffle(pool, `day-${day}`), known, () => "")!;
      expect(ten).toHaveLength(10);
      ten.forEach((q, i) => {
        expect(known[q.checksum]).toBeGreaterThanOrEqual(QUIZ_STEPS[i].from);
        expect(known[q.checksum]).toBeLessThanOrEqual(QUIZ_STEPS[i].to);
        expect(Boolean(q.imageId)).toBe(QUIZ_STEPS[i].image);
      });
      expect(new Set(ten.map((q) => q.category)).size).toBe(10);
      expect(new Set(ten.map((q) => q.correctAnswer)).size).toBe(10);
    }
  });

  it("gives everyone the same ten on a day", () => {
    const pick = () => climb(seededShuffle(pool, "2026-12-26"), known, () => "")!.map((q) => q.checksum);
    expect(pick()).toEqual(pick());
  });

  it("asks a new question before an old one, and the oldest before a recent one", () => {
    const pick = (lastAsked: (c: string) => string) => climb(seededShuffle(pool, "a"), known, lastAsked)!.map((q) => q.checksum);
    const first = new Set(pick(() => ""));
    const second = pick((c) => (first.has(c) ? "2026-12-26" : ""));
    expect(second.some((c) => first.has(c))).toBe(false);
    // Everything asked before: the ones of longest ago come back.
    const back = pick((c) => (first.has(c) ? "2026-08-01" : "2026-12-01"));
    expect(new Set(back)).toEqual(first);
  });

  it("says so when it cannot fill a day, and never asks a question it knows nothing about", () => {
    expect(climb(pool, {}, () => "")).toBeNull();
    expect(climb(pool.slice(0, 20), known, () => "")).toBeNull();
  });

  it("has enough scored questions, none that almost nobody gets", () => {
    const all = Object.values(ease);
    expect(all.length).toBeGreaterThan(1200);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(30);
    expect(Math.max(...all)).toBeLessThanOrEqual(100);
    expect(QUIZ_STEPS[0].from).toBeGreaterThan(QUIZ_STEPS[9].to);
  });

  it("is what makes the football quiz, with the old draw behind it", () => {
    const src = readFileSync("convex/dailyChallenge.ts", "utf8");
    expect(src).toContain("if (ten) return ten;");
    expect(src.match(/await pickDailyQuiz\(/g)).toHaveLength(1);
    expect(src.match(/MAX_IMAGE_QUESTIONS = 2/g)).toHaveLength(1);
  });

  it("asks nothing marked hard in the easy places", () => {
    const marked = pool.map((q, i) => ({ ...q, difficulty: i % 2 ? "hard" : "easy" }));
    for (let day = 0; day < 40; day++) {
      const ten = climb(seededShuffle(marked, `day-${day}`), known, () => "")!;
      ten.forEach((q, i) => QUIZ_STEPS[i].from >= 60 && expect(q.difficulty, `place ${i + 1}`).toBe("easy"));
    }
  });
});

describe("a Blitz run climbs too", () => {
  const cards = pool.map((q) => ({ checksum: q.checksum, image: Boolean(q.imageId) }));

  it("starts with questions most people get, sixty different ones", () => {
    for (let i = 0; i < 40; i++) {
      const plan = planBlitz(cards, known, [], 60)!;
      expect(new Set(plan).size).toBe(60);
      plan.forEach((c, k) => {
        const step = BLITZ_STEPS[Math.min(k, BLITZ_STEPS.length - 1)];
        expect(known[c]).toBeGreaterThanOrEqual(step.from);
        expect(known[c]).toBeLessThanOrEqual(step.to);
      });
    }
    expect(BLITZ_STEPS.slice(0, 3).every((s) => s.from >= 70 && !s.image)).toBe(true);
  });

  it("does not ask again what the last runs asked, and then the longest ago first", () => {
    const first = planBlitz(cards, known, [], 14)!;
    expect(planBlitz(cards, known, first, 14)!.some((c) => first.includes(c))).toBe(false);
    // Everything met before: the opening question is the one met longest ago.
    const easiest = cards.filter((q) => !q.image && known[q.checksum] >= BLITZ_STEPS[0].from).map((q) => q.checksum);
    expect(planBlitz(cards, known, easiest, 14)![0]).toBe(easiest.at(-1));
  });

  it("leaves a bank it knows too little about to the plain draw", () => {
    expect(planBlitz(cards, {}, [], 60)).toBeNull();
    expect(planBlitz([], known, [], 60)).toBeNull();
  });
});
