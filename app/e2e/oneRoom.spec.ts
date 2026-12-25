/**
 * One 3D room for every game. A link gets only its own game ready (nobody waits
 * for ten others); the next game, and the home page, are got ready on the way in.
 */
import { expect, test, type Page } from "@playwright/test";

/** To another screen the way a link in the app goes there, without loading the page again. */
const go = (page: Page, path: string) =>
  page.evaluate((to) => {
    history.pushState({}, "", to);
    dispatchEvent(new PopStateEvent("popstate", { state: {} }));
  }, path);
const inRoom = (page: Page) => expect(page.locator('.at-frame[data-attic="on"] canvas')).toBeVisible({ timeout: 30_000 });
const files = (page: Page) =>
  page.evaluate(() => performance.getEntriesByType("resource").map((e) => /\/attic\/v\d+\/(\w+)\.glb/.exec(e.name)?.[1]).filter(Boolean).sort());

test("a game opened from a link, then others, then the home page: all in 3D", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => /3D attic failed|INVALID_|GL_/.test(m.text()) && errors.push(m.text()));
  // The toys and the ball wait their turn, so that it shows what a board game asks for.
  let late: () => void = () => undefined;
  const turn = new Promise<void>((r) => (late = r));
  await page.route(/\/attic\/v\d+\/(player|ball|fan)\.glb/, async (route) => {
    await turn;
    await route.continue();
  });
  await page.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
  });
  await page.goto("/missing-letters");
  await inRoom(page);
  expect(await files(page)).toEqual(expect.arrayContaining(["cat", "crowd", "env"]));
  late();

  await go(page, "/higher-lower");
  await inRoom(page);
  await expect(page.getByTestId("higher-lower-card-b")).toHaveText(/\p{L}{2}/u);
  await page.getByTestId("higher-lower-higher").click();
  await expect(page.locator('.at-play [data-lit="right"], .at-play [data-lit="wrong"], [data-testid*="result"]').first()).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: "e2e/artifacts/one-room/higher-lower.png" });

  await go(page, "/verve-grid");
  await inRoom(page);
  await expect(page.locator(".at-cell")).toHaveCount(9);

  // The way a player leaves it: its own arrow.
  await page.locator(".at-frame header button, .at-top button, .at-frame button").first().click();
  await expect(page.locator('.hf[data-3d="true"] canvas')).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: "e2e/artifacts/one-room/home.png" });

  await page.getByRole("button", { name: "Play", exact: true }).last().click();
  await page.getByTestId("home-play").click();
  await expect(page).toHaveURL(/\/forgotten/);
  await expect.poll(() => page.evaluate(() => !!document.querySelector<HTMLCanvasElement>(".fc-canvas")?.getContext("webgl2")), { timeout: 30_000 }).toBe(true);
  expect(errors).toEqual([]);
});
