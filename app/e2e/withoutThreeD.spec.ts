/**
 * A phone that cannot show the 3D attic plays the same games in the same look
 * (2026-12-25: until then it got the old flat screens): the page over a still
 * picture, with every board the scene would have drawn, and all of it in sight.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("verveq_lang_chosen", "1");
    localStorage.setItem("i18nextLng", "en");
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return /webgl/.test(kind) ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
});

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('.at-frame[data-attic="still"]')).toBeVisible({ timeout: 45_000 });
}

/** Holds the server's replies back until told to let them go. */
async function slowLink(page: Page) {
  let held: Array<() => void> | null = null;
  await page.routeWebSocket(/:3210\//, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((m) => server.send(m));
    server.onMessage((m) => {
      if (held) held.push(() => ws.send(m));
      else ws.send(m);
    });
  });
  return {
    hold: () => void (held = []),
    go: () => {
      held?.forEach((send) => send());
      held = null;
    },
  };
}

/** The letters today's first board is missing, in order: the board and the country, looked up in the game's own names. */
async function missingLetters(page: Page): Promise<string[]> {
  const data = path.join(path.dirname(fileURLToPath(import.meta.url)), "../convex/data");
  const names = ["players", "more"].flatMap(
    (f) => JSON.parse(readFileSync(path.join(data, `missing_letters_${f}.json`), "utf8")) as Array<{ name: string; nation: string }>,
  );
  const nation = (await page.getByTestId("missing-letters-clue").textContent()) ?? "";
  // "E R blank blank   C blank N T O blank A": a space between words is a tile too.
  const bare = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "");
  const words = bare((await page.getByTestId("missing-letters-aloud").textContent()) ?? "").trim().split("   ").map((w) => w.split(" "));
  const plain = (name: string) => bare(name).toUpperCase().split(" ").map((w) => [...w]);
  const fits = names.filter((p) => {
    const its = plain(p.name);
    return (
      nation.includes(p.nation) &&
      its.length === words.length &&
      its.every((w, i) => w.length === words[i].length && w.every((c, k) => words[i][k] === "blank" || words[i][k] === c))
    );
  });
  expect(fits.map((p) => p.name), `who is on the board: ${words.map((w) => w.join(" ")).join(" / ")}, ${nation}`).toHaveLength(1);
  return plain(fits[0].name).flatMap((w, i) => w.filter((_, k) => words[i][k] === "blank"));
}

test("Missing Letters: the board, a check, the verdict", async ({ page }) => {
  await open(page, "/missing-letters");
  const blanks = page.getByTestId("missing-letters-blank");
  await expect(blanks.first()).toBeInViewport({ ratio: 1 });
  const right = await missingLetters(page);
  expect(await blanks.count()).toBe(right.length);
  const [wrong, other] = ["Q", "X", "Z"].filter((l) => l !== right.at(-1));
  const key = (l: string) => page.getByTestId(`missing-letters-key-${l}`).click();
  // One letter off: the board stays, with one more try.
  for (const l of [...right.slice(0, -1), wrong]) await key(l);
  await expect(blanks.first()).toHaveText(right[0]);
  await page.getByTestId("missing-letters-check").click();
  await expect(page.getByTestId("missing-letters-one-try")).toContainText("ast try");
  await expect(page.getByTestId("missing-letters-answer")).toHaveCount(0);
  await expect(blanks).toHaveCount(1);
  // The same wrong letter again does not cost the last try: it comes off the board.
  await key(wrong);
  await page.getByTestId("missing-letters-check").click();
  await expect(page.getByTestId("missing-letters-one-try")).toContainText(`${wrong} was wrong there`);
  await expect(blanks).toHaveCount(1);
  await key(other);
  await page.getByTestId("missing-letters-check").click();
  await expect(page.getByTestId("missing-letters-answer")).toBeVisible();
});

test("Who's Older and Higher or Lower: a tap is answered", async ({ page }) => {
  await open(page, "/whos-older");
  await page.getByTestId("whos-older-card-a").click();
  await expect(page.locator(".at-pv")).toBeVisible();
  await open(page, "/higher-lower");
  const b = page.getByTestId("higher-lower-card-b");
  await expect(b).toContainText("?");
  await page.getByTestId("higher-lower-higher").click();
  await expect(b).toContainText(/\d/);
});

test("Survival, the grid, Career Path and 60 Seconds show what they ask", async ({ page }) => {
  await open(page, "/daily-survival");
  await expect(page.locator(".at-flaps")).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("survival-guess")).toBeInViewport({ ratio: 1 });
  await open(page, "/verve-grid");
  await expect(page.locator(".at-cell")).toHaveCount(9);
  await open(page, "/career-path");
  await page.getByText("One at a time").click();
  await expect(page.getByTestId("career-path-clubs")).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("career-path-guess")).toBeInViewport({ ratio: 1 });
  await open(page, "/blitz");
  await expect(page.getByRole("timer")).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".at-opt").last()).toBeInViewport({ ratio: 1 });
});

test("an answer that takes its time is marked, and the header says it is still being sent", async ({ page }) => {
  const link = await slowLink(page);
  await page.goto("/daily");
  const option = page.locator(".at-opt").first();
  await expect(option).toBeEnabled({ timeout: 45_000 });
  link.hold();
  await option.click();
  await expect(option).toHaveAttribute("data-lit", "on");
  await expect(page.getByTestId("stage-slow")).toHaveText("Slow connection. Still sending.");
  link.go();
  await expect(page.getByTestId("stage-slow")).toBeEmpty();
  await expect(page.locator('.at-opt[data-lit="right"]')).toBeVisible();
});

test("while an answer is out, its name stays in the box and no other grid or level can be dealt", async ({ page }) => {
  const link = await slowLink(page);
  await open(page, "/verve-grid");
  const box = page.getByTestId("grid-board").locator("button").first();
  await box.click();
  await page.locator("input").fill("silva");
  const found = page.getByRole("button", { name: "Thiago Silva" });
  await expect(found).toBeVisible({ timeout: 15_000 });
  link.hold();
  await found.click();
  await expect(box).toHaveText("Silva");
  await expect(page.getByTestId("grid-verdict")).toHaveText("Checking…");
  await expect(page.getByRole("button", { name: "New grid" })).toBeDisabled();
  link.go();
  await expect(page.getByTestId("grid-verdict")).toContainText("Thiago Silva");

  await open(page, "/higher-lower");
  const higher = page.getByTestId("higher-lower-higher");
  await expect(higher).toBeEnabled({ timeout: 45_000 });
  link.hold();
  await higher.click();
  await expect(page.locator(".at-tier button").first()).toBeDisabled();
  link.go();
  await expect(page.locator('.at-play [data-lit="right"], .at-play [data-lit="wrong"], [data-testid*="result"]').first()).toBeVisible({ timeout: 15_000 });
});

test("a grid opened from a search page has the clubs that were looked up, and New brings another", async ({ page }) => {
  await open(page, "/verve-grid?ref=seo_wpf&with=bayern-munich,barcelona");
  const plates = page.getByTestId("grid-board");
  await expect(plates).toContainText("Bayern Munich");
  await expect(plates).toContainText("Barcelona");
  // Drawn at random from then on, so not always at the first press.
  await expect(async () => {
    await page.getByRole("button", { name: "New grid" }).click();
    await expect(plates).not.toContainText("Bayern Munich", { timeout: 1_000 });
  }).toPass({ timeout: 25_000 });
});
