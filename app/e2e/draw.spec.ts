/**
 * The Draw as a first-time visitor on a phone: from the home page to the
 * result, then back to it. Every control must stay on the screen.
 */
import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 393, height: 672 }, hasTouch: true, isMobile: true });

async function onScreen(page: Page, id: string) {
  const el = page.getByTestId(id);
  await expect(el).toBeVisible();
  await expect(el).toBeInViewport({ ratio: 0.98 });
}

test("home, six picks, a round, the result, and the result again", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
  });
  await page.goto("/");
  await page.getByTestId("home-draw-card").click();
  await page.getByTestId("home-play").click();
  await expect(page).toHaveURL(/\/draw/);
  await page.getByTestId("draw-entry-cta").click({ timeout: 45_000 });
  for (let i = 1; i <= 6; i++) {
    await expect(page.getByTestId("draw-pick-count")).toHaveText(`Pick player ${i} of 6`);
    await page.getByTestId(`draw-offer-${i % 3}`).click();
    await onScreen(page, "draw-confirm-pick");
    await page.getByTestId("draw-confirm-pick").click();
  }
  await onScreen(page, "draw-confirm-bench");
  await expect(page.getByTestId("draw-chance")).toContainText(/to beat: (\d in 10 chance|almost)/);
  await page.getByTestId("draw-confirm-bench").click();
  await expect(page.getByTestId("draw-verdict")).toBeVisible({ timeout: 15_000 });
  if (await page.getByTestId("draw-bank").count()) {
    await onScreen(page, "draw-bank");
    await onScreen(page, "draw-push");
    // Half way out and back in: nothing is lost.
    await page.reload();
    await page.getByTestId("draw-bank").click({ timeout: 45_000 });
  } else {
    await page.getByTestId("draw-continue").click();
  }
  await expect(page.getByTestId("draw-result-stage")).toBeVisible({ timeout: 15_000 });
  await onScreen(page, "draw-share-btn");
  await page.getByTestId("stage-exit").click();
  await expect(page.getByTestId("home-draw-card")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("home-draw-card").click();
  await page.getByTestId("home-play").click();
  await expect(page.getByTestId("draw-result-stage")).toBeVisible({ timeout: 45_000 });
});
