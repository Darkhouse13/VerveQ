/** The grid a reader gets after "Who played for Bayern Munich and Barcelona?" has those clubs on it. */
import { describe, expect, it } from "vitest";
import { GRID_CLUBS, askForClub, clubSlug, clubsFor } from "@/lib/gridClub";
import { clubKit } from "@/components/shell/play/attic/clubKit";
import { against, axisNames, closest, familiar, likeliest, mostlyCountries, neighbours, unseen, wantedScore, enough } from "../../convex/lib/gridWanted";
import { tiersUpFrom } from "../../convex/lib/gameDifficulty";

const team = (label: string) => ({ type: "team", label });
const country = (label: string) => ({ type: "nationality", label });
const crossing = { rows: [team("Bayern Munich"), team("Lyon")], cols: [team("Barcelona"), team("West Ham United")] };
const besides = { rows: [team("Bayern Munich"), team("Barcelona")], cols: [country("France"), { type: "position", label: "Goalkeeper" }] };
const one = { rows: [team("Paris Saint-Germain")], cols: [team("Barcelona")] };
const none = { rows: [team("Cologne")], cols: [country("Spain")] };
const score = (b: typeof crossing | typeof besides, ...w: string[]) => wantedScore(axisNames(b as never), w);

describe("a grid with the clubs somebody looked up", () => {
  it("prefers the very box, then both clubs, then one", () => {
    expect(score(crossing, "bayern-munich", "barcelona")).toBe(3);
    expect(score(crossing, "barcelona", "bayern-munich")).toBe(3);
    expect(score(besides, "bayern-munich", "barcelona")).toBe(2);
    expect(score(one, "bayern-munich", "barcelona")).toBe(1);
    expect(score(none, "bayern-munich", "barcelona")).toBe(0);
    const names = (b: typeof crossing) => axisNames(b as never);
    expect(closest([one, besides, none, crossing] as never[], names as never, ["bayern-munich", "barcelona"])).toEqual([crossing]);
    expect(closest([none, one] as never[], names as never, ["bayern-munich", "barcelona"])).toEqual([one]);
  });

  it("knows a club by the name the page uses, and a country beside a club", () => {
    expect(score(crossing, "west-ham")).toBe(1);
    expect(score(none, "fc-koln")).toBe(1);
    expect(score(besides, "bayern-munich", "france")).toBe(3);
    // Not a club whose name only starts the same way.
    expect(score(crossing, "valencia-mestalla")).toBe(0);
    expect(score(crossing, "bay")).toBe(0);
  });

  it("asks for nothing it cannot have", () => {
    expect(closest([none] as never[], ((b: typeof crossing) => axisNames(b as never)) as never, ["guarani"])).toEqual([]);
    // A catalog written before the names were kept.
    expect(closest([{}] as never[], ((b: object) => b) as never, ["arsenal"])).toEqual([]);
  });
});

describe("an Easy grid is one people want to play", () => {
  const names = (b: { r: string[]; c: string[] }) => b;
  const big = { r: ["real-madrid", "chelsea", "roma"], c: ["brazil", "sevilla", "marseille"] };
  const byPlace = { r: ["internacional", "stuttgart", "blackburn-rovers"], c: [] };
  const small = { r: ["genoa", "torino", "chelsea"], c: ["marseille", "monaco", "parma"] };

  it("keeps those where at least half the names are known by everyone", () => {
    expect(familiar([big, byPlace, small], names)).toEqual([big]);
  });

  it("counts the rivals of the club somebody chose as names they know", () => {
    const home = { r: ["corinthians", "santos", "botafogo"], c: ["brazil", "gremio", "palmeiras"] };
    const far = { r: ["corinthians", "lorient", "metz"], c: ["nice", "granada", "brazil"] };
    expect(familiar([home, far], names, neighbours("corinthians"))).toEqual([home]);
    expect(familiar([home, far, big], names)).toEqual([big]);
    expect(neighbours("real-madrid")).toEqual(["real-madrid"]);
  });

  it("still gives a grid when there is no such one", () => {
    expect(familiar([byPlace, small], names)).toEqual([byPlace, small]);
  });
});

describe("another grid", () => {
  const names = (b: { r: string[]; c: string[] }) => b;
  const a = { r: ["roma", "chelsea"], c: ["brazil"] };
  const b = { r: ["roma", "arsenal"], c: ["brazil"] };

  it("is not one of the last ones, though it lay on its side", () => {
    expect(unseen([a, b], names, [{ r: ["brazil"], c: ["chelsea", "roma"] }])).toEqual([b]);
  });

  it("is never the one on screen while there are two", () => {
    expect(unseen([a, b], names, [a, b, a])).toEqual([b]);
    expect(unseen([a, b], names, [b, a])).toEqual([a]);
  });

  it("may come again when there is no other", () => {
    expect(unseen([a], names, [a])).toEqual([a]);
  });
});

describe("the grid somebody is likeliest to play", () => {
  const names = (b: { r: string[]; c: string[] }) => b;
  const grid = (r: string, c: string) => ({ r: r.split(" "), c: c.split(" ") });
  const famous = grid("real-madrid chelsea juventus", "brazil spain france");
  const mixed = grid("real-madrid rennes sevilla", "brazil uruguay france");
  const brazil = grid("santos palmeiras gremio", "brazil flamengo cruzeiro");
  const all = [mixed, famous, brazil, mixed, mixed];

  it("is one of famous names, for somebody new", () => {
    expect(likeliest(all, names, [])).toEqual([famous]);
    // All as good: any of them.
    expect(likeliest([famous, famous, famous], names, [])).toHaveLength(3);
  });

  it("is one of the clubs next to the one they chose", () => {
    expect(likeliest(all, names, [], neighbours("santos"))).toContain(brazil);
  });

  it("follows what they play and what they swap", () => {
    const had = Array.from({ length: 30 }, (_, i) => (i % 3 ? { ...famous, played: false } : { ...brazil, played: true }));
    expect(likeliest(all, names, had)).toEqual([brazil]);
    expect(likeliest(all, names, had.map((g) => ({ ...g, played: !g.played })))).toEqual([famous]);
  });

  it("leaves the famous ones first when they swap everything, and always gives one", () => {
    expect(likeliest(all, names, Array(40).fill({ ...mixed, played: false }))).toEqual([famous]);
    expect(likeliest([mixed], names, [{ ...mixed, played: true }])).toEqual([mixed]);
    expect(likeliest([], names, [])).toEqual([]);
    // A catalog from before the names were kept.
    expect(likeliest([{}, {}], (b) => b, [])).toHaveLength(2);
  });
});

describe("the sort of grid that is dealt", () => {
  const grids = [...Array(50).fill("nationality"), ...Array(50).fill("team")] as (string | undefined)[];
  const own = (s: string | undefined) => s;
  /** How many of 800 draws set clubs against clubs. */
  const clubs = (played: string[]) =>
    Array.from({ length: 800 }, (_, i) => mostlyCountries(grids, own, played, () => i / 800)[0]).filter((s) => s === "team").length;

  it("is clubs against countries seven times in eight", () => {
    expect(clubs([])).toBe(100);
    expect(against({ cols: [country("France")] })).toBe("nationality");
    // One country among clubs makes the same easy boxes.
    expect(against({ cols: [team("Barcelona"), country("Brazil")] })).toBe("nationality");
    expect(against({ cols: [team("Barcelona"), team("Roma")] })).toBe("team");
  });

  it("follows what somebody plays to the end", () => {
    expect(clubs(Array(12).fill("team"))).toBeGreaterThan(500);
    expect(clubs(Array(12).fill("nationality"))).toBe(40);
  });

  it("is whatever is left when one sort runs out, or was never kept", () => {
    expect(mostlyCountries(["team"], own, [], () => 0.9)).toEqual(["team"]);
    expect(mostlyCountries([undefined, undefined], own, [], () => 0.9)).toHaveLength(2);
  });
});

describe("the clubs a player can ask for", () => {
  it("are found on the grids by their names", () => {
    for (const club of GRID_CLUBS) expect(wantedScore(axisNames({ rows: [team(club)], cols: [] }), [clubSlug(club)])).toBe(1);
  });

  it("start with the ones at home where the phone's language is spoken, and none is lost", () => {
    expect(clubsFor("pt-BR").slice(0, 3)).toEqual(["Flamengo", "Corinthians", "São Paulo"]);
    expect(clubsFor("es-AR")[0]).toBe("River Plate");
    expect(clubsFor("es-ES")[0]).toBe("Real Madrid");
    expect(clubsFor("tr")[0]).toBe("Galatasaray");
    for (const l of ["pt-BR", "pt-PT", "es-MX", "tr-TR", "fr-FR", "de", "it-IT", "nl-NL", "en-GB", ""]) expect([...clubsFor(l)].sort()).toEqual([...GRID_CLUBS].sort());
  });

  it("are asked for by themselves once on a device", () => {
    localStorage.clear();
    expect([askForClub(), askForClub()]).toEqual([true, false]);
  });

  it("all have colours for their plate", () => {
    expect(GRID_CLUBS.filter((c) => !clubKit(c))).toEqual([]);
  });
});

describe("a club with few grids of the level asked for", () => {
  const grids = [...Array(5).fill("easy"), ...Array(11).fill("intermediate"), ...Array(7).fill("hard")] as ("easy" | "intermediate" | "hard")[];
  const find = (tiers: Set<string>) => grids.filter((d) => tiers.has(d));

  it("borrows from the next level, and no further than it has to", () => {
    expect(enough(tiersUpFrom("easy"), 10, find)).toHaveLength(16);
    expect(enough(tiersUpFrom("easy"), 4, find)).toHaveLength(5);
    expect(enough(tiersUpFrom("easy"), 20, find)).toHaveLength(23);
  });

  it("gives what there is when that is never enough", () => {
    expect(enough(tiersUpFrom("easy"), 99, find)).toHaveLength(23);
    expect(enough(tiersUpFrom("easy"), 10, () => [])).toEqual([]);
  });
});
