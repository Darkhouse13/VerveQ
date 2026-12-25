/**
 * WHO'S OLDER? streak and challenge, end to end on a phone viewport. Not part
 * of `npm run check`: run on demand (`npx playwright test e2e/whosOlderRetention.spec.ts`).
 *
 * Two cold visitors, each a fresh context (= a fresh anonymous account):
 *   A finishes today's daily, sees the streak and shares a CHALLENGE;
 *   B opens A's challenge link, plays under the score-to-beat banner and
 *     finishes on the head-to-head; A's card then lists B's result.
 */
import { test, expect, type Browser, type Page } from "@playwright/test";

const SHOTS = "e2e/artifacts/whos-older-retention";

/** A fresh visitor whose `navigator.share` records what it was handed. */
async function visitor(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ timezoneId: "Europe/London" });
  await context.addInitScript(() => {
    // An English speaker who already picked a language: the first-run
    // chooser (FirstRunLanguagePrompt) is a modal that would cover the game.
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        (window as unknown as { __shared: ShareData }).__shared = data;
      },
    });
  });
  return context.newPage();
}

/** Answer (always the top card) until the result screen replaces the round. */
async function playThrough(page: Page) {
  const cardA = page.getByTestId("whos-older-card-a");
  await expect(cardA).toBeVisible({ timeout: 30_000 });
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (!(await cardA.isVisible().catch(() => false))) return;
    if (await cardA.isEnabled().catch(() => false)) await cardA.click({ timeout: 2_000 }).catch(() => {});
    await page.waitForTimeout(650);
  }
  throw new Error("the daily never finished");
}

test("streak and challenge loop", async ({ browser }) => {
  // ── A: finish the daily ──
  const a = await visitor(browser);
  await a.goto("/older?utm_source=ig&utm_medium=bio");
  await playThrough(a);
  await expect(a.getByTestId("whos-older-streak")).toContainText("Day 1", { timeout: 15_000 });
  await a.screenshot({ path: `${SHOTS}/a-result.png`, fullPage: true });
  // Nothing under the result is wider than the phone, or the page can slide sideways.
  expect(
    await a.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".at-sheet, body")]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => `${e.className} ${e.scrollWidth} > ${e.clientWidth}`),
    ),
  ).toEqual([]);

  // ── A: challenge a friend ──
  await a.getByTestId("whos-older-challenge-share").click();
  await expect(a.getByTestId("whos-older-share-sheet")).toBeVisible();
  await a.screenshot({ path: `${SHOTS}/a-share-sheet.png` });
  await a.getByTestId("whos-older-share-friend").click();
  await expect.poll(() => a.evaluate(() => (window as unknown as { __shared?: ShareData }).__shared?.url ?? null)).toMatch(
    /\/older\?c=[a-z0-9]+&ref=whos_older_challenge$/,
  );
  const shared = await a.evaluate(() => (window as unknown as { __shared: ShareData }).__shared);
  expect(shared.text).toMatch(/^Who's Older\? #\d+ · \d+\/10\n[🟩🟥]{3} [🟩🟥]{3} [🟩🟥]{3} [🟩🟥](\nBetter than \d+% of today's players)?$/u);
  // ── A: the story image (no file sharing in headless Chromium → the save sheet) ──
  await a.getByRole("button", { name: "Close" }).click();
  await a.getByTestId("whos-older-challenge-share").click();
  await a.getByTestId("whos-older-share-story").click();
  await expect(a.getByTestId("whos-older-story-image")).toBeVisible();
  await a.screenshot({ path: `${SHOTS}/a-story-sheet.png` });
  await a.getByRole("button", { name: "Close" }).click();
  const challengePath = new URL(shared.url!).pathname + new URL(shared.url!).search;

  // ── B: the challenge link ──
  const b = await visitor(browser);
  await b.goto(challengePath);
  await expect(b.getByTestId("whos-older-challenge-banner")).toContainText(/scored \d+\/10 on #\d+\. Beat it\./, {
    timeout: 30_000,
  });
  await b.screenshot({ path: `${SHOTS}/b-banner.png` });
  await playThrough(b);
  await expect(b.getByTestId("whos-older-head-to-head")).toBeVisible({ timeout: 15_000 });
  await b.screenshot({ path: `${SHOTS}/b-head-to-head.png`, fullPage: true });

  // A's card picks up B's answer live.
  await expect(a.getByTestId("whos-older-challenge-results")).toContainText(/A friend \d+\/10/, { timeout: 15_000 });
  await a.screenshot({ path: `${SHOTS}/a-challenge-results.png`, fullPage: true });
});

/**
 * A challenge from a PAST date replays the sender's frozen pairs as a
 * "challenge" run (not today's daily), ends on the head-to-head, and points
 * the player at today's edition. Needs a past-date challenge id on DEV:
 *   WO_PAST_CHALLENGE_ID=<whosOlderChallenges id> npx playwright test …
 */
test("a past-date challenge plays the sender's pairs, then today's daily", async ({ browser }) => {
  const challengeId = process.env.WO_PAST_CHALLENGE_ID;
  test.skip(!challengeId, "set WO_PAST_CHALLENGE_ID to a past-date challenge on DEV");
  const p = await visitor(browser);
  await p.goto(`/older?c=${challengeId}&ref=whos_older_challenge`);
  await expect(p.getByTestId("whos-older-challenge-banner")).toBeVisible({ timeout: 30_000 });
  await expect(p.getByText(/Challenge · #\d+/)).toBeVisible();
  await playThrough(p);
  await expect(p.getByTestId("whos-older-head-to-head")).toBeVisible({ timeout: 15_000 });
  // A past date is not today's result: no streak, and the way on is today.
  await expect(p.getByTestId("whos-older-streak")).toHaveCount(0);
  await p.screenshot({ path: `${SHOTS}/past-challenge-result.png`, fullPage: true });
  await p.getByTestId("whos-older-play-today").click();
  await expect(p.getByText(/Daily #\d+/)).toBeVisible({ timeout: 30_000 });
  await expect(p.getByTestId("whos-older-card-a")).toBeVisible();
});
