import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Share2, Copy, Flame } from "lucide-react";
import { notify } from "@/lib/notify";
import { ResultScreen } from "@/components/shell/play/result/ResultScreen";
import { HeroPill, ResultHero } from "@/components/shell/play/result/ResultHero";
import { ResultActions } from "@/components/shell/play/result/ResultActions";
import type {
  DrawLeaderboardEntry,
  DrawRarity,
  DrawRunView,
  DrawStreak,
} from "@/lib/drawApi/types";
import { buildIdentity, buildShareText, buildTrail, outcomeLabel, rarityLine } from "./share";
import type { ShareCardData } from "./share";
import { useDrawT } from "./drawI18n";
import { shortName } from "./words";

interface ResultStageProps {
  view: DrawRunView;
  rarity: DrawRarity | null;
  streak: DrawStreak | null;
  leaderboard: DrawLeaderboardEntry[];
  nextBoardAt: number | null;
  shareUrl: string;
  /** "Next today" — the screen's way on (there is no second board today). */
  next?: ReactNode;
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

/**
 * The result, on the screen every game ends on: points, one square per
 * opponent played, the days in a row, one lime action, then the next game of
 * the day. Below: today's 18 players and today's best.
 */
export function ResultStage({ view, rarity, streak, leaderboard, nextBoardAt, shareUrl, next }: ResultStageProps) {
  const t = useDrawT();
  const outcome = view.outcome ?? "banked";
  const trail = buildTrail(view.rounds, outcome);
  const identity = useMemo(() => buildIdentity(view.rounds), [view.rounds]);
  const shareData: ShareCardData = {
    boardNumber: view.boardNumber,
    outcome,
    trail,
    identity,
    score: view.finalScore ?? 0,
    url: shareUrl,
    rarity,
  };
  // F6 — one gate, shared with the share card and the share text.
  const rarityText = rarityLine(rarity, t);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (nextBoardAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [nextBoardAt]);

  // navigator.share is called straight from the tap (no await before it):
  // iOS drops the sheet when an await sits between the tap and the call.
  const handleShare = async () => {
    const text = buildShareText(shareData, t);
    try {
      if (navigator.share) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        notify.success(t("result.copied"));
      }
    } catch {
      /* user cancelled */
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText(shareData, t));
      notify.success(t("result.copied"));
    } catch {
      notify.error(t("result.copyFailed"));
    }
  };

  const squadIds = new Set(view.squad.map((c) => c.id));
  const cleared = view.rounds.filter((r) => r.cleared).length;
  const score = Math.round(view.finalScore ?? 0).toLocaleString("en-US");

  return (
      <ResultScreen
        testId="draw-result-stage"
        hero={
          <ResultHero
            eyebrow={`${outcomeLabel(outcome, t)} · ${t("title")} #${view.boardNumber}`}
            score={score}
            caption={t("result.points")}
            squares={view.rounds.map((r) => r.cleared)}
            squaresLabel={t("result.squares", { cleared })}
            breaks={[]}
            testId="draw-final-score"
          >
            {rarityText && (
              <HeroPill testId="draw-rarity-line">{rarityText}</HeroPill>
            )}
          </ResultHero>
        }
        status={
          <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-body-sm text-muted-foreground tabular-nums">
            <span className="inline-flex items-center gap-1 font-bold text-foreground">
              <Flame size={14} strokeWidth={3} aria-hidden="true" />
              {t("result.streak", { count: streak?.current ?? 0 })}
            </span>
            {nextBoardAt !== null && (
              <span data-testid="draw-countdown">
                {t("result.nextBoard", { time: formatCountdown(nextBoardAt - now) })}
              </span>
            )}
          </p>
        }
        actions={
          <ResultActions
            primary={{
              label: t("result.share"),
              icon: <Share2 size={18} aria-hidden="true" />,
              onClick: () => void handleShare(),
              testId: "draw-share-btn",
            }}
            next={next}
            secondary={[
              {
                label: t("result.copy"),
                icon: <Copy size={18} aria-hidden="true" />,
                onClick: () => void handleCopy(),
                testId: "draw-copy-btn",
              },
            ]}
          />
        }
        details={
          <>
            {view.fullBoard && (
              <section className="flex flex-col gap-2" data-testid="draw-board-reveal">
                <h2 className="text-title-sm font-bold">{t("result.fullBoard")}</h2>
                <p className="text-body-sm">{t("result.fullBoardHelp")}</p>
                <div className="dr-board">
                  {view.fullBoard.map((row, r) => (
                    <div key={r}>
                      {row.map((card) => (
                        <p
                          key={card.id}
                          className="dr-cell"
                          data-mine={squadIds.has(card.id) ? "" : undefined}
                          title={card.name}
                          data-testid={`draw-reveal-card-${card.id}`}
                        >
                          <b>{shortName(card.name)}</b>
                          <span>{card.rating}</span>
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {leaderboard.length > 0 && (
              <section className="flex flex-col gap-2" data-testid="draw-leaderboard">
                <h2 className="text-title-sm font-bold">{t("result.leaderboard")}</h2>
                <ol className="dr-opps">
                  {leaderboard.map((entry) => (
                    <li key={`${entry.rank}-${entry.name}`} data-next={entry.isYou ? "" : undefined}>
                      <i>{entry.rank}</i>
                      <span>
                        <b>{entry.name}</b>
                        {outcomeLabel(entry.outcome, t)}
                      </span>
                      <strong>{Math.round(entry.score).toLocaleString("en-US")}</strong>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        }
      />
  );
}
