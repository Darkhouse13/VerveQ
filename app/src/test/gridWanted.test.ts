/** The grid a reader gets after "Who played for Bayern Munich and Barcelona?" has those clubs on it. */
import { describe, expect, it } from "vitest";
import { axisNames, closest, familiar, wantedScore } from "../../convex/lib/gridWanted";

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

  it("still gives a grid when there is no such one", () => {
    expect(familiar([byPlace, small], names)).toEqual([byPlace, small]);
  });
});
