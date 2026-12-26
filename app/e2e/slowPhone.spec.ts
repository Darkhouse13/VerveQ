/**
 * A phone that is too slow for the 3D: it never waits for it twice, and while
 * someone plays the flat screens nothing of the 3D is made behind their back.
 */
import { expect, test, type Page } from "@playwright/test";

const start = (page: Page, phone?: object) =>
  page.addInitScript((kept) => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
    if (kept) localStorage.setItem("vq.attic.phone", JSON.stringify(kept));
  }, phone);
const marks = (page: Page) => page.evaluate(() => performance.getEntriesByType("mark").map((m) => m.name).filter((n) => n.startsWith("attic:")));
const still = (page: Page) => expect(page.locator('.at-frame[data-attic="still"]')).toBeVisible({ timeout: 30_000 });

test("it crawled the last time: every game opens flat at once and asks for none of the 3D", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => /\/attic\/v\d+\/(?!sfx)/.test(r.url()) && asked.push(r.url()));
  await start(page, { engine: 2, slow: 1, level: 4, at: Date.now(), until: Date.now() + 86_400_000 });
  await page.goto("/verve-grid");
  await still(page);
  await expect(page.locator(".at-cell")).toHaveCount(9);
  await page.goto("/missing-letters");
  await still(page);
  await page.goto("/forgotten-club");
  await expect(page.getByTestId("forgotten-club-play")).toBeVisible({ timeout: 30_000 });
  await page.goto("/");
  await expect(page.locator(".hf")).toBeVisible();
  await page.waitForTimeout(1500);
  expect(asked.filter((u) => /\.(glb|json)\.bin$/.test(u))).toEqual([]);
});

test("the level it settled on is where the next visit starts", async ({ page }) => {
  await start(page, { engine: 2, level: 4, at: Date.now() });
  await page.goto("/missing-letters");
  await expect(page.locator('.at-frame[data-attic="on"] canvas')).toBeVisible({ timeout: 30_000 });
  // The plainest picture has fewer dots than the page, the best has more.
  const dots = await page.evaluate(() => document.querySelector<HTMLCanvasElement>(".at-frame canvas")!.width / innerWidth);
  expect(dots).toBeLessThan(0.9);
});

test("a flat game begun on a slow line is left in peace; the 3D is finished once they leave it", async ({ page }) => {
  await start(page);
  await page.addInitScript(() => {
    const real = performance.now.bind(performance);
    performance.now = () => real() + ((window as { ahead?: number }).ahead ?? 0);
  });
  let come: () => void = () => undefined;
  const wait = new Promise<void>((r) => (come = r));
  await page.route(/\/attic\/v\d+\/env\.glb/, async (route) => {
    await wait;
    await route.continue();
  });
  await page.goto("/verve-grid");
  await page.getByTestId("attic-flat").click({ timeout: 20_000 });
  await still(page);
  come();
  // They play for two minutes: that time says nothing about how far the 3D is.
  await page.evaluate(() => void ((window as { ahead?: number }).ahead = 120_000));
  await page.waitForTimeout(6000);
  expect(await marks(page)).not.toContain("attic:compiled");
  await page.evaluate(() => {
    history.pushState({}, "", "/missing-letters");
    dispatchEvent(new PopStateEvent("popstate", { state: {} }));
  });
  // The grid asks before it is left.
  const leave = page.getByRole("button", { name: /^(leave|quit)/i });
  if (await leave.isVisible().catch(() => false)) await leave.click();
  else if (page.url().includes("verve-grid")) await page.locator(".at-frame button").first().click();
  await expect.poll(() => marks(page), { timeout: 30_000 }).toContain("attic:ready");
  await expect(page.locator('.at-frame[data-attic="on"] canvas')).toBeVisible({ timeout: 10_000 });
});

test("a game in 3D stays in 3D while the rest is fetched for later", async ({ page }) => {
  await start(page);
  await page.goto("/missing-letters");
  const on = page.locator('.at-frame[data-attic="on"] canvas');
  await expect(on).toBeVisible({ timeout: 30_000 });
  // Fetching starts 4 s after it is ready, and a phone is given 10 s to get ready.
  await page.waitForTimeout(18_000);
  await expect(on).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("vq.attic.phone") ?? "{}").late ?? 0)).toBe(0);
});
