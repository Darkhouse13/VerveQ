/**
 * Nobody gets stuck on the way to an account (2026-12-25: 39 of 225 email
 * accounts had stopped at a taken name, with no way on), and a wrong address
 * is a page, not a reload without end.
 */
import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 393, height: 672 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
  });
});

const tag = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
const PASSWORD = "Plume!vert92x";

async function signUp(page: Page, email: string, name: string) {
  await page.goto("/?mode=signup");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder("Username").fill(name);
  await page.getByPlaceholder("Password", { exact: true }).fill(PASSWORD);
  await page.getByPlaceholder("Confirm password").fill(PASSWORD);
  await page.locator("form button[type=submit]").click();
}

test("a taken name is said on the form, and the next one works", async ({ page, browser }) => {
  const id = tag();
  await signUp(page, `a${id}@example.com`, `Ana ${id}`);
  await expect(page).toHaveURL(/\/home/, { timeout: 30_000 });
  await expect(page.locator(".hf-me")).toContainText(`ana_${id}`.slice(0, 6));

  const context = await browser.newContext({ viewport: { width: 393, height: 672 } });
  const other = await context.newPage();
  await signUp(other, `b${id}@example.com`, `ana_${id}`);
  await expect(other.getByRole("alert")).toContainText("taken");
  await other.getByPlaceholder("Username").fill(`bea_${id}`);
  await other.locator("form button[type=submit]").click();
  await expect(other).toHaveURL(/\/home/, { timeout: 30_000 });
  await context.close();
});

test("a guest sees a streak on Profile without a name or an account", async ({ page }) => {
  await page.goto("/missing-letters");
  await expect(page.getByTestId("missing-letters-give-up")).toBeVisible({ timeout: 45_000 });
  await page.goto("/profile");
  await expect(page.getByTestId("profile-streak")).toContainText("0 days in a row");
  await expect(page.getByTestId("profile-game-missingLetters")).toContainText("Finish your game");
  await expect(page.getByTestId("profile-pick-name")).toBeVisible();
});

test("the phone's Back closes the menu, not the page", async ({ page }) => {
  await page.goto("/home");
  await page.getByTestId("home-menu").click();
  await expect(page.locator("dialog.hf-menu")).toBeVisible();
  await page.goBack();
  await expect(page.locator("dialog.hf-menu")).toBeHidden();
  await expect(page).toHaveURL(/\/home/);
});

test("a wrong address under a page family is the not-found page", async ({ page }) => {
  let loads = 0;
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) loads += 1;
  });
  await page.goto("/games/no-such-game");
  await expect(page.getByText("404")).toBeVisible({ timeout: 30_000 });
  expect(loads).toBeLessThan(4);
});
