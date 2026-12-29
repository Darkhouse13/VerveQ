/** Careers to tap on the public pages: one right name out of four. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { careerQuestions, clubRoutes, pickTen, questionsPerClub, routesSection } from "../../seo/pages/careerPick.mjs";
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

describe("who and what the club quizzes ask", () => {
  type Pick = { id: string; difficulty: string };
  const careers: Pick[] = Array.from({ length: 40 }, (_, i) => ({ id: `p${String(i).padStart(2, "0")}`, difficulty: i < 12 ? "easy" : i < 28 ? "medium" : "hard" }));
  const q = (question: string, correctAnswer: string) => ({ question, correctAnswer });

  it("takes ten from easy to hard, not asked elsewhere first, then the heaviest", () => {
    const used = new Map<string, number>();
    const heavy = (cp: Pick) => Number(cp.id.slice(1));
    const one: Pick[] = pickTen(careers, { used, weight: heavy });
    const two: Pick[] = pickTen(careers, { used, weight: heavy });
    expect(one.map((c) => c.id)).toEqual(["p03", "p07", "p11", "p15", "p19", "p23", "p27", "p31", "p35", "p39"]);
    expect(new Set([...one, ...two].map((c) => c.id)).size).toBe(20);
    expect(two.map((c) => c.difficulty)).toEqual(one.map((c) => c.difficulty));
    expect(pickTen(careers.slice(0, 4))).toHaveLength(4);
  });

  it("asks a question at one club only, and never one that answers another", () => {
    const list = [q("Who left Ajax for Porto?", "Ann"), q("Ann and who else joined Ajax?", "Bob"), q("Who runs Porto?", "Cid"), q("Who built the Porto ground?", "Cid")];
    const about = (c: { slug: string }, x: { question: string }) => (x.question.toLowerCase().includes(c.slug) ? 2 : 0);
    const out: Map<string, typeof list> = questionsPerClub([{ slug: "ajax" }, { slug: "porto" }], list, about);
    expect(out.get("ajax")).toEqual([list[0]]);
    expect(out.get("porto")).toEqual([list[2]]);
  });

  it("never asks a club page something whose answer is the club, and repeats few players", () => {
    const quizQuestions = [
      { question: "Which club won the 2012 Champions League final in Munich?", correctAnswer: "Chelsea", explanation: "Chelsea won on penalties.", options: ["Chelsea", "Porto", "Lyon", "Ajax"] },
      { question: "Which club sold Raheem Sterling to Chelsea?", correctAnswer: "Manchester City", explanation: "", options: ["Manchester City", "Porto", "Lyon", "Ajax"] },
    ];
    const pages = buildPlayerPages({ quizQuestions }).pages.filter((p) => /^\/career-path-quiz\/[a-z]/.test(p.path));
    const chelsea = pages.find((p) => p.path === "/career-path-quiz/chelsea/")!;
    expect(chelsea.body).toContain("sold Raheem Sterling");
    expect(chelsea.body).toContain("10 players · 1 question<");
    expect(pages.filter((p) => p.body.includes("2012 Champions League final in Munich"))).toHaveLength(0);
    const asked = pages.flatMap((p) => [...p.body.matchAll(/aria-live="polite"><strong>(.*?)<\/strong>/g)].map((m) => m[1]));
    const times = new Map<string, number>();
    for (const a of asked) times.set(a, (times.get(a) ?? 0) + 1);
    expect(asked.length).toBeGreaterThan(700);
    expect([...times.values()].filter((n) => n > 1).length).toBeLessThan(40);
  }, 60_000);
});

describe("where a club's players came from", () => {
  const cp = (answerName: string, ...clubs: Array<string | [string]>) => ({ id: answerName, answerName, difficulty: "easy", clubs: clubs.map((c) => (typeof c === "string" ? c : { name: c[0], loan: true })) });
  const paths = [
    cp("A", "Porto", "Newcastle United", "Roma"),
    cp("B", "Porto", ["Lyon"], "Porto", "Newcastle United", ["Roma"], "Newcastle United", "Leeds"),
    cp("C", "Porto", ["Newcastle United"], "Newcastle United", "Roma"),
    cp("D", "Newcastle United", "Roma", "Newcastle United", "Roma"),
    cp("E", "Porto", ["Newcastle United"], "Roma"),
  ];

  it("counts each player once, leaves loans out and reads the club's long name", () => {
    const r = clubRoutes("Newcastle", paths);
    expect([r.count, r.first]).toEqual([4, 1]);
    expect(r.from.map((x) => [x.club, x.players.map((p) => p.answerName).join("")])).toEqual([["Porto", "ABC"]]);
    expect(r.to.map((x) => [x.club, x.players.map((p) => p.answerName).join("")])).toEqual([["Roma", "ACD"]]);
  });

  it("does not name who is asked for in the quiz above", () => {
    const html = routesSection("Newcastle", clubRoutes("Newcastle", paths), new Set(["B"]));
    expect(html).toContain("<strong>Porto (3)</strong>: A, C and one of the ten players in the quiz above.");
    expect(html).toContain("Most often to Roma: 3 of the 4 Newcastle players in our Career Path game. Loans are left out.");
    expect(html).not.toMatch(/undefined|!/);
  });

  it("leaves out moves that only look direct", () => {
    const r = clubRoutes("West Ham", [cp("Carlos Tevez", "West Ham United", ["Manchester United"], "Manchester City"), cp("X", "West Ham United", "Manchester City"), cp("Y", "West Ham United", "Manchester City")]);
    expect(r.to[0].players.map((p) => p.answerName)).toEqual(["X", "Y"]);
  });
});
