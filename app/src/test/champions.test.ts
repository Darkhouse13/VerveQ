/** The champions table on the league quiz pages: every row adds up, and it says the same in every language. */
import { describe, expect, it } from "vitest";
import { CHAMPIONS, championsSection } from "../../seo/pages/champions.mjs";

const LANGS = ["en", "fr", "es", "pt"];
const numbers = (html: string) => html.replace(/<[^>]+>/g, " ").match(/\d+/g) ?? [];

describe.each(Object.keys(CHAMPIONS))("%s", (slug) => {
  const rows = CHAMPIONS[slug];

  it("has every season once, and points that add up", () => {
    expect(rows.map((r) => r[0])).toEqual(rows.map((_, i) => 2010 + i));
    for (const [year, club, points, won, drawn, lost, scored, conceded] of rows) {
      expect(points, `${club} ${year}`).toBe(3 * won + drawn);
      expect(scored).toBeGreaterThan(conceded);
      const matches = slug.startsWith("bundesliga") || (slug.startsWith("ligue-1") && year >= 2023) ? 34 : 38;
      // Ligue 1 stopped in March 2020.
      expect(won + drawn + lost).toBe(slug.startsWith("ligue-1") && year === 2019 ? 27 : matches);
    }
  });

  it("says the same in every language", () => {
    const [en, ...rest] = LANGS.map((lang) => championsSection(slug, lang));
    expect(en.match(/<tr>/g)).toHaveLength(rows.length + 1);
    for (const html of [en, ...rest]) {
      expect(numbers(html).sort()).toEqual(numbers(en).sort());
      expect(html).not.toMatch(/!|undefined/);
    }
  });
});

it("is on the league pages only", () => {
  expect(championsSection("goalkeeper-quiz-questions")).toBe("");
});
