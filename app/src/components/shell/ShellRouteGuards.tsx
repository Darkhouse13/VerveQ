/**
 * Route gating for the low-friction onboarding model on the v2 shell.
 *
 * These guards reflect the SERVER's eligibility rules (convex/lib/authz.ts) so
 * the FE shows the same gates the backend enforces — never a client guess:
 *
 *  - {@link SessionRoute}: the solo/casual set (Daily, Daily Survival, Blitz,
 *    Higher-Lower, VerveGrid, Learn). ANY server identity passes, and a cold
 *    visitor gets one minted silently — no account screen before play. These
 *    surfaces key every write on `userId` and read no username, so this guard
 *    is exactly as strict as their handlers (`lib/authz.assertSessionUser`).
 *  - {@link UsernameOnlyRoute}: the SOCIAL set — surfaces where other humans
 *    see a name (Profile, Duels, Arena, Rivals, Crews). Anyone with a
 *    username — anonymous OR full — may pass. Visitors without one land on the
 *    ACCOUNT CHOOSER (sign in / create account / play as guest), preserving
 *    where they were headed via `?next=`. The bare username ask is reserved
 *    for the guest choice and invite flows (Arena codes, duel links).
 *  - {@link FullAccountRoute}: the ranked / full-account set (ranked Quiz &
 *    Survival, official Daily, live-ranked). Only non-anonymous accounts with a
 *    username pass. Anonymous + username users get a clean "create a full
 *    account" upgrade CTA (mirroring the server's rejection); visitors with no
 *    username are routed through onboarding first.
 *
 * Both render INSIDE `ShellGate`.
 */
import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { accountChoiceUrl } from "@/lib/accountUrls";
import { importWithReload } from "@/lib/lazyWithRetry";
import { ANONYMOUS_FIRST_ENABLED } from "@/lib/flags";
import { mayHaveSession } from "@/lib/guestPermit";
import { isDailyPath } from "@/lib/dailyPaths";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { useAuth } from "@/contexts/AuthContext";
import { useOnline } from "@/hooks/useOnline";
import { InkLoader } from "@/components/shell/InkLoader";

const FullAccountGate = lazy(() => importWithReload(() => import("./FullAccountGate")));

function ShellLoader({ slowNote }: { slowNote?: boolean }) {
  return <InkLoader slowNote={slowNote} />;
}

function currentTarget(pathname: string, search: string): string {
  return `${pathname}${search}`;
}

/**
 * Rung 1 — ANY server identity, minted silently if the visitor has none.
 *
 * The happy path renders no account UI at all: a cold visitor lands on the
 * mode, an anonymous session is minted underneath them, and the children mount
 * the moment `users.me` resolves. The only thing shown in between is the same
 * spinner a returning user already sees while auth settles, because the mint
 * is a network round trip and the children would otherwise fire their
 * `startSession` mutation unauthenticated.
 *
 * Failure is never a dead end: if minting is refused (the IP permit gate) the
 * visitor falls through to the ACCOUNT CHOOSER with `?next=` intact, which is
 * exactly where {@link UsernameOnlyRoute} would have sent them anyway.
 *
 * Behind {@link ANONYMOUS_FIRST_ENABLED}. With the flag OFF this guard IS
 * `UsernameOnlyRoute` — same gate, same redirect — so the routes below can be
 * switched over in one commit and shipped to a backend that has not been
 * deployed yet (see flags.ts for why that window exists).
 *
 * `slowNote`: say so when the server takes long to answer.
 */
export function SessionRoute({ children, slowNote }: { children: ReactNode; slowNote?: boolean }) {
  const { accountState, hasUsername, ensureSession } = useAuth();
  const location = useLocation();
  const [mintFailed, setMintFailed] = useState(false);
  const online = useOnline();
  // One mint attempt per mount. Not state: flipping it must not re-render, and
  // it has to be readable synchronously by the effect that guards on it.
  const attemptedRef = useRef(false);

  // A browser that holds no token is logged out, whatever the server is about
  // to say: sign the guest in now instead of a round trip later.
  const [newHere] = useState(() => !mayHaveSession());
  const shouldMint =
    ANONYMOUS_FIRST_ENABLED && !mintFailed && (accountState === "loggedOut" || (newHere && accountState === "loading"));

  useEffect(() => {
    // Without a connection nobody can be signed in: wait for it here (OfflineNote says so).
    if (!shouldMint || !online || attemptedRef.current) return;
    attemptedRef.current = true;
    let cancelled = false;
    void ensureSession().then((ok) => {
      if (ok || cancelled) return;
      if (navigator.onLine === false) attemptedRef.current = false;
      else setMintFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [shouldMint, online, ensureSession]);

  const next = currentTarget(location.pathname, location.search);

  if (!ANONYMOUS_FIRST_ENABLED) {
    if (accountState === "loading") return <ShellLoader slowNote={slowNote} />;
    if (hasUsername) return <>{children}</>;
    return <Navigate to={accountChoiceUrl(next)} replace />;
  }

  if (accountState === "loading") return <ShellLoader slowNote={slowNote} />;
  // Any identity at all clears this gate — needsUsername (freshly minted
  // anonymous) included. That IS the point of the tier.
  if (accountState !== "loggedOut") return <>{children}</>;
  if (mintFailed) return <Navigate to={accountChoiceUrl(next)} replace />;
  return <ShellLoader slowNote={slowNote} />;
}

/**
 * On a daily's own address, a browser without a token is a guest to sign in:
 * done from the top of the app, so it runs while the game and its texts load.
 * SessionRoute then finds it done, or under way (`ensureSession` runs once).
 */
export function EarlyGuest() {
  const { ensureSession } = useAuth();
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !ANONYMOUS_FIRST_ENABLED || !isDailyPath(window.location.pathname) || mayHaveSession()) return;
    asked.current = true;
    void ensureSession();
  }, [ensureSession]);
  return null;
}

/** Casual/social modes: any user WITH a username (anonymous or full). */
export function UsernameOnlyRoute({ children }: { children: ReactNode }) {
  const { accountState, hasUsername } = useAuth();
  const location = useLocation();

  if (accountState === "loading") return <ShellLoader />;
  if (hasUsername) return <>{children}</>;

  const next = currentTarget(location.pathname, location.search);
  // A room needs one thing: a name the others can read. Straight to it.
  const to = location.pathname.startsWith(SHELL_ROUTES.arena) ? `${SHELL_ROUTES.welcome}?next=${encodeURIComponent(next)}` : accountChoiceUrl(next);
  return <Navigate to={to} replace />;
}

/** Ranked/full-account modes: only non-anonymous accounts with a username. */
export function FullAccountRoute({ children }: { children: ReactNode }) {
  const { accountState, isFullAccount } = useAuth();
  const location = useLocation();

  if (accountState === "loading") return <ShellLoader />;
  if (isFullAccount) return <>{children}</>;

  const next = currentTarget(location.pathname, location.search);
  return (
    <Suspense fallback={<ShellLoader />}>
      <FullAccountGate next={next} state={accountState} />
    </Suspense>
  );
}
