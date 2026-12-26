/**
 * Forgotten Club: does the reader understand what people type?
 * Runs over every club in the game, so a new club with a clashing alias fails here before anyone meets it.
 */
import { describe, expect, it } from "vitest";
import raw from "../../convex/data/forgottenClub.json";
import { TYPING } from "./forgottenClubTyping";
import { createClubMatcher, normalizeClub, type ClubMatch, type ClubMatchData } from "../../convex/lib/clubMatch";

const data = raw as unknown as ClubMatchData & { questions: { id: string; clubs: { c: string; pts: number }[] }[] };
const reader = createClubMatcher(data);
const all = { ...data.extraClubs, ...data.clubs };
const key = (s: string) => normalizeClub(s).replace(/ /g, "");
const shared = new Map(
  [...Object.entries(data.ambiguous ?? {}), ...Object.entries(data.sameName ?? {})].map(([n, ids]) => [key(n), ids]),
);
const says = (r: ClubMatch) => (r.kind === "club" ? r.id : r.kind === "pick" ? `pick:${r.ids.join(",")}` : `unknown${r.suggest ? `?${r.suggest}` : ""}`);

describe("every club by every name it has", () => {
  it("is found by name, short name and alias", () => {
    const missed: string[] = [];
    for (const [id, c] of Object.entries(all))
      for (const n of [c.name, c.short, ...c.aliases]) {
        if (!n) continue;
        const r = reader.match(n, { answerIds: [id] });
        const ok = shared.has(key(n))
          ? (r.kind === "club" && r.id === id) || (r.kind === "pick" && r.ids.includes(id))
          : r.kind === "club" && r.id === id && !r.fixed;
        if (!ok) missed.push(`${id} "${n}" → ${says(r)}`);
      }
    expect(missed).toEqual([]);
  });

  it("no name belongs to two clubs without being listed as shared", () => {
    const twice = [...reader.names()].filter(([, ids]) => ids.length > 1).map(([n, ids]) => `${n}: ${ids}`);
    expect(twice).toEqual([]);
  });

  it("takes capitals, accents, dots, hyphens and spaces any way they come", () => {
    const missed: string[] = [];
    for (const [id, c] of Object.entries(all)) {
      if (shared.has(key(c.name))) continue;
      const plain = c.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      for (const n of [c.name.toUpperCase(), ` ${plain.toLowerCase()} `, plain.replace(/[-.']/g, " "), c.name.replace(/ /g, "-"), `${c.name}.`]) {
        const r = reader.match(n, { answerIds: [id] });
        if (!(r.kind === "club" && r.id === id)) missed.push(`${id} "${n}" → ${says(r)}`);
      }
    }
    expect(missed).toEqual([]);
  });
});

// ── Typos ───────────────────────────────────────────────────────────────────

const NEAR: Record<string, string> = {
  q: "wa", w: "qes", e: "wrd", r: "etf", t: "ryg", y: "tuh", u: "yij", i: "uok", o: "ipl", p: "ol", a: "qsz", s: "adwx", d: "sfec", f: "dgrv",
  g: "fhtb", h: "gjyn", j: "hkum", k: "jli", l: "kop", z: "ax", x: "zsc", c: "xvd", v: "cbf", b: "vgn", n: "bhm", m: "nj",
};
/** Every single slip of a name: a letter dropped, doubled, swapped with its neighbour, or hit one key over; a space lost. */
function* typos(name: string): Generator<[string, string]> {
  const t = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === " ") yield ["space", t.slice(0, i) + t.slice(i + 1)];
    if (!/[a-z]/.test(c)) continue;
    yield ["drop", t.slice(0, i) + t.slice(i + 1)];
    yield ["double", t.slice(0, i) + c + t.slice(i)];
    if (/[a-z]/.test(t[i + 1] ?? "") && t[i + 1] !== c) yield ["swap", t.slice(0, i) + t[i + 1] + c + t.slice(i + 2)];
    for (const k of NEAR[c] ?? "") yield ["key", t.slice(0, i) + k + t.slice(i + 1)];
  }
}

describe("one slip of the finger", () => {
  it("still gives the club when it is an answer, and never quietly another one", () => {
    const count: Record<string, [number, number]> = {};
    const wrong: string[] = [];
    // One club in six on every run; FULL_TYPOS=1 goes through all of them (half a minute).
    const some = Object.entries(data.clubs).filter((_, i) => process.env.FULL_TYPOS || i % 6 === 0);
    for (const [id, c] of some)
      for (const n of new Set([c.name, c.short ?? c.name])) {
        if (key(n).length < 5) continue;
        for (const [kind, t] of typos(n)) {
          const r = reader.match(t, { answerIds: [id] });
          const ok = (r.kind === "club" && r.id === id) || (r.kind === "pick" && r.ids.includes(id));
          const row = (count[kind] ??= [0, 0]);
          row[0]++;
          if (ok) row[1]++;
          // Typing another club's own name letter for letter is not a slip we can see.
          else if (r.kind === "club" && r.fixed) wrong.push(`${id} "${t}" → ${r.id}`);
        }
      }
    const [n, good] = Object.values(count).reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
    if (process.env.SHOW_RATES)
      console.log(`typos ${n}, understood ${((100 * good) / n).toFixed(2)}%`, Object.fromEntries(Object.entries(count).map(([k, v]) => [k, ((100 * v[1]) / v[0]).toFixed(2)])));
    expect(wrong).toEqual([]);
    expect(good / n).toBeGreaterThan(0.97);
  }, 120_000);
});

// ── What people really write ────────────────────────────────────────────────

describe("the way fans write clubs", () => {
  it("reads nicknames, other languages and everyday misspellings", () => {
    const missed: string[] = [];
    for (const line of TYPING.trim().split("\n")) {
      const [typed, want] = line.split(" = ");
      const got = says(reader.match(typed)).replace("pick:", "? ");
      if (got !== want) missed.push(`"${typed}" → ${got}, meant ${want}`);
    }
    expect(missed).toEqual([]);
  });

  it("tells close names apart", () => {
    const pairs: [string, string][] = [
      ["Lyon", "lyon"], ["León", "leon"], ["Leon", "leon"], ["Inter", "inter-milan"], ["Inter Miami", "inter-miami"], ["Milan", "ac-milan"],
      ["Sporting", "sporting-cp"], ["Sporting Gijón", "sporting-gijon"], ["Sporting KC", "sporting-kansas-city"], ["Rangers", "rangers"], ["QPR", "queens-park-rangers"],
      ["Real Madrid", "real-madrid"], ["Real Sociedad", "real-sociedad"], ["Real Betis", "betis"], ["Newcastle", "newcastle-united"], ["Newcastle Jets", "newcastle-jets"],
      ["Barcelona", "barcelona"], ["Barcelona SC", "barcelona-sc"], ["Arsenal", "arsenal"], ["Arsenal de Sarandí", "arsenal-de-sarandi"], ["Everton", "everton"],
      ["Everton de Viña del Mar", "everton-chile"], ["Liverpool", "liverpool"], ["Liverpool Montevideo", "liverpool-montevideo"], ["Athletic Bilbao", "athletic-bilbao"],
      ["Atlético Madrid", "atletico-madrid"], ["River Plate", "river-plate"], ["River Plate Montevideo", "river-plate-montevideo"], ["Santos", "santos"],
      ["Santos Laguna", "santos-laguna"], ["Angers", "angers"], ["Cannes", "cannes"], ["Vannes", "vannes"], ["Bologne", "bologna"], ["Boulogne", "boulogne"],
      ["Mons", "mons"], ["Lens", "lens"], ["Nantes", "nantes"], ["Nancy", "nancy"], ["Metz", "metz"], ["Bari", "bari"], ["Al-Nassr", "al-nassr"], ["Al Nasr Dubai", "al-nasr-dubai"],
      ["Al Ahli", "al-ahli"], ["Al Ahly", "al-ahly"], ["Atalanta", "atalanta"], ["Atlanta United", "atlanta-united"], ["Reggina", "reggina"], ["Reggiana", "reggiana"],
      ["Dundee", "dundee"], ["Dundee United", "dundee-united"], ["Sheffield United", "sheffield-united"], ["Sheffield Wednesday", "sheffield-wednesday"],
    ];
    const missed = pairs.filter(([t, id]) => says(reader.match(t)) !== id).map(([t, id]) => `${t} → ${says(reader.match(t))}, not ${id}`);
    expect(missed).toEqual([]);
  });

  it("makes nothing of words that are not a club", () => {
    for (const t of ["", " ", "x", "fc", "i dont know", "france", "england", "on loan", "asdfgh", "?!", "12345", "👍", "no idea at all mate"])
      expect(reader.match(t).kind, t).toBe("unknown");
    expect(reader.match("a".repeat(5000)).kind).toBe("unknown");
  });
});

describe("inside a question", () => {
  it("a club he never played for, written right, never scores", () => {
    const wrong: string[] = [];
    for (const q of data.questions) {
      const answers = q.clubs.map((c) => c.c);
      for (const [id, c] of Object.entries(all)) {
        if (answers.includes(id) || shared.has(key(c.name))) continue;
        const r = reader.match(c.name, { answerIds: answers });
        if (r.kind !== "club" || r.id !== id) wrong.push(`${q.id}: ${c.name} → ${says(r)}`);
      }
    }
    expect(wrong).toEqual([]);
  }, 60_000);

  it("a shared name gives the same choice whether or not it hides an answer", () => {
    for (const [name, ids] of Object.entries(data.ambiguous ?? {}))
      for (const id of ids) expect(reader.match(name, { answerIds: [id] })).toEqual(reader.match(name));
  });

  it("takes the choice as his club when time is up", () => {
    expect(reader.match("manchester", { answerIds: ["manchester-city", "chelsea"], final: true })).toMatchObject({ kind: "club", id: "manchester-city" });
    expect(reader.match("manchester", { answerIds: ["manchester-city", "manchester-united"], final: true }).kind).toBe("pick");
    expect(reader.match("manchester", { answerIds: ["chelsea"], final: true }).kind).toBe("pick");
  });

  it("is fast enough to answer while someone types", () => {
    const words = ["galatasary", "borusia monchengladbch", "paris saint germian", "qwertyuiop", "wolverhamptn wandrers"];
    for (const w of words) reader.match(w);
    const start = performance.now();
    for (let i = 0; i < 200; i++) reader.match(words[i % words.length]);
    expect((performance.now() - start) / 200).toBeLessThan(5);
  });
});

describe("initials and nicknames several clubs share", () => {
  it.each([
    ["FCB", "bayern-munich"], ["fcb", "barcelona"], ["fcb", "basel"], ["AFC", "ajax"], ["CFC", "celtic"], ["sfc", "sunderland"], ["the eagles", "crystal-palace"],
    ["Eagles", "benfica"], ["the blues", "birmingham-city"], ["reds", "nottingham-forest"], ["canaries", "nantes"], ["rossoblu", "bologna"], ["Rangers", "queens-park-rangers"],
  ])("%s counts for %s when he played there", (typed, id) => {
    expect(reader.match(typed, { answerIds: [id] })).toMatchObject({ kind: "club", id });
  });
  it.each([["fcb", "barcelona"], ["afc", "arsenal"], ["blues", "chelsea"], ["eagles", "crystal-palace"], ["inter", "inter-milan"], ["rangers", "rangers"]])(
    "%s is %s when none of them is right",
    (typed, id) => expect(reader.match(typed, { answerIds: ["everton"] })).toMatchObject({ kind: "club", id }),
  );
});
