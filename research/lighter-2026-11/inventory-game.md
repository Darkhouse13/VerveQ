# VerveQ game-surface inventory (2026-11-27, read-only)

Paths relative to /home/darkhouse/verveq. Frontend = `app/src`, backend = `app/convex`, Android = `mobile/`.
LOC are raw `wc -l` (tests included where noted). Usage numbers come from memory files
(mode-usage-report-2026-11-04, stats-sweep-2026-11-26), not re-pulled.

## 1. Web routes (`app/src/App.tsx`)

Entry: `/` = EntryRoute (cold landing / login / forwards to `/home` by session).
Short links: `/play` -> Career Path (ref=play); `/older` -> Who's Older; `/letters` -> Missing Letters (ref=letters); `/weekend` also acts as the short link (ref=weekend, `?start=budget` -> builder).

### Game modes (all under ShellGate)
| Path | Mode | Gate | Reachable from |
|---|---|---|---|
| `/whos-older` (+`/older`) | Who's Older (daily 10 pairs, then endless; streak/reminder/challenge) | Session (anon ok) | Home TODAY |
| `/missing-letters` (+`/letters`) | Missing Letters (daily + endless) | Session | Home TODAY |
| `/daily?sport=` | Daily Quiz | Session | Home TODAY |
| `/daily-survival` | Daily Survival (SurvivalPlayScreen daily) | Session | Home TODAY |
| `/career-path` | Career Path (Classic + Ladder = CareerPathClassicGame / CareerPathLadderGame) | none, guest token | Home FEATURED |
| `/quiz` | Ranked Quiz | FullAccount | Home More games (collapsed, `#more`) |
| `/survival` | Ranked Survival | FullAccount | More games |
| `/verve-grid` | Verve Grid | Session | More games |
| `/higher-lower` | Higher or Lower | Session | More games |
| `/blitz` | Blitz (60 s) | Session | More games |
| `/difficulty?sport=&mode=` | difficulty picker -> knowledge Quiz / Which Came First (`came_first`) | none | More games (COMPETE_KNOWLEDGE_TILES) |
| `/duels`, `/duels/history`, `/duel/:linkCode`, `/duel/play/:id`, `/duel/result/:id` | async head-to-head duels | Username (link landing public) | Home FRIENDS; share links `/s/d/` via nginx -> Convex |
| `/arena`, `/arena/:code` | Challenge Arena (group rooms) | Username | Home FRIENDS |
| `/rivals`, `/rivals/:opponentUserId` | Rivals | Username | Profile (not Home) |
| `/forge` | Community question Forge | FullAccount, only if forge.canAccess | Profile -> Labs only |
| `/learn`, `/learn/run`, `/learn/review`, `/learn/mastery` | Learn (21 ladders) | Session | Profile -> Labs only |
| `/draw`, `/draw-harness`, `/s/r/:slug` | THE DRAW (flag VITE_DRAW_ENABLED, LIVE on prod per memory) | none | Home TODAY card (HomeDrawCard) when gated in; share landing `/s/r/` |

### THE WEEKEND (fantasy)
`/weekend` hub (nav tab), `/weekend/squad` (budget builder, Session), `/weekend/how-to-play`, `/weekend/fixtures`, `/weekend/leaderboard` (public), `/weekend/crews`, `/weekend/crew/:code`, `/weekend/crew/:code/command`, `/weekend/draft/:roomId`, `/weekend/vote`, `/weekend/court`, `/weekend/sheet/:roomId`, `/weekend/receipt/:gameweekId` (Username tier), `/weekend/vote-harness` (dev).

### Shell / account
`/home` (Play tab), `/ranks` and `/leaderboard` (one RanksScreen, Ladder | Leaderboard segments), `/profile`, `/settings`, `/account`, `/welcome`, `/upgrade`, `/onboarding`, `/privacy`, `/terms`.
Static (not React): `app/public/privacy`, `/terms`, `/delete-account` (Play data-deletion URL).
Dev-only: `/dev/kitchen-sink`, `/draw-harness`, `/weekend/vote-harness`.

### Redirects (kept for old/SEO links)
`/compete*`, `/sport-select`, `/results`, `/daily-results`, `/blitz-results` -> `/home#more`; `/challenge`, `/duel` -> `/duels`; `/daily-quiz` -> `/daily`; `/higherlower`, `/vervegrid` -> hyphenated; `/learn/geography*`, `/learn/prototype` -> `/learn`; `/v2*` -> drop prefix (nginx 301 + DropV2Redirect). Live Match routes removed 2026-07 (NotFound).

### SEO static layer (`app/seo/`, generated at end of `vite build`; dist counts of index.html)
- `/games/*` 8 pages (games.mjs: daily-football-quiz, career-path, higher-or-lower, football-survival, football-grid, football-duels...)
- `/football-quiz/*` 162 (daily quiz archive; snapshot `app/seo/snapshots/daily-quiz-archive.json` 450 KB, live fetch of `seoArchive:dailyQuizArchive` when VITE_CONVEX_URL set)
- `/who-played-for/*` 574 (player pages; uses `loadPlayers` data.mjs)
- `/career-path-quiz/*` 70
- `/fr/*` 170, `/es/*` 171, `/about` 1; sitemap.xml has 865 `<loc>`
- Entry OG cards `dist/entry/<id>.html` for /older, /letters, /weekend, /draw (nginx `$spa_shell` map, `deploy/nginx.conf`).
- SEO pages' Play CTAs link to: /career-path, /daily, /daily-survival, /higher-lower, /verve-grid, /blitz, /duels, /compete (redirect).
- Static pages cover only older game modes; no static page for Who's Older / Missing Letters / Weekend (only OG entry cards).

## 2. Navigation and Home
`app/src/lib/shellTabs.ts`: four tabs Play (`/home`) | Weekend (`/weekend`) | Ranks (`/ranks`) | Profile (`/profile`, also lights for /settings). Mobile bottom bar `components/shell/ShellNav.tsx`; md+ has side layout.
Home (`pages/shell/ShellHomeScreen.tsx`, sections from `competeModeTiles.ts`):
1. TODAY: Who's Older, Missing Letters, Daily, Daily Survival (+ THE DRAW card)
2. FEATURED: Career Path
3. FRIENDS: Duels + Arena ("Challenge a friend")
4. MORE GAMES (collapsed, `#more`): Quiz, Survival, Verve Grid, Higher/Lower, Blitz, knowledge Quiz, Which Came First
Profile -> Labs: Learn, Forge (if eligible), Rivals. Weekend has no Home card (tab only).

## 3. Backend

### Crons (`app/convex/crons.ts`)
| Name | Schedule (UTC) | What | Dependency |
|---|---|---|---|
| season-check | daily 00:00 | seasonManager.checkSeason (ranked season rollover) | none |
| daily-challenge-generator | daily 00:01 | dailyChallenge.generateTodaysChallenges | none |
| draw-daily-board | daily 00:02 | drawBoards.generateTodaysBoard | none |
| elo-decay-check | daily 00:05 | eloDecay.runDecay | none |
| daily-active-users-email | daily 00:30 | opsActiveUsers.emailDailyReport (founder ops email) | Resend |
| expired-session-cleanup | hourly | maintenance.cleanupExpiredSessions | none |
| async-duel-expiry | hourly | duels.expireStaleDuels | none |
| fantasy-club-catalog | hourly | fantasySquads.rebuildClubCatalog | none |
| challenge-arena-expiry | hourly | challengeArenas.expireStaleArenas | none |
| whos-older-reminders | hourly :13 | whosOlderReminders.sendDueReminders (per-subscriber local-morning email) | Resend |
| fantasy-sync-fixtures | */15 (:00,15,30,45) | fantasyIngest.syncFixtures (8 req/run ~768/day) | API-Football |
| fantasy-lock-sweep | :05,20,35,50 | fantasyLocks.lockSweep | none (reads synced fixtures) |
| fantasy-score-fixtures | :10,25,40,55 | fantasyScores.scoreDueFixtures (post-FT stats pulls, refuses >500 calls/gw in comment; memory says ceiling now 1600) | API-Football |
| fantasy-settle-gameweeks | :02,17,32,47 | fantasyScores.settleGameweeks (no network) | none |
| fantasy-court-resolve | quarter-hourly (COURT_RESOLVE_MINUTES :7,22,37,52) | fantasyCourt.resolveDueClaims | none |
| fantasy-availability-sweep | hourly :43 | fantasyAvailability.refreshAvailability (/injuries, <=8 req) | API-Football |
| fantasy-draft-room-sweep | every 5 min | fantasyDraftRooms.draftRoomSweep (guarded no-op) | none |
| fantasy-transfer-sweep | daily 04:40 | fantasyTransfers.sweepTransfers (~156 + calls) | API-Football |
| fantasy-squad-reconcile | Thu 04:50 | fantasySquadReconcile.reconcileSquads (156 + calls) | API-Football |
| fantasy-season-stats-sweep | Tue 03:23 | fantasySeasonStats.refreshSeasonStats (~250 calls) | API-Football |
Total 20 crons: 11 are fantasy (`fantasy-*`), 6 of them call API-Football; 8 more fire every <=15 min.
(c022c86 added 2 lines to crons.ts: fantasy-club-catalog + expiry-cleanup related.)

### External dependencies
- API-Football (`FantasyApiFootball`, `convex/fantasyApiFootball.ts`, `process.env.API_FOOTBALL_KEY`): ONLY the Weekend (fantasy*) pipeline. Pro plan, 7,500 req/day cap, ~1,400+/day typical draw (sync ~768 + transfers ~156 + avail <=192 + scoring). Paid monthly; lapsed twice (09-02..09-07, 10-07..10-10); memory: Pro paid to 2026-11-10 (renewal status after that NOT verified here). Also `scripts/fetchSportsData.ts` for dataset building (offline).
- Resend (`RESEND_API_KEY`, `EMAIL_FROM`): password-reset OTP (`authEmail.ts`), Who's Older reminders (`whosOlderReminders.ts`), founder daily active users email (`opsActiveUsers.ts`). Memory: email reminders produced zero sign-ups.
- PostHog: frontend capture key (VITE_POSTHOG_KEY) + server `posthogServer.ts` (used by `duelShare.ts`). Read access needs owner phx_ key. Draw emits no analytics.
- Sentry: frontend (`src/main.tsx`, ErrorBoundary), CLI logged in to 2026-11-26; build upload via host `/etc/verveq/sentry.env`.
- Convex: prod `different-lynx-153`, dev `admired-warthog-495`. `app/convex` is 24 MB on disk / 160 files. Convex re-evaluates the bundle per call (memory: convex-module-load-cost).
- Hosting: single host (Docker + nginx, `deploy/`), CI ships frontend only; Convex deploy manual.
- Not in the app but fed by it: social pipeline `tools/social/*` (Postiz, Meta tokens expire 2026-12-14, FAL for TTS only) and `tools/content-factory` (Remotion). Not app runtime.
- No Stripe/ads in app code found.

## 4. Per-mode footprint
Convex file LOC / frontend LOC / tables / banks. Frontend LOC for modes is in `pages/shell/play/*` (5,597 lines total for all 10 play screens + Career Path games).
| Mode | Convex | Tables | Bank loaded in function bundle |
|---|---|---|---|
| Who's Older | whosOlder.ts 500 + lib/whosOlder.ts + whosOlderRetention + whosOlderReminders 448 | whosOlderSessions, Challenges, ChallengeResults, Reminders, ReminderLinks, dailyStreakLinks/Transfers | data/whos_older_players.json 21 KB (small); daily date-seeded, no live refresh |
| Missing Letters | missingLetters.ts 502 + lib | missingLettersSessions/Challenges/ChallengeResults | missing_letters_players.json 20 KB |
| Career Path | careerPath.ts 649 | careerPathSessions | football_career_paths.json 331 KB (static) |
| Daily Quiz | dailyChallenge.ts 971 | dailyChallenges, dailyAttempts, dailyScoreHistograms | quizQuestions table (DB) |
| Daily Survival / Survival | survivalSessions.ts 1,977 | survivalSessions | HEAVY: football_survival_index 2.3 MB, football_player_metadata 3.5 MB, survival_initials_map 0.78 MB, +tennis/NBA JSON ~0.13 MB (~6.7 MB/ call load) |
| Quiz / knowledge / came_first | quizSessions.ts 573, lib/questionCatalog | quizSessions, quizQuestions, quizQuestionCatalogs, rankedPendingQuestions, quizQuestionTranslations | question seed TS modules (knowledge*, *Questions*, learn*Ladder*: ~4.1 MB of TS source in convex/) |
| Verve Grid | verveGrid.ts 519 | verveGridApprovedIndex, BoardCatalogs, Boards, Sessions | DB-backed |
| Higher/Lower | higherLower.ts 620 | higherLower{PoolCatalogs,Pools,Facts,Sessions,Decks} | DB-backed |
| Blitz | blitz.ts 478 | blitzSessions, blitzScores | uses quiz questions |
| Duels | duels.ts 1,549 + duelShare/duelShareCardNode | duels, duelShareCards, rivalries, challengeNotifications | share-card fonts lib/shareCardFontData |
| Arena | challengeArenas.ts 2,832 (+ArenaContent/Cie/Selection) ; frontend pages/arena 1,548 | arenas, arenaAnswers, arenaRecentlySeenQuestions | arena content modules |
| Draw | draw.ts 742, drawBoards 300, drawSeed, drawShare ; frontend components/draw 3,504 + pages/draw 656 | drawCards, drawSettings, drawDailyBoards, drawRuns, drawStreaks | drawCardsReal.candidates.v5.json 243 KB in bundle; convex/data also holds ~6.5 MB of drawCardsReal.* build files (dossier 2.1 MB, verify2 2.2 MB: not imported by runtime code per grep) |
| Learn | learn.ts 845 + ~25 learn*Ladder*.ts modules; frontend 758+445 | learnMastery, learnSessions, learnRungReviews | ladder TS modules |
| Forge | forge.ts 350 | questionSubmissions, submissionVotes | none |
| Weekend | 24 fantasy*.ts + 17 lib/fantasy*.ts = 25,230 lines (incl. 5 sims); frontend weekend screens + components/weekend 10,065 lines | 41 fantasy* tables (gameweeks, fixtures, players, squads, crews, draft, scores, crowd votes, court, transfers, season stats...) | none big; live data from API-Football |
| Ranks/Profile/Auth | leaderboards 132, profile 90, achievements, games 117, eloDecay, seasonManager | userRatings, gameSessions, seasons, seasonHistory, achievements, userAchievements, users, usernameClaims | none |
Whole schema: 97 tables. Frontend total 99,071 lines TS/TSX (incl. tests). Whole backend modes needing live refresh: ONLY Weekend (API-Football) and Daily Quiz (self-generated at 00:01 from DB pool). Who's Older / Letters / Draw are date-seeded from bundled banks.
Mode demand (organic, memory): 90d players Who's Older 642, Missing Letters 543, Career Path 441, Daily 341, Daily Survival 234, Ladder 192, Verve Grid 80, Quiz 50, H/L 48, Draw 31, Blitz 22, Survival 15; Learn 0; Forge 1 qualified; Weekend collapsed to ~1-3 squads/wk by Nov. Week of 11-26: Letters 223, Who's Older 138, Daily 72, Career Path 69, Daily Survival 56.

## 5. Mobile (Expo SDK 58, expo-router, package com.verveq.app, version 1.0.0)
- 16,795 lines under `mobile/src`; same Convex backend. `mobile/eas.json`: development/preview = DEV backend APK; production = AAB against PROD; `submit.production` is empty.
- Screens (`mobile/src/app`): tabs (index, weekend, ranks, profile), quiz, daily-quiz, daily-survival, survival, blitz, higher-lower, verve-grid, came-first, career-path (index/classic/ladder), whos-older + older, missing-letters + letters, arena, duels (+new, [id], duel/[code]), rivals, friends, inbox, notify, settings, sign-in, create-account, pick-name, welcome, s/d, weekend/* (court, crews, crew, draft, fixtures, how-to-play, leaderboard, pick, player, receipt, sheet, squad, vote).
- Not in mobile: Learn (owner: OUT), Forge (later), Draw (planned later release), Google Sign-In (built but hidden via GOOGLE_SIGN_IN_ENABLED=false in `mobile/src/components/account/social.tsx`).
- Recent commits: 1956a8e initial app; 015dd9f full leaderboard + H/L end screen; c022c86 pre-submission security/perf/design review (+prod convex deploy, club catalog rebuild); 1328900 in-app + web account deletion (`convex/accountDeletion.ts`, `app/public/delete-account/index.html`); ce4587d hide Google sign-in.
- Release status: per memory (11-09) NOT yet submitted to Play; remaining blockers listed then: Google Sign-In backend (hidden), push-notification backend (none exists), assetlinks SHA256 for `/.well-known/assetlinks.json`, empty eas submit profile (needs service-account key). No docs/ANDROID*.md exists. Verify submit state with owner.

## 6. Already flagged in docs
- `docs/OPEN_BUGS.md` (2026-11-04/08): #1 Quiz Master unlock, #2 Rivals for username-only, #4 Arena heartbeat/Away, #5/#6 achievements seed, #7, #10 guest->account sign-in remount: FIXED and shipped (31497ae/5b3426a per memory). #3 async duels: prod 90d 41 created, 34 expired, 1 resolved; web two-browser walk still open. #8 Weekend club data: provider data. #9 finished ranked quiz sessions never deleted (storage, low; owner ruled 7-day deletion 11-05).
- `docs/DEPLOYMENT.md` is stale on THE DRAW flag (says absent; actually live via host CI wrapper) and prod flags live in the CI wrapper.
- `docs/DECISIONS.md` (605 lines): standalone promo reels retired; chain-long killed; VerveQ ONE (10-21), no /v2 (10-22), onboarding rulings.
- Comments in code: Live Match removed 2026-07; legacy v1 result pages retired; `SHELL_ROUTES.compete` and `competeSport*` DEPRECATED aliases; `/difficulty` still used by knowledge modes.
- `convex/crons.ts`: Quiz catalogs rebuild on demand, no cron.
- `docs/REPO_INVENTORY.md` abridged and out of date (says crons = season + ELO decay).
- Learn: "21 hand-authored ladders, 0 players in 45 days" (ShellProfileScreen comment); Forge only 1 qualified player.
- Return rate ~2-5% regardless of mode (stats-sweep 11-26); email reminders: zero sign-ups.

## 7. Coupling risks if a mode is removed
- Home tiles: `app/src/pages/shell/competeModeTiles.ts` (PLAY_*_KEYS) + `playSectionsContract` tests: every live mode must sit in exactly one section; removing one needs the key and test updated. Desktop Home is a height-budgeted grid (842 px).
- Survival: `SurvivalPlayScreen` shared by `/survival` (ranked) and `/daily-survival`; `survivalSessions.ts` also serves daily. Survival writes ELO (Ranks leaderboard Quiz/Survival/Blitz boards, achievements, `games.ts` finalizers).
- Quiz: `QuizPlayScreen` reused by `DailyQuizPlayScreen`; Duels, Arena, Blitz and Which Came First all draw on quiz questions / `questionCatalog`. Removing Quiz data affects all.
- Daily Quiz archive feeds 162 + FR/ES SEO pages (`seoArchive.ts`, snapshot JSON) and homepage SEO; sitemap lists them.
- SEO pages link to /career-path, /daily, /daily-survival, /higher-lower, /verve-grid, /blitz, /duels, /compete: removed routes need redirects or the generated pages change (`app/seo/pages/*.mjs`, `gamesIntl.mjs`).
- `/older`, `/letters`, `/play`, `/weekend` are short links used in social reel CTAs (`tools/social/*`, ref=yt etc.), IG bio link (memory: bio -> /older drives ~75% of Who's Older dailies), OG entry cards (`app/seo/entries.mjs`, nginx `$spa_shell`). Missing Letters and Who's Older share `dailyStreakLinks` / `whosOlderRetention` / reminder tables via `game` field; Missing Letters is the Who's Older end game.
- Weekend: nav tab, `weekend_entry_clicked` analytics, paid-link `?start=budget`, reel CTAs; shares `users`, `leaderboards`? (own leaderboard); `fantasy*` crons are 11 of 20; removing stops API-Football spend but 41 tables + `FavoriteClub` picker + mobile `weekend/*` (largest mobile folder) + Profile/Receipts depend on it. Court/crowd vote/draft rooms are internal to it.
- Duels <-> Rivals <-> challengeNotifications <-> `/s/d/` nginx Convex share route <-> mobile `s/d`, `duel/[code]`, inbox, friends. Rivals page only reachable from Profile.
- Arena: 2.8 k lines + `arena-logos` public assets + shared invite deep links (`/arena/:code`); mobile arena folder.
- Learn is isolated (own tables, own 25 TS ladder modules, Profile Labs link; mobile excludes it), as is Forge (needs forge.canAccess; Profile Labs + `questionSubmissions`; achievement "The Architect" depends on it, seeded in `seedAchievements.ts`).
- Draw: HomeDrawCard, `/s/r/:slug`, `drawShare`, `drawBoards` cron, nginx OG card; zero analytics.
- Auth/Profile: ranks/achievements/accountDeletion purge touches tables of every mode (`convex/accountDeletion.ts` purgeUserData lists per-mode tables; must be updated when tables are dropped).
- Higher/Lower, Verve Grid, Blitz: have SEO landing pages but tiny usage (one person = 40-45% of starts for HL and Grid); only coupled to Home More games + ranks boards (Blitz leaderboard) + SEO.
