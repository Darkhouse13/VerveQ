# Review of the "lighter" plan (2026-11-27)

Reviewer pass on `PLAN-draft.md`. Read-only: nothing was changed, deployed, queued or rendered.
What I checked myself is marked **[checked]**; everything else is taken from the draft and inventories.

How I checked: the IG/FB per-post CSV (`tools/social/insights/2026-11-26.csv`), the code, the public prod
Convex query, and read-only `npx convex data … --prod` exports of `arenas`, `duels`, `drawRuns` and the
Higher or Lower / Blitz / Verve Grid session tables (exports deleted afterwards).

## Verdict in one screen

The direction is right: cut THE WEEKEND, keep the dailies and Career Path, go to 3 reels a day.
Five things in the draft are wrong or missing, and each one changes a decision.

| # | Draft says | What the data says | Change |
|---|---|---|---|
| 1 | Keep Duels as the one friends feature, cut Arena | Arena: 49 finished multi-player rooms in 30 days. Duels: 0 finished of 29. | **Flip it: keep Arena, cut Duels** |
| 2 | Higher or Lower, Blitz, Verve Grid, The Draw each have "1-2 heavy users" | It is the same one person in all four, playing 21 of the last 30 days | Don't redirect these routes; leave three in the collapsed drawer |
| 3 | Cut `/upgrade` because no payment exists | `/upgrade` is the guest → full account page, not a payment page | **Keep it** |
| 4 | Cut the Ranks tab (frontend-only) | Profile is built around the ranked card and all 8 badges are ranked/Forge badges | Still cut, but it needs a Profile trim in the same release |
| 5 | Stop Weekend crons and the API-Football plan in Phase 2 | Weekend has had zero ranked squads for two gameweeks; the plan was paid to 11-10 | Do this first, not second |

## A. Game decisions

### Agree, with stronger evidence

**THE WEEKEND: cut.** [checked on prod] The season board has 97 ranked players. 93 played exactly one
weekend, 3 played two, and the only person who played three is the owner. Gameweeks 13 and 14 have no
ranked squad at all; gameweek 15 is open with 2 entrants and closes Tue 12-01 22:59 UTC.
The injury feed for the open gameweek is empty, which may mean the provider plan already lapsed on 11-10.
I could not confirm the plan status. Check it: if it lapsed, Weekend has been broken for 17 days with no
complaint; if it renewed, the next charge is around 12-10.

**Learn, Forge, Rivals, ranked Quiz, ranked Survival, knowledge Quiz, Which Came First as modes: cut.**
One caution: Arena's default room uses the general-knowledge and which-came-first question pools
(24 of 87 finished rooms used the default mix). Remove the tiles, keep the question data.

**Who's Older email reminders: cut** the cron and the sign-up card.

**Career Path Ladder: leave as is.** Same route and same data file as Classic. Nothing to gain by touching it.

**Daily Survival: keep, and close the open question.** [checked] The 6.7 MB cost was already fixed on
11-08 (commit 95aeea0: the three big files load lazily; calls went from ~120 ms to 15-30 ms).
It also had the best 7-day return of any mode in the 11-04 report (21%).

**Android app: park.** The built app includes Weekend and Ranks, so "trim and ship" means cutting its
largest folder, then keeping a second client alive (store policy, yearly SDK and target-API updates, no
push backend). Be honest that parking an unshipped Expo app means shelving it; it will not be shippable
as-is in six months.

### Disagree

**1. Friends feature: keep Arena, cut Duels.** [checked on prod]

| | Created, 30 days | Finished by 2+ people | 90 days |
|---|---|---|---|
| Arena rooms | 85 | 49 | 87 finished, 85 distinct players, 47 distinct groups, 22 groups played more than one room |
| Duels | 29 | 0 (28 expired, 1 waiting) | 1 finished of 61 |

The draft's "33 visitors" counted only the `/arena` hub page, not the room pages people join by link.
174 of 251 Arena rooms are 1v1, so Arena already covers head-to-head, live instead of by link.
OPEN_BUGS #3 is still open: the backend works, the web link landing was never walked in two browsers.
Keeping Duels means either doing that walk and fixing what it finds, or showing a feature where 98% of
attempts dead-end. Cutting it also removes Rivals' only data source, the share-card renderer and one
hourly cron. Arena costs one hourly cron and no outside service.

**2. Higher or Lower, Blitz, Verve Grid: leave them in the collapsed "More games" drawer.** [checked on prod]
One username-only account ("haha", joined 10-29, not the owner, not a test account) made 608 of 1,033
Higher or Lower sessions, 361 of 439 Blitz sessions, 404 of 1,304 Verve Grid sessions and 21 of 103 Draw
runs in the last 30 days, on 21 different days. That is the most loyal player the game has gained since
the redesign, and every mode they play is on the cut list.

Without that player: Higher or Lower 425 sessions from 61 people, Verve Grid 900 from 89, Blitz 78 from 34.

These three modes have no cron, no outside service and no shared screen that blocks other cuts. Hiding
them saves no maintenance; it only removes tiles from a drawer that is already closed by default.
Leaving them also removes most of the SEO work in the draft: their landing pages, the grid-answers pages
and the homepage description stay true. Revisit at the deletion step with fresh numbers.
Ask the owner whether "haha" is someone they know.

**3. `/upgrade`: keep.** [checked: `app/src/pages/shell/UpgradeScreen.tsx`] It turns an anonymous or
username-only player into a full account ("save your progress"). Cutting it removes the only way to
create a full account from inside the game.

### Borderline calls

**The Draw: cut from Home, using its own switch.** [checked on prod] 68 people tried it in 30 days and
6 came back on a second day. It is the hardest game to learn on a page that is meant to be two minutes.
The server setting `drawSettings.enabled` hides the card for everyone with no code change and no deploy,
and turning it back on is one command. Two cautions:
- The reel generators read The Draw's card file (`app/convex/data/drawCardsReal.candidates.json`) as
  their fame ranking: Missing Letters, Who's Older, Guess Who and Career Path reels all depend on it.
  It must survive any later cleanup. Same for `football_career_paths.json`.
- The one daily Draw player is the same "haha"; they keep three other modes under item 2.

**Ranks tab: cut, but it is not a frontend trim.** [checked: `ShellProfileScreen.tsx`,
`seedAchievements.ts`] Profile shows a ranked card (or a locked ranked card that sells the upgrade),
seasons, and 8 badges. All 8 badges need ranked Quiz, ranked Survival, ELO, Forge or a second sport, so
none can be earned after the cut. The same release has to strip Profile to name, streak, games played
and settings, and change the upgrade pitch to "keep your streak on any device". Do it as a second,
separate release after the Weekend goes. Keep a two-tab bar (Play, Profile); do not redesign the nav.

### Phasing

"Hide and redirect first, delete later" is right. Four changes:

1. **Weekend backend goes first.** It is the only item with a bill and the only one already failing.
   Let gameweek 15 settle on Tue 12-01, then switch off the 11 fantasy crons and cancel the plan.
   Changing crons needs a prod Convex deploy; diff against the last known-good commit first.
2. **No silent redirects to Home.** Someone opening `/weekend` or `/duels` from a bookmark or an old reel
   lands on Home with no explanation. Show one line ("The Weekend has ended") for a few weeks.
3. **Measure before and after.** Next-day return fell from about 5% to 1-3% after the 10-22 redesign and
   has not recovered. Record players/week, 7-day return and IG new players/week before the first release.
   Remove things; do not re-lay-out Home.
4. **Deletion is optional and only pays for the Weekend** (25k backend lines, 10k frontend lines,
   41 tables). Everything else is small and coupled to things that stay.

### Confusion and SEO risks the draft misses

- **The homepage description and `/about` advertise the wrong games.** [checked: `app/index.html` line 34]
  "a football grid, higher or lower and 1v1 duels". Missing Letters and Who's Older, the two most played
  modes, are not mentioned and have no static landing page at all. Rewrite the line and add two entries
  to the existing `/games` page generator.
- **Redirects inside the React app return 200, not 301.** For any static page that is retired
  (`/games/football-duels`, the `/weekend` and `/draw` share cards), use nginx.
- **Reel links are safe.** IG bio → `/older`, reels → `/letters`, `/older`, `/career-path`, and `/play`
  all point at kept modes. Old Weekend reels and the paid `?start=budget` link need the closing line.
- **Guess Who, Find Him and Stop On Him reels say only "verveq.com".** The best-median format sells no
  specific game. Point Guess Who at Career Path.
- **Open duel links live 72 hours.** Hide duel creation first, remove the routes three days later.
- **Streaks and usernames are untouched** by anything above. Ranked ratings stop being shown for the
  ~20 people a month who play ranked; the data stays.
- **French and Spanish.** Every new line of copy is three lines. Prefer deletions.
- **Desktop SEO timers** (`gsc-pull`, `seo-review`, `geo-check`) still run for a project nobody is
  optimising. Turn them off.

## B. Content decisions

### 4 or 3 reels a day: 3, and drop 20:30 [checked in the CSV]

Missing Letters on Instagram, 10-13 to 11-26, same format in both slots:

| Slot | Reels | Median views | 75th percentile | Reels ≥ 10K | Reels ≥ 20K |
|---|---|---|---|---|---|
| 08:30 | 45 | 5,594 | 9,548 | 11 | 6 |
| 20:30 | 45 | 3,505 | 4,418 | 3 | 3 |

The morning reel beat the evening reel on 32 of 45 days. The counter-evidence in the draft is one reel:
the 532K hit on 10-28. Without the three biggest reels of the period, 20:30 carried 17% of all views,
the least of the four slots. Dropping it costs about two 20K+ reels a month, and the draft's own numbers
say big reels barely move player counts (a 222K reel brought about 40 players).

Two more reasons: the Letters pool is 300 names with a 120-name rest, so at two a day a name can return
after 6 days (12 at one a day); and the account's weekly median has fallen for a month (5.8K → 3.0K)
while posting the same two formats.

Then measure for three weeks. If the 08:30 median and IG new players/week (80-140) hold, try two a day:
Letters in the morning, and one slot shared by Who's Older and the rotating formats.

### Formats

- **Retire Find Him and Stop On Him: agree.** 5-8 s watch time, 0.05 and 0.38 shares per 1,000 views
  against 2.3 for Letters, medians of 2.6K and 3.0K, and no specific game in the caption.
- **Guess Who as the main rotating format: agree.** 3 of 9 reels passed 20K; Letters manages about 1 in 11.
  Note it earns almost no shares (0.13 per 1,000), so its reach is all from the feed.
- **Career Path reel: stronger than the draft shows.** The draft's "10 reels, median 4,336" mixes in three
  dead ladder reels and three Missing Club reels. The four real ones did 4.3K, 7.0K, 4.3K and 8.0K: the
  best floor of any format.
- **Judge tests against the 17:30 slot, not the account.** Who's Older did 2.8K median at 17:30 (10 reels)
  against 4.0K at 12:30 (43 reels). A test at 17:30 that reaches 4K is beating its slot.
- **Wiring both generators into autofill is cheap but has a trap.** Both already accept
  `--edition eN --seed`. Career Path never reuses a player: about 119 careers pass the fact check (the
  Missing Club report; same check), 6 per edition, 24 used, so about 15 editions are left. Change
  "never reuse" to a rest period when wiring it, or it runs dry within a month or two, as in October.

### YouTube and Facebook

Agree with the draft: skip Who's Older on YouTube, keep Facebook. By the CSV's video-view field,
Facebook delivered about 11K views in six weeks against Instagram's 2.76M. YouTube sent 3 visitors in
30 days.
Add one rule for both: **they run until they break, and then they are not repaired.**

### Moving autofill off the desktop: not worth it

A Remotion and Chrome render stack on the server that also runs Postiz is a migration project and a new
thing to break. The same result costs one argument: raise the look-ahead from 7 to 28 days
(`--days 28` in the systemd unit). The job is idempotent and catches up on boot, so the desktop then
needs to be on about once every three weeks. Costs: the first run renders about 60 reels (raise the
one-hour unit timeout or let it take a few runs), and about 2.4 GB of queued video on the server.

Two things matter more than where it runs:
- **Commit the content tooling.** About 40 modified files in `tools/content-factory` and `tools/social`,
  including `autofill.mjs` and the queue ledger, exist only on one disk.
- **Add one failure email** (a publish failed, or fewer than 3 days queued). Nothing alerts today, and
  the October outage was an unscheduled Meta session reset that no calendar reminder would have caught.

### Token expiry

The two notes disagree: the incident log says a never-expiring Page token has been in use since 10-15,
the 11-26 sweep says 12-14. Run Meta's `debug_token` once and read `expires_at` and
`data_access_expires_at` rather than guessing. Then set the reminder for a week before that date.

## C. New formats for the rotating slot

What the winners share: the viewer plays along and gets a score, ten rounds get harder, it is text only
with famous names, it runs about 60 s, and the reel is the game it advertises. What failed: 8-15 s loops,
opinion formats (tier list, XI debate), and Who's Older re-skinned on less personal facts (club ages).

All four below are text only with a synthesised bed, no voice, and reuse fact checks that already exist.

| Format | Concept | Why it should work | Sells | Kill if |
|---|---|---|---|---|
| **DID HE PLAY THERE?** | Ten yes/no cards: "Thierry Henry. Juventus?" Easy to impossible, forgotten loans included | The Who's Older choice with the Letters difficulty ramp; a surprising "yes" is what people send to friends. The pool is every player times every club, so it cannot run dry | Career Path | Median under 3K and nothing over 10K after 6 runs |
| **MISSING LETTERS: ONE CLUB** | The Letters reel, but all ten played for one club ("Ten Arsenal players") | Letters is the most shared format; a club theme gives each edition a fan base to send it to and a fresh hook on a tiring format. Reuses the renderer | Missing Letters | Median under the evening Letters median (3.5K at 20:30) after 6 runs |
| **NAME EVERY CLUB** | One well-travelled player; every club blanked, years shown, filled in one by one | Missing Club did 3.1-6.7K and died only because its pool ran out. One player per edition with a rest period fixes that | Career Path | Median under 3K after 6 runs |
| **BOTH CLUBS** | "Name a player who played for both X and Y." Five pairs, three answers revealed each | Many right answers, so the comment section is the game; grid-style reels are the biggest genre in the 10-31 market sweep | Career Path | Under 0.5 comments per 1,000 views and median under 3K after 6 runs |

Fact checks: club "yes" needs the app career file, Wikidata and the Wikipedia infobox to agree; a "no"
needs all three clean at every level. This is the Guess Who rule, already built.

Promote a test to the regular rotation at a median of 5K or one reel over 20K in six runs.
Build one at a time, cheapest first (One Club, then Did He Play There). The rotation works with
Guess Who and Career Path alone, so none of these is required.

Do not test: more short loops, anything voiced, opinion or ranking formats.

## D. Recommended plan

Each step waits for the owner's yes.

1. **Check the API-Football plan today.** After gameweek 15 settles (Tue 12-01), switch off the 11
   fantasy crons and cancel it.
2. **Record the baseline:** players/week, 7-day return, IG new players/week.
3. **Release 1 (remove only):** Weekend tab and routes with a closing line; Duels, Rivals, Learn, Forge,
   ranked Quiz and Survival, knowledge tiles, reminder card off; Draw off by its server switch;
   Friends section becomes Arena; drawer keeps Higher or Lower, Verve Grid, Blitz; homepage description
   rewritten.
4. **Content, same week:** drop 20:30; rotate Guess Who and Career Path at 17:30 with the reuse fix;
   retire Find Him and Stop On Him; skip Who's Older on YouTube; look-ahead 28 days; commit the tooling;
   add the failure email; check the Meta token date.
5. **Release 2:** Ranks tab off with the Profile trim; stop the season, ELO-decay, duel-expiry, reminder
   and Draw-board crons (20 crons become 4).
6. **Three weeks later:** compare with the baseline. Decide on two reels a day and on the first new
   format test.
7. **Optional, later:** delete the Weekend code and tables. Nothing else is worth deleting.

Leave alone: Missing Letters, Who's Older, Daily Quiz, Daily Survival, Career Path and its Ladder, Arena,
`/upgrade` and accounts, the SEO pages, French and Spanish, the daily owner email, Facebook, and the
Android code (parked, not deleted).

## Questions only the owner can answer

- Is "haha" a friend? Does anyone you know play Arena or Weekend crews?
- Did the API-Football plan renew on 11-10?
- Drawer or full cut for Higher or Lower, Verve Grid and Blitz? I recommend the drawer.
- Should the one daily Draw player keep it? The switch has a per-user allow list.
