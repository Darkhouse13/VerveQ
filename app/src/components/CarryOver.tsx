import { useCallback, useEffect, useRef, useState } from "react";
import { useConvexAuth, useMutation } from "convex/react";
import { useLocation } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import { track } from "@/lib/analytics";
import { deviceShape, hasCarryKey, showCarryKey, takeCarryKey } from "@/lib/carryOver";
import { handoffPlatform } from "@/lib/openInBrowser";

/** The key is good for half an hour: asked for again well before. */
const REFRESH_MS = 10 * 60 * 1000;
/** These hand the key in themselves, before they deal today's daily (hooks/useStreakLinkClaim). */
const CLAIMS_ITSELF = /^\/(whos-older|missing-letters|forgotten-club|top-10)\/?$/;

/** Both ends of leaving Instagram's browser by its own menu (lib/carryOver.ts). Renders nothing. */
export function CarryOver() {
  const [leaving] = useState(() => handoffPlatform() !== null);
  const [arrived] = useState(hasCarryKey);
  return leaving ? <KeepKeyInAddress /> : arrived ? <HandKeyIn /> : null;
}

function KeepKeyInAddress() {
  const { isAuthenticated } = useConvexAuth();
  const location = useLocation();
  const ask = useMutation(api.dailyStreakLinks.carryKey);
  const [key, setKey] = useState<string | null>(null);
  const asked = useRef(false);

  const refresh = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    ask({ device: deviceShape() })
      .then((res) => {
        // They went on in their own browser and came back here: this page's game is over there now.
        if (res.claimed && asked.current) return window.location.reload();
        asked.current = true;
        setKey(res.token);
      })
      .catch(() => setKey(null));
  }, [ask]);

  useEffect(() => {
    if (!isAuthenticated) return;
    refresh();
    const every = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(every);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isAuthenticated, refresh]);

  // Every step in the app writes a new address.
  useEffect(() => showCarryKey(key), [key, location]);
  return null;
}

function HandKeyIn() {
  const { isAuthenticated } = useConvexAuth();
  const { pathname } = useLocation();
  const claim = useMutation(api.dailyStreakLinks.claimTransfer);
  useEffect(() => {
    if (!isAuthenticated || CLAIMS_ITSELF.test(pathname)) return;
    const token = takeCarryKey();
    if (!token) return;
    claim({ token, device: deviceShape() })
      .then((res) => track("daily_streak_link_claimed", { via: "instagram_menu", ok: res.ok, ...(res.ok ? { carried: res.carried } : { reason: res.reason }) }))
      .catch((err) => console.error("Carrying over failed:", err));
  }, [isAuthenticated, pathname, claim]);
  return null;
}
