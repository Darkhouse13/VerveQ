/**
 * A streak link was opened (`?st=<token>`, docs/RETURN_LOOP.md part C): join
 * this browser's account to the player's other browsers so their daily streak
 * follows them here. Claimed once, then stripped from the address bar so a
 * copied URL never carries the token. The key that comes along when a player
 * leaves Instagram by its own menu (lib/carryOver.ts) is handed in here too.
 *
 * Returns whether the claim has settled: the screen waits for it before
 * dealing today's daily, so a browser joined to one that already finished it
 * is shown that result instead of a fresh board.
 */
import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { useTranslation } from "react-i18next";
import { notify } from "@/lib/notify";
import { track } from "@/lib/analytics";
import { deviceShape, hasCarryKey, takeCarryKey } from "@/lib/carryOver";
import { HANDOFF_REF, noteHandoffArrival } from "@/lib/openInBrowser";
import type { DailyGame } from "@/components/shell/play/whosOlder/WhosOlderRetention";
import { api } from "../../convex/_generated/api";

export function useStreakLinkClaim(game: DailyGame) {
  const { t } = useTranslation("play");
  const claim = useMutation(api.dailyStreakLinks.claimTransfer);
  const done = useRef(false);
  const [settled, setSettled] = useState(() => !new URLSearchParams(window.location.search).has("st") && !hasCarryKey());
  const arrival = useRef(false);
  // Came over from Instagram's in-app browser (lib/openInBrowser): count it
  // even when the streak claim fails, and let the result offer the install hint.
  useEffect(() => {
    if (arrival.current) return;
    arrival.current = true;
    if (noteHandoffArrival()) {
      track("open_in_browser_arrived", { game, with_streak: new URLSearchParams(window.location.search).has("st") });
    }
  }, [game]);
  useEffect(() => {
    if (done.current) return;
    const url = new URL(window.location.href);
    const st = url.searchParams.get("st");
    const carry = takeCarryKey();
    const token = st ?? carry;
    if (!token) {
      // The key was there when this screen came up and is gone: nothing to wait for.
      if (!settled) setSettled(true);
      return;
    }
    done.current = true;
    const viaMenu = !st;
    url.searchParams.delete("st");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
    void claim({ token, device: viaMenu ? deviceShape() : undefined })
      .then((res) => {
        track("daily_streak_link_claimed", {
          game,
          via: viaMenu ? "instagram_menu" : url.searchParams.get("ref") === HANDOFF_REF ? "open_in_browser" : "copied_link",
          ok: res.ok,
          ...(res.ok ? { accounts: res.accounts, already_linked: res.alreadyLinked, carried: res.carried } : { reason: res.reason }),
        });
        // They opened the page, not a link of ours: say so only when a game came along.
        if (viaMenu) {
          if (res.ok && res.carried) notify.success(t("dailyShare.carriedOn"));
          return;
        }
        if (res.ok && !res.alreadyLinked) notify.success(t("dailyShare.linkConnected"));
        else if (!res.ok && res.reason === "expired") notify.error(t("dailyShare.linkExpired"));
        else if (!res.ok && (res.reason === "used_up" || res.reason === "group_full")) notify.error(t("dailyShare.linkUsedUp"));
      })
      .catch((err) => console.error("Streak link failed:", err))
      .finally(() => setSettled(true));
  }, [claim, game, settled, t]);
  return settled;
}
