import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { nearestGame } from "@/lib/nearestGame";

const app = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../App.tsx"), "utf8");

describe("a mistyped game address", () => {
  it.each([
    ["/letter", "/missing-letters"],
    ["/lettre", "/missing-letters"],
    ["/latters", "/missing-letters"],
    ["/lettets", "/missing-letters"],
    ["/Letters.", "/missing-letters"],
    ["/names", "/missing-letters"],
    ["/missing-leters/", "/missing-letters"],
    ["/oldr", "/whos-older"],
    ["/who-is-older", "/whos-older"],
    ["/careerpath", "/career-path"],
    ["/forgoten", "/forgotten-club"],
    ["/clubs", "/forgotten-club"],
    ["/top-ten", "/top-10"],
    ["/topten", "/top-10"],
    ["/verve-gird", "/verve-grid"],
    ["/higherorlower", "/higher-lower"],
  ])("%s opens %s", (typed, game) => expect(nearestGame(typed)).toBe(game));

  it("leaves everything else on the page-not-found screen", () => {
    for (const p of ["/", "/v2", "/players", "/wp-admin", "/sitemap.rss", "/login.php", "/admin", "/games/letter", "/robots", "/blog", "/colder/x", "/contact"]) {
      expect(nearestGame(p), p).toBeNull();
    }
  });

  it("only sends people to pages that exist", () => {
    for (const typed of ["letters", "older", "forgotten", "career", "dailyquiz", "survive", "grid", "higherlower", "thedraw", "blitzquiz", "top-ten"]) {
      expect(app).toContain(`path="${nearestGame(`/${typed}`)}"`);
    }
  });
});
