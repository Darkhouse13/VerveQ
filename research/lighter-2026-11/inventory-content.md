# Content machine inventory (2026-11-27, read-only)

## 1. Schedule in effect (tools/social/slots.json, autofill.mjs)
Europe/London. Platforms: IG +0, YouTube +5, FB +10 min. defaultPlatforms = instagram+facebook+youtube.
- reel1 08:30 = MISSING LETTERS (fresh edition)
- reel2 12:30 = WHO'S OLDER (fresh edition)
- reel3 17:30 = free TEST slot (freeTest())
- reel4 20:30 = MISSING LETTERS; per autofill PLATFORMS map reel4 is IG+FB only (no YouTube)
- fbdaily 19:00 FB-only Who's Older image card: ENDED (autofill skips dates > 2026-11-05; 0-1 views each)
- Legacy slot names (ladder, concept, weekly, carousel, question, ytfirst) remain in slots.json but are unused.
= 4 reels/day, 11 platform posts/day (3+3+3+2). Lookahead 7 days.

### autofill logic
- Daily timer (see section 4) runs `autofill.mjs`: for each of next 7 days, fill empty reel1-4 (idempotent), then `queue.mjs push` to the box.
- reel1/reel4: `freshReel("letters")`; reel2: `freshReel("older")`. freshReel uses a rendered-but-unqueued edition first, else generates (gate runs inside) + renders up to 3 attempts; if all fail the slot is left empty with a WARNING.
- reel3: `freeTest()` picks an unqueued `out/concepts/test-*` dir (with mp4+txt), excluding RETIRED_TESTS = {letters, clubolder}; sort = fewest runs in the last 14 days, then alphabetical. If none, a WARNING and Who's Older takes the slot.
- `topUpTests()` self-refills ONLY findhim and stophim (keeps >=2 unqueued editions, renders `lab/findhim-render.mjs eN` / `lab/stophim-render.mjs eN`).
- guesswho, careerpath, missingclub have no auto-generator: they run only from hand-built dirs. All exhausted in queue (0 unqueued).
- dress(): YouTube title from `youtube-title.txt` in concept dir, else rotating TITLES for letters/older, + " #shorts".

## 2. Formats
Caption keyword = opening line of the .txt caption (checked in out/concepts). Generators in tools/content-factory/lab/.
| Format | Generator -> renderer | Status | Caption opening regex |
|---|---|---|---|
| MISSING LETTERS | letters-facts.mjs -> letters-render.mjs (dirs test-letters-eN, 116 dirs; 113 queued in ledger) | ROTATION, 2/day; auto-generates indefinitely (fameRank<=300 pool, 14-ed name cooldown) | `^Name the player from the missing letters` |
| WHO'S OLDER | older-generate.mjs -> concept-render.mjs older eN (older-eN, ~100 dirs; ledger 99 queued, last e102 on 12-04) | ROTATION 1/day. Generator hit "every pair used" on 10-31 (empty slots 11-06/07); has produced since | `^Who's older\?` |
| FIND HIM | findhim-generate/render.mjs (16 dirs, 15 queued, 1 spare e9) | TEST rotation, auto top-up; 14 runs in Nov | `^Find .* before the clock runs out` |
| STOP ON HIM | stophim-generate/render.mjs (15 dirs, 14 queued, 1 spare e15) | TEST rotation, auto top-up | `^Stop it on ` |
| GUESS WHO | guesswho-facts/render.mjs (8 dirs, all queued; last 11-10) | Hand-built; pool no longer refilled by autofill; in Nov only 2 runs | `^Nine names\. Six questions` |
| CAREER PATH | careerpath-facts/render.mjs (4 dirs, all queued, last 11-11) | Hand-built, exhausted | `^Name the player from his career` |
| MISSING CLUB | missingclub-facts/render.mjs (e1-e3 queued; dirs 2-3) | Pool exhausted at e3 (Oct) | `^Name the missing club` |
| CLUB OLDER | clubolder-facts/render.mjs (e2-e5; 3 unqueued) | RETIRED (2.2K over two runs) | `^Which club is older\?` |
| IMPOSTER | imposter-generate/render (14 dirs, 13 queued, last 10-04) | RETIRED 09-30; pool exhausted | (SPOT THE IMPOSTER; not in rotation) |
| LADDER | tools/social/ladder-pool.json, ladder-posted.json (4 queued, last 10-03) | RETIRED 09-30 | - |
| THE XI | test-xi | one test run, 1.6K views; never rotated | `^Eleven players\. One club connects` |
| TIER LIST / XI DEBATE | test-tierlist / test-xidebate (tierlist-*.mjs) | single tests, <600 views, dead | `^Premier League strikers, ranked` / `^Arsenal's 2003` |
| Pause / race (Ballon d'Or) | pause-*.mjs, race-*.mjs | built in lab, dead (<600) / one run | - |
| RIDDLE "WHO AM I" | RIDDLE.md, riddle files | REJECTED/SHELVED, never posted | - |
| STORY (zlatan) | story/ | experiment lane, not in feed | - |
| WEEKEND reels (dilemma, five, 42h, squad, slate, boost) | tools/content-factory/weekend/*.mjs | manual, campaign-era (Aug-Sep); not in autofill. Use TTS VO (weekend/reels-vo.mjs, story/vo.mjs call FAL) | - |
| PLAYALONG_REELS / REEL_FIVE / DILEMMA / SLATE / LAB_CONCEPTS | design docs only | historical | - |

Queue mix since 11-01 (ledger): letters 68, older 34, stophim 14, findhim 14, careerpath 4, guesswho 2.
Ledger total 280 entries, 2026-09-26 .. 2026-12-04.

## 3. Queue and health
- Queued through 2026-12-04 (all four slots each day; last push 11-27 16:01 UTC: 88 posts considered, 22 scheduled, 0 failed). Box dir /data/verveq-social/queue has dates through 2026-12-04.
- Upcoming reel3: stophim/findhim only (e13-e16), 1 spare each; guesswho/careerpath/missingclub exhausted.
- autofill.log last 3 weeks: 22/22 daily runs present. Failures: 11-15 and 11-22 `ssh hetzner mkdir ... exit 255` made `queue.mjs push` fail (autofill aborted; recovered next day); 11-17 and 11-26 Remotion "browser crashed ... retrying" (retried, run completed). Earlier (Oct 29-31) WARNINGs: no unused test / older pool exhausted -> empty slots 11-06/07 (since fixed by topUpTests + larger older pool).
- publish-status.jsonl: only ok:false rows seen in tail are 2026-09-22 (Postiz 429 on /upload). last-run.json 11-27 ok.
- INCIDENTS.md: one incident, 2026-10-15 Meta session invalidation (error 190), fixed by Page-token swap in Postiz DB; recovery recipe inside.
- /tmp RAM-disk bundle leak: /tmp currently 51M of 7.5G (not leaking right now). Documented gotcha: lab/render.mjs and test renderers don't delete Remotion bundles (~330 MB each) unlike concept-render; clear /tmp/remotion-webpack-bundle-* after big batches.
- Tokens: Meta Page token is the never-expiring Page token (Oct 15 swap); memory note says Meta tokens to 2026-12-14 (not verified here). YouTube: OAuth in Google project verveq-social, keys in Coolify env; publisher shows channels IG/FB/YT all "VerveQ" connected. Not independently verified for refresh expiry.
- Output size: tools/content-factory/out = 18G on local disk.

## 4. Cost and effort
- Current feed formats (letters, older, findhim, stophim, guesswho, careerpath) use synthesized audio beds (lab/*-audio.mjs via promo/audio-lib.mjs); no FAL/TTS calls in lab/ generators. FAL TTS only in weekend/reels-vo.mjs and story/vo.mjs (not in the daily loop). Wikidata/Wikipedia lookups are free, cached (lab/*-cache.json).
- Machine: local desktop (Remotion+Chrome renders, 2-3 min each, ~4 renders/day); no per-reel $ cost. Postiz self-hosted on hetzner (cron only for other projects' scripts there; publishing is pre-scheduled in Postiz via API from `queue.mjs push`).
- Local timers: verveq-social-autofill.timer daily 10:00 (Persistent, RandomizedDelay 5m); also gsc-pull.timer, seo-review.timer, geo-check.timer (SEO, not social). No local cron for social.
- Manual steps still required: building new test families (guesswho/careerpath/missingclub need hand build + generator); owner approvals; token reconnect on Meta resets; clearing /tmp bundles; machine must be on (catch-up on boot); caption/CTA edits. Uncommitted: ~40 modified files in tools/content-factory and tools/social (git status), incl. reels-queued.json, autofill.mjs.

## 5. Research conclusions
- research/concept-sweep-2026-10/REPORT.md (09-30): Who's Older = the engine (best 16K); imposter ~2K; THE XI 1.6K best test; ladder, tier list, pause, race, carousels <600 = dead; Missing Letters spotted via quiz.itup 30-100x -> built.
- research/concept-sweep-2026-11/REPORT.md (10-31): IG 1,038 followers, median ~4.4K views, lottery tail (Letters 303K, Older 173K); by format Letters median 4,340 (n37), Older 4,540 (n26), Guess Who 5,826 (n6, best), Missing Club 3,920 (n2). FB 18 followers, ~250 plays, 6s watch, 0 shares; FB daily card 0-1 views. YouTube 2 subs, only 1 Short/day pushed. Conversion is the bottleneck: ~1 new player per 3-10K views; CTA pill + end card added 11-08. Market: stop-the-X loops consistent 4-6x, 5-16s Shorts win on YT. Test roster set: FIND HIM, STOP ON HIM, CAREER PATH, GUESS WHO. Read-outs due (72h per test, YT unique-title effect, new players/day vs 7-36 baseline) - results not recorded in these files.
- Other memory (not in these files): return rate ~2-5%, YouTube views but 0 site visits (stats-sweep-2026-11-26).
