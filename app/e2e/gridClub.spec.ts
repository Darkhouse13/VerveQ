/** VerveGrid with the club a player asks for: chosen once, in every grid after that, on the next visit too. */
import { expect, test } from "@playwright/test";

for (const [name, viewport] of [
  ["upright", { width: 320, height: 568 }],
  ["on its side", { width: 740, height: 360 }],
] as const)
  test(`a phone ${name}: pick a club, play it, come back to it, drop it`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true, locale: "en-GB" });
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("verveq_lang_chosen", "1");
      localStorage.setItem("i18nextLng", "en");
    });
    await page.goto("/verve-grid");
    const board = page.getByTestId("grid-board");
    const button = page.getByTestId("grid-club");
    await expect(button).toHaveText("Pick a club", { timeout: 45_000 });
    await expect(button).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("grid-another")).toBeInViewport({ ratio: 1 });

    await button.click();
    await expect(page.getByTestId("grid-clubs-close")).toBeInViewport({ ratio: 1 });
    // The last one can be reached.
    const last = page.getByRole("button", { name: "Beşiktaş" });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 0.95 });
    await page.getByTestId("grid-clubs-close").click();
    await expect(button).toHaveText("Pick a club");

    await button.click();
    await page.getByRole("button", { name: "Juventus" }).click();
    await expect(button).toHaveText("Juventus");
    await expect(board).toContainText("Juventus");
    for (let i = 0; i < 3; i++) {
      const before = await board.textContent();
      await page.getByTestId("grid-another").click();
      await expect(board).not.toHaveText(before ?? "");
      await expect(board).toContainText("Juventus");
    }
    await page.reload();
    await expect(button).toHaveText("Juventus", { timeout: 45_000 });
    await expect(board).toContainText("Juventus");

    await button.click();
    await expect(page.getByRole("button", { name: "Juventus" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Any club" }).click();
    await expect(button).toHaveText("Pick a club");
    await context.close();
  });

test("four skipped in a row: the list of clubs opens by itself, once, with the ones at home first", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, locale: "pt-BR" });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
  });
  await page.goto("/verve-grid");
  const board = page.getByTestId("grid-board");
  const another = page.getByTestId("grid-another");
  const clubs = page.getByTestId("grid-clubs");
  const seen: (string | null)[] = [];
  const skip = async () => {
    await expect(another).toBeEnabled({ timeout: 45_000 });
    seen.push(await board.textContent());
    await another.click();
    await expect(board).not.toHaveText(seen[seen.length - 1] ?? "");
  };
  for (let i = 0; i < 3; i++) await skip();
  await expect(clubs).toHaveCount(0);
  await expect(another).toBeEnabled();
  const last = (await board.textContent()) ?? "";
  // No grid twice.
  expect(new Set([...seen, last]).size).toBe(4);
  await another.click();
  await expect(clubs).toBeVisible();
  await expect(clubs.getByRole("button").nth(1)).toHaveText("Flamengo");
  await clubs.getByRole("button", { name: "Barcelona" }).click();
  await expect(page.getByTestId("grid-club")).toHaveText("Barcelona");
  // A new one, or the one seen longest ago: the test data has four with Barcelona, and all may have been skipped by now.
  await expect(board).not.toHaveText(last);
  await expect(board).toContainText("Barcelona");

  // Closed instead, on another device: the grid asked for comes, and the list stays away after that.
  await page.evaluate(() => ["vq.grid.club", "vq.grid.club.asked"].forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await expect(page.getByTestId("grid-club")).toHaveText("Pick a club", { timeout: 45_000 });
  for (let i = 0; i < 3; i++) await skip();
  const before = (await board.textContent()) ?? "";
  await another.click();
  await page.getByTestId("grid-clubs-close").click();
  await expect(board).not.toHaveText(before);
  for (let i = 0; i < 2; i++) await skip();
  await expect(clubs).toHaveCount(0);
  await context.close();
});
