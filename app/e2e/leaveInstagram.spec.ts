/**
 * Leaving Instagram by its own "Open in external browser", which opens the
 * address the page has at that moment (src/lib/carryOver.ts): the game goes on
 * where it was, once, on that phone only.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";

// The rules, read off the board of a phone without 3D: in 3D the letters are drawn, not elements.
test.use({ launchOptions: { args: ["--disable-3d-apis"] } });

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const INSTAGRAM = `${IPHONE} Mobile/15E148 Instagram 350.0.0.25.112 (iPhone15,2; iOS 18_0; en_US; en; scale=3.00; 1179x2556)`;
const SAFARI = `${IPHONE} Version/18.0 Mobile/15E148 Safari/604.1`;

// Up to five phones a test: none is left open for the next one.
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

async function phone(browser: Browser, userAgent: string, screen = { width: 393, height: 852 }): Promise<Page> {
  const context = await browser.newContext({ userAgent, screen, viewport: { width: screen.width, height: 660 } });
  await context.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
  });
  return context.newPage();
}

const board = (page: Page) => page.getByTestId("missing-letters-board");
const keys = (page: Page) => page.getByTestId("missing-letters-keyboard");
const blanks = (page: Page) => page.getByTestId("missing-letters-blank");
/** The pending board as it reads: which name of the ten it is. */
async function pending(page: Page): Promise<string> {
  await expect(keys(page)).toBeVisible({ timeout: 30_000 });
  return `${await page.getByTestId("missing-letters-tier").innerText()} ${(await board(page).innerText()).replace(/\s+/g, "")}`;
}

/** One name, wrong twice, and on to the next. */
async function miss(page: Page) {
  const answer = page.getByTestId("missing-letters-answer");
  for (const letter of ["Z", "Q"]) {
    if (await answer.isVisible()) break;
    const n = await blanks(page).count();
    for (let i = 0; i < n; i++) await page.getByTestId(`missing-letters-key-${letter}`).click();
    await page.getByTestId("missing-letters-check").click();
    await expect(answer.or(page.getByTestId("missing-letters-one-try").filter({ hasText: /last try/i })).first()).toBeVisible({ timeout: 10_000 });
  }
  await expect(answer).toBeVisible({ timeout: 10_000 });
  await expect(async () => {
    await board(page).click({ timeout: 1000 }).catch(() => {});
    await expect(keys(page)).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

const KEY = /[?&]go=[a-f0-9]{64}/;
const address = (page: Page) => {
  const url = new URL(page.url());
  return url.pathname + url.search;
};

test("a game begun in Instagram goes on in Safari, once, and a friend gets their own", async ({ browser }) => {
  test.setTimeout(120_000);
  const inApp = await phone(browser, INSTAGRAM);
  await inApp.goto("/letters?utm_source=ig&utm_medium=bio");
  const first = await pending(inApp);
  await expect(inApp).toHaveURL(KEY);
  await miss(inApp);
  const second = await pending(inApp);
  expect(second).not.toBe(first);
  const link = address(inApp);
  expect(link).toContain("/missing-letters?");

  // Another phone in the same house, sent the address: a new game, and the key stays good.
  const friend = await phone(browser, SAFARI, { width: 430, height: 932 });
  await friend.goto(link);
  expect(await pending(friend)).toBe(first);
  await expect(friend).not.toHaveURL(/go=/);

  // Sent to Instagram, it is not handed in either.
  const friendInApp = await phone(browser, INSTAGRAM);
  await friendInApp.goto(link);
  expect(await pending(friendInApp)).toBe(first);

  // The player's own Safari.
  const safari = await phone(browser, SAFARI);
  await safari.goto(link);
  expect(await pending(safari)).toBe(second);
  await expect(safari.getByText("Picked up where you left off.")).toBeVisible();
  await expect(safari).not.toHaveURL(/go=/);
  await miss(safari);
  const third = await pending(safari);
  await safari.reload();
  expect(await pending(safari)).toBe(third);

  // Used: the same address again is a game like any other.
  const again = await phone(browser, SAFARI);
  await again.goto(link);
  expect(await pending(again)).toBe(first);

  // Back in Instagram, whose game has moved: the page starts afresh instead of failing at the next answer.
  await inApp.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect.poll(() => pending(inApp), { timeout: 30_000 }).toBe(first);
});

test("the address keeps its key from page to page, and nobody outside Instagram has one", async ({ browser }) => {
  const inApp = await phone(browser, INSTAGRAM);
  await inApp.goto("/missing-letters");
  await pending(inApp);
  await expect(inApp).toHaveURL(KEY);
  await inApp.goto("/home");
  await expect(inApp).toHaveURL(KEY);
  const link = address(inApp);

  // Opened on a page without a daily: the key waits for the first game.
  const safari = await phone(browser, SAFARI);
  await safari.goto(link);
  await expect(safari.locator("h1, h2").first()).toBeVisible({ timeout: 30_000 });
  await expect(safari).toHaveURL(/\/home$/);
  await safari.goto("/missing-letters");
  await pending(safari);
  await expect(safari.getByText("Picked up where you left off.")).toBeVisible();
  await safari.waitForTimeout(500);
  expect(safari.url()).not.toContain("go=");
});
