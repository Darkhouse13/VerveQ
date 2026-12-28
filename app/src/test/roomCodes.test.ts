import { describe, expect, it } from "vitest";
import { ARENA_CODE_ALPHABET } from "../../convex/challengeArenas";
import { withFriends } from "../../seo/lib.mjs";

describe("room codes", () => {
  it("use nothing that is heard or read as something else", () => {
    expect(new Set(ARENA_CODE_ALPHABET).size).toBe(16); // a byte picks each equally often
    for (const alike of ["BCDEGPTVZ", "MN", "FS", "AJ", "QU", "O0", "I1L", "S5", "B8", "Z2"]) {
      expect([...ARENA_CODE_ALPHABET].filter((c) => alike.includes(c)).length, alike).toBeLessThanOrEqual(1);
    }
  });
});

describe("the way to a room on a game's page", () => {
  it("stands in the opening block, in the page's language", () => {
    const body = '<div class="seo-hero"><h1>Jeu</h1></div>\n<h2>Plus</h2>';
    const out = withFriends(body, "fr");
    expect(out).toContain('href="/arena?ref=seo_friends_fr"');
    expect(out.indexOf("/arena")).toBeLessThan(out.indexOf("</div>"));
    expect(out.indexOf("/arena")).toBeGreaterThan(out.indexOf("</h1>"));
    expect(() => withFriends("<h2>No hero</h2>", "en")).toThrow();
  });
});
