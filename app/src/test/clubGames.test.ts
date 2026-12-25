/** Games per club on the who-played-for pages: the sums are right, and no ranking is made from a list with holes. */
import { describe, expect, it } from "vitest";
import { loadPlayers } from "../../seo/data.mjs";
import { buildPlayerPages, mostGames } from "../../seo/pages/players.mjs";

const pages = buildPlayerPages().pages.filter((p) => /^\/who-played-for\/.+-and-/.test(p.path));
const withMost = pages.filter((p) => /Most games for|with the most games for/.test(p.body));
interface Row { p: { name: string }; c: { games: number | null; gamesAtMost: number } }
const row = (name: string, games: number | null, gamesAtMost = games ?? Infinity): Row => ({ p: { name }, c: { games, gamesAtMost } });
const rank = (...list: Row[]) => mostGames(list, (r) => [r.c])?.top.map((x) => x.n) ?? null;
const five = [row("a", 10), row("b", 50), row("c", 30), row("d", 20), row("e", 40)];

describe("games per club", () => {
  it("never names a first place someone uncounted could hold", () => {
    expect(rank(...five)).toEqual([50, 40, 30, 20, 10]);
    expect(rank(...five, row("f", null))).toBeNull(); // years unknown: he could be first
    expect(rank(...five, row("f", null, 200))).toBeNull(); // five years there
    expect(rank(...five, row("f", null, 25))).toEqual([50, 40, 30]); // fourth at best
    expect(rank(...five, row("f", 50))).toBeNull(); // two men in first place
  });

  it("adds the two clubs up right on every page that ranks them", () => {
    expect(withMost.length).toBeGreaterThan(200);
    let sums = 0;
    for (const p of withMost) for (const m of p.body.matchAll(/<\/strong>: (\d+) games? \(\D*?(\d+), .*? (\d+)\)<\/li>/g)) {
      expect(Number(m[1]), p.path).toBe(Number(m[2]) + Number(m[3]));
      sums++;
    }
    expect(sums).toBeGreaterThan(500);
  });

  it("answers the question people type, league games only, and says what it covers", () => {
    const p = pages.find((x) => x.path === "/who-played-for/atletico-madrid-and-barcelona/")!;
    const faq = JSON.stringify(p.jsonLd);
    expect(faq).toContain("Which player has the most combined appearances for Atlético Madrid and Barcelona?");
    expect(faq).toContain("league games only");
    expect(p.body).toMatch(/Counted for (all \d+|\d+ of the \d+) players/);
  });

  it("gives a man at Real and at Atlético two different numbers", () => {
    const courtois = loadPlayers().players.find((p) => p.name === "Thibaut Courtois")!;
    const of = (slug: string) => courtois.clubs.find((c) => c.slug === slug)?.games ?? 0;
    expect(of("atletico-madrid")).toBe(111);
    expect(of("real-madrid")).toBeGreaterThan(200);
    expect(of("real-madrid")).toBeLessThan(300);
  });

  it("knows the country of men our source leaves open, by the senior team they played for", () => {
    const nation = (name: string) => loadPlayers().players.find((p) => p.name === name)?.nation;
    expect(nation("Xavi")).toBe("Spain");
    expect(nation("Kevin De Bruyne")).toBe("Belgium");
    expect(nation("Bobby Charlton")).toBe("England");
    expect(nation("Ferenc Puskás")).toBe("Hungary"); // 85 caps, and 4 for Spain
    expect(nation("Jermaine Pennant")).toBeNull(); // youth teams only
  });
});
