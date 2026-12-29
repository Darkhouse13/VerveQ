/** Top 10: the rules, the lists it holds, what the server tells, and its words in every language. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import top10Data from "../../convex/data/top10.json";
import clubData from "../../convex/data/forgottenClub.json";
import { createClubMatcher, type ClubMatchData } from "../../convex/lib/clubMatch";
import {
  TOP10_EPOCH_DATE_KEY,
  TOP10_MISSES,
  TOP10_ROWS,
  judgeTop10,
  listById,
  listForDate,
  namesOf,
  TOP10_CHOICE,
  isExtra,
  listsToChoose,
  pastLists,
  placeOf,
  top10EditionForDate,
  type Top10Data,
} from "../../convex/lib/top10";
import { getChallenge, giveUp, guess } from "../../convex/top10";
import { addDaysToDateKey } from "../../convex/lib/whosOlderRetention";
import { top10BoardName } from "@/lib/top10Words";
import { top10ShortLinkTarget } from "@/lib/playShortLink";

vi.mock("@convex-dev/auth/server", () => ({ getAuthUserId: async () => "u1" }));
vi.mock("../../convex/lib/playCount", () => ({ incrementTotalGames: async () => undefined }));
vi.mock("../../convex/lib/dailyScoreHistogram", () => ({ recordDailyFinish: async () => undefined, readDailyStanding: async () => null }));

const read = (rel: string) => readFileSync(path.resolve(__dirname, "..", "..", rel), "utf8");
const DATA = top10Data as unknown as Top10Data;
const CLUBS = clubData as unknown as ClubMatchData;
const matcher = createClubMatcher(CLUBS);
const names = namesOf(DATA);
const known = { clubs: () => matcher, names: () => names };
const club = (id: string) => (CLUBS.clubs[id] ?? CLUBS.extraClubs?.[id])!;
const say = (list: string, text: string, found: number[] = []) => judgeTop10(listById(DATA, list)!, found, text, known);
const row = (list: string, name: string) => listById(DATA, list)!.rows.findIndex((r) => (r.p ?? club(r.c!).name) === name);

describe("Top 10 lists", () => {
  it("are ten different answers each, and every answer opens its own row", () => {
    expect(DATA.lists.length).toBeGreaterThan(300);
    for (const l of DATA.lists) {
      expect(l.rows, l.id).toHaveLength(TOP10_ROWS);
      l.rows.forEach((r, i) => {
        const name = r.p ?? club(r.c!).name;
        expect(say(l.id, name), `${l.id}: ${name}`).toEqual({ kind: "right", row: i });
      });
    }
  }, 60_000);

  it("deals every list in one place only: a day, or after it", () => {
    const placed = [...DATA.daily, ...DATA.extra];
    expect(new Set(placed).size).toBe(placed.length);
    expect([...placed].sort()).toEqual(DATA.lists.map((l) => l.id).sort());
  });

  it("numbers the days from the launch and starts again after the last list", () => {
    expect(top10EditionForDate(TOP10_EPOCH_DATE_KEY)).toBe(1);
    expect(listForDate(DATA, TOP10_EPOCH_DATE_KEY).id).toBe(DATA.daily[0]);
    const week = Array.from({ length: DATA.daily.length }, (_, i) => listForDate(DATA, addDaysToDateKey(TOP10_EPOCH_DATE_KEY, i)).id);
    expect(week).toEqual(DATA.daily);
    expect(listForDate(DATA, addDaysToDateKey(TOP10_EPOCH_DATE_KEY, DATA.daily.length)).id).toBe(DATA.daily[0]);
  });

  const choose = (o: { played?: string[]; shown?: string[]; todayKey?: string } = {}, k = 0) =>
    listsToChoose(DATA, { played: new Set(o.played), shown: new Set(o.shown), todayKey: o.todayKey ?? TOP10_EPOCH_DATE_KEY }, () => k);

  it("lets him choose from three kinds of list after the day's, none of them played", () => {
    const played = DATA.extra.slice(0, 5);
    for (let k = 0; k < 1; k += 0.05) {
      const three = choose({ played }, k);
      expect(three.map((l) => (l.type === "table" ? "table" : ["winners", "award"].includes(l.type) ? "won" : "best")).slice(0, 1)).toEqual(["best"]);
      expect(new Set(three.map((l) => l.id)).size).toBe(TOP10_CHOICE);
      expect(three.some((l) => played.includes(l.id))).toBe(false);
    }
    expect(choose().map((l) => l.type === "table")).toEqual([false, false, true]);
  });

  it("shows three others when asked, and still has three when everything is played", () => {
    const first = choose().map((l) => l.id);
    expect(choose({ shown: first }).some((l) => first.includes(l.id))).toBe(false);
    expect(choose({ played: DATA.lists.map((l) => l.id) })).toHaveLength(TOP10_CHOICE);
  });

  it("adds a day's list once its day is over and can save no streak, never before", () => {
    expect(pastLists(DATA, TOP10_EPOCH_DATE_KEY)).toEqual([]);
    expect(pastLists(DATA, addDaysToDateKey(TOP10_EPOCH_DATE_KEY, 1))).toEqual([]);
    expect(pastLists(DATA, addDaysToDateKey(TOP10_EPOCH_DATE_KEY, 3))).toEqual([DATA.daily[1], DATA.daily[0]]);
    const day = addDaysToDateKey(TOP10_EPOCH_DATE_KEY, 3);
    expect(isExtra(DATA, DATA.daily[1], day)).toBe(true);
    for (const id of DATA.daily.slice(2)) expect(isExtra(DATA, id, day)).toBe(false);
    for (let k = 0; k < 1; k += 0.05) for (const l of choose({ todayKey: day }, k)) expect(isExtra(DATA, l.id, day)).toBe(true);
  });

  it("gives two on the same figure the same place, and winners none", () => {
    expect([{ n: 9 }, { n: 7 }, { n: 7 }, { n: 5 }].map((_, i, rows) => placeOf(rows, i))).toEqual([1, 2, 2, 4]);
    expect(placeOf([{}, {}], 1)).toBeNull();
  });
});

describe("Top 10 reads a name", () => {
  const goals = "alltime-goals-eng";

  it("takes a player's surname in every list, and the same names for him in each", () => {
    const names = new Map<string, string>();
    const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const refused: string[] = [];
    for (const l of DATA.lists)
      l.rows.forEach((r, i) => {
        if (!r.p) return;
        const his = [...(r.a ?? [])].sort().join("|");
        // "Andrew Cole" was right in one list and cost a life in the first day's.
        expect(names.get(r.p) ?? his, `${l.id}: ${r.p}`).toBe(his);
        names.set(r.p, his);
        for (const text of [r.p, plain(r.p), r.p.split(" ").at(-1)!]) {
          const v = say(l.id, text);
          if (v.kind !== "right" || v.row !== i) refused.push(`${l.id}: ${text}`);
        }
      });
    expect(refused).toEqual([]);
    expect(say("alltime-goals-eng", "andrew cole").kind).toBe("right");
  });

  it("takes a last name, a nickname and a slip of the finger", () => {
    for (const typed of ["shearer", "Alan Shearer", "Sheare", "SHEARER "]) {
      expect(say(goals, typed), typed).toEqual({ kind: "right", row: row(goals, "Alan Shearer") });
    }
    const table = "table-eng-2015";
    for (const typed of ["leicester", "Leicester City", "the foxes"]) {
      expect(say(table, typed), typed).toMatchObject({ kind: "right" });
    }
  });

  it("says so when it is up already", () => {
    const at = row(goals, "Alan Shearer");
    expect(say(goals, "shearer", [at])).toEqual({ kind: "again", row: at });
  });

  it("counts a miss only for a real footballer or club that is not on the list", () => {
    expect(say(goals, "Lionel Messi")).toEqual({ kind: "miss" });
    expect(say("table-eng-2015", "Grimsby Town")).toMatchObject({ kind: "miss" });
    for (const typed of ["zzqqxx", "", "a", "??", "xx yy zz"]) expect(say(goals, typed).kind, typed).toBe("unknown");
    expect(say("table-eng-2015", "zzqqxx").kind).toBe("unknown");
  });

  it("asks for more than a first name", () => {
    expect(say(goals, "Alan").kind).toBe("first");
  });
});

describe("Top 10 on the server", () => {
  const list = listById(DATA, "alltime-goals-eng")!;
  type Out = { applied: boolean; verdict: { kind: string; said: string } | null; session: { status: string; score: number; step: number; misses: string[]; rows: Array<{ name: string | null; found: boolean }> } };
  const table = (over: object = {}) => {
    const row = { _id: "s1", userId: "u1", kind: "daily", dateKey: "2026-12-29", listId: list.id, found: [], misses: [], score: 0, status: "active", startedAt: 0, ...over };
    const ctx = { db: { get: async (id: string) => (id === "s1" ? structuredClone(row) : { _id: id }), patch: async (_: string, f: object) => void Object.assign(row, structuredClone(f)) } };
    const run = (f: unknown) => (a: object) => (f as { _handler: (c: unknown, a: object) => Promise<Out> })._handler(ctx, { sessionId: "s1", ...a });
    return { row, guess: run(guess), giveUp: run(giveUp) };
  };

  it("never sends a name that was not said while the game is on", async () => {
    const t = table();
    const out = await t.guess({ step: 0, text: "Shearer" });
    expect(out).toMatchObject({ applied: true, verdict: { kind: "right" }, session: { score: 1, step: 1, status: "active" } });
    const sent = JSON.stringify(out);
    for (const r of list.rows) if (r.p !== "Alan Shearer") expect(sent).not.toContain(r.p!);
  });

  it("ends at the third miss, with all ten told", async () => {
    const t = table();
    for (const [i, name] of ["Lionel Messi", "Zinedine Zidane", "Kylian Mbappé"].entries()) await t.guess({ step: i, text: name });
    expect(t.row).toMatchObject({ status: "completed", score: 0 });
    expect(t.row.misses).toHaveLength(TOP10_MISSES);
    const after = await t.guess({ step: 3, text: "Shearer" });
    expect(after).toMatchObject({ applied: false, session: { score: 0 } });
    expect(after.session.rows.every((r) => r.name)).toBe(true);
  });

  it("counts a double tap once, and the same wrong name once", async () => {
    const t = table();
    await t.guess({ step: 0, text: "Lionel Messi" });
    expect(await t.guess({ step: 0, text: "Lionel Messi" })).toMatchObject({ applied: false });
    expect(await t.guess({ step: 1, text: "messi" })).toMatchObject({ verdict: { kind: "repeat" } });
    expect(t.row.misses).toHaveLength(1);
  });

  it("costs nothing to misspell", async () => {
    const t = table();
    for (const text of ["zzqqxx", "Alan", "", "Shearer?!"]) await t.guess({ step: t.row.found.length, text });
    expect(t.row.misses).toEqual([]);
    expect(t.row.found).toHaveLength(1);
  });

  it("ends with all ten found", async () => {
    const t = table();
    for (const [i, r] of list.rows.entries()) await t.guess({ step: i, text: r.p! });
    expect(t.row).toMatchObject({ status: "completed", score: 10, misses: [] });
  });

  it("shows the answers when asked, and keeps the score", async () => {
    const t = table();
    await t.guess({ step: 0, text: "Shearer" });
    const out = await t.giveUp({});
    expect(out.session).toMatchObject({ status: "completed", score: 1 });
    expect(out.session.rows.filter((r) => r.name)).toHaveLength(10);
  });

  it("is not anyone else's game to play", async () => {
    await expect(table({ userId: "u2" }).guess({ step: 0, text: "Shearer" })).rejects.toThrow("Session not found");
  });

  it("opens today's list for a link that names no challenge", async () => {
    const ctx = { db: { normalizeId: () => null } };
    expect(await (getChallenge as unknown as { _handler: (c: unknown, a: object) => Promise<unknown> })._handler(ctx, { challengeId: "x" })).toBeNull();
  });
});

describe("Top 10 words", () => {
  it("has a name, a task and a unit in every language for every list", () => {
    for (const lang of ["en", "fr", "es", "pt"]) {
      const w = JSON.parse(read(`src/i18n/locales/${lang}/play.json`)).top10;
      for (const l of DATA.lists) {
        expect(w.comp[l.comp], `${lang} ${l.comp}`).toBeTruthy();
        expect(w.ask[l.type], `${lang} ${l.type}`).toBeTruthy();
        expect(w.kind[l.type], `${lang} ${l.type}`).toBeTruthy();
      }
    }
  });

  it("writes a long name so that a phone can show it", () => {
    expect(top10BoardName({ name: "Harry Kane", short: null })).toBe("Harry Kane");
    expect(top10BoardName({ name: "Manchester United", short: "Man United" })).toBe("Man United");
    expect(top10BoardName({ name: "Pierre-Emerick Aubameyang", short: null })).toBe("P. Aubameyang");
    expect(top10BoardName({ name: null, short: null })).toBeNull();
    for (const l of DATA.lists) for (const r of l.rows) {
      const name = top10BoardName(r.p ? { name: r.p, short: null } : { name: club(r.c!).name, short: (club(r.c!) as { short?: string }).short ?? null })!;
      expect(name.length, `${l.id}: ${name}`).toBeLessThanOrEqual(22);
    }
  });
});

describe("Top 10 is wired in", () => {
  it("opens from its short link, from Play and from the server", () => {
    for (const p of ["/top-10", "/top10"]) expect(read("src/App.tsx")).toContain(`path="${p}"`);
    expect(read("src/pages/shell/competeModeTiles.ts")).toMatch(/PLAY_TODAY_KEYS\s*=\s*\[[^\]]*"top10"/);
    expect(read("../deploy/nginx.conf")).toMatch(/\|top10\|top-10\|/);
    expect(top10ShortLinkTarget("")).toBe("/top-10?ref=top10");
    expect(top10ShortLinkTarget("?ref=ig_bio")).toBe("/top-10?ref=ig_bio");
  });

  it("deletes with the account and carries the streak like the other dailies", () => {
    expect(read("convex/accountDeletion.ts")).toContain('["top10Sessions", "by_user_kind_date", "userId"]');
    expect(read("convex/lib/dailyGameNames.ts")).toMatch(/DAILY_GAMES[^;]*"top10"/);
  });

  it("calls itself Top 10, never by the TV show's name", () => {
    for (const lang of ["en", "fr", "es", "pt"]) {
      for (const ns of ["play", "shell"]) expect(read(`src/i18n/locales/${lang}/${ns}.json`).toLowerCase()).not.toContain("tenable");
    }
    const seo = read("seo/pages/dailies.mjs");
    expect([...seo.matchAll(/(?:name|title|h1|tag|description): "[^"]*tenable/gi)]).toEqual([]);
  });
});
