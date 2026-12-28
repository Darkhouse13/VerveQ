/** Careers to tap on the public pages: one right name out of four. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { careerQuestions } from "../../seo/pages/careerPick.mjs";
import { pickQuiz } from "../../seo/pages/quizPick.mjs";
import { buildPlayerPages, careerNote } from "../../seo/pages/players.mjs";
import { loadPlayers } from "../../seo/data.mjs";
import { buildCareerPathAnswerAliases } from "../../convex/careerPath";

type Stop = string | { name: string; loan?: boolean };
type Career = { id: string; answerName: string; acceptedAnswers?: string[]; clubs: Stop[]; difficulty: string; sameAs?: string };

const here = path.dirname(fileURLToPath(import.meta.url));
const all: Career[] = JSON.parse(readFileSync(path.resolve(here, "../../convex/data/football_career_paths.json"), "utf8"));
const pool = all.filter((c) => !c.sameAs);
const lasting = (c: Career) =>
  c.clubs.flatMap((s) => (typeof s === "string" ? [s] : s.loan ? [] : [s.name])).filter((s, i, a) => s !== a[i - 1]).join(">");
const byName = new Map(pool.map((c) => [c.answerName, c]));

describe("careers to tap", () => {
  it("has one right name among four, for every career we have", () => {
    for (let at = 0; at < pool.length; at += 10) {
      const list = pool.slice(at, at + 10);
      careerQuestions(list, pool).forEach((q, i) => {
        expect(new Set(q.options).size).toBe(4);
        expect(q.options).toContain(list[i].answerName);
        for (const o of q.options) {
          if (o !== q.correctAnswer) expect(lasting(byName.get(o)!), `${o} for ${q.correctAnswer}`).not.toBe(lasting(list[i]));
        }
      });
    }
  }, 30_000);

  it("asks the same on every build, and writes the loans in the page's language", () => {
    const beckham = [byName.get("David Beckham")!];
    expect(careerQuestions(beckham, pool)).toEqual(careerQuestions(beckham, pool));
    const html = pickQuiz(careerQuestions(beckham, pool, { lang: "fr" }), { lang: "fr", href: "/career-path", label: "Jouer" });
    expect(html).toContain("Joueur 1");
    expect(html).toContain('<span class="seo-loan">prêt</span>');
    expect(html.match(/<li class="r"><label><input[^>]*>([^<]*)/)![1]).toBe("David Beckham");
  });
});

describe("what the answer says of him", () => {
  const man = (name: string) => loadPlayers().players.find((p) => p.name === name)!;

  it("gives his country, position and time at the club", () => {
    expect(careerNote(man("Thibaut Courtois"), "chelsea")).toBe("Belgian goalkeeper, born in 1992. At Chelsea: 2011–2018, 126 league games.");
    expect(careerNote(man("Edgar Davids"), null)).toMatch(/^Dutch midfielder, born in 1973\. Most league games: \d+ for Juventus/);
    expect(careerNote(undefined, "chelsea")).toBe("");
  });

  it("is on every answer of the club quizzes, and says what is known only", () => {
    const pages = buildPlayerPages().pages.filter((p) => /^\/career-path-quiz\/.+/.test(p.path));
    expect(pages.length).toBeGreaterThan(60);
    const notes = pages.flatMap((p) => [...p.body.matchAll(/Player \d+<\/h3>.*?<p class="a"[^>]*><strong>[^<]*<\/strong>\.([^<]*)/gs)].map((m) => m[1].trim()));
    expect(notes.length).toBe(pages.length * 10);
    expect(notes.filter((n) => /(At|games:) /.test(n)).length).toBeGreaterThan(notes.length * 0.98);
    expect(notes.join(" ")).not.toMatch(/undefined|null|NaN|\?/);
  }, 60_000);

  it("takes the position from his own page", () => {
    expect(man("Damien Duff").position).toBe("Winger");
    expect(man("Gareth Bale").position).toBe("Winger or forward");
  });
});

describe("two men with the same clubs", () => {
  it("takes either name in the game", () => {
    const groups = new Map<string, Career[]>();
    for (const c of pool) {
      const key = JSON.stringify(c.clubs);
      groups.set(key, [...(groups.get(key) ?? []), c]);
    }
    for (const men of [...groups.values()].filter((g) => g.length > 1)) {
      for (const a of men) for (const b of men) expect(buildCareerPathAnswerAliases(a.answerName, a.acceptedAnswers)).toContain(b.answerName);
    }
  });
});
