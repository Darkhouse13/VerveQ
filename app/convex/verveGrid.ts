import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { assertSessionUser } from "./lib/authz";
import { normalizeAnswer } from "./lib/scoring";
import { incrementTotalGames } from "./lib/playCount";
import { levenshteinDistance } from "./lib/fuzzy";
import { allAnswers } from "./lib/gridAnswers";
import { countMen, famousNamed, fits, known, plainWords, rightMan, sameMan, typedWords, weight } from "./lib/gridPeople";
import { FOR_ITS_OWN, against, axisNames, closest, enough, familiar, likeliest, mostlyCountries, neighbours, unseen } from "./lib/gridWanted";
import {
  expandPlayerDisplayName,
  playerSearchTokens,
} from "./lib/playerSearch";
import {
  acceptedTiersFor,
  DEFAULT_DIFFICULTY,
  difficultyArg,
  difficultyFallbackChain,
  tiersUpFrom,
  type DifficultyLevel,
} from "./lib/gameDifficulty";

const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_GUESSES = 9;
/** A board catalog older than this is rebuilt in the background on next use. */
const BOARD_CATALOG_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Convex arrays hold at most 8192 items; stay well under. */
const BOARD_CATALOG_MAX_ENTRIES = 8000;

/** A club chosen for every grid needs this many well-known ones before the others are left out. */
const ENOUGH_GRIDS = 10;
/** None of these comes again at once. */
const LAST_GRIDS = 40;

type BoardDoc = Doc<"verveGridBoards">;

function isPlayableBoard(board: BoardDoc): boolean {
  return (
    board.cells.length === 9 &&
    board.cells.every((cell) => cell.validPlayerIds.length > 0)
  );
}

function boardTier(board: Pick<BoardDoc, "difficulty">): DifficultyLevel {
  return (board.difficulty as DifficultyLevel | undefined) ?? "hard";
}

async function writeBoardCatalog(
  ctx: MutationCtx,
  sport: string,
  boards: BoardDoc[],
): Promise<void> {
  const entries = boards
    .filter(isPlayableBoard)
    .map((board) => ({ id: board._id, d: boardTier(board), s: against(board), ...(board.templateId === FOR_ITS_OWN ? { o: true } : {}), ...axisNames(board) }));
  // Too many to hold in one doc: no catalog, starts keep the full read.
  const existing = await ctx.db
    .query("verveGridBoardCatalogs")
    .withIndex("by_sport", (q) => q.eq("sport", sport))
    .collect();
  for (const row of existing) await ctx.db.delete(row._id);
  if (entries.length === 0 || entries.length > BOARD_CATALOG_MAX_ENTRIES) return;
  await ctx.db.insert("verveGridBoardCatalogs", { sport, entries, builtAt: Date.now() });
}

export const rebuildBoardCatalog = internalMutation({
  args: { sport: v.string() },
  handler: async (ctx, { sport }) => {
    const boards = await ctx.db
      .query("verveGridBoards")
      .withIndex("by_sport", (q) => q.eq("sport", sport))
      .collect();
    await writeBoardCatalog(ctx, sport, boards);
  },
});

/** Same uniform draw as over the full board list: pick the requested tier's
 *  pool, widening toward "hard" when it is empty. */
function pickFromPool<T>(
  items: T[],
  tierOf: (item: T) => DifficultyLevel,
  requested: DifficultyLevel,
): { item: T; served: DifficultyLevel } | null {
  for (const level of difficultyFallbackChain(requested)) {
    const accepted = acceptedTiersFor(level);
    const pool = items.filter((item) => accepted.has(tierOf(item)));
    if (pool.length > 0) {
      return { item: pool[Math.floor(Math.random() * pool.length)], served: level };
    }
  }
  return null;
}
/** The ones of the level asked for; all when it has none, for pickFromPool to widen. */
function ofTier<T>(items: T[], tierOf: (item: T) => DifficultyLevel, requested: DifficultyLevel): T[] {
  const own = items.filter((item) => acceptedTiersFor(requested).has(tierOf(item)));
  return own.length > 0 ? own : items;
}
const MIN_QUERY_LENGTH = 2;

/**
 * Does this player match the search query? Matches across the player's full
 * token bag (display name + first name + last name), so "Harry Kane" finds a
 * row stored as name "H. Kane" / firstName "Harry Edward" / lastName "Kane",
 * and "Haaland" finds a compound lastName "Braut Haaland". `normalizedQuery`
 * must already be normalizeAnswer()'d by the caller.
 */
function matchesPlayerSearch(player: RosterPlayer, normalizedQuery: string): boolean {
  const tokens = tokensOf(player);
  if (tokens.length === 0) return false;

  // Whole-query substring over the token bag — handles partial single tokens
  // ("fost" → "foster") and contiguous multi-token queries.
  if (tokens.join(" ").includes(normalizedQuery)) return true;

  // Otherwise every query token must hit some name token (prefix or typo-close).
  const queryTokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (queryTokens.length === 0) return false;
  return queryTokens.every((queryToken) => {
    const maxDistance = queryToken.length < 5 ? 1 : 2;
    return tokens.some(
      (token) =>
        token.startsWith(queryToken) ||
        levenshteinDistance(queryToken, token) <= maxDistance,
    );
  });
}

/**
 * Index-range prefixes to scan for a roster search. Stored names/surnames are
 * capitalized ("Jack Butland", "B. Foster" / lastName "Foster"), so we probe
 * the query as typed plus a title-cased variant.
 */
export function buildRosterSearchPrefixes(queryText: string): string[] {
  const trimmed = queryText.trim().replace(/\s+/g, " ");
  if (!trimmed) return [];
  const titleCased = trimmed
    .split(" ")
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word))
    .join(" ");
  return [...new Set([trimmed, titleCased])];
}

type RosterPlayer = {
  externalId: string;
  name: string;
  firstName?: string;
  lastName?: string;
  photo?: string;
  position?: string;
  nationality?: string;
  searchText?: string;
};

/**
 * Every word he can be found by. The stored bag also holds what he is called
 * besides the names in the row: "Kaku" for Alejandro Romero Gamarra.
 */
function tokensOf(player: RosterPlayer): string[] {
  return [...new Set([...playerSearchTokens(player.name, player.firstName, player.lastName), ...(player.searchText?.split(" ").filter(Boolean) ?? [])])];
}

/** The name a player is shown by: the one he is known by, or the table's own. */
function shownName(player: RosterPlayer): string {
  return known(player.externalId)?.name ?? expandPlayerDisplayName(player.name, player.firstName, player.lastName);
}

/**
 * Rank + dedupe + cap full-roster search hits. Pure so the contract can pin it.
 * First whose name is what was typed, then whose shown name it fits, then whose
 * full name; the best known first, so "silva" begins with David and Thiago. Fame
 * says nothing about the box being filled: this stays no answer oracle.
 */
export function rankRosterSearchResults<T extends RosterPlayer>(
  players: T[],
  queryText: string,
  excludedExternalIds: ReadonlySet<string> = new Set(),
  limit = 10,
): T[] {
  const normalized = normalizeAnswer(queryText);
  const typed = typedWords(queryText);
  const seen = new Set<string>();
  const found = players
    .flatMap((player) => {
      const man = sameMan(player.externalId);
      if (seen.has(man) || excludedExternalIds.has(man)) return [];
      const name = plainWords(shownName(player));
      const fit = typed.length > 1 && name.join(" ") === typed.join(" ") ? 0
        : fits(typed, name) ? 1
        : fits(typed, tokensOf(player)) ? 2
        : 3;
      if (fit === 3 && !matchesPlayerSearch(player, normalized)) return [];
      seen.add(man);
      return [{ player, fit, fame: weight(typed, known(man)), leads: name.join(" ").startsWith(typed.join(" ")) ? 0 : 1 }];
    })
    .sort((a, b) => a.fit - b.fit || b.fame - a.fame || a.leads - b.leads || a.player.name.localeCompare(b.player.name));
  // A slip of the finger is only guessed at when little fits as typed.
  const good = found.filter((x) => x.fit < 3);
  return (good.length > 2 ? good : found).slice(0, limit).map((x) => x.player);
}

function getCellRarity(validAnswerCount: number) {
  if (validAnswerCount <= 3) {
    return { rarityTier: "rare", points: 3 };
  }
  if (validAnswerCount <= 10) {
    return { rarityTier: "uncommon", points: 2 };
  }
  return { rarityTier: "common", points: 1 };
}

function publicCellMetadata(cell: { rowIdx: number; colIdx: number; validPlayerIds: string[] }) {
  const validAnswerCount = countMen(cell.validPlayerIds);
  return {
    rowIdx: cell.rowIdx,
    colIdx: cell.colIdx,
    validAnswerCount,
    ...getCellRarity(validAnswerCount),
  };
}

export const startSession = mutation({
  // `wanted`: up to two clubs (or a country) the visitor just looked up, or the one club the player chose for all grids.
  args: { sport: v.string(), difficulty: difficultyArg, wanted: v.optional(v.array(v.string())) },
  handler: async (ctx, { sport, difficulty, wanted }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    // Identity tier: casual mode, no username read anywhere in the run.
    await assertSessionUser(ctx, userId);
    if (sport !== "football") {
      throw new Error("VerveGrid is currently available for football only");
    }

    // Pick the requested difficulty's board pool. Widen toward "hard" if it's
    // empty (e.g. easy/intermediate boards not seeded yet) so a grid always
    // starts. A board with no difficulty tag is treated as "hard".
    const requested: DifficultyLevel = difficulty ?? DEFAULT_DIFFICULTY;
    let servedDifficulty: DifficultyLevel = requested;
    let chosenBoard: BoardDoc | null = null;

    // Fast path: draw from the catalog (one small doc + the chosen board).
    const catalog = await ctx.db
      .query("verveGridBoardCatalogs")
      .withIndex("by_sport", (q) => q.eq("sport", sport))
      .first();
    if (catalog) {
      const tierOf = (e: (typeof catalog.entries)[number]) => e.d as DifficultyLevel;
      // A chosen club with few grids of this level lends from the next ones up: Flamengo has 5 easy ones and 23 in all.
      const club = wanted?.length === 1;
      const asked = wanted?.length
        ? enough(club ? tiersUpFrom(requested) : [acceptedTiersFor(requested)], ENOUGH_GRIDS, (tiers) =>
            closest(catalog.entries.filter((e) => tiers.has(tierOf(e))), (e) => e, wanted.slice(0, 2)))
        : [];
      const everyones = catalog.entries.filter((e) => !e.o);
      const open = requested === "easy" ? familiar(everyones.filter((e) => tierOf(e) === "easy"), (e) => e) : everyones;
      // With the chosen club, the grids whose other names are known too, if there are enough to play on with.
      const known = club && requested === "easy" ? familiar(asked, (e) => e, neighbours(wanted[0])) : asked;
      const pool = asked.length > 0 ? (known.length >= ENOUGH_GRIDS ? known : asked) : open.length > 0 ? open : everyones;
      const had = await ctx.db.query("verveGridSessions").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").take(LAST_GRIDS);
      const left = unseen(pool, (e) => e, had.map(axisNames));
      // Two clubs somebody looked up are given as asked; any other grid is of the sort people play.
      const finished = had.filter((g) => g.remainingGuesses === 0);
      const dealt = had.map((g) => ({ ...axisNames(g), played: g.remainingGuesses < MAX_GUESSES }));
      const likely = asked.length > 0 && !club
        ? left
        : likeliest(mostlyCountries(ofTier(left, tierOf, requested), (e) => e.s, finished.map(against), Math.random), (e) => e, dealt, club ? neighbours(wanted[0]) : []);
      const lent = club && asked.length > 0 ? likely[Math.floor(Math.random() * likely.length)] : null;
      const picked = lent ? { item: lent, served: tierOf(lent) } : pickFromPool(likely, tierOf, requested);
      const board = picked ? await ctx.db.get(picked.item.id) : null;
      if (picked && board && board.sport === sport && isPlayableBoard(board)) {
        chosenBoard = board;
        servedDifficulty = picked.served;
      }
      if (Date.now() - catalog.builtAt > BOARD_CATALOG_MAX_AGE_MS || !chosenBoard) {
        // Claim the refresh first so concurrent starts don't each queue one.
        await ctx.db.patch(catalog._id, { builtAt: Date.now() });
        await ctx.scheduler.runAfter(0, internal.verveGrid.rebuildBoardCatalog, { sport });
      }
    }

    // Slow path (no catalog yet, or the drawn board is gone): read every board.
    if (!chosenBoard) {
      const boards = await ctx.db
        .query("verveGridBoards")
        .withIndex("by_sport", (q) => q.eq("sport", sport))
        .collect();
      if (boards.length === 0) {
        throw new Error("No curated VerveGrid boards are available for this sport");
      }
      const playableBoards = boards.filter(isPlayableBoard);
      if (playableBoards.length === 0) {
        throw new Error("No playable VerveGrid boards are available for this sport");
      }
      // No tier matched at all: any playable board, as before.
      const picked = pickFromPool<BoardDoc>(playableBoards, boardTier, requested) ?? {
        item: playableBoards[Math.floor(Math.random() * playableBoards.length)],
        served: requested,
      };
      chosenBoard = picked.item;
      servedDifficulty = picked.served;
      if (!catalog) await writeBoardCatalog(ctx, sport, boards);
    }

    const cells = chosenBoard.cells.map((cell) => ({
      ...cell,
      validPlayerIds: allAnswers(chosenBoard.rows[cell.rowIdx].key, chosenBoard.cols[cell.colIdx].key, cell.validPlayerIds),
    }));

    const sessionId = await ctx.db.insert("verveGridSessions", {
      userId,
      sport,
      difficulty: servedDifficulty,
      boardTemplateId: chosenBoard.templateId,
      boardAxisFamily: chosenBoard.axisFamily,
      rows: chosenBoard.rows,
      cols: chosenBoard.cols,
      cells: cells.map((cell) => ({
        ...cell,
        guessedPlayerId: undefined,
        guessedPlayerName: undefined,
        correct: undefined,
      })),
      remainingGuesses: MAX_GUESSES,
      correctCount: 0,
      status: "active",
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    return {
      sessionId,
      difficulty: servedDifficulty,
      boardTemplateId: chosenBoard.templateId,
      boardAxisFamily: chosenBoard.axisFamily,
      rows: chosenBoard.rows,
      cols: chosenBoard.cols,
      cells: cells.map(publicCellMetadata),
      remainingGuesses: MAX_GUESSES,
      correctCount: 0,
    };
  },
});

export const searchPlayers = query({
  args: {
    queryText: v.string(),
    sport: v.string(),
    sessionId: v.optional(v.id("verveGridSessions")),
    cellIndex: v.optional(v.number()),
  },
  handler: async (ctx, { queryText, sport, sessionId, cellIndex }) => {
    if (queryText.length < MIN_QUERY_LENGTH) {
      return [];
    }

    // Search spans the FULL roster — never the cell's valid answers. Whether a
    // pick counts is only decided server-side on lock-in (submitGuess), so the
    // search box can't be used as an answer oracle.
    const usedPlayerIds = new Set<string>();
    if (sessionId !== undefined && cellIndex !== undefined) {
      const userId = await getAuthUserId(ctx);
      if (!userId) return [];
      const session = await ctx.db.get(sessionId);
      if (!session || session.sport !== sport) {
        return [];
      }
      if (session.userId && session.userId !== userId) {
        return [];
      }
      if (Date.now() > session.expiresAt || session.status !== "active") {
        return [];
      }
      for (const [index, gridCell] of session.cells.entries()) {
        if (index !== cellIndex && gridCell.correct === true && typeof gridCell.guessedPlayerId === "string") {
          usedPlayerIds.add(sameMan(gridCell.guessedPlayerId));
        }
      }
    }

    // Gather a candidate pool, then let rankRosterSearchResults decide relevance.
    const candidatesById = new Map<string, RosterPlayer>();
    const wanted = new Set<string>();
    const addCandidate = (player: RosterPlayer) => {
      // His second row stands for the first, which is fetched below.
      if (sameMan(player.externalId) === player.externalId) candidatesById.set(player.externalId, player);
      else wanted.add(sameMan(player.externalId));
    };

    // (1) Full-text search index over `searchText` (name + firstName + lastName
    // tokens). This is what makes "Harry Kane" / "Jude Bellingham" / "Haaland"
    // (compound lastName "Braut Haaland") findable — a prefix scan over the
    // abbreviated `name`/`lastName` alone can't reach them.
    const normalizedQuery = normalizeAnswer(queryText);
    if (normalizedQuery) {
      const searchHits = await ctx.db
        .query("sportsPlayers")
        .withSearchIndex("search_text", (q) =>
          q.search("searchText", normalizedQuery).eq("sport", sport),
        )
        .take(64);
      for (const player of searchHits) addCandidate(player);
    }

    // (2) Legacy prefix scans over name/lastName. Kept as a robust fallback that
    // also covers any rows not yet carrying `searchText` (pre-backfill window).
    for (const prefix of buildRosterSearchPrefixes(queryText)) {
      const upperBound = `${prefix}￿`;
      const byName = await ctx.db
        .query("sportsPlayers")
        .withIndex("by_sport_name", (q) =>
          q.eq("sport", sport).gte("name", prefix).lt("name", upperBound),
        )
        .take(25);
      const byLastName = await ctx.db
        .query("sportsPlayers")
        .withIndex("by_sport_lastName", (q) =>
          q.eq("sport", sport).gte("lastName", prefix).lt("lastName", upperBound),
        )
        .take(25);
      for (const player of [...byName, ...byLastName]) addCandidate(player);
    }

    // (3) The best known men of that name, by their own rows: a common surname
    // has hundreds, and the scans above stop long before Lautaro Martínez.
    for (const p of famousNamed(queryText, 10)) wanted.add(p.externalId);
    const rows = await Promise.all(
      [...wanted]
        .filter((id) => !candidatesById.has(id))
        .map((id) => ctx.db.query("sportsPlayers").withIndex("by_external_id", (q) => q.eq("externalId", id)).first()),
    );
    for (const player of rows) if (player?.sport === sport) candidatesById.set(player.externalId, player);

    return rankRosterSearchResults(
      [...candidatesById.values()],
      queryText,
      new Set<string>(),
    ).map((player) => ({
      // Shown, but not to pick: he fills another box already.
      used: usedPlayerIds.has(sameMan(player.externalId)) || undefined,
      externalId: player.externalId,
      // Show the recognisable full name ("Harry Kane"), not the stored "H. Kane".
      name: shownName(player),
      photo: player.photo,
      position: player.position,
      nationality: player.nationality,
    }));
  },
});

export const submitGuess = mutation({
  args: {
    sessionId: v.id("verveGridSessions"),
    cellIndex: v.number(),
    playerExternalId: v.string(),
    playerName: v.string(),
  },
  handler: async (ctx, { sessionId, cellIndex, playerExternalId, playerName }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    if (session.userId && session.userId !== userId) {
      throw new Error("Not authorized");
    }
    if (session.status !== "active") throw new Error("Game is not active");
    if (Date.now() > session.expiresAt) {
      await ctx.db.patch(sessionId, { status: "completed" });
      throw new Error("Session expired");
    }
    if (session.remainingGuesses <= 0) throw new Error("No guesses remaining");

    const cells = [...session.cells];
    const cell = cells[cellIndex];
    if (!cell) throw new Error("Invalid cell index");
    if (cell.correct !== undefined) throw new Error("Cell already answered");

    const alreadyUsed = cells.some(
      (gridCell, index) =>
        index !== cellIndex &&
        gridCell.guessedPlayerId !== undefined &&
        sameMan(gridCell.guessedPlayerId) === sameMan(playerExternalId) &&
        gridCell.correct === true,
    );
    if (alreadyUsed) {
      return { correct: false, alreadyUsed: true, remainingGuesses: session.remainingGuesses };
    }

    const man = rightMan(cell.validPlayerIds, playerExternalId);
    const correct = man !== null;
    const newRemaining = session.remainingGuesses - 1;
    const newCorrectCount = correct ? session.correctCount + 1 : session.correctCount;

    cells[cellIndex] = {
      ...cell,
      guessedPlayerId: man ?? playerExternalId,
      guessedPlayerName: playerName,
      correct,
    };

    const allSolved = newCorrectCount === 9;
    const noGuesses = newRemaining <= 0;
    const newStatus = allSolved || noGuesses ? "completed" : "active";

    if (newStatus === "completed") {
      await incrementTotalGames(ctx, userId);
    }

    await ctx.db.patch(sessionId, {
      cells,
      remainingGuesses: newRemaining,
      correctCount: newCorrectCount,
      status: newStatus,
    });

    return {
      correct,
      alreadyUsed: false,
      remainingGuesses: newRemaining,
      correctCount: newCorrectCount,
      gameOver: newStatus === "completed",
      allSolved,
    };
  },
});

export const penalizeTabSwitch = mutation({
  args: { sessionId: v.id("verveGridSessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    if (session.userId && session.userId !== userId) {
      throw new Error("Not authorized");
    }
    if (session.status !== "active") {
      return {
        penalized: false,
        gameOver: true,
        correctCount: session.correctCount,
      };
    }

    await incrementTotalGames(ctx, userId);
    await ctx.db.patch(sessionId, { status: "completed" });
    return {
      penalized: true,
      gameOver: true,
      correctCount: session.correctCount,
    };
  },
});

export const getSession = query({
  args: { sessionId: v.id("verveGridSessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const session = await ctx.db.get(sessionId);
    if (!session) return null;
    if (session.userId && session.userId !== userId) return null;

    // validPlayerIds per cell is the answer pool — never return it.
    // Clients only need to know what they've guessed so far.
    return {
      _id: session._id,
      sport: session.sport,
      boardTemplateId: session.boardTemplateId,
      boardAxisFamily: session.boardAxisFamily,
      rows: session.rows,
      cols: session.cols,
      cells: session.cells.map((cell) => ({
        rowIdx: cell.rowIdx,
        colIdx: cell.colIdx,
        validAnswerCount: countMen(cell.validPlayerIds),
        ...getCellRarity(countMen(cell.validPlayerIds)),
        guessedPlayerId: cell.guessedPlayerId,
        guessedPlayerName: cell.guessedPlayerName,
        correct: cell.correct,
      })),
      remainingGuesses: session.remainingGuesses,
      correctCount: session.correctCount,
      status:
        session.status === "active" && Date.now() > session.expiresAt
          ? "completed"
          : session.status,
      expiresAt: session.expiresAt,
    };
  },
});
