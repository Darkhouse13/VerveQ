/** "At Chelsea in December 2026": who a club-and-country page says is there, and who is out on loan. */
import { describe, expect, it } from "vitest";
import { buildPlayerPages, whoIsThere } from "../../seo/pages/players.mjs";

const pages = new Map(buildPlayerPages().pages.map((p) => [p.path, p.body]));
const plain = (path: string) => (pages.get(path) ?? "").replace(/<[^>]+>/g, "");

describe("who is at the club now", () => {
  it("is told apart from who is out on loan", () => {
    const text = plain("/who-played-for/chelsea-and-france/");
    const [, here, lent] = text.match(/at Chelsea in \w+ \d{4}: ([^.]+)\. Out on loan: (.+)\./) ?? [];
    expect(here).toContain("Malo Gusto");
    expect(lent).toContain("Axel Disasi (Crystal Palace)");
    expect(here).not.toContain("Disasi");
    expect(text).toContain("on loan at Napoli");
  });

  it("is nobody only when every one of them is known to have left", () => {
    const left = { p: { qid: "Q0", name: "Left" }, c: { qid: "Q1", spells: [{ start: 2001, end: 2004 }] } };
    const unknown = { p: { qid: "Q0", name: "Unknown" }, c: { qid: "Q1", spells: [{ start: 2024 }] } };
    expect(whoIsThere([left])).toMatchObject({ here: [], lent: [], sure: true });
    expect(whoIsThere([left, unknown]).sure).toBe(false);
  });

  it("never names one man as both", () => {
    let seen = 0;
    for (const [path] of pages) {
      const m = plain(path).match(/Of these \d+, at .+? in \w+ \d{4}: ([^.]+)\. Out on loan: ([^\n]+)\./);
      if (!m) continue;
      seen += 1;
      for (const name of m[2].split(/, | and /)) expect(m[1].split(/, | and /), path).not.toContain(name.replace(/ \(.*/, ""));
    }
    expect(seen).toBeGreaterThan(20);
  });
});
