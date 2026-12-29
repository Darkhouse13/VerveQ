/** Names come from Wikidata, where anyone can type: "don panini" stood there for Carlo Parola. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import people from "../../convex/data/gridPeople.json";
import { loadPlayers } from "../../seo/data.mjs";

const { names } = JSON.parse(readFileSync("seo/playerNames.json", "utf8")) as { names: Record<string, string> };

describe("the names players are shown by", () => {
  it("look like names", () => {
    const odd = (n: string) => /[0-9"()]|\s{2}|\p{Ll}\p{Lu}$/u.test(n) || /^\p{Ll}+ \p{Ll}+$/u.test(n) || /^\p{Lu}\S+ \p{Ll}{5,}$/u.test(n);
    expect(loadPlayers().players.map((p) => p.name).filter(odd)).toEqual([]);
    expect((people.famous as [string, string, number][]).map((p) => p[1]).filter(odd)).toEqual([]);
  });

  it("are the corrected ones on the pages and in the grid's search", () => {
    const shown = new Map(loadPlayers().players.map((p) => [p.qid, p.name]));
    const inGrid = new Map((people.famous as [string, string, number][]).map(([id, name]) => [id, name]));
    for (const [qid, name] of Object.entries(names)) {
      expect(shown.get(qid) ?? name).toBe(name);
      expect(inGrid.get(`fb_wd_${qid}`) ?? name).toBe(name);
    }
    expect(shown.get("Q28748046")).toBe("Rony");
  });
});
