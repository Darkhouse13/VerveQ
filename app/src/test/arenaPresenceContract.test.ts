import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ARENA_AWAY_AFTER_MS, ARENA_AWAY_GRACE_MS, isArenaPlayerAway } from "@/lib/arena";
import { AWAY_AFTER_MS, AWAY_GRACE_MS } from "../../convex/challengeArenas";

// docs/OPEN_BUGS.md #4 (2026-11-04): presence in live rooms.
describe("arena presence", () => {
  it("marks a player away after two missed heartbeats, or a few seconds after they put the room away", () => {
    const now = 1_000_000;
    expect(isArenaPlayerAway({ left: false, lastSeenAt: now - 10_000 }, now)).toBe(false);
    expect(isArenaPlayerAway({ left: false, lastSeenAt: now - ARENA_AWAY_AFTER_MS - 1 }, now)).toBe(true);
    expect(isArenaPlayerAway({ left: false, lastSeenAt: null }, now)).toBe(false);
    expect(isArenaPlayerAway({ left: true, lastSeenAt: 0 }, now)).toBe(false);
    expect(isArenaPlayerAway({ left: false, lastSeenAt: now, awaySince: now - 3_000 }, now)).toBe(false);
    expect(isArenaPlayerAway({ left: false, lastSeenAt: now, awaySince: now - 5_001 }, now)).toBe(true);
    // The screen says away exactly when the server stops waiting.
    expect([ARENA_AWAY_AFTER_MS, ARENA_AWAY_GRACE_MS]).toEqual([AWAY_AFTER_MS, AWAY_GRACE_MS]);
  });

  it("the web room heartbeats while visible and the lobby shows Away", () => {
    const screen = readFileSync("src/pages/shell/play/ArenaPlayScreen.tsx", "utf8");
    expect(screen).toContain("api.challengeArenas.heartbeat");
    expect(screen).toContain('document.visibilityState === "visible"');
    const views = readFileSync("src/pages/arena/ArenaRoomViews.tsx", "utf8");
    expect(views).toContain('t("arenaRoom.away")');
  });
});
