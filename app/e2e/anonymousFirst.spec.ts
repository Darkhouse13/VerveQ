/**
 * FR-1B — anonymous-first identity, end-to-end against DEV Convex.
 *
 * Not part of `npm run check` (same rule as weekendMobile.spec.ts): it boots
 * the real app against the DEV deployment and drives real flows, so it runs on
 * demand, with the flag on:
 *
 *   VITE_ANONYMOUS_FIRST_ENABLED=true \
 *     npx playwright test e2e/anonymousFirst.spec.ts
 *
 * Every test starts from a genuinely cold visitor: Playwright gives each test a
 * fresh context and no `storageState` is reused, so there is no auth token, no
 * device nonce and no tab-guest flag — the state a first-time arrival has.
 *
 * Each surface asserts THREE things together, because any one alone can pass
 * while the feature is broken: the URL did not bounce to an account screen, a
 * real Convex session token now exists, and the mode's own content rendered
 * (proof the server accepted the silent identity, not just that a screen
 * mounted).
 */
import { test, expect, type Page } from "@playwright/test";

const SHOTS = "e2e/artifacts/fr1b";

function freshName(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`.slice(
    0,
    24,
  );
}

/** True once Convex Auth has stored a session token for this browser. */
async function hasSession(page: Page): Promise<boolean> {
  return page.evaluate(() =>
    Object.keys(window.localStorage).some((k) =>
      k.startsWith("__convexAuthJWT"),
    ),
  );
}

/**
 * The users doc id this browser is authenticated as. Convex Auth's JWT carries
 * `sub = "<users doc id>|<session id>"`, so the first segment is the same id
 * `getAuthUserId` resolves server-side. This is the evidence for "each rung
 * upgrades IN PLACE": captured before and after a claim, it must not move.
 */
async function currentUserId(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const key = Object.keys(window.localStorage).find((k) =>
      k.startsWith("__convexAuthJWT"),
    );
    const jwt = key ? window.localStorage.getItem(key) : null;
    const payload = jwt?.split(".")[1];
    if (!payload) return null;
    try {
      const claims = JSON.parse(
        atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
      ) as { sub?: string };
      return claims.sub?.split("|")[0] ?? null;
    } catch {
      return null;
    }
  });
}

/** Every address that signs a guest in by itself, and where it ends up. */
const DAILIES: [string, string][] = [
  ["/older", "/whos-older"],
  ["/letters", "/missing-letters"],
  ["/forgotten", "/forgotten-club"],
  ["/top10", "/top-10"],
  ["/daily", "/daily"],
  ["/daily-survival", "/daily-survival"],
  ["/blitz", "/blitz"],
  ["/higher-lower", "/higher-lower"],
  ["/verve-grid", "/verve-grid"],
];

/** The game itself is up: its own parts, not the 3D loading screen. */
async function gameIsUp(page: Page) {
  await page.waitForFunction(
    () => {
      const ids = [...document.querySelectorAll<HTMLElement>("[data-testid]")].map((e) => e.dataset.testid);
      return ids.length > 1 && !ids.includes("attic-loading");
    },
    null,
    { timeout: 45_000 },
  );
}

// These follow the sign-in, not the picture: played flat, so a machine without
// a graphics card is not drawing 3D in software (forgottenClub.spec.ts does).
test.use({ launchOptions: { args: ["--disable-3d-apis"] } });

test.describe("FR-1B anonymous-first", () => {
  for (const [from, to] of DAILIES) {
    test(`a new visitor plays ${from} at once, on one permit`, async ({ page }) => {
      let permits = 0;
      page.on("request", (r) => {
        if (r.method() === "POST" && r.url().includes("/ip-permit")) permits += 1;
      });
      await page.goto(from);
      await gameIsUp(page);
      expect(new URL(page.url()).pathname).toBe(to);
      await expect.poll(() => hasSession(page)).toBe(true);
      expect(permits).toBe(1);
      const id = await currentUserId(page);

      // The same guest after a reload, and nothing asked of the network again.
      await page.reload();
      await gameIsUp(page);
      expect(await currentUserId(page)).toBe(id);
      expect(permits).toBe(1);
    });
  }

  test("a guest who takes a name, then an account, stays the same user", async ({
    page,
  }) => {
    test.slow(); // the real 60s Blitz clock has to run out
    await page.goto("/blitz?sport=football");
    await gameIsUp(page);
    await expect.poll(() => currentUserId(page)).toBeTruthy();

    const before = await currentUserId(page);
    expect(before).toBeTruthy();

    // Answer whatever is on screen until the buzzer, so the run banks a real
    // score rather than a zero.
    const deadline = Date.now() + 70_000;
    while (Date.now() < deadline) {
      if (await page.getByTestId("blitz-result").count()) break;
      const choice = page
        .locator('button:has(span:text-matches("^[ABCD]$"))')
        .first();
      if (await choice.count()) await choice.click({ timeout: 2_000 }).catch(() => {});
      await page.waitForTimeout(900);
    }
    await expect(page.getByTestId("blitz-result")).toBeVisible({
      timeout: 60_000,
    });

    // The score is readable BEFORE anything is asked — the prompt never blocks it.
    await page.screenshot({ path: `${SHOTS}/g1-blitz-result.png`, fullPage: true });
    await expect(
      page.getByText(/this run isn't saved to a name/i).first(),
    ).toBeVisible();

    // One quiet line until asked (VerveQ ONE P3.1); the form opens in place.
    await page.getByTestId("claim-name-open").click();
    const name = freshName("fr1b");
    await page.getByLabel("Username").fill(name);
    await page.getByTestId("claim-name-form").getByRole("button", { name: /claim my name/i }).click();

    await expect(
      page.getByText(new RegExp(`your name is @${name}`, "i")),
    ).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: `${SHOTS}/g2-claimed.png`, fullPage: true });

    // IN PLACE: same users doc id before and after the claim. A merge/copy
    // shim would surface here as a different id.
    expect(await currentUserId(page)).toBe(before);

    // ── rung 2 → rung 3, same doc ──────────────────────────────────────────
    // The ticket's upgrade chain: anonymous → username → full account, one
    // users doc throughout. `upgradeUsernameOnly` links a password credential
    // to the EXISTING doc rather than creating one, so the id must again hold.
    await page.goto("/upgrade");
        const email = `${name}@example.com`;
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill("Fr1b-Verify-2026!");
    await page
      .getByLabel(/confirm/i)
      .first()
      .fill("Fr1b-Verify-2026!");
    await page.getByRole("button", { name: /^create account$/i }).click();

    // Wait for the POSITIVE success signal — the form redirects home only on a
    // completed upgrade. Asserting the form's absence instead would pass while
    // the page is merely still rendering, and end the test (tearing down the
    // browser) before the mutation had landed.
    await expect(page).toHaveURL(/\/home$/, { timeout: 60_000 });
    await page.screenshot({ path: `${SHOTS}/g4-upgraded.png`, fullPage: true });
    expect(await currentUserId(page)).toBe(before);

    // Emitted for the DB-level board + doc checks that follow this spec.
    console.log(`FR1B_CLAIM userId=${before} username=${name} email=${email}`);
  });
});
