import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

// ── THE DRAW shared validators ──
// Mirror the frozen engine CONTRACT v1.0 shapes (app/src/lib/drawEngine/
// types.ts): Card, FixtureModifier, Fixture, Choice, RoundBreakdown. The
// engine contract may only grow additively, so these track it exactly.
const drawPosition = v.union(
  v.literal("GK"),
  v.literal("DEF"),
  v.literal("MID"),
  v.literal("ATT"),
);

const drawCardSnapshot = v.object({
  id: v.string(),
  name: v.string(),
  rating: v.number(),
  clubs: v.array(v.string()),
  nation: v.string(),
  era: v.string(),
  eraIndex: v.number(),
  position: drawPosition,
});

const drawFixtureModifier = v.object({
  kind: v.union(
    v.literal("position"),
    v.literal("club"),
    v.literal("nation"),
    v.literal("era"),
    v.literal("eraBefore"),
    v.literal("eraAtLeast"),
  ),
  value: v.union(v.string(), v.number()),
  mult: v.number(),
});

const drawFixture = v.object({
  index: v.number(),
  archetypeId: v.string(),
  modifiers: v.array(drawFixtureModifier),
  threshold: v.number(),
  isBoss: v.boolean(),
});

const drawChoice = v.union(
  v.object({ type: v.literal("pick"), offerIndex: v.number() }),
  v.object({ type: v.literal("bench"), squadIndex: v.number() }),
  v.object({ type: v.literal("bank") }),
  v.object({ type: v.literal("push") }),
);

const drawRoundBreakdown = v.object({
  fixtureIndex: v.number(),
  threshold: v.number(),
  benchedCardId: v.string(),
  baseSum: v.number(),
  synergies: v.array(
    v.object({
      family: v.union(v.literal("club"), v.literal("nation"), v.literal("era")),
      tag: v.string(),
      chain: v.number(),
      mult: v.number(),
    }),
  ),
  synergyMult: v.number(),
  score: v.number(),
  cleared: v.boolean(),
  cards: v.array(
    v.object({
      cardId: v.string(),
      rating: v.number(),
      form: v.number(),
      fixtureMult: v.number(),
      contribution: v.number(),
    }),
  ),
});

export default defineSchema({
  ...authTables,

  users: defineTable({
    // Set by ensureProfile after auth; optional because Convex Auth
    // creates the doc first with only { isAnonymous: true }.
    username: v.optional(v.string()),
    displayName: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    isGuest: v.optional(v.boolean()),
    isAnonymous: v.optional(v.boolean()),
    anonymousOnboardingIpPermitId: v.optional(v.id("anonymousOnboardingIpPermits")),
    totalGames: v.optional(v.number()),
    // Daily play streak — consecutive UTC days with ≥1 completed run, updated
    // at game completion via lib/streaks. `currentStreak` is only live while
    // `lastPlayedDay` is today/yesterday; readers report 0 for older values.
    lastPlayedDay: v.optional(v.number()),
    currentStreak: v.optional(v.number()),
    bestStreak: v.optional(v.number()),
    // Longest Higher or Lower run, kept as runs end (higherLower.keepBest).
    higherLowerBest: v.optional(v.number()),
    approvedQuestionsCount: v.optional(v.number()),
    // Set once the one-time Quiz Master backfill scan of gameSessions has run
    // for this user; afterwards only the just-completed quiz is checked
    // (lib/achievementUnlock.ts).
    quizMasterBackfilled: v.optional(v.boolean()),
    // User's preferred Daily Challenge subject (a CLIENT_SPORTS value:
    // football/basketball/tennis/knowledge). Optional ⇒ unset means the
    // Daily defaults to football. Set via users.setPreferredDailySport and
    // read off api.users.me on the client.
    preferredDailySport: v.optional(v.string()),
    // Updated (debounced) by funnel.sessionHeartbeat on app load; used for
    // retention metrics like D7-of-defeated-players.
    lastSeenAt: v.optional(v.number()),
    // Convex Auth fields
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    // Set when the player deleted their account (accountDeletion.ts): the doc
    // stays as an empty tombstone so shared records (duels, crews, votes)
    // keep a valid id, but holds no name, email or progress.
    deletedAt: v.optional(v.number()),
  }).index("by_username", ["username"]),

  // ── Drop-Test funnel instrumentation (insert-only, no PII) ──
  // actor is "user:<userId>", "guest:<hashedGuestToken>" (never a raw token),
  // or "anon" for pre-identity link taps. refChallengerId is the upstream
  // challenger the event is attributed to: the duel's challenger for
  // link_tap / link_opened / guest_play_started / first_match_complete /
  // defeated_player_return, and the actor's own recruiter for
  // challenge_issued — which is what lets a query rebuild the
  // captain → gen1 → gen2 chain.
  // link_tap is the anon /s/d/ HTTP hit (no auth context) feeding
  // dropTestMetrics. link_opened is the AUTH-AWARE open: it fires from
  // duels.getByLinkCode once a recipient reaches the duel screen, and because
  // the challenger-self path throws upstream, a captain opening their own link
  // never logs one. dropLoopMetrics counts link_opened (not link_tap) for
  // opens, so M1/M2 exclude captain self-opens and the two never double-count.
  // guest_play_started fires when a link-duel RECIPIENT (opponent side)
  // submits their first answer; it splits non-completions into never-played
  // vs played-but-quit, giving funnel.dropLoopMetrics its play-rate and
  // completion-rate denominators (the one event the M1–M4 readout adds).
  funnelEvents: defineTable({
    type: v.union(
      v.literal("link_tap"),
      v.literal("link_opened"),
      v.literal("challenge_issued"),
      v.literal("guest_play_started"),
      v.literal("first_match_complete"),
      v.literal("defeated_player_return"),
      // Cold-entry taste round (client-only landing game). Fired server-side
      // via funnel.recordTasteRoundEvent; actor is an anonymous guest: session.
      v.literal("taste_round_started"),
      v.literal("taste_round_completed"),
      // Career Path top-of-funnel (the marketed, guest-playable mode — the
      // target of the /play short link). Fired via
      // funnel.recordCareerPathEvent; actor is the same anonymous cold-session
      // token as the taste round, hashed in its own namespace.
      v.literal("career_path_started"),
      v.literal("career_path_completed"),
      // THE DRAW (Convex serving ticket A). Emitted from convex/draw.ts at
      // run start, each draft pick, each bench pick, and completion (one of
      // bank/bust/fullclear). draw_replay_reject is the B2 replay-gate audit
      // trail: a completed choiceLog whose regenerated-board replay disagreed
      // with the stored board snapshot (set/config drift or tampering).
      v.literal("draw_start"),
      v.literal("draw_pick"),
      v.literal("draw_bench"),
      v.literal("draw_bank"),
      v.literal("draw_bust"),
      v.literal("draw_fullclear"),
      v.literal("draw_replay_reject"),
      // THE DRAW share-link landing (Ticket I, the link_tap/link_opened
      // precedent). draw_share_view fires server-side from
      // drawShare.getSharedRun (actor "anon" — no auth at open time);
      // draw_share_convert fires when the landing CTA is tapped. Both carry
      // the slug in refLinkCode.
      v.literal("draw_share_view"),
      v.literal("draw_share_convert"),
    ),
    actor: v.string(),
    refLinkCode: v.optional(v.string()),
    refChallengerId: v.optional(v.id("users")),
    ts: v.number(),
    meta: v.optional(v.any()),
  })
    .index("by_type_ts", ["type", "ts"])
    .index("by_actor_type", ["actor", "type"])
    .index("by_refChallenger_type", ["refChallengerId", "type"]),

  // "Was defeated" markers written at duel resolution. The
  // defeated_player_return event fires on that user's next session start.
  // Account-backed actors only — guests who bounce leave no durable identity
  // to observe returning (a known limit of the loser-retention measurement).
  funnelDefeatMarks: defineTable({
    userId: v.id("users"),
    duelId: v.id("duels"),
    defeatedAt: v.number(),
    returnFiredAt: v.optional(v.number()),
  }).index("by_user", ["userId"]),

  // Rendered OG share-card PNG cache. variant is a one-way hash of the
  // challenger's score state, so a score change busts WhatsApp's per-URL
  // cache without the score ever appearing in a URL.
  duelShareCards: defineTable({
    linkCode: v.string(),
    variant: v.string(),
    storageId: v.id("_storage"),
    createdAt: v.number(),
  }).index("by_link_variant", ["linkCode", "variant"]),

  anonymousOnboardingIpPermits: defineTable({
    ipKey: v.string(),
    permitToken: v.string(),
    issuedAt: v.number(),
    expiresAt: v.number(),
    consumedAt: v.optional(v.number()),
  })
    .index("by_ip_time", ["ipKey", "issuedAt"])
    .index("by_permit_token", ["permitToken"]),

  usernameClaims: defineTable({
    key: v.string(),
    username: v.string(),
    userId: v.id("users"),
    claimedAt: v.number(),
    releasedAt: v.optional(v.number()),
  })
    .index("by_key", ["key"])
    .index("by_user", ["userId"]),

  anonymousOnboardingAttempts: defineTable({
    userId: v.id("users"),
    deviceNonce: v.optional(v.string()),
    inviteCode: v.optional(v.string()),
    kind: v.union(v.literal("username_claim")),
    attemptedAt: v.number(),
  })
    .index("by_user_time", ["userId", "attemptedAt"])
    .index("by_device_time", ["deviceNonce", "attemptedAt"])
    .index("by_invite_time", ["inviteCode", "attemptedAt"]),

  userRatings: defineTable({
    userId: v.id("users"),
    sport: v.string(),
    mode: v.string(),
    eloRating: v.number(),
    peakRating: v.number(),
    gamesPlayed: v.number(),
    wins: v.number(),
    losses: v.number(),
    bestScore: v.number(),
    averageScore: v.number(),
    lastPlayed: v.number(),
    lastDecayAt: v.optional(v.number()),
    decayWarningShown: v.optional(v.boolean()),
    seasonResetAppliedFor: v.optional(v.number()),
  })
    .index("by_user_sport_mode", ["userId", "sport", "mode"])
    .index("by_sport_mode_elo", ["sport", "mode", "eloRating"]),

  gameSessions: defineTable({
    userId: v.id("users"),
    sport: v.string(),
    mode: v.string(),
    score: v.optional(v.number()),
    totalQuestions: v.optional(v.number()),
    correctAnswers: v.optional(v.number()),
    accuracy: v.optional(v.number()),
    durationSeconds: v.optional(v.number()),
    avgAnswerTimeSecs: v.optional(v.number()),
    details: v.optional(v.any()),
    eloBefore: v.number(),
    eloAfter: v.number(),
    eloChange: v.number(),
    endedAt: v.optional(v.number()),
    sessionType: v.optional(v.string()),
    kFactor: v.optional(v.number()),
    kFactorLabel: v.optional(v.string()),
  }).index("by_user", ["userId"]),

  achievements: defineTable({
    achievementId: v.string(),
    name: v.string(),
    description: v.string(),
    category: v.string(),
    icon: v.optional(v.string()),
    points: v.number(),
    requirements: v.optional(v.any()),
    requirementType: v.optional(v.string()),
    requirementValue: v.optional(v.number()),
    isHidden: v.boolean(),
  }).index("by_achievement_id", ["achievementId"]),

  userAchievements: defineTable({
    userId: v.id("users"),
    achievementId: v.string(),
    unlockedAt: v.number(),
    progress: v.optional(v.any()),
  })
    .index("by_user", ["userId"])
    .index("by_user_achievement", ["userId", "achievementId"]),

  // The synchronous challenge → live-match subsystem (challenges,
  // challengeHeadToHeads, challengeMatchHistory tables) was removed 2026-07:
  // it never had a production entry point. Orphaned rows on old deployments
  // are unvalidated and can be purged from the dashboard.

  duels: defineTable({
    challengerId: v.id("users"),
    opponentId: v.optional(v.id("users")),
    opponentGuestTokenHash: v.optional(v.string()),
    opponentUsernameSnapshot: v.optional(v.string()),
    type: v.union(v.literal("sports"), v.literal("knowledge")),
    category: v.optional(v.string()),
    sport: v.optional(v.string()),
    difficulty: v.union(
      v.literal("easy"),
      v.literal("intermediate"),
      v.literal("hard"),
    ),
    mode: v.string(),
    seed: v.string(),
    questionChecksums: v.array(v.string()),
    challengerServedAt: v.optional(v.array(v.number())),
    opponentServedAt: v.optional(v.array(v.number())),
    challengerResult: v.optional(
      v.object({
        score: v.number(),
        perQuestion: v.array(
          v.object({
            questionIndex: v.number(),
            checksum: v.string(),
            answer: v.string(),
            correct: v.boolean(),
            score: v.number(),
            timeTaken: v.number(),
            servedAt: v.number(),
            answeredAt: v.number(),
          }),
        ),
        completedAt: v.optional(v.number()),
      }),
    ),
    opponentResult: v.optional(
      v.object({
        score: v.number(),
        perQuestion: v.array(
          v.object({
            questionIndex: v.number(),
            checksum: v.string(),
            answer: v.string(),
            correct: v.boolean(),
            score: v.number(),
            timeTaken: v.number(),
            servedAt: v.number(),
            answeredAt: v.number(),
          }),
        ),
        completedAt: v.optional(v.number()),
      }),
    ),
    status: v.union(
      v.literal("awaiting_opponent"),
      v.literal("resolved"),
      v.literal("expired"),
      v.literal("declined"),
    ),
    winnerId: v.optional(v.id("users")),
    linkCode: v.optional(v.string()),
    rematchOfDuelId: v.optional(v.id("duels")),
    // Forward pointer set when a rematch is created from this duel, so a
    // second "Rematch" click (from either player) joins the same new duel
    // instead of minting a mirrored duplicate.
    rematchDuelId: v.optional(v.id("duels")),
    createdAt: v.number(),
    expiresAt: v.number(),
    resolvedAt: v.optional(v.number()),
    rivalryAppliedAt: v.optional(v.number()),
    lastNearExpiryNotifiedAt: v.optional(v.number()),
    // Play-first duels are created opponent-less; the challenger plays, then
    // shares. Stamped when the challenger first shares the link — gates the
    // (now share-time) challenge_issued funnel event and keeps finished-but-
    // never-shared solo rounds out of the duels list.
    sharedAt: v.optional(v.number()),
  })
    .index("by_opponent_status", ["opponentId", "status"])
    .index("by_challenger", ["challengerId"])
    .index("by_linkCode", ["linkCode"])
    .index("by_status_expires", ["status", "expiresAt"]),

  rivalries: defineTable({
    pairKey: v.string(),
    userAId: v.id("users"),
    userBId: v.id("users"),
    aWins: v.number(),
    bWins: v.number(),
    draws: v.number(),
    currentStreakHolderId: v.optional(v.id("users")),
    currentStreakLen: v.number(),
    lastDuelId: v.optional(v.id("duels")),
    updatedAt: v.number(),
  })
    .index("by_pair", ["pairKey"])
    .index("by_userA", ["userAId"])
    .index("by_userB", ["userBId"]),

  challengeNotifications: defineTable({
    userId: v.id("users"),
    kind: v.union(
      v.literal("duel_resolved"),
      v.literal("opponent_beat_score"),
      v.literal("duel_near_expiry"),
    ),
    duelId: v.optional(v.id("duels")),
    title: v.string(),
    body: v.string(),
    createdAt: v.number(),
    readAt: v.optional(v.number()),
    emailStatus: v.optional(
      v.union(
        v.literal("queued"),
        v.literal("sent"),
        v.literal("skipped"),
        v.literal("failed"),
      ),
    ),
    emailError: v.optional(v.string()),
  })
    .index("by_user_created", ["userId", "createdAt"])
    .index("by_user_read", ["userId", "readAt"]),

  quizQuestions: defineTable({
    sport: v.string(),
    category: v.string(),
    question: v.string(),
    options: v.array(v.string()),
    correctAnswer: v.string(),
    acceptedAliases: v.optional(v.array(v.string())),
    explanation: v.optional(v.string()),
    questionKind: v.optional(
      v.union(
        v.literal("mcq"),
        v.literal("which_came_first"),
        v.literal("logo_text"),
      ),
    ),
    difficulty: v.union(
      v.literal("easy"),
      v.literal("intermediate"),
      v.literal("hard"),
    ),
    bucket: v.string(),
    checksum: v.string(),
    difficultyVotes: v.number(),
    difficultyScore: v.number(),
    timesAnswered: v.number(),
    timesCorrect: v.number(),
    usageCount: v.number(),
    imageId: v.optional(v.id("_storage")),
    imageUrl: v.optional(v.string()),
    // Where the imageId blob was originally fetched from (seed pipeline).
    // Retained so a lost/corrupt storage blob is re-fetchable instead of
    // unrecoverable — never served to clients.
    imageSourceUrl: v.optional(v.string()),
    // Score-mode verification provenance; only present on rows seeded from
    // CIE score batches (sport "arena_knowledge").
    provenance: v.optional(
      v.object({
        batchId: v.string(),
        workUnitId: v.string(),
        authorModel: v.string(),
        verifierModel: v.string(),
        verdict: v.string(),
        claims: v.array(
          v.object({
            claim: v.string(),
            sourceType: v.string(),
            sourceRef: v.string(),
            retrievedAt: v.string(),
            volatility: v.string(),
          }),
        ),
      }),
    ),
  })
    .index("by_sport_difficulty", ["sport", "difficulty"])
    .index("by_sport_checksum", ["sport", "checksum"])
    .index("by_sport_category_checksum", ["sport", "category", "checksum"])
    .index("by_sport_imageId_imageUrl_checksum", [
      "sport",
      "imageId",
      "imageUrl",
      "checksum",
    ])
    .index("by_checksum", ["checksum"]),

  // Per-locale DISPLAY translations for quiz content (Phase 4 i18n). Canonical
  // English stays in quizQuestions; this overlays display fields only and is
  // NEVER read by grading (see docs/I18N_CONTENT_DESIGN.md). `options` are stored
  // aligned to the canonical (unordered) quizQuestions.options so the serve
  // helper can reorder them alongside the canonical values the client submits.
  quizQuestionTranslations: defineTable({
    checksum: v.string(),
    locale: v.string(),
    question: v.string(),
    options: v.array(v.string()),
    explanation: v.optional(v.string()),
    source: v.union(v.literal("llm"), v.literal("human")),
    reviewed: v.boolean(),
    updatedAt: v.number(),
  }).index("by_checksum_locale", ["checksum", "locale"]),

  // One row per (user, question) difficulty vote. Enforces one vote per user
  // per question in quizSessions.submitFeedback so the difficultyScore running
  // mean cannot be inflated by repeat votes from a single identity.
  questionFeedbackVotes: defineTable({
    userId: v.id("users"),
    checksum: v.string(),
    votedDifficulty: v.string(),
    votedAt: v.number(),
  }).index("by_user_checksum", ["userId", "checksum"]),

  quizSessions: defineTable({
    userId: v.optional(v.id("users")),
    sport: v.string(),
    mode: v.optional(v.string()),
    difficulty: v.optional(
      v.union(v.literal("easy"), v.literal("intermediate"), v.literal("hard")),
    ),
    // Question sequence planned at createSession (one pool collect per session
    // instead of one per question). Optional: sessions created before this
    // field shipped fall back to the per-question collect path.
    plannedChecksums: v.optional(v.array(v.string())),
    usedChecksums: v.array(v.string()),
    expiresAt: v.number(),
    // Server-authoritative scoring state. Populated from createSession
    // onward; remain optional so pre-existing rows stay schema-valid.
    score: v.optional(v.number()),
    correctCount: v.optional(v.number()),
    totalAnswers: v.optional(v.number()),
    sumAnswerTimeMs: v.optional(v.number()),
    currentChecksum: v.optional(v.string()),
    questionStartedAt: v.optional(v.number()),
    completed: v.optional(v.boolean()),
    abandonedAt: v.optional(v.number()),
    // The current question was carried over from a run quit before its first
    // answer (rankedPendingQuestions). It keeps its ORIGINAL serve time, and if
    // answered after its time window it counts as a miss — quitting to look it
    // up buys nothing.
    carriedOver: v.optional(v.boolean()),
  })
    .index("by_expiresAt", ["expiresAt"])
    // Open runs per player (lib/rankedOpenRuns): starting a ranked run closes
    // the player's other live ones, so parallel sessions can't be used to pick
    // the first question or to keep only the good run.
    .index("by_user_completed_expiresAt", ["userId", "completed", "expiresAt"]),

  // Per-slice catalog of playable quiz question checksums (+ image flag), so
  // createSession plans a run from ONE small doc instead of collecting the
  // whole sport+difficulty slice (up to ~2k full question docs). Rebuilt hourly
  // and on demand (questionCatalog.ts); a missing/oversized catalog falls back
  // to the full collect, so correctness never depends on it being fresh.
  quizQuestionCatalogs: defineTable({
    sport: v.string(),
    mode: v.string(), // "quiz" | "came_first"
    difficulty: v.string(),
    entries: v.array(v.object({ c: v.string(), i: v.boolean() })),
    builtAt: v.number(),
  }).index("by_slice", ["sport", "mode", "difficulty"]),

  // A ranked question that was served but never answered because the run was
  // quit / left / expired before its first answer. The next ranked run for the
  // same sport+mode+difficulty serves it first with its original clock, so
  // quitting cannot reroll a question the player doesn't know. One row per
  // (user, key); consumed by the next createSession.
  rankedPendingQuestions: defineTable({
    userId: v.id("users"),
    key: v.string(), // `${sport}|${mode}|${difficulty ?? "intermediate"}`
    checksum: v.string(),
    servedAt: v.number(),
  }).index("by_user_key", ["userId", "key"]),

  learnMastery: defineTable({
    userId: v.id("users"),
    nodeId: v.string(),
    subject: v.string(),
    state: v.union(
      v.literal("untouched"),
      v.literal("learning"),
      v.literal("proficient"),
      v.literal("mastered"),
    ),
    startedAt: v.optional(v.number()),
    proficientAt: v.optional(v.number()),
    reviewDueAt: v.optional(v.number()),
    masteredAt: v.optional(v.number()),
    lastCompletedAt: v.optional(v.number()),
    lastFirstTryCorrect: v.optional(v.number()),
    lastTotal: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_user_node", ["userId", "nodeId"])
    .index("by_user_subject", ["userId", "subject"]),

  learnSessions: defineTable({
    userId: v.id("users"),
    nodeId: v.string(),
    subject: v.string(),
    rungIds: v.array(v.string()),
    rungResults: v.array(
      v.object({
        rungId: v.string(),
        // Legacy MCQ rows used chosenOption. New Learn graders store the
        // sanitized submission value here so text/numeric/order can share
        // the existing server-graded session path.
        chosenOption: v.optional(v.string()),
        answer: v.optional(v.any()),
        branchId: v.optional(v.string()),
        correct: v.boolean(),
        firstTry: v.boolean(),
        answeredAt: v.number(),
      }),
    ),
    startedAt: v.number(),
    updatedAt: v.number(),
    completedAt: v.optional(v.number()),
    expiresAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_node", ["userId", "nodeId"])
    .index("by_expiresAt", ["expiresAt"]),

  learnRungReviews: defineTable({
    userId: v.id("users"),
    nodeId: v.string(),
    subject: v.string(),
    rungId: v.string(),
    reviewState: v.union(v.literal("learning"), v.literal("locked_in")),
    dueAt: v.number(),
    intervalMs: v.number(),
    easeFactor: v.number(),
    repetitions: v.number(),
    lapses: v.number(),
    lastRating: v.optional(
      v.union(
        v.literal("again"),
        v.literal("hard"),
        v.literal("good"),
        v.literal("easy"),
      ),
    ),
    lastFelt: v.optional(v.union(v.literal("learn"), v.literal("test"))),
    lastCorrect: v.optional(v.boolean()),
    lastAnsweredAt: v.optional(v.number()),
    lastRatedAt: v.optional(v.number()),
    lastFeltAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user_rung", ["userId", "rungId"])
    .index("by_user_subject", ["userId", "subject"])
    .index("by_user_node", ["userId", "nodeId"]),

  survivalSessions: defineTable({
    userId: v.optional(v.id("users")),
    sport: v.string(),
    round: v.number(),
    // Reveal Ladder (2026-07): score is POINTS banked from round pots, no
    // longer the count of correct rounds (that's `correctCount`).
    score: v.number(),
    correctCount: v.optional(v.number()),
    lives: v.number(),
    hintUsed: v.boolean(),
    usedInitials: v.array(v.string()),
    gameOver: v.boolean(),
    expiresAt: v.number(),
    startedAt: v.optional(v.number()),
    currentChallenge: v.optional(
      v.object({
        initials: v.string(),
        round: v.number(),
        difficulty: v.string(),
        validPlayers: v.array(v.string()),
        maskedName: v.optional(v.string()),
        primaryPlayer: v.optional(v.string()),
      }),
    ),
    // Anti-cheat: track which round was last penalized; first offense only
    // floors the round's pot (antiCheatWarned/potFloorRound), repeats cost a life.
    lastPenalizedRound: v.optional(v.number()),
    antiCheatWarned: v.optional(v.boolean()),
    potFloorRound: v.optional(v.number()),
    // Speed-streak tracking
    speedStreak: v.optional(v.number()),
    lastAnswerAt: v.optional(v.number()),
    performanceBonus: v.optional(v.number()),
    closeCallRound: v.optional(v.number()),
    closeCallCount: v.optional(v.number()),
    // Reveal Ladder help state: per-round ladder stage + per-game skip budget
    helpStage: v.optional(v.number()),
    skipsLeft: v.optional(v.number()),
    // Deprecated (pre-Reveal-Ladder hint tokens / free skip) — kept optional
    // so rows written before the cutover still validate until they expire.
    hintTokensLeft: v.optional(v.number()),
    currentHintStage: v.optional(v.number()),
    freeSkipsLeft: v.optional(v.number()),
    // Daily runs only: what became of each round, for the result page.
    dailyLog: v.optional(
      v.array(
        v.object({
          outcome: v.union(v.literal("right"), v.literal("wrong"), v.literal("skip")),
          answer: v.optional(v.string()),
          points: v.number(),
          helped: v.boolean(),
        }),
      ),
    ),
    // Server-side idempotency marker for completeSurvival — set once ELO
    // has been recorded so a replayed call doesn't double-update the rating.
    completedAt: v.optional(v.number()),
    // Daily Survival (2026-07): set on sessions playing the shared daily run.
    // Challenges come from the dailyChallenges row's frozen queue (never
    // generateChallenge), the run is capped at the queue length, results
    // finalize into the linked dailyAttempts row, and ELO is never written.
    dailyDate: v.optional(v.string()),
    dailyAttemptId: v.optional(v.id("dailyAttempts")),
  })
    .index("by_expiresAt", ["expiresAt"])
    // Open runs per player: startGame closes the player's other live ranked runs.
    .index("by_user_gameOver_expiresAt", ["userId", "gameOver", "expiresAt"]),

  // ── Daily Challenge ──
  dailyChallenges: defineTable({
    date: v.string(),
    sport: v.string(),
    // quiz = frozen question snapshots; survival (2026-07, football-only) =
    // a frozen 10-round challenge queue so every player faces the same run.
    mode: v.union(v.literal("quiz"), v.literal("survival")),
    questionChecksums: v.array(v.string()),
    questionSnapshots: v.optional(
      v.array(
        v.object({
          checksum: v.string(),
          question: v.string(),
          options: v.array(v.string()),
          correctAnswer: v.string(),
          explanation: v.optional(v.string()),
          category: v.string(),
          imageId: v.optional(v.id("_storage")),
          imageUrl: v.optional(v.string()),
        }),
      ),
    ),
    // Daily Survival's shared run: generated ONCE (cron or first player),
    // then read-only — determinism comes from the snapshot, not seeded RNG.
    survivalChallenges: v.optional(
      v.array(
        v.object({
          initials: v.string(),
          difficulty: v.string(),
          validPlayers: v.array(v.string()),
          primaryPlayer: v.string(),
        }),
      ),
    ),
    createdAt: v.number(),
  }).index("by_date_sport_mode", ["date", "sport", "mode"]),

  dailyAttempts: defineTable({
    userId: v.id("users"),
    date: v.string(),
    sport: v.string(),
    mode: v.union(v.literal("quiz"), v.literal("survival")),
    score: v.number(),
    completed: v.boolean(),
    forfeited: v.boolean(),
    results: v.any(),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    // Server clock for the next expected submitAnswer — used to derive
    // timeTaken without trusting the client. Reset on each submit.
    currentQuestionStartedAt: v.optional(v.number()),
    questionStartedAts: v.optional(v.array(v.number())),
  })
    .index("by_user_date_sport_mode", ["userId", "date", "sport", "mode"])
    .index("by_date_sport_mode_score", ["date", "sport", "mode", "score"])
    .index("by_expiresAt", ["expiresAt"]),

  // multiplayerMatches (the pre-arenas beta lobby table) was removed 2026-07:
  // it had no writer anywhere and only a historical active-user counter read
  // it. Orphaned rows on old deployments can be purged from the dashboard.

  // liveMatches (real-time 1v1 head-to-head) was removed 2026-07: the mode
  // had been unstartable since the challenge subsystem went (PR #11), its
  // frontend surfaces were deleted in PR #22, and this purge dropped the
  // module, cron, ops counter, and table. Rows were emptied on both
  // deployments before the schema change so the index deletions deploy clean;
  // any lingering empty table shell is dashboard-deletable.

  // Challenge Arena
  arenas: defineTable({
    code: v.string(),
    hostId: v.id("users"),
    mode: v.union(
      v.literal("1v1"),
      v.literal("2v2"),
      v.literal("ffa3"),
      v.literal("ffa4"),
      v.literal("ffa5"),
    ),
    status: v.union(
      v.literal("lobby"),
      v.literal("countdown"),
      v.literal("active"),
      v.literal("round_break"),
      v.literal("final"),
      v.literal("abandoned"),
    ),
    players: v.array(
      v.object({
        userId: v.id("users"),
        nameSnapshot: v.string(),
        team: v.optional(v.union(v.literal("A"), v.literal("B"))),
        ready: v.boolean(),
        joinedAt: v.number(),
        lastSeenAt: v.number(),
        // Since when the room is off their screen; gone at the next sign of life.
        awaySince: v.optional(v.number()),
        left: v.boolean(),
        totalScore: v.number(),
      }),
    ),
    config: v.object({
      rounds: v.number(),
      perRound: v.number(),
      categories: v.array(v.string()),
    }),
    currentRound: v.number(),
    currentQuestionIndex: v.number(),
    phase: v.union(
      v.literal("lobby"),
      v.literal("countdown"),
      v.literal("question"),
      v.literal("reveal"),
      v.literal("round_break"),
      v.literal("final"),
      v.literal("abandoned"),
    ),
    questionStartedAt: v.optional(v.number()),
    questionWindowMs: v.number(),
    roundChecksums: v.array(v.array(v.string())),
    rematchArenaId: v.optional(v.id("arenas")),
    rematchArenaCode: v.optional(v.string()),
    createdAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_status", ["status"]),

  arenaAnswers: defineTable({
    arenaId: v.id("arenas"),
    round: v.number(),
    questionIndex: v.number(),
    userId: v.id("users"),
    answer: v.string(),
    serverTimeMs: v.number(),
    correct: v.boolean(),
    points: v.number(),
    // True when points were computed (and banked into totalScore) at submit
    // time. Absent on rows written before at-submit scoring existed; those
    // are settled by closeQuestionNow.
    scoredAtSubmit: v.optional(v.boolean()),
  }).index("by_arena_round_question", [
    "arenaId",
    "round",
    "questionIndex",
  ]),

  // The questions a room can ask, per subject: ids, easiest first (arenaPools.ts). Rebuilt daily.
  arenaPools: defineTable({
    category: v.string(),
    words: v.array(v.string()),
    pictures: v.array(v.string()),
    builtAt: v.number(),
  }).index("by_category", ["category"]),

  arenaRecentlySeenQuestions: defineTable({
    userId: v.id("users"),
    checksum: v.string(),
    seenAt: v.number(),
  })
    .index("by_user_seen_at", ["userId", "seenAt"])
    .index("by_user_checksum", ["userId", "checksum"])
    .index("by_seen_at", ["seenAt"]),

  // ── Blitz Mode ──
  blitzSessions: defineTable({
    userId: v.id("users"),
    sport: v.string(),
    score: v.number(),
    correctCount: v.number(),
    wrongCount: v.number(),
    // Question sequence planned at start (one pool collect per run instead of
    // one per question — each per-question collect ate ~0.3s of the 60s clock).
    // Optional: pre-existing sessions fall back to the per-question collect.
    plannedChecksums: v.optional(v.array(v.string())),
    usedChecksums: v.array(v.string()),
    currentChecksum: v.optional(v.string()),
    gameOver: v.boolean(),
    startedAt: v.number(),
    endTimeMs: v.number(),
    endedAt: v.optional(v.number()),
    scoreSavedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_endTimeMs", ["endTimeMs"]),

  blitzScores: defineTable({
    userId: v.id("users"),
    sport: v.string(),
    score: v.number(),
    correctCount: v.number(),
    wrongCount: v.number(),
    playedAt: v.number(),
  })
    .index("by_sport_score", ["sport", "score"])
    .index("by_user", ["userId"]),

  // ── Seasons ──
  seasons: defineTable({
    seasonNumber: v.number(),
    startDate: v.number(),
    endDate: v.number(),
    isActive: v.boolean(),
    resetStartedAt: v.optional(v.number()),
    resetCompletedAt: v.optional(v.number()),
  })
    .index("by_active", ["isActive"])
    .index("by_season_number", ["seasonNumber"]),

  seasonHistory: defineTable({
    userId: v.id("users"),
    seasonNumber: v.number(),
    sport: v.string(),
    mode: v.string(),
    finalElo: v.number(),
    rank: v.number(),
    tier: v.string(),
    badge: v.optional(v.string()),
    gamesPlayed: v.number(),
    wins: v.number(),
    archivedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_season_user_sport_mode", [
      "seasonNumber",
      "userId",
      "sport",
      "mode",
    ])
    .index("by_season_sport_mode_rank", ["seasonNumber", "sport", "mode", "rank"]),

  // ── ELO Decay ──
  decayNotifications: defineTable({
    userId: v.id("users"),
    sport: v.string(),
    mode: v.string(),
    decayDate: v.number(),
    dismissed: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_user_dismissed", ["userId", "dismissed"])
    .index("by_user_sport_mode", ["userId", "sport", "mode"]),

  // ── The Forge (Community Question Sourcing) ──
  questionSubmissions: defineTable({
    authorId: v.id("users"),
    sport: v.string(),
    category: v.string(),
    question: v.string(),
    options: v.array(v.string()),
    correctAnswer: v.string(),
    explanation: v.optional(v.string()),
    difficulty: v.union(
      v.literal("easy"),
      v.literal("intermediate"),
      v.literal("hard"),
    ),
    checksum: v.string(),
    imageId: v.optional(v.id("_storage")),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected"),
    ),
    approveCount: v.number(),
    rejectCount: v.number(),
    netVotes: v.number(),
    createdAt: v.number(),
    resolvedAt: v.optional(v.number()),
  })
    .index("by_checksum", ["checksum"])
    .index("by_author", ["authorId"])
    .index("by_status", ["status"]),

  submissionVotes: defineTable({
    submissionId: v.id("questionSubmissions"),
    voterId: v.id("users"),
    vote: v.union(v.literal("approve"), v.literal("reject")),
    createdAt: v.number(),
  })
    .index("by_submission_voter", ["submissionId", "voterId"]),

  // ── Sports Data Tables ──

  sportsPlayers: defineTable({
    externalId: v.string(),
    seedVersion: v.optional(v.string()),
    sport: v.string(),
    apiId: v.number(),
    name: v.string(),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    nationality: v.optional(v.string()),
    birthDate: v.optional(v.string()),
    birthCountry: v.optional(v.string()),
    age: v.optional(v.number()),
    height: v.optional(v.string()),
    weight: v.optional(v.string()),
    position: v.optional(v.string()),
    photo: v.optional(v.string()),
    injured: v.optional(v.boolean()),
    // Denormalized, accent-folded token bag of name + firstName + lastName.
    // Powers full-name / any-surname-token search (the stored `name` is often an
    // abbreviated "X. Lastname"). Populated by the seed path + a backfill job;
    // optional so pre-backfill rows still validate. See lib/playerSearch.ts.
    searchText: v.optional(v.string()),
  })
    .index("by_external_id", ["externalId"])
    .index("by_sport", ["sport"])
    .index("by_sport_name", ["sport", "name"])
    .index("by_sport_lastName", ["sport", "lastName"])
    .searchIndex("search_text", {
      searchField: "searchText",
      filterFields: ["sport"],
    }),

  sportsTeams: defineTable({
    externalId: v.string(),
    seedVersion: v.optional(v.string()),
    sport: v.string(),
    apiId: v.number(),
    name: v.string(),
    shortName: v.optional(v.string()),
    logo: v.optional(v.string()),
    country: v.optional(v.string()),
    leagueId: v.optional(v.string()),
    season: v.optional(v.number()),
    founded: v.optional(v.number()),
    venue: v.optional(v.string()),
  })
    .index("by_external_id", ["externalId"])
    .index("by_sport", ["sport"]),

  // The raw pipeline tables (statFacts, gridIndex, whoAmIClues) were removed
  // 2026-07: gameplay reads only the approved layers (higherLowerPools/Facts,
  // verveGridBoards) and the raw artifacts live in scripts/data/*.json.
  // Orphaned rows can be purged from the dashboard. The Who Am I mode (and its
  // whoAmIApprovedClues / whoAmIClueTranslations / whoAmISessions tables) was
  // removed 2026-07 in favor of Career Path, whose content ships in-bundle.

  // Pool keys per sport, so starting a run reads one small doc plus the
  // chosen pool's facts instead of every pool (~1k docs). Rebuilt lazily
  // (higherLower.rebuildPoolCatalog) when older than an hour.
  higherLowerPoolCatalogs: defineTable({
    sport: v.string(),
    // k = pool externalId, c = its contextKey (difficulty tiers filter on it).
    entries: v.array(v.object({ k: v.string(), c: v.string() })),
    builtAt: v.number(),
  }).index("by_sport", ["sport"]),

  higherLowerPools: defineTable({
    externalId: v.string(),
    seedVersion: v.optional(v.string()),
    sport: v.string(),
    entityType: v.string(),
    statKey: v.string(),
    contextKey: v.string(),
    contextLabel: v.string(),
    factCount: v.number(),
    distinctValueCount: v.number(),
    minValue: v.number(),
    maxValue: v.number(),
    season: v.optional(v.number()),
  })
    .index("by_external_id", ["externalId"])
    .index("by_sport", ["sport"]),

  higherLowerFacts: defineTable({
    externalId: v.string(),
    seedVersion: v.optional(v.string()),
    sport: v.string(),
    poolKey: v.string(),
    entityType: v.string(),
    entityId: v.string(),
    entityName: v.string(),
    statKey: v.string(),
    contextKey: v.string(),
    value: v.number(),
    season: v.optional(v.number()),
  })
    .index("by_external_id", ["externalId"])
    .index("by_pool_key", ["poolKey"])
    .index("by_sport", ["sport"]),

  verveGridApprovedIndex: defineTable({
    externalId: v.string(),
    seedVersion: v.optional(v.string()),
    sourceGridId: v.string(),
    axisFamily: v.string(),
    sport: v.string(),
    rowType: v.string(),
    rowKey: v.string(),
    rowLabel: v.string(),
    colType: v.string(),
    colKey: v.string(),
    colLabel: v.string(),
    playerIds: v.array(v.string()),
    difficulty: v.string(),
  })
    .index("by_external_id", ["externalId"])
    .index("by_sport", ["sport"]),

  // Playable board ids per sport, so starting a grid reads one small doc and
  // one board instead of every board (~1.6k docs, ~2.6 MB). Rebuilt lazily
  // (verveGrid.rebuildBoardCatalog) when older than a day; a board that is
  // gone or unplayable at serve time falls back to the full read.
  verveGridBoardCatalogs: defineTable({
    sport: v.string(),
    // d = the board's difficulty tier ("hard" when untagged).
    // r, c = the clubs and countries on its two sides (lib/gridWanted.ts).
    // s = what the clubs are set against: "nationality", "team" or "position".
    // o = made for those who chose one of its clubs, and dealt to them only.
    entries: v.array(v.object({ id: v.id("verveGridBoards"), d: v.string(), r: v.optional(v.array(v.string())), c: v.optional(v.array(v.string())), s: v.optional(v.string()), o: v.optional(v.boolean()) })),
    builtAt: v.number(),
  }).index("by_sport", ["sport"]),

  verveGridBoards: defineTable({
    externalId: v.string(),
    seedVersion: v.optional(v.string()),
    sport: v.string(),
    templateId: v.string(),
    axisFamily: v.string(),
    // "easy" | "intermediate" | "hard". Optional: legacy boards predate the
    // difficulty tiers and are treated as "hard" by the runtime.
    difficulty: v.optional(v.string()),
    score: v.number(),
    rows: v.array(
      v.object({
        type: v.string(),
        key: v.string(),
        label: v.string(),
      }),
    ),
    cols: v.array(
      v.object({
        type: v.string(),
        key: v.string(),
        label: v.string(),
      }),
    ),
    cells: v.array(
      v.object({
        rowIdx: v.number(),
        colIdx: v.number(),
        validPlayerIds: v.array(v.string()),
      }),
    ),
  })
    .index("by_external_id", ["externalId"])
    .index("by_sport", ["sport"]),

  curatedSeedMetadata: defineTable({
    scopeKey: v.string(),
    tableName: v.string(),
    sport: v.string(),
    mode: v.string(),
    artifactPath: v.string(),
    seedVersion: v.string(),
    artifactHash: v.string(),
    recordCount: v.number(),
    insertedCount: v.number(),
    replacedCount: v.number(),
    deletedCount: v.number(),
    generatedAt: v.string(),
    appliedAt: v.number(),
    replaceStrategy: v.string(),
  })
    .index("by_scope_table", ["scopeKey", "tableName"]),

  // ── New Game Mode Sessions ──

  higherLowerSessions: defineTable({
    userId: v.optional(v.id("users")),
    sport: v.string(),
    difficulty: v.optional(v.string()),
    score: v.number(),
    streak: v.number(),
    seenFactIds: v.optional(v.array(v.string())),
    seenEntityIds: v.optional(v.array(v.string())),
    currentFactAId: v.string(),
    currentFactBId: v.string(),
    currentStatKey: v.string(),
    currentContext: v.string(),
    currentEntityType: v.optional(v.string()),
    currentSeason: v.optional(v.number()),
    currentFullContextKey: v.optional(v.string()),
    playerAName: v.string(),
    playerBName: v.string(),
    playerAValue: v.number(),
    playerBValue: v.number(),
    playerAPhoto: v.optional(v.string()),
    playerBPhoto: v.optional(v.string()),
    status: v.union(v.literal("active"), v.literal("game_over")),
    expiresAt: v.number(),
    // Server-only shuffled order of the pool's remaining facts, dealt at
    // start so a guess reads the next card instead of the whole pool.
    // Never returned to clients. Absent on sessions from before decks.
    deckId: v.optional(v.id("higherLowerDecks")),
    deckPos: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_expiresAt", ["expiresAt"]),

  // One per active Higher or Lower run (see higherLowerSessions.deckId);
  // deleted when the run ends.
  higherLowerDecks: defineTable({
    factIds: v.array(v.string()),
  }),

  // WHO'S OLDER? (convex/whosOlder.ts). One row per run. A "daily" row is the
  // player's one attempt at that UTC date's shared ten pairs (unique per
  // userId+dateKey by construction in startDaily); an "endless" row is a
  // streak run, unlocked once the day's daily is complete. Birth dates live
  // only here and in the reveal payloads — the client never sees the answer
  // before it guesses.
  //
  // A "challenge" row is a friend replaying a PAST date's daily from a
  // challenge link (whosOlderChallenges): the sender's frozen rounds, same
  // ten pairs, scored /10. A challenge for TODAY is just the player's daily.
  // Per-date score counts for the daily games' standing (lib/dailyScoreHistogram.ts).
  dailyScoreHistograms: defineTable({
    game: v.union(v.literal("older"), v.literal("letters"), v.literal("forgotten"), v.literal("top10")),
    dateKey: v.string(),
    counts: v.array(v.number()),
  }).index("by_game_date", ["game", "dateKey"]),

  whosOlderSessions: defineTable({
    userId: v.id("users"),
    kind: v.union(v.literal("daily"), v.literal("endless"), v.literal("challenge")),
    dateKey: v.string(),
    challengeId: v.optional(v.id("whosOlderChallenges")),
    rounds: v.array(
      v.object({
        aId: v.string(),
        aName: v.string(),
        aDob: v.string(),
        bId: v.string(),
        bName: v.string(),
        bDob: v.string(),
        // Absent until answered. "timeout" = forfeited by leaving the tab.
        guess: v.optional(v.union(v.literal("a"), v.literal("b"), v.literal("timeout"))),
        correct: v.optional(v.boolean()),
      }),
    ),
    current: v.number(),
    score: v.number(),
    status: v.union(v.literal("active"), v.literal("completed")),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_user_kind_date", ["userId", "kind", "dateKey"])
    .index("by_user_kind_score", ["userId", "kind", "score"])
    .index("by_kind_date_status", ["kind", "dateKey", "status"]),

  // WHO'S OLDER? retention loop (lib/whosOlderRetention.ts).
  // A challenge is a finished daily turned into a "beat my score" link: one
  // row per sender session (idempotent), the friends' answers in
  // whosOlderChallengeResults.
  whosOlderChallenges: defineTable({
    fromUserId: v.id("users"),
    sessionId: v.id("whosOlderSessions"),
    dateKey: v.string(),
    score: v.number(),
    total: v.number(),
    createdAt: v.number(),
  })
    .index("by_session", ["sessionId"])
    .index("by_from_created", ["fromUserId", "createdAt"]),

  whosOlderChallengeResults: defineTable({
    challengeId: v.id("whosOlderChallenges"),
    userId: v.id("users"),
    sessionId: v.id("whosOlderSessions"),
    score: v.number(),
    total: v.number(),
    createdAt: v.number(),
  })
    .index("by_challenge", ["challengeId"])
    .index("by_challenge_user", ["challengeId", "userId"]),

  // Daily email reminder, double opt-in: nothing is sent until `confirmedAt`.
  // `token` is the secret in every email link (confirm, open, unsubscribe).
  // The address is one row however many browsers it was entered from; the
  // browsers it was claimed in are whosOlderReminderLinks, which is how a
  // streak survives the jump from Instagram's in-app browser to the phone's
  // own browser when the player opens the email.
  //
  // Since MISSING LETTERS (2026-10-12) the same tables carry every daily game:
  // `game` is absent for Who's Older (every row written before it existed) and
  // "letters" / "forgotten" / "top10" for the games after it. An address can hold one reminder per game,
  // and a browser one link per game.
  whosOlderReminders: defineTable({
    game: v.optional(v.union(v.literal("letters"), v.literal("forgotten"), v.literal("top10"))),
    email: v.string(),
    token: v.string(),
    timeZone: v.string(),
    createdByUserId: v.id("users"),
    createdAt: v.number(),
    confirmSentAt: v.optional(v.number()),
    confirmedAt: v.optional(v.number()),
    unsubscribedAt: v.optional(v.number()),
    lastSentDateKey: v.optional(v.string()),
    lastSentAt: v.optional(v.number()),
    sentCount: v.number(),
  })
    .index("by_email_game", ["email", "game"])
    .index("by_token", ["token"])
    .index("by_creator_game_created", ["createdByUserId", "game", "createdAt"])
    .index("by_unsubscribed_confirmed", ["unsubscribedAt", "confirmedAt"]),

  whosOlderReminderLinks: defineTable({
    game: v.optional(v.union(v.literal("letters"), v.literal("forgotten"), v.literal("top10"))),
    reminderId: v.id("whosOlderReminders"),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_user_game", ["userId", "game"])
    .index("by_reminder", ["reminderId"]),

  // STREAK LINKS (docs/RETURN_LOOP.md part C) — carrying a daily-game streak
  // from one browser to another without an email. Every browser is its own
  // anonymous account; a player who copies a link out of Instagram's in-app
  // browser and opens it in Safari/Chrome joins the two accounts into one
  // group, and the streak (lib/dailyGames.ts streakUserIds) counts every
  // account in it. Per player, not per game: one group serves every daily game.
  // `groupId` is the id of the account that started the group, as a string.
  dailyStreakLinks: defineTable({
    groupId: v.string(),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_group", ["groupId"]),

  // A copied streak link: `token` is its secret (`?st=`), good for 7 days and
  // a few claims, minted at most a few times a day per account.
  dailyStreakTransfers: defineTable({
    token: v.string(),
    fromUserId: v.id("users"),
    createdAt: v.number(),
    expiresAt: v.number(),
    claimCount: v.number(),
    // Only on the key Instagram's address bar carries (dailyStreakLinks.carryKey):
    // the network and screen it was made on, and so the only ones it works on.
    here: v.optional(v.string()),
  })
    .index("by_token", ["token"])
    .index("by_from_created", ["fromUserId", "createdAt"]),

  // MISSING LETTERS (convex/missingLetters.ts) — Who's Older's twin tables,
  // same row model: "daily" = the player's one attempt at that UTC date's
  // shared ten boards, "endless" = a run unlocked by finishing it, "challenge"
  // = a friend replaying a PAST date's frozen boards from a challenge link.
  // The answer (`name`) lives only here and in reveal payloads; a pending
  // board reaches the client as tiles with the blanks nulled out.
  missingLettersSessions: defineTable({
    userId: v.id("users"),
    kind: v.union(v.literal("daily"), v.literal("endless"), v.literal("challenge")),
    dateKey: v.string(),
    challengeId: v.optional(v.id("missingLettersChallenges")),
    rounds: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        nation: v.string(),
        tier: v.union(v.literal("easy"), v.literal("medium"), v.literal("hard"), v.literal("impossible")),
        hidden: v.array(v.number()),
        // Absent until answered: the letters typed into the blanks, in order,
        // or a forfeit ("skip" = gave up, "timeout" = left the tab).
        guess: v.optional(v.string()),
        // The first of two tries, when it was wrong (all blanks, in order).
        first: v.optional(v.string()),
        forfeit: v.optional(v.union(v.literal("skip"), v.literal("timeout"))),
        correct: v.optional(v.boolean()),
      }),
    ),
    // Endless only: names met in earlier runs, most recent first, looked up once at the start.
    met: v.optional(v.array(v.string())),
    current: v.number(),
    score: v.number(),
    status: v.union(v.literal("active"), v.literal("completed")),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_user_kind_date", ["userId", "kind", "dateKey"])
    .index("by_user_kind_score", ["userId", "kind", "score"])
    .index("by_kind_date_status", ["kind", "dateKey", "status"]),

  missingLettersChallenges: defineTable({
    fromUserId: v.id("users"),
    sessionId: v.id("missingLettersSessions"),
    dateKey: v.string(),
    score: v.number(),
    total: v.number(),
    createdAt: v.number(),
  })
    .index("by_session", ["sessionId"])
    .index("by_from_created", ["fromUserId", "createdAt"]),

  missingLettersChallengeResults: defineTable({
    challengeId: v.id("missingLettersChallenges"),
    userId: v.id("users"),
    sessionId: v.id("missingLettersSessions"),
    score: v.number(),
    total: v.number(),
    createdAt: v.number(),
  })
    .index("by_challenge", ["challengeId"])
    .index("by_challenge_user", ["challengeId", "userId"]),

  // FORGOTTEN CLUB (convex/forgottenClub.ts). Name a club each of five players
  // played for; the rarer the club, the more points (1–5), 30 seconds each on
  // the SERVER's clock. "daily" = the player's one attempt at that UTC date's
  // five, "challenge" = a friend replaying a PAST date's five from a link.
  // The five questions are frozen into the row (clubs and points included), so
  // a data fix never changes a game in progress. The answers live only here
  // and in the reveal payload of a question that is over.
  forgottenClubSessions: defineTable({
    userId: v.id("users"),
    kind: v.union(v.literal("daily"), v.literal("challenge")),
    dateKey: v.string(),
    challengeId: v.optional(v.id("forgottenClubChallenges")),
    rounds: v.array(
      v.object({
        id: v.string(),
        first: v.string(),
        last: v.string(),
        no: v.number(),
        level: v.number(),
        look: v.object({ skin: v.number(), hair: v.number(), style: v.string() }),
        clubs: v.array(v.object({ c: v.string(), pts: v.number() })),
        // When the clock started: absent until the player opens the question.
        openedAt: v.optional(v.number()),
        // Guesses that missed (wrong or unknown club), for the per-question cap.
        tries: v.optional(v.number()),
        // How it ended: absent while it is still to play.
        end: v.optional(v.union(v.literal("right"), v.literal("skip"), v.literal("timeout"))),
        club: v.optional(v.string()),
        pts: v.optional(v.number()),
        fixed: v.optional(v.boolean()),
        // Percent of players who gave this answer, as it stood then.
        share: v.optional(v.number()),
      }),
    ),
    current: v.number(),
    score: v.number(),
    status: v.union(v.literal("active"), v.literal("completed")),
    // What is left of the day's allowance for answers a bad connection
    // delivered late (lib/forgottenClub.ts LATE_ALLOWANCE_MS).
    lateLeftMs: v.number(),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_user_kind_date", ["userId", "kind", "dateKey"])
    .index("by_kind_date_status", ["kind", "dateKey", "status"]),

  // The five questions dealt on each UTC date, written by the day's first
  // player. History is what stops a question coming back before the pool is
  // used, and what keeps a date's five fixed when the pool grows.
  // How many players answered each club for each player: what decides how rare
  // an answer is (lib/forgottenClub.ts livePoints).
  forgottenClubAnswers: defineTable({
    questionId: v.string(),
    club: v.string(),
    count: v.number(),
  }).index("by_question", ["questionId", "club"]),

  forgottenClubDays: defineTable({
    dateKey: v.string(),
    questionIds: v.array(v.string()),
  }).index("by_date", ["dateKey"]),

  forgottenClubChallenges: defineTable({
    fromUserId: v.id("users"),
    sessionId: v.id("forgottenClubSessions"),
    dateKey: v.string(),
    score: v.number(),
    total: v.number(),
    createdAt: v.number(),
  })
    .index("by_session", ["sessionId"])
    .index("by_from_created", ["fromUserId", "createdAt"]),

  forgottenClubChallengeResults: defineTable({
    challengeId: v.id("forgottenClubChallenges"),
    userId: v.id("users"),
    sessionId: v.id("forgottenClubSessions"),
    score: v.number(),
    total: v.number(),
    createdAt: v.number(),
  })
    .index("by_challenge", ["challengeId"])
    .index("by_challenge_user", ["challengeId", "userId"]),

  // TOP 10 (convex/top10.ts) — one list a day, the same for everyone; three
  // misses end it. Same row model as Missing Letters. `listId` names the list
  // in convex/data/top10.json and `found` its rows, in the order they were
  // named: a list's rows must never be reordered once it has been dealt.
  top10Sessions: defineTable({
    userId: v.id("users"),
    kind: v.union(v.literal("daily"), v.literal("endless"), v.literal("challenge")),
    dateKey: v.string(),
    challengeId: v.optional(v.id("top10Challenges")),
    listId: v.string(),
    found: v.array(v.number()),
    // The names that cost a life, as typed (a club by its own name).
    misses: v.array(v.string()),
    score: v.number(),
    gaveUp: v.optional(v.boolean()),
    status: v.union(v.literal("active"), v.literal("completed")),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_user_kind_date", ["userId", "kind", "dateKey"])
    .index("by_kind_date_status", ["kind", "dateKey", "status"]),

  top10Challenges: defineTable({
    fromUserId: v.id("users"),
    sessionId: v.id("top10Sessions"),
    dateKey: v.string(),
    score: v.number(),
    total: v.number(),
    createdAt: v.number(),
  })
    .index("by_session", ["sessionId"])
    .index("by_from_created", ["fromUserId", "createdAt"]),

  top10ChallengeResults: defineTable({
    challengeId: v.id("top10Challenges"),
    userId: v.id("users"),
    sessionId: v.id("top10Sessions"),
    score: v.number(),
    total: v.number(),
    createdAt: v.number(),
  })
    .index("by_challenge", ["challengeId"])
    .index("by_challenge_user", ["challengeId", "userId"]),

  verveGridSessions: defineTable({
    userId: v.optional(v.id("users")),
    sport: v.string(),
    boardTemplateId: v.optional(v.string()),
    boardAxisFamily: v.optional(v.string()),
    difficulty: v.optional(v.string()),
    rows: v.array(
      v.object({
        type: v.string(),
        key: v.string(),
        label: v.string(),
      }),
    ),
    cols: v.array(
      v.object({
        type: v.string(),
        key: v.string(),
        label: v.string(),
      }),
    ),
    cells: v.array(
      v.object({
        rowIdx: v.number(),
        colIdx: v.number(),
        validPlayerIds: v.array(v.string()),
        guessedPlayerId: v.optional(v.string()),
        guessedPlayerName: v.optional(v.string()),
        correct: v.optional(v.boolean()),
      }),
    ),
    remainingGuesses: v.number(),
    correctCount: v.number(),
    status: v.union(v.literal("active"), v.literal("completed")),
    expiresAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_expiresAt", ["expiresAt"]),

  // Career Path (solo, casual) gameplay state. Content lives in-bundle
  // (convex/data/football_career_paths.json) — sessions denormalize the shown
  // clubs so a mid-round content update can't reshuffle an active game.
  // answerName is server-only: careerPath.getSession strips it.
  careerPathSessions: defineTable({
    // Career Path is guest-playable: a session belongs to EITHER an auth user or
    // an unauthenticated guest (identified by the hash of a client-held token).
    userId: v.optional(v.id("users")),
    guestTokenHash: v.optional(v.string()),
    sport: v.string(),
    entryId: v.string(),
    answerName: v.string(),
    // A club is a bare name (permanent spell) or { name, loan } for a loan.
    clubs: v.array(
      v.union(
        v.string(),
        v.object({ name: v.string(), loan: v.optional(v.boolean()) }),
      ),
    ),
    difficulty: v.string(),
    // Optional for backwards compatibility with sessions created before the
    // two-mode Career Path entry screen shipped.
    mode: v.optional(v.union(v.literal("classic"), v.literal("ladder"))),
    ladderRound: v.optional(v.number()),
    // The full advertised run stays server-side. IDs encode player names, so
    // this queue must never be projected by a public query or mutation.
    ladderEntryIds: v.optional(v.array(v.string())),
    // Prepared ladder rounds begin after the previous answer reveal. Keeping
    // this server-authored makes the 30-second window fair even when the next
    // prompt is delivered in the previous round's terminal response.
    startsAt: v.optional(v.number()),
    deadlineAt: v.optional(v.number()),
    // The four names once the player asked for them (careerPath.showNames).
    names: v.optional(v.array(v.string())),
    resolution: v.optional(v.union(
      v.literal("guessed"),
      v.literal("skipped"),
      v.literal("timed_out"),
    )),
    score: v.number(),
    status: v.union(
      v.literal("active"),
      v.literal("correct"),
      v.literal("failed"),
    ),
    expiresAt: v.number(),
    closeCallCount: v.number(),
    guesses: v.array(v.object({
      guessName: v.string(),
      correct: v.boolean(),
      closeCall: v.boolean(),
      scoreAfter: v.number(),
      createdAt: v.number(),
    })),
    maxGuesses: v.number(),
    wrongGuessCount: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_guest", ["guestTokenHash"])
    .index("by_expiresAt", ["expiresAt"]),

  // ── THE DRAW (engine CONTRACT v1.0, serving Ticket A) ──

  // The active card pool. Seeded via app/scripts/seedDrawCards.ts →
  // drawSeed.seedSyntheticCards from the SYNTHETIC generator with a pinned
  // seed; a future real (CIE) set is a reseed under a new setVersion — zero
  // code change. `synthetic` makes the content's provenance visible in data.
  drawCards: defineTable({
    cardId: v.string(),
    name: v.string(),
    rating: v.number(),
    clubs: v.array(v.string()),
    nation: v.string(),
    era: v.string(),
    // Ordinal era-bucket index (0 = oldest) — required by eraBefore/eraAtLeast
    // fixture modifiers, so it is part of the stored card, not derived.
    eraIndex: v.number(),
    position: drawPosition,
    setVersion: v.string(),
    synthetic: v.boolean(),
  })
    .index("by_setVersion", ["setVersion"])
    .index("by_setVersion_cardId", ["setVersion", "cardId"]),

  // Singleton flag gate. Every public draw function checks it: disabled ⇒
  // throw unless the caller is a tester. Managed via drawSeed.updateSettings
  // (internal, npx convex run only).
  drawSettings: defineTable({
    enabled: v.boolean(),
    testerUserIds: v.array(v.id("users")),
    activeSetVersion: v.string(),
    configVersion: v.string(),
  }),

  // One board per UTC date, identical for all users (leaderboard fairness).
  // boardSeed is the first non-dead k in hash(dateKey, k) — the P0-runtime
  // CONTRACT INVARIANT reroll chain; rerollIndex records how far it walked.
  // The resolved BoardSpec is snapshotted as an audit pin against set/config
  // drift; completion replays against a fresh regeneration (draw.ts B2 gate).
  // boardSeed and the snapshot are SERVER-ONLY: no public payload may include
  // them pre-completion (post-completion the board rows may be revealed, the
  // seed never).
  drawDailyBoards: defineTable({
    dateKey: v.string(), // "YYYY-MM-DD" UTC
    boardSeed: v.string(),
    rerollIndex: v.number(),
    setVersion: v.string(),
    configVersion: v.string(),
    // E5 — Daily Deck pin: present when the day serves a SLICE of the active
    // set (large real sets). The realized slice card ids + profile version
    // are snapshotted so replay identity and audits never re-run selection.
    sliceCardIds: v.optional(v.array(v.string())),
    sliceConfigVersion: v.optional(v.string()),
    board: v.object({
      seed: v.string(),
      rows: v.array(v.array(drawCardSnapshot)),
      fixtures: v.array(drawFixture),
    }),
    generatedAt: v.number(),
  }).index("by_dateKey", ["dateKey"]),

  // One run per user per dateKey (enforced server-side in draw.startRun).
  // The server owns all state: choiceLog is the complete decision record and
  // the ONLY thing the client ever contributed (one validated Choice at a
  // time); score/result are written exclusively by the completion replay
  // gate. `score` is denormalized out of `result` for the leaderboard index.
  drawRuns: defineTable({
    userId: v.id("users"),
    dateKey: v.string(),
    boardId: v.id("drawDailyBoards"),
    choiceLog: v.array(drawChoice),
    status: v.union(
      v.literal("drafting"),
      v.literal("running"),
      v.literal("banked"),
      v.literal("busted"),
      v.literal("fullclear"),
    ),
    // Draft line fingerprint (offer indices row 0..5, e.g. "021102"), set
    // when the draft completes; feeds getRarity ("X% drafted this line").
    draftLineHash: v.optional(v.string()),
    score: v.optional(v.number()),
    result: v.optional(
      v.object({
        finalScore: v.number(),
        roundsCleared: v.number(),
        outcome: v.union(
          v.literal("banked"),
          v.literal("busted"),
          v.literal("fullclear"),
        ),
        rounds: v.array(drawRoundBreakdown),
      }),
    ),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
    // Ticket I — public share-link slug ("DR" + 10 chars, duels.linkCode
    // scheme), allocated at run completion (and backfilled for older
    // completed runs). Looked up unauthenticated by drawShare.getSharedRun,
    // which serves ONLY the spoiler-free summary.
    shareSlug: v.optional(v.string()),
  })
    .index("by_user_date", ["userId", "dateKey"])
    .index("by_date_score", ["dateKey", "score"])
    .index("by_shareSlug", ["shareSlug"]),

  // Daily-draw streak — consecutive UTC dateKeys with a completed run. Own
  // table so profile.ts / the users table stay untouched.
  drawStreaks: defineTable({
    userId: v.id("users"),
    current: v.number(),
    best: v.number(),
    lastPlayedDateKey: v.string(),
  }).index("by_user", ["userId"]),
});
