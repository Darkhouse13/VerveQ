/**
 * TOP 10: the daily, the challenge and the lists after it, end to end on a
 * phone viewport. Not part of `npm run check`: run on demand
 * (`npx playwright test e2e/top10.spec.ts`).
 *
 * Cold visitors, each a fresh context (= a fresh anonymous account):
 *   A names two, repeats one, misspells one (nothing lost), misses three and
 *     shares a CHALLENGE;
 *   B opens A's link, knows all ten from A's result and wins 10/10; A's card
 *     lists B; then B plays another list and asks for the answers.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect, type Browser, type Page } from "@playwright/test";

// The rules, on a phone without 3D: the board is the same list of elements either way.
test.use({ launchOptions: { args: ["--disable-3d-apis"] } });

type Row = { c?: string; p?: string };
const read = (rel: string) => JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), rel), "utf8"));
const data = read("../convex/data/top10.json") as { lists: Array<{ id: string; rows: Row[] }>; daily: string[] };
const clubs = read("../convex/data/forgottenClub.json") as { clubs: Record<string, { name: string }>; extraClubs: Record<string, { name: string }> };
const EPOCH = /TOP10_EPOCH_DATE_KEY = "([\d-]+)"/.exec(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../convex/lib/top10.ts"), "utf8"))![1];

/** The ten answers of a UTC day. */
function answersOf(day: string): string[] {
  const i = Math.round((Date.parse(day) - Date.parse(EPOCH)) / 86_400_000);
  const n = data.daily.length;
  const list = data.lists.find((l) => l.id === data.daily[((i % n) + n) % n])!;
  return list.rows.map((r) => r.p ?? (clubs.clubs[r.c!] ?? clubs.extraClubs[r.c!]).name);
}
const today = () => new Date().toISOString().slice(0, 10);

async function visitor(browser: Browser, viewport = { width: 390, height: 844 }): Promise<Page> {
  const context = await browser.newContext({ timezoneId: "Europe/London", viewport });
  await context.route((u) => !/^(localhost|127)/.test(u.hostname), (r) => r.abort());
  await context.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (d: ShareData) => void ((window as unknown as { __shared: ShareData }).__shared = d),
    });
  });
  return context.newPage();
}

const rows = (page: Page) => page.getByTestId("top-10-row");
const up = (page: Page) => page.locator("[data-testid=top-10-row][data-up]");
const note = (page: Page) => page.getByTestId("top-10-note");
const livesLeft = (page: Page) => page.getByTestId("top-10-lives");

async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(rows(page)).toHaveCount(10, { timeout: 45_000 });
  await expect(page.getByTestId("top-10-give-up")).toBeVisible();
  await settled(page);
}

/** The board is drawn some 50 ms before the page listens to keys: nobody types that soon, this test did. */
const settled = (page: Page) => page.waitForTimeout(300);

/** Typed on a real keyboard: ours on the page and this one write the same line. */
async function say(page: Page, name: string) {
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
}

/** Clubs and players no day's list holds together: three sure misses, whatever is asked. */
const wrongFor = (answers: string[]) => {
  const club = Object.values(clubs.clubs).some((c) => answers.includes(c.name));
  return club ? ["Grimsby Town", "Tranmere Rovers", "Yeovil Town"] : ["Tomas Brolin", "Titus Bramble", "Ali Dia"];
};

test("the daily, a challenge, and another list", async ({ browser }) => {
  test.setTimeout(150_000);
  const answers = answersOf(today());
  const wrong = wrongFor(answers);

  // ── A ──
  const a = await visitor(browser);
  await open(a, "/top10?utm_source=ig");
  await expect(a).toHaveURL(/\/top-10\?/);
  await expect(up(a)).toHaveCount(0);
  await expect(livesLeft(a)).toHaveAccessibleName(/3 wrong names left/);
  await say(a, answers[2]);
  await expect(up(a)).toHaveCount(1);
  await say(a, answers[2]);
  await expect(note(a)).toContainText("already up");
  await say(a, "zzqqxx");
  await expect(note(a)).toContainText("We don't know zzqqxx");
  await say(a, answers[9]);
  await expect(up(a)).toHaveCount(2);
  await expect(livesLeft(a)).toHaveAccessibleName(/3 wrong names left/);

  // Back after closing the page: the same game, nothing lost.
  await a.reload();
  await expect(up(a)).toHaveCount(2, { timeout: 45_000 });
  await settled(a);

  await say(a, wrong[0]);
  await expect(livesLeft(a)).toHaveAccessibleName(/2 wrong names left/);
  await say(a, wrong[0]);
  await expect(note(a)).toContainText("already tried");
  await expect(livesLeft(a)).toHaveAccessibleName(/2 wrong names left/);
  await say(a, wrong[1]);
  await expect(livesLeft(a)).toHaveAccessibleName(/1 wrong name left/);
  await say(a, wrong[2]);
  await expect(a.getByTestId("top-10-told")).toHaveText("Three misses. You got 2 of 10.");
  await expect(rows(a).locator("b")).toHaveCount(10);
  await a.getByTestId("top-10-see-result").click();
  await expect(a.getByTestId("top-10-streak")).toContainText("Day 1", { timeout: 15_000 });
  await expect(a.getByTestId("top-10-result")).toContainText(/2\s*\/\s*10/);

  await a.getByTestId("top-10-challenge-share").click();
  await expect
    .poll(() => a.evaluate(() => (window as unknown as { __shared?: ShareData }).__shared?.url ?? null))
    .toMatch(/\/top10\?c=[a-z0-9]+&ref=top_10_challenge$/);
  const shared = await a.evaluate(() => (window as unknown as { __shared: ShareData }).__shared);
  expect(shared.text).toMatch(/^Top 10 #\d+ · 2\/10\n[🟩🟥]{5} [🟩🟥]{5}(\nBetter than \d+% of today's players)?$/u);
  // No answer in what he sends.
  for (const name of answers) expect(shared.text).not.toContain(name);

  // ── B ──
  const b = await visitor(browser, { width: 1280, height: 800 });
  const link = new URL(shared.url!);
  await open(b, link.pathname + link.search);
  await expect(b.getByTestId("top-10-challenge-banner")).toContainText(/scored 2\/10 on #\d+\. Beat it\./);
  for (const [i, name] of answers.entries()) {
    await say(b, name);
    await expect(up(b)).toHaveCount(i + 1);
  }
  await expect(b.getByTestId("top-10-told")).toHaveText("All ten");
  await b.getByTestId("top-10-see-result").click();
  await expect(b.getByTestId("top-10-head-to-head")).toContainText(/You beat/i, { timeout: 30_000 });
  await expect(a.getByTestId("top-10-challenge-results")).toContainText(/10\/10/, { timeout: 15_000 });

  // ── B: another list, and the answers for the asking (two taps) ──
  // He chooses it: three kinds, then three others.
  await b.getByTestId("top-10-another").click();
  const choice = b.getByTestId("top-10-choice");
  await expect(choice).toHaveCount(3, { timeout: 15_000 });
  const ids = () => choice.evaluateAll((all) => all.map((x) => (x as HTMLElement).dataset.list!));
  const first = await ids();
  await b.getByTestId("top-10-other-lists").click();
  await expect.poll(async () => (await ids()).some((id) => first.includes(id))).toBe(false);
  const picked = await choice.nth(2).locator("span.font-heading").textContent();
  await choice.nth(2).click();
  await expect(b.getByTestId("top-10-give-up")).toBeVisible({ timeout: 15_000 });
  await expect(b.getByTestId("top-10-tag")).toContainText(picked!);
  await expect(up(b)).toHaveCount(0);
  await b.getByTestId("top-10-give-up").click();
  await expect(b.getByTestId("top-10-give-up")).toContainText("Tap again");
  await b.getByTestId("top-10-give-up").click();
  await expect(b.getByTestId("top-10-told")).toHaveText("You got 0 of 10.");
  await expect(rows(b).locator("b")).toHaveCount(10);

  // The next one is chosen on its result. Left half-way, it stands first until it is done.
  await b.getByTestId("top-10-see-result").click();
  await expect(b.getByTestId("top-10-more-result")).toBeVisible();
  await expect(choice).toHaveCount(3, { timeout: 15_000 });
  const next = (await ids())[0];
  await choice.first().click();
  await expect(b.getByTestId("top-10-give-up")).toBeVisible({ timeout: 15_000 });
  await b.goto("/top-10");
  await b.getByTestId("top-10-another").click({ timeout: 45_000 });
  await expect(choice).toHaveCount(4, { timeout: 15_000 });
  await expect(choice.first()).toHaveAttribute("data-list", next);
  await expect(choice.first()).toContainText("0 of 10");
});

test("the same day, reopened, is the result, and a day that never was opens today", async ({ browser }) => {
  test.setTimeout(90_000);
  const p = await visitor(browser);
  await open(p, "/top-10?day=2020-01-01");
  await expect(p.getByTestId("top-10-tag")).not.toBeEmpty();
  await p.getByTestId("top-10-give-up").click();
  await p.getByTestId("top-10-give-up").click();
  await p.getByTestId("top-10-see-result").click();
  await expect(p.getByTestId("top-10-result")).toBeVisible();
  await p.goto("/top-10");
  await expect(p.getByTestId("top-10-result")).toBeVisible({ timeout: 45_000 });
  await expect(p.getByTestId("top-10-give-up")).toHaveCount(0);
});
