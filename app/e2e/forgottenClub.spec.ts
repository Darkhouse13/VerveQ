/**
 * FORGOTTEN CLUB — a whole day, end to end, in every language, on a phone and a
 * desktop. Not part of `npm run check` (same rule as the other e2e specs).
 *
 * Runs against a LOCAL Convex backend, never DEV or PROD. In one terminal:
 *
 *   CONVEX_AGENT_MODE=anonymous npx convex dev      # http://127.0.0.1:3210
 *
 * (first time only: `npx convex env set` JWT_PRIVATE_KEY, JWKS and SITE_URL on it).
 * In another:
 *
 *   VITE_CONVEX_URL=http://127.0.0.1:3210 VITE_CONVEX_SITE_URL=http://127.0.0.1:3211 \
 *   VITE_ANONYMOUS_FIRST_ENABLED=true E2E_PORT=5199 npx playwright test e2e/forgottenClub.spec.ts
 *
 * Every visitor is a fresh context, so a fresh guest with the day still to play.
 */
import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

type Club = { name: string; short?: string };
type Question = { first: string; last: string; clubs: Array<{ c: string; pts: number }> };
const DATA = JSON.parse(
  readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../convex/data/forgottenClub.json"), "utf8"),
) as { clubs: Record<string, Club>; questions: Question[] };

const PHONE = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true } as const;
/** A computer: without these it would inherit the phone's fingers from the config. */
const WIDE = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false } as const;
const GL = { args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] };
test.use({ launchOptions: GL });
test.setTimeout(240_000);

const at = (page: Page, id: string) => page.getByTestId(`forgotten-club-${id}`);
const phase = (page: Page) => page.getByTestId("forgotten-club").getAttribute("data-phase");

const visitors: Page[] = [];
test.afterEach(async () => {
  for (const page of visitors.splice(0)) await page.context().close().catch(() => undefined);
});

async function visitor(browser: Browser, options: BrowserContextOptions = PHONE, lang = "en"): Promise<{ page: Page; errors: string[] }> {
  const context = await browser.newContext({ ...options, locale: lang });
  await context.addInitScript((l) => {
    localStorage.setItem("i18nextLng", l);
    localStorage.setItem("verveq.language.chosen", "1");
  }, lang);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  visitors.push(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return { page, errors };
}

/** Opens the game with the flat stage already chosen by the "phone": no WebGL. */
async function withoutWebgl(page: Page) {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
}

async function open(page: Page, url = "/forgotten") {
  await page.goto(url);
  await expect(at(page, "play")).toBeVisible({ timeout: 60_000 });
}
async function begin(page: Page) {
  await at(page, "play").click();
  await expect(at(page, "player")).toBeVisible();
}
async function current(page: Page): Promise<Question> {
  const last = await at(page, "player").textContent();
  const q = DATA.questions.filter((x) => x.last === last);
  expect(q, `one question for ${last}`).toHaveLength(1);
  return q[0];
}
const nameOf = (id: string) => DATA.clubs[id].name;
const rarest = (q: Question) => q.clubs.reduce((a, b) => (b.pts > a.pts ? b : a));
const stranger = (q: Question) => Object.keys(DATA.clubs).find((id) => !q.clubs.some((c) => c.c === id))!;

async function shoot(page: Page, text: string) {
  await at(page, "answer").fill(text);
  await at(page, "shoot").click();
}
/** Hurries the finish along to its stickers. */
async function toSheet(page: Page) {
  await expect(at(page, "hit")).toBeVisible({ timeout: 20_000 });
  await at(page, "skip-scene").click({ timeout: 3000 }).catch(() => undefined); // the scene may just have ended
  await expect(at(page, "sheet")).toBeVisible();
}
/** What the answer was worth. It follows what players say, so it moves as these tests play: the sums are in the unit tests. */
async function worth(page: Page) {
  const p = Number(await at(page, "scale").getAttribute("data-p"));
  expect([1, 2, 3, 4, 5]).toContain(p);
  await expect(at(page, "verdict")).toContainText(`+${p}`);
  return p;
}
async function nextPlayer(page: Page) {
  await at(page, "next").click();
  await expect(at(page, "player")).toBeVisible();
}
/** Nothing sticks out sideways, and every button is inside the screen. */
async function expectFits(page: Page) {
  const out = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const root = document.querySelector('[data-testid="forgotten-club"]')!;
    const scrolls = (el: Element | null): boolean => !!el && el !== root && (/(auto|scroll)/.test(getComputedStyle(el).overflowX) || scrolls(el.parentElement));
    return [...root.querySelectorAll("button, h1, p, input")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1 && !scrolls(el) && getComputedStyle(el).visibility !== "hidden" && (r.left < -1 || r.right > w + 1);
      })
      .map((el) => el.textContent?.slice(0, 40));
  });
  expect(out).toEqual([]);
}

for (const [size, options] of [["phone", PHONE], ["desktop", WIDE]] as const) {
  for (const lang of ["en", "fr", "es", "pt-BR"]) {
    test(`a whole day, ${size}, ${lang}`, async ({ browser }) => {
      const { page, errors } = await visitor(browser, options, lang);
      await open(page);
      await expectFits(page);
      await begin(page);
      let score = 0;

      // 1: a club we do not know, one he never joined, then the rarest.
      let q = await current(page);
      await shoot(page, "zzxxqq");
      await expect(at(page, "feedback")).not.toBeEmpty();
      await shoot(page, nameOf(stranger(q)));
      await expect(at(page, "feedback")).toContainText(nameOf(stranger(q)));
      await expectFits(page);
      await shoot(page, nameOf(rarest(q).c));
      await expect(at(page, "verdict")).toBeVisible({ timeout: 20_000 }); // the whole scene, not skipped
      await expect(at(page, "sheet")).toBeVisible();
      await expectFits(page);
      // Only his own club is named, on a scale of five.
      const mine = rarest(q).c;
      await expect(at(page, "sheet")).toContainText(DATA.clubs[mine].short ?? nameOf(mine));
      score += await worth(page);
      for (const c of q.clubs) if (c.c !== mine) await expect(at(page, "sheet")).not.toContainText(nameOf(c.c));

      // 2: no idea.
      await nextPlayer(page);
      await at(page, "skip").click();
      await toSheet(page);

      // 3: a reload in the middle keeps the word, and the clock.
      await nextPlayer(page);
      q = await current(page);
      await at(page, "answer").fill(nameOf(rarest(q).c));
      await page.waitForTimeout(3000);
      await page.reload();
      await expect(at(page, "player")).toHaveText(q.last, { timeout: 30_000 });
      await expect(at(page, "answer")).toHaveValue(nameOf(rarest(q).c));
      expect(Number(await at(page, "clock").textContent())).toBeLessThan(28);
      await at(page, "shoot").click();
      await toSheet(page);
      score += await worth(page);

      // 4: the word in the box counts when the time runs out.
      await nextPlayer(page);
      q = await current(page);
      await at(page, "answer").fill(nameOf(rarest(q).c));
      await expect(at(page, "hit")).toBeVisible({ timeout: 40_000 });
      await toSheet(page);
      score += await worth(page);

      // 5: two taps on Shoot are one answer.
      await nextPlayer(page);
      q = await current(page);
      await at(page, "answer").fill(nameOf(rarest(q).c));
      await at(page, "shoot").dblclick();
      await toSheet(page);
      score += await worth(page);

      await at(page, "next").click();
      await expect(at(page, "result")).toBeVisible({ timeout: 20_000 });
      await expect(at(page, "score")).toHaveText(`${score}/25`);
      await expect(at(page, "photo").locator("img")).toHaveAttribute("src", /^(data:image|blob:)/);
      await expectFits(page);
      await page.screenshot({ path: `e2e/artifacts/forgotten-club/end-${size}-${lang}.png` });

      // A second visit the same day opens on the result.
      await page.goto("/forgotten-club");
      await expect(at(page, "score")).toHaveText(`${score}/25`, { timeout: 60_000 });
      expect(errors).toEqual([]);
    });
  }
}

test("an empty box when the time runs out goes to the cat", async ({ browser }) => {
  const { page, errors } = await visitor(browser);
  await open(page);
  await begin(page);
  await expect(at(page, "hit")).toBeVisible({ timeout: 40_000 });
  await toSheet(page);
  await expect(at(page, "verdict")).toContainText("The cat got it");
  expect(errors).toEqual([]);
});

test("leaving while the clock runs: it is over when you come back", async ({ browser }) => {
  const { page } = await visitor(browser);
  await open(page);
  await begin(page);
  const { last } = await current(page);
  await at(page, "exit").click();
  await at(page, "leave").click();
  await expect(page).toHaveURL(/\/home/);
  await page.waitForTimeout(36_000);
  await page.goto("/forgotten");
  await expect(at(page, "away")).toContainText(last, { timeout: 60_000 });
  await expect(at(page, "play")).toContainText("2 of 5");
  await begin(page);
  expect((await current(page)).last).not.toBe(last);
});

test("a phone without WebGL plays the whole day on the drawn pitch", async ({ browser }) => {
  const { page, errors } = await visitor(browser);
  await withoutWebgl(page);
  await open(page);
  await page.waitForTimeout(1200); // the loading card has faded
  await page.screenshot({ path: "e2e/artifacts/forgotten-club/flat-home.png" });
  await begin(page);
  for (let i = 0; i < 5; i++) {
    if (i > 0) await nextPlayer(page);
    if (i === 1) await at(page, "skip").click();
    else await shoot(page, nameOf(rarest(await current(page)).c));
    await toSheet(page);
    if (i < 2) await page.screenshot({ path: `e2e/artifacts/forgotten-club/flat-${i}.png` });
  }
  await at(page, "next").click();
  await expect(at(page, "result")).toBeVisible();
  await page.screenshot({ path: "e2e/artifacts/forgotten-club/flat-end.png" });
  expect(errors).toEqual([]);
});

test("a slow connection starts on the drawn pitch, and the stadium joins when it is there", async ({ browser }) => {
  const { page, errors } = await visitor(browser);
  const held: Array<() => void> = [];
  await page.route(/\/attic\/v\d+\/env\.glb/, async (route) => {
    await new Promise<void>((go) => held.push(go));
    await route.continue();
  });
  await page.goto("/forgotten");
  await expect(at(page, "play")).toBeVisible({ timeout: 25_000 });
  await begin(page);
  await shoot(page, nameOf(rarest(await current(page)).c));
  await toSheet(page);
  const kind = () => page.evaluate(() => (document.querySelector<HTMLCanvasElement>(".fc-canvas")!.getContext("webgl2") ? "3d" : "flat"));
  expect(await kind()).toBe("flat");
  held.forEach((go) => go());
  // The very copy the page runs: the dev server may have given it a longer address.
  const status = () =>
    page.evaluate(async () => {
      const src = performance.getEntriesByType("resource").find((e) => e.name.includes("/src/lib/attic.ts"))!.name;
      return ((await import(src)) as { attic: { status: () => string } }).attic.status();
    });
  await expect.poll(status, { timeout: 30_000 }).toBe("on");
  await nextPlayer(page);
  expect(await kind()).toBe("3d");
  await page.screenshot({ path: "e2e/artifacts/forgotten-club/joined.png" });
  await shoot(page, nameOf(rarest(await current(page)).c));
  await toSheet(page);
  expect(errors).toEqual([]);
});

test("losing the 3D context mid-question keeps the player, the word and the clock", async ({ browser }) => {
  const { page, errors } = await visitor(browser);
  await open(page);
  await begin(page);
  const q = await current(page);
  await at(page, "answer").fill(nameOf(rarest(q).c));
  const before = Number(await at(page, "clock").textContent());
  await page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>(".fc-canvas")!;
    (c.getContext("webgl2") as WebGL2RenderingContext).getExtension("WEBGL_lose_context")!.loseContext();
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e/artifacts/forgotten-club/lost.png" });
  await expect(at(page, "player")).toHaveText(q.last);
  await expect(at(page, "answer")).toHaveValue(nameOf(rarest(q).c));
  expect(Number(await at(page, "clock").textContent())).toBeLessThanOrEqual(before);
  await at(page, "shoot").click();
  await toSheet(page);
  await nextPlayer(page);
  expect(errors).toEqual([]);
});

test("an answer given while the connection is gone still counts", async ({ browser }) => {
  const { page, errors } = await visitor(browser);
  await open(page);
  await begin(page);
  const q = await current(page);
  await page.context().setOffline(true);
  await shoot(page, nameOf(rarest(q).c));
  await expect(at(page, "feedback")).toContainText("nothing is lost", { timeout: 10_000 });
  expect(await phase(page)).toBe("ask");
  await page.context().setOffline(false);
  await expect(at(page, "hit")).toBeVisible({ timeout: 40_000 });
  await toSheet(page);
  await worth(page);
  expect(errors).toEqual([]);
});

test("a server that does not answer is said out loud, and the game starts when it does", async ({ browser }) => {
  const { page } = await visitor(browser);
  let blocked = true;
  const waiting: Array<() => void> = [];
  await page.routeWebSocket(/127\.0\.0\.1:3210/, async (ws) => {
    if (blocked) await new Promise<void>((go) => waiting.push(go));
    ws.connectToServer();
  });
  await page.goto("/forgotten");
  await expect(page.getByTestId("loader-slow-note")).toContainText("No connection yet", { timeout: 20_000 });
  blocked = false;
  waiting.forEach((go) => go());
  await expect(at(page, "play")).toBeVisible({ timeout: 60_000 });
});

test("reduced motion goes straight to the verdict", async ({ browser }) => {
  const { page, errors } = await visitor(browser, { ...PHONE, reducedMotion: "reduce" });
  await open(page);
  await begin(page);
  await shoot(page, nameOf(rarest(await current(page)).c));
  await expect(at(page, "verdict")).toBeVisible({ timeout: 3000 });
  await expect(at(page, "sheet")).toBeVisible({ timeout: 5000 });
  expect(errors).toEqual([]);
});

test("the keyboard alone is enough on a desktop", async ({ browser }) => {
  const { page } = await visitor(browser, WIDE);
  await open(page);
  await at(page, "play").focus();
  await page.keyboard.press("Enter");
  await expect(at(page, "player")).toBeVisible();
  await expect(at(page, "answer")).toBeFocused();
  await page.keyboard.type(nameOf(rarest(await current(page)).c));
  await page.keyboard.press("Enter");
  await expect(at(page, "sheet")).toBeVisible({ timeout: 25_000 });
  await expect(at(page, "next")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(at(page, "player")).toBeVisible();
  await expect(at(page, "answer")).toBeFocused();
});

test("a tablet with a real keyboard: it types without a tap, and a new name starts after a miss", async ({ browser }) => {
  const { page } = await visitor(browser, { ...PHONE, viewport: { width: 1024, height: 768 } });
  await open(page);
  await begin(page);
  await expect(page.getByTestId("forgotten-club-keyboard")).toBeVisible();
  const q = await current(page);
  const wrong = nameOf(stranger(q));
  await page.keyboard.type(wrong);
  await expect(at(page, "answer")).toHaveValue(wrong);
  await page.keyboard.press("Enter");
  await expect(at(page, "feedback")).not.toBeEmpty();
  const right = nameOf(rarest(q).c);
  await page.keyboard.type(right);
  await expect(at(page, "answer")).toHaveValue(right);
  await page.keyboard.press("Enter");
  await expect(at(page, "sheet")).toBeVisible({ timeout: 25_000 });
});

for (const [name, viewport] of [["small phone", { width: 320, height: 568 }], ["landscape", { width: 780, height: 360 }], ["tablet", { width: 820, height: 1180 }]] as const) {
  test(`everything stays reachable: ${name}`, async ({ browser }) => {
    const { page, errors } = await visitor(browser, { viewport, isMobile: true, hasTouch: true });
    const tag = name.replace(" ", "-");
    const shot = (n: string) => page.screenshot({ path: `e2e/artifacts/forgotten-club/${tag}-${n}.png` });
    await open(page);
    await expect(at(page, "play")).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(3500); // the lights are up
    await shot("home");
    await begin(page);
    await page.waitForTimeout(1200); // the ticket has landed
    await expect(at(page, "shoot")).toBeInViewport({ ratio: 1 });
    await expect(at(page, "skip")).toBeInViewport({ ratio: 1 });
    // The head's buttons and dots keep off the ticket.
    const over = await page.evaluate(() => {
      const t = document.querySelector(".fc-ticket")!.getBoundingClientRect();
      return [...document.querySelectorAll(".fc-head button, .fc-shelf")].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.left < t.right - 1 && r.right > t.left + 1 && r.top < t.bottom - 1 && r.bottom > t.top + 1;
      }).length;
    });
    expect(over).toBe(0);
    await expectFits(page);
    await shot("ask");
    await shoot(page, nameOf(rarest(await current(page)).c));
    await toSheet(page);
    await page.waitForTimeout(600);
    await expect(at(page, "next")).toBeInViewport({ ratio: 1 });
    await expectFits(page);
    await shot("sheet");
    expect(errors).toEqual([]);
  });
}

test("a keyboard that shrinks the whole page leaves the ticket usable", async ({ browser }) => {
  // In-app webviews and Firefox on Android resize the page itself.
  for (const [width, tall, short] of [[320, 568, 318], [360, 640, 340], [390, 780, 437], [412, 860, 460]]) {
    const { page, errors } = await visitor(browser, { viewport: { width, height: tall }, isMobile: true, hasTouch: true });
    await withoutWebgl(page);
    await open(page);
    await begin(page);
    await page.setViewportSize({ width, height: short });
    await shoot(page, "glasgow"); // four clubs to choose from
    await expect(at(page, "slips").getByRole("button")).toHaveCount(4);
    // The longest single surname in the bank, set as the ticket would set it.
    await at(page, "player").evaluate((el) => {
      el.textContent = "van Nistelrooy";
      el.closest<HTMLElement>(".fc-who")!.style.setProperty("--fc-n", "10");
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `e2e/artifacts/forgotten-club/keyboard-${width}.png` });
    const lines = await at(page, "player").evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).fontSize)));
    expect(lines).toBeLessThanOrEqual(2);
    for (const id of ["player", "clock", "answer", "shoot", "skip"]) await expect(at(page, id), `${id} at ${width}`).toBeInViewport({ ratio: 1 });
    for (const slip of await at(page, "slips").getByRole("button").all()) await expect(slip).toBeInViewport({ ratio: 1 });
    await expect(at(page, "exit")).toBeHidden();
    await expectFits(page);
    expect(errors).toEqual([]);
  }
});

test("a friend's challenge, a name, then a full account on the same player", async ({ browser }) => {
  const sender = await visitor(browser);
  await withoutWebgl(sender.page);
  await sender.page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        (window as unknown as { __shared: unknown }).__shared = { url: data.url, text: data.text, files: data.files?.length ?? 0 };
      },
    });
  });
  const play = async (page: Page, right: boolean) => {
    for (let i = 0; i < 5; i++) {
      if (i > 0) await nextPlayer(page);
      if (right) await shoot(page, nameOf(rarest(await current(page)).c));
      else await at(page, "skip").click();
      await toSheet(page);
    }
    await at(page, "next").click();
    await expect(at(page, "result")).toBeVisible({ timeout: 20_000 });
  };
  await open(sender.page);
  await begin(sender.page);
  await play(sender.page, false);
  await expect(at(sender.page, "score")).toHaveText("0/25");
  await at(sender.page, "challenge-share").click();
  await expect.poll(() => sender.page.evaluate(() => (window as unknown as { __shared?: unknown }).__shared)).toBeTruthy();
  const shared = JSON.stringify(await sender.page.evaluate(() => (window as unknown as { __shared: unknown }).__shared));
  const link = shared.match(/\/forgotten\?c=[^&"\s\\]+/)?.[0];
  expect(link, shared).toBeTruthy();

  const friend = await visitor(browser);
  await withoutWebgl(friend.page);
  await open(friend.page, link!);
  await expect(at(friend.page, "home")).toContainText("0/25");
  await begin(friend.page);
  await play(friend.page, true);
  await expect(at(friend.page, "result")).toContainText(/you beat/i);

  // A name, then a password: the day and the streak stay with the player.
  const score = await at(friend.page, "score").textContent();
  const name = `fc${Date.now().toString(36)}`;
  await friend.page.getByTestId("result-name-ask-pick").click();
  await friend.page.getByRole("textbox").first().fill(name);
  await friend.page.keyboard.press("Enter");
  await expect(at(friend.page, "score")).toHaveText(score!, { timeout: 60_000 }); // back on the result
  await expect(friend.page.getByTestId("result-name-ask")).toHaveCount(0);
  await friend.page.goto("/upgrade");
  await friend.page.getByLabel("Email", { exact: true }).fill(`${name}@example.com`);
  await friend.page.getByLabel("Password", { exact: true }).fill("Forgotten-Club-2026!");
  await friend.page.getByLabel(/confirm/i).first().fill("Forgotten-Club-2026!");
  await friend.page.getByRole("button", { name: /create (full )?account/i }).click();
  await expect(friend.page).toHaveURL(/\/home$/, { timeout: 60_000 });
  await friend.page.goto("/forgotten");
  await expect(at(friend.page, "score")).toHaveText(score!, { timeout: 60_000 });
  await expect(at(friend.page, "result")).toContainText("Day 1");
  expect([...sender.errors, ...friend.errors]).toEqual([]);
});
