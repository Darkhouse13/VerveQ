# VerveQ "lighter" plan — DRAFT for review (2026-11-27)

Owner brief: VerveQ started as a game to play with friends. Owner no longer expects anything from it
(no revenue path, ~300 players/week, return ~2-5%). Goal: keep it running in the background, make it a
lighter game and lighter to maintain, cut what doesn't work, keep what works, don't confuse users.
NOTHING is acted on until the owner validates. Inventories: inventory-game.md, inventory-content.md (same dir).

## Evidence (PostHog prod, is_test excluded, pulled 2026-11-27)

### Game modes, last 30 days (players = distinct browsers that started a game)
| Mode | Players 30d | Starts 30d | Players 90d | Completion | Top-1 person share of starts | Played on 2+ days | Entry: Home / direct / SEO |
|---|---|---|---|---|---|---|---|
| Missing Letters (daily) | 664 | 776 | 1065 | 61% | 3% | 43 | 160 / 509 / 5 |
| Who's Older (daily) | 498 | 570 | 1019 | 71% | 4% | 27 | 142 / 356 / 8 |
| Daily Quiz | 283 | 384 | 537 | 52% | 11% | 21 | 117 / 146 / 29 |
| Career Path (classic) | 251 | 1281 | 537 | 78% | 7% | 12 | 119 / 89 / 48 |
| Daily Survival | 208 | 256 | 387 | 57% | 9% | 18 | 94 / 102 / 16 |
| Career Path Ladder | 110 | 204 | 269 | 45% | 21% | 5 | 52 / 34 / 26 |
| Missing Letters endless | 96 | 832 | 180 | 96% | 10% | 8 | |
| Verve Grid | 86 | 1252 | 146 | 14% | 32% | 9 | 26 / 37 / 29 |
| The Draw | 62 | 87 | 79 | 54% | 25% | 4 | 31 / 30 / 3 |
| Higher or Lower | 53 | 991 | 88 | 91% | 61% | 2 | 23 / 29 / 2 |
| Who's Older endless | 43 | 200 | 182 | 94% | 35% | 5 | |
| Blitz | 31 | 425 | 43 | 47% | 84% | 2 | 11 / 15 / 7 |
| Ranked Quiz | 13 | 45 | 53 | 53% | 40% | 3 | |
| Ranked Survival | 9 | 9 | 18 | 11% | — | 0 | |
| Learn | 0 (45d) | | | | | | Profile→Labs only |
| Forge | 1 qualified | | | | | | Profile→Labs only |
| THE WEEKEND (fantasy) | /weekend 34 humans 30d; 3 squads in 14 days | | | | | | nav tab |

Other surfaces, humans 30d: /home 453, /duels 56, /arena 33, /ranks 26, /profile 25, /upgrade 23, /rivals 11, /account 105.
SEO static pages, humans 30d: /who-played-for 265 (574 pages), quiz archive 54, FR/ES 46, game landings 45+54 (/games/career-path).
Traffic sources for new players/week: Instagram ~80-140, search ~45-70, direct ~25-55, Facebook ~10-16, YouTube 0.
Return (new players): next-day 1-3%, within 7d 2-5% since the 10-22 redesign (was 5%/9%). Same across modes.

### Backend weight (inventory-game.md)
- WEEKEND = 41 of 97 tables, ~25k Convex LOC + ~10k frontend LOC, 11 of 20 crons (8 fire every <=15 min),
  the ONLY consumer of paid API-Football (Pro, monthly; lapsed twice; ~1,400 calls/day).
- Survival (ranked + daily) loads ~6.7 MB JSON per Convex call.
- Learn (21 ladders, ~25 modules), Forge, Rivals: isolated, reachable only from Profile → Labs, ~0 use.
- Who's Older reminders email (hourly cron, Resend): zero sign-ups ever.
- Android app (Expo, 16.8k LOC) built, NOT submitted to Play; includes Weekend; missing push backend.

## Proposed GAME decisions

KEEP (the product = "daily football games, 2 minutes a day"):
1. Missing Letters (daily + endless) — #1 mode, the content engine's CTA.
2. Who's Older (daily + endless) — #2, IG bio link target.
3. Career Path (classic; Ladder folded in as is) — most starts, best completion, SEO-fed.
4. Daily Quiz — steady, feeds 162 + FR/ES SEO archive pages.
5. Daily Survival — 208 players, decent multi-day. (Open question: its 6.7 MB bank cost.)
6. ONE friends feature: Duels (async link challenge) — the original "play with my friends" reason. Open bug #3 (1 of 41 async duels resolved) must be checked before keeping it visible.

CUT (hide from Home/nav + redirect routes to /home first; delete code/tables in a second pass):
7. THE WEEKEND — collapsed; biggest code/cron/cost weight; stop API-Football subscription. Nav tab goes.
8. Verve Grid, Higher or Lower, Blitz — each effectively 1-2 heavy users; tiny reach.
9. Ranked Quiz, Ranked Survival, Which Came First, knowledge Quiz (/difficulty) — near-zero.
10. Learn, Forge, Rivals — zero use.
11. Arena (group rooms) — 33 visitors/30d, 2.8k LOC; Duels covers "friends".
12. The Draw — 62 players but 25% one person, zero analytics, own cron + 4k LOC frontend. (Borderline.)
13. Ranks tab — with ranked modes gone, ranks has nothing to rank; 26 visitors/30d. Nav = Play · Profile (or no nav bar).
14. /upgrade page (no payment exists), Who's Older email reminders + cron.

Follow-ons: SEO pages that link to cut modes get their CTAs repointed to kept modes (Career Path / Daily / Letters / Older); landing pages for cut modes 301 to /home or a kept game; sitemap regenerated. accountDeletion purge list updated when tables are dropped. Home tile contract tests updated.

Phasing (owner validates each):
- Phase 1 (frontend-only, reversible): Home shows only kept modes; nav tabs trimmed; routes of cut modes redirect to /home; SEO CTAs repointed.
- Phase 2 (backend): turn off fantasy crons, cancel API-Football, stop reminder cron; leave tables (data kept).
- Phase 3 (cleanup, optional): delete cut code/tables/banks after a quiet period with no complaints.

Android app: PARK it (don't submit). It doubles the surface to maintain; 2% of ~10K monthly views is ~200 installs. Revisit only if the web core shows return. (Alternative: trim to kept modes and ship as-is with no push.)

## Proposed CONTENT decisions

### Evidence (IG last 60 days by format; FB/YT last 30-60 days)
| Format | IG reels | IG median views | IG mean | IG max | IG median avg watch | FB median | YT median (30d) |
|---|---|---|---|---|---|---|---|
| Missing Letters | 96 | 3,980 | 20,650 | 581,154 | 20.7 s | 233 | 871 |
| Who's Older | 86 | 3,152 | 8,729 | 178,885 | 22.8 s | 216 | 9 (!) |
| Guess Who | 9 | 6,379 | 21,994 | 68,384 | 21.8 s | 240 | ~950 |
| Career Path reel | 10 | 4,336 | 3,996 | 7,996 | 17.0 s | 297 | 1,025 |
| Stop On Him | 10 | 3,096 | 2,872 | 3,822 | 5.4 s | 275 | 1,062 |
| Find Him | 10 | 2,659 | 3,931 | 14,940 | 8.1 s | 255 | 993 |
| Imposter (retired) | 11 | 1,075 | 1,991 | 5,969 | 16.9 s | 279 | — |
IG median per reel by fortnight (newest first): letters 3.7K/4.2K/5.4K/4.3K; older 2.7K/4.3K/4.5K/2.8K → fatigue.
All IG reels ≥20K views in 60 days: 11 letters, 6 older, 3 guess who. Hits = Missing Letters.
IG followers 1,866 (1,038 on 10-31). FB: 22 followers, ~230 plays/reel flat whatever the format; FB daily card 0 clicks (ended).
YouTube: 28 subs, ~1K/short floor, Who's Older shorts median 9 views (looks like repetitive-content suppression), 0 site visits.
Conversion: IG drives ~80-140 new players/week regardless of views (222K reel ≈ +40 players).
Ops: 4 reels/day (08:30 letters, 12:30 older, 17:30 test, 20:30 letters) on IG+FB, YT 3/day; queued to 12-04;
autofill runs on the owner's DESKTOP (systemd timer 10:00) → desktop must be on; Meta tokens expire 2026-12-14 (manual reconnect);
Guess Who / Career Path / Missing Club pools exhausted with no generator in autofill; only Find/Stop self-refill.

### Proposals
1. Keep 4 slots/day? → Proposed 3/day: 08:30 Missing Letters, 12:30 Who's Older, 17:30 rotating "third format"; drop 20:30 letters.
   (Counter-evidence: two of the biggest letters hits were 20:30. Reviewer to weigh.)
2. Third-format rotation: Guess Who (best median) + Career Path reel; wire both generators into autofill so they never run dry.
   Retire Stop On Him and Find Him (5-8 s watch time, no hits).
3. YouTube: post only Letters + Guess Who/Career Path (skip Who's Older, which YouTube is burying). FB: keep (costs nothing, owner ruling 10-22).
4. Make it unattended: move autofill + render from the desktop to the hetzner box (or accept desktop dependency).
5. Token expiry 12-14: one manual reconnect; add a reminder.
6. New formats to test in the 17:30 slot: reviewer to propose (constraints: fully automatable, no paid music, TTS ok but avoid
   AI-voice tone (riddles rejected for "childish/AI tone"), facts double-sourced, CTA points to a KEPT game).
