# Analytics

> **2026-11-28: THE WEEKEND (fantasy) is gone.** It ended 2026-11-27 and its code, crons, 32 `fantasy*` tables (emptied on prod), `API_FOOTBALL_KEY` and mobile screens were deleted 2026-11-28. `/weekend` URLs show a closing screen. Everything below about the Weekend is history. Final data export: `~/verveq-backups/weekend-final-2026-11-28.zip` on the owner desktop.

Product analytics run on PostHog (EU cloud, project `218670`). This document is
the contract: what fires, when, with which properties, how identity is stitched,
and how synthetic verification data is kept out of real analysis.

The governing rule, and the reason most of the design below looks the way it
does: **an event fires on a real user action or a real server state transition,
never on a route change.** A single-page app fires no pageview when someone
plays, and a redirect fires one when nobody did anything — so navigation is not
evidence of gameplay. Anything derived from a URL is provenance only, and is
marked as such.

## Where it lives

| Concern | File |
| --- | --- |
| Init, gating, identity, `track` | `app/src/lib/analytics.ts` |
| Pageviews (route change) | `app/src/components/AnalyticsPageviews.tsx` |
| Game loop registry | `app/src/lib/gameAnalytics.ts` |
| Entry door (provenance) | `app/src/lib/entrySource.ts` |
| SEO curiosity funnel | `app/src/lib/seoFunnel.ts` (started by `components/seo/SeoPageHost.tsx`) |
| WEEKEND entry + mode actions | `app/src/components/weekend/HomeWeekendCard.tsx`, `app/src/pages/shell/CompeteHeroCards.tsx`, `app/src/pages/shell/weekend/{BudgetSquadScreen,WeekendCrewsScreen}.tsx` |
| `/weekend` deep link | `app/src/lib/weekendDeepLink.ts` |
| Server-origin capture | `app/convex/lib/posthogServer.ts` |
| Scripted verification pass | `app/scripts/analyticsVerificationPass.mjs` |

Init is fail-closed: the SDK only starts in a **production build** carrying
`VITE_POSTHOG_KEY`. Dev, preview and key-less builds are a complete no-op.
Autocapture, session recording and `$pageleave` are off; nothing leaves the
client except what is listed below.

## Event taxonomy

### On every event

`platform`, `in_app`, `visit_day_number` and, since 26 Dec 2026, `release`: the
first seven characters of the commit the page was built from. A phone can hold
on to an old copy, so read it before blaming a release (`app/src/lib/visitContext.ts`).

### Core loop (SPA)

All three are keyed on the **server-minted session id** — the only honest
evidence that a game exists. A navigation that mints no session is silent.

| Event | Fires when | Properties |
| --- | --- | --- |
| `game_started` | a session mutation **resolves** with an id | `mode`, `entry_source`, `is_authenticated`, `account_state`, `start_trigger`, `look` (`3d` / `still`), and `flat_why` where it is `still` |
| `game_completed` | a real terminal state with a real outcome | `mode`, `score`, `questions_answered`, `duration_seconds`, `result` |
| `game_abandoned` | left mid-game (unmount, or `pagehide`) | `mode`, `questions_answered_before_exit`, and `exit_signal` **on the `pagehide` path only** |
| `game_resumed` | (from 27 Dec 2026) the player is back in a game they had left, or the page was loaded anew mid-game; its finish then counts, with `resumed: true` | `mode`, `questions_answered_before`, `same_visit` (`false`: the page was loaded anew) |
| `run_restarted` | (from 27 Dec 2026) "Start over" in the leave dialog (Blitz) | `mode` |
| `perf_vitals` | when the page is hidden or closed, up to 4 times where something new was measured (before 26 Dec 2026: on `pagehide` only, which missed 78% of iPhone players). Each covers the whole visit: **read the last `report` per `page`** | `worst_inp_ms`, `high_inp_count` (interactions >200ms), `interaction_count`, `long_task_count`, `long_task_total_ms`, `device_memory_gb`, `cpu_cores`, `connection_type`; for the 3D `room`, `room_why`, `room_for` (a game or `home`: what it was made ready for first), `room_one_by_one` (the driver makes effects only while the page stands still), `room_test_ms` (one picture while loading) and `room_beat_ms` (from one picture to the next at play), other `room_*_ms` — field responsiveness data (`app/src/lib/perfVitals.ts`); no per-interaction events, no PII |

`start_trigger` is load-bearing. **Every mode provisions its session in a mount
effect, and Career Path has no play CTA at all** — so arriving *is* starting.
A `game_started` carrying `start_trigger: "auto"` means *a game was
provisioned*, *not* *someone chose to play*, and includes visitors who bounced
in a second. Read engagement from `questions_answered`; the honest
"landed but never played" cohort is `game_abandoned` with
`questions_answered_before_exit: 0`.

Forced ends: a forced end is a **completion** only when it yields a real scored
outcome. Career Path's tab-switch penalty scores the run and shows a result card
→ completion. Quiz's `penalizeTabSwitch` stamps `abandonedAt` with no score
(`convex/quizSessions.ts`) and Daily's `forfeit` writes `score: 0, forfeited:
true` (`convex/dailyChallenge.ts`) → those are **abandons**; counting them as
completions would inflate completion rate. Survival's cash-out is voluntary and
scored → completion.

Two behaviours worth knowing:

- **Orphaned runs.** A tab holds one live game, so a new session means the
  previous run was left behind and it reports an abandon. What reaches this is a
  real replay ("Next player", a difficulty change) leaving a live run behind. A
  **locale switch** used to reach it too, where nobody had left anything: the
  play screens re-created `startGame` on a new `t` and minted a second server
  session. That is fixed at the source (below) for all three auto-start owners.
- **Tab-close.** Closing the tab destroys the JS context without React running
  any unmount cleanup, so per-screen handling never sees the most common real
  exit. `armExitAbandonReporting()` (`main.tsx`) covers it via `pagehide` +
  `sendBeacon`. `pagehide` **only**: `visibilitychange → hidden` also fires when
  a tab is merely backgrounded, and someone who switches apps and returns has
  abandoned nothing. The cost is that a mobile session killed while
  backgrounded is never seen — a real gap, preferred to a fabricated event.

  Only this path stamps `exit_signal` (`"pagehide"`). The in-app unmount path
  (`abandonRun`, `lib/gameAnalytics.ts`) emits `mode` and
  `questions_answered_before_exit` and nothing else, so an abandon **with no
  `exit_signal` at all** is an in-app exit — a route change away from a live
  game, or a run orphaned by a new session. Grouping abandons by `exit_signal`
  therefore drops every in-app exit into a null bucket rather than excluding
  none; treat absence as a value. (The funnel's `exit_before_play` is the
  exception — it always carries one.)

#### Solo results (Quiz, Survival, Daily Quiz, Daily Survival, Blitz)

Since VerveQ ONE P3.1 (2026-10-22) these modes show their result **in place**
on the mode's own route (`/quiz`, `/survival`, `/daily`,
`/daily-survival`, `/blitz`). The v1 pages `/results`, `/daily-results`
and `/blitz-results` are redirects now, so **their `$pageview`s stop** — read
finishes from `game_completed`, not from a result-page pageview.

| Event | Fires when | Properties |
| --- | --- | --- |
| `result_share_pressed` | "Share result" is pressed on a solo result | `mode` (`quiz` \| `survival` \| `daily-quiz` \| `daily-survival` \| `blitz`), `score` |
| `result_share_sent` | the native share resolves or the clipboard write succeeds (a dismissed share sheet sends nothing) | `mode`, `method` (`native` \| `clipboard`) |
| `daily_next_today_clicked` | the "Next today" card is tapped (shared with the twin dailies) | `from` (the mode slug above, `older` / `letters` / `forgotten` / `top10` / `draw`, `career-path`, `career-path-ladder`, `higher-lower`, `verve-grid`, or since 2026-12-29 `arena`, a friends' room), `to` (`older` \| `letters` \| `forgotten` \| `top10` \| `quiz` \| `survival` \| `draw` \| `home`) |

Share links keep `ref=…_share`, which `entry_source` counts as `share-link`:
`daily_share` (both dailies, unchanged), `blitz_share`, `quiz_share`,
`survival_share`.

### Identity

| Event | Fires when | Properties |
| --- | --- | --- |
| `username_claimed` | a claim **succeeds** | `entry_source`, `via_invite` |
| `account_login` | a password sign-in **succeeds** | `method` |

`username_claimed` is deliberately not hooked to `onComplete()`, which also
fires for a visitor who *already had* a username — that is an arrival, not a
claim. `account_login` fires in the `signIn` callback, not from the identify
effect, which re-runs on every app load for a signed-in user and would read as
a login on every reload.

### Anonymous curiosity funnel (static SEO pages only)

This funnel lives **only** on the six static SEO pages, and that is not
arbitrary: they are the one surface with a real, pressable CTA
(`Play Career Path — free`) and a real fold. In the app, every mode auto-starts
on mount, so `landing_cta_shown` has nothing to hook and `exit_before_play`
("left having never fired `game_started`") could essentially never fire.

| Event | Fires when | Properties |
| --- | --- | --- |
| `landing_viewed` | the page loads (after the SDK is ready) | `entry_source: "seo"`, `mode`, `is_authenticated`, `referrer_domain` |
| `landing_cta_shown` | the CTA is **≥50% in viewport** *and* the tab is foregrounded | `mode` |
| `landing_interacted` | first pre-game interaction, once per type | `interaction_type` (`scroll_past_fold` \| `tap`), `mode` |
| `game_start_intent` | the CTA is pressed | `mode`, `time_on_page_seconds` |
| `grid_box_found` | the finder on a "who played for" page ("Another box to fill?", since 2026-12-29) has answered a box | `a`, `b` (slugs), `with` (`club` \| `country`), `found` (how many players), `has_page` (we have a page for that box) |
| `exit_before_play` | real exit **without** pressing the CTA | `mode`, `furthest_step`, `time_on_page_seconds`, `exit_signal` |

`furthest_step` ∈ `landing` \| `cta_shown` \| `interacted` — it says how far a
curious visitor got before giving up, and its value is only worth anything
because `landing_cta_shown` requires genuine viewport visibility rather than DOM
presence.

`exit_before_play` is **suppressed when the CTA was pressed**: that is a hand-off
to the app, not a bounce, and firing it would count every converting visitor as
a drop-off. Whether the hand-off led to a game is answered by joining
`game_start_intent` to the SPA's `game_started` at analysis time. That also means
`furthest_step` never takes the value `start_intent` on these pages.

Delivery is `pagehide` **or** `visibilitychange → hidden`, first-one-wins, via
`sendBeacon`. There is no browser event meaning "gone for good", so a
backgrounded tab the visitor later returns to still reports — `exit_signal`
rides along so analysis can separate the two.

**Since 2026-09-23 (SEO-2)** the static pages are generated by
`app/seo/build.mjs` and carry the app bundle (so Play opens the game with no
page load). The funnel therefore runs inside the app through `lib/analytics`
(same token, same localStorage identity) instead of a separate posthog-js load
from `funnel.js`; event names and properties are unchanged, so the series
continues. Two additions: a `page_type` property (`game`, `games_hub`,
`quiz_archive`, `grid_answers`, `career_path_quiz`) now that the layer has data
pages as well as game pages, and `game_start_intent.target` (the Play href).
The funnel runs on every page under `/games/`, `/football-quiz/`,
`/who-played-for/` and `/career-path-quiz/`; `entry_source` is `seo` for
visits that land there. Crawlers stay out through posthog-js's own bot filter,
as before.

### THE WEEKEND (live mode)

The launched mode's events (FW-SHIP). All four obey the governing rule the
hard way: the entry events fire on a **press**, the mode events fire when the
**server confirms the state transition** — reaching `/weekend` or any
surface under it fires nothing at all.

| Event | Fires when | Properties |
| --- | --- | --- |
| `weekend_entry_clicked` | the WEEKEND nav tab is tapped from another tab (VerveQ ONE decision 10, 2026-10), or Ranks' "Weekend table" button is pressed. Historical: the Home entry card's PLAY NOW CTA and the Compete hero card, both retired with decision 10 | `source`, `placement` (`nav_tab` \| `ranks_table`; historical `home_card` \| `compete_hero`) |
| `weekend_squad_created` | `fantasySquads.createSquad` **resolves** — the budget squad row exists | `gw_number`, `entry` (`builder` \| `hub`) |
| `weekend_crew_created` | `fantasyDraftRooms.createCrew` **resolves** | — |
| `weekend_crew_joined` | `fantasyDraftRooms.joinCrew` **resolves** | — |

`source` keeps the waitlist funnel's vocabulary: `utm_source ?? ref` read from
the URL (`readColdSource`, at the tap for the nav tab), else the literal
placement (`nav_tab`; `ranks` for the Ranks button; historically `home_card`). The same
fallback caveat as the retired funnel applies — the literal means *the absence
of an attributed source*, and the `/weekend` short link (which now lands on
the hub, `lib/weekendDeepLink`) is what keeps promo traffic attributed.

Draft picks, votes and court filings deliberately carry no events yet: each is
a high-frequency in-mode action whose honest measure is the server's own
tables, and instrumenting them is a product decision, not a default.

#### Who's Older? retention loop

The streak, email reminder and challenge on the daily's result card
(`WhosOlderPlayScreen.tsx`, `components/shell/play/whosOlder/`). A challenge
run reports `game_started` with `mode: "whos-older-challenge"`. Challenge ids
(`c=`) and reminder tokens (`rt=`) never reach a pageview — `scrubSearch`
keeps `ref`/`utm_*` only — so arrivals are told apart by `ref=whos_older_challenge`
and `utm_medium=reminder|confirm`.

| Event | Fires when | Properties |
| --- | --- | --- |
| `whos_older_challenge_shared` | `whosOlder.createChallenge` **resolves** (since 2026-10-16: as the share sheet opens, before the player picks how to share) | `edition`, `score` |
| `whos_older_challenge_opened` | a `?c=` link's challenge resolves on arrival | `is_today`, `own` |
| `whos_older_challenge_finished` | `whosOlder.recordChallengeResult` files a **new** result | `verdict` (`won` \| `lost` \| `tie`), `is_today` |
| `whos_older_reminder_shown` | the reminder sign-up form first renders for a player with no reminder (since 2026-10-16 it starts collapsed to one line, so this fires when that line is opened) | — |
| `whos_older_reminder_subscribed` | `whosOlderReminders.subscribe` **resolves** | `state` (`pending` \| `on`) |
| `whos_older_reminder_claimed` | a `?rt=` email link is claimed | `confirmed`, `ok` |
| `whos_older_reminder_turned_off` | "Turn off" is pressed on the result card | — |
| `whos_older_share_pressed` | "Share result" is pressed (opens the share sheet) | `edition`, `score` |
| `whos_older_share_sent` | a share goes out: the native share resolves, the clipboard write succeeds, the image is handed to the native share, or the press-and-hold image sheet opens | `method` (`native` \| `clipboard` \| `image_native` \| `image_sheet`), `edition` |
| `whos_older_follow_shown` | the "Follow @playverveq" card first renders (Instagram visitors only: in-app user agent or instagram.com referrer) | — |
| `whos_older_follow_clicked` | its Follow link is pressed | — |

#### Missing Letters (daily + end game)

The twin of Who's Older (`MissingLettersPlayScreen.tsx`, launched 2026-10-12).
Runs report `game_started` / `game_completed` / `game_abandoned` with `mode`
`missing-letters` (the daily), `missing-letters-endless` and
`missing-letters-challenge`. Arrivals: the `/letters` short link mints
`ref=letters` (preserved when `ref`/`utm_*` is already set), challenge links
carry `ref=missing_letters_challenge`, reminder emails `utm_campaign=missing_letters_daily|missing_letters_reminder`.
The end-game events mirror Who's Older's, same firing rules and properties:

| Event | Mirrors |
| --- | --- |
| `missing_letters_challenge_shared` | `whos_older_challenge_shared` |
| `missing_letters_challenge_opened` | `whos_older_challenge_opened` |
| `missing_letters_challenge_finished` | `whos_older_challenge_finished` |
| `missing_letters_reminder_shown` | `whos_older_reminder_shown` |
| `missing_letters_reminder_subscribed` | `whos_older_reminder_subscribed` |
| `missing_letters_reminder_claimed` | `whos_older_reminder_claimed` |
| `missing_letters_reminder_turned_off` | `whos_older_reminder_turned_off` |
| `missing_letters_share_pressed` | `whos_older_share_pressed` |
| `missing_letters_share_sent` | `whos_older_share_sent` |
| `missing_letters_follow_shown` | `whos_older_follow_shown` |
| `missing_letters_follow_clicked` | `whos_older_follow_clicked` |

#### Forgotten Club (daily)

The third daily on the same loop (`ForgottenClubPlayScreen.tsx`). Runs report
`game_started` / `game_completed` / `game_abandoned` with `mode`
`forgotten-club` (the daily) and `forgotten-club-challenge` (an older day,
opened from a friend's link). Arrivals: the `/forgotten` short link mints
`ref=forgotten` (preserved when `ref`/`utm_*` is already set), challenge links
carry `ref=forgotten_club_challenge`, reminder emails
`utm_campaign=forgotten_club_daily|forgotten_club_reminder`. The end-game
events are the `whos_older_*` ones under the prefix `forgotten_club_`, same
firing rules and properties. One event is its own:

| Event | Fires when | Properties |
|---|---|---|
| `forgotten_club_stage` | the loading card gives way to the game | `stage` (`3d` \| `flat`), `reason` (`loaded` \| `chosen` \| `failed`), `load_ms` |

No event carries a player's name, an answer or a club.

#### Top 10 (daily)

The fourth daily on the same loop (`Top10PlayScreen.tsx`). Runs report
`game_started` / `game_completed` / `game_abandoned` with `mode` `top-10` (the
daily), `top-10-endless` (another list after it) and `top-10-challenge` (an
older day, opened from a friend's link). The `/top10` short link mints
`ref=top10`; challenge links carry `ref=top_10_challenge`. The end-game events
are the `whos_older_*` ones under the prefix `top_10_`, same firing rules and
properties. One event is its own:

| Event | Fires when | Properties |
|---|---|---|
| `top_10_name_asked` | a typed name was not read and cost no life | `kind` (`unknown` \| `close` \| `first` \| `both` \| `which`) |
| `top_10_list_chosen` | a list was picked from the three after a game | `type`, `comp`, `place` (0 = the one left half-way, 1–3), `passed_over` (lists seen and refused first) |
| `top_10_lists_passed_over` | "Show three others" | `passed_over` (before this tap) |

No event carries what was typed, a player's name or a club.

#### Streak links (the four daily games)

Carrying a daily streak to another browser without an email
(`convex/dailyStreakLinks.ts`, docs/RETURN_LOOP.md part C). The link is
`/older|/letters|/forgotten|/top10?st=<token>&ref=streak_link`; the token never reaches a
pageview (`scrubSearch`), so arrivals show as `ref=streak_link`.

`ref=reopened` = someone back with a version saved before 26 December, whose page the new service worker
opened again where they were (`lib/bringForward.ts`). Not an arrival: leave it out of reel counts.

| Event | Fires when | Properties |
| --- | --- | --- |
| `daily_streak_link_created` | "Copy link" mints a token (Instagram in-app browser only) | `game`, `streak`, `copied` (false = the clipboard refused and the link was shown to copy by hand) |
| `daily_streak_link_claimed` | a `?st=` link's claim **resolves**, or the key a player brings along who leaves Instagram by its own menu (`?go=`, `src/lib/carryOver.ts`) | `via` (`copied_link` \| `open_in_browser` \| `instagram_menu`), `game` (absent when they landed on a page without a daily), `ok`, then `accounts` + `already_linked` + `carried` (one of today's dailies came along) on success or `reason` (`unknown` \| `signed_out` \| `expired` \| `used_up` \| `group_full` \| `elsewhere` = another network or phone) |
| `login_brought_back` | the browser had lost the player's login and the second copy put it back (`app/src/lib/keepLogin.ts`, since 28 Dec 2026) | `at` (`opening` = as the page opened \| `playing` = under an open page, once per page) |

#### Paid direct-to-builder entry (WKND-ENTRY)

`/weekend?start=budget` — the campaign-link variant of the short link — lands
directly in the budget-squad builder (`/weekend/squad`) instead of the hub.
The redirect consumes `start` and mints `entry=builder` onto the landed URL,
and `scrubSearch` allowlists `entry`, so the builder's `$pageview` carries it
in `$current_url`. `weekend_squad_created`'s `entry` property (`builder` when
the tag is on the URL at create time, else `hub`) splits the two funnels at
the conversion event itself:

- **hub entry** (organic): `$pageview /weekend` → `$pageview
  /weekend/squad` → `weekend_squad_created` (`entry: hub`)
- **builder entry** (paid): `$pageview /weekend/squad?entry=builder…` →
  `weekend_squad_created` (`entry: builder`)

UTM params ride the redirect untouched (ea66823 rule); `fbclid` survives in
the browser URL for the pixel but is still scrubbed from analytics URLs. A
bare `/weekend` (the bio link) is untouched — `start` is a paid-campaign-only
param.

### THE WEEKEND waitlist (Home teaser) — HISTORICAL

> **Retired with FW-SHIP** (owner launch ruling 2026-08-01; the retiring
> frontend shipped 2026-08-11). The teaser component is deleted and none of
> the four events below fires anymore; they remain documented so historical
> dashboards keep reading correctly. The `fantasyWaitlist` backend stays
> deployed but uncalled. Do not reuse these event names.

The pre-launch waitlist funnel (`components/weekend/HomeWeekendTeaser`, now
deleted — see git history). Unlike the SEO funnel this lived on the **app**
Home, so there was no "page" to bound it — the card was one block in a
scrolling column.

| Event | Fires when | Properties |
| --- | --- | --- |
| `teaser_viewed` | the gate query **resolves** (i.e. the card mounted) | `source` |
| `waitlist_card_viewed` | the card is **≥50% in viewport** *and* the tab is foregrounded | `source`, `placement` |
| `waitlist_join_clicked` | the CTA is pressed / the email form submitted | `method` (`user` \| `email`), `source` |
| `waitlist_joined` | the mutation reports a **new** row (`joined: true`) | `method`, `source` |

`teaser_viewed` and `waitlist_card_viewed` are **not** duplicates, and the gap
between them is the point. The first fires on mount and answers "was the card
rendered"; the second applies the same viewport rule as `landing_cta_shown` and
answers "did a human see it". Read against each other over 2026-07-29 → 08-05
the first counted **111 events from 17 people** — it re-fires on every return to
Home, so it is a *render* count, not a reach count. Prefer
`uniq(distinct_id)` over `count()` on it, and prefer `waitlist_card_viewed` for
anything funnel-shaped.

`waitlist_joined` fires only on a genuinely new row, so re-tapping an existing
membership is a `waitlist_join_clicked` with no join — the pair is the
idempotency check, not a drop-off.

`placement` (`top` \| `default`) records where on Home the card was rendered:
`top` is a `?w=1` visit (the `/weekend` short link, `lib/weekendDeepLink`),
`default` is below the Draw hero. It exists so above-fold tap-rate can be
**measured** rather than assumed.

`source` is `utm_source ?? ref` read from the URL **at mount** (`readColdSource`),
else the literal `home_teaser`. Read that fallback carefully: it is not a
traffic source, it is *the absence of one*. Because it is read on Home, any
visitor who arrived on a different route and navigated to Home has already lost
their params — which is why every waitlist event captured before WKND-FUNNEL
carries `home_teaser`, including traffic that demonstrably came from Instagram.
The `/weekend` link fixes this for its own traffic by landing directly on Home
with attribution intact; deep links that route through another screen first
still cannot attribute, and joining on `distinct_id` to the session's first
`$pageview` is the honest way to recover it.

**Privacy:** the email string goes to the join mutation and nowhere else — it is
never a property on any of these events.

### Server-origin

| Event | Fires when | Properties |
| --- | --- | --- |
| `share_link_opened` | a **human** resolves `/s/d/:linkCode` | `mode: "duel"`, `link_code`, `origin: "server"`, `is_crawler: false` |

`/s/d/` is proxied by nginx straight to a Convex httpAction that serves an OG
card to crawlers and 302s humans onward. The SPA never loads there, so the
server is the only honest origin. It fires only for non-crawlers (the route's
existing user-agent check owns that split, so an unfurl prefetch is never a
person), and is scheduled fire-and-forget so a round trip to PostHog never sits
between the tap and the game.

Its `distinct_id` is minted per open and **cannot** stitch to the opener's
browser: persistence is localStorage, so there is no cookie to read
server-side. Person processing is therefore off (`$process_person_profile:
false`) — API events are identified by default and would otherwise mint a person
per open. The open → play join is analysis-time work via `link_code`, and is
deliberately not asserted in the event.

### Not implemented

`mode_selected` and `share_link_generated` from the original spec are **not
implemented**. Arena (the 8th lifecycle owner) is uninstrumented — its start
lives in the v1 `ChallengeArenaScreen`, shared with the v1 surface.
`/games/index.html` carries the same CTA and its own sitemap entry but is not
instrumented.

**Portuguese (from 2026-12-27).** The site is in Brazilian Portuguese too:
language code `pt`, search pages under `/pt/jogos/` and `/pt/quiz-futebol/`, and
their links carry the same `ref`s as the French and Spanish ones, ending in
`_pt` (`seo_daily_pt`, `seo_grid_pt`, …).

## Identity model

**Anonymous persistence is first-party `localStorage`, not cookies.** It
survives restarts (so "not session-only" is satisfied) and avoids the EU consent
obligations a tracking cookie would bring. One consequence to know: localStorage
is **per-origin**, and both `verveq.com` and `www.verveq.com` serve traffic — one
human crossing hosts becomes two anonymous people. Fixing that belongs at the
edge (redirect one host to the other), not here.

`posthog.identify()` binds the anonymous id to the **Convex `users` doc id**
(`user._id`), from an effect keyed on the raw `me` doc (`AuthContext`). Two
traps it exists to avoid:

- `accountState` transiently resolves `loggedOut` on every reload of a signed-in
  session. Identifying during that window misattributes returning users — the
  exact retention corruption this instrumentation exists to fix. Keying on the
  raw doc means the id is simply absent until auth settles.
- **`isAuthenticated` is not usable** for this: it is `!!user || localGuestActive`,
  so it is `true` for tab-local guests with **no server identity**. Those guests
  share the hardcoded literal `guest_tab` (`LOCAL_GUEST_USER`) — identifying it
  would collapse unrelated strangers into one person. `guest_tab` is rejected at
  the library boundary (`NEVER_IDENTIFY`), so no call site has to remember.
  Use `accountState`, via `isRealIdentity()`.

**Pre-claim history is preserved.** Under `person_profiles: "identified_only"`,
PostHog retroactively attributes past anonymous events to the person on
identify; they merely stay *billed* as anonymous (~4x cheaper). `identified_only`
is therefore kept deliberately — it loses nothing here.

`reset()` fires on `logout` and `signOutToGuest`, and clears the identify guard
ref so a re-login by the same account identifies again rather than being skipped.

## Test isolation

One PostHog project holds both real and verification data, so synthetic events
must be filterable — permanently and without exception.

- `posthog.register({ is_test: true, env: "test" })` — **super** properties, so
  they ride on *every* capture including `$pageview`. No call site can forget them.
- A **persisted** `test_anon_*` `distinct_id` (`bootstrap.distinctID`), stable
  for the browser profile.
- `opt_out_useragent_filter: true` — posthog-js silently drops everything an
  automated browser sends (UA blocklist, `navigator.userAgentData.brands`, and
  `navigator.webdriver`). This flag **opts out of that filter**, which is what
  lets a scripted pass observe itself; without it the pass sends nothing and
  reads as a broken app. Read the direction carefully: `true` *disables* the bot
  filter. It is therefore **off in production** — and that is exactly what keeps
  crawler hits out of the `/games/*` funnel, since the filter only runs when the
  flag is not set. The static pages express the same rule as
  `opt_out_useragent_filter` only in test mode (`lib/analytics.ts`), false for real traffic
  on the live host.

All three are gated on `VITE_ANALYTICS_TEST_MODE` (`TEST_MODE` in
`lib/analytics.ts`), which `deploy/build-and-run.sh` does **not** forward. That
script forwards an explicit allowlist — the Convex, release, v2-shell, Sentry and
PostHog (`VITE_POSTHOG_KEY` / `VITE_POSTHOG_HOST`) vars — and this flag is not on
it, so real traffic can never be marked as test. The static pages gate instead on
hostname: the live host reports real traffic, anywhere else is silent unless it
opts in with `?vq_test=1`. Server-side, test-ness is derived from the deployment
(`CONVEX_CLOUD_URL`), which is unspoofable.

### Recovering a clean baseline

```sql
-- Exclude every synthetic event. HogQL comparisons are null-safe, so baseline
-- events (which carry no is_test property at all) are correctly RETAINED.
SELECT count()
FROM events
WHERE timestamp >= now() - INTERVAL 180 DAY
  AND NOT (properties.is_test = true)
```

The baseline is a **predicate, not a constant** — real traffic keeps arriving, so
"the baseline" is whatever this filter returns, never a number recorded earlier.
Anchor immutability checks to a timestamp (`timestamp <= toDateTime64(...)`)
rather than a remembered total.

Verification builds run against the **dev** Convex deployment
(`admired-warthog-495`); prod is `different-lynx-153` and is guarded by
`scripts/lib/deployTarget.ts`. PostHog tagging protects the analytics dataset
**only** — it does nothing for the Convex database, so a pass must never be
pointed at prod on the strength of `is_test` alone.

## Verified vs. unverified

Verified 2026-07-15 by `scripts/analyticsVerificationPass.mjs` against dev
(`admired-warthog-495`), 15/15 checks, with events confirmed ingested in PostHog.

**Verified**

- `game_started` on five owners: career-path (`loggedOut`), blitz, higher-lower,
  verve-grid, daily (all `usernameOnly`).
- `game_completed` vs `game_abandoned` are **distinguishable**: completion
  carries `score` / `questions_answered` / `duration_seconds` / `result`; abandon
  carries `questions_answered_before_exit`; both only with a `game_resumed`
  between them. Unfinished games = `game_started` minus `game_completed`. Before 27 Dec 2026 a finish after coming back was never
  counted, so older completion rates are too low.
- Route changes produce **silence** (`game_started=0`, `game_completed=0`,
  `pageviews=1`) — against a backend proven in the same run to serve real games.
- Tab-close abandons arrive via `pagehide` + `sendBeacon`.
- Full SEO funnel including `exit_before_play` with
  `furthest_step: "interacted"`, and a converting visitor correctly **not**
  counted as an exit.
- **identify-merge at the person level**: one `person_id` holding both the
  pre-claim `test_anon_*` id and the Convex users doc id, with games played
  *while anonymous* appearing under the claimed person. `guest_tab` never sent.
- Baseline cleanly recoverable: 169 synthetic events, **zero** untagged, zero in
  the baseline window, exclusion returns the pre-pass total exactly.

**Not verified**

- **Quiz** and **Survival** — the two full-account owners. Instrumented and
  typechecked, but the pass only reaches username-only modes; **unexercised**.
- **`account_login`** — never fired (needs a real signup/login).
- **`share_link_opened`** — implemented but not observed live. It is a **no-op
  until `POSTHOG_KEY` is set on the Convex deployment**.
- **Arena** — uninstrumented.
- **`/games/index.html`** — not instrumented.

## Bugs surfaced by verification

1. **`bootstrap.distinctID` re-minted per page load** — *fixed*. It applies on
   every init, so each navigation got its own identity; the claim then merged
   only the last page's id and orphaned everything before it. The merge looked
   fine while silently violating the requirement it exists to prove. Now
   persisted (`vq_test_anon_id`). Test-mode only; production never had a
   bootstrap.
2. **First-run language modal double-starts games** — *fixed*. Picking a
   language changed i18n's `t`, which re-created `startGame`; the auto-start
   effect was keyed on that identity, so it re-ran and the server minted a
   **second session**. A first-time visitor on `/play` produced two
   `game_started`, one spurious abandon, and two real `careerPathSessions` rows
   — a product bug, not only a double count. Reproduced and fixed on all three
   auto-start owners that held `t`: **Career Path** (`/play`, the marketed door
   and by far the most exposed), **Higher/Lower** and **VerveGrid**.

   Root cause: `t` in `startGame`'s dependencies, where it only ever supplied
   startup error copy. Fix: that copy is derived at render, so `t` leaves the
   closure, and arrival auto-starts **once per sport (+difficulty)** via a ref
   guard rather than once per `startGame` identity — idempotent on the
   server-minted session, while "Next player" / "Try again" and a real
   difficulty change still start real new games. Pinned by `analyticsContract`
   ("play screens provision one session per arrival").

   Verified on dev against pre- and post-fix bundles, with the counts confirmed
   in ingested PostHog rows and in `careerPathSessions` itself: Career Path went
   from two `game_started`, one abandon and **two** backend session rows to one,
   zero and **one**; Higher/Lower and VerveGrid from two starts and one abandon
   to one and zero. A legitimate "Next player" still fires its own start.

`ref=seo_friends` (`_fr`, `_es`, `_pt`): the "Playing with friends?" link to `/arena` under the button of every game page (`withFriends`, `app/seo/lib.mjs`, since 2026-12-28). On the Career Path pages it adds `subject=career_path`: the room opens with that game's questions chosen. The page address keeps only `ref`; which subjects a room played is in `arenas.config.categories`. `ref=seo_duels_score` (`_fr`, `_es`, `_pt`): the button under the five sample questions of the friends' pages (`seo/pages/friends.mjs`). `ref=qr` on `/arena/CODE`: the friend came in by the square code in the waiting room.
