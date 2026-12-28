import { setLink } from "@/lib/slowLink";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Navigate, BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { ConvexReactClient } from "convex/react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { Suspense, useCallback, useState, type ReactNode } from "react";
import { InkLoader } from "./components/shell/InkLoader";
import { lazyWithRetry } from "./lib/lazyWithRetry";
import { AuthProvider } from "./contexts/AuthContext";
import { AccountSwitchContext } from "./contexts/accountSwitch";
import { ProtectedRoute, UsernameRequiredRoute } from "./components/ProtectedRoute";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AnalyticsPageviews } from "./components/AnalyticsPageviews";
// Entry routing: "/" resolves by session (cold landing, login, or the shell
// Home at "/home").
import {
  EntryRoute,
  PlayShortLinkRoute,
  WhosOlderShortLinkRoute,
  MissingLettersShortLinkRoute,
  ForgottenClubShortLinkRoute,
  Top10ShortLinkRoute,
} from "./components/EntryRoutes";
// Deep-link aliases: legacy v1 mode URLs (and spelling variants like
// /vervegrid) forward to the shell surface for that mode so shared links land
// on the mode they name.
import { LegacyRedirect, DropV2Redirect } from "./components/LegacyRedirect";
import NotFound from "./pages/NotFound";
import { ShellGate } from "./components/shell/ShellGate";
import { RouteMeta } from "./components/RouteMeta";
import { OfflineNote } from "./components/OfflineNote";
import { CarryOver } from "./components/CarryOver";
import { KeepLogin } from "./components/KeepLogin";
import { SeoPageHost, SeoRouteOutlet } from "./components/seo/SeoPageHost";
import { isOnStaticPage } from "./lib/seoPages";
import {
  EarlyGuest,
  SessionRoute,
} from "./components/shell/ShellRouteGuards";

// The unified shell. Lazy so each screen stays out of the main bundle.
// ShellHomeScreen is the PLAY tab (decision 10): it replaced both Home and the
// Compete mode grid, whose screen was removed — /compete now redirects here.
// Rarely opened, so out of the file every visitor downloads first.
const DifficultyScreen = lazyWithRetry(() => import("./pages/DifficultyScreen"));
const ModeEndedScreen = lazyWithRetry(() => import("./pages/ModeEndedScreen"));
const ShellHomeScreen = lazyWithRetry(() => import("./pages/shell/ShellHomeScreen"));
const ShellProfileScreen = lazyWithRetry(() => import("./pages/shell/ShellProfileScreen"));
const SettingsScreen = lazyWithRetry(() => import("./pages/shell/SettingsScreen"));
const AccountChoiceScreen = lazyWithRetry(() => import("./pages/shell/AccountChoiceScreen"));
const WelcomeScreen = lazyWithRetry(() => import("./pages/shell/WelcomeScreen"));
const UpgradeScreen = lazyWithRetry(() => import("./pages/shell/UpgradeScreen"));
const ArenaHubScreen = lazyWithRetry(() => import("./pages/shell/ArenaHubScreen"));

// Public legal pages — flag-independent (app-store / launch necessities).
const PrivacyScreen = lazyWithRetry(() => import("./pages/legal/PrivacyScreen"));
const TermsScreen = lazyWithRetry(() => import("./pages/legal/TermsScreen"));

// Learn v2 (the Learn pillar) — lazy.

// In-game layout (migrated modes) — lazy.
const BlitzPlayScreen = lazyWithRetry(() => import("./pages/shell/play/BlitzPlayScreen"));
const SurvivalPlayScreen = lazyWithRetry(() => import("./pages/shell/play/SurvivalPlayScreen"));
const HigherLowerPlayScreen = lazyWithRetry(() => import("./pages/shell/play/HigherLowerPlayScreen"));
const CareerPathPlayScreen = lazyWithRetry(() => import("./pages/shell/play/CareerPathPlayScreen"));
const VerveGridPlayScreen = lazyWithRetry(() => import("./pages/shell/play/VerveGridPlayScreen"));
const DailyQuizPlayScreen = lazyWithRetry(() => import("./pages/shell/play/DailyQuizPlayScreen"));
// The 3D attic loads in front of a game, never inside it.
const AtticGate = lazyWithRetry(() => import("./components/shell/play/attic/AtticGate").then((m) => ({ default: m.AtticGate })));
const WhosOlderPlayScreen = lazyWithRetry(() => import("./pages/shell/play/WhosOlderPlayScreen"));
const MissingLettersPlayScreen = lazyWithRetry(() => import("./pages/shell/play/MissingLettersPlayScreen"));
const Top10PlayScreen = lazyWithRetry(() => import("./pages/shell/play/Top10PlayScreen"));
const ForgottenClubPlayScreen = lazyWithRetry(() => import("./pages/shell/play/ForgottenClubPlayScreen"));
const ArenaPlayScreen = lazyWithRetry(() => import("./pages/shell/play/ArenaPlayScreen"));
// THE WEEKEND (FW-GO: launched, publicly linked). Hub first, then the surfaces.

const DuelPlayScreen = lazyWithRetry(() => import("./pages/DuelPlayScreen"));
const DuelLinkScreen = lazyWithRetry(() => import("./pages/DuelLinkScreen"));
const DuelResultScreen = lazyWithRetry(() => import("./pages/DuelResultScreen"));

// The Draw: one game a day. Lazy, so it stays out of the main bundle.
const DrawScreen = lazyWithRetry(() => import("./pages/draw/DrawScreen"));
const DrawMockHarness = lazyWithRetry(() => import("./pages/draw/DrawMockHarness"));
const KitchenSink = lazyWithRetry(() => import("./pages/dev/KitchenSink"));
const DrawShareLanding = lazyWithRetry(() => import("./pages/draw/DrawShareLanding"));

const convex = new ConvexReactClient(
  import.meta.env.VITE_CONVEX_URL as string,
);
setLink(convex);

function LazyFallback() {
  return <InkLoader />;
}

/**
 * The app's frame. On a static SEO page the frame holds only overlays (the
 * page itself is the server-rendered #seo block after #root), so it must not
 * claim a full screen of height above that content.
 */
function AppFrame({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const staticPage = isOnStaticPage(pathname);
  return (
    <div className={staticPage ? "max-w-md mx-auto relative" : "max-w-md mx-auto min-h-screen relative safe-pt"}>
      {children}
    </div>
  );
}

const AppRoutes = () => {
  // Bumped after a guest → account sign-in so ConvexAuthProvider remounts and
  // reconnects with the account's token (see contexts/accountSwitch.ts).
  const [authEpoch, setAuthEpoch] = useState(0);
  const onAccountSwitch = useCallback(() => setAuthEpoch((n) => n + 1), []);
  return (
  <AccountSwitchContext.Provider value={onAccountSwitch}>
  <ConvexAuthProvider key={authEpoch} client={convex}>
    <AuthProvider>
      <Sonner />
      <EarlyGuest />
      <KeepLogin />
      <BrowserRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <AnalyticsPageviews />
        {/* Per-route title/description/canonical. Without it every SPA route
            keeps the homepage head for the whole session. */}
        <RouteMeta />
        {/* Static SEO layer bridge (app/seo/build.mjs): shows/hides the
            server-rendered #seo block and routes its Play links client-side. */}
        <SeoPageHost />
        {/* safe-pt covers the v1 screens, which render in normal document flow
            rather than inside one of the `fixed inset-0` shell frames. The
            frames are position:fixed and this wrapper creates no containing
            block for them (position:relative doesn't), so they keep their own
            inset and never double up with this one. */}
        <OfflineNote />
        <CarryOver />
        <AppFrame>
          {/* The add-to-home-screen bar is NOT mounted here: it renders in
              flow inside ShellLayout (hub screens only), so it can never sit
              on top of a game's bottom-docked buttons. */}
          {/* In here, not around the providers: a page waiting for its texts
              must not hold up signing in. */}
          <Suspense fallback={<LazyFallback />}>
          <Routes>
            <Route path="/" element={<EntryRoute />} />
            {/* The old welcome tour promised ranks and badges that are gone. */}
            <Route path="/onboarding" element={<LegacyRedirect to="/home" />} />
            <Route path="/sport-select" element={<LegacyRedirect to="/home#more" />} />
            {/* The difficulty picker is PURE CLIENT STATE: it reads query params
                and navigates — it calls no Convex function and needs no
                identity (see pages/DifficultyScreen). It used to sit behind the
                v1 UsernameRequiredRoute, whose logged-out branch is a bare
                `Navigate to="/"` with no ?next=, so a cold visitor tapping
                Quiz / Knowledge Quiz / Which Came First on the Compete grid was
                silently dumped on the landing page with their intent discarded
                (FR-0 Part 2.2). Ungated, the picker renders for everyone and
                the real gate stays exactly where the server enforces it — one
                step later, on the mode route, which preserves intent via
                ?next=. */}
            <Route path="/difficulty" element={<DifficultyScreen />} />
            {/* The v1 result pages are retired (VerveQ ONE P3.1): every solo
                mode shows its result in place, inside its own frame, so these
                paths only catch stale links and history entries. A result
                page with no run behind it has nothing to show, so each lands
                where its mode lives: the mode grid, or Home's Today row for
                the dailies. */}
            <Route path="/results" element={<LegacyRedirect to="/home#more" />} />
            <Route path="/challenge" element={<LegacyRedirect to="/arena" />} />
            {/* Bare /duel(s) name the head-to-head surface; only the deeper
                /duel/:linkCode + play/result URLs are real v1 flows. */}
            <Route path="/duel" element={<LegacyRedirect to="/duels" />} />
            <Route
              path="/duel/play/:duelId"
              element={
                <UsernameRequiredRoute>
                  <DuelPlayScreen />
                </UsernameRequiredRoute>
              }
            />
            <Route
              path="/duel/result/:duelId"
              element={
                <UsernameRequiredRoute>
                  <DuelResultScreen />
                </UsernameRequiredRoute>
              }
            />
            <Route path="/duel/:linkCode" element={<DuelLinkScreen />} />
            <Route path="/daily-quiz" element={<LegacyRedirect to="/daily?sport=football" />} />
            <Route path="/daily-results" element={<LegacyRedirect to="/home" />} />
            <Route path="/blitz-results" element={<LegacyRedirect to="/home#more" />} />
            {/* Live Match was removed 2026-07: nothing in the product could
                create a match (the challenge subsystem went in PR #11), so the
                viewer routes advertised a dead end. Old /live-match and
                /waiting-room URLs now fall through to NotFound. */}
            <Route path="/higherlower" element={<LegacyRedirect to="/higher-lower?sport=football" />} />
            <Route path="/vervegrid" element={<LegacyRedirect to="/verve-grid?sport=football" />} />
            {/* Old Learn prototype URLs forward to the Learn pillar. */}
            {/* Shell routes. ShellGate gives each a local Suspense boundary. */}
            <Route path="/home" element={<ShellGate><ShellHomeScreen /></ShellGate>} />
            {/* Account chooser for logged-out visitors hitting a gated surface:
                sign in / create account / play as guest. Carries ?next=. */}
            <Route path="/account" element={<ShellGate><AccountChoiceScreen /></ShellGate>} />
            {/* Username-only onboarding (no password) — the guest path and the
                invite-flow ask. Carries ?next= + ?code=. */}
            <Route path="/welcome" element={<ShellGate><WelcomeScreen /></ShellGate>} />
            {/* Anonymous + username -> full account upgrade. Carries ?next=. */}
            <Route path="/upgrade" element={<ShellGate><UpgradeScreen /></ShellGate>} />
            {/* Compete merged into Play (decision 10): every Compete URL lands
                on Play with the More games catalogue open (#more) — that is
                where the modes the grid listed now live. Params and an
                incoming #anchor survive (LegacyRedirect). SEO pages and old
                links still point at /compete, so these stay registered. */}
            <Route path="/compete" element={<LegacyRedirect to="/home#more" />} />
            <Route path="/compete/sport" element={<LegacyRedirect to="/home#more" />} />
            <Route path="/compete/sport/:sport" element={<LegacyRedirect to="/home#more" />} />
            {/* Ranks (decision 10): ONE screen, Ladder | Leaderboard segments,
                each with its own URL so old links open the right one. Open to
                all (username-only sees the locked ranked pitch); Profile needs
                a server identity, so it mirrors the casual-mode gate. */}
            {/* Ranks ended with the ranked modes 2026-11-27 (lighter plan). */}
            <Route path="/ranks" element={<LegacyRedirect to="/home" />} />
            <Route path="/leaderboard" element={<LegacyRedirect to="/home" />} />
            <Route
              path="/profile"
              element={
                <ShellGate>
                  <ShellProfileScreen />
                </ShellGate>
              }
            />
            {/* Preferences + account hub. NOT identity-gated — language is a
                device preference everyone can change; the account section adapts
                to auth state (sign-in CTA when logged out). */}
            <Route
              path="/settings"
              element={
                <ShellGate>
                  <SettingsScreen />
                </ShellGate>
              }
            />
            {/* Link duels ended 2026-11-27 (lighter plan): the hub and history
                show a closing line pointing at Arena. /duel/:linkCode and the
                play/result routes stay so links already sent can still resolve
                until they expire (72 h); delete them with the duels code. */}
            <Route path="/duels" element={<ModeEndedScreen mode="duels" />} />
            <Route path="/duels/history" element={<ModeEndedScreen mode="duels" />} />
            {/* Play with friends: open a room, or join by code. Open to anyone;
                the name the others read is asked for when a room is opened
                (CreateArenaModal) or entered (ArenaPlayScreen). */}
            <Route path="/arena" element={<ShellGate><ArenaHubScreen /></ShellGate>} />
            {/* Forge, Rivals and Learn were retired 2026-11-27 (lighter plan;
                ~0 use). Old links land on Play. */}
            <Route path="/forge" element={<LegacyRedirect to="/home" />} />
            <Route path="/rivals" element={<LegacyRedirect to="/home" />} />
            <Route path="/rivals/:opponentUserId" element={<LegacyRedirect to="/home" />} />
            <Route path="/learn" element={<LegacyRedirect to="/home" />} />
            <Route path="/learn/*" element={<LegacyRedirect to="/home" />} />
            {/* In-game prototype layout — migrated modes. Gating reflects the
                server's eligibility (convex/lib/authz.ts): ranked modes require a
                full account; casual/social modes admit anyone with a username
                (anonymous or full). Arena self-gates inline to preserve its code. */}
            {/* Ranked Quiz and Survival were retired 2026-11-27 (lighter plan). */}
            <Route path="/quiz" element={<LegacyRedirect to="/home" />} />
            <Route path="/survival" element={<LegacyRedirect to="/home" />} />
            {/* Casual/social: username-only playable. */}
            <Route path="/blitz" element={<ShellGate><SessionRoute><AtticGate game="blitz"><BlitzPlayScreen /></AtticGate></SessionRoute></ShellGate>} />
            <Route path="/higher-lower" element={<ShellGate><SessionRoute><AtticGate game="high"><HigherLowerPlayScreen /></AtticGate></SessionRoute></ShellGate>} />
            {/* Career Path is the marketed mode: GUEST-PLAYABLE with zero login.
                No route guard — a logged-out visitor plays instantly via a client
                guestToken (careerPath.ts accepts unauthenticated guests). */}
            <Route path="/career-path" element={<ShellGate><AtticGate game="path"><CareerPathPlayScreen /></AtticGate></ShellGate>} />
            {/* /play — the short link on promo endcards + social bio links.
                Public redirect into Career Path with attribution preserved
                (a bare hit gets ?ref=play); see lib/playShortLink.ts. */}
            <Route path="/play" element={<PlayShortLinkRoute />} />
            <Route path="/verve-grid" element={<ShellGate><SessionRoute><AtticGate game="grid"><VerveGridPlayScreen /></AtticGate></SessionRoute></ShellGate>} />
            {/* Daily reuses the migrated Quiz view but runs the DAILY session.
                Username tier (anonymous OK): the daily is the habit loop, so a
                one-tap guest must reach it — attempts and streaks key off the
                server identity, and the daily never touches ELO. */}
            <Route path="/daily" element={<ShellGate><SessionRoute><AtticGate game="quiz"><DailyQuizPlayScreen /></AtticGate></SessionRoute></ShellGate>} />
            {/* Daily Survival — the same SurvivalPlayScreen running the shared
                daily queue. Username tier like the daily quiz: casual, no ELO. */}
            <Route path="/daily-survival" element={<ShellGate><SessionRoute><AtticGate game="survival"><SurvivalPlayScreen daily /></AtticGate></SessionRoute></ShellGate>} />
            {/* WHO'S OLDER? — the daily twin of the reel format, then endless.
                Username tier like the other dailies: casual, no ELO, so a reel
                visitor plays on a silently-minted anonymous session. /older is the
                caption short link; a cold landing on either gets ?ref=older. */}
            <Route path="/whos-older" element={<WhosOlderShortLinkRoute><ShellGate><SessionRoute><AtticGate game="older"><WhosOlderPlayScreen /></AtticGate></SessionRoute></ShellGate></WhosOlderShortLinkRoute>} />
            <Route path="/older" element={<WhosOlderShortLinkRoute />} />
            {/* MISSING LETTERS — the daily twin of the reel the feed runs three
                times a day, then endless. Same tier and short-link rules as
                Who's Older: /letters is the short link; a cold landing on either
                gets ?ref=letters. */}
            <Route path="/missing-letters" element={<MissingLettersShortLinkRoute><ShellGate><SessionRoute><AtticGate game="letters"><MissingLettersPlayScreen /></AtticGate></SessionRoute></ShellGate></MissingLettersShortLinkRoute>} />
            <Route path="/letters" element={<MissingLettersShortLinkRoute />} />
            {/* FORGOTTEN CLUB — five players a day in the 3D attic stadium. Same
                tier and short-link rules: /forgotten is the short link; a cold
                landing on either gets ?ref=forgotten. */}
            <Route path="/forgotten-club" element={<ForgottenClubShortLinkRoute><ShellGate><SessionRoute slowNote><ForgottenClubPlayScreen /></SessionRoute></ShellGate></ForgottenClubShortLinkRoute>} />
            <Route path="/forgotten" element={<ForgottenClubShortLinkRoute />} />
            {/* Top 10 — one list a day, name the ten. Same identity tier and
                short-link rules: /top10 is the short link. */}
            <Route path="/top-10" element={<Top10ShortLinkRoute><ShellGate><SessionRoute><AtticGate game="ten"><Top10PlayScreen /></AtticGate></SessionRoute></ShellGate></Top10ShortLinkRoute>} />
            <Route path="/top10" element={<Top10ShortLinkRoute />} />
            {/* Arena (multi-user) is username-only playable; the screen onboards
                inline so a shared invite link never drops its lobby code. */}
            <Route path="/arena/:code" element={<ShellGate><AtticGate game="arena"><ArenaPlayScreen /></AtticGate></ShellGate>} />
            {/* THE WEEKEND ended 2026-11-27 (lighter plan). Every Weekend URL —
                the reel/bio short link, paid ?start=budget links, crew and
                receipt links — shows the closing line. */}
            <Route path="/weekend" element={<ModeEndedScreen mode="weekend" />} />
            <Route path="/weekend/*" element={<ModeEndedScreen mode="weekend" />} />
            <Route path="/draw" element={<AtticGate game="draw"><DrawScreen /></AtticGate>} />
            {/* THE DRAW share-link landing (Ticket I) — bare like
                /duel/:linkCode: no auth wall, no chrome, works logged-out.
                Unlike /s/d/ (nginx→Convex OG route), /s/r/ is an SPA route. */}
            <Route path="/s/r/:slug" element={<DrawShareLanding />} />
            {/* DEV-only mock harness (Ticket G3): LocalMockApi-driven, for
                visual QA of the c13-2 UI. Redirects home in prod builds. */}
            <Route path="/draw-harness" element={<DrawMockHarness />} />
            {/* DEV-only design-system kitchen sink (VerveQ ONE P1.8). Redirects home in prod. */}
            <Route path="/dev/kitchen-sink" element={<KitchenSink />} />
            {/* Public legal pages — no auth, no flag gate (launch/app-store
                requirements; must render regardless of rollout state). */}
            <Route path="/privacy" element={<PrivacyScreen />} />
            <Route path="/terms" element={<TermsScreen />} />
            {/* Static SEO layer — the page HTML is already in the document. */}
            <Route path="/games/*" element={<SeoRouteOutlet />} />
            <Route path="/football-quiz/*" element={<SeoRouteOutlet />} />
            <Route path="/who-played-for/*" element={<SeoRouteOutlet />} />
            <Route path="/career-path-quiz/*" element={<SeoRouteOutlet />} />
            {/* No page at the bare language address: its games page is the way in (nginx says the same). */}
            <Route path="/fr" element={<Navigate to="/fr/jeux/" replace />} />
            <Route path="/es" element={<Navigate to="/es/juegos/" replace />} />
            <Route path="/pt" element={<Navigate to="/pt/jogos/" replace />} />
            <Route path="/fr/*" element={<SeoRouteOutlet />} />
            <Route path="/es/*" element={<SeoRouteOutlet />} />
            <Route path="/pt/*" element={<SeoRouteOutlet />} />
            <Route path="/about/*" element={<SeoRouteOutlet />} />
            {/* The shell used to live under /v2 (until 2026-10). nginx 301s those
                URLs; this catches the ones that never reach nginx (an installed
                PWA's service worker serves the app shell from cache). */}
            <Route path="/v2" element={<DropV2Redirect />} />
            <Route path="/v2/*" element={<DropV2Redirect />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </AppFrame>
      </BrowserRouter>
    </AuthProvider>
  </ConvexAuthProvider>
  </AccountSwitchContext.Provider>
  );
};

const App = () => (
  <ErrorBoundary>
    <Suspense fallback={<LazyFallback />}>
      <AppRoutes />
    </Suspense>
  </ErrorBoundary>
);

export default App;
