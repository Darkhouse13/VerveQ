import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { dealRun, isFollowed, setsToTry, shownName } from "./lib/higherLowerDeal";
import { v } from "convex/values";
import { incrementTotalGames } from "./lib/playCount";
import { getAuthUserId } from "@convex-dev/auth/server";
import { assertSessionUser } from "./lib/authz";
import {
  DEFAULT_DIFFICULTY,
  difficultyArg,
  difficultyFallbackChain,
  type DifficultyLevel,
} from "./lib/gameDifficulty";

const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour

// League/competition contextKeys allowed per difficulty (a CEILING — each tier
// also includes the easier ones). "hard" applies no filter (every pool).
//   easy:   Premier League, La Liga, Bundesliga, Champions League
//   medium: + Serie A, Ligue 1, Eredivisie, Europa League, Euro, World Cup
//   hard:   everything (adds Copa America, Conference League, …)
const HL_EASY_CONTEXTS = new Set([
  "league:fb_39", // Premier League
  "league:fb_140", // La Liga
  "league:fb_78", // Bundesliga
  "league:fb_2", // Champions League
]);
const HL_MEDIUM_CONTEXTS = new Set([
  ...HL_EASY_CONTEXTS,
  "league:fb_135", // Serie A
  "league:fb_61", // Ligue 1
  "league:fb_88", // Eredivisie
  "league:fb_3", // Europa League
  "league:fb_4", // Euro Championship
  "league:fb_1", // World Cup
]);

/** Allowed pool contextKeys for a tier, or null for "hard" (no restriction). */
function allowedContextsFor(level: DifficultyLevel): Set<string> | null {
  if (level === "easy") return HL_EASY_CONTEXTS;
  if (level === "intermediate") return HL_MEDIUM_CONTEXTS;
  return null;
}

// Human-readable labels for context keys (league IDs -> display names)
const CONTEXT_KEY_LABELS: Record<string, string> = {
  "league:fb_39": "Premier League",
  "league:fb_140": "La Liga",
  "league:fb_135": "Serie A",
  "league:fb_78": "Bundesliga",
  "league:fb_61": "Ligue 1",
  "league:fb_2": "Champions League",
  "league:fb_3": "Europa League",
  "league:fb_848": "Conference League",
  "league:fb_1": "World Cup",
  "league:fb_4": "Euro Championship",
  "league:fb_9": "Copa America",
  "league:fb_15": "FIFA Club World Cup",
  career: "Career",
};

type HigherLowerPoolDoc = {
  externalId: string;
  sport: string;
  entityType: string;
  statKey: string;
  contextKey: string;
  contextLabel: string;
  factCount: number;
  distinctValueCount: number;
  minValue: number;
  maxValue: number;
  season?: number;
};

type HigherLowerFactDoc = {
  externalId: string;
  sport: string;
  poolKey: string;
  entityType: string;
  entityId: string;
  entityName: string;
  statKey: string;
  contextKey: string;
  value: number;
  season?: number;
};

/** Shuffle an array in place (Fisher-Yates). */
function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickDifferentValuePair(
  facts: HigherLowerFactDoc[],
): [HigherLowerFactDoc, HigherLowerFactDoc] | null {
  if (facts.length < 2) return null;

  const shuffled = shuffle([...facts]);
  const factA = shuffled[0];
  const differentValueFacts = shuffled.filter(
    (fact) => fact.externalId !== factA.externalId && fact.value !== factA.value,
  );
  if (differentValueFacts.length === 0) return null;

  const factB =
    differentValueFacts[Math.floor(Math.random() * differentValueFacts.length)];
  return [factA, factB];
}

function buildSeenFactIds(
  session: {
    currentFactAId: string;
    currentFactBId: string;
    seenFactIds?: string[];
  },
): Set<string> {
  return new Set([
    ...(session.seenFactIds ?? []),
    session.currentFactAId,
    session.currentFactBId,
  ]);
}

function buildSeenEntityIds(
  session: {
    currentFactAId: string;
    currentFactBId: string;
    seenEntityIds?: string[];
  },
  facts: HigherLowerFactDoc[],
): Set<string> {
  const seenEntityIds = new Set(session.seenEntityIds ?? []);
  const factById = new Map(facts.map((fact) => [fact.externalId, fact]));
  const currentFactA = factById.get(session.currentFactAId);
  const currentFactB = factById.get(session.currentFactBId);

  if (currentFactA) seenEntityIds.add(currentFactA.entityId);
  if (currentFactB) seenEntityIds.add(currentFactB.entityId);

  return seenEntityIds;
}

// Facts a single guess may read from the deck before falling back to the
// full pool scan (which also decides "pool exhausted" exactly).
const DECK_MAX_READS = 12;
// Convex arrays hold at most 8192 values; pools are far smaller.
const DECK_MAX_SIZE = 8000;

function buildDeck(facts: HigherLowerFactDoc[], exclude: string[]): string[] {
  return shuffle(
    facts.filter((f) => !exclude.includes(f.externalId)).map((f) => f.externalId),
  ).slice(0, DECK_MAX_SIZE);
}

/** Next valid card from the session's deck, or null → caller scans the pool. */
async function drawFromDeck(
  ctx: MutationCtx,
  session: Doc<"higherLowerSessions">,
  poolKey: string,
  seenFactIds: Set<string>,
  seenEntityIds: Set<string>,
): Promise<{ fact: HigherLowerFactDoc | null; nextPos: number } | null> {
  if (!session.deckId) return null;
  const deck = await ctx.db.get(session.deckId);
  if (!deck) return null;
  let pos = session.deckPos ?? 0;
  let reads = 0;
  for (; pos < deck.factIds.length && reads < DECK_MAX_READS; pos += 1) {
    const id = deck.factIds[pos];
    if (
      id === session.currentFactAId ||
      id === session.currentFactBId ||
      seenFactIds.has(id)
    ) {
      continue;
    }
    reads += 1;
    const fact = await ctx.db
      .query("higherLowerFacts")
      .withIndex("by_external_id", (q) => q.eq("externalId", id))
      .first();
    if (
      !fact ||
      fact.poolKey !== poolKey ||
      seenEntityIds.has(fact.entityId) ||
      // A tie with the current card is skipped here but stays unseen, so the
      // full-scan fallback can still serve it later.
      fact.value === session.playerBValue
    ) {
      continue;
    }
    return { fact, nextPos: pos + 1 };
  }
  return { fact: null, nextPos: pos };
}

/** Runs looked through, once, for a player from before the best was kept. */
const BEST_LOOK_BACK = 700;

/**
 * Keeps the player's longest run and gives the one to beat: the best before
 * `ended`, null when there was no other run.
 */
async function keepBest(
  ctx: MutationCtx,
  userId: Id<"users">,
  ended: { _id: Id<"higherLowerSessions">; score: number },
): Promise<number | null> {
  const user = await ctx.db.get(userId);
  if (!user) return null;
  let best = user.higherLowerBest ?? null;
  if (best === null) {
    const runs = await ctx.db
      .query("higherLowerSessions")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(BEST_LOOK_BACK);
    for (const run of runs) if (run._id !== ended._id) best = Math.max(best ?? 0, run.score);
  }
  if (user.higherLowerBest === undefined || ended.score > user.higherLowerBest) {
    await ctx.db.patch(userId, { higherLowerBest: Math.max(best ?? 0, ended.score) });
  }
  return best;
}

async function dropDeck(
  ctx: MutationCtx,
  session: Pick<Doc<"higherLowerSessions">, "deckId">,
): Promise<void> {
  if (!session.deckId) return;
  if (await ctx.db.get(session.deckId)) await ctx.db.delete(session.deckId);
}

async function getEntityImage(
  ctx: MutationCtx,
  fact: { entityType: string; entityId: string },
): Promise<string | undefined> {
  if (fact.entityType === "player") {
    const player = await ctx.db
      .query("sportsPlayers")
      .withIndex("by_external_id", (q) => q.eq("externalId", fact.entityId))
      .first();
    return player?.photo ?? undefined;
  }

  if (fact.entityType === "team") {
    const team = await ctx.db
      .query("sportsTeams")
      .withIndex("by_external_id", (q) => q.eq("externalId", fact.entityId))
      .first();
    return team?.logo ?? undefined;
  }

  return undefined;
}

const POOL_CATALOG_MAX_AGE_MS = 60 * 60 * 1000;
const POOL_CATALOG_MAX_ENTRIES = 8000;

async function writePoolCatalog(
  ctx: MutationCtx,
  sport: string,
  pools: Array<{ externalId: string; contextKey: string }>,
): Promise<void> {
  const existing = await ctx.db
    .query("higherLowerPoolCatalogs")
    .withIndex("by_sport", (q) => q.eq("sport", sport))
    .collect();
  for (const row of existing) await ctx.db.delete(row._id);
  if (pools.length === 0 || pools.length > POOL_CATALOG_MAX_ENTRIES) return;
  await ctx.db.insert("higherLowerPoolCatalogs", {
    sport,
    entries: pools.map((p) => ({ k: p.externalId, c: p.contextKey })),
    builtAt: Date.now(),
  });
}

export const rebuildPoolCatalog = internalMutation({
  args: { sport: v.string() },
  handler: async (ctx, { sport }) => {
    const pools = await ctx.db
      .query("higherLowerPools")
      .withIndex("by_sport", (q) => q.eq("sport", sport))
      .collect();
    await writePoolCatalog(ctx, sport, pools);
  },
});

export const startSession = mutation({
  args: { sport: v.string(), difficulty: difficultyArg },
  handler: async (ctx, { sport, difficulty }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    // Identity tier: casual mode, no username read anywhere in the run.
    await assertSessionUser(ctx, userId);
    if (sport !== "football") {
      throw new Error("Higher or Lower is currently available for football only");
    }

    // One open run per player: a new start closes the last ones and drops
    // their decks, so repeated starts can't pile up server-side state.
    const recent = await ctx.db
      .query("higherLowerSessions")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(3);
    for (const prev of recent) {
      if (prev.status !== "active") continue;
      if (prev.score > 0) await keepBest(ctx, userId, prev);
      await ctx.db.patch(prev._id, { status: "game_over" });
      await dropDeck(ctx, prev);
    }

    // Pool keys from the catalog (one small doc) when there is one; the
    // pool doc itself is read only for the pool that gets picked. No catalog
    // → read every pool (and write the catalog from them).
    const catalog = await ctx.db
      .query("higherLowerPoolCatalogs")
      .withIndex("by_sport", (q) => q.eq("sport", sport))
      .first();
    let approvedPools: Array<{ externalId: string; contextKey: string; doc?: HigherLowerPoolDoc }>;
    if (catalog && catalog.entries.length > 0) {
      approvedPools = catalog.entries.map((e) => ({ externalId: e.k, contextKey: e.c }));
      if (Date.now() - catalog.builtAt > POOL_CATALOG_MAX_AGE_MS) {
        // Claim the refresh first so concurrent starts don't each queue one.
        await ctx.db.patch(catalog._id, { builtAt: Date.now() });
        await ctx.scheduler.runAfter(0, internal.higherLower.rebuildPoolCatalog, { sport });
      }
    } else {
      const pools = await ctx.db
        .query("higherLowerPools")
        .withIndex("by_sport", (q) => q.eq("sport", sport))
        .collect();
      if (!catalog) await writePoolCatalog(ctx, sport, pools);
      approvedPools = pools.map((doc) => ({ externalId: doc.externalId, contextKey: doc.contextKey, doc }));
    }

    if (approvedPools.length === 0) {
      throw new Error("No approved Higher or Lower pools available");
    }

    // Restrict the pool to the requested difficulty's leagues, widening toward
    // "hard" if that tier yields no usable (non-tie) pool so a game can always
    // start.
    const requested: DifficultyLevel = difficulty ?? DEFAULT_DIFFICULTY;
    let servedDifficulty: DifficultyLevel = requested;
    let selectedPool: HigherLowerPoolDoc | null = null;
    let factA: HigherLowerFactDoc | null = null;
    let factB: HigherLowerFactDoc | null = null;
    let poolFacts: HigherLowerFactDoc[] = [];
    let dealt: HigherLowerFactDoc[] | null = null;
    const read = new Map<string, HigherLowerFactDoc[]>();

    for (const level of difficultyFallbackChain(requested)) {
      const allowed = allowedContextsFor(level);
      const tierPools = allowed
        ? approvedPools.filter((pool) => allowed.has(pool.contextKey))
        : approvedPools;

      // Sets with players people know come first; a few tries, then any set.
      const followed = level === "hard" ? tierPools : tierPools.filter((pool) => isFollowed(pool.externalId));
      const order = [...setsToTry(shuffle([...followed])).map((pool) => ({ pool, knownOnly: true })), ...shuffle([...tierPools]).map((pool) => ({ pool, knownOnly: false }))];

      for (const { pool, knownOnly } of order) {
        const facts =
          read.get(pool.externalId) ??
          (await ctx.db
            .query("higherLowerFacts")
            .withIndex("by_pool_key", (q) => q.eq("poolKey", pool.externalId))
            .collect());
        read.set(pool.externalId, facts);
        const run = knownOnly ? dealRun(facts) : null;
        if (knownOnly && !run) continue;
        const pair = run ? ([run[0], run[1]] as [HigherLowerFactDoc, HigherLowerFactDoc]) : pickDifferentValuePair(facts);
        if (!pair) continue;
        const poolDoc =
          pool.doc ??
          (await ctx.db
            .query("higherLowerPools")
            .withIndex("by_external_id", (q) => q.eq("externalId", pool.externalId))
            .first());
        // Gone since the catalog was built: try the next pool.
        if (!poolDoc || poolDoc.sport !== sport) continue;

        selectedPool = poolDoc;
        poolFacts = facts;
        dealt = run;
        [factA, factB] = pair;
        servedDifficulty = level;
        break;
      }
      if (selectedPool) break;
    }

    if (!selectedPool || !factA || !factB) {
      throw new Error("No approved Higher or Lower pools with non-tie pairs");
    }

    const playerAPhoto = await getEntityImage(ctx, factA);
    const playerBPhoto = await getEntityImage(ctx, factB);

    const deckId = await ctx.db.insert("higherLowerDecks", {
      factIds: dealt
        ? dealt.slice(2, 2 + DECK_MAX_SIZE).map((f) => f.externalId)
        : buildDeck(poolFacts, [factA.externalId, factB.externalId]),
    });

    const sessionId = await ctx.db.insert("higherLowerSessions", {
      userId,
      sport,
      difficulty: servedDifficulty,
      score: 0,
      streak: 0,
      seenFactIds: [factA.externalId, factB.externalId],
      seenEntityIds: [factA.entityId, factB.entityId],
      currentFactAId: factA.externalId,
      currentFactBId: factB.externalId,
      currentStatKey: factA.statKey,
      currentContext: factA.contextKey,
      currentEntityType: factA.entityType,
      currentSeason: factA.season ?? undefined,
      currentFullContextKey: selectedPool.externalId,
      playerAName: shownName(factA),
      playerBName: shownName(factB),
      playerAValue: factA.value,
      playerBValue: factB.value,
      playerAPhoto,
      playerBPhoto,
      status: "active",
      expiresAt: Date.now() + SESSION_TTL_MS,
      deckId,
      deckPos: 0,
    });

    return {
      sessionId,
      difficulty: servedDifficulty,
      statKey: factA.statKey,
      context: factA.contextKey,
      contextLabel:
        selectedPool.contextLabel ||
        CONTEXT_KEY_LABELS[factA.contextKey] ||
        factA.contextKey,
      entityType: factA.entityType,
      season: factA.season ?? undefined,
      playerAName: shownName(factA),
      playerBName: shownName(factB),
      playerAValue: factA.value,
      playerAPhoto,
      playerBPhoto,
      score: 0,
      streak: 0,
    };
  },
});

export const makeGuess = mutation({
  args: {
    sessionId: v.id("higherLowerSessions"),
    guess: v.union(v.literal("higher"), v.literal("lower")),
  },
  handler: async (ctx, { sessionId, guess }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    if (session.userId && session.userId !== userId) {
      throw new Error("Not authorized");
    }
    if (session.status === "game_over") throw new Error("Game is over");
    if (Date.now() > session.expiresAt) {
      await ctx.db.patch(sessionId, { status: "game_over" });
      await dropDeck(ctx, session);
      throw new Error("Session expired");
    }

    const { playerAValue, playerBValue } = session;
    const isHigher = playerBValue > playerAValue;
    const correct = guess === "higher" ? isHigher : !isHigher;

    if (!correct) {
      await incrementTotalGames(ctx, userId);
      const best = await keepBest(ctx, userId, session);
      await ctx.db.patch(sessionId, { status: "game_over" });
      await dropDeck(ctx, session);
      return {
        correct: false,
        playerBValue,
        score: session.score,
        streak: session.streak,
        gameOver: true,
        best,
      };
    }

    // Correct - B becomes A, pick new B
    const newScore = session.score + 1;
    const newStreak = session.streak + 1;

    const poolKey = session.currentFullContextKey;
    if (!poolKey) {
      throw new Error("Session is missing an approved Higher or Lower pool");
    }

    const pool = await ctx.db
      .query("higherLowerPools")
      .withIndex("by_external_id", (q) => q.eq("externalId", poolKey))
      .first();
    if (!pool) {
      throw new Error("Approved Higher or Lower pool not found");
    }

    const seenFactIds = buildSeenFactIds(session);

    // Fast path: the next card of the run's shuffled deck (a few reads).
    // Deck sessions record every served entity in seenEntityIds.
    const drawn = await drawFromDeck(
      ctx,
      session,
      poolKey,
      seenFactIds,
      new Set(session.seenEntityIds ?? []),
    );
    let newFactB: HigherLowerFactDoc | null = drawn?.fact ?? null;
    let seenEntityIds = new Set(session.seenEntityIds ?? []);

    if (!newFactB) {
      // Slow path (pre-deck sessions, or deck used up): scan the whole pool.
      // This is also what decides "pool exhausted", exactly as before.
      const candidates = await ctx.db
        .query("higherLowerFacts")
        .withIndex("by_pool_key", (q) => q.eq("poolKey", poolKey))
        .collect();
      seenEntityIds = buildSeenEntityIds(session, candidates);
      const unseenValidCandidates = candidates.filter(
        (fact) =>
          fact.externalId !== session.currentFactBId &&
          fact.externalId !== session.currentFactAId &&
          !seenFactIds.has(fact.externalId) &&
          !seenEntityIds.has(fact.entityId) &&
          fact.value !== session.playerBValue,
      );
      if (unseenValidCandidates.length > 0) {
        newFactB =
          unseenValidCandidates[
            Math.floor(Math.random() * unseenValidCandidates.length)
          ];
      }
    }

    if (!newFactB) {
      // Pool exhausted without a valid unseen non-tie candidate.
      await incrementTotalGames(ctx, userId);
      const best = await keepBest(ctx, userId, { _id: sessionId, score: newScore });
      await ctx.db.patch(sessionId, {
        score: newScore,
        streak: newStreak,
        status: "game_over",
      });
      await dropDeck(ctx, session);
      return {
        correct: true,
        playerBValue,
        score: newScore,
        streak: newStreak,
        gameOver: true,
        endReason: "pool_exhausted",
        best,
      };
    }

    const newBPhoto = await getEntityImage(ctx, newFactB);

    await ctx.db.patch(sessionId, {
      score: newScore,
      streak: newStreak,
      seenFactIds: [...seenFactIds, newFactB.externalId],
      seenEntityIds: [...seenEntityIds, newFactB.entityId],
      currentFactAId: session.currentFactBId,
      currentFactBId: newFactB.externalId,
      playerAName: session.playerBName,
      playerBName: shownName(newFactB),
      playerAValue: session.playerBValue,
      playerBValue: newFactB.value,
      playerAPhoto: session.playerBPhoto,
      playerBPhoto: newBPhoto,
      currentContext: newFactB.contextKey,
      ...(drawn ? { deckPos: drawn.nextPos } : {}),
    });

    return {
      correct: true,
      playerBValue,
      score: newScore,
      streak: newStreak,
      gameOver: false,
      nextPlayerAName: session.playerBName,
      nextPlayerAValue: session.playerBValue,
      nextPlayerAPhoto: session.playerBPhoto,
      nextPlayerBName: shownName(newFactB),
      nextPlayerBPhoto: newBPhoto,
      statKey: session.currentStatKey,
      context: newFactB.contextKey,
      contextLabel:
        pool.contextLabel ||
        CONTEXT_KEY_LABELS[newFactB.contextKey] ||
        newFactB.contextKey,
      entityType: session.currentEntityType,
      season: session.currentSeason,
    };
  },
});

export const penalizeTabSwitch = mutation({
  args: { sessionId: v.id("higherLowerSessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    if (session.userId && session.userId !== userId) {
      throw new Error("Not authorized");
    }
    if (session.status === "game_over") {
      return { penalized: false, gameOver: true, score: session.score };
    }

    await incrementTotalGames(ctx, userId);
    await ctx.db.patch(sessionId, { status: "game_over" });
    await dropDeck(ctx, session);
    return { penalized: true, gameOver: true, score: session.score };
  },
});

export const getSession = query({
  args: { sessionId: v.id("higherLowerSessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const session = await ctx.db.get(sessionId);
    if (!session) return null;
    if (session.userId && session.userId !== userId) return null;

    const expired = Date.now() > session.expiresAt;
    const fact = await ctx.db
      .query("higherLowerFacts")
      .withIndex("by_external_id", (q) => q.eq("externalId", session.currentFactAId))
      .first();
    const pool = fact
      ? await ctx.db
          .query("higherLowerPools")
          .withIndex("by_external_id", (q) => q.eq("externalId", fact.poolKey))
          .first()
      : null;
    return {
      _id: session._id,
      sport: session.sport,
      score: session.score,
      streak: session.streak,
      status: expired ? "game_over" : session.status,
      playerAName: session.playerAName,
      playerAValue: session.playerAValue,
      playerAPhoto: session.playerAPhoto,
      playerBName: session.playerBName,
      playerBPhoto: session.playerBPhoto,
      currentStatKey: session.currentStatKey,
      currentContext: session.currentContext,
      contextLabel: pool?.contextLabel || CONTEXT_KEY_LABELS[session.currentContext] || session.currentContext,
      currentEntityType: session.currentEntityType,
      currentSeason: session.currentSeason,
      expiresAt: session.expiresAt,
    };
  },
});
