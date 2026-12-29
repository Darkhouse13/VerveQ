/**
 * MISSING LETTERS: the daily, the challenge and endless, end to end on a phone
 * viewport. Not part of `npm run check`: run on demand
 * (`npx playwright test e2e/missingLetters.spec.ts`).
 *
 * Cold visitors, each a fresh context (= a fresh anonymous account):
 *   A gives up round one and guesses the rest blind (mostly wrong), sees the
 *     streak and shares a CHALLENGE;
 *   B opens A's challenge link and, knowing the names from A's result card,
 *     types every blank right on a physical keyboard: 10/10, head-to-head won,
 *     A's card lists B; then B plays ENDLESS until a miss.
 */
import { test, expect, type Browser, type Page } from "@playwright/test";

const SHOTS = "e2e/artifacts/missing-letters";

// The rules, read off the board of a phone without 3D: in 3D the letters are drawn, not elements.
test.use({ launchOptions: { args: ["--disable-3d-apis"] } });

/** A fresh visitor whose `navigator.share` records what it was handed. */
async function visitor(browser: Browser, viewport = { width: 390, height: 844 }, userAgent?: string): Promise<Page> {
  // A wide window at a phone's pixel density takes minutes to draw without a graphics card.
  const deviceScaleFactor = viewport.width > 700 ? 1 : undefined;
  const context = await browser.newContext({ timezoneId: "Europe/London", viewport, deviceScaleFactor, ...(userAgent ? { userAgent } : {}) });
  await context.addInitScript(() => {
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

/**
 * A picture for the record, not a check. With five browsers starting at once on
 * one graphics chip, Chrome sometimes answers "Unable to capture screenshot"
 * for a page that is fine (twice on 25 December; the next picture was good), so
 * that one error gets a second go. Anything else still fails the test.
 */
async function photo(page: Page, options: { path: string; fullPage?: boolean }) {
  try {
    await page.screenshot(options);
  } catch (error) {
    if (!String(error).includes("Unable to capture screenshot")) throw error;
    console.log(`photo taken again: ${options.path}`);
    await page.waitForTimeout(500);
    await page.screenshot(options);
  }
}

const board = (page: Page) => page.getByTestId("missing-letters-board");
const check = (page: Page) => page.getByTestId("missing-letters-check");

/** Wait for a pending board (keyboard visible) or the end of the run. */
async function nextBoard(page: Page): Promise<boolean> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (await page.getByTestId("missing-letters-keyboard").isVisible().catch(() => false)) return true;
    if (await page.getByText(/Run over|Missing Letters #\d+/).first().isVisible().catch(() => false)) {
      if (!(await board(page).isVisible().catch(() => false))) return false;
    }
    // A reveal is on screen: tap through it.
    if (await page.getByTestId("missing-letters-answer").isVisible().catch(() => false)) {
      await page.waitForTimeout(600);
      await board(page).click({ timeout: 1_000 }).catch(() => {});
    }
    await page.waitForTimeout(250);
  }
  throw new Error("no board and no result");
}

/** Fill every blank with the A key and Check, then with Q: a close first try leaves one more, and refuses A. */
async function guessBlind(page: Page) {
  const answer = page.getByTestId("missing-letters-answer");
  const last = page.getByTestId("missing-letters-one-try").filter({ hasText: /last try/i });
  for (let attempt = 1; attempt <= 2; attempt++) {
    const blanks = await page.getByTestId("missing-letters-blank").count();
    expect(await check(page).isDisabled()).toBe(true);
    for (let i = 0; i < blanks; i++) await page.getByTestId(`missing-letters-key-${attempt === 1 ? "A" : "Q"}`).click();
    await expect(check(page)).toBeEnabled();
    await check(page).click();
    await expect(answer.or(last).first()).toBeVisible({ timeout: 10_000 });
    if (await answer.isVisible()) return;
  }
  await expect(answer).toBeVisible({ timeout: 10_000 });
}

/** The letters each blank needs, given the full name: tiles render in name order, spaces dropped. */
async function blanksFor(page: Page, name: string): Promise<string> {
  const letters = [...name.toUpperCase()].filter((c) => c !== " ");
  const kinds = await board(page).evaluate((el) =>
    [...el.querySelectorAll(":scope > div > *")].map((t) => t.querySelector('[data-testid="missing-letters-blank"]') !== null),
  );
  expect(kinds.length, `board for ${name}`).toBe(letters.length);
  return kinds.flatMap((blank, i) => (blank ? [letters[i]] : [])).join("");
}

test("daily, challenge and endless", async ({ browser }) => {
  test.setTimeout(240_000);
  const runId = Date.now().toString(36);
  const email = `delivered+ml${runId}@resend.dev`;

  // ── A: the daily — gives up round one, guesses the rest blind ──
  const a = await visitor(browser);
  await a.goto("/letters?utm_source=ig&utm_medium=reel");
  await expect(a).toHaveURL(/\/missing-letters\?/);
  await expect(board(a)).toBeVisible({ timeout: 30_000 });
  await expect(a.getByTestId("missing-letters-tier")).toHaveText(/easy/i);
  await expect(a.getByTestId("missing-letters-clue")).not.toBeEmpty();
  await photo(a, { path: `${SHOTS}/a-round1.png` });
  await a.getByTestId("missing-letters-give-up").click();
  await expect(a.getByText("Gave up")).toBeVisible({ timeout: 10_000 });
  await photo(a, { path: `${SHOTS}/a-reveal.png` });
  let rounds = 1;
  while (await nextBoard(a)) {
    rounds++;
    if (rounds === 10) {
      await expect(a.getByTestId("missing-letters-tier")).toHaveText(/impossible/i);
      await photo(a, { path: `${SHOTS}/a-impossible.png` });
    }
    await guessBlind(a);
  }
  expect(rounds).toBe(10);
  await expect(a.getByTestId("missing-letters-streak")).toContainText("Day 1", { timeout: 15_000 });
  await photo(a, { path: `${SHOTS}/a-result.png`, fullPage: true });
  const names = (await a.getByTestId("missing-letters-answers").locator("li").allTextContents()).map(
    (t) => t.split("·")[0].trim(),
  );
  expect(names).toHaveLength(10);

  // ── A: challenge a friend ──
  await a.getByTestId("missing-letters-challenge-share").click();
  // Straight to the phone's own menu: no sheet of ours in between.
  await expect
    .poll(() => a.evaluate(() => (window as unknown as { __shared?: ShareData }).__shared?.url ?? null))
    .toMatch(/\/letters\?c=[a-z0-9]+&ref=missing_letters_challenge$/);
  const shared = await a.evaluate(() => (window as unknown as { __shared: ShareData }).__shared);
  expect(shared.text).toMatch(/^Missing Letters #\d+ · \d+\/10\n[🟩🟥]{3} [🟩🟥]{3} [🟩🟥]{3} [🟩🟥](\nBetter than \d+% of today's players)?$/u);
  // ── A: the story image (no file sharing in headless Chromium → the save sheet) ──
  await expect(a.getByTestId("missing-letters-share-sheet")).toHaveCount(0);
  await a.getByTestId("missing-letters-story-link").click();
  await photo(a, { path: `${SHOTS}/a-share-sheet.png` });
  await expect(a.getByTestId("missing-letters-story-image")).toBeVisible();
  await photo(a, { path: `${SHOTS}/a-story-sheet.png` });
  await a.getByRole("button", { name: "Close" }).click();
  const challengePath = new URL(shared.url!).pathname + new URL(shared.url!).search;

  // ── B: the challenge link, every blank right, on a real keyboard ──
  const b = await visitor(browser, { width: 1280, height: 800 });
  await b.goto(challengePath);
  await expect(b.getByTestId("missing-letters-challenge-banner")).toContainText(/scored \d+\/10 on #\d+\. Beat it\./, {
    timeout: 60_000,
  });
  for (let i = 0; i < 10; i++) {
    expect(await nextBoard(b)).toBe(true);
    const letters = await blanksFor(b, names[i]);
    // The tap that skipped the last answer may have landed on a tile of this name.
    await b.getByTestId("missing-letters-blank").first().click();
    await b.keyboard.type(letters.toLowerCase());
    if (i === 0) await photo(b, { path: `${SHOTS}/b-typed.png` });
    await b.keyboard.press("Enter");
    await expect(b.getByText("Correct")).toBeVisible({ timeout: 10_000 });
    await expect(b.getByTestId("missing-letters-answer")).toHaveText(names[i]);
  }
  await expect(b.getByTestId("missing-letters-head-to-head")).toContainText(/You beat/i, { timeout: 30_000 });
  await expect(b.getByText(/^10\/10$|10\s*\/10/).first()).toBeVisible();
  await photo(b, { path: `${SHOTS}/b-head-to-head.png`, fullPage: true });

  // A's card picks up B's answer live.
  await expect(a.getByTestId("missing-letters-challenge-results")).toContainText(/A friend 10\/10/, { timeout: 15_000 });
  await expect(a.getByTestId("missing-letters-challenge-results")).toContainText(/Beat you/i);
  await photo(a, { path: `${SHOTS}/a-challenge-results.png`, fullPage: true });

  // ── B: endless until the first miss ──
  await b.getByTestId("missing-letters-endless").click();
  await expect(board(b)).toBeVisible({ timeout: 15_000 });
  await expect(b.getByText(/^Endless$/).first()).toBeVisible();
  await expect(b.getByTestId("missing-letters-tier")).toHaveText(/easy/i);
  await guessBlind(b);
  // Blind A's are almost surely wrong; if not, keep going until they are.
  for (let i = 0; i < 5 && (await nextBoard(b)); i++) await guessBlind(b);
  await expect(b.getByText("Run over")).toBeVisible({ timeout: 15_000 });
  await expect(b.getByText(/^It was /)).toBeVisible();
  await photo(b, { path: `${SHOTS}/b-endless-over.png` });
});

/** Instagram's in-app browser on an iPhone, as PostHog records it. */
const INSTAGRAM_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.25.112 (iPhone15,2; iOS 18_0; en_US; en; scale=3.00; 1179x2556)";

// RETURN_LOOP part C: a streak built inside Instagram's browser follows the
// player to their phone's own browser through a copied link.
test("streak link carries the streak to another browser", async ({ browser }) => {
  test.setTimeout(180_000);

  // ── A: the daily, inside Instagram's in-app browser ──
  const a = await visitor(browser, undefined, INSTAGRAM_UA);
  await a.goto("/letters?utm_source=ig&utm_medium=bio");
  await expect(board(a)).toBeVisible({ timeout: 30_000 });
  while (await nextBoard(a)) await guessBlind(a);
  await expect(a.getByTestId("missing-letters-streak")).toContainText("Day 1", { timeout: 15_000 });
  // With games left today, the next one shows without a scroll; the way out of Instagram waits below.
  await expect(a.getByTestId("missing-letters-next-today")).toBeInViewport({ ratio: 0.5 });
  await expect(a.getByTestId("missing-letters-follow")).toBeVisible();
  // One tap leaves Instagram; if it is swallowed, the card then shows the link to copy.
  const card = a.getByTestId("missing-letters-open-in-browser");
  await expect(card).toBeVisible();
  await photo(a, { path: `${SHOTS}/streak-link-offer.png`, fullPage: true });
  await a.getByTestId("missing-letters-open-in-browser-cta").click();
  const link = await card.getByRole("textbox").inputValue({ timeout: 15_000 });
  expect(link).toMatch(/\/letters\?.*st=[a-f0-9]{64}/);
  await photo(a, { path: `${SHOTS}/streak-link-copied.png` });

  // ── B: the phone's own browser opens it ──
  const b = await visitor(browser);
  const target = new URL(link);
  await b.goto(`${target.pathname}${target.search}`);
  await expect(b.getByText("Streak connected. It follows you here now.")).toBeVisible({ timeout: 30_000 });
  await expect(b).not.toHaveURL(/st=/);
  await photo(b, { path: `${SHOTS}/streak-link-claimed.png` });

  // ── B: today's daily is already done in A — B opens on that result, not a new board ──
  await expect(b.getByTestId("missing-letters-streak")).toContainText("Day 1", { timeout: 30_000 });
  await expect(b.getByTestId("missing-letters-answers").locator("li")).toHaveCount(10);
  await expect(b.getByTestId("missing-letters-keyboard")).toHaveCount(0);
  // Not inside Instagram: no follow card, no streak-link offer.
  await expect(b.getByTestId("missing-letters-streak-link")).toHaveCount(0);
  await expect(b.getByTestId("missing-letters-follow")).toHaveCount(0);
  await photo(b, { path: `${SHOTS}/streak-link-b-result.png`, fullPage: true });
  // Endless stays unlocked from A's finished daily.
  await b.getByTestId("missing-letters-endless").click();
  await expect(board(b)).toBeVisible({ timeout: 15_000 });
  await expect(b.getByText(/^Endless$/).first()).toBeVisible();
});

