/**
 * The finder on the grid answer pages: any two clubs, or a club and a country,
 * and who fits. Plain DOM on the static page (seo/gridFinder.mjs writes the
 * form and the files), started by SeoPageHost once the app is there.
 */
import { track } from "@/lib/analytics";

/** slug, name, players, other words people type. */
export type FinderEntry = [slug: string, name: string, count: number, ...words: string[]];
export interface FinderIndex {
  players: number;
  clubs: FinderEntry[];
  countries: FinderEntry[];
  pages: string[];
}
/** Wikidata number (or our id), name, country, years at the club, how well known. */
export type FinderRow = [id: number | string, name: string, country: string, years: string, fame: number];
export interface Choice {
  kind: "club" | "country";
  slug: string;
  name: string;
}
export interface Fit {
  name: string;
  detail: string;
}

const LETTERS: Record<string, string> = { ø: "o", ł: "l", ı: "i", ß: "ss", æ: "ae", œ: "oe", đ: "d", ð: "d", þ: "th" };
export const plain = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’.]/g, "")
    .toLowerCase()
    .replace(/[øłıßæœđðþ]/g, (c) => LETTERS[c])
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** 3 the whole name, 2 its beginning, 1 every typed word begins one of its words, 0 no. */
function fits(typed: string, name: string): number {
  if (name === typed) return 3;
  if (name.startsWith(typed)) return 2;
  const words = name.split(" ");
  return typed.split(" ").every((t) => words.some((w) => w.startsWith(t))) ? 1 : 0;
}

export function suggest(index: FinderIndex, query: string, limit = 6): Choice[] {
  const typed = plain(query);
  if (!typed) return [];
  const rate = (kind: Choice["kind"], list: FinderEntry[]) =>
    list.flatMap(([slug, name, count, ...words]) => {
      const rank = Math.max(...[name, ...words].map((w) => fits(typed, plain(w))));
      return rank ? [{ kind, slug, name, rank, count }] : [];
    });
  return [...rate("club", index.clubs), ...rate("country", index.countries)]
    .sort((a, b) => b.rank - a.rank || b.count - a.count)
    .slice(0, limit)
    .map(({ kind, slug, name }) => ({ kind, slug, name }));
}

/** The one a finished text means: its exact name or another word for it. */
export function exact(index: FinderIndex, text: string): Choice | null {
  const typed = plain(text);
  const same = ([, name, , ...words]: FinderEntry) => [name, ...words].some((w) => plain(w) === typed);
  const club = index.clubs.find(same);
  if (club) return { kind: "club", slug: club[0], name: club[1] };
  const country = index.countries.find(same);
  return country ? { kind: "country", slug: country[0], name: country[1] } : null;
}

/** Everybody we know of who fits, best known first. */
export async function whoFits(a: Choice, b: Choice, load: (slug: string) => Promise<FinderRow[]>): Promise<Fit[]> {
  if (a.kind === "country" && b.kind === "country") throw new Error("a box needs a club");
  if (a.kind === "club" && b.kind === "club") {
    const [left, right] = await Promise.all([load(a.slug), load(b.slug)]);
    const years = new Map(right.map((r) => [r[0], r[3]]));
    return left
      .filter((r) => years.has(r[0]))
      .map((r) => ({ name: r[1], detail: [`${a.name} ${r[3]}`.trim(), `${b.name} ${years.get(r[0])}`.trim()].join(" · ") }));
  }
  const [club, country] = a.kind === "club" ? [a, b] : [b, a];
  return (await load(club.slug)).filter((r) => r[2] === country.name).map((r) => ({ name: r[1], detail: `${club.name} ${r[3]}`.trim() }));
}

/** The address of the page about this box, if there is one. */
export function boxPage(index: FinderIndex, a: Choice, b: Choice): string | null {
  const hit = [`${a.slug}-and-${b.slug}`, `${b.slug}-and-${a.slug}`].find((x) => index.pages.includes(x));
  // Monaco is a club and a country: only a box of two clubs, or club first, has the page's meaning.
  if (!hit || (a.kind !== b.kind && !hit.startsWith((a.kind === "club" ? a : b).slug))) return null;
  return `/who-played-for/${hit}/`;
}

const SHOWN = 8;

export function startBoxFinder(form: HTMLFormElement): () => void {
  const stop = new AbortController();
  const on = { signal: stop.signal };
  const inputs = [...form.querySelectorAll<HTMLInputElement>("input")];
  const out = form.querySelector<HTMLElement>(".out")!;
  const files = new Map<string, Promise<unknown>>();
  const read = <T,>(name: string): Promise<T> => {
    if (!files.has(name)) {
      const got = fetch(`/grid-finder/${name}.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
      got.catch(() => files.delete(name)); // the next try asks again
      files.set(name, got);
    }
    return files.get(name) as Promise<T>;
  };
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = ""): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const say = (text: string) => out.replaceChildren(el("p", text));
  const failed = () => say("That did not load. Check your connection and pick again.");

  /** What was picked from a list: Monaco is a club and a country, and the text alone says neither. */
  const picked: (Choice | null)[] = [null, null];
  let turn = 0;
  let answered = "";
  async function answer() {
    if (inputs.some((i) => !i.value.trim())) return;
    const mine = ++turn;
    try {
      const index = await read<FinderIndex>("index");
      if (mine !== turn) return;
      const [a, b] = inputs.map((i, at) => picked[at] ?? exact(index, i.value));
      if (!a || !b) return;
      const box = `${a.kind}:${a.slug}|${b.kind}:${b.slug}`;
      if (box === answered) return;
      if (a.kind === "country" && b.kind === "country") return say("Pick at least one club.");
      if (a.kind === b.kind && a.slug === b.slug) return say("Pick two different clubs.");
      const men = await whoFits(a, b, (slug) => read<FinderRow[]>(slug));
      if (mine !== turn) return;
      answered = box;
      show(index, a, b, men);
      // "Play a whole grid" then deals these two.
      document.querySelector<HTMLElement>('#seo a.seo-cta[href^="/verve-grid"]')?.setAttribute("data-with", `${a.slug},${b.slug}`);
      track("grid_box_found", { a: a.slug, b: b.slug, with: b.kind === "country" || a.kind === "country" ? "country" : "club", found: men.length, has_page: boxPage(index, a, b) !== null });
    } catch {
      if (mine === turn) failed();
    }
  }

  function show(index: FinderIndex, a: Choice, b: Choice, men: Fit[]) {
    const head = el("p");
    head.append(el("strong", men.length === 1 ? "1 player" : men.length ? `${men.length} players` : "Nobody"), men.length ? ` for ${a.name} and ${b.name}${men.length > 2 ? ", best known first" : ""}` : ` we know of fits ${a.name} and ${b.name}. There may still be someone.`);
    const list = el("ul");
    const add = (some: Fit[]) => list.append(...some.map((m) => {
      const li = el("li");
      li.append(el("strong", m.name), el("span", m.detail));
      return li;
    }));
    add(men.slice(0, SHOWN));
    const parts: HTMLElement[] = [head, list];
    if (men.length > SHOWN) {
      const more = el("button", `Show all ${men.length}`);
      more.type = "button";
      more.addEventListener("click", () => {
        add(men.slice(SHOWN));
        more.remove();
      });
      parts.push(more);
    }
    const page = boxPage(index, a, b);
    if (page && page !== window.location.pathname) {
      const p = el("p");
      const link = el("a", "Their games, and what people answer most");
      link.href = page;
      p.append(link);
      parts.push(p);
    }
    parts.push(el("p", `From the careers of ${index.players.toLocaleString("en-GB")} players in VerveQ's games, not every squad ever.`, "s"));
    out.replaceChildren(...parts);
  }

  inputs.forEach((input, at) => {
    const box = el("ul", "", "pick");
    box.id = `seo-find-${at}`;
    box.setAttribute("role", "listbox");
    box.hidden = true;
    input.parentElement!.append(box);
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", box.id);
    input.setAttribute("aria-expanded", "false");
    let shown: Choice[] = [];
    let lit = -1;
    const close = () => {
      box.hidden = true;
      lit = -1;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    };
    const take = (c: Choice) => {
      input.value = c.name;
      picked[at] = c;
      close();
      const other = inputs[1 - at];
      if (!other.value.trim()) other.focus();
      else input.blur(); // the keyboard makes room for the answer
      void answer();
    };
    const light = (to: number) => {
      lit = (to + shown.length) % shown.length;
      [...box.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === lit)));
      input.setAttribute("aria-activedescendant", `${box.id}-${lit}`);
    };
    const offer = async () => {
      const typed = input.value;
      let index: FinderIndex;
      try {
        index = await read<FinderIndex>("index");
      } catch {
        return failed();
      }
      if (input.value !== typed || document.activeElement !== input) return;
      shown = suggest(index, typed);
      lit = -1;
      box.replaceChildren(...shown.map((c, i) => {
        const li = el("li", c.name);
        li.id = `${box.id}-${i}`;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", "false");
        if (c.kind === "country") li.append(el("span", "Country"));
        // Before the field loses the focus, or the list is gone under the finger.
        li.addEventListener("pointerdown", (ev) => ev.preventDefault());
        li.addEventListener("click", (ev) => {
          ev.preventDefault();
          take(c);
        });
        return li;
      }));
      if (!shown.length && typed.trim()) box.replaceChildren(el("li", "No club or country by that name", "no"));
      box.hidden = !box.children.length;
      input.setAttribute("aria-expanded", String(!box.hidden));
    };
    input.addEventListener("focus", () => {
      void read("index").catch(() => {});
      input.select();
      // Room for the list above a phone's keyboard.
      if (window.innerWidth < 600) setTimeout(() => document.activeElement === input && input.parentElement!.scrollIntoView?.(), 250);
    }, on);
    input.addEventListener("input", () => {
      picked[at] = null;
      void offer();
    }, on);
    input.addEventListener("blur", () => {
      close();
      void answer(); // a name typed out in full counts as picked
    }, on);
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") return close();
      if (ev.key === "Enter") {
        ev.preventDefault();
        if (!box.hidden && shown.length) take(shown[Math.max(lit, 0)]);
        else void answer();
        return;
      }
      if (box.hidden || !shown.length) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        light(lit + (ev.key === "ArrowDown" ? 1 : lit < 0 ? 0 : -1));
      }
    }, on);
    // Typed before this was here.
    if (document.activeElement === input && input.value !== input.defaultValue) void offer();
  });
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    void answer();
  }, on);

  // Sent here by the form before the app was there, or by a link.
  const asked = new URLSearchParams(window.location.search);
  if (asked.get("a") && asked.get("b")) {
    inputs.forEach((i) => (i.value = asked.get(i.name) ?? ""));
    void answer();
  }
  return () => stop.abort();
}
