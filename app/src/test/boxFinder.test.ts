/** The finder on the grid answer pages gives the same men as the pages do. */
import { describe, expect, it, vi } from "vitest";
import { loadPlayers } from "../../seo/data.mjs";
import { finderFiles, finderForm } from "../../seo/gridFinder.mjs";
import { pageWords } from "../../seo/pageDates.mjs";
import { buildPlayerPages } from "../../seo/pages/players.mjs";
import { boxPage, exact, startBoxFinder, suggest, whoFits, type FinderIndex, type FinderRow } from "@/lib/boxFinder";

const built = buildPlayerPages();
const index = built.finder.get("index.json") as FinderIndex;
const load = async (slug: string) => structuredClone(built.finder.get(`${slug}.json`) as FinderRow[]);
const pick = (text: string) => exact(index, text)!;
const box = (a: string, b: string) => whoFits(pick(a), pick(b), load);

describe("the finder's answers", () => {
  it("are the players of every page we have, no more and no fewer", async () => {
    const pages = built.pages.filter((p) => /-and-/.test(p.path) && p.path.startsWith("/who-played-for/"));
    expect(pages.length).toBe(index.pages.length);
    expect(pages.length).toBeGreaterThan(600);
    const clubs = new Map(index.clubs.map((c) => [c[0], c[1]]));
    const countries = new Map(index.countries.map((c) => [c[0], c[1]]));
    const wrong: string[] = [];
    for (const page of pages) {
      const [a, b] = page.path.split("/")[2].split("-and-");
      const list = (page.jsonLd as Record<string, unknown>[]).find((x) => x["@type"] === "ItemList") as { itemListElement: { item: { name: string } }[] };
      const two = page.body.includes("<h2>Players who played for both clubs</h2>");
      const other = two ? { kind: "club" as const, slug: b, name: clubs.get(b)! } : { kind: "country" as const, slug: b, name: countries.get(b)! };
      const got = await whoFits({ kind: "club", slug: a, name: clubs.get(a)! }, other, load);
      const want = list.itemListElement.map((x) => x.item.name).sort();
      if (JSON.stringify(got.map((m) => m.name).sort()) !== JSON.stringify(want)) wrong.push(`${page.path} ${got.length} for ${want.length}`);
      if (boxPage(index, { kind: "club", slug: a, name: "" }, other) !== page.path) wrong.push(`${page.path} is not linked`);
    }
    expect(wrong).toEqual([]);
  });

  it("know both sides, whichever comes first", async () => {
    const ab = await box("Chelsea", "Roma");
    expect(ab[0]).toEqual({ name: "Mohamed Salah", detail: "Chelsea 2014–2015 · Roma 2015–2016, 2016–2017" });
    expect((await box("Roma", "Chelsea")).map((m) => m.name)).toEqual(ab.map((m) => m.name));
    expect((await box("Italy", "Chelsea")).map((m) => m.name)).toContain("Gianfranco Zola");
    await expect(box("Italy", "France")).rejects.toThrow();
  });

  it("have a file for every club they offer, and no club twice", () => {
    const { files } = finderFiles(loadPlayers().players, []);
    for (const [slug, , count] of index.clubs) expect((files.get(`${slug}.json`) as FinderRow[]).length).toBe(count);
    const said = index.clubs.map((c) => c[1].toLowerCase());
    expect(new Set(said).size).toBe(said.length);
  });
});

it("the grid button is one address for all pages, with the clubs beside it", () => {
  const hrefs = new Set(built.pages.flatMap((p) => p.body.match(/href="\/verve-grid[^"]*"/g) ?? []));
  expect(hrefs.size).toBeLessThan(4);
  expect(built.pages.find((p) => p.path === "/who-played-for/barcelona-and-chelsea/")!.body).toContain('data-with="barcelona,chelsea"');
});

describe("what people type", () => {
  it.each([["psg", "Paris Saint-Germain"], ["spurs", "Tottenham"], ["man u", "Manchester United"], ["barca", "Barcelona"], ["real m", "Real Madrid"], ["besik", "Beşiktaş"], ["holland", "Netherlands"], ["cote d'iv", "Ivory Coast"], ["ireland", "Republic of Ireland"], ["united man", "Manchester United"]])("%s offers %s first", (typed, name) => {
    expect(suggest(index, typed)[0].name).toBe(name);
  });
  it("offers nothing for nothing", () => {
    expect(suggest(index, "  ")).toEqual([]);
    expect(suggest(index, "qqqq")).toEqual([]);
  });
});

describe("on the page", () => {
  const files = (url: string) => built.finder.get(url.split("/grid-finder/")[1]);
  const settle = () => new Promise((r) => setTimeout(r, 20));

  it("answers from a pick in the list, in both fields", async () => {
    vi.stubGlobal("fetch", async (url: string) => ({ ok: true, json: async () => structuredClone(files(url)) }));
    document.body.innerHTML = `<div id="seo">${finderForm({ club: "Chelsea" })}<a class="seo-cta" data-with="chelsea,italy" href="/verve-grid?ref=seo_wpf">Play</a></div>`;
    const form = document.querySelector("form")!;
    const stop = startBoxFinder(form);
    const b = form.querySelector<HTMLInputElement>('[name="b"]')!;
    b.focus();
    b.value = "monac";
    b.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    const offers = [...form.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(offers.map((o) => o.textContent)).toEqual(expect.arrayContaining(["Monaco", "MonacoCountry"]));
    offers.find((o) => o.textContent === "Monaco")!.click();
    await settle();
    expect(form.querySelector(".out")!.textContent).toMatch(/^\d+ players for Chelsea and Monaco/);
    expect(form.querySelector(".out a")!.getAttribute("href")).toMatch(/^\/who-played-for\/chelsea-and-monaco\/$/);
    // The grid to play next has the box just looked up.
    expect(document.querySelector<HTMLElement>("a.seo-cta")!.dataset.with).toBe("chelsea,monaco");
    stop();
    vi.unstubAllGlobals();
  });

  it("says so when the answer does not load", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 503 }));
    document.body.innerHTML = finderForm({ club: "Chelsea" });
    const form = document.querySelector("form")!;
    startBoxFinder(form);
    form.querySelector<HTMLInputElement>('[name="b"]')!.value = "Roma";
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await settle();
    expect(form.querySelector(".out")!.textContent).toContain("did not load");
    vi.unstubAllGlobals();
  });
});

it("a page's date does not move because the finder is on it", () => {
  const page = (inner: string) => `<title>a</title><main><p>Words.</p>${inner}</main>`;
  expect(pageWords(page(finderForm({ club: "Chelsea" })))).toBe(pageWords(page("")));
});
