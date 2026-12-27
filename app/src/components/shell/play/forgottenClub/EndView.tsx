/**
 * The end of a day: the team photo with the title won, then what the other
 * dailies show under a result (streak or standing, share, next today, the
 * answers, challenges), built from the same pieces.
 */
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useConvex } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import { CalendarDays, Share2 } from "lucide-react";
import { ResultDetails } from "@/components/shell/play/result/ResultScreen";
import { NextTodayCard, ResultActions } from "@/components/shell/play/result/ResultActions";
import { NameAskCard } from "@/components/shell/play/result/NameAskCard";
import type { NextToday } from "@/components/shell/play/result/nextToday";
import {
  ChallengeResults,
  HeadToHead,
  StreakBlock,
  type ChallengeInfo,
} from "@/components/shell/play/whosOlder/WhosOlderRetention";
import { FollowLink, ShareSheet, StoryLink, StreakHandoff, type ShareHandle } from "@/components/shell/play/whosOlder/DailyShare";
import { InstallPrompt } from "@/components/InstallPrompt";
import { markGameFinished } from "@/lib/installPrompt";
import { useUtcMidnightCountdown } from "@/hooks/useUtcMidnightCountdown";
import { cameThroughHandoff } from "@/lib/openInBrowser";
import { track } from "@/lib/analytics";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { useEndAsk } from "@/lib/endAsk";
import { cameForAnswers } from "@/lib/cameForAnswers";
import { isInstagramInAppBrowser, isInstagramVisitor, visibleStandingPct } from "@/lib/dailyShare";
import type { SessionView } from "./types";
import { useRankName } from "./useRankName";

/** Last week's days with every club, made at night (seo/pages/dailies.mjs). */
const ANSWERS_PAGE: Record<string, string> = {
  en: "/games/forgotten-club/",
  fr: "/fr/jeux/club-oublie/",
  es: "/es/juegos/club-olvidado/",
  pt: "/pt/jogos/clube-esquecido/",
};

export function EndView({
  view,
  photo,
  card,
  past,
  today,
  challenge,
  verdict,
  next,
  onNext,
  onPlayToday,
  onShare,
  makeLink,
}: {
  view: SessionView;
  /** Data URL of the team photo. */
  photo: string;
  /** The share picture, once it is drawn; null if it could not be. */
  card: Blob | null;
  /** Not today's edition: a challenge from an earlier day, or midnight passed. */
  past: boolean;
  today:
    | {
        edition: number;
        daily: { status: string } | null;
        standing: { finishers: number; below: number } | null;
        tomorrow: number | null;
        week: { you: number; cat: number } | null;
        streak: ComponentProps<typeof StreakBlock>["run"] | null;
        missed: Array<{ dateKey: string; edition: number }>;
        challenges: ComponentProps<typeof ChallengeResults>["challenges"];
      }
    | undefined;
  challenge: ChallengeInfo | null;
  verdict: "won" | "lost" | "tie" | null;
  next: NextToday;
  onNext: () => void;
  onPlayToday: () => void;
  onShare: () => void;
  makeLink: () => Promise<string>;
}) {
  const { t, i18n } = useTranslation("play");
  const shareRef = useRef<ShareHandle>(null);
  useEffect(() => markGameFinished(), []);
  const rank = useRankName(view.score);
  // Fresh when the page opens, then left alone: others play on all day.
  const convex = useConvex();
  const [shares, setShares] = useState<Array<number | null>>([]);
  useEffect(() => {
    let gone = false;
    void convex.query(api.forgottenClub.answerShares, { sessionId: view.sessionId }).then(
      (now) => !gone && setShares(now),
      () => undefined, // the shares each answer came back with stay up
    );
    return () => {
      gone = true;
    };
  }, [convex, view.sessionId]);
  const lost = view.history.filter((r) => r.pts === 0).length;
  const kept = view.history.length - lost;
  const tale =
    lost === 0
      ? t("forgottenClub.taleAll")
      : kept === 0
        ? t("forgottenClub.taleNone")
        : t("forgottenClub.taleSome", { kept, count: lost });
  const standingPct = past ? null : visibleStandingPct(today?.standing);
  const streak = !past && today?.streak?.playedToday ? today.streak : null;
  const total = view.maxScore;
  const ask = useEndAsk({
    ready: today != null && (past || !!today.streak?.playedToday),
    streak: streak != null,
    past,
    more: next.kind === "game",
    game: "forgotten",
    day: today?.streak?.current ?? null,
  });
  const share = {
    label: t("dailyShare.challengeCta"),
    icon: <Share2 size={18} aria-hidden="true" />,
    onClick: () => {
      if (!past && ask !== "handoff") track("end_primary_tapped", { game: "forgotten", kind: "challenge" });
      onShare();
      shareRef.current?.share();
    },
    testId: "forgotten-club-challenge-share",
  };

  let status: ReactNode = null;
  if (streak) status = <StreakBlock game="forgotten" run={streak} tomorrow={today?.tomorrow} />;
  else if (!past) status = <NextIn />;

  // Tapped "See your answers": they come before the buttons.
  const first = cameForAnswers();
  const answers = (
    <ResultDetails summary={t("result.answers")}>
      <ol className="fc-answers" data-testid="forgotten-club-answers">
        {view.history.map((r, i) => (
          <li key={i} className="text-body-sm">
            <p className="flex items-baseline justify-between gap-3">
              <span className="font-heading font-bold">{[r.first, r.last].filter(Boolean).join(" ")}</span>
              <span className="shrink-0 font-mono text-meta">
                {r.club ? `${r.club.name} · ${r.pts}` : t("forgottenClub.theCat")}
              </span>
            </p>
            {r.club && (shares[i] ?? r.share) !== null && (
              <p className="mt-1 text-meta text-muted-foreground">{t("forgottenClub.shareShort", { pct: shares[i] ?? r.share })}</p>
            )}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-meta text-muted-foreground">
        <a className="underline" href={ANSWERS_PAGE[(i18n.language ?? "en").slice(0, 2)] ?? ANSWERS_PAGE.en} data-testid="forgotten-club-all-answers">
          {t(past ? "forgottenClub.allOut" : "forgottenClub.allTomorrow")}
        </a>
      </p>
    </ResultDetails>
  );

  return (
    <main className="fc-view fc-end" data-testid="forgotten-club-result">
      <div className="fc-photo fc-paper" data-testid="forgotten-club-photo">
        {photo && <img src={photo} alt={t("forgottenClub.photoAlt", { rank, score: view.score, total })} />}
        <div className="fc-cap">
          <div className="min-w-0">
            <h1
              className="fc-big fc-rank"
              style={{ ["--fc-n" as string]: Math.max(...rank.split(/\s/).map((w) => w.length)) }}
              data-testid="forgotten-club-rank"
            >
              {rank}
            </h1>
            <p className="fc-tale">{tale}</p>
          </div>
          <b className="fc-big fc-score" data-testid="forgotten-club-score">
            {view.score}/{total}
          </b>
        </div>
      </div>
      <div className="fc-rest">
        {challenge && verdict && (
          <HeadToHead game="forgotten" challenge={challenge} myScore={view.score} verdict={verdict} />
        )}
        {/* Straight under the photo: a small phone inside Instagram has no room for both. */}
        {ask === "handoff" && streak && <StreakHandoff game="forgotten" streak={streak.current} lead />}
        {status && (
          <div className="fc-status">
            {standingPct != null && today?.standing && (
              <p className="text-center text-body-sm font-bold" data-testid="forgotten-club-standing">
                {t("forgottenClub.standing", { pct: standingPct, count: today.standing.finishers })}
              </p>
            )}
            {status}
            {/* One day is not a match yet: from the second one on. */}
            {!past && today?.week && today.week.you + today.week.cat > 1 && (
              <p className="pt-1 text-center text-body-sm font-bold" data-testid="forgotten-club-week">
                {t("forgottenClub.week", today.week)}
              </p>
            )}
          </div>
        )}
        {first && answers}
        <ResultActions
          asked={ask === "handoff"}
          primary={
            past
              ? {
                  label: today?.daily?.status === "completed" ? t("forgottenClub.backToDaily") : t("forgottenClub.playToday", { n: today?.edition ?? "" }),
                  icon: <CalendarDays size={18} aria-hidden="true" />,
                  onClick: onPlayToday,
                  testId: "forgotten-club-play-today",
                }
              : share
          }
          next={past ? undefined : <NextTodayCard target={next} testId="forgotten-club-next-today" onFollow={onNext} />}
          secondary={past && view.kind === "daily" ? [share] : []}
        />
        {today && today.missed.length > 0 && <MissedDays days={today.missed} />}
        <NameAskCard />
        {streak && ask !== "handoff" && isInstagramInAppBrowser() && <StreakHandoff game="forgotten" streak={streak.current} />}
        {streak && !isInstagramInAppBrowser() && cameThroughHandoff() && <InstallPrompt placement="result" />}
        {!past && today && <ChallengeResults game="forgotten" challenges={today.challenges} />}
        {!first && answers}
        {!past && (
          <div className="flex flex-wrap justify-center">
            <StoryLink game="forgotten" onOpen={() => shareRef.current?.open()} />
            {isInstagramVisitor() && <FollowLink game="forgotten" />}
          </div>
        )}
      </div>
      {view.kind === "daily" && (
        <ShareSheet
          ref={shareRef}
          game="forgotten"
          makeLink={makeLink}
          picture={{ blob: card, row: view.history.map((r) => (r.pts > 0 ? r.pts : "🐈‍⬛")).join(" ") }}
          result={{
            edition: view.edition,
            score: view.score,
            total,
            history: view.history.map((r) => ({ correct: r.pts > 0 })),
            standingPct,
            streak: streak?.current ?? null,
          }}
        />
      )}
    </main>
  );
}

/** The last days not played yet, three at most: one quiet line, no count of what was lost. */
function MissedDays({ days }: { days: Array<{ dateKey: string; edition: number }> }) {
  const { t } = useTranslation("play");
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-1 text-body-sm" data-testid="forgotten-club-missed">
      {t("forgottenClub.missed")}
      {days.slice(0, 3).map((d) => (
        <a
          key={d.dateKey}
          href={`${SHELL_ROUTES.forgottenClubPlay}?day=${d.dateKey}`}
          aria-label={t("forgottenClub.playEdition", { n: d.edition })}
          onClick={() => track("forgotten_club_missed_day_clicked", { edition: d.edition })}
          className="inline-flex min-h-11 min-w-11 items-center justify-center font-bold underline underline-offset-4"
        >
          #{d.edition}
        </a>
      ))}
    </p>
  );
}

function NextIn() {
  const { t } = useTranslation("play");
  const time = useUtcMidnightCountdown();
  return <p className="text-center text-body-sm text-muted-foreground">{t("forgottenClub.nextIn", { time })}</p>;
}
