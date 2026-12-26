/** Forgotten Club's rules and server, on an in-memory database with the real matcher and data. */
import { levels } from "../../scripts/level-forgotten-club.mjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: null as string | null }));
vi.mock("@convex-dev/auth/server", () => ({
  getAuthUserId: vi.fn(async () => auth.user),
  convexAuth: () => ({ auth: {}, signIn: () => {}, signOut: () => {}, store: {}, isAuthenticated: () => false }),
}));

import * as game from "../../convex/forgottenClub";
import { createClubMatcher } from "../../convex/lib/clubMatch";
import rawData from "../../convex/data/forgottenClub.json";
import {
  FORGOTTEN_EPOCH_DATE_KEY,
  FORGOTTEN_ROUNDS,
  GRACE_MS,
  livePoints,
  sharePct,
  LATE_ALLOWANCE_MS,
  MAX_TRIES,
  QUESTION_MS,
  answerInTime,
  clockLeftMs,
  forgottenEditionForDate,
  isExpired,
  pickDay,
  titleIndex,
  weekStart,
  type DealtDay,
  type ForgottenData,
  type ForgottenQuestion,
} from "../../convex/lib/forgottenClub";

const DATA = rawData as unknown as ForgottenData;

// ── An in-memory Convex database: indexes as equality/range filters in insertion order ──
type Row = Record<string, unknown> & { _id: string; _creationTime: number };
type Bound = ["eq" | "lt" | "lte" | "gt" | "gte", string, unknown];

class Query {
  private desc = false;
  constructor(private rows: Row[]) {}
  withIndex(_name: string, build?: (q: unknown) => unknown) {
    const bounds: Bound[] = [];
    const q: Record<string, (f: string, v: unknown) => unknown> = {};
    for (const op of ["eq", "lt", "lte", "gt", "gte"] as const) q[op] = (f, v) => (bounds.push([op, f, v]), q);
    build?.(q);
    const ok = (row: Row) =>
      bounds.every(([op, f, v]) => {
        const x = row[f] as number;
        const y = v as number;
        return op === "eq" ? x === y : op === "lt" ? x < y : op === "lte" ? x <= y : op === "gt" ? x > y : x >= y;
      });
    const keys = bounds.map((b) => b[1]);
    const by = keys[keys.length - 1];
    const rows = this.rows.filter(ok);
    if (by) rows.sort((a, b) => ((a[by] as number) < (b[by] as number) ? -1 : (a[by] as number) > (b[by] as number) ? 1 : 0));
    return new Query(rows);
  }
  order(dir: "asc" | "desc") {
    this.desc = dir === "desc";
    return this;
  }
  private out() {
    return structuredClone(this.desc ? [...this.rows].reverse() : this.rows);
  }
  async first() {
    return this.out()[0] ?? null;
  }
  async unique() {
    return this.first();
  }
  async take(n: number) {
    return this.out().slice(0, n);
  }
  async collect() {
    return this.out();
  }
}

class Db {
  tables = new Map<string, Row[]>();
  private n = 0;
  private table(name: string) {
    if (!this.tables.has(name)) this.tables.set(name, []);
    return this.tables.get(name)!;
  }
  query(name: string) {
    return new Query(this.table(name));
  }
  async insert(name: string, doc: Record<string, unknown>) {
    const _id = `${name}|${++this.n}`;
    this.table(name).push({ ...structuredClone(doc), _id, _creationTime: this.n });
    return _id;
  }
  private find(id: string) {
    return this.table(id.split("|")[0]).find((r) => r._id === id);
  }
  async get(id: string) {
    return structuredClone(this.find(id) ?? null);
  }
  async patch(id: string, patch: Record<string, unknown>) {
    Object.assign(this.find(id)!, structuredClone(patch));
  }
  async delete(id: string) {
    const rows = this.table(id.split("|")[0]);
    rows.splice(rows.findIndex((r) => r._id === id), 1);
  }
  normalizeId(name: string, id: string) {
    return id.startsWith(`${name}|`) ? id : null;
  }
}

let db: Db;
/* eslint-disable @typescript-eslint/no-explicit-any */
const call = (fn: unknown, args: Record<string, unknown> = {}): Promise<any> =>
  (fn as { _handler: (ctx: unknown, args: unknown) => Promise<any> })._handler({ db }, args);

const NOON = Date.parse("2027-01-10T12:00:00Z");
let ana = "";
let ben = "";

beforeEach(async () => {
  vi.useFakeTimers({ now: NOON });
  db = new Db();
  ana = await db.insert("users", { username: "ana", totalGames: 0 });
  ben = await db.insert("users", { username: "ben", totalGames: 0 });
  auth.user = ana;
});
afterEach(() => vi.useRealTimers());

const rowOf = async (sessionId: string) => (await db.get(sessionId)) as any;
const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);
const nameOf = (id: string) => (DATA.clubs[id] ?? DATA.extraClubs?.[id])!.name;
const start = async () => (await call(game.startDaily, { open: true })).session;

/** A club the question at `i` does not count, by its exact name. */
async function wrongClub(sessionId: string, i: number) {
  const his = new Set((await rowOf(sessionId)).rounds[i].clubs.map((c: any) => c.c));
  return nameOf(Object.keys(DATA.clubs).find((id) => !his.has(id))!);
}
async function best(sessionId: string, i: number) {
  const clubs = (await rowOf(sessionId)).rounds[i].clubs as Array<{ c: string; pts: number }>;
  return clubs.reduce((a, b) => (b.pts > a.pts ? b : a));
}
/** Plays the open question and returns the reply. */
async function answerRight(sessionId: string, i: number) {
  const club = await best(sessionId, i);
  return { club, res: await call(game.guess, { sessionId, roundIndex: i, text: nameOf(club.c), elapsedMs: 5000 }) };
}
async function playDay(right: boolean[] = [true, true, true, true, true]) {
  let s = await start();
  for (let i = 0; i < FORGOTTEN_ROUNDS; i++) {
    if (i > 0) await call(game.openQuestion, { sessionId: s.sessionId, roundIndex: i });
    if (right[i]) s = (await answerRight(s.sessionId, i)).res.session;
    else s = (await call(game.giveUp, { sessionId: s.sessionId, roundIndex: i })).session;
  }
  return s;
}

/** Every string anywhere in a reply. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}
/** Nothing about the clubs of question `i` (names, ids, points, how many) is in `reply`. */
async function expectSilent(reply: unknown, sessionId: string, i: number, allowed: string[] = []) {
  const round = (await rowOf(sessionId)).rounds[i];
  const said = new Set(strings(reply).filter((s) => !allowed.includes(s)));
  for (const { c } of round.clubs) {
    expect(said.has(c), `id ${c}`).toBe(false);
    expect(said.has(nameOf(c)), `name ${nameOf(c)}`).toBe(false);
  }
  const json = JSON.stringify(reply);
  expect(json).not.toContain('"clubs":[{"c"');
  expect(json).not.toContain("lateLeftMs");
  expect(json).not.toContain('"tries"');
}

describe("the day's five", () => {
  const q = (id: string, level: number): ForgottenQuestion => ({
    id, level, first: "", last: id, no: 9, look: { skin: 0, hair: 0, style: "crop" }, clubs: [{ c: "x", pts: 1 }],
  });
  const pool = [1, 2, 3, 4, 5].flatMap((l) => [1, 2, 3].map((n) => q(`p${l}${n}`, l)));
  const run = (questions: ForgottenQuestion[], days: number, history: DealtDay[] = []) => {
    for (let d = 0; d < days; d++) {
      const dateKey = new Date(Date.UTC(2027, 0, history.length + 1)).toISOString().slice(0, 10);
      history.push({ dateKey, questionIds: pickDay(questions, history).map((x) => x.id) });
    }
    return history;
  };

  it("deals one per level, easiest first", () => {
    expect(pickDay(pool, []).map((x) => x.level)).toEqual([1, 2, 3, 4, 5]);
  });
  it("is the same for everyone, whatever order the data comes in", () => {
    expect(pickDay([...pool].reverse(), [])).toEqual(pickDay(pool, []));
  });
  it("repeats nobody until his level is used up, then the longest unseen", () => {
    const days = run(pool, 6);
    expect(new Set(days.slice(0, 3).flatMap((d) => d.questionIds)).size).toBe(15);
    expect(days[3].questionIds).toEqual(days[0].questionIds);
    expect(days[4].questionIds).toEqual(days[1].questionIds);
  });
  it("adding questions never brings back one already dealt, nor reorders the rest", () => {
    const history = run(pool, 2);
    const more = [...pool, q("new1", 1), q("new5", 5)];
    const days = run(more, 1, history);
    const seen = new Set(days.slice(0, 2).flatMap((d) => d.questionIds));
    expect(days[2].questionIds.some((id) => seen.has(id))).toBe(false);
  });
  it("borrows from the nearest level when one is empty, and never deals anyone twice", () => {
    const thin = pool.filter((x) => x.level !== 5);
    const five = pickDay(thin, []);
    expect(five).toHaveLength(5);
    expect(new Set(five.map((x) => x.id)).size).toBe(5);
    expect(five[4].level).toBe(4);
  });
  it("never deals level 6, the players hardly anyone knows", () => {
    const days = run([q("a-nobody", 6), ...pool, q("nobody", 6)], 8);
    expect(days.flatMap((d) => d.questionIds).filter((id) => id.includes("nobody"))).toEqual([]);
  });
  it("the real levels are the ones our players' answers give", () => {
    const want = levels(DATA.questions);
    for (const x of DATA.questions) expect(x.level, x.id).toBe(want.get(x.id));
    const days = run(DATA.questions, 40);
    expect(new Set(days.flatMap((d) => d.questionIds)).size).toBe(200);
  });
  it("the real data can deal a day", () => {
    expect(pickDay(DATA.questions, [])).toHaveLength(5);
  });
  it("numbers editions from the launch day", () => {
    expect(forgottenEditionForDate(FORGOTTEN_EPOCH_DATE_KEY)).toBe(1);
  });
});

describe("clock and titles", () => {
  it("shows at most thirty seconds and never the grace", () => {
    expect(clockLeftMs(0, 0)).toBe(QUESTION_MS);
    expect(clockLeftMs(0, 12_000)).toBe(18_000);
    expect(clockLeftMs(0, QUESTION_MS + 1000)).toBe(0);
    expect(isExpired(0, QUESTION_MS + GRACE_MS)).toBe(false);
    expect(isExpired(0, QUESTION_MS + GRACE_MS + 1)).toBe(true);
  });
  it("takes a late answer only if it was given in time and the day's allowance covers it", () => {
    const late = QUESTION_MS + GRACE_MS + 9000;
    const base = { openedAt: 0, now: late, lateLeftMs: LATE_ALLOWANCE_MS };
    expect(answerInTime({ ...base, elapsedMs: 21_000 })).toEqual({ ok: true, lateMs: 9000 });
    expect(answerInTime({ ...base, elapsedMs: 33_000 }).ok).toBe(false);
    expect(answerInTime(base).ok).toBe(false);
    expect(answerInTime({ ...base, elapsedMs: 21_000, lateLeftMs: 8000 }).ok).toBe(false);
  });
  it("gives the five titles at 0, 8, 13, 18 and 22", () => {
    expect([0, 7, 8, 12, 13, 17, 18, 21, 22, 25].map(titleIndex)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe("a day on the server", () => {
  it("scores the five answers, finishes, and counts the day", async () => {
    const s = await playDay();
    const rounds = (await rowOf(s.sessionId)).rounds as any[];
    const sum = rounds.reduce((a, r) => a + Math.max(...r.clubs.map((c: any) => c.pts)), 0);
    expect(s).toMatchObject({ status: "completed", score: sum, maxScore: 25, roundIndex: 5, pending: null, question: null });
    const today = await call(game.getToday);
    expect(today.daily.status).toBe("completed");
    expect(today.standing).toEqual({ finishers: 1, below: 0 });
    expect(today.streak).toMatchObject({ current: 1, playedToday: true });
    expect((await db.get(ana))!.totalGames).toBe(1);
  });
  it("deals the same five to everyone, and writes the day down once", async () => {
    const a = await rowOf((await start()).sessionId);
    auth.user = ben;
    const b = await rowOf((await start()).sessionId);
    expect(b.rounds.map((r: any) => r.id)).toEqual(a.rounds.map((r: any) => r.id));
    expect(db.tables.get("forgottenClubDays")).toHaveLength(1);
  });
  it("allows one attempt a day: starting again resumes, a finished day stays finished", async () => {
    const s = await playDay([true, false, true, false, true]);
    const again = await call(game.startDaily, { open: true });
    expect(again.created).toBe(false);
    expect(again.session).toMatchObject({ sessionId: s.sessionId, status: "completed", score: s.score });
    wait(24 * 3600_000);
    const tomorrow = await call(game.startDaily, { open: true });
    expect(tomorrow.created).toBe(true);
    expect(tomorrow.session.edition).toBe(s.edition + 1);
  });
  it("a wrong or unknown club costs nothing but time", async () => {
    const { sessionId } = await start();
    const wrong = await wrongClub(sessionId, 0);
    expect(await call(game.guess, { sessionId, roundIndex: 0, text: wrong })).toEqual({ status: "wrong", name: wrong });
    expect((await call(game.guess, { sessionId, roundIndex: 0, text: "qqqqqqqq" })).status).toBe("unknown");
    expect((await call(game.guess, { sessionId, roundIndex: 0, text: "   " })).status).toBe("unknown");
    expect((await rowOf(sessionId)).current).toBe(0);
    const { club, res } = await answerRight(sessionId, 0);
    expect(res).toMatchObject({ status: "over", applied: true, reveal: { end: "right", pts: club.pts, club: { id: club.c } } });
  });
  it("a picked club goes in by id; a made-up id is just unknown", async () => {
    const { sessionId } = await start();
    expect((await call(game.guess, { sessionId, roundIndex: 0, clubId: "no-such-club" })).status).toBe("unknown");
    const club = await best(sessionId, 0);
    expect((await call(game.guess, { sessionId, roundIndex: 0, clubId: club.c })).reveal.pts).toBe(club.pts);
  });
  it("stops counting tries that no human makes", async () => {
    const { sessionId } = await start();
    const text = await wrongClub(sessionId, 0);
    for (let i = 0; i < MAX_TRIES; i++) await call(game.guess, { sessionId, roundIndex: 0, text });
    expect(await call(game.guess, { sessionId, roundIndex: 0, text })).toEqual({ status: "limit" });
  });
  it("the reveal names only the player's own club and counts the others", async () => {
    const { sessionId } = await start();
    const { reveal } = await call(game.giveUp, { sessionId, roundIndex: 0 });
    const first = (await rowOf(sessionId)).rounds[0];
    expect(reveal).toMatchObject({ end: "skip", pts: 0, club: null, clubs: [], share: null, others: first.clubs.length });
    await call(game.openQuestion, { sessionId, roundIndex: 1 });
    const mine = await best(sessionId, 1);
    const res = await call(game.guess, { sessionId, roundIndex: 1, clubId: mine.c });
    const second = (await rowOf(sessionId)).rounds[1];
    expect(res.reveal).toMatchObject({ club: { id: mine.c }, others: second.clubs.length - 1 });
    expect(res.reveal.clubs.map((c: any) => c.id)).toEqual([mine.c]);
    const said = JSON.stringify(res);
    for (const { c } of second.clubs) if (c !== mine.c) expect(said).not.toContain(`"${c}"`);
  });
});

describe("how rare an answer is", () => {
  it("starts at our estimate and follows what players say", () => {
    for (let p = 1; p <= 5; p++) expect(livePoints(p, 0, 0)).toBe(p);
    expect(livePoints(5, 1, 1)).toBe(5); // one player proves nothing
    expect(livePoints(5, 300, 400)).toBe(1); // we thought it obscure, nearly everyone says it
    expect(livePoints(1, 2, 400)).toBe(5); // and the other way round
    expect(sharePct(5, 19)).toBeNull();
    expect(sharePct(5, 20)).toBe(25);
    expect(sharePct(1, 5000)).toBe(1);
  });
  it("counts every right answer once, scores by the ones before it and says the share", async () => {
    const { sessionId } = await start();
    const round = (await rowOf(sessionId)).rounds[0];
    const mine = await best(sessionId, 0);
    const other = round.clubs.find((c: any) => c.c !== mine.c).c;
    await db.insert("forgottenClubAnswers", { questionId: round.id, club: mine.c, count: 299 });
    await db.insert("forgottenClubAnswers", { questionId: round.id, club: other, count: 100 });
    const res = await call(game.guess, { sessionId, roundIndex: 0, clubId: mine.c });
    expect(res.reveal).toMatchObject({ pts: livePoints(mine.pts, 299, 399), share: 75 });
    expect(res.session.score).toBe(res.reveal.pts);
    const counts = () => db.tables.get("forgottenClubAnswers")!.map((r) => r.count);
    expect(counts()).toEqual([300, 100]);
    await call(game.guess, { sessionId, roundIndex: 0, clubId: mine.c });
    expect(counts()).toEqual([300, 100]);
  });
  it("tells how many say the same now, once the day is over", async () => {
    const { sessionId } = await start();
    expect(await call(game.answerShares, { sessionId })).toEqual([]);
  });
});

describe("time", () => {
  it("counts what was in the box when the clock ran out", async () => {
    const { sessionId } = await start();
    const club = await best(sessionId, 0);
    wait(QUESTION_MS + 900);
    const res = await call(game.guess, { sessionId, roundIndex: 0, text: nameOf(club.c), final: true, elapsedMs: QUESTION_MS });
    expect(res).toMatchObject({ status: "over", late: false, reveal: { end: "right", pts: club.pts } });
  });
  it("ends the question when the last word is wrong, empty or not a club", async () => {
    let { sessionId } = await start();
    const last = [await wrongClub(sessionId, 0), "", "qqqqqqqq"];
    for (let i = 0; i < 3; i++) {
      if (i > 0) ({ sessionId } = (await call(game.openQuestion, { sessionId, roundIndex: i })).session);
      wait(QUESTION_MS + 500);
      const res = await call(game.guess, { sessionId, roundIndex: i, text: last[i], final: true, elapsedMs: QUESTION_MS });
      expect(res).toMatchObject({ status: "over", reveal: { end: "timeout", pts: 0, club: null } });
    }
  });
  it("an answer the connection held up still counts, up to the day's allowance", async () => {
    const { sessionId } = await start();
    const club = await best(sessionId, 0);
    wait(QUESTION_MS + GRACE_MS + 12_000);
    const res = await call(game.guess, { sessionId, roundIndex: 0, text: nameOf(club.c), elapsedMs: 9000 });
    expect(res.reveal).toMatchObject({ end: "right", pts: club.pts });
    expect((await rowOf(sessionId)).lateLeftMs).toBe(LATE_ALLOWANCE_MS - 12_000);
    await call(game.openQuestion, { sessionId, roundIndex: 1 });
    const second = await best(sessionId, 1);
    wait(QUESTION_MS + GRACE_MS + 12_000);
    const late = await call(game.guess, { sessionId, roundIndex: 1, text: nameOf(second.c), elapsedMs: 9000 });
    expect(late).toMatchObject({ status: "over", late: true, reveal: { end: "timeout", pts: 0 } });
  });
  it("an answer sent late without its time does not count", async () => {
    const { sessionId } = await start();
    const club = await best(sessionId, 0);
    wait(QUESTION_MS + GRACE_MS + 1);
    const res = await call(game.guess, { sessionId, roundIndex: 0, text: nameOf(club.c) });
    expect(res).toMatchObject({ late: true, reveal: { end: "timeout", pts: 0 } });
  });
  it("opening a question again never restarts its clock", async () => {
    const { sessionId } = await start();
    wait(11_000);
    const again = await call(game.openQuestion, { sessionId, roundIndex: 0 });
    expect(again.session.question.leftMs).toBe(QUESTION_MS - 11_000);
  });
});

describe("coming back", () => {
  it("resumes an open question on the server's clock", async () => {
    const first = await start();
    wait(8000);
    const back = (await call(game.startDaily, { open: false })).session;
    expect(back.question).toMatchObject({ last: first.question.last, leftMs: QUESTION_MS - 8000 });
  });
  it("settles a question left to run out, and does not start the next one", async () => {
    const { sessionId } = await start();
    wait(10 * 60_000);
    const back = (await call(game.startDaily, { open: false })).session;
    expect(back).toMatchObject({ roundIndex: 1, question: null, pending: { opened: false } });
    expect(back.history[0]).toMatchObject({ end: "timeout", pts: 0 });
    expect((await rowOf(sessionId)).rounds[1].openedAt).toBeUndefined();
  });
  it("a repeated answer returns the same reveal and leaves the next question alone", async () => {
    const { sessionId } = await start();
    const { club, res } = await answerRight(sessionId, 0);
    const repeat = await call(game.guess, { sessionId, roundIndex: 0, text: nameOf(club.c), elapsedMs: 5000 });
    expect(repeat).toMatchObject({ status: "over", applied: false, reveal: res.reveal });
    expect(await call(game.giveUp, { sessionId, roundIndex: 0 })).toMatchObject({ applied: false, reveal: res.reveal });
    expect((await rowOf(sessionId)).current).toBe(1);
  });
  it("refuses a question that is not open yet, and someone else's game", async () => {
    const { sessionId } = await start();
    await expect(call(game.guess, { sessionId, roundIndex: 1, text: "Lille" })).rejects.toThrow("not open");
    await call(game.giveUp, { sessionId, roundIndex: 0 });
    await expect(call(game.guess, { sessionId, roundIndex: 1, text: "Lille" })).rejects.toThrow("not open");
    await expect(call(game.giveUp, { sessionId, roundIndex: 1 })).rejects.toThrow("not open");
    auth.user = ben;
    await expect(call(game.guess, { sessionId, roundIndex: 0, text: "Lille" })).rejects.toThrow("Session not found");
    auth.user = null;
    await expect(call(game.startDaily, { open: true })).rejects.toThrow();
  });
});

describe("nothing leaks", () => {
  it("no reply names a player before his clock starts, nor any later one", async () => {
    const created = await call(game.startDaily, { open: false });
    const rounds = (await rowOf(created.session.sessionId)).rounds as any[];
    const naming = (reply: unknown) => rounds.map((r, i) => (strings(reply).includes(r.last) ? i : -1)).filter((i) => i >= 0);
    expect(naming(created)).toEqual([]);
    expect(naming(await call(game.getToday))).toEqual([]);
    const opened = await call(game.startDaily, { open: true });
    expect(naming(opened)).toEqual([0]);
    expect(Object.keys(opened.session.question).sort()).toEqual(["first", "last", "leftMs", "look", "no"]);
    // A reactive query never carries the open player: it has no clock to send with him.
    expect(naming(await call(game.getToday))).toEqual([]);
    const { res } = await answerRight(created.session.sessionId, 0);
    expect(naming(res)).toEqual([0]);
  });
  it("no reply to an open question says anything about its clubs", async () => {
    const { sessionId } = await start();
    const wrong = await wrongClub(sessionId, 0);
    const replies = [
      await call(game.startDaily, { open: true }),
      await call(game.startDaily, { open: false }),
      await call(game.openQuestion, { sessionId, roundIndex: 0 }),
      await call(game.getToday),
      await call(game.guess, { sessionId, roundIndex: 0, text: wrong }),
      await call(game.guess, { sessionId, roundIndex: 0, text: "qqqqqqqq" }),
    ];
    for (const r of replies) await expectSilent(r, sessionId, 0);
    // Finishing one question says nothing about the next.
    const { res } = await answerRight(sessionId, 0);
    const shared = strings(res);
    await expectSilent({ ...res, reveal: null, session: { ...res.session, history: [] } }, sessionId, 1);
    expect(shared).toContain((await rowOf(sessionId)).rounds[0].last);
  });
  it("a miss reads the same whoever the player is", async () => {
    const { sessionId } = await start();
    const matcher = createClubMatcher(DATA);
    const words = ["united", "city", "sporting", "real", "athletic", "inter", "racing", "madrid", "bristol", "brihgton", "qqqqqqqq"];
    const replies: Array<Record<string, string>> = [];
    for (let i = 0; i < 3; i++) {
      if (i > 0) await call(game.openQuestion, { sessionId, roundIndex: i });
      const his = (await rowOf(sessionId)).rounds[i].clubs.map((c: any) => c.c);
      const out: Record<string, string> = {};
      for (const text of words) {
        const read = matcher.match(text, { answerIds: his });
        if (read.kind === "club" && his.includes(read.id)) continue; // a right answer, not a miss
        out[text] = JSON.stringify(await call(game.guess, { sessionId, roundIndex: i, text }));
      }
      replies.push(out);
      await call(game.giveUp, { sessionId, roundIndex: i });
    }
    let compared = 0;
    for (const text of words) {
      const said = replies.map((r) => r[text]).filter(Boolean);
      if (said.length > 1) compared++;
      expect(new Set(said).size, text).toBeLessThanOrEqual(1);
    }
    expect(compared).toBeGreaterThan(5);
  });
});

describe("challenges", () => {
  it("a friend plays the same five on the same day, and the sender sees the result", async () => {
    const mine = await playDay([true, true, false, false, false]);
    const { challengeId } = await call(game.createChallenge, { sessionId: mine.sessionId });
    expect((await call(game.createChallenge, { sessionId: mine.sessionId })).challengeId).toBe(challengeId);
    expect((await call(game.getChallenge, { challengeId })).own).toBe(true);
    auth.user = ben;
    expect(await call(game.getChallenge, { challengeId })).toMatchObject({ own: false, isToday: true, score: mine.score, total: 25, myResult: null });
    const his = await playDay();
    expect(await call(game.recordChallengeResult, { challengeId, sessionId: his.sessionId })).toEqual({ recorded: true, verdict: "won" });
    expect((await call(game.recordChallengeResult, { challengeId, sessionId: his.sessionId })).recorded).toBe(false);
    auth.user = ana;
    const [c] = (await call(game.getToday)).challenges;
    expect(c.results).toEqual([expect.objectContaining({ name: "ben", score: his.score, beatYou: true, tie: false })]);
  });
  it("a link from an earlier day replays that day's five, clean, without touching streaks", async () => {
    const mine = await playDay();
    const { challengeId } = await call(game.createChallenge, { sessionId: mine.sessionId });
    wait(2 * 24 * 3600_000);
    auth.user = ben;
    const run = await call(game.startChallenge, { challengeId, open: true });
    expect(run).toMatchObject({ created: true, session: { kind: "challenge", dateKey: mine.dateKey, score: 0, history: [] } });
    const a = await rowOf(mine.sessionId);
    const b = await rowOf(run.session.sessionId);
    expect(b.rounds.map((r: any) => r.id)).toEqual(a.rounds.map((r: any) => r.id));
    expect(b.rounds.every((r: any) => r.end === undefined && r.club === undefined)).toBe(true);
    for (let i = 0; i < 5; i++) {
      if (i > 0) await call(game.openQuestion, { sessionId: b._id, roundIndex: i });
      await answerRight(b._id, i);
    }
    expect((await call(game.getToday)).streak.current).toBe(0);
    expect((await call(game.startChallenge, { challengeId, open: true })).created).toBe(false);
  });
  it("refuses to share an unfinished day, and reads a broken link as none", async () => {
    const s = await start();
    await expect(call(game.createChallenge, { sessionId: s.sessionId })).rejects.toThrow("finished");
    expect(await call(game.getChallenge, { challengeId: "nope" })).toBeNull();
  });
});

describe("a missed day", () => {
  it("is offered once today is done, and played with its own five", async () => {
    const mine = await playDay();
    wait(24 * 3600_000);
    auth.user = ben;
    expect((await call(game.getToday)).missed).toEqual([]);
    await playDay();
    const offered = (await call(game.getToday)).missed;
    expect(offered).toHaveLength(7);
    expect(offered[0]).toEqual({ dateKey: mine.dateKey, edition: mine.edition });
    expect(await call(game.pastDay, { dateKey: mine.dateKey })).toEqual({ dateKey: mine.dateKey, edition: mine.edition, started: false });

    const run = await call(game.startPast, { dateKey: mine.dateKey, open: true });
    expect(run).toMatchObject({ created: true, session: { kind: "challenge", dateKey: mine.dateKey, score: 0, history: [] } });
    await expectSilent(run, run.session.sessionId, 0);
    const five = (await rowOf(run.session.sessionId)).rounds.map((r: any) => r.id);
    expect(five).toEqual((await rowOf(mine.sessionId)).rounds.map((r: any) => r.id));
    const before = JSON.stringify(await call(game.answerShares, { sessionId: mine.sessionId }));
    const streak = (await call(game.getToday)).streak.current;
    for (let i = 0; i < 5; i++) {
      if (i > 0) await call(game.openQuestion, { sessionId: run.session.sessionId, roundIndex: i });
      await answerRight(run.session.sessionId, i);
    }
    // Played late: the streak, the rarity count and the list say so.
    expect((await call(game.getToday)).streak.current).toBe(streak);
    expect(JSON.stringify(await call(game.answerShares, { sessionId: mine.sessionId }))).toBe(before);
    expect((await call(game.getToday)).missed).toEqual(offered.slice(1));
    expect(await call(game.startPast, { dateKey: mine.dateKey, open: true })).toMatchObject({ created: false, session: { status: "completed" } });
    expect((await call(game.pastDay, { dateKey: mine.dateKey })).started).toBe(true);
  });
  it("is never today, tomorrow, before the first edition or nonsense", async () => {
    const today = (await call(game.getToday)).dateKey;
    for (const dateKey of [today, "2099-01-01", "2026-12-24", "2026-12-32", "x"]) {
      expect(await call(game.pastDay, { dateKey }), dateKey).toBeNull();
      await expect(call(game.startPast, { dateKey, open: true }), dateKey).rejects.toThrow("No such edition");
    }
  });
});

describe("after the last question", () => {
  const DAY = 864e5;
  it("keeps the week's score against the cat, Monday to Sunday", async () => {
    vi.setSystemTime(NOON - DAY); // Saturday: two of five shirts kept, the cat's day
    await playDay([true, true, false, false, false]);
    expect((await call(game.getToday)).week).toEqual({ you: 0, cat: 1 });
    vi.setSystemTime(NOON);
    expect((await call(game.getToday)).week).toBeNull(); // nothing before today's is over
    await playDay([true, true, true, false, false]);
    expect((await call(game.getToday)).week).toEqual({ you: 1, cat: 1 });
    vi.setSystemTime(NOON + DAY); // Monday starts again
    await playDay([false, false, false, false, false]);
    expect((await call(game.getToday)).week).toEqual({ you: 0, cat: 1 });
  });
  it("starts weeks on Monday across a year's end", () => {
    expect(["2026-12-28", "2026-12-31", "2027-01-03", "2027-01-04"].map(weekStart)).toEqual(["2026-12-28", "2026-12-28", "2026-12-28", "2027-01-04"]);
  });
  it("says how many clubs tomorrow's last player had, and is right about it", async () => {
    await playDay();
    const said = (await call(game.getToday)).tomorrow;
    vi.setSystemTime(NOON + DAY);
    const s = await start();
    expect((await rowOf(s.sessionId)).rounds[4].clubs).toHaveLength(said);
  });
});
