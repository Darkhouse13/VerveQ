/**
 * useVerveGrid — server-authoritative driver for the v2 VerveGrid stage.
 *
 * A faithful port of the former v1 `VerveGridScreen` game loop onto a clean
 * view-model so the bespoke `GridStage` is presentation-only. Every decision
 * stays on the server and the backend is UNTOUCHED:
 *   - `verveGrid.startSession`   picks a curated board (football only)
 *   - `verveGrid.searchPlayers`  the player search (results rendered AS-IS)
 *   - `verveGrid.submitGuess`    validates correctness ONLY after lock-in
 *   - `verveGrid.penalizeTabSwitch` ends the run on tab switch (anti-cheat)
 *   - `verveGrid.getSession`     never returns the answer pool (validPlayerIds)
 *
 * Anti-leak: the answer set never reaches the client. `validAnswerCount` /
 * `rarityTier` / `points` are CELL-DIFFICULTY metadata (size of the answer
 * pool), NOT pick-share — and the hook only ever surfaces them for cells the
 * player has already correctly filled. Empty/missed cells expose nothing.
 */
import { keepRun, liveRun } from "@/lib/liveRun";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConvex, useMutation, useQuery } from "convex/react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { notify } from "@/lib/notify";
import { track } from "@/lib/analytics";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useAuth } from "@/contexts/AuthContext";
import {
  startRun,
  completeRun,
  abandonRun,
  resumeRun,
  noteQuestionAnswered,
} from "@/lib/gameAnalytics";
import { countryName } from "@/lib/countryName";
import { positionName } from "@/lib/positionName";
import type { Difficulty } from "@/lib/difficulty";

export const SUPPORTED_VERVE_GRID_SPORTS = new Set(["football"]);
export const GRID_SEARCH_MIN_CHARS = 3;
const START_SESSION_TIMEOUT_MS = 8000;
const TOTAL_CELLS = 9;

export type GridCellDifficulty = "rare" | "uncommon" | "common";

/** Sanitized per-cell view state. Never carries the cell's answer pool. */
export interface GridCellState {
  rowIdx: number;
  colIdx: number;
  /** Answer-pool size — CELL DIFFICULTY, not pick-share. Surfaced only once filled. */
  validAnswerCount?: number;
  rarityTier?: GridCellDifficulty;
  points?: number;
  guessedPlayerName?: string;
  /** undefined = untouched; true = correct lock-in; false = wrong lock-in. */
  correct?: boolean;
}

export interface GridAxis {
  type: string;
  key: string;
  label: string;
}

/** A correct pick, surfaced for the "your picks" log (your data only). */
export interface GridPickEntry {
  id: string;
  name: string;
  /** Where it landed: "<col> × <row>" — the criteria are already on the board. */
  label: string;
  rarityTier?: GridCellDifficulty;
  points?: number;
}

export interface GridSearchResult {
  externalId: string;
  name: string;
  photo?: string;
  position?: string;
  nationality?: string;
  /** He fills another box of this grid. */
  used?: boolean;
}

/**
 * The KIND only — never the rendered copy. Translated strings here would put
 * `t` in startGame's closure, and a locale switch would then re-run the
 * auto-start effect and mint a second server session; they would also freeze
 * the text in the language that was active when the failure happened. The
 * screen owns the wording.
 */
export type GridStartupState = "unsupported" | "start_failed";

/** The last graded pick, for the board's verdict row. */
export interface GridVerdict {
  cellIndex: number;
  name: string;
  correct: boolean;
  points?: number;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(
      () => reject(new Error("VerveGrid startup timed out")),
      timeoutMs,
    );
    promise
      .then((value) => {
        window.clearTimeout(timeoutId);
        resolve(value);
      })
      .catch((error) => {
        window.clearTimeout(timeoutId);
        reject(error);
      });
  });
}

function normalizeTier(tier?: string): GridCellDifficulty | undefined {
  if (tier === "rare" || tier === "uncommon" || tier === "common") return tier;
  return undefined;
}

export interface VerveGridViewModel {
  sport: string;
  isSupportedSport: boolean;
  loading: boolean;
  startupState: GridStartupState | null;

  rows: GridAxis[];
  cols: GridAxis[];
  cells: GridCellState[];

  remainingGuesses: number;
  /** Cells correctly filled. */
  correctCount: number;
  /** Untouched (still tappable) cells. */
  emptyCount: number;
  /** Sum of CELL-DIFFICULTY points over correctly filled cells. */
  points: number;
  totalCells: number;

  gameOver: boolean;
  allSolved: boolean;
  picks: GridPickEntry[];

  // Search sheet
  searchOpen: boolean;
  activeCellIndex: number | null;
  /** Criteria for the open cell: { colLabel, rowLabel }. Never an answer. */
  activeCriteria: { colLabel: string; rowLabel: string } | null;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  searchResults: GridSearchResult[] | undefined;
  minChars: number;
  shakeCellIndex: number | null;
  submitting: boolean;
  /** The name on its way to the server, and the box it is for. */
  sending: { cellIndex: number; name: string } | null;
  /** The last graded pick (null until one lands, and after a new grid). */
  lastVerdict: GridVerdict | null;
  /** Every graded pick's verdict, in the order they were made. */
  guessResults: boolean[];

  // Actions
  startGame: () => void;
  /** Another grid of the same level, dealt over an untouched one. */
  newGrid: (club?: string | null) => void;
  dealing: boolean;
  openCell: (cellIndex: number) => void;
  closeSheet: () => void;
  selectPlayer: (player: { externalId: string; name: string }) => void;
}

/** The headings as the player reads them: countries and positions in their language, clubs as they are. */
const inLanguage = (axis: GridAxis[], language: string | undefined, t: TFunction<"play">) =>
  axis.map((a) =>
    a.type === "team" || a.type === "club" ? a : { ...a, label: a.type === "position" ? positionName(a.label, t) : countryName(a.label, language) },
  );

/**
 * @param wanted clubs the first grid should have ("arsenal,lille", from a search page's button)
 * @param club   the club every other grid should have, if the player chose one
 */
export function useVerveGrid(sport: string, difficulty: Difficulty, wanted?: string | null, club?: string | null): VerveGridViewModel {
  const { t, i18n } = useTranslation("play");
  const { accountState } = useAuth();
  const isSupportedSport = SUPPORTED_VERVE_GRID_SPORTS.has(sport);

  const convex = useConvex();
  const startSessionMut = useMutation(api.verveGrid.startSession);
  const submitGuessMut = useMutation(api.verveGrid.submitGuess);

  const [sessionId, setSessionId] = useState<Id<"verveGridSessions"> | null>(null);
  const [loading, setLoading] = useState(true);
  const [startupState, setStartupState] = useState<GridStartupState | null>(null);

  const [dealtRows, setRows] = useState<GridAxis[]>([]);
  const [dealtCols, setCols] = useState<GridAxis[]>([]);
  const language = i18n?.language;
  const rows = useMemo(() => inLanguage(dealtRows, language, t), [dealtRows, language, t]);
  const cols = useMemo(() => inLanguage(dealtCols, language, t), [dealtCols, language, t]);
  const [cells, setCells] = useState<GridCellState[]>([]);
  const [remainingGuesses, setRemainingGuesses] = useState(TOTAL_CELLS);
  const [correctCount, setCorrectCount] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [allSolved, setAllSolved] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [activeCellIndex, setActiveCellIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [shakeCellIndex, setShakeCellIndex] = useState<number | null>(null);
  const [sending, setSending] = useState<VerveGridViewModel["sending"]>(null);
  const submitting = sending !== null;
  const [lastVerdict, setLastVerdict] = useState<GridVerdict | null>(null);
  const [guessResults, setGuessResults] = useState<boolean[]>([]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  // The player search — rendered AS-IS. The backend owns what it returns.
  const rawResults = useQuery(
    api.verveGrid.searchPlayers,
    debouncedQuery.length >= GRID_SEARCH_MIN_CHARS && sessionId && activeCellIndex !== null
      ? { queryText: debouncedQuery, sport, sessionId, cellIndex: activeCellIndex }
      : "skip",
  );
  const searchResults = rawResults as GridSearchResult[] | undefined;

  // Read through a ref, NOT as a startGame dependency: startGame is already
  // re-created (and mints a NEW server session) on a locale or difficulty
  // change, so adding accountState would mint another one every time auth
  // settled or a guest claimed a username — inventing games nobody started.
  const accountStateRef = useRef(accountState);
  accountStateRef.current = accountState;

  // For the first grid only: "New" must bring another one.
  const wantedRef = useRef(wanted);
  // Through a ref as well: choosing one deals once, through `newGrid`.
  const clubRef = useRef(club);
  clubRef.current = club;
  // A grid already up stays on screen until the next one is dealt over it.
  const hasGrid = useRef(false);
  hasGrid.current = dealtRows.length > 0;
  const deal = useCallback(async (onFailure?: () => void) => {
    if (!isSupportedSport) {
      setStartupState("unsupported");
      setLoading(false);
      return;
    }

    if (!hasGrid.current) setLoading(true);
    setStartupState(null);
    try {
      const names = wantedRef.current ? wantedRef.current.split(",").slice(0, 2) : clubRef.current ? [clubRef.current] : null;
      const result = await withTimeout(
        startSessionMut({ sport, difficulty, ...(names ? { wanted: names } : {}) }),
        START_SESSION_TIMEOUT_MS,
      );
      wantedRef.current = null;
      // A game genuinely began — the server minted a session. Keyed on that id,
      // so a real replay counts as its own game while a bare navigation here
      // mints nothing and stays silent.
      startRun(result.sessionId, "verve-grid", {
        accountState: accountStateRef.current,
      });
      setSessionId(result.sessionId);
      keepRun("gridLiveV1", { id: result.sessionId, key: `${sport}|${difficulty}` });
      setRows(result.rows as GridAxis[]);
      setCols(result.cols as GridAxis[]);
      setCells(
        (result.cells as GridCellState[]).map((cell) => ({
          ...cell,
          rarityTier: normalizeTier(cell.rarityTier),
        })),
      );
      setRemainingGuesses(result.remainingGuesses);
      setCorrectCount(0);
      setGameOver(false);
      setAllSolved(false);
      setSearchOpen(false);
      setActiveCellIndex(null);
      setSearchQuery("");
      setLastVerdict(null);
      setGuessResults([]);
    } catch (err) {
      console.error("Failed to start grid session:", err);
      if (onFailure) return onFailure();
      setSessionId(null);
      setRows([]);
      setCols([]);
      setCells([]);
      setStartupState("start_failed");
    } finally {
      setLoading(false);
    }
    // NO `t` here, deliberately: every start below is a server session, and a
    // re-created translation function is not a reason to mint one.
  }, [isSupportedSport, startSessionMut, sport, difficulty]);

  const startGame = useCallback(() => void deal(), [deal]);

  // Another grid before the first guess. Regulars flicked Easy/Medium to get
  // one (717 times in 881 grids for the keenest), so it has its own button.
  const [dealing, setDealing] = useState(false);
  /** `asked`: the club just chosen (null: any). Without it, the one chosen before. */
  const newGrid = useCallback(async (asked?: string | null) => {
    if (dealing || submitting) return;
    setDealing(true);
    if (asked !== undefined) clubRef.current = asked;
    track("grid_redealt", { difficulty, club: clubRef.current ?? null, chosen: asked !== undefined });
    await deal(() => notify.error(t("verveGrid.startFailedMessage")));
    setDealing(false);
  }, [dealing, submitting, difficulty, deal, t]);

  // Arriving provisions exactly ONE session per sport+difficulty. "Try again"
  // and a real replay call startGame directly and are untouched by this guard,
  // so a real new game is still a real new start.
  //
  // Keyed on the real inputs, NOT on startGame's identity: a re-created closure
  // is not a new game. The first-run language modal is exactly that case — it
  // overlays whatever screen loads first, and picking a language makes i18n
  // hand out a new `t`, re-creating anything holding it. Re-running the effect
  // then minted a SECOND server session and orphaned the first, which reported
  // an abandon it never earned.
  /** Puts the grid that was being played back up; false when there is none worth keeping. */
  const resume = useCallback(async (): Promise<boolean> => {
    const id = liveRun("gridLiveV1", `${sport}|${difficulty}`);
    if (!id) return false;
    try {
      const live = await withTimeout(
        convex.query(api.verveGrid.getSession, { sessionId: id as Id<"verveGridSessions"> }),
        START_SESSION_TIMEOUT_MS,
      );
      const played = live?.cells.filter((cell) => cell.correct !== undefined) ?? [];
      if (!live || live.status !== "active" || played.length === 0) return false;
      resumeRun(live._id, "verve-grid", played.length);
      setSessionId(live._id);
      setRows(live.rows as GridAxis[]);
      setCols(live.cols as GridAxis[]);
      setCells((live.cells as GridCellState[]).map((cell) => ({ ...cell, rarityTier: normalizeTier(cell.rarityTier) })));
      setRemainingGuesses(live.remainingGuesses);
      setCorrectCount(live.correctCount);
      setGuessResults(played.map((cell) => cell.correct === true));
      setLoading(false);
      return true;
    } catch {
      return false;
    }
  }, [convex, sport, difficulty]);

  const autoStartedForRef = useRef<string | null>(null);
  useEffect(() => {
    const key = `${sport}|${difficulty}`;
    if (autoStartedForRef.current === key) return;
    autoStartedForRef.current = key;
    void resume().then((back) => {
      if (!back) startGame();
    });
  }, [sport, difficulty, startGame, resume]);

  // Leaving mid-game. Reads the session through a ref so the cleanup sees the
  // session that was live at unmount rather than the one captured at mount.
  // abandonRun ignores runs that already ended, so a finished grid can never be
  // reported as abandoned.
  const liveSessionRef = useRef<string | null>(null);
  liveSessionRef.current = sessionId;
  useEffect(() => () => abandonRun(liveSessionRef.current), []);

  const openCell = useCallback(
    (cellIndex: number) => {
      if (gameOver || submitting || cells[cellIndex]?.correct !== undefined) return;
      setActiveCellIndex(cellIndex);
      setSearchQuery("");
      setDebouncedQuery("");
      setSearchOpen(true);
    },
    [gameOver, submitting, cells],
  );

  const closeSheet = useCallback(() => {
    setSearchOpen(false);
    setActiveCellIndex(null);
  }, []);

  const activeCellRef = useRef(activeCellIndex);
  activeCellRef.current = activeCellIndex;

  const selectPlayer = useCallback(
    async (player: { externalId: string; name: string }) => {
      const cellIndex = activeCellRef.current;
      if (!sessionId || cellIndex === null || submitting) return;
      setSending({ cellIndex, name: player.name });
      setSearchOpen(false);
      try {
        const result = await submitGuessMut({
          sessionId,
          cellIndex,
          playerExternalId: player.externalId,
          playerName: player.name,
        });

        // Another grid was dealt while this was on its way: it belongs to the old one.
        if (liveSessionRef.current !== sessionId) return;

        if (result.alreadyUsed) {
          setShakeCellIndex(cellIndex);
          setTimeout(() => setShakeCellIndex(null), 600);
          notify.warning(t("verveGrid.alreadyUsed"));
          // Re-open so the player can pick a different name for this cell.
          setSearchOpen(true);
          return;
        }

        // A lock-in the server actually graded. The `alreadyUsed` bounce above
        // is a rejected pick — the cell stays open and re-pickable — so it is
        // not a resolved question and must not be tallied as one.
        noteQuestionAnswered(sessionId);
        setCells((prev) => {
          const next = [...prev];
          next[cellIndex] = {
            ...next[cellIndex],
            guessedPlayerName: player.name,
            correct: result.correct,
          };
          return next;
        });
        setRemainingGuesses(result.remainingGuesses);
        if ("correctCount" in result && typeof result.correctCount === "number") {
          setCorrectCount(result.correctCount);
        }

        // The verdict lands in the board's verdict row — a wrong pick is a
        // game event, not a system error, so it is never a toast.
        setLastVerdict({
          cellIndex,
          name: player.name,
          correct: result.correct,
          points: result.correct ? cells[cellIndex]?.points : undefined,
        });
        setGuessResults((prev) => [...prev, result.correct]);
        if (!result.correct) {
          setShakeCellIndex(cellIndex);
          setTimeout(() => setShakeCellIndex(null), 600);
        }

        if ("gameOver" in result && result.gameOver) {
          setGameOver(true);
          keepRun("gridLiveV1", null);
          setAllSolved("allSolved" in result ? !!result.allSolved : false);
        }
        setActiveCellIndex(null);
      } catch (err) {
        console.error("Guess error:", err);
        notify.error(t("verveGrid.submitFailed"));
      } finally {
        setSending(null);
      }
    },
    [sessionId, submitting, submitGuessMut, t, cells],
  );

  const filledCount = useMemo(
    () => cells.filter((c) => c.correct !== undefined).length,
    [cells],
  );
  const emptyCount = TOTAL_CELLS - filledCount;

  const points = useMemo(
    () =>
      cells.reduce((sum, c) => (c.correct === true ? sum + (c.points ?? 0) : sum), 0),
    [cells],
  );

  // Per-game completion. Both terminal paths converge on gameOver — the lock-in
  // that closes the board and the anti-cheat forfeit — and completeRun is
  // idempotent per session, so neither can double-report. Sits below `points`
  // because it reports the final tally that memo computes.
  useEffect(() => {
    if (!gameOver || !sessionId) return;
    completeRun(sessionId, {
      score: points,
      // "Perfect Grid" is the only win this mode defines; running out of
      // guesses — or forfeiting — is the loss.
      result: allSolved ? "win" : "loss",
    });
  }, [gameOver, sessionId, points, allSolved]);

  const picks = useMemo<GridPickEntry[]>(() => {
    return cells
      .map((cell, index) => ({ cell, index }))
      .filter(({ cell }) => cell.correct === true && cell.guessedPlayerName)
      .map(({ cell, index }) => {
        const col = cols[cell.colIdx];
        const row = rows[cell.rowIdx];
        const colLabel = col?.label ?? "";
        const rowLabel = row?.label ?? "";
        return {
          id: `cell-${index}`,
          name: cell.guessedPlayerName as string,
          label: [colLabel, rowLabel].filter(Boolean).join(" × "),
          rarityTier: cell.rarityTier,
          points: cell.points,
        };
      });
  }, [cells, cols, rows]);

  const activeCriteria = useMemo(() => {
    if (activeCellIndex === null) return null;
    const cell = cells[activeCellIndex];
    if (!cell) return null;
    return {
      colLabel: cols[cell.colIdx]?.label ?? "",
      rowLabel: rows[cell.rowIdx]?.label ?? "",
    };
  }, [activeCellIndex, cells, cols, rows]);

  return {
    sport,
    isSupportedSport,
    loading,
    startupState,
    rows,
    cols,
    cells,
    remainingGuesses,
    correctCount,
    emptyCount,
    points,
    totalCells: TOTAL_CELLS,
    gameOver,
    allSolved,
    picks,
    searchOpen,
    activeCellIndex,
    activeCriteria,
    searchQuery,
    setSearchQuery,
    searchResults,
    minChars: GRID_SEARCH_MIN_CHARS,
    shakeCellIndex,
    submitting,
    sending,
    lastVerdict,
    guessResults,
    startGame,
    newGrid: (club) => void newGrid(club),
    dealing,
    openCell,
    closeSheet,
    selectPlayer,
  };
}
