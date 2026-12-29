/** Names come from Wikidata, where anyone can type: "don panini" stood there for Carlo Parola. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import people from "../../convex/data/gridPeople.json";
import { loadPlayers } from "../../seo/data.mjs";

const { names } = JSON.parse(readFileSync("seo/playerNames.json", "utf8")) as { names: Record<string, string> };

describe("the names players are shown by", () => {
  it("look like names", () => {
    const odd = (name: string, n = name.replace(/ \((\p{Lu}[^()]+)\)$/u, "")) => /[0-9"]|\s{2}|\p{Ll}\p{Lu}$/u.test(n) || /^\p{Ll}+ \p{Ll}+$/u.test(n) || /^\p{Lu}\S+ \p{Ll}{5,}$/u.test(n) || /[()]/.test(n);
    expect(loadPlayers().players.map((p) => p.name).filter((n) => odd(n))).toEqual([]);
    expect((people.famous as [string, string, number][]).map((p) => p[1]).filter((n) => odd(n))).toEqual([]);
  });

  it("are the corrected ones on the pages and in the grid's search", () => {
    const shown = new Map(loadPlayers().players.map((p) => [p.qid, p.name]));
    const inGrid = new Map((people.famous as [string, string, number][]).map(([id, name]) => [id, name]));
    for (const [qid, name] of Object.entries(names)) {
      expect(shown.get(qid) ?? name).toBe(name);
      expect(inGrid.get(`fb_wd_${qid}`) ?? name).toBe(name);
    }
    expect(shown.get("Q28748046")).toBe("Rony");
    // A nickname others have too comes with his own name.
    expect([...shown.values()]).toContain("Mirandinha (Francisco Ernandi)");
  });
});

describe("the country a player counts for", () => {
  it("is the one he played for, not where he was born", () => {
    const nation = new Map(loadPlayers().players.map((p) => [p.name, p.nation]));
    expect(nation.get("Yıldıray Baştürk")).toBe("Turkey");
    expect(nation.get("Avraam Papadopoulos")).toBe("Greece");
    expect(nation.get("Dean Huijsen")).toBe("Spain");
  });
  it("has one spelling, and none of it garbled", () => {
    const all = [...new Set(loadPlayers().players.map((p) => p.nation).filter(Boolean))] as string[];
    expect(all.filter((n) => /Ã|People's|Democratic Republic of the|^Congo DR$|^China PR$/.test(n))).toEqual([]);
  });
});
