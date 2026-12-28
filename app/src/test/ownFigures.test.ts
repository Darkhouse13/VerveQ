/** Our own figures on the public pages: the same numbers in every language. */
import { describe, expect, it } from "vitest";
import { blitzFigures, leagueNumbers, olderScores } from "../../seo/pages/ownFigures.mjs";

const LANGS = ["en", "fr", "es", "pt"];
const numbers = (html: string) => html.replace(/<[^>]+>/g, " ").match(/\d+(?:[/]\d+)?/g) ?? [];

describe("our own figures", () => {
  it.each([["league numbers", leagueNumbers], ["scores in Who's Older", olderScores], ["best rounds", blitzFigures]] as const)("%s are the same in every language", (_, build) => {
    const [en, ...rest] = LANGS.map((lang) => build(lang) as string);
    for (const html of rest) {
      // 1,146 is written "1 146" and "1.146" elsewhere: both give 1 and 146.
      expect(numbers(html).sort()).toEqual(numbers(en).sort());
      expect(html.match(/<tr>/g)?.length).toBe(en.match(/<tr>/g)?.length);
      expect(html).not.toMatch(/!|undefined/);
    }
  });

  it("says what the table adds up to", () => {
    const html = olderScores("en") as string;
    // 27 + 313 = 340 of 1,146 have eight or more: with eight you beat seven in ten.
    expect(Math.round((100 * (1146 - 340)) / 1146)).toBe(70);
    expect(Math.round(1146 / 27)).toBe(42);
    expect(html).toContain("one player in 42");
  });
});
