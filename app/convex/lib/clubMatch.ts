/**
 * Club name reader for Forgotten Club.
 *
 * Reads what a player typed ("man u", "Séville", "Bayern Munchen", "qpr", "montpelier") and says which club it is.
 * Pure module: no Convex or browser imports, so the backend, the tests and the validator share it.
 *
 * Order of trust, first hit wins:
 *   1. an exact name, short name or alias                       "spurs"
 *   2. part of a name, listed in `ambiguous`                     "manchester" → a choice
 *      a name several clubs really have, listed in `sameName`    "nacional" → his, or else the best known
 *   3. the same with club words dropped (FC, AC, SC, 1., 04…)    "fc basel 1893"
 *   4. part of one club's name, or a name with extra words       "hove albion", "liverpool (loan)"
 *   5. a typo, with a budget that grows with the length          "galatasary"
 * A typo that fits two clubs equally well becomes a choice, never a guess.
 */
export interface ForgottenKit {
  p: "plain" | "stripes" | "hoops" | "halves" | "sleeves";
  a: string;
  b: string;
  s: string;
  k: string;
}
export interface ForgottenClubEntry {
  name: string;
  short?: string;
  country: string;
  aliases: string[];
  kit?: ForgottenKit;
}
export interface ClubMatchData {
  clubs: Record<string, ForgottenClubEntry>;
  extraClubs?: Record<string, ForgottenClubEntry>;
  /** Names that several clubs share: the reply is always a choice, best known first. */
  ambiguous?: Record<string, string[]>;
  /**
   * Names that several clubs really go by ("Nacional", "Sporting", "Al Ahli"), best known first.
   * Someone who types one has named the club, so it counts when one of them is an answer.
   */
  sameName?: Record<string, string[]>;
}
export interface ClubMatchOptions {
  /**
   * The clubs that are right answers. Used for one thing only: when a misspelling is
   * equally or almost equally close to several clubs, the right answer wins the tie.
   * An exact club name is never bent towards the answer, and a choice list never
   * changes because of it, so the reply gives nothing away.
   */
  answerIds?: readonly string[];
  /** Time is up and there is no second try: read a choice as the right answer if it holds exactly one. */
  final?: boolean;
}
export type ClubMatch =
  | { kind: "club"; id: string; fixed: boolean }
  | { kind: "pick"; ids: string[] }
  | { kind: "unknown"; suggest?: string };

const LETTERS: Record<string, string> = {
  ß: "ss", ø: "o", æ: "ae", œ: "oe", ı: "i", ł: "l", đ: "d", ð: "d", þ: "th", ə: "a", ħ: "h", ŋ: "n",
};
const WORDS: Record<string, string> = {
  utd: "united", untied: "united", unt: "united", saint: "st", sankt: "st", ste: "st", sainte: "st", santo: "st",
};
/** Joining words that people add or leave out freely. */
const FILLER = new Set(["and", "et", "und", "the", "n"]);
/** Words that say "this is a club" and nothing about which one. */
const GENERIC = new Set(
  ("fc cf sc ac afc cfc as ssc us sv vfb vfl vfr tsv tsg spvgg fsv fk sk nk hnk gnk mfk bk if ik ifk ff is aik sco losc ogc ca cd ud sd rcd rc cr rcs ec ss ssd cp " +
    "club football futbol futebol fussball calcio soccer team kf jk ks mks aek pfc acf osc rsc krc kv kvc kaa kas sfp hsc hc aj ea fcb gd cs csd ad ae cska st1 1 04 05 07 09 1846 1860 1893 1899 1900 1901 1903 1904 1907 1909 1910 1913 1919 " +
    "deportivo deportes balompie de del la le los olympique").split(" "),
);
/** Extra words around a real name: "arsenal youth", "chelsea on loan", "real madrid b". */
const NOISE = new Set(
  ("loan loaned on in at from to youth academy reserves reserve juniors junior u15 u16 u17 u18 u19 u20 u21 u23 ii b 2 2nd first second castilla atletic jong primavera " +
    "england scotland spain france italy germany portugal netherlands holland belgium turkey usa mls brazil argentina premier league championship team pret en prete cedido his he played for").split(" "),
);

export function normalizeClub(text: string): string {
  let out = "";
  for (const ch of text.toLowerCase().trim()) out += LETTERS[ch] ?? ch;
  return out
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.'’`´ʼ"“”]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((w, _, line) => WORDS[w] ?? (line.length > 1 && w.length > 3 && w !== "saints" && (slips(w, "saint", 1) < 2 || slips(w, "sainte", 1) < 2) ? "st" : w))
    .filter((w) => w && !FILLER.has(w))
    .join(" ");
}
const squash = (s: string) => s.replace(/ /g, "");
const core = (norm: string) => norm.split(" ").filter((w) => !GENERIC.has(w)).join(" ");

/** What a name sounds like, near enough: used to see that "Moenchengladbach" is "Mönchengladbach". */
export function soundOf(key: string): string {
  return key
    .replace(/sch/g, "s").replace(/ph/g, "f").replace(/tch/g, "c").replace(/ch/g, "c").replace(/ck/g, "c").replace(/qu/g, "c")
    .replace(/[kq]/g, "c").replace(/oe/g, "o").replace(/ue/g, "u").replace(/ae/g, "a").replace(/ou/g, "u").replace(/oo/g, "u")
    .replace(/eau|au/g, "o").replace(/ei|ie|ea|ee|ey|y/g, "i").replace(/z/g, "s").replace(/w/g, "v").replace(/th/g, "t").replace(/gh/g, "g").replace(/h/g, "")
    .replace(/(.)\1+/g, "$1");
}

/** Edit distance where swapping two neighbours counts as one slip. Gives up (returns max+1) once past `max`. */
export function slips(a: string, b: string, max: number): number {
  const n = a.length, m = b.length;
  if (Math.abs(n - m) > max) return max + 1;
  if (m >= ROWS[0].length) return a === b ? 0 : max + 1; // typed text is cut to 80 letters, names are shorter
  let [p2, p1, cur] = ROWS;
  for (let j = 0; j <= m; j++) p1[j] = j;
  for (let i = 1; i <= n; i++) {
    // Only the diagonal band can stay within `max`.
    const from = Math.max(1, i - max), to = Math.min(m, i + max);
    cur[from - 1] = from === 1 ? i : max + 1;
    let low = cur[from - 1];
    const ca = a.charCodeAt(i - 1), before = i > 1 ? a.charCodeAt(i - 2) : -1;
    for (let j = from; j <= to; j++) {
      const cb = b.charCodeAt(j - 1);
      let v = p1[j - 1] + (ca === cb ? 0 : 1);
      if (cur[j - 1] + 1 < v) v = cur[j - 1] + 1;
      if (j < i + max && p1[j] + 1 < v) v = p1[j] + 1;
      if (j > 1 && ca === b.charCodeAt(j - 2) && before === cb && p2[j - 2] + 1 < v) v = p2[j - 2] + 1;
      cur[j] = v;
      if (v < low) low = v;
    }
    if (low > max) return max + 1;
    [p2, p1, cur] = [p1, cur, p2];
  }
  return Math.min(p1[m], max + 1);
}
const ROWS = [new Uint8Array(200), new Uint8Array(200), new Uint8Array(200)];

/** Which letters a word uses, one bit each: two words whose letters differ too much cannot be a few slips apart. */
function letters(key: string): number {
  let m = 0;
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    m |= c >= 97 ? 1 << (c - 97) : 1 << (26 + (c % 5));
  }
  return m;
}
function bits(m: number): number {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
}
/** How many slips we forgive in a word of this length. */
export const slipBudget = (len: number) => (len < 4 ? 0 : len < 7 ? 1 : len < 12 ? 2 : 3);

const MAX_PICK = 8;

export function createClubMatcher(data: ClubMatchData) {
  const all: Record<string, ForgottenClubEntry> = { ...(data.extraClubs ?? {}), ...data.clubs };
  const exact = new Map<string, string[]>();
  const loose = new Map<string, string[]>();
  const shared = new Map<string, string[]>();
  const words = new Map<string, Set<string>>();
  const keys: { key: string; id: string; sound: string; letters: number }[] = [];
  const add = (m: Map<string, string[]>, k: string, id: string) => {
    if (!k) return;
    const v = m.get(k);
    if (!v) m.set(k, [id]);
    else if (!v.includes(id)) v.push(id);
  };
  for (const [k, ids] of Object.entries(data.ambiguous ?? {})) shared.set(squash(normalizeClub(k)), ids.filter((i) => all[i]));
  const same = new Map<string, string[]>();
  for (const [k, ids] of Object.entries(data.sameName ?? {})) same.set(squash(normalizeClub(k)), ids.filter((i) => all[i]));
  const taken = (k: string) => shared.has(k) || same.has(k);
  // A shared name can be misspelled too ("manchestre", "arsnal"): it is kept under "=name" and looked up again when it fits.
  for (const k of [...shared.keys(), ...same.keys()]) keys.push({ key: k, id: `=${k}`, sound: soundOf(k), letters: letters(k) });
  const nameWords = new Map<string, Set<string>[]>();
  for (const [id, c] of Object.entries(all)) {
    const seen = new Set<string>();
    const sets: Set<string>[] = [];
    for (const n of [c.name, c.short ?? "", ...c.aliases]) {
      const norm = normalizeClub(n);
      if (!norm) continue;
      const key = squash(norm);
      if (!taken(key)) {
        add(exact, key, id);
        if (!seen.has(key)) keys.push({ key, id, sound: soundOf(key), letters: letters(key) });
        seen.add(key);
      }
      const co = core(norm), ck = squash(co);
      if (ck.length > 2 && !taken(ck)) {
        add(loose, ck, id);
        if (!seen.has(ck) && ck.length > 4) keys.push({ key: ck, id, sound: soundOf(ck), letters: letters(ck) });
        seen.add(ck);
      }
      const set = new Set((co || norm).split(" "));
      sets.push(set);
      for (const w of set) {
        if (!words.has(w)) words.set(w, new Set());
        words.get(w)!.add(id);
      }
    }
    nameWords.set(id, sets);
  }
  // Best known first in every list: answers of the game before the extra clubs, then file order.
  const rank = new Map(Object.keys(data.clubs).concat(Object.keys(data.extraClubs ?? {})).map((id, i) => [id, i]));
  const byRank = (ids: Iterable<string>) => [...new Set(ids)].sort((a, b) => rank.get(a)! - rank.get(b)!).slice(0, MAX_PICK);
  const one = (ids: string[] | undefined, fixed: boolean): ClubMatch | null =>
    !ids?.length ? null : ids.length === 1 ? { kind: "club", id: ids[0], fixed } : { kind: "pick", ids: byRank(ids) };

  // Grouped by length and by sound, so a misspelling is only measured against names it could be.
  // "Barcelona SC" without its SC is "Barcelona", but that name has an owner.
  const byLength: (typeof keys)[] = [];
  const bySound = new Map<string, typeof keys>();
  for (const k of keys) {
    if (exact.has(k.key) && !exact.get(k.key)!.includes(k.id)) continue;
    (byLength[k.key.length] ??= []).push(k);
    if (k.sound.length < 4) continue;
    const alike = bySound.get(k.sound);
    if (alike) alike.push(k);
    else bySound.set(k.sound, [k]);
  }

  function read(text: string, answers: Set<string>): ClubMatch {
    const norm = normalizeClub(text.slice(0, 80));
    const key = squash(norm);
    if (key.length < 2) return { kind: "unknown" };
    const direct = (k: string) => {
      const s = shared.get(k), t = same.get(k);
      if (t?.length) {
        const right = t.filter((i) => answers.has(i));
        return (right.length > 1 ? { kind: "pick", ids: t.slice(0, MAX_PICK) } : { kind: "club", id: right[0] ?? t[0], fixed: false }) as ClubMatch;
      }
      return s?.length ? ({ kind: "pick", ids: s.slice(0, MAX_PICK) } as ClubMatch) : one(exact.get(k), false);
    };
    let r = direct(key);
    if (r) return r;
    const kept = norm.split(" ").filter((w) => !NOISE.has(w)).join(" ");
    if (!kept) return { kind: "unknown" }; // only "france", "on loan"…
    const co = core(norm), ck = squash(co);
    r = ck ? direct(ck) ?? one(loose.get(ck), false) : null;
    if (r) return r;
    // Extra words around a real name.
    if (kept !== norm) {
      const k2 = squash(kept), c2 = squash(core(kept));
      r = direct(k2) ?? (c2 ? direct(c2) ?? one(loose.get(c2), false) : null);
      if (r) return r;
    }
    // Part of a name: every typed word belongs to the same club name.
    const typed = co.split(" ").filter((w) => w.length > 2);
    if (typed.length) {
      let ids: string[] | null = null;
      for (const w of typed) {
        const has = words.get(w);
        ids = has ? (ids ? ids.filter((i) => has.has(i)) : [...has]) : [];
      }
      const hit = (ids ?? []).filter((i) => nameWords.get(i)!.some((s) => typed.every((w) => s.has(w))));
      r = one(hit, false);
      if (r && (typed.join("").length > 4 || hit.length === 1)) return r;
    }
    // Slips.
    const tries = [...new Set([key, ck.length > 4 ? ck : key])];
    const best = new Map<string, number>();
    let near = 99, nearId = "";
    for (const t of tries) {
      const forgiven = slipBudget(t.length), mine = letters(t);
      const hit = (k: (typeof keys)[number], d: number) => {
        if (d < (best.get(k.id) ?? 99)) best.set(k.id, d);
      };
      for (let len = Math.max(1, t.length - forgiven - 1); len <= t.length + forgiven + 1; len++) {
        const budget = Math.min(slipBudget(len), forgiven), reach = budget + 1;
        for (const k of byLength[len] ?? []) {
          // Each slip changes at most two letters of the set, so most names are out before the slow count.
          if (bits(mine ^ k.letters) > 2 * reach) continue;
          const d = slips(t, k.key, reach);
          if (d <= budget) hit(k, d);
          else if (d === reach && len > 5 && t.length > 5 && d < near && k.key[0] === t[0]) {
            // One slip too many to accept, close enough to ask "did you mean". People rarely miss the first letter.
            near = d;
            nearId = k.id[0] === "=" ? same.get(k.id.slice(1))?.[0] ?? "" : k.id;
          }
        }
      }
      // Written the way it sounds: as good as one slip.
      const snd = soundOf(t);
      if (forgiven) for (const k of bySound.get(snd) ?? []) if (slipBudget(k.key.length)) hit(k, 1);
    }
    let choice: string[] | undefined;
    if (best.size) {
      const nearest = Math.min(...best.values());
      for (const [id, d] of [...best]) {
        if (id[0] !== "=") continue;
        best.delete(id);
        const one = same.get(id.slice(1));
        if (one?.length) {
          for (const i of one.some((x) => answers.has(x)) ? one.filter((x) => answers.has(x)) : one.slice(0, 1)) best.set(i, Math.min(d, best.get(i) ?? 99));
        } else if (d === nearest) choice = shared.get(id.slice(1))?.slice(0, MAX_PICK);
      }
      if (choice?.length && ![...best].some(([, d]) => d === nearest)) return { kind: "pick", ids: choice };
    }
    if (best.size) {
      const list = [...best].sort((a, b) => a[1] - b[1]);
      const d0 = list[0][1];
      const close = list.filter((x) => x[1] <= d0 + 1);
      const right = close.filter((x) => answers.has(x[0]));
      if (right.length === 1) return { kind: "club", id: right[0][0], fixed: true };
      const tie = list.filter((x) => x[1] === d0).map((x) => x[0]);
      return tie.length === 1 ? { kind: "club", id: tie[0], fixed: true } : { kind: "pick", ids: byRank(tie) };
    }
    return nearId ? { kind: "unknown", suggest: nearId } : { kind: "unknown" };
  }
  return {
    match(text: string, opts: ClubMatchOptions = {}): ClubMatch {
      const answers = new Set(opts.answerIds ?? []);
      const r = read(text, answers);
      if (opts.final && r.kind === "pick") {
        const right = r.ids.filter((i) => answers.has(i));
        if (right.length === 1) return { kind: "club", id: right[0], fixed: false };
      }
      return r;
    },
    /** Every exact name and the clubs that own it: the validator uses it to find silent collisions. */
    names: () => exact,
    entry: (id: string): ForgottenClubEntry | undefined => all[id],
  };
}
export type ClubMatcher = ReturnType<typeof createClubMatcher>;
