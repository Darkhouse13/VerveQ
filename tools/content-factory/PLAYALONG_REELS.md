# PLAY-ALONG REELS — product mechanics, not product ads

This lane replaces the wrong strategic premise in `LAB_CONCEPTS.md`. The reel
does not advertise a game and then ask the viewer to visit VerveQ. **The reel is
one turn of a real VerveQ game.** The viewer finishes it by commenting an answer
or score.

## The three proofs

| reel | exact VerveQ loop | comment completion | runtime |
|---|---|---|---:|
| `playalong-survival` | six served initials, valid-name reveal, three-life HUD | `YOUR SCORE /6?` | 28.0s |
| `playalong-higher-lower` | one stat pool, chained baseline, higher/lower call, streak | `YOUR STREAK? 0–6` | 31.2s |
| `playalong-grid-cell` | one highlighted cell on a solvable 3×3 club grid | one player who satisfies the cell | 12.0s |

There is no URL end card, no “play now”, and no feature tour. `VERVEQ` is a
small persistent bug. Every last frame asks only for the viewer's result.

## Why this scales

- **Survival**: 1,957 football initial groups already exist. A new edition is six
  keys and six accepted examples.
- **Higher or Lower**: every approved stat pool is an edition. The chain uses the
  same no-tie rule as the product.
- **VerveGrid**: every curated board contains nine one-cell episodes as well as
  one full-board challenge. The short one-cell cut is intentionally the lowest
  comment-friction format in the set.

The formats also test different watch commitments (12s, 28s, 31s) instead of
making three long reels with the same pacing.

## Render

```bash
cd tools/content-factory
node playalong/render.mjs
node playalong/render.mjs playalong-grid-cell
```

Outputs land in `out/<date>/playalong/` with a caption and contact sheet beside
each MP4. `playalong/facts.mjs` blocks a render if a Survival example is not
accepted by the live initials map, if any displayed grid cell has no career-path
answer, if either named target answer is invalid, or if Higher/Lower contains a
tie.

## Posting test

Post one from each family on separate comparable days. The primary metric is
comments per 1,000 views; completion rate is the guardrail. Do not add a second
CTA in the caption. If one format wins, make three new editions of that mechanic
before changing its timing or visual language.
