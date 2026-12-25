import { useTranslation } from "react-i18next";
import { HomeFront, type FrontAccount } from "@/components/shell/home/HomeFront";
import { useToday } from "@/hooks/useToday";
import { useAuth } from "@/contexts/AuthContext";
import { getTodayUTC, isWorldCupEditionActive } from "../../../convex/lib/daily";

/**
 * PLAY, the first tab: the home page (components/shell/home) for anyone with a
 * session. This screen only asks the server who is playing and how today went;
 * a result the server hasn't confirmed is absent, never guessed.
 *
 * Which game sits where lives in competeModeTiles.ts. Old /compete links land
 * here on `#more`.
 */

export default function ShellHomeScreen() {
  const { t } = useTranslation();
  const { user, hasUsername, accountState, isFullAccount } = useAuth();
  // Any server identity with a username, anonymous or full, is an onboarded
  // user. Tab-local guests have no server identity and never pass it.
  // Any server identity at all, a silently minted anonymous session included:
  // a reel visitor plays with no username, and their result must show here.
  const { today, run, dailySport } = useToday();

  // The header tells the truth about who you are: no session signs in, a
  // session without a username is a guest, a username opens the profile.
  const account: FrontAccount = hasUsername
    ? {
        kind: "named",
        name: user?.username || "Player",
        streak: run?.current ?? 0,
        full: isFullAccount === true,
      }
    : { kind: accountState === "loggedOut" ? "out" : accountState === "needsUsername" ? "guest" : "loading" };

  // Window shared with the backend's themed question pool (lib/daily.ts).
  const names = isWorldCupEditionActive(dailySport, getTodayUTC()) ? { daily: t("modes.daily.worldCupName") } : undefined;

  return <HomeFront account={account} today={today} names={names} dailySport={dailySport} run={run ?? undefined} />;
}
