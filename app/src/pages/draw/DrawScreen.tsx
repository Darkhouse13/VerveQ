/**
 * The Draw, /draw: pick six players, then beat five opponents in a row. Every
 * screen runs against the DrawApi seam; the route binds it to Convex, tests and
 * the dev harness hand in a LocalMockApi.
 *
 * Nothing stands between a player and the game: the rules show once, on the
 * very first visit; after that the page opens on the next pick, on the round
 * that was left open, or on today's result.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useConvex } from "convex/react";
import { ConvexError } from "convex/values";
import { Coins, Flame } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  DRAW_AUTH_REQUIRED_CODE,
  DRAW_DISABLED_CODE,
  DRAW_DISABLED_MESSAGE,
  DRAW_SIGN_IN_REQUIRED,
} from "../../../convex/lib/drawMessages";
import { Button } from "@/components/ui/button";
import { StageFrame } from "@/components/shell/play/PlayStage";
import { StageScore, StepDots } from "@/components/shell/play/StageParts";
import { NextTodayCard } from "@/components/shell/play/result/ResultActions";
import { useNextToday } from "@/components/shell/play/result/useNextToday";
import { track } from "@/lib/analytics";
import { createDrawApi } from "@/lib/drawApi";
import { buildRunShareUrl, drawModeUrl } from "@/lib/drawShareLinks";
import type {
  DrawApi,
  DrawLeaderboardEntry,
  DrawRarity,
  DrawRunView,
  DrawStreak,
  DrawToday,
} from "@/lib/drawApi/types";
import type { Choice } from "@/lib/drawEngine";
import { DraftView } from "@/components/draw/DraftView";
import { OpponentRows } from "@/components/draw/Opponents";
import { RoundView } from "@/components/draw/RoundView";
import { ResultStage } from "@/components/draw/ResultStage";
import { useDrawT, type DrawT } from "@/components/draw/drawI18n";
import "@/components/draw/draw.css";
import { abandonRun, completeRun, noteQuestionAnswered, resumeRun, startRun } from "@/lib/gameAnalytics";
import type { AccountState } from "@/contexts/AuthContext";

type Stage = "loading" | "entry" | "play" | "result" | "error";

interface DrawExperienceProps {
  api: DrawApi;
  /** Per-beat duration of the staged reveal (Ticket G3); tests pass 0. */
  revealMs?: number;
  /** Analytics identity state; omitted by tests and harnesses. */
  accountState?: AccountState;
  /**
   * The result's "Next today" card. The route passes the live one (it reads
   * today's dailies from Convex); tests and harnesses render without it.
   */
  nextToday?: React.ReactNode;
}

/** "Next today" after The Draw: the first of today's games not yet done. */
function DrawNextToday() {
  const target = useNextToday("draw");
  return (
    <NextTodayCard
      target={target}
      testId="draw-next-today"
      onFollow={() =>
        track("daily_next_today_clicked", { from: "draw", to: target.kind === "game" ? target.game : "home" })
      }
    />
  );
}

/** Set on the first pick ever: the rules have been read, or walked past. */
const KNOWS_KEY = "drawKnowsV1";
function knowsRules(): boolean {
  try {
    return window.localStorage.getItem(KNOWS_KEY) !== null;
  } catch {
    return false;
  }
}
function rememberRules(): void {
  try {
    window.localStorage.setItem(KNOWS_KEY, "1");
  } catch {
    /* private mode: the rules show again tomorrow */
  }
}

/**
 * The mock could never reject, so the screen originally had no failure path
 * and any rejection left it spinning on "Loading…" forever. Against a real
 * backend every call can fail — the flag gate ("not open yet"), a lost
 * session ("Sign in required"), the replay gate, or the network — so failures
 * are surfaced rather than swallowed.
 */
/**
 * Machine code off a server throw (Ticket K1). requireDrawUser throws
 * ConvexError({ code, message }); data survives prod redaction, the message
 * does not — so the code is the ONLY signal a prod client can rely on.
 */
function codeOf(error: unknown): string | null {
  if (error instanceof ConvexError) {
    const data: unknown = error.data;
    if (typeof data === "object" && data !== null && "code" in data) {
      const code = (data as { code: unknown }).code;
      if (typeof code === "string") return code;
    }
  }
  return null;
}

function messageOf(error: unknown, t: DrawT): string {
  const code = codeOf(error);
  const raw = error instanceof Error ? error.message : String(error);
  // Code first (prod redacts sentences); the sentence match stays as the
  // dev/legacy fallback only — dev deployments pass messages through.
  if (code === DRAW_AUTH_REQUIRED_CODE || raw.includes(DRAW_SIGN_IN_REQUIRED)) {
    return t("error.guest");
  }
  if (code === DRAW_DISABLED_CODE || raw.includes(DRAW_DISABLED_MESSAGE)) {
    return t("error.disabled");
  }
  // Anything else is written for us, not for a player.
  return t("error.other");
}

/** The full mock-driven experience. Exported ungated for component tests. */
export function DrawExperience({ api, revealMs = 1, accountState, nextToday }: DrawExperienceProps) {
  const navigate = useNavigate();
  const t = useDrawT();
  const [stage, setStage] = useState<Stage>("loading");
  const [today, setToday] = useState<DrawToday | null>(null);
  const [view, setView] = useState<DrawRunView | null>(null);
  const [told, setTold] = useState(0);
  const [rarity, setRarity] = useState<DrawRarity | null>(null);
  const [streak, setStreak] = useState<DrawStreak | null>(null);
  const [leaderboard, setLeaderboard] = useState<DrawLeaderboardEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Synchronous double-tap guard: React state alone flips too late for two
  // taps landing in the same frame (choice submission ordering contract).
  const busyRef = useRef(false);
  const [reloadKey, setReloadKey] = useState(0);
  const runKeyRef = useRef<string | null>(null);

  // Leaving mid-run reports an abandon; a finished run is ignored.
  useEffect(() => () => abandonRun(runKeyRef.current), []);

  const retry = useCallback(() => {
    setError(null);
    setStage("loading");
    setReloadKey((k) => k + 1);
  }, []);

  const loadResult = useCallback(async () => {
    const [r, s, lb, t] = await Promise.all([
      api.getRarity().catch(() => null),
      api.getStreak().catch(() => null),
      api.getLeaderboard().catch(() => [] as DrawLeaderboardEntry[]),
      api.getToday().catch(() => null),
    ]);
    setRarity(r);
    setStreak(s);
    setLeaderboard(lb);
    if (t) setToday(t);
    setStage("result");
  }, [api]);

  // Read when a run starts, never a reason to load the page again mid-game.
  const account = useRef(accountState);
  account.current = accountState;
  const begin = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    rememberRules();
    try {
      const v = await api.startRun();
      setView(v);
      setTold(v.rounds.length);
      // One board per day, so the board number keys the run.
      if (v.phase !== "done" && account.current) {
        runKeyRef.current = `draw-${v.boardNumber}`;
        if (v.rounds.length > 0) resumeRun(runKeyRef.current, "draw", v.rounds.length);
        else startRun(runKeyRef.current, "draw", { accountState: account.current, startTrigger: "user_action" });
      }
      if (v.phase === "done") {
        await loadResult();
      } else {
        setStage("play");
      }
    } catch (e: unknown) {
      // Without this the rejection escapes as an unhandled promise and the
      // CTA just silently un-sticks.
      setError(e);
      setStage("error");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [api, loadResult]);

  useEffect(() => {
    let cancelled = false;
    api
      .getToday()
      .then((t) => {
        if (cancelled) return;
        setToday(t);
        if (t.playState === "unplayed" && !t.streak && !knowsRules()) setStage("entry");
        else return begin();
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e);
        setStage("error");
      });
    return () => {
      cancelled = true;
    };
  }, [api, reloadKey, begin]);

  const submit = useCallback(
    async (choice: Choice) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        const next = await api.submitChoice(choice);
        setView(next);
        noteQuestionAnswered(runKeyRef.current);
        if (next.phase === "done") {
          completeRun(runKeyRef.current, {
            score: next.finalScore ?? Math.round(next.cumulative),
            result: next.outcome === "busted" ? "loss" : "win",
          });
          // Keeping the points is the end: no page in between that only says so.
          if (choice.type === "bank") await loadResult();
        }
      } catch (e: unknown) {
        // Includes the B2 replay-gate reject, where the server deliberately
        // wrote no result: retry re-reads the authoritative run state rather
        // than leaving a dead button behind.
        setError(e);
        setStage("error");
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [api, loadResult],
  );

  const exit = useCallback(() => navigate("/"), [navigate]);
  // Ticket I — canonical origin, never window.location.origin (a localhost /
  // preview origin would be baked into every shared result). A finished run
  // shares its own /s/r/ landing link; pre-slug views (mock) fall back to the
  // mode URL.
  const shareUrl = view?.shareSlug
    ? buildRunShareUrl(view.shareSlug)
    : drawModeUrl();


  // The frame's score slot: the banked total in a run, the streak elsewhere.
  const scoreSlot =
    stage === "play" && view ? (
      <StageScore
        icon={<Coins size={16} strokeWidth={3} aria-hidden="true" />}
        value={Math.round(view.cumulative)}
        label={t("bankedLabel", { value: Math.round(view.cumulative) })}
      />
    ) : today ? (
      <StageScore
        icon={<Flame size={16} strokeWidth={3} aria-hidden="true" />}
        value={today.streak ?? 0}
        label={t("streakLabel", { count: today.streak ?? 0 })}
      />
    ) : undefined;

  const drafting = stage === "play" && view && today && view.phase === "draft";
  const playing = stage === "play" && view && today && view.phase !== "draft";
  // The dots wait for the pitch: a round is told there first.
  const shown = playing ? view.rounds.slice(0, told) : [];
  // Google Translate rewrites React-managed text nodes: kept out, so it cannot
  // leave React holding a page it no longer owns. The words are translated by us.
  return (
    <div className="notranslate" translate="no">
      <StageFrame
        mode="draw"
        title={t("title")}
        subtitle={today ? t("board", { n: today.boardNumber }) : undefined}
        onExit={exit}
        exitLabel={stage === "result" ? t("home") : t("quit")}
        score={scoreSlot}
        progress={
          playing ? (
            <StepDots total={today.rules.fixtureCount} results={shown.map((r) => r.cleared)} current={view.phase === "done" ? -1 : shown.length} label={t("result.squares", { cleared: shown.filter((r) => r.cleared).length })} />
          ) : drafting ? (
            <StepDots total={today.rules.rows} results={view.squad.map(() => null)} current={view.rowIndex} label={t("team.ask", { n: view.rowIndex + 1, total: today.rules.rows })} />
          ) : undefined
        }
        atticState={playing && view.phase !== "bench" ? "told" : "ask"}
        atticView={
          drafting ? (
            <DraftView view={view} rules={today.rules} locked={busy} onPick={(i) => submit({ type: "pick", offerIndex: i })} />
          ) : playing ? (
            <RoundView
              view={view}
              rules={today.rules}
              locked={busy}
              revealMs={revealMs}
              onBench={(i) => submit({ type: "bench", squadIndex: i })}
              onBank={() => submit({ type: "bank" })}
              onPush={() => submit({ type: "push" })}
              onContinue={loadResult}
              onTold={setTold}
            />
          ) : undefined
        }
      >
        {stage === "loading" && <p className="py-8 text-center font-bold" role="status">{t("loading")}</p>}

        {stage === "error" && (
          <div className="dr-rules" data-testid="draw-error">
            <div className="text-center" role="alert">
              <h2>{t("error.title")}</h2>
              <p className="mt-2">{messageOf(error, t)}</p>
            </div>
            <Button variant="primary" size="lg" block onClick={retry}>
              {t("error.retry")}
            </Button>
            <Button variant="secondary" size="lg" block onClick={exit}>
              {t("error.leave")}
            </Button>
          </div>
        )}

        {stage === "entry" && today && (
          <div className="dr-rules" data-testid="draw-entry">
            <h2>{t("entry.howTitle")}</h2>
            <ol>
              <li>{t("entry.howDraft")}</li>
              <li>{t("entry.howBench")}</li>
              <li>{t("entry.howClear")}</li>
              <li>{t("entry.howBust", { pct: Math.round(today.rules.bustKeep * 100) })}</li>
            </ol>
            <Button variant="primary" size="lg" block disabled={busy} onClick={begin} data-testid="draw-entry-cta">
              {t("entry.play")}
            </Button>
            <h2>{t("entry.opponents")}</h2>
            <OpponentRows fixtures={today.fixtures} beaten={0} />
          </div>
        )}

        {stage === "result" && view && (
          <ResultStage
            view={view}
            rarity={rarity}
            streak={streak}
            leaderboard={leaderboard}
            nextBoardAt={today?.nextBoardAt ?? null}
            shareUrl={shareUrl}
            next={nextToday}
          />
        )}
      </StageFrame>
    </div>
  );
}

/** The route. Whether The Draw is open is the server's word (drawSettings), checked on every call. */
export default function DrawScreen() {
  const convex = useConvex();
  const api = useMemo(() => createDrawApi(convex), [convex]);
  const { accountState, startAnonymousSession } = useAuth();
  const t = useDrawT();
  const [authFailed, setAuthFailed] = useState(false);
  const bootstrapped = useRef(false);

  // D1 — play-first: THE DRAW is server-authoritative and every function needs
  // an identity, so a visitor with no session gets a guest one made for them
  // rather than a dead end. Guests play like anyone else (Ticket A B6).
  //
  // `accountState` is the server-authoritative signal, read off the reactive
  // users.me doc: it reports "loggedOut" for a tab-local v1 guest too, which
  // has NO server identity and would otherwise fail every call. Gating on it —
  // rather than retrying on a timer straight after signIn — is the house
  // pattern (see AuthContext#claimUsername): the retry is driven by real
  // propagation, so it can't race the session into existence. Once the doc
  // lands, accountState flips, this component re-renders, and DrawExperience
  // mounts and calls getToday exactly once, already authenticated.
  useEffect(() => {
    if (accountState !== "loggedOut" || bootstrapped.current) return;
    bootstrapped.current = true;
    startAnonymousSession().catch(() => setAuthFailed(true));
  }, [accountState, startAnonymousSession]);

  // Session settling or being created. `authFailed` is what stops this from
  // becoming the very "Loading…" hang this ticket exists to kill: on failure
  // we fall through and let DrawExperience surface the error stage.
  if (!authFailed && (accountState === "loading" || accountState === "loggedOut")) {
    return (
      <div className="notranslate" translate="no">
        <StageFrame mode="draw">
          <p className="py-8 text-center font-bold" role="status">{t("loading")}</p>
        </StageFrame>
      </div>
    );
  }

  return <DrawExperience api={api} accountState={accountState} nextToday={<DrawNextToday />} />;
}
