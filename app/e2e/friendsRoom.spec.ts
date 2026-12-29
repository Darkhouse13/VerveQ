/**
 * Play with friends, as a stranger meets it (2026-12-26): the page shows at once,
 * the name is asked for once a room is wanted, and a friend with the link needs
 * nothing but a name of their own.
 */
import { expect, test, type Page } from "@playwright/test";

const phone = { hasTouch: true, isMobile: true, locale: "en-GB" };
const nameFor = (who: string) => `${who}_${Date.now().toString(36).slice(-6)}${Math.floor(Math.random() * 1000)}`;

async function english(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
  });
}

test.use({ actionTimeout: 20_000 });

test("a stranger opens a room, a friend joins by its link, and they play", async ({ browser }) => {
  test.setTimeout(110_000);
  const host = await (await browser.newContext({ ...phone, viewport: { width: 320, height: 568 } })).newPage();
  const friend = await (await browser.newContext({ ...phone, viewport: { width: 360, height: 640 } })).newPage();
  await english(host);
  await english(friend);

  await host.goto("/arena");
  const open = host.getByRole("button", { name: "Open a room" });
  await expect(open).toBeInViewport({ ratio: 1, timeout: 45_000 });
  await expect(host).toHaveURL(/\/arena$/);
  await expect(host.locator("form")).toHaveCount(0);
  await open.click();

  const sheet = host.getByRole("dialog");
  // As short a match as the room offers.
  for (const fewer of await sheet.locator('button[aria-label$="−"]').all()) {
    while (await fewer.isEnabled()) await fewer.click();
  }
  await sheet.getByRole("button", { name: "Open the room" }).click();
  // Back keeps what was chosen; the way on is in view.
  await expect(sheet.getByText("Pick a name for the room")).toBeVisible();
  await sheet.getByRole("button", { name: "Back" }).click();
  await sheet.getByRole("button", { name: "Open the room" }).click();
  await sheet.getByRole("textbox").fill(nameFor("host"));
  const create = sheet.getByRole("button", { name: "Open the room" });
  await expect(create).toBeInViewport({ ratio: 1 });
  await create.click();
  await expect(host).toHaveURL(/\/arena\/[A-Z0-9]+$/, { timeout: 20_000 });

  // The friend beside them scans the square: whole on the smallest phone, nothing over it.
  await host.getByRole("button", { name: "Show a code to scan" }).click();
  const square = host.locator('[data-testid="arena-scan"]:visible');
  await expect(square).toBeInViewport({ ratio: 1 });
  expect(await square.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [[r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom]].every(([x, y]) => {
      const at = document.elementFromPoint(x + (x === r.left ? 9 : -9), y + (y === r.top ? 9 : -9));
      return el === at || el.contains(at);
    });
  })).toBe(true);

  await friend.goto(`${new URL(host.url()).pathname}?ref=qr`);
  await friend.getByRole("textbox").fill(nameFor("friend"), { timeout: 45_000 });
  await friend.locator("form button[type=submit]").click();
  await friend.getByRole("button", { name: "I'm ready" }).click();
  await expect(host.getByTestId("arena-scan")).toHaveCount(0);
  await host.getByRole("button", { name: "Start the game" }).click();
  for (const page of [host, friend]) {
    await expect(page.locator(".at-opt").first()).toBeVisible({ timeout: 30_000 });
  }

  // To the end: the friend, who came for this match alone, sees the rematch and one of today's games.
  const result = friend.getByTestId("arena-result");
  await expect(async () => {
    for (const page of [host, friend]) await page.locator(".at-opt:not([disabled])").first().click({ timeout: 300 }).catch(() => {});
    await expect(result).toBeVisible({ timeout: 200 });
  }).toPass({ timeout: 45_000 });
  await expect(friend.getByTestId("arena-rematch")).toBeInViewport({ ratio: 1 });
  const next = friend.getByTestId("result-next-today");
  await expect(next).toBeInViewport({ ratio: 0.6 });
  await next.click();
  await expect(friend).toHaveURL(/\/whos-older/);
  // The host keeps the result, and can still ask for a rematch.
  await expect(host.getByTestId("arena-rematch")).toBeEnabled();
});

// A group of friends came from the Career Path page and found only quiz rooms (24 and 26 December 2026).
test("from the Career Path page, the room asks career paths", async ({ browser }) => {
  test.setTimeout(75_000);
  const host = await (await browser.newContext({ ...phone, viewport: { width: 320, height: 568 } })).newPage();
  const friend = await (await browser.newContext({ ...phone, viewport: { width: 360, height: 640 } })).newPage();
  await english(host);
  await english(friend);
  await host.goto("/arena?ref=seo_friends&subject=career_path");
  await host.getByRole("button", { name: "Open a room" }).click({ timeout: 45_000 });
  const sheet = host.getByRole("dialog");
  await expect(sheet.locator('button[aria-pressed="true"], [role="button"][aria-pressed="true"]').filter({ hasText: "Clubs in order" })).toHaveCount(1);
  await sheet.getByRole("button", { name: "Open the room" }).click();
  await sheet.getByRole("textbox").fill(nameFor("host"));
  await sheet.getByRole("button", { name: "Open the room" }).click();
  await expect(host).toHaveURL(/\/arena\/[A-Z0-9]+$/, { timeout: 20_000 });

  await friend.goto(new URL(host.url()).pathname);
  await friend.getByRole("textbox").fill(nameFor("friend"), { timeout: 45_000 });
  await friend.locator("form button[type=submit]").click();
  await friend.getByRole("button", { name: "I'm ready" }).click();
  await host.getByRole("button", { name: "Start the game" }).click();
  for (const page of [host, friend]) {
    await expect(page.locator(".at-card")).toContainText(/Whose clubs are these\?.*→/, { timeout: 30_000 });
    await expect(page.locator(".at-opt")).toHaveCount(4);
  }
});

// Two friends made up a code between them and both met "no room" with no way on (24 December 2026).
test("a code that leads nowhere: open a room or type it again, before a name is asked for", async ({ browser }) => {
  const page = await (await browser.newContext({ ...phone, viewport: { width: 320, height: 568 } })).newPage();
  await english(page);
  await page.goto("/arena");
  await page.getByRole("button", { name: "Join with a code" }).click();
  const code = page.getByRole("dialog").getByRole("textbox", { name: "Room code" });
  await expect(code).toHaveAttribute("placeholder", "Room code");
  await code.fill("BBBB44");
  await page.getByRole("dialog").getByRole("button", { name: "Join" }).click();

  const nowhere = page.getByTestId("arena-no-room");
  await expect(nowhere).toContainText("No room has this code. One of you opens a room and gets the code, the others type it.");
  await expect(nowhere.getByRole("button", { name: "Open a room" })).toBeInViewport({ ratio: 1 });
  await nowhere.getByRole("button", { name: "Type the code again" }).click();
  await expect(code).toBeVisible();

  // Back does not lead to the dead end once more.
  await page.goto("/arena/BBBB44");
  await nowhere.getByRole("button", { name: "Open a room" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Open the room" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByTestId("arena-hub")).toBeVisible();
  // Reloaded, the page no longer opens the window by itself.
  await page.reload();
  await expect(page.getByTestId("arena-hub")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
