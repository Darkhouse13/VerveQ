/**
 * Profile: the streak, the last seven days and today's games, for anyone who
 * has played. A guest without a name sees theirs too (until 2026-12-25 the tab
 * sent them to a sign-up page), with the name and the account one tap away.
 * Whoever has no session yet has nothing to see here: the account choice.
 */
import { Navigate, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronRight, Flame, Settings } from "lucide-react";
import { ShellLayout } from "@/components/shell/ShellLayout";
import { InkLoader } from "@/components/shell/InkLoader";
import { CatFace } from "@/components/shell/home/CatFace";
import { GAME_PICTURE, MORE, SHELF, winner } from "@/components/shell/home/frontGames";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { useAuth } from "@/contexts/AuthContext";
import { useToday } from "@/hooks/useToday";
import { accountChoiceUrl } from "@/lib/accountUrls";
import { FOR_ANSWERS } from "@/lib/cameForAnswers";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { cn } from "@/lib/utils";

/** The daily games: the shelf and Daily Survival. */
const TODAY = [...SHELF, ...MORE.filter((g) => g.key === "dailySurvival")];

export default function ShellProfileScreen() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation("shell");
  const { username, accountState, isFullAccount } = useAuth();
  const { today, run, dailySport } = useToday();

  if (accountState === "loading") return <InkLoader />;
  if (accountState === "loggedOut") return <Navigate to={accountChoiceUrl(SHELL_ROUTES.profile)} replace />;

  const named = accountState !== "needsUsername";
  const back = encodeURIComponent(SHELL_ROUTES.profile);
  // The seven days end today; the server counts them in UTC.
  const letter = new Intl.DateTimeFormat(i18n.language, { weekday: "narrow", timeZone: "UTC" });
  const days = (run?.week ?? Array(7).fill(false)).map((played, i) => ({ played, letter: letter.format(Date.now() - (6 - i) * 86_400_000) }));

  return (
    <ShellLayout
      title={named ? (username ?? "") : t("home.guestChip")}
      subtitle={isFullAccount ? undefined : t("profile.thisPhone")}
      headerRight={
        <IconButton variant="secondary" aria-label={t("settings.openLabel")} onClick={() => navigate(SHELL_ROUTES.settings)}>
          <Settings strokeWidth={2.5} />
        </IconButton>
      }
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-4" data-testid="profile-screen">
        <Card padding="lg" data-testid="profile-streak">
          <div className="flex items-center gap-4">
            <Flame size={44} aria-hidden="true" className={run && run.current > 0 ? "fill-orange text-orange" : "text-muted-foreground"} />
            <div className="min-w-0">
              <p className="font-heading text-title font-bold leading-tight">{t("profile.streak", { count: run?.current ?? 0 })}</p>
              <p className="text-body-sm text-muted-foreground">
                {!run ? "\u00a0" : run.playedToday ? t("profile.safeToday") : run.current > 0 ? t("profile.playToKeep") : t("profile.playToStart")}
              </p>
            </div>
          </div>
          <ol className="mt-4 grid grid-cols-7 gap-1.5" aria-label={t("profile.week")}>
            {days.map((d, i) => (
              <li key={i} className="flex flex-col items-center gap-1 text-meta text-muted-foreground">
                <span className={cn("grid h-9 w-9 place-items-center rounded-full border-2 border-border", d.played && "border-transparent bg-lime text-ink")}>
                  {d.played && <Check size={18} strokeWidth={3.5} role="img" aria-label={t("profile.played")} />}
                </span>
                {d.letter}
              </li>
            ))}
          </ol>
          {run && run.daysPlayed > 0 && (
            <p className="mt-4 text-center text-body-sm text-muted-foreground" data-testid="profile-days">
              {t("profile.best", { count: run.best })} · {t("profile.days", { count: run.daysPlayed })}
            </p>
          )}
        </Card>

        {!isFullAccount && (
          <Card padding="lg" data-testid="profile-upgrade">
            <p className="font-heading text-body font-bold">{t("profile.upgradeTitle")}</p>
            <p className="mt-1 text-body-sm text-muted-foreground">{t("profile.upgradeBody")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => navigate(named ? `${SHELL_ROUTES.upgrade}?next=${back}` : `/?mode=signup&next=${back}`)}>
                {t("profile.upgradeCta")}
              </Button>
              {!named && (
                <Button size="sm" variant="secondary" onClick={() => navigate(`${SHELL_ROUTES.welcome}?next=${back}`)} data-testid="profile-pick-name">
                  {t("profile.pickName")}
                </Button>
              )}
            </div>
          </Card>
        )}

        <section aria-labelledby="profile-today">
          <h2 id="profile-today" className="mb-2 font-heading text-body font-bold">
            {t("front.today")}
          </h2>
          <ul className="flex flex-col gap-2">
            {TODAY.map((g) => {
              const state = today[g.key];
              const done = state?.state === "done";
              const won = winner(state);
              return (
                <li key={g.key}>
                  <Card
                    interactive
                    padding="none"
                    className="flex items-center gap-3 p-2 pr-3"
                    onClick={() => navigate(g.to(g.key === "daily" ? dailySport : "football"), done ? { state: FOR_ANSWERS } : undefined)}
                    data-testid={`profile-game-${g.key}`}
                  >
                    <img src={GAME_PICTURE[g.key]} alt="" width={48} height={48} className="h-12 w-12 rounded-md object-cover" />
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block font-heading text-body-sm font-bold">{t(`modes.${g.key}.name`)}</span>
                      <span className="block text-meta text-muted-foreground">
                        {done
                          ? state.score !== undefined && state.total
                            ? t("profile.scored", { score: state.score, total: state.total })
                            : t("profile.played")
                          : state?.state === "active"
                            ? t("front.resume")
                            : t("profile.open")}
                      </span>
                    </span>
                    {won === "cat" ? (
                      <CatFace size={24} />
                    ) : done ? (
                      <Check size={20} strokeWidth={3} className="shrink-0 text-lime" aria-hidden="true" />
                    ) : (
                      <ChevronRight size={20} className="shrink-0" aria-hidden="true" />
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </ShellLayout>
  );
}
