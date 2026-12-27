/**
 * Nothing is lost by a slip (2026-12-25): the phone's Back button asks, a
 * reload keeps the grid, and a name that cannot be right costs no life.
 */
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
  });
});

test("Back asks before a run is thrown away", async ({ page }) => {
  await page.goto("/home");
  await page.goto("/blitz");
  await expect(page.locator(".at-opt").first()).toBeVisible({ timeout: 45_000 });
  // Nothing answered yet: Back simply leaves.
  await page.goBack();
  await expect(page).toHaveURL(/\/home/);
  await page.goForward();
  await page.locator(".at-opt").first().click({ timeout: 45_000 });
  await expect(page.locator('.at-opt:disabled').first()).toBeAttached();
  await page.waitForTimeout(1_500);
  await page.goBack();
  await expect(page.getByRole("dialog")).toContainText("Quit this run?");
  await page.getByRole("button", { name: "Keep playing" }).click();
  await expect(page).toHaveURL(/\/blitz/);
  // Start over: a new clock and no points, still in the game, and Back asks again.
  await page.goBack();
  await page.getByRole("dialog").getByRole("button", { name: "Start over" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/blitz/);
  await page.locator(".at-opt:not(:disabled)").first().click({ timeout: 45_000 });
  await page.waitForTimeout(1_500);
  await page.goBack();
  await page.getByRole("dialog").getByRole("button", { name: "Quit run" }).click();
  await expect(page).toHaveURL(/\/home|\/$/);
});

test("a reload keeps the grid", async ({ page }) => {
  await page.goto("/verve-grid");
  const board = page.getByTestId("grid-board");
  await board.getByRole("button").first().click({ timeout: 45_000 });
  for (const k of "HENRY") await page.locator(`button:text-is("${k}")`).first().click();
  await page.locator(".at-fl button").first().click();
  await expect(board).toContainText("Henry");
  await page.reload();
  await expect(board).toContainText("Henry", { timeout: 45_000 });
});

test("a reload keeps the player being guessed in Career Path", async ({ page }) => {
  await page.goto("/career-path");
  await page.getByText("One at a time").click();
  const clubs = page.getByTestId("career-path-clubs");
  await expect(clubs).toBeVisible({ timeout: 45_000 });
  // Not innerText: each scarf counts as hidden until it has unrolled.
  const before = await clubs.textContent();
  expect(before).toBeTruthy();
  await page.reload();
  await page.getByText("One at a time").click();
  await expect(clubs).toBeVisible({ timeout: 45_000 });
  expect(await clubs.textContent()).toBe(before);
});

test("Career Path: four names to pick from, still there after a reload, and one tap ends it", async ({ page }) => {
  await page.goto("/career-path");
  await page.getByText("One at a time").click();
  await page.getByTestId("career-path-names").click({ timeout: 45_000 });
  const names = page.locator(".at-opt");
  await expect(names).toHaveCount(4);
  await expect(page.getByTestId("career-path-verdict-slot")).toHaveText("One tap, for 300 points");
  for (const name of await names.all()) await expect(name).toBeInViewport({ ratio: 1 });
  const before = await names.allTextContents();
  await page.reload();
  await page.getByText("One at a time").click();
  await expect(names).toHaveCount(4, { timeout: 45_000 });
  expect(await names.allTextContents()).toEqual(before);
  await names.first().click();
  await expect(page.getByTestId("career-path-result")).toBeVisible({ timeout: 15_000 });
});

test("a wrong room code is said before a name is asked for", async ({ page }) => {
  await page.goto("/arena/ZZZZZZ");
  await expect(page.getByText("No room has this code")).toBeVisible({ timeout: 45_000 });
  await expect(page.locator("form")).toHaveCount(0);
});

test("a name with other initials costs no life, and says so on a short phone", async ({ page }) => {
  await page.goto("/daily-survival");
  await expect(page.getByTestId("survival-input")).toBeVisible({ timeout: 45_000 });
  const initials = (await page.locator("p.sr-only").first().innerText()).replace(/\s/g, "");
  const other = [..."QXZJKW"].find((c) => !initials.includes(c))!;
  for (let i = 0; i < 4; i++) await page.locator(`button:text-is("${other}")`).first().click();
  await page.getByTestId("survival-guess").click();
  await expect(page.getByTestId("survival-note")).toHaveText(`His initials are not ${initials}. Try again, no life lost.`);
  await expect(page.getByTestId("survival-note")).toBeInViewport({ ratio: 1 });
  await page.getByTestId("survival-skip").dblclick();
  await expect(page.getByTestId("survival-skip")).toContainText("(2)");
});
