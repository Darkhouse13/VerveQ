/** A right answer is never refused: the men the grids' own lists leave out, and men stored twice. */
import { describe, expect, it } from "vitest";
import { allAnswers } from "../../convex/lib/gridAnswers";
import { isAmong, rightMan, sameMan } from "../../convex/lib/gridPeople";
import also from "../../convex/data/gridAlso.json";

const SHEARER = "fb_wd_Q483583";
const boxes = Object.entries(also as Record<string, string[]>);

describe("grid answers", () => {
  it("accepts Shearer for Newcastle and England", () => {
    const box = boxes.find(([key, ids]) => key.includes("fb_team_34") && /England/i.test(key) && ids.includes(SHEARER));
    expect(box).toBeDefined();
    const [row, col] = box![0].split("|");
    expect(allAnswers(row, col, ["fb_player_1"])).toEqual(expect.arrayContaining(["fb_player_1", SHEARER]));
  });

  it("leaves other boxes as they are, and never lists a man twice", () => {
    expect(allAnswers("fb_team_none", "Nowhere", ["a", "b"])).toEqual(["a", "b"]);
    const [key, ids] = boxes[0];
    const [row, col] = key.split("|");
    expect(allAnswers(row, col, ids)).toHaveLength(ids.length);
    for (const [k, list] of boxes) expect(new Set(list.map(sameMan)).size, k).toBe(list.length);
  });

  it("accepts Matthäus for Bayern and Germany, and strikers stored as forwards", () => {
    const box = (club: string, other: string) => (also as Record<string, string[]>)[`${club}|${other}`] ?? [];
    expect(box("fb_team_157", "Germany")).toContain("fb_wd_Q36386");
    expect(boxes.filter(([key]) => /\|Attacker$/.test(key)).length).toBeGreaterThan(50);
  });

  it("accepts a man in every position his own page names", () => {
    const box = (name: string, position: string) => boxes.some(([key, ids]) => key.endsWith(`|${position}`) && ids.includes(name));
    expect(box("fb_player_306", "Attacker")).toBe(true); // Mohamed Salah
    expect(box("fb_player_193313", "Midfielder")).toBe(true); // Zinedine Zidane
    expect(box("fb_wd_Q17515", "Defender")).toBe(false); // Diego Maradona
  });

  it("knows Kaká by either of his rows, and not the defender of the same name", () => {
    expect(isAmong(["fb_wd_Q531814"], "fb_player_105404")).toBe(true);
    expect(isAmong(["fb_wd_Q531814"], "fb_player_96501")).toBe(false);
  });

  it("counts a name for the man it fits, when two look the same in the search", () => {
    const [ours, unknown] = ["fb_player_521", "fb_player_147229"]; // Robert Lewandowski, born 1988 and 1974
    expect(rightMan(["x", ours], unknown)).toBe(ours);
    expect(rightMan(["x", ours], ours)).toBe(ours);
    expect(rightMan(["x"], unknown)).toBeNull();
    expect(rightMan(["fb_player_128384"], "fb_player_281408")).toBe("fb_player_128384"); // Vitinha of Paris, Vítinha of Genoa
    // Another country is another line in the search.
    expect(rightMan(["fb_player_157"], "fb_player_47237")).toBeNull(); // Luis Suárez, Uruguay and Colombia
  });

  it("accepts the lesser known players that were refused", () => {
    const box = (club: string, other: string) => (also as Record<string, string[]>)[`${club}|${other}`] ?? [];
    expect(box("fb_team_91", "Germany")).toContain("fb_player_386276"); // Paris Brunner, Monaco
    expect(box("fb_team_80", "fb_team_40")).toContain("fb_player_162590"); // Tyler Morton, Lyon and Liverpool
  });
});
