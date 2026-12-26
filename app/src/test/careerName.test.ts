/** Who knows the player is not beaten by his spelling, and another man's name is not his. Real guesses that were refused, or wrongly let through. */
import { describe, expect, it } from "vitest";
import careers from "../../convex/data/football_career_paths.json";
import { buildCareerPathAnswerAliases } from "../../convex/careerPath";
import { levenshteinDistance } from "../../convex/lib/fuzzy";
import { namesHim } from "../../convex/lib/careerName";

const entries = careers as { id: string; answerName: string; acceptedAnswers?: string[] }[];
const says = (guess: string, answer: string) => {
  const e = entries.find((x) => x.answerName === answer);
  if (!e) throw new Error(`${answer} is not in the game`);
  return namesHim(guess, answer, buildCareerPathAnswerAliases(answer, e.acceptedAnswers)).verdict;
};

describe("Career Path: is it him?", () => {
  it.each([
    ["Son", "Son Heung-min"], ["heung min son", "Son Heung-min"], ["hueng min son", "Son Heung-min"], ["trent", "Trent Alexander-Arnold"], ["Zlatan", "Zlatan Ibrahimović"],
    ["vinicius", "Vinícius Júnior"], ["de jong frenki", "Frenkie de Jong"], ["Ivan Ramiro cordoba", "Iván Córdoba"], ["kang in lee", "Lee Kang-in"],
    ["mbuemo", "Bryan Mbeumo"], ["marhez", "Riyad Mahrez"], ["carzola", "Santi Cazorla"], ["hojberg", "Pierre-Emile Højbjerg"], ["Allison", "Alisson Becker"],
    ["scholterback", "Nico Schlotterbeck"], ["osimehn", "Victor Osimhen"], ["dias", "Luis Díaz"], ["jimenez", "Santiago Giménez"],
  ])("%s is %s", (guess, answer) => expect(says(guess, answer)).toBe("right"));

  it.each([["Kane", "Sadio Mané"], ["saka", "Kaká"], ["gvardiol", "Pep Guardiola"], ["messi", "Guillermo Ochoa"], ["idk", "Edwin van der Sar"], ["kaka", "Dida"], ["s", "Emile Smith Rowe"], ["", "Dida"], ["van der sar", "Robin van Persie"]])(
    "%s is not %s, and not close",
    (guess, answer) => expect(says(guess, answer)).toBe("wrong"),
  );

  it("asks for the rest when others share his first name, and says so when it is nearly spelled", () => {
    expect(says("Thiago", "Thiago Alcântara")).toBe("first");
    expect(says("bruno", "Bruno Fernandes")).toBe("first");
    expect(says("peter smhiceal", "Peter Schmeichel")).toBe("close");
    expect(says("karvashelia", "Khvicha Kvaratskhelia")).toBe("close");
  });

  it("accepts every player by his full name, his surname and every name on file", () => {
    const refused = entries.flatMap((e) => {
      const last = e.answerName.split(/\s+/).at(-1)!;
      const aliases = buildCareerPathAnswerAliases(e.answerName, e.acceptedAnswers);
      return [e.answerName, last, ...(e.acceptedAnswers ?? [])].filter((n) => namesHim(n, e.answerName, aliases).verdict !== "right").map((n) => `${e.answerName}: ${n}`);
    });
    expect(refused).toEqual([]);
  });

  it("counts two swapped letters as one slip", () => {
    expect(levenshteinDistance("marhez", "mahrez")).toBe(1);
    expect(levenshteinDistance("osihmen", "osimhen")).toBe(1);
    expect(levenshteinDistance("abc", "ca")).toBe(3);
    expect(levenshteinDistance("kane", "mane")).toBe(1);
  });
});
