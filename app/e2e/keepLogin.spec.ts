/**
 * A browser whose storage lost the login is still the same player
 * (src/lib/keepLogin.ts), and one that signed out is not.
 */
import { expect, test, type Page } from "@playwright/test";

test.use({ launchOptions: { args: ["--disable-3d-apis"] } });

const login = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("__convexAuth")).sort());
/** Who the server says is logged in: the user half of the token. */
const who = (page: Page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("__convexAuthJWT"));
    const token = key && localStorage.getItem(key);
    return token ? (JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { sub: string }).sub : null;
  });
const lose = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("__convexAuth")).forEach((k) => localStorage.removeItem(k)));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
  });
});

test("the login comes back: under an open page, and as the next one opens", async ({ page }) => {
  await page.goto("/missing-letters");
  await expect(page.getByTestId("missing-letters-board")).toBeVisible({ timeout: 30_000 });
  const me = await who(page);
  expect(me).toBeTruthy();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("verveq_login_copy"))).toBeTruthy();

  await lose(page);
  await expect.poll(() => login(page), { timeout: 10_000 }).toHaveLength(2);

  // A page of the site without the app: nothing there writes it back.
  await page.goto("/robots.txt");
  await lose(page);
  await page.goto("/missing-letters");
  await expect(page.getByTestId("missing-letters-board")).toBeVisible({ timeout: 30_000 });
  expect(await who(page)).toBe(me);

  // Without its copy it would have been someone else.
  await page.goto("/robots.txt");
  await lose(page);
  await page.evaluate(() => localStorage.removeItem("verveq_login_copy"));
  await page.goto("/missing-letters");
  await expect(page.getByTestId("missing-letters-board")).toBeVisible({ timeout: 30_000 });
  expect(await who(page)).not.toBe(me);
});

test("signing out is for good", async ({ page }) => {
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
  await page.goto("/?mode=signup");
  await page.getByPlaceholder("Email").fill(`k${id}@example.com`);
  await page.getByPlaceholder("Username").fill(`kim_${id}`);
  await page.getByPlaceholder("Password", { exact: true }).fill("Plume!vert92x");
  await page.getByPlaceholder("Confirm password").fill("Plume!vert92x");
  await page.locator("form button[type=submit]").click();
  await expect(page).toHaveURL(/\/home/, { timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("verveq_login_copy")), { timeout: 10_000 }).toBeTruthy();
  const me = await who(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click({ timeout: 20_000 });
  await page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: "Sign out" }).click({ timeout: 10_000 });
  const left = () => page.evaluate(() => Object.keys(localStorage).filter((k) => /^__convexAuth(JWT|Refresh)|^verveq_login_copy/.test(k)));
  await expect.poll(left, { timeout: 10_000 }).toEqual([]);
  // Longer than the page waits between two looks.
  await page.waitForTimeout(6000);
  expect(await left()).toEqual([]);
  await page.goto("/missing-letters");
  await expect(page.getByTestId("missing-letters-board")).toBeVisible({ timeout: 30_000 });
  expect(await who(page)).not.toBe(me);
});
