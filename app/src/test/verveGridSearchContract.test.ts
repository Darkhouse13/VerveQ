import people from "../../convex/data/gridPeople.json";
import { countMen, famousNamed, isAmong } from "../../convex/lib/gridPeople";
import { describe, expect, it } from "vitest";

import {
  buildRosterSearchPrefixes,
  rankRosterSearchResults,
} from "../../convex/verveGrid";

/**
 * VerveGrid search must behave like a full-roster autocomplete, not an answer
 * oracle: results are ranked by name and fame, never by the box, and the only exclusion
 * is players already locked into other cells. Correctness is decided on
 * lock-in (submitGuess), never in search.
 */

const roster = [
  { externalId: "fb_1", name: "B. Foster", position: "Goalkeeper", nationality: "England" },
  { externalId: "fb_2", name: "Jack Butland", position: "Goalkeeper", nationality: "England" },
  { externalId: "fb_3", name: "Maik Taylor", position: "Goalkeeper", nationality: "Northern Ireland" },
  { externalId: "fb_4", name: "Lionel Messi", position: "Attacker", nationality: "Argentina" },
  { externalId: "fb_5", name: "Fostino Unrelated", position: "Defender", nationality: "Italy" },
];

describe("buildRosterSearchPrefixes", () => {
  it("probes the query as typed plus a title-cased variant", () => {
    expect(buildRosterSearchPrefixes("butland")).toEqual(["butland", "Butland"]);
    expect(buildRosterSearchPrefixes("jack butland")).toEqual([
      "jack butland",
      "Jack Butland",
    ]);
  });

  it("collapses duplicate variants and trims whitespace", () => {
    expect(buildRosterSearchPrefixes("  Foster ")).toEqual(["Foster"]);
    expect(buildRosterSearchPrefixes("   ")).toEqual([]);
  });
});

describe("rankRosterSearchResults", () => {
  it("finds a man by what he is called besides the names in his row", () => {
    const rony = { externalId: "fb_wd_X1", name: "Ronielson da Silva Barbosa", firstName: "Ronielson", lastName: "da Silva Barbosa" };
    expect(rankRosterSearchResults([rony], "rony")).toEqual([]);
    expect(rankRosterSearchResults([{ ...rony, searchText: "ronielson da silva barbosa rony" }], "Rôny")).toHaveLength(1);
  });

  it("matches surnames of abbreviated stored names", () => {
    const results = rankRosterSearchResults(roster, "foster");
    expect(results.map((r) => r.externalId)).toContain("fb_1");
  });

  it("returns famous players regardless of cell validity (no oracle)", () => {
    const results = rankRosterSearchResults(roster, "messi");
    expect(results.map((r) => r.name)).toEqual(["Lionel Messi"]);
  });

  it("ranks prefix matches first and dedupes by externalId", () => {
    const withDupes = [...roster, roster[0]];
    const results = rankRosterSearchResults(withDupes, "fost");
    expect(results.filter((r) => r.externalId === "fb_1")).toHaveLength(1);
    expect(results[0].name).toBe("Fostino Unrelated"); // normalized prefix match leads
  });

  it("excludes players already locked into other cells", () => {
    const results = rankRosterSearchResults(roster, "butland", new Set(["fb_2"]));
    expect(results.map((r) => r.externalId)).not.toContain("fb_2");
  });

  it("caps the result list", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      externalId: `fb_x${i}`,
      name: `Fosterson ${i}`,
    }));
    expect(rankRosterSearchResults(many, "foster")).toHaveLength(10);
  });
});

/**
 * The roster stores abbreviated display names ("H. Kane") with the real given
 * name in firstName and a possibly-compound surname in lastName ("Braut
 * Haaland"). Search must reach players by their well-known full name and by any
 * surname token — not just the stored abbreviation. (Regression: "Harry Kane"
 * and even "Haaland" used to return nothing.)
 */
describe("rankRosterSearchResults — full names & compound surnames", () => {
  const stars = [
    {
      externalId: "kane",
      name: "H. Kane",
      firstName: "Harry Edward",
      lastName: "Kane",
      nationality: "England",
    },
    {
      externalId: "haaland",
      name: "E. Haaland",
      firstName: "Erling",
      lastName: "Braut Haaland",
      nationality: "Norway",
    },
    {
      externalId: "bellingham",
      name: "J. Bellingham",
      firstName: "Jude Victor William",
      lastName: "Bellingham",
      nationality: "England",
    },
    {
      externalId: "messi",
      name: "Lionel Messi",
      firstName: "Lionel Andrés",
      lastName: "Messi",
      nationality: "Argentina",
    },
  ];

  it("finds an abbreviated player by their full name", () => {
    expect(rankRosterSearchResults(stars, "Harry Kane").map((r) => r.externalId)).toContain("kane");
    expect(
      rankRosterSearchResults(stars, "Jude Bellingham").map((r) => r.externalId),
    ).toContain("bellingham");
  });

  it("finds a player by a non-leading compound-surname token", () => {
    expect(rankRosterSearchResults(stars, "Haaland").map((r) => r.externalId)).toContain("haaland");
    expect(
      rankRosterSearchResults(stars, "Erling Haaland").map((r) => r.externalId),
    ).toContain("haaland");
  });

  it("still finds by surname alone", () => {
    expect(rankRosterSearchResults(stars, "kane").map((r) => r.externalId)).toContain("kane");
  });

  it("tolerates a typo in a longer surname", () => {
    expect(
      rankRosterSearchResults(stars, "Bellinghan").map((r) => r.externalId),
    ).toContain("bellingham");
  });
});

/** Until 2026-12-25 "silva" listed Silvan Hefti first and Thiago Silva nowhere. */
describe("the names people know come first", () => {
  const { twins, famous } = people as unknown as { twins: [string, string][]; famous: [string, string, number][] };
  const row = (name: string) => ({ externalId: famous.find((f) => f[1] === name)![0], name });
  const first = (typed: string) => famousNamed(typed, 10).map((p) => p.name);

  it("finds a star by his surname, his short name or a plain keyboard", () => {
    expect(first("silva").slice(0, 3)).toEqual(["David Silva", "Thiago Silva", "Bernardo Silva"]);
    expect(first("martinez").slice(0, 2)).toEqual(["Lautaro Martínez", "Emiliano Martínez"]);
    expect(first("ronaldo").slice(0, 2)).toEqual(["Cristiano Ronaldo", "Ronaldo Nazário"]);
    expect(first("xavi")[0]).toBe("Xavi");
    expect(first("odegaard")[0]).toBe("Martin Ødegaard");
    expect(first("son")[0]).toBe("Son Heung-min");
    expect(first("neymar jr")[0]).toBe("Neymar");
    expect(first("messi")[0]).toBe("Lionel Messi");
  });

  it("ranks him over an unknown whose name begins with the same letters", () => {
    const hefti = { externalId: "fb_player_x1", name: "Silvan Hefti" };
    expect(rankRosterSearchResults([hefti, row("Thiago Silva")], "silva").map((r) => r.name)).toEqual(["Thiago Silva", "Silvan Hefti"]);
  });

  it("guesses at a slip only when nothing fits", () => {
    const rows = [row("N'Golo Kanté"), { externalId: "x1", name: "Cédric Kanté" }, { externalId: "x2", name: "Ibrahima Kanté" }, row("Harry Kane")];
    expect(rankRosterSearchResults(rows, "kante").map((r) => r.name)).not.toContain("Harry Kane");
    expect(rankRosterSearchResults([row("Harry Kane")], "kanr").map((r) => r.name)).toEqual(["Harry Kane"]);
  });

  it("takes a man with two rows for one man, in the list and in the box", () => {
    const [second, shown] = twins.find((t) => t[1] === famous.find((f) => f[1] === "Louis Saha")![0])!;
    expect(rankRosterSearchResults([{ externalId: shown, name: "Louis Saha" }, { externalId: second, name: "Louis Saha" }], "saha")).toHaveLength(1);
    expect(isAmong([second], shown)).toBe(true);
    expect(isAmong([shown], second)).toBe(true);
    expect(isAmong([shown], "fb_player_x1")).toBe(false);
    expect(countMen([shown, second, "fb_player_x1"])).toBe(2);
    const drops = new Set(twins.map((t) => t[0]));
    expect(drops.size).toBe(twins.length);
    expect(twins.some((t) => drops.has(t[1]))).toBe(false);
  });
});
