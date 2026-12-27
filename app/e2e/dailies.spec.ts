/**
 * Leaving a daily never throws it away, and a finished one opens on its
 * answers (2026-12-25). Runs against the local backend, like the others:
 *   E2E_PORT=5199 npx playwright test e2e/dailies.spec.ts
 */
import { test, expect, type Page } from "@playwright/test";

test.use({ viewport: { width: 393, height: 672 }, hasTouch: true, isMobile: true });
test.setTimeout(120_000);

const away = async (page: Page, ms: number) => {
  const say = (state: string) =>
    page.evaluate((s) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => s });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await say("hidden");
  await page.waitForTimeout(ms);
  await say("visible");
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
  });
});

test("Daily Quiz: leave, come back, go home, finish, read the answers", async ({ page }) => {
  await page.goto("/daily");
  const option = page.locator(".at-opt:not([disabled])");
  const answer = async (i: number) => {
    await option.nth(i % 4).click({ timeout: 20_000 });
    await page.waitForTimeout(2600);
  };
  await answer(0);
  await away(page, 4600);
  await expect(page.getByText("You left the page")).toBeVisible();
  await expect(page).toHaveURL(/\/daily$/);
  await page.waitForTimeout(2600);

  await page.getByTestId("stage-exit").click();
  await page.getByTestId("home-daily-card").click();
  await expect(page.getByTestId("home-play")).toHaveText("Finish your game");
  await page.getByTestId("home-play").click();
  for (let i = 0; i < 8; i++) await answer(i);
  await expect(page.getByTestId("daily-quiz-result")).toBeVisible({ timeout: 20_000 });

  await page.goto("/home");
  await page.getByTestId("home-daily-card").click();
  await expect(page.getByTestId("home-play")).toHaveText("See your answers");
  await page.getByTestId("home-play").click();
  const rows = page.locator("[data-testid=result-answers] li");
  await expect(rows).toHaveCount(10);
  await expect(rows.first()).toBeInViewport();
  await expect(rows.nth(1)).toHaveAttribute("data-outcome", "wrong");
  await expect(rows.nth(1)).toContainText("No answer");
});

test("Daily Quiz: leaving right after the last answer is a finish", async ({ page }) => {
  await page.goto("/daily");
  const option = page.locator(".at-opt:not([disabled])");
  for (let i = 0; i < 10; i++) {
    await option.nth(i % 4).click({ timeout: 20_000 });
    if (i < 9) await page.waitForTimeout(2600);
  }
  // The tenth answer is on the screen, its result is not.
  await expect(page.locator(".at-opt[data-state=right], .at-opt[data-right], .at-opt[disabled]").first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByTestId("daily-quiz-result")).toHaveCount(0);
  await page.getByTestId("stage-exit").click();
  await page.getByTestId("home-daily-card").click();
  await expect(page.getByTestId("home-play")).toHaveText("See your answers");
  await page.getByTestId("home-play").click();
  await expect(page.locator("[data-testid=result-answers] li")).toHaveCount(10);
});

test("Daily Survival: leaving costs the round's points, never the run", async ({ page }) => {
  await page.goto("/daily-survival");
  const pot = page.locator(".at-ask em").first();
  await expect(pot).toContainText("100", { timeout: 30_000 });
  await away(page, 4600);
  await expect(pot).toContainText("10 ");
  await expect(page.getByTestId("daily-survival-result")).toHaveCount(0);
  await page.getByTestId("stage-exit").click();
  await expect(page.getByTestId("home-daily-survival-card")).toContainText("Finish your game");
  await page.getByTestId("home-daily-survival-card").click();
  // Three skips are free and say who it was; after that each costs a life, and the last one asks first.
  const skip = page.getByTestId("survival-skip");
  const note = page.getByTestId("survival-note");
  await expect(page.getByTestId("survival-cash-out")).toHaveCount(0);
  for (const label of ["Skip (3)", "Skip (2)", "Skip (1)"]) {
    await expect(skip).toHaveText(label, { timeout: 20_000 });
    await page.waitForTimeout(800);
    await skip.click();
    await expect(note).toContainText(/That was .+\./);
  }
  await expect(note).toHaveText("Stuck? Clues can spell out the whole name.", { timeout: 6_000 });
  for (let i = 0; i < 2; i++) {
    await expect(skip).toHaveText("Skip, −1 life");
    await page.waitForTimeout(800);
    await skip.click();
  }
  await expect(skip).toHaveText("Give up");
  await page.waitForTimeout(800);
  await skip.click();
  await page.getByRole("button", { name: "Keep playing" }).click();
  await expect(page.getByTestId("daily-survival-result")).toHaveCount(0);
  await skip.click();
  await page.getByRole("button", { name: "End it" }).click();
  await expect(page.locator("[data-testid=result-answers] li")).toHaveCount(10, { timeout: 20_000 });
});
