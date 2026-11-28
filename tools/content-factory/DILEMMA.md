# DILEMMA-B1 — `the-dilemma`, the experiment lane's second occupant (2026-08-14)

One real draft decision per edition. 20.0s, 1080×1920@30, Charlie @ 0.4,
ink/lime WEEKEND world, no likenesses/crests, no music baked. **It does not
resolve.**

Occupies the experiment lane's single weekly slot after `chain-long` was killed
on the lane law — see [`docs/DECISIONS.md`](../../docs/DECISIONS.md), entry
*"2026-08-14 — chain-long is KILLED"*.

## THE ONE COMMAND (re-render before posting)

```
node weekend/render-dilemma.mjs wknd-dilemma-3  # the live GW2 edition
```

A no-arg run tries every edition and **will throw** — editions 1 and 2 are
frozen GW1 pieces whose fixtures have been played (see the 2026-08-20 amendment
below). Name the edition you are posting.

It (1) re-pulls prod `fantasyMarket:getMarket` and re-verifies EVERY on-screen
fact — every price, position, opponent, venue, kickoff, both side totals and the
edition-1 superlative — any drift THROWS; (2) fit-checks/refreshes VO; (3)
renders + captions via `weekend.mjs`; (4) runs the delivery gate.

There is **no countdown baked into the picture**, so unlike `wknd-42h` there is
no 15-minute posting window. But the PRICES are live: if the board is repriced
between render and post, re-run the command.

## The two laws this format is built on

**THE WITHHOLD LAW.** The reel never says which side is right — not in VO, not in
the caption, not on a card. Both sides are drawn by the same component with the
same geometry; the only asymmetry is *which side is being read right now*, and
that alternates. `task` and `count` render both cards neutral. **There is no
winner state in the composition to ship by accident.** The count numeral is
positioned on the gap between the two cards rather than the safe-area centre,
because a centred numeral lands over card A and reads as A being struck out.

**THE NEUTRALITY LAW.** Both sides of an edition cost *exactly* the same, or it
is not a trade. Asserted per render by `weekend/dilemma-live.mjs`.

## Spine → grid (`grid.json` `dilemma1`/`dilemma2`/`dilemma3`, 600f, identical shape)

| scene | frames | on screen |
|---|---|---|
| task | 0–90 | frame 0 IS the task: question + both option cards + draining clock, already in motion |
| sideA | 90–216 | card A lit (lime border, deeper shadow), card B to 0.42; A's rows nudge on the 18f cadence |
| sideB | 216–342 | the same, mirrored |
| count | 342–450 | 3–2–1 on a 36f step, scrimmed over BOTH cards, neither marked |
| closer | 450–600 | NO RIGHT ANSWER. / PICK IN THE COMMENTS. / VERVEQ.COM/WEEKEND / OR PICK FOR REAL · FREE, NO SIGNUP |

The `DECIDE IN` numeral and the bar under the question are **the same clock**:
the bar's width is the fraction of the runtime left, so it drains once, monotonically,
across the 20s. Measured on rendered pixels — f0 99.6%, f150 74.6%, f300 49.8%,
f470 21.5%, f540 10.0%, f599 0.1%, against 100/75/50/21.7/10/0.2 expected.

Frame 0 carries no countdown card, no logo bumper and no fade — hard cuts
throughout, and the chrome is identical across scenes so a cut is seamless.

## Editions — casting + price source

All prices, positions, fixtures and venues: **prod `fantasyMarket:getMarket` on
`different-lynx-153`, pulled 2026-08-14**, re-verified per render. Never
`career_paths.json`, never memory. Day tags only — no timezone claims on screen.

**Edition 1 · `wknd-dilemma-1` — "9.5 TO SPEND. ONE PLAYER, OR TWO?"**

| side | players | total |
|---|---|---|
| A | Aleix Febas · Celta Vigo · MID · **9.5** · v Osasuna · SUN | 9.5 |
| B | K. Dolberg · Ajax · ATT · **4.5** + S. Berghuis · Ajax · ATT · **5.0** · both v Heerenveen · SUN | 9.5 |

Card A carries the gated claim **MOST EXPENSIVE PLAYER WITH A FIXTURE** — the
highest price among players with a fixture this gameweek, uniquely held. The
argument runs both ways and neither way is stated: one premium in the top slot,
or two shirts and two chances — with both of side B's returns riding on the same
match.

**Edition 2 · `wknd-dilemma-2` — "8.0 EACH. TWO STRIKERS, ONE SLOT."**

| side | player | total |
|---|---|---|
| A | P. Aubameyang · Deportivo La Coruna · ATT · **8.0** · v Elche · MON | 8.0 |
| B | A. Budimir · Osasuna · ATT · **8.0** · at Celta Vigo · SUN | 8.0 |

Same price, same position, opposed on every axis the board actually gives:
home/away, and Sunday against Monday — which is the lock clock, since every
player locks at his own kickoff. The cards state the lock day; the reel does not
say which lock is better.

## Why the Yamal-shaped marquee trade was NOT built

The ticket's edition (a) was "most expensive player vs 3 cheap starters
(Yamal-shaped)". It is not buildable this gameweek, and the reason is a product
rule rather than a taste call:

- **Yamal (13.0), Olise (13.0), Kane (12.5), Mbappé (12.0) have no fixture in
  GW1** — the big leagues are asleep, the same fact `wknd-42h` is built on.
- A budget-mode WEEKEND squad **server-rejects** a fixtureless pick:
  `app/convex/fantasySquads.ts:422` throws `FIXTURE_MISSING_MESSAGE`, and the
  picker hides those players by default
  (`app/src/pages/shell/weekend/BudgetSquadScreen.tsx:454`, `:578`). The spec
  says it outright — *"a player who cannot play this weekend … is a trap that
  burns budget for a guaranteed zero"*
  (`research/fantasy/specs/BUDGET_MODE_SPEC.md:129-145`).

So the marquee trade would have offered a move the product forbids, under a "no
right answer" banner. That is a worse credibility wound than a wrong price.

The shape is also arithmetically impossible with anyone who *can* be picked: the
price floor is 4.0, so "three cheap" costs ≥ 12.0, and the dearest player with a
fixture this gameweek is 9.5. **One-vs-two is the widest honest version of the
trade on this board**, and edition 1 runs it at exactly 9.5 a side.

`weekend/dilemma-live.mjs` now enforces this permanently: a named player with no
fixture fails the render.

### AMENDMENT (2026-08-20) — it is buildable now, and it is built

The blocker was never the format, it was the board. The midweek-absorption
amendment (prod 2026-08-19, `3a1e9df`) retired the 2-fixture GW2 that had pinned
every surface to a 116-player board and folded those fixtures into the weekend
window. GW2 now carries **66 fixtures and 3,918 pickable players** across seven
leagues — only the Bundesliga is still asleep, so Olise and Kane remain
unpickable, but Yamal, Mbappé, Bruno Fernandes, Dembélé, Bellingham, Haaland,
Vinícius, Pedri and Modrić all have fixtures.

Both reasons the marquee trade was refused have therefore expired:

- **Selectability.** Yamal 13.0 HAS a fixture (at Elche, SUN) and is now the
  dearest *pickable* player on the board, uniquely — the exact
  `maxPricedWithFixture` claim edition 1 had to hang on Febas at 9.5. The gate
  re-asserts it per render, unchanged.
- **Arithmetic.** Against a 13.0 stake the 4.0 price floor is no longer binding.

Shipped as **edition 3** below. Editions 1 and 2 stay frozen as GW1 pieces and
are deliberately left un-renderable — their fixtures have been played. That is
why `gw` moved from a file-level field to a per-edition one (`ed.gw ?? FACTS.gw`,
`weekend/dilemma-live.mjs`): bumping a file-wide gameweek would have quietly
re-pointed two already-posted editions at a gameweek they were never cast for.

**Edition 3 · `wknd-dilemma-3` — "13.0 TO SPEND. ONE PLAYER, OR TWO?" (GW2)**

| side | players | total |
|---|---|---|
| A | Lamine Yamal · Barcelona · ATT · **13.0** · at Elche · SUN | 13.0 |
| B | K. De Bruyne · Napoli · MID · **6.5** · at Genoa · SAT + P. Dybala · AS Roma · ATT · **6.5** · v Fiorentina · MON | 13.0 |

Card A carries the same gated **MOST EXPENSIVE PLAYER WITH A FIXTURE** claim.
Side B is deliberately staggered across two clubs, two matches and two lock days
against side A's single Sunday lock — the withhold holds, and neither the reel
nor the caption says which way that cuts. Caption leads with **Saturday**, the
earliest named lock (De Bruyne), because that is when the trade stops existing.

Rendered + gated `out/2026-08-20/` — ALL CHECKS PASSED, safe zone worst YMAX 39.

## Ledger

**No ledger spend.** No career paths are shown, so no ids are consumed —
`ledger.json` is untouched, the `chain-long` precedent.

## Gates (transcript: `out/2026-08-14/wknd-dilemma-{1,2}-verify.txt`)

Standard reel gate: container, duration, 5/5 VO cues on frame, no dead air,
safe-zone strips, frame-0 luma. Final: **ALL CHECKS PASSED** on both, safe zone
worst YMAX 39 (limit 110).

**NOT motion-gated, deliberately.** It was at first, and that was the wrong
call: `the-dilemma` is a read-and-decide format — two option cards the viewer
has to actually read before the 3-2-1 — so its held frames are the point, the
same reason the three organic reels stay ungated for their still CTA tails. The
gate did not improve the reel; it made the time bar refill every second so there
was something to measure, which put a meter on screen that reported nothing
about the time left. Gate dropped, bar made truthful. Motion gating belongs to
pieces where motion is the thesis — `wknd-42h` and its DOPAMINE LAW.

Two real defects were caught by the gate and fixed at the source, never by
softening a threshold:

- **Safe zone, YMAX 217 on both side strips.** The lit card scaled 1.02, which
  moved a full-safe-width card's lime border to x=50.4 and x=1029.6 — inside both
  chrome strips. Replaced with a 3px lift; the cards also gained a 14px inset.
- **Motion, 0.19% across three windows.** Fixed the wrong way first — by making
  the bar a per-second sawtooth so it always cleared the floor. See above: the
  gate came off and the bar became a real meter instead.

A third defect the gate cannot see was caught on the stills: side B's second
player was staggered in on the row cadence, so **Berghuis vanished at f216 and
re-landed at f240** after the viewer had already read him at frame 0. Rows are
now never hidden — the read is marked by a nudge.

## VO — 8 takes, 2 of them shared

`dl-hold` and `dl-cta` are a **single cue key used by both editions**: same text,
one cached take, billed once. Per-edition keys are `d{1,2}-{q,a,b}`.

The batch re-priced the estimator. `estimate()` charged only `[.!?—]` and so
under-predicted every comma-heavy line: draft 1 estimated 8/8 inside budget and
came back **7/8 over**, worst +2.08s. Commas are now charged at 0.9s
(`weekend/reels-vo.mjs`), which over-predicts on 6 of the 8 measured takes — the
safe direction for a guard that exists to catch an overrun before the spend.

Final fits (measured / budget): `d1-q` 2.80/2.80 · `d1-a` 3.44/4.00 ·
`d1-b` 3.36/4.00 · `d2-q` 2.32/2.80 · `d2-a` 3.84/4.00 · `d2-b` 3.60/4.00 ·
`dl-hold` 2.80/3.40 · `dl-cta` 3.12/4.80.

## Reading the experiment

Per the lane law, judged at **n=2–3** against the **560–2.5K** ladder band —
**plus comments/1000 as a co-primary**, because this format's job is votes, not
watch time. A 700-view edition at 5/1000 comments is a keep signal. Report both.

> **Calibration amendment (MONID-SWEEP-2, 2026-08-14):** the niche's best-ever
> ask-bait runs ~1.8 comments/1000 against a 0.32 median — treat **≥1.5/1000 as
> elite** and 5/1000 as extraordinary, per the sweep.

## v2 — the amended spine (DILEMMA-WEEKLY, from Tue 2026-08-19)

Everything above describes **v1**, which is FROZEN: `wknd-dilemma-1` is the
boosted creative's post-as-built organic twin and must keep rendering exactly
what shipped. Editions posted from Tue 2026-08-19 run the **v2 spine** —
13.4s, native word-timed subtitles, the deadline in the spoken question and
caption lead, one board-recomputed receipt row per card, no a/b side reads —
per the MONID-SWEEP-2 amendments. Both laws above bind v2 unchanged.
Spine: `src/weekend/reels/DilemmaV2.tsx` + `dilemma-v2-facts.json` +
`grid.json dilemmaS`, gated by `weekend/dilemma-v2-live.mjs`. The one command
is unchanged (`weekend/render-dilemma.mjs` routes each edition to its gate).
Ticket record, proof render and the day-of casting runbook:
**`DILEMMA_WEEKLY_1.md`**.

## Edition 4 (2026-08-21) — `wknd-dilemma-4`, the first edition cast FROM THE FUNNEL DATA

**RENDERED + GATED — `out/2026-08-21/wknd-dilemma-4.mp4` + `.txt`.** ALL CHECKS
PASSED, 20.0s, 5/5 VO cues on frame, safe zone worst YMAX 39.

| side | player | total |
|---|---|---|
| A | HAALAND · Manchester City · ATT · **10.5** · v Bournemouth · SUN | 10.5 |
| B | VINÍCIUS · Real Madrid · ATT · **10.5** · at Espanyol · SAT | 10.5 |

**This edition deliberately returns to EDITION 2's SHAPE**, and the reason is a
measurement rather than a taste call. Joining the first four IG boosts to
PostHog by `utm_id` gave the format's first real conversion receipt:

| edition / creative | spend | sessions | squads | claims |
|---|---|---|---|---|
| ed. 2 shape (Aubameyang v Budimir) → hub | $9.81 | 202 | 27 | **15** |
| ed. 3 shape (Yamal v KDB+Dybala) → builder | $17.65 | 186 | 8 | **0** |

The one-vs-two shape is *not* convicted by that — edition 3's landing page
explains its result (see below), not its casting. What edition 2 has and
edition 3 does not is a receipt, so the shape with the receipt is the one that
ships on a night when the goal is the highest probability of working.

Casting is the only thing changed, and GW2 is what allows it: in GW1 the
same-price/same-position trade could only be found between Aubameyang and
Budimir off a 116-player board. On the full 66-fixture weekend, Haaland and
Vinícius are both 10.5 ATT — **the only two 10.5 attackers on the board** —
which is edition 2's exact trade between two names an ad audience recognises.

Opposed on every axis the board gives, and none of it resolved: home vs away,
and Sunday against Saturday. Vinícius locks FIRST (Sat 19:30 UTC), so he is the
trade's real deadline and the caption leads with Saturday.

`claim` is **null**, exactly as edition 2's was. The only-two-at-10.5 fact would
make a fine on-screen superlative, but the gate only knows the
`maxPricedWithFixture` kind and inventing a claim kind on posting day means
shipping ungated gate code under a no-right-answer banner. The fact is also
kept OUT of the caption: a third player repricing to 10.5 would falsify a
posted caption, and nothing gates caption prose. Edition 2's drift-proof line
runs instead.

**The VO fit gate did its job.** `d4-a` came back at 4.08s in a 4.00s slot. The
law is shorten the LINE, and the batch-2 rule said which words: the cards carry
MAN CITY and REAL MADRID as chips from frame 0, so both clubs came out of the
voice — **out of BOTH sides, not only the one that overran**, since an
asymmetric read is the one thing this format cannot ship.

### The boost-destination law (new, and it is the expensive lesson)

`weekend/captions.mjs` now has a `BOOSTABLE` set: an organic reel expected to
be boosted carries its per-platform link block **and** its own BOOST SETUP
block. Before this, only `wknd-42h` and `wknd-five` had one, and every boost
without one had its destination improvised in the IG flow:

- the $17.65 Yamal boost went out on **wknd-five's BUILDER url**, landing cold
  traffic directly in `/v2/weekend/squad`. 177 of its 186 sessions reached the
  builder and **nine went anywhere else in the entire app**; 84% were under 5
  seconds. Isolated against geography on the same Iberian audience:
  **hub 57 sessions → 4 claims; builder 92 sessions → 0 claims.**
- it also inherited `utm_content=wknd-five`, making the two boosts
  indistinguishable in PostHog except by `utm_id`.
- the two earlier dilemma boosts went out on `utm_medium=bio`.

**PAID DILEMMA TRAFFIC GOES TO THE HUB.** `?start=budget` (WKND-ENTRY) is for
warm traffic that already knows what 91.0 means; on cold paid traffic it
measured zero username claims across 92 sessions.
