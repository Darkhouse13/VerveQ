# STORY — football stories as reels (experiment lane, 2026-09-05)

Owner brief: *"What about changing our strategy of reels production — stories
about football in general: players, competitions, teams, coaches, clubs."*

Assessment given before building (and standing): the competitor sweep says
narrative/commentary accounts buy **reach** (46K–192K medians vs every quiz
account) but not replies. The one story shape worth our slot is a story that
**ends on an argument nobody can settle** — H1 in `research/fantasy/RESEARCH_DIGEST.md`:
opinion asks out-comment knowledge asks ~3× at the same reach. So a STORY
edition is never a documentary. It is a receipt, then a question.

## Rulings (owner, 2026-09-05)

1. **Voice may be generated.** Charlie via fal.ai ElevenLabs v3, the lane voice.
2. **Two independent sources saying the same thing satisfies the
   no-invented-facts rule.** Independent = two distinct hosts, and never
   Wikimedia alone. The gate throws on anything less.

## Edition 1 — `story-zlatan` (79.0s)

```
node story/zlatan-facts.mjs                  # rebuild facts.json (Wikidata + the two-source law)
node story/zlatan-facts.mjs --verify-sources # + GET every source URL, 200 or throw
node story/vo.mjs --plan                     # budgets vs estimates, spends nothing
FAL_KEY=… node story/vo.mjs                  # voice what's missing, fit-check, mirror
node story/render.mjs                        # gate → bed → render → caption → verify
node story/render.mjs --allow-mute           # a SILENT PROOF — never post one
```

Out to `out/<date>/story/` with caption, stills and a contact sheet beside the MP4.

### The spine

The whole story is on screen at frame 0: a **year rail** across the top
(99 · 01 · 04 · 06 · 09 · 10 · 12 · 16 · 18 · 20 · 23 — done chips fill, the
current one pulses), the **chapter card** in the middle (year, club in brand
type, one headline, one fact chip), and the **scoreboard** pinned at the
bottom — LEAGUE TITLES climbing, CHAMPIONS LEAGUE stuck on 00 the whole way.
That stuck zero is the argument, visible for 66 seconds before it is asked.

| # | year | chapter | scoreboard |
|---|---|---|---|
| 1 | 1999 | MALMÖ FF · first team (cold open) | 00 |
| 2 | 2001 | AJAX · club record fee · Eredivisie ×2 | 02 |
| 3 | 2004 | JUVENTUS · two scudetti, **struck** (Calciopoli) | 04 crossed out → 02 |
| 4 | 2006 | INTER · three in a row, top scorer in the third | 05 |
| 5 | 2009 | BARCELONA · €46M + Eto'o · one season | 06 |
| 6 | 2010 | AC MILAN · scudetto in year one | 07 |
| 7 | 2012 | PARIS SG · four seasons, four titles | 11 |
| 8 | 2016 | MAN UNITED · Europa League, from the stands (knee, 20 Apr 2017) | 11 |
| 9 | 2018 | LA GALAXY · debut, 40 yards, then the winner | 11 |
| 10 | 2020 | AC MILAN · back at 38, champion at 40 | 12 |
| 11 | 2023 | RETIRED · done at 41 | 12 |
| — | payoff | 12 league titles · 4 countries · **0** Champions League → *Best player never to win it? Or the reason he never did?* | |
| — | closer | PICK A SIDE. COMMENTS. · *if he's the reason, name the season* | |

Chapters are 6.0s each (VO budget 5.40s), payoff 8.0s (two cues), closer
5.0s. Timing truths live in `src/story/grid.json` only.

### The facts are gated, not typed

`story/zlatan-facts.mjs` is the only place a claim is written. It:

- asserts **≥2 sources on ≥2 distinct hosts per chapter**, and that the
  payoff (Champions League: never) and the totals are sourced the same way;
- resolves **Wikidata** once (`story/zlatan-wikidata-cache.json`): the date
  of birth at day precision (ages 38 / 40 / 41 are computed, and the gate
  throws if they disagree with the sources that state them), and club
  membership P54 so every year on the rail must match a Wikidata spell ±1;
- **computes** the three payoff numbers from the per-club chapters — 12
  standing titles (+2 revoked = the sourced 14), 4 countries (NED/ITA/ESP/FRA),
  Champions League 0 — and throws if a recount drifts from the sourced totals.

`story/vo.mjs` reads the spoken numbers back out of `facts.json`, so the voice
can never say a number the gate did not compute. A chapter with no line, or a
line with no chapter, throws before a credit is spent.

Source hosts used: wikipedia, wikidata, lagalaxy.com, zlatanibrahimovic.com,
juvefc.com, foxsports.com, chaseyoursport.com, france24.com,
footballcritic.com, acmilan.com, thenationalnews.com, espn.com,
bleacherreport.com, skysports.com, aljazeera.com, uefa.com.

### Delivery gate (`story/verify.mjs`)

Everything the lab gate asserts (container, duration, frame-0 motion,
ground-agnostic safe zone on 27 frames × 4 strips) **plus a voice gate**: every
cue must be in the VO manifest and no silent stretch ≥ 4s. A mute proof fails
here on purpose.

### Standing laws honoured

No crests, no likenesses, no footage — brand type only. Safe zone + centered
stage (lab kit). Motion at frame 0, no intro card. Brand bug pinned top-left.
No product pitch (standalone promo is retired): the payoff frame is the ask.
Burned subtitles come from Charlie's own word timestamps, so the piece reads
muted. No ledger spend — no career path is shown.

### State (2026-09-05)

**RENDERED AS A MUTE PROOF ONLY** — `out/2026-09-05/story/story-zlatan.mp4`
passes every visual check; the voice check fails because there is no working
FAL key on this machine (the 2026-08-15 key returns 401; it is the only key
ever pasted). Higgsfield could voice it via MCP at 0.3 credits/line but the
balance is 1.4 credits against 13 lines. **Owner: paste a live FAL key or top
up Higgsfield, then `FAL_KEY=… node story/vo.mjs && node story/render.mjs`.**

### Judging

Experiment-lane rules: read at n=2–3 editions against the 560–2.5K band
**and** comments/1000 as co-primary. A second edition is a new
`<subject>-facts.mjs` (chapters + sources) and a `LINES` table; the
composition, bed, gate and caption shape are reusable. Candidates that end on
an argument the same way: Kaká (Ballon d'Or → Madrid → what if), Ronaldo
Nazário (1998 → 2002), Bergkamp (never flew).
