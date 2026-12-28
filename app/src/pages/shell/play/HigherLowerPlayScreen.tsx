/**
 * Higher or Lower (solo) on the v2 shell — a PRESENTATION-ONLY reskin of the
 * former v1 `HigherLowerScreen` into the centered-column "prototype layout".
 *
 * The game loop is a faithful port: every decision stays server-authoritative
 * and UNCHANGED — `higherLower.startSession / makeGuess / penalizeTabSwitch`.
 * The stat pool, comparison, scoring, streak, and the pool-exhausted end state
 * all behave exactly as on the live screen. Only the layout changes: the binary
 * call (Higher / Lower) and the two player cards own the answering column;
 * score + streak move to the ambient rail (the allowlisted ambient fields),
 * content-blind by contract. Football only, matching the live mode.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useConvex, useMutation } from "convex/react";
import { keepRun, liveRun } from "@/lib/liveRun";
import { useTranslation } from "react-i18next";
import { notify } from "@/lib/notify";
import { Check, RotateCcw, Share2, Star, TrendingDown, TrendingUp, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PlayStage } from "@/components/shell/play/PlayStage";
import { HighView } from "@/components/shell/play/attic/HighView";
import { StageScore } from "@/components/shell/play/StageParts";
import { RevealedAnswer, VerdictBadge, VerdictSlot } from "@/components/shell/play/StageSignals";
import { ResultScreen } from "@/components/shell/play/result/ResultScreen";
import { HeroPill, ResultHero } from "@/components/shell/play/result/ResultHero";
import { withBest } from "@/components/shell/play/result/withBest";
import { NextTodayFor } from "@/components/shell/play/result/NextTodayFor";
import { ResultActions } from "@/components/shell/play/result/ResultActions";
import { firstThing } from "@/components/shell/play/result/firstThing";
import { MetricsPanel } from "@/components/shell/play/ambient";
import { buildHigherLowerSharePayload, shareResult } from "@/lib/gameShare";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { cn } from "@/lib/utils";
import { parseDifficulty, type Difficulty } from "@/lib/difficulty";
import { TierControl } from "@/components/shell/play/TierControl";
import { useAuth } from "@/contexts/AuthContext";
import {
  startRun,
  noteQuestionAnswered,
  completeRun,
  abandonRun,
  resumeRun,
} from "@/lib/gameAnalytics";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";

// Fallback human-readable stat key labels (ported verbatim from the live
// screen). Used as i18n defaultValues so a missing translation still renders.
const STAT_LABEL_FALLBACKS: Record<string, string> = {
  goalsFor: "Goals Scored",
  goalsAgainst: "Goals Conceded",
  goals: "Goals",
  cleanSheets: "Clean Sheets",
  assists: "Assists",
  appearances: "Appearances",
  minutes: "Minutes Played",
  cardsYellow: "Yellow Cards",
  yellowCards: "Yellow Cards",
  redCards: "Red Cards",
  wins: "Wins",
  losses: "Losses",
  draws: "Draws",
  points: "Points",
};

const SUPPORTED_HIGHER_LOWER_SPORTS = new Set(["football"]);
const START_SESSION_TIMEOUT_MS = 8000;

/** What a player did in these counts the qualifying rounds too, which UEFA's own lists leave out. */
const WITH_QUALIFYING = new Set(["league:fb_2", "league:fb_3", "league:fb_848"]);
// International tournaments use a single year; domestic leagues span two years.
const SINGLE_YEAR_CONTEXTS = new Set(["league:fb_1", "league:fb_4", "league:fb_9", "league:fb_15"]);

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      window.setTimeout(() => {
        reject(new Error("Higher or Lower startup timed out"));
      }, timeoutMs);
    }),
  ]);
}

export default function HigherLowerPlayScreen() {
  const { t } = useTranslation("play");

  // Human-readable stat label, translated. Falls back to the verbatim English
  // label (or a de-camelCased key) so an untranslated stat still renders.
  const formatStatKey = useCallback(
    (key: string): string => {
      const fallback =
        STAT_LABEL_FALLBACKS[key] ||
        key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase());
      return t(`higherLower.stats.${key}`, { defaultValue: fallback });
    },
    [t],
  );

  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sport = params.get("sport") || "football";
  const isSupportedSport = SUPPORTED_HIGHER_LOWER_SPORTS.has(sport);
  // Tier lives in the URL; a direct deep link (no param) falls back to easy.
  // The in-screen TierControl writes here, and the start effect keys on it, so
  // the URL stays the one place the run's tier is decided.
  const difficulty = parseDifficulty(params.get("difficulty"));

  const pickTier = useCallback(
    (tier: Difficulty) => {
      const nextParams = new URLSearchParams(params);
      nextParams.set("difficulty", tier);
      // replace: Back should leave the mode, not walk the player through every
      // tier they auditioned.
      setParams(nextParams, { replace: true });
    },
    [params, setParams],
  );

  const convex = useConvex();
  const startSessionMut = useMutation(api.higherLower.startSession);
  const makeGuessMut = useMutation(api.higherLower.makeGuess);

  const { accountState } = useAuth();

  const [sessionId, setSessionId] = useState<Id<"higherLowerSessions"> | null>(null);
  const [loading, setLoading] = useState(true);
  const [statKey, setStatKey] = useState("");
  const [context, setContext] = useState("");
  const [contextLabel, setContextLabel] = useState("");
  const [entityType, setEntityType] = useState("");
  const [season, setSeason] = useState<number | undefined>();

  // Player A (value shown) / Player B (value hidden until guess).
  const [playerAName, setPlayerAName] = useState("");
  const [playerAValue, setPlayerAValue] = useState(0);
  const [playerAPhoto, setPlayerAPhoto] = useState<string | undefined>();
  const [playerBName, setPlayerBName] = useState("");
  const [playerBPhoto, setPlayerBPhoto] = useState<string | undefined>();

  const [score, setScore] = useState(0);
  /** The best before this run, once it is over. */
  const [best, setBest] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [feedback, setFeedback] = useState<{ correct: boolean; value: number } | null>(null);
  const [endReason, setEndReason] = useState<string | null>(null);
  const [animating, setAnimating] = useState(false);
  const [pendingGuess, setPendingGuess] = useState<"higher" | "lower" | null>(null);
  const guessInFlight = useRef(false);
  const [shakeB, setShakeB] = useState(false);
  const [slideIn, setSlideIn] = useState(false);
  // The KIND only — never the rendered copy. Holding translated strings here
  // would put `t` in startGame's closure, and a locale switch would then re-run
  // the auto-start effect (see below); it would also freeze this text in the
  // language that was active when the failure happened.
  const [startupState, setStartupState] = useState<
    "unsupported" | "start_failed" | null
  >(null);

  // Read through a ref, NOT as a startGame dependency: startGame is its own
  // useEffect's only dep, so adding accountState there would mint a fresh
  // server session every time auth settled — inventing games nobody started.
  const accountStateRef = useRef(accountState);
  accountStateRef.current = accountState;

  const startGame = useCallback(async () => {
    if (!isSupportedSport) {
      setStartupState("unsupported");
      setLoading(false);
      return;
    }

    setLoading(true);
    setStartupState(null);
    try {
      const result = await withTimeout(
        startSessionMut({ sport, difficulty }),
        START_SESSION_TIMEOUT_MS,
      );
      // A game genuinely began — the server minted a session. Keyed on that id,
      // so a real replay counts as its own game while a bare navigation here
      // mints nothing and stays silent.
      startRun(result.sessionId, "higher-lower", {
        accountState: accountStateRef.current,
      });
      setSessionId(result.sessionId);
      keepRun("higherLowerLiveV1", { id: result.sessionId, key: `${sport}|${difficulty}` });
      setStatKey(result.statKey);
      setContext(result.context);
      setContextLabel(result.contextLabel);
      setEntityType(result.entityType);
      setSeason(result.season);
      setPlayerAName(result.playerAName);
      setPlayerAValue(result.playerAValue);
      setPlayerAPhoto(result.playerAPhoto ?? undefined);
      setPlayerBName(result.playerBName);
      setPlayerBPhoto(result.playerBPhoto ?? undefined);
      setScore(0);
      setStreak(0);
      setGameOver(false);
      setFeedback(null);
      setEndReason(null);
      setStartupState(null);
    } catch (err) {
      console.error("Failed to start session:", err);
      setSessionId(null);
      setStartupState("start_failed");
    } finally {
      setLoading(false);
    }
    // NO `t` here, deliberately: every start below is a server session, and a
    // re-created translation function is not a reason to mint one.
  }, [isSupportedSport, sport, difficulty, startSessionMut]);

  /** Puts the run that was being played back up; false when there is none worth keeping. */
  const resume = useCallback(async (): Promise<boolean> => {
    const id = liveRun("higherLowerLiveV1", `${sport}|${difficulty}`);
    if (!id) return false;
    try {
      const live = await withTimeout(
        convex.query(api.higherLower.getSession, { sessionId: id as Id<"higherLowerSessions"> }),
        START_SESSION_TIMEOUT_MS,
      );
      if (!live || live.status !== "active" || live.score === 0) return false;
      resumeRun(live._id, "higher-lower", live.score);
      setSessionId(live._id);
      setStatKey(live.currentStatKey);
      setContext(live.currentContext);
      setContextLabel(live.contextLabel ?? live.currentContext);
      setEntityType(live.currentEntityType);
      setSeason(live.currentSeason);
      setPlayerAName(live.playerAName);
      setPlayerAValue(live.playerAValue);
      setPlayerAPhoto(live.playerAPhoto ?? undefined);
      setPlayerBName(live.playerBName);
      setPlayerBPhoto(live.playerBPhoto ?? undefined);
      setScore(live.score);
      setStreak(live.streak);
      setLoading(false);
      return true;
    } catch {
      return false;
    }
  }, [convex, sport, difficulty]);

  // Arriving provisions exactly ONE session per sport+difficulty. "Play again"
  // and "Try again" call startGame directly and are untouched by this guard, so
  // a real new game is still a real new start.
  //
  // Keyed on the real inputs, NOT on startGame's identity: a re-created closure
  // is not a new game. The first-run language modal is exactly that case — it
  // overlays whatever screen loads first, and picking a language makes i18n
  // hand out a new `t`, re-creating anything holding it. Re-running the effect
  // then minted a SECOND server session and orphaned the first, which reported
  // an abandon it never earned.
  const autoStartedForRef = useRef<string | null>(null);
  useEffect(() => {
    const key = `${sport}|${difficulty}`;
    if (autoStartedForRef.current === key) return;
    autoStartedForRef.current = key;
    void resume().then((back) => {
      if (!back) void startGame();
    });
  }, [sport, difficulty, startGame, resume]);

  // Leaving mid-game. Reads the session through a ref so the cleanup sees the
  // session that was live at unmount rather than the one captured at mount.
  // abandonRun ignores runs that already ended, so a finished game can never
  // be reported as abandoned.
  const liveSessionRef = useRef<string | null>(null);
  liveSessionRef.current = sessionId;
  useEffect(() => () => abandonRun(liveSessionRef.current), []);

  const handleGuess = async (guess: "higher" | "lower") => {
    if (!sessionId || animating || gameOver || guessInFlight.current) return;
    guessInFlight.current = true;
    setAnimating(true);
    setPendingGuess(guess);

    try {
      const result = await makeGuessMut({ sessionId, guess });
      // Counted before any terminal report below, which reads the tally: every
      // resolved call is an answered question, right or wrong.
      noteQuestionAnswered(sessionId);
      setFeedback({ correct: result.correct, value: result.playerBValue });
      if (result.gameOver) setBest(result.best ?? null);

      if (result.correct) {
        setScore(result.score);
        setStreak(result.streak);

        if (result.gameOver) {
          setEndReason(result.endReason ?? null);
          setGameOver(true);
          // The server only ends a CORRECT call when the pool ran dry, so this
          // is the one way out of this mode still standing.
          keepRun("higherLowerLiveV1", null);
        completeRun(sessionId, { score: result.score, result: "win" });
        } else {
          // Animate transition: slide B → A, new B slides in.
          setTimeout(() => {
            setPlayerAName(result.nextPlayerAName!);
            setPlayerAValue(result.nextPlayerAValue!);
            setPlayerAPhoto(result.nextPlayerAPhoto ?? undefined);
            setPlayerBName(result.nextPlayerBName!);
            setPlayerBPhoto(result.nextPlayerBPhoto ?? undefined);
            setContext(result.context!);
            if (result.contextLabel) setContextLabel(result.contextLabel);
            if (result.entityType) setEntityType(result.entityType);
            if (result.season !== undefined) setSeason(result.season ?? undefined);
            setFeedback(null);
            setSlideIn(true);
            setTimeout(() => setSlideIn(false), 400);
          }, 1200);
        }
      } else {
        setShakeB(true);
        setTimeout(() => setShakeB(false), 600);
        setScore(result.score);
        setStreak(result.streak);
        setEndReason(null);
        // Reported HERE rather than from inside the 1200ms timeout below: the
        // run is over the instant the server rejects the guess, and the delay
        // is presentation only. A player who bounces during the reveal has
        // still finished the game, and the unmount cleanup would otherwise get
        // there first and file it as abandoned.
        keepRun("higherLowerLiveV1", null);
        completeRun(sessionId, { score: result.score, result: "loss" });
        // Reveal the losing value for a beat BEFORE mounting the game-over
        // actions (mirrors the correct-path delay above). This keeps any
        // tappable control OUT of the guess buttons' screen region while the
        // tap that fired this guess is still completing, so that tap's
        // trailing `click` can't land on — and auto-activate — the freshly
        // mounted "Play Again"/"Home" buttons (a ghost-click that would
        // silently restart the round with a new comparison).
        setTimeout(() => setGameOver(true), 1200);
      }
    } catch (err) {
      console.error("Guess error:", err);
    } finally {
      setTimeout(() => {
        setAnimating(false);
        setPendingGuess(null);
        guessInFlight.current = false;
      }, 1300);
    }
  };

  const seasonDisplay = season
    ? SINGLE_YEAR_CONTEXTS.has(context)
      ? `${season}`
      : t("higherLower.seasonRange", { start: season, end: season + 1 })
    : null;
  const displayLabel = contextLabel || context;
  // Two-digit years: this line is the longest one, and it stays on one line on the smallest phone.
  const withQualifying =
    entityType === "player" && season && WITH_QUALIFYING.has(context)
      ? t("higherLower.withQualifying", { competition: displayLabel, start: season, end: String(season + 1).slice(2) })
      : null;
  const contextLine = withQualifying ?? [displayLabel, seasonDisplay].filter(Boolean).join(", ");

  const metrics = { score, streak };
  const exit = () => navigate(SHELL_ROUTES.home);

  const handleShare = async () => {
    const outcome = await shareResult(buildHigherLowerSharePayload(t("higherLower.shareText", { score })));
    if (outcome === "copied") notify.success(t("result.shareCopied"));
    if (outcome === "failed") notify.error(t("result.shareFailed"));
  };

  const scoreSlot = (
    <StageScore
      icon={<Star size={16} strokeWidth={3} />}
      value={score}
      label={t("stage.scoreLabel", { value: score })}
    />
  );

  if (loading) {
    return (
      <PlayStage mode="higher-lower" title={t("higherLower.title")} onExit={exit} exitLabel={t("higherLower.quit")}>
        <div className="flex items-center justify-center py-16">
          <p className="font-heading font-bold text-title-sm animate-pulse motion-reduce:animate-none">{t("higherLower.loading")}</p>
        </div>
      </PlayStage>
    );
  }

  if (startupState) {
    return (
      <PlayStage mode="higher-lower" title={t("higherLower.title")} onExit={exit} exitLabel={t("higherLower.quit")}>
        <div className="flex flex-col items-center justify-center py-10">
          <Card elevation="lifted" padding="lg" className="w-full text-center">
            <p className="font-heading font-bold text-title">
              {startupState === "unsupported"
                ? t("higherLower.unsupportedTitle")
                : t("higherLower.startFailedTitle")}
            </p>
            <p className="text-body-sm text-muted-foreground mt-3">
              {startupState === "unsupported"
                ? t("higherLower.unsupportedMessage")
                : t("higherLower.startFailedMessage")}
            </p>

            <div className="grid grid-cols-1 gap-3 mt-6">
              {startupState === "unsupported" ? (
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => navigate("/difficulty?sport=football&mode=higher-lower")}
                >
                  {t("higherLower.playFootball")}
                </Button>
              ) : (
                <Button variant="primary" size="lg" onClick={startGame}>
                  {t("higherLower.tryAgain")}
                </Button>
              )}
              <Button
                variant="secondary"
                size="lg"
                onClick={() => navigate(SHELL_ROUTES.competeSportGrid(sport))}
              >
                {t("higherLower.backToCompete")}
              </Button>
            </div>
          </Card>
        </div>
      </PlayStage>
    );
  }

  // The run is over: the shared result screen. It mounts 1.2s after the
  // losing call (see handleGuess), so the tap that ended the run can never
  // land on its buttons.
  if (gameOver) {
    return (
      <PlayStage
        mode="higher-lower"
        title={t("higherLower.title")}
        subtitle={t("higherLower.subtitle")}
        onExit={exit}
        exitLabel={t("higherLower.quit")}
        right={<MetricsPanel metrics={metrics} />}
      >
        <HigherLowerResult
          score={score}
          best={best}
          poolExhausted={endReason === "pool_exhausted"}
          last={
            feedback && playerAName && playerBName
              ? {
                  what: `${formatStatKey(statKey)}, ${contextLine}`,
                  pair: [
                    [playerAName, playerAValue],
                    [playerBName, feedback.value],
                  ],
                }
              : undefined
          }
          onShare={() => void handleShare()}
          onPlayAgain={startGame}
        />
      </PlayStage>
    );
  }

  // No call made yet: score and streak are both untouched and the run has not
  // ended. A single guess moves one of these, so the control disappears after
  // the first decision.
  const preRun = !gameOver && score === 0 && streak === 0 && !feedback;

  // Leaving with points on the board ends the run.
  const exitConfirm =
    score > 0
      ? {
          title: t("stage.quitRun.title"),
          description: t("stage.quitRun.body", { count: score }),
          confirmLabel: t("stage.quitRun.confirm"),
          cancelLabel: t("stage.quitRun.cancel"),
        }
      : undefined;

  const playerCard = (side: "a" | "b") => {
    const isB = side === "b";
    const name = isB ? playerBName : playerAName;
    const photo = isB ? playerBPhoto : playerAPhoto;
    return (
      <Card
        elevation="raised"
        padding="none"
        data-testid={`higher-lower-card-${side}`}
        className={cn(
          "flex-1 min-h-0 flex flex-col items-center justify-center text-center overflow-hidden py-2",
          "transition-[border-color,transform] duration-ui motion-reduce:transition-none",
          isB && shakeB && "animate-shake-horizontal",
          isB && slideIn && "animate-slide-up",
          isB && feedback && (feedback.correct ? "!border-4 !border-verdict-right" : "!border-4 !border-verdict-wrong"),
        )}
      >
        {photo && (
          <img
            src={photo}
            alt={name}
            className="aspect-square h-[12dvh] max-h-[6rem] w-auto min-h-0 rounded-full neo-border object-cover mb-1.5"
          />
        )}
        <p className="font-heading font-bold text-title-sm truncate w-full px-3 shrink-0">{name}</p>
        <div className="mt-1 shrink-0 min-h-11 flex items-center">
          {!isB ? (
            <span className="font-mono font-bold text-display leading-none tabular-nums">{playerAValue}</span>
          ) : feedback ? (
            // The truth, revealed in the verdict green whatever the call was.
            <RevealedAnswer className="font-mono text-display leading-none tabular-nums">{feedback.value}</RevealedAnswer>
          ) : (
            <span className="font-mono font-bold text-display leading-none text-mode-accent">?</span>
          )}
        </div>
      </Card>
    );
  };

  return (
    <PlayStage
      atticState={feedback ? "told" : "ask"}
      atticView={
        <HighView
          a={{ name: playerAName, value: playerAValue }}
          b={playerBName}
          stat={formatStatKey(statKey)}
          context={contextLine}
          before={preRun ? <TierControl value={difficulty} onChange={pickTier} disabled={loading || animating} className="at-tier" /> : undefined}
          told={feedback}
          pending={pendingGuess}
          busy={animating}
          onGuess={(guess) => void handleGuess(guess)}
        />
      }
      mode="higher-lower"
      title={t("higherLower.title")}
      subtitle={t("higherLower.subtitle")}
      onExit={exit}
      exitLabel={t("higherLower.quit")}
      exitConfirm={exitConfirm}
      score={scoreSlot}
      right={<MetricsPanel metrics={metrics} />}
    >
      {/* Fit-to-viewport column: the mode-local header and the binary-call
          buttons are pinned (shrink-0); the two player cards flex to share the
          leftover height so both values + the buttons stay on one phone screen
          without scrolling. The PlayStage shell already locks the page at
          100dvh and hands this column a bounded height (h-full resolves
          against it); a scroll fallback remains for extreme/short viewports. */}
      <div className="flex flex-col h-full">
        {/* Pre-run only: once a call has been made the tier is locked for the
            run (the server already dealt this pool at that ceiling). */}
        {preRun && (
          <TierControl
            value={difficulty}
            onChange={pickTier}
            disabled={loading || animating}
            className="shrink-0 mb-2"
          />
        )}

        {/* Stat context — one line (league · season · stat). Neutral tags; the
            mode accent marks the stat being compared. */}
        <div className="shrink-0 flex flex-wrap items-center justify-center gap-1.5 text-center mb-3">
          <Badge tone="neutral" className="normal-case">{withQualifying ?? displayLabel}</Badge>
          {seasonDisplay && !withQualifying && <Badge tone="muted">{seasonDisplay}</Badge>}
          <Badge tone="mode" data-entity={entityType}>{formatStatKey(statKey)}</Badge>
        </div>

        {/* Two neutral cards — colour carries no meaning until the verdict. */}
        <div className="relative flex-1 min-h-0 flex flex-col gap-4">
          {playerCard("a")}
          {playerCard("b")}
          {/* The VS hinge on the seam; it becomes the verdict on reveal. */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-raised">
            <div
              key={feedback ? "verdict" : "vs"}
              className={cn(
                "grid place-items-center h-12 w-12 rounded-full neo-border neo-shadow font-heading font-bold text-body-sm",
                feedback && "animate-badge-land motion-reduce:animate-none",
                !feedback
                  ? "bg-paper text-paper-foreground"
                  : feedback.correct
                    ? "bg-verdict-right text-ink"
                    : "bg-verdict-wrong text-ink",
              )}
            >
              {!feedback ? "VS" : feedback.correct ? <Check size={24} strokeWidth={4} /> : <X size={24} strokeWidth={4} />}
            </div>
          </div>
        </div>

        {/* The verdict row, then the binary call — two equal secondary
            buttons: neither direction is the "main" answer. */}
        <VerdictSlot className="mt-2" testId="higher-lower-verdict">
          {feedback && (
            <VerdictBadge right={feedback.correct}>
              {feedback.correct ? t("higherLower.correct") : t("higherLower.wrong")}
            </VerdictBadge>
          )}
        </VerdictSlot>
        <div className="shrink-0 grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            size="lg"
            onPointerDownCapture={(event) => {
              if (animating || gameOver || guessInFlight.current) return;
              event.preventDefault();
              void handleGuess("higher");
            }}
            onClick={() => handleGuess("higher")}
            disabled={animating}
            data-testid="higher-lower-higher"
          >
            <TrendingUp size={20} aria-hidden="true" />
            {pendingGuess === "higher" ? t("higherLower.checking") : t("higherLower.higher")}
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onPointerDownCapture={(event) => {
              if (animating || gameOver || guessInFlight.current) return;
              event.preventDefault();
              void handleGuess("lower");
            }}
            onClick={() => handleGuess("lower")}
            disabled={animating}
            data-testid="higher-lower-lower"
          >
            <TrendingDown size={20} aria-hidden="true" />
            {pendingGuess === "lower" ? t("higherLower.checking") : t("higherLower.lower")}
          </Button>
        </div>
      </div>
    </PlayStage>
  );
}

/** The Higher or Lower end screen on the shared ResultScreen. */
export function HigherLowerResult({
  score,
  best,
  poolExhausted,
  last,
  onShare,
  onPlayAgain,
}: {
  score: number;
  /** The player's best before this run; null on a first one. */
  best?: number | null;
  poolExhausted: boolean;
  /** The two that ended the run, with both numbers. */
  last?: { what: string; pair: ReadonlyArray<readonly [string, number]> };
  onShare: () => void;
  onPlayAgain: () => void;
}) {
  const { t } = useTranslation("play");
  return (
    <ResultScreen
      testId="higher-lower-result"
      hero={
        <ResultHero eyebrow={t("higherLower.gameOver")} score={score} caption={withBest(t, t("higherLower.finalScore"), score, best)}>
          {poolExhausted && <HeroPill>{t("higherLower.poolExhausted")}</HeroPill>}
        </ResultHero>
      }
      status={
        last && (
          <dl className="mx-auto w-full max-w-sm text-body-sm" data-testid="higher-lower-last">
            <dt className="mb-1 text-center text-muted-foreground">{last.what}</dt>
            {last.pair.map(([name, value]) => (
              <dd key={name} className="flex justify-between gap-4 py-1 font-bold">
                <span className="min-w-0 break-words">{name}</span>
                <span className="tabular-nums">{value.toLocaleString()}</span>
              </dd>
            ))}
          </dl>
        )
      }
      actions={
        <ResultActions
          {...firstThing(
            score,
            {
              label: t("dailyShare.cta"),
              icon: <Share2 size={18} aria-hidden="true" />,
              onClick: onShare,
              testId: "higher-lower-share",
            },
            {
              label: t("higherLower.playAgain"),
              icon: <RotateCcw size={18} aria-hidden="true" />,
              onClick: onPlayAgain,
              testId: "higher-lower-play-again",
            },
          )}
          note={<NextTodayFor from={null} mode="higher-lower" gamesOnly />}
        />
      }
    />
  );
}
