# CF-FIVE — GW2 exact-budget conversion reel (2026-08-19)

One reel, one job: send a cold football fan directly into the squad builder.
The hook is the build itself, not “GW2 is open” copy:

> Yamal + Mbappé + Haaland + Bellingham + Bruno fit in one legal squad.

The five cost **59.0** on the live GW2 board. Eight fixture-having players at
the live **4.0** floor cost **32.0**. The complete 13 therefore lands on the
**91.0** budget with **0.0 left**. The reveal resolves on screen, then asks the
viewer to build their own 13.

## Deliverable

- `out/2026-08-19/wknd-five.mp4` — 1080×1920, 30fps, 16.0s, original synced
  sound design, no baked music or paid VO dependency.
- `out/2026-08-19/wknd-five.txt` — PAID caption (conversion register, one CTA
  line, no hashtags) + the labeled BOOST SETUP block: destination URL and CTA
  button. The caption shows the clean domain; the tagged link lives ONLY in
  the boost flow's destination field (CT-1 / the 42h doctrine).
- `out/2026-08-19/stills-reels/wknd-five-*.png` — frame 0 and every scene.

The boost destination is `/weekend?start=budget` (+
`utm_source=ig&utm_medium=boost&utm_campaign=weekend26&utm_content=wknd-five`),
not the hub-only `/weekend`. The redirect consumes `start=budget`, lands in
the budget builder, and leaves `entry=builder` for the funnel split
(WKND-ENTRY).

## One command

```sh
node weekend/render-five.mjs
```

That command:

1. pulls `fantasyMarket:getMarket` from prod;
2. verifies GW2, all 13 names/clubs/positions/prices/fixtures, the 4.0 floor,
   the 59.0 + 32.0 = 91.0 arithmetic, formation, finisher count, club cap and
   marquee fixtures;
3. refuses to render after the first member of the shown squad locks;
4. renders the deterministic SFX bed and MP4; and
5. runs container, duration, audio, silence, safe-zone, frame-0 and continuous
   motion gates.

Current shelf life: first shown lock is Bruno Fernandes on **Saturday,
2026-08-22 at 11:30 UTC**. Re-run immediately before posting; a price or
fixture drift throws instead of shipping stale copy.

## Creative spine

| time | beat |
|---|---|
| 0–3s | `ALL FIVE. ONE TEAM?` — five famous names and their live GW2 prices |
| 3–6s | the five cards land; the real budget bar drains to 59.0 |
| 6–8.5s | `8 SLOTS × 4.0 FLOOR = +32.0` |
| 8.5–11s | all 13 land; `91.0 / 91.0`, `0.0 LEFT`, `IT FITS. EXACTLY.` |
| 11–13s | 13 players / 91.0 budget / GW2 open + live fixture ticker |
| 13–16s | `BUILD YOUR 13` / `PLAY FREE` / `VERVEQ.COM/WEEKEND` |

**THE CENTERED STAGE (owner note, 2026-08-19).** Every scene composes inside
y 340–1580 × x 60 — strictly inside BOTH the platform chrome safe zone
(220/320/60) and the central 4:5 crop (1080×1350) a boosted reel gets in
Feed/Explore. Within that band the content column is VERTICALLY CENTERED via
the `Middle` wrapper (topline pinned up, budget bar/ticker pinned down,
everything else centered between) — a top-anchored column reads "high" on the
phone and leaves a hollow lower half, the standing complaint this reel fixes.
Verified empirically post-render: the wider 0–332 / 1588–1920 strips measure
YMAX ≤ 40 on every scene midpoint.

**Music caution:** a native trending track can sit over the baked hits for an
ORGANIC post, but Instagram restricts licensed/trending music on BOOSTED
reels — a boosted post generally must use original or commercially-licensed
audio. Boost this one with its own sound design; save the trending-track
variant for the organic twin if wanted.

## Delivery gate

Final render passed:

```text
video 1080×1920 · 30fps · AAC audio · 16.04s
no silent stretch ≥6s
safe zone: worst strip YMAX 40
motion: all 20 consecutive 0.75s samples differ; weakest 0.42%
frame 0 YAVG 36.1
ALL CHECKS PASSED
```
