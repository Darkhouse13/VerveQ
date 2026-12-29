import lettersEase from "../../convex/data/lettersEase.json";
import lettersDaily from "../../convex/data/lettersDaily.json";
import lookalikes from "../../convex/data/lettersLookalikes.json";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import players from "../../convex/data/missing_letters_players.json";
import more from "../../convex/data/missing_letters_more.json";
import {
  DAILY_TIERS,
  MISSING_LETTERS_DAILY_ROUNDS,
  TIER_RULES,
  bandOf,
  boardText,
  hideableIndices,
  blanksFor,
  buildDailyBoards,
  easeOf,
  EASED_BOARDS_SINCE,
  lessHidden,
  endlessTierFor,
  isCorrectGuess,
  lettersEditionForDate,
  normalizeGuess,
  pickEndlessBoard,
  pickHidden,
  alsoFits,
  FAIR_BOARDS_SINCE,
  WIDER_DAILY_SINCE,
  publicTiles,
  isClose,
  secondGuess,
  triedLetters,
  stillBlank,
} from "../../convex/lib/missingLetters";
import { guess } from "../../convex/missingLetters";
import { fewGet } from "../../convex/lib/lettersShare";
import shares from "../../convex/data/lettersShare.json";
import { seededRandom } from "../../convex/lib/whosOlder";
import { countryName } from "@/lib/countryName";
import { missingLettersShortLinkTarget } from "@/lib/playShortLink";

vi.mock("@convex-dev/auth/server", () => ({ getAuthUserId: async () => "u1" }));

const appDir = path.resolve(__dirname, "..", "..");
const read = (rel: string) => readFileSync(path.join(appDir, rel), "utf8");

const days = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 9, 12 + from + i)).toISOString().slice(0, 10));

describe("Missing Letters pool", () => {
  it("has one row per person, a nation clue and a fame rank", () => {
    expect(players.length).toBeGreaterThanOrEqual(150);
    expect(new Set(players.map((p) => p.id)).size).toBe(players.length);
    for (const p of players) {
      expect(p.id).toMatch(/^Q\d+$/);
      expect(p.nation.length).toBeGreaterThan(1);
      expect(p.fame).toBeGreaterThanOrEqual(1);
      expect(p.fame).toBeLessThanOrEqual(300);
    }
  });

  it("has more names for endless, each written and placed like the daily's own", () => {
    expect(new Set([...players, ...more].map((p) => p.id)).size).toBe(players.length + more.length);
    expect(new Set([...players, ...more].map((p) => p.name)).size).toBe(players.length + more.length);
    for (const band of ["famous", "known", "deep"] as const) {
      expect([...players, ...more].filter((p) => bandOf(p.fame) === band).length).toBeGreaterThanOrEqual(200);
    }
    for (const p of more) {
      expect(p.id).toMatch(/^Q\d+$/);
      expect(countryName(p.nation, "fr"), p.nation).not.toBe("");
      expect(p.nation).not.toMatch(/Soviet|Yugoslavia|Czechoslovakia|Montenegro and|United Kingdom|People's/);
      expect(hideableIndices(p.name).length).toBeGreaterThanOrEqual(5);
    }
  });

  it("can deal every band a full day", () => {
    for (const band of ["famous", "known", "deep"] as const) {
      const perDay = DAILY_TIERS.filter((t) => TIER_RULES[t].band === band).length;
      expect(players.filter((p) => bandOf(p.fame) === band).length).toBeGreaterThanOrEqual(perDay * 5);
    }
  });
});

describe("Missing Letters boards", () => {
  it("only ever blanks plain A–Z letters, keeps two letters showing, and keeps initials below IMPOSSIBLE", () => {
    for (const p of players) {
      for (const tier of ["easy", "medium", "hard", "impossible"] as const) {
        const chars = boardText(p.name);
        const hidden = pickHidden(p.name, tier, seededRandom(`${p.id}:${tier}`));
        expect(hidden.length).toBeGreaterThanOrEqual(1);
        for (const i of hidden) expect(chars[i]).toMatch(/^[A-Z]$/);
        const letters = chars.filter((c) => /\p{L}/u.test(c)).length;
        expect(letters - hidden.length).toBeGreaterThanOrEqual(2);
        if (tier !== "impossible") expect(hidden).not.toContain(0);
      }
    }
  });

  it("hides more of the name as the tier climbs", () => {
    const share = (tier: keyof typeof TIER_RULES) => TIER_RULES[tier].share;
    expect(share("easy")).toBeLessThan(share("medium"));
    expect(share("medium")).toBeLessThan(share("hard"));
    expect(share("hard")).toBeLessThan(share("impossible"));
    expect(TIER_RULES.impossible.initials).toBe(false);
  });

  it("never sends a blank's letter to the client", () => {
    const board = { name: "Sergio Agüero", hidden: [3, 9] };
    expect(publicTiles(board)).toEqual(["S", "E", "R", null, "I", "O", " ", "A", "G", null, "E", "R", "O"]);
  });

  it("judges a guess on every blank, ignoring case and stray characters", () => {
    const board = { name: "Sergio Agüero", hidden: [3, 9] };
    expect(isCorrectGuess(board, "GÜ".replace("Ü", "U"))).toBe(false); // Ü is never a blank
    expect(boardText(board.name)[9]).toBe("Ü");
    const plain = { name: "Neymar", hidden: [3, 5] };
    expect(isCorrectGuess(plain, "mr")).toBe(true);
    expect(isCorrectGuess(plain, "M R")).toBe(true);
    expect(isCorrectGuess(plain, "MA")).toBe(false);
    expect(isCorrectGuess(plain, "M")).toBe(false);
    expect(normalizeGuess("a-b c1")).toBe("ABC");
  });
});

describe("Missing Letters, how many get a name", () => {
  it("is told after the answer, for the hard ones only", async () => {
    for (const [tier, names] of Object.entries(shares)) {
      for (const [id, tenth] of Object.entries(names)) {
        expect(tenth).toBeGreaterThanOrEqual(1);
        expect(fewGet(id, tier)).toBe(tenth <= 4 ? tenth : null);
      }
    }
    expect(fewGet("Q0", "easy")).toBeNull();
    // Nothing of it with the board still open: it would be a clue.
    expect(read("convex/missingLetters.ts").match(/fewGet\(/g)).toHaveLength(1);
  });
});

describe("Missing Letters second try", () => {
  const board = { name: "David Silva", hidden: [1, 3, 7, 10] }; // D_V_D S_LV_

  it("leaves only the blanks the first try got wrong", () => {
    expect(stillBlank(board, undefined)).toEqual([1, 3, 7, 10]);
    expect(stillBlank(board, "AIIO")).toEqual([10]);
    expect(stillBlank(board, "XXXX")).toEqual([1, 3, 7, 10]);
    expect(publicTiles({ ...board, hidden: stillBlank(board, "AIIO") }).join("")).toBe("DAVID SILV");
  });

  it("puts the second try's letters beside the ones that stand", () => {
    expect(secondGuess(board, "AIIO", "A")).toBe("AIIA");
    expect(isCorrectGuess(board, secondGuess(board, "AIIO", "A"))).toBe(true);
    expect(secondGuess(board, "XIXX", "AIA")).toBe("AIIA");
    expect(isCorrectGuess(board, secondGuess(board, "XIXX", "AIO"))).toBe(false);
  });

  it("knows the wrong letter of each blank that is left", () => {
    expect(triedLetters(board, undefined)).toBe("");
    expect(triedLetters(board, "AIIO")).toBe("O");
    expect(triedLetters(board, "XIYO")).toBe("XYO");
  });

  /** Plays the real mutation against one stored session. */
  const table = (over: object = {}) => {
    const round = { id: "Q1", nation: "Spain", tier: "easy", ...board };
    const row = { _id: "s1", userId: "u1", kind: "daily", dateKey: "2026-12-25", rounds: [round, { ...round, id: "Q2" }], current: 0, score: 0, status: "active", startedAt: 0, ...over };
    const ctx = { db: { get: async (id: string) => (id === "s1" ? structuredClone(row) : { _id: id }), patch: async (_: string, f: object) => void Object.assign(row, structuredClone(f)) } };
    const run = (guess as unknown as { _handler: (c: unknown, a: object) => Promise<{ applied: boolean; reveal: null | { correct: boolean; first: string | null; guess: string | null }; session: { roundIndex: number; score: number; pending: { attempt: number; kept: number; tiles: Array<string | null> } | null } }> })._handler;
    return { row, play: (a: object) => run(ctx, { sessionId: "s1", roundIndex: 0, ...a }) };
  };

  it("keeps the right letters, tells no name, and scores a right second try", async () => {
    const { play } = table();
    const one = await play({ letters: "AIIO", attempt: 1 });
    expect(one).toMatchObject({ applied: true, reveal: null, session: { roundIndex: 0, score: 0, pending: { attempt: 2, kept: 3, tried: "O" } } });
    expect(one.session.pending!.tiles.filter((c) => c === null)).toHaveLength(1);
    expect(JSON.stringify(one)).not.toContain("David");
    // The same request again (a retry) is not the second try.
    expect(await play({ letters: "AIIO", attempt: 1 })).toMatchObject({ applied: false, reveal: null, session: { roundIndex: 0 } });
    const two = await play({ letters: "A", attempt: 2 });
    expect(two).toMatchObject({ applied: true, reveal: { correct: true, first: "AIIO", guess: "AIIA" }, session: { roundIndex: 1, score: 1 } });
  });

  it("ends the name at the second miss, and at a give-up in between", async () => {
    const miss = table();
    await miss.play({ letters: "AIXX", attempt: 1 });
    expect(await miss.play({ letters: "OO", attempt: 2 })).toMatchObject({ reveal: { correct: false }, session: { roundIndex: 1, score: 0 } });
    const out = table();
    await out.play({ letters: "AIIO", attempt: 1 });
    expect(await out.play({ forfeit: "skip" })).toMatchObject({ reveal: { correct: false, guess: null }, session: { roundIndex: 1 } });
  });

  it("gives a second try to one or two wrong letters, and shows the name at three", async () => {
    expect([undefined, "AIIA", "AIIO", "AIXX", "AXXX", "XXXX"].map((l) => l && isClose(board, l))).toEqual([undefined, true, true, true, false, false]);
    expect(await table().play({ letters: "AIXX", attempt: 1 })).toMatchObject({ reveal: null, session: { roundIndex: 0, pending: { attempt: 2, kept: 2 } } });
    expect(await table().play({ letters: "AXXX", attempt: 1 })).toMatchObject({ reveal: { correct: false, first: null, guess: "AXXX" }, session: { roundIndex: 1, score: 0 } });
  });

  it("an app opened before the change still has its one try", async () => {
    expect(await table().play({ letters: "AIIO" })).toMatchObject({ reveal: { correct: false, first: null }, session: { roundIndex: 1 } });
  });
});

describe("Missing Letters daily", () => {
  it("is identical for everyone on the same date and differs across dates", () => {
    expect(buildDailyBoards(players, "2026-10-14", more)).toEqual(buildDailyBoards(players, "2026-10-14", more));
    expect(buildDailyBoards(players, "2026-10-14", more)).not.toEqual(buildDailyBoards(players, "2026-10-15", more));
  });

  it("deals ten boards on the reel's ramp, no name twice in a day", () => {
    for (const day of days(120)) {
      const boards = buildDailyBoards(players, day, more);
      expect(boards).toHaveLength(MISSING_LETTERS_DAILY_ROUNDS);
      expect(boards.map((b) => b.tier)).toEqual(DAILY_TIERS);
      expect(new Set(boards.map((b) => b.id)).size).toBe(boards.length);
      for (const b of boards) {
        const p = players.find((x) => x.id === b.id);
        if (day < WIDER_DAILY_SINCE) expect(bandOf(p!.fame)).toBe(TIER_RULES[b.tier].band);
      }
    }
  });

  it("never asks for a name when another footballer fits the board too", () => {
    const others = lookalikes as Record<string, string[]>;
    expect(others[players.find((p) => p.name === "Mario Gómez")!.id]).toContain("MARIO GOTZE");
    expect(alsoFits("Mario Gómez", [3, 4, 8, 9, 10], ["MARIO GOTZE"])).toEqual(["MARIO GOTZE"]);
    for (let i = 0; i < 400; i++) {
      const day = new Date(Date.parse(FAIR_BOARDS_SINCE) + i * 86_400_000).toISOString().slice(0, 10);
      for (const b of buildDailyBoards(players, day, more)) expect(alsoFits(b.name, b.hidden, others[b.id] ?? []), `${day} ${b.name}`).toEqual([]);
    }
    for (const p of players) {
      const hidden = pickHidden(p.name, "impossible", seededRandom(p.id), others[p.id] ?? []);
      expect(alsoFits(p.name, hidden, others[p.id] ?? [])).toEqual([]);
      expect(hidden.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("starts each tier with the name people get right most, and leaves earlier days as they were played", () => {
    const boards = buildDailyBoards(players, "2027-01-05", more);
    for (const tier of ["easy", "medium", "hard"]) {
      const of = boards.filter((b) => b.tier === tier).map((b) => easeOf(b.id));
      expect(of).toEqual([...of].sort((a, b) => b - a));
    }
    // As played on 24 December: a change here would rewrite the public answers.
    expect(buildDailyBoards(players, "2026-12-24", more).map((b) => `${b.name} ${b.hidden.join(",")}`)).toMatchInlineSnapshot(`
      [
        "Thibaut Courtois 2,4,9,12,14",
        "Karim Benzema 1,2,3,10",
        "Fernando Torres 2,5,10,11,13",
        "Jérôme Boateng 4,5,8,10,12,13",
        "Roberto Firmino 1,2,3,4,6,9,13",
        "Vinícius Júnior 1,2,5,6,12,13,14",
        "Bruno Fernandes 1,3,4,8,9,12,13,14",
        "Per Mertesacker 1,2,6,8,9,11,12,13",
        "Jamie Vardy 1,2,3,7,8,10",
        "Sami Khedira 1,2,5,6,7,9,10,11",
      ]
    `);
  });

  it("shows more letters of a name few people get, never fewer of any, from 29 December on", () => {
    expect([lessHidden(20), lessHidden(0), lessHidden(-12), lessHidden(-90)]).toEqual([0, 0, 0.1, 0.25]);
    let eased = 0;
    for (let i = 0; i < 60; i++) {
      const day = new Date(Date.parse(EASED_BOARDS_SINCE) + i * 86_400_000).toISOString().slice(0, 10);
      for (const b of buildDailyBoards(players, day, more)) {
        const full = blanksFor(b.name, b.tier);
        expect(b.hidden.length).toBeLessThanOrEqual(full);
        expect(b.hidden.length).toBeGreaterThanOrEqual(2);
        if (easeOf(b.id, day) < -20 && full > 4) {
          expect(b.hidden.length, b.name).toBeLessThan(full);
          eased++;
        }
      }
    }
    expect(eased).toBeGreaterThan(20);
    // Played before: as it was.
    const okazaki = buildDailyBoards(players, "2026-12-26", more).find((b) => b.name === "Shinji Okazaki")!;
    expect(okazaki.hidden).toHaveLength(8);
    // A later measurement counts from its own day.
    const first = Object.keys(lettersEase).sort()[0];
    expect(easeOf(okazaki.id, first)).toBe((lettersEase as Record<string, Record<string, number>>)[first][okazaki.id]);
    expect(easeOf(okazaki.id, "2026-12-01")).toBe(0);
  });

  it("does not repeat a name within two weeks", () => {
    const window = days(14).map((d) => buildDailyBoards(players, d, more).map((b) => b.id));
    const ids = window.flat();
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("deals the best-known names of all from 30 December on, and none of them again within three weeks", () => {
    // Ids in lettersDaily.json, one per person and level, every one of them in the lists.
    const everyone = new Set([...players, ...more].map((p) => p.id));
    const dealt = Object.values(lettersDaily[WIDER_DAILY_SINCE]).flat();
    expect(new Set(dealt).size).toBe(dealt.length);
    expect(dealt.filter((id) => !everyone.has(id))).toEqual([]);
    expect(players.filter((p) => !dealt.includes(p.id))).toEqual([]);
    const at = new Map<string, number>();
    const easy = new Set<string>();
    // From before the change to a year after it: across it, and across every reshuffle.
    for (const [i, day] of days(445).entries()) {
      const boards = buildDailyBoards(players, day, more);
      expect(boards.map((b) => b.tier), day).toEqual(DAILY_TIERS);
      for (const b of boards) {
        if (day >= WIDER_DAILY_SINCE) expect(i - (at.get(b.id) ?? -99), `${day} ${b.name}`).toBeGreaterThan(20);
        at.set(b.id, i);
        if (day >= WIDER_DAILY_SINCE && b.tier === "easy") easy.add(b.name);
      }
    }
    for (const star of ["Lionel Messi", "Kylian Mbappé", "Lamine Yamal", "Ronaldinho", "Cristiano Ronaldo"]) expect(easy).toContain(star);
  });

  it("numbers editions from the launch epoch", () => {
    expect(lettersEditionForDate("2026-10-12")).toBe(1);
    expect(lettersEditionForDate("2026-11-11")).toBe(31);
  });
});

describe("Missing Letters endless", () => {
  it("ramps through the daily tiers, then stays in the hard mix", () => {
    const rand = seededRandom("t");
    DAILY_TIERS.forEach((tier, s) => expect(endlessTierFor(s, rand)).toBe(tier));
    for (let s = 10; s < 200; s++) expect(endlessTierFor(s, rand)).not.toBe("easy");
  });

  it("never deals a used player and stops only when players run out", () => {
    const tiny = [
      { id: "Q1", name: "Neymar", nation: "Brazil", fame: 1 },
      { id: "Q2", name: "Kaká", nation: "Brazil", fame: 200 },
    ];
    const board = pickEndlessBoard(tiny, "hard", new Set(["Q2"]), seededRandom("x"));
    expect(board?.id).toBe("Q1");
    expect(pickEndlessBoard(tiny, "easy", new Set(["Q1", "Q2"]), seededRandom("x"))).toBeNull();
  });
});

describe("Missing Letters endless for someone who keeps coming back", () => {
  const pool = [...players, ...more];

  it("deals a whole band before any name comes back", () => {
    const rand = seededRandom("regular");
    const band = pool.filter((p) => bandOf(p.fame) === "famous").length;
    const met: string[] = [];
    for (let i = 0; i < band; i++) met.unshift(pickEndlessBoard(pool, "easy", new Set(), rand, met)!.id);
    expect(new Set(met).size).toBe(band);
  });

  it("then starts again with the names met longest ago", () => {
    const met = pool.filter((p) => bandOf(p.fame) === "famous").map((p) => p.id);
    const oldest = met.slice(-Math.ceil(met.length / 10));
    for (let i = 0; i < 30; i++) expect(oldest).toContain(pickEndlessBoard(pool, "easy", new Set(), seededRandom(`${i}`), met)!.id);
  });
});

describe("Missing Letters wiring", () => {
  const server = read("convex/missingLetters.ts");
  const screen = read("src/pages/shell/play/MissingLettersPlayScreen.tsx");

  it("never sends the name of the board still being answered", () => {
    const view = server.slice(server.indexOf("function publicView"), server.indexOf("async function loadOwned"));
    expect(view).toContain("tiles: publicTiles({ name: pending.name, hidden: stillBlank(pending, pending.first) })");
    // The name goes in, only tiles come out.
    expect(view.match(/pending\.name/g)).toHaveLength(1);
    expect(view).toContain("session.rounds.slice(0, session.current)");
  });

  it("is reachable from Play's TODAY (decision 10) and the caption short links", () => {
    expect(read("src/App.tsx")).toContain('path="/missing-letters"');
    expect(read("src/App.tsx")).toContain('path="/letters"');
    // Decision 10 merged Home and Compete into Play: one TODAY list, in the
    // catalogue module, rendered by the home page.
    const tiles = read("src/pages/shell/competeModeTiles.ts");
    expect(tiles).toMatch(/PLAY_TODAY_KEYS\s*=\s*\[[^\]]*"missingLetters"/);
    expect(tiles).toMatch(/key: "missingLetters",[^\n]*SHELL_ROUTES\.missingLettersPlay/);
    expect(read("src/components/shell/home/frontGames.ts")).toContain("tilesByKeys(PLAY_TODAY_KEYS)");
    expect(read("../deploy/nginx.conf")).toMatch(/\|letters\|missing-letters\|/);
    expect(missingLettersShortLinkTarget("")).toBe("/missing-letters?ref=letters");
    expect(missingLettersShortLinkTarget("?ref=ig_bio")).toBe("/missing-letters?ref=ig_bio");
  });

  it("ends like Who's Older: streak, challenge share, head-to-head (reminders ended 2026-11-27)", () => {
    expect(screen).not.toContain("<ReminderCard");
    for (const piece of ["<StreakBlock game=\"letters\"", "<ChallengeResults game=\"letters\"", "<HeadToHead game=\"letters\"", "<ChallengeBanner game=\"letters\""]) {
      expect(screen).toContain(piece);
    }
    expect(screen).toContain("createChallengeMut({ sessionId: daily.sessionId })");
    expect(screen).toMatch(/\/letters\?c=\$\{challengeId\}&ref=missing_letters_challenge/);
    expect(screen).toContain('url.searchParams.delete("rt")');
  });

  it("reads the challenged score from the session, never from the client", () => {
    const record = server.slice(server.indexOf("export const recordChallengeResult"));
    expect(record).toContain('args: { challengeId: v.id("missingLettersChallenges"), sessionId: v.id("missingLettersSessions") }');
    expect(record).toContain("score: session.score");
  });

  it("mails each game's reminder with its own link and copy", () => {
    const reminders = read("convex/whosOlderReminders.ts");
    expect(reminders).toContain('path: "/letters"');
    expect(reminders).toContain('path: "/older"');
    expect(reminders).toContain("finishedDailyDates(ctx, game, userIds)");
  });
});
