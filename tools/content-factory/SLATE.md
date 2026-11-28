# SLATE — the next three reels (2026-09-06)

Owner brief: *"the next three reels, all between 45 and 70 seconds. One like the
ladder but with Verve Grid — complete the whole grid on the reel and ask viewers
to comment their score. One dilemma between two XI for the next WEEKEND
gameweek, both legit, showcasing the favorite-team advantage (4 from the same
team). And one where you innovate."*

```
node slate/render.mjs                 # all three → out/<date>/slate/
node slate/render.mjs slate-derby     # one
node slate/verify.mjs <date> [slug…]  # the delivery gate alone
node slate/stills.mjs <dir> SlateDerby:0,470   # eyeball frames without a full render
```

Own Remotion root (`src/slate/index.ts`), own kit (`src/slate/kit.tsx`, imports
only the tracked promo kit), own gates. Registered nowhere else. **No VO** —
there is still no working FAL key on this machine (STORY.md), so all three are
paced by clock + stings the way the lab lane is; adding Charlie later is a
`reels-vo`-shaped job, not a rebuild. No music baked.

| slug | what the viewer does for the runtime | resolves? | the one ask | length |
|---|---|---|---|---|
| `slate-grid` | plays a REAL prod VerveGrid board, cell by cell, against a 3.0s clock | yes — all nine, rarity pill + points each | "your score out of 9" | 54.5s |
| `slate-derby` | watches two legal GW5 squads that share nine players and differ only in the four-from-one-club block; both fours meet in the derby | no — withhold law | "A or B" | 49.0s |
| `slate-price` | calls eight famous players' board prices on a 4.0→13.0 dial before the board slams the number | yes — all eight | "which price is wrong? name him" | 53.0s |

All three sit in the 45–70s band and `slate/verify.mjs` asserts it.

## 1. `slate-grid` — FULL BOARD

The ladder's skeleton (metronomic beat, persistent scoreboard, score ask) with
the grid as the mechanic, and — per the brief — **nothing withheld**: the whole
board completes on screen, so the only thing the viewer can add is their own
number.

**The board is real.** `verve_grid_board_easy_clubs-vs-clubs_62` from prod's
`verveGridBoards` table (pulled 2026-09-06, snapshot in `slate/grid-board.json`):
**Chelsea · Man United · Real Madrid × Bayern · Dortmund · Napoli**, the easy
tier. It was chosen from the 93 easy clubs×clubs boards as the one where every
cell has a household name in its answer pool (casting law: famous names only).

**The answers are gated two ways** (`slate/grid-facts.mjs`): membership in the
cell's `validPlayerIds` — the exact test `verveGrid.submitGuess` runs — AND
prod's own public `verveGrid:searchPlayers` resolving the surname to that same
id (the gate prints the product's display name back). Rarity + points use the
product's thresholds (≤3 valid RARE 3p · ≤10 UNCOMMON 2p · else COMMON 1p); no
repeats. `--board` re-pulls the board row and diffs it.

| # | cell | answer | valid | tier |
|---|---|---|---|---|
| 1 | Chelsea × Dortmund | Pulišić | 9 | UNCOMMON 2p |
| 2 | Chelsea × Napoli | De Bruyne | 9 | UNCOMMON 2p |
| 3 | Man United × Napoli | Cavani | 6 | UNCOMMON 2p |
| 4 | Man United × Dortmund | Sancho | 5 | UNCOMMON 2p |
| 5 | Man United × Bayern | Schweinsteiger | 7 | UNCOMMON 2p |
| 6 | Real Madrid × Bayern | Kroos | 9 | UNCOMMON 2p |
| 7 | Real Madrid × Dortmund | Bellingham | 5 | UNCOMMON 2p |
| 8 | Real Madrid × Napoli | Higuaín | 6 | UNCOMMON 2p |
| 9 | Chelsea × Bayern | **Robben** | **3** | **RARE 3p** — kept for last |

9/9 · **19 pts** = the board's maximum. Play order snakes the board and saves
the one RARE cell for the payoff. Cell = 165f (3.0s think + 2.5s hold), closer
150f. The product's grid chrome is reproduced (pink row badges +3°, blue column
badges −3°, ▦ 3×3 corner, green check, LOCKED IN, rarity pill + Np) on the cream
ground; the scoreboard top-right reads `CELLS n/9 · p PTS` the whole runtime.

Caption leads with the score ask and says outright that any valid player
counts, not just ours. Link lands on `/v2/verve-grid?sport=football`, tagged
`slate26`.

## 2. `slate-derby` — SAME NINE, DIFFERENT FOUR

The favorite-club rule is the whole argument: **4 shirts from your favorite club
instead of 3, in every squad, permanent, set once** (FAVORITE_CLUB_CAP =
PER_CLUB_CAP + 1, rulings 2026-08-21). The cleanest way to show it is two squads
that are identical except for that block — and GW5's marquee fixture is the
Manchester derby (United v City, Sunday), so the two fours play each other.

| | players | cost |
|---|---|---|
| the shared nine | Alisson 5.0 · Hakimi 6.0 · Rüdiger 5.0 · Marquinhos 5.0 · De Bruyne 6.5 · Palmer 7.5 · Ødegaard 7.0 · Dybala 6.5 · Isak 7.0 | 55.5 |
| side A · favorite UNITED | Bruno 12.5 (MID) · Mbeumo 8.0 (ATT) · Mainoo 7.0 (F·MID) · Cunha 8.0 (F·ATT) | 35.5 |
| side B · favorite CITY | Cherki 10.0 (MID) · Haaland 10.5 (ATT) · Kovačić 6.0 (F·MID) · Semenyo 9.0 (F·ATT) | 35.5 |

Both squads: 13 shirts, **exactly 91.0**, 3-4-3 + 2 finishers, ≤3 from any other
club (PSG 2, Liverpool 2), 4 from the favorite, every man priced, with a GW5
fixture, and not reported OUT. The neutrality law (both sides cost the same)
and the withhold law (nothing says which four is right) both hold and are
gate-asserted by `slate/derby-facts.mjs`.

**The board only exposes the OPEN gameweek, and GW4 is open until Tue
2026-09-08 21:59 UTC.** So this render is a **PRE-OPEN** one: prices, positions,
availability and club labels come from the live board (they are per-player, not
per-gameweek), and GW5 fixtures come from `slate/gw5-fixtures.json` — the prod
`fantasyFixtures` table pulled 2026-09-06 (93 GW5 fixtures, finality Tue
2026-09-15 21:59 UTC). Once GW5 is the open board the gate switches to the
market's own kickoffs and requires the snapshot to agree. **Re-run
`node slate/render.mjs slate-derby` after Tuesday night and before posting**; a
reprice or a fixture move throws instead of shipping. First shown lock:
**Alisson / Isak / Palmer, Sat 2026-09-12 14:00 UTC** — post before Saturday
lunchtime.

Spine: the nine already on the pitch at frame 0 with four holes pulsing (6.0s)
→ side A's four slam in, tally 55.5 → 91.0, LEGAL stamp (13.0s) → side B, same
geometry (13.0s) → compare card, two fours side by side, the PERMANENT rule
plate, one draining DECIDE clock (11.0s) → `UNITED OR CITY? A OR B. COMMENTS.`
(6.0s). The pitch is drawn (turf, ellipses, the separate finisher touchline)
— no crests, no likenesses, brand type only. Ink/lime WEEKEND world.

## 3. `slate-price` — THE BOARD SAYS (the new one)

Why this and not another quiz: the research says opinion asks out-comment
knowledge asks ~3× at the same reach, "infer from a trace" beats "recall a
fact", and the standing complaint about product marketing is that it doesn't
ship inside a participation format. Board prices are all three at once: the
viewer's runtime task is an inference (*what does the market think he's
worth?*), every reveal is a receipt off the live product, and the reveal set is
built to start an argument — the club captain priced above Mbappé, De Bruyne
at 6.5, Rashford on the 4.0 floor, and two men sharing the 13.0 ceiling.

| # | name | board |
|---|---|---|
| 1 | Haaland · Man City · ATT | 10.5 |
| 2 | Mbappé · Real Madrid · ATT | 12.0 |
| 3 | Bruno · Man United · MID | 12.5 |
| 4 | Palmer · Chelsea · MID | 7.5 |
| 5 | De Bruyne · Napoli · MID | 6.5 |
| 6 | Rashford · Man United · ATT | **4.0 — THE FLOOR** |
| 7 | Yamal · Barcelona · ATT | **13.0 — THE CEILING** |
| 8 | Olise · Bayern · MID | **13.0 — THE CEILING** |

`slate/price-facts.mjs` asserts every price on the live board, that the board's
real floor and ceiling are 4.0 and 13.0, that **exactly** these two men hold
the ceiling, that the floor name is at the floor, that nobody shown is reported
OUT, and that every man has a fixture (open board or GW5). Round = 180f (3.5s
call + 2.5s reveal), closer 150f. The dial's cursor sweeps the scale during the
call and snaps to the number; the rail along the bottom keeps every revealed
price on screen. The ask is the one thing the board can't answer: *which price
is wrong? name him.* The reel is gameweek-agnostic on screen (it says "the
board", never a GW), so it survives the GW4→GW5 roll; re-render before posting
anyway, a reprice throws.

## Standing laws honoured

Safe zone + centered stage (`Stage`/`Middle`, y 340–1580, the 4:5 crop);
ground-agnostic strip-uniformity gate on 4 strips × every scene edge/midpoint/
densest frame; motion at frame 0, no intro card; brand bug top-left the whole
runtime; one comment ask; no trending sound baked; no crests/likenesses; no
ledger spend (no career path shown, `ledger.json` untouched); shapes not
constants except the two product rules the brief asked to show (4 vs 3).

## Delivery gate

`node slate/verify.mjs 2026-09-06` on the shipped renders:

```text
== slate-grid ==
  ✓ video 1080×1920 — 1080×1920
  ✓ fps 30 — 30/1
  ✓ audio stream present — aac
  ✓ duration 54.5s — 54.55s
  ✓ inside the 45–70s band — 54.5s
  ✓ no silent stretch ≥ 6s
  ✓ frame 0 not black/blown — YAVG 229.1
  ✓ motion underway at frame 0 (f0 vs f15) — 0.31% px changed
  ✓ safe zone clear on 21 frames × 4 strips — weakest 99.97% uniform (right @f1072)
== slate-derby ==
  ✓ video 1080×1920 — 1080×1920
  ✓ fps 30 — 30/1
  ✓ audio stream present — aac
  ✓ duration 49.0s — 49.05s
  ✓ inside the 45–70s band — 49.0s
  ✓ no silent stretch ≥ 6s
  ✓ frame 0 not black/blown — YAVG 38.3
  ✓ motion underway at frame 0 (f0 vs f15) — 2.03% px changed
  ✓ safe zone clear on 11 frames × 4 strips — weakest 100.00% uniform (top @f8)
== slate-price ==
  ✓ video 1080×1920 — 1080×1920
  ✓ fps 30 — 30/1
  ✓ audio stream present — aac
  ✓ duration 53.0s — 53.06s
  ✓ inside the 45–70s band — 53.1s
  ✓ no silent stretch ≥ 6s
  ✓ frame 0 not black/blown — YAVG 22.7
  ✓ motion underway at frame 0 (f0 vs f15) — 0.66% px changed
  ✓ safe zone clear on 19 frames × 4 strips — weakest 100.00% uniform (top @f8)
ALL CHECKS PASSED (stills → /home/darkhouse/verveq/tools/content-factory/out/2026-09-06/slate/stills)
```
