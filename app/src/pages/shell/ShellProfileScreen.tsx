import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "convex/react";
import { Settings, Share2 } from "lucide-react";
import { notify } from "@/lib/notify";
import { NeoCard } from "@/components/neo/NeoCard";
import { NeoButton } from "@/components/neo/NeoButton";
import { NeoBadge } from "@/components/neo/NeoBadge";
import { ShellLayout } from "@/components/shell/ShellLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { IconButton } from "@/components/ui/icon-button";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

/**
 * Profile — name, games played, and (for a guest) the way to keep them.
 *
 * Trimmed on 2026-11-27 (the "lighter" plan, research/lighter-2026-11): the
 * ranked card, ELO activity, seasons, badges and the Labs (Learn, Forge) went
 * with the Ranks tab and the ranked modes. Ratings and badges stay in
 * the database; nothing here reads them any more.
 */

function monthYear(ts: number): string {
  return new Date(ts)
    .toLocaleDateString("en-US", { month: "short", year: "numeric" })
    .toUpperCase();
}

export default function ShellProfileScreen() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, username, isUsernameOnly } = useAuth();

  // The route guard (UsernameOnlyRoute) guarantees a server identity here.
  const userId = user && user._id !== "guest_tab" ? (user._id as Id<"users">) : undefined;
  const profile = useQuery(api.profile.get, userId ? { userId } : "skip");

  const guest = isUsernameOnly;
  const handle = username ?? user?.username ?? "";

  const settingsButton = (
    <IconButton
      variant="secondary"
      aria-label={t("settings.openLabel")}
      onClick={() => navigate(SHELL_ROUTES.settings)}
    >
      <Settings strokeWidth={2.5} />
    </IconButton>
  );

  if (profile === undefined) {
    return (
      <ShellLayout title={t("profile.title")} subtitle={t("profile.eyebrow")} headerRight={settingsButton}>
        <div role="status" aria-label={t("common.loading")} className="mx-auto flex w-full max-w-md flex-col gap-4">
          <Skeleton className="h-40 neo-border" />
          <Skeleton className="h-24 neo-border" />
        </div>
      </ShellLayout>
    );
  }

  const gamesPlayed = profile?.totalPlays ?? user?.totalGames ?? 0;

  return (
    <ShellLayout title={t("profile.title")} subtitle={t("profile.eyebrow")} headerRight={settingsButton}>
      <div className="mx-auto flex w-full max-w-md flex-col gap-4" data-testid="profile-screen">
        <NeoCard className="flex flex-col gap-3.5">
          <div className="flex items-center gap-4">
            <div className="neo-border neo-shadow rounded-lg bg-hot-pink text-hot-pink-foreground w-[72px] h-[72px] md:w-[84px] md:h-[84px] shrink-0 -rotate-3 flex items-center justify-center font-heading font-bold text-title-lg uppercase">
              {handle.slice(0, 2) || "?"}
            </div>
            <div className="min-w-0">
              <p className="font-heading font-bold text-title md:text-title-lg leading-none truncate">
                {handle}
              </p>
              <p className="font-mono text-eyebrow text-muted-foreground mt-1.5 uppercase">
                {profile
                  ? guest
                    ? t("profile.playingSince", { date: monthYear(profile.createdAt) })
                    : t("profile.memberSince", { date: monthYear(profile.createdAt) })
                  : ""}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {guest ? (
                  <NeoBadge color="yellow">{t("profile.usernameOnly")}</NeoBadge>
                ) : (
                  <NeoBadge color="muted">{t("profile.fullAccount")}</NeoBadge>
                )}
              </div>
            </div>
          </div>
          <div className="neo-border rounded-lg bg-card text-center px-3 py-3.5">
            <p className="font-mono text-eyebrow font-bold uppercase text-muted-foreground">
              {t("profile.stats.games")}
            </p>
            <p className="font-heading font-bold text-title mt-1.5" data-testid="profile-games-played">
              {String(gamesPlayed)}
            </p>
          </div>
          <NeoButton
            variant="secondary"
            size="sm"
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              notify.success(t("profile.shareCopied"));
            }}
          >
            <Share2 size={14} strokeWidth={2.5} /> {t("profile.share")}
          </NeoButton>
        </NeoCard>

        {guest && (
          <NeoCard className="flex flex-col gap-2.5" data-testid="profile-upgrade">
            <p className="font-heading font-bold text-title-sm leading-tight">{t("profile.upgradeTitle")}</p>
            <p className="text-meta text-muted-foreground">{t("profile.upgradeBody")}</p>
            <NeoButton size="sm" className="self-start" onClick={() => navigate(SHELL_ROUTES.upgrade)}>
              {t("profile.upgradeCta")}
            </NeoButton>
          </NeoCard>
        )}
      </div>
    </ShellLayout>
  );
}
