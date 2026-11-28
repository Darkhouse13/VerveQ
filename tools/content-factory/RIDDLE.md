# RIDDLE — "WHO AM I?" story riddles (built 2026-10-10)

Owner brief: football stories, with a play-along payoff. One player's life told as four clues, hardest first.
Guess at clue 1 = 4 points … clue 4 = 1 point; lock-in countdown; the name flips in as tiles; "how many points?
comments". Owner asked for motion design with Lasseter's principles and three.js.

```
node riddle/editions.mjs               # the two-source gate (≥2 hosts per claim, Wikipedia counts once; name never leaks before the reveal)
FAL_KEY=… node riddle/vo.mjs [slug]    # ONE Chris take per reel (fal ElevenLabs v3, tags), cut into beats; pauses >0.45s tightened
node riddle/render.mjs [slug]          # gate → voice → sound mix → GPU render → −14 LUFS → caption → riddle/verify.mjs
node riddle/still.mjs <CompId> <out> <frame…>   # dev stills
```

Out to `out/<date>/riddle/<slug>.{mp4,txt}` + contact sheet. ~1 min render per reel (three.js on the GTX 1660 via ANGLE).

## Design
- **Stage (src/riddle/Stage3D.tsx):** a night pitch under one floodlight — visible beam (additive cone shader),
  drifting dust, lime rim light, fog, edges to black (CF-SAFEZONE strips stay uniform). The ball is the lead actor
  (Luxo Jr.: no face, personality by timing); each clue's prop is a thick card cut-out (cream face, ink edge = the
  brand card with depth) extruded from SVG layers (src/riddle/props.ts, 22 props).
- **Lasseter (src/riddle/acting.ts, ported from Terralore's reel-lab acting.tsx):** the ball looks up before a
  prop falls (anticipation), flinches when it lands (hit: one inbetween), hops over (curiosity), trembles at the
  lock-in, leaps at the reveal with stretch; props fall on arcs, squash on landing, the top sways after the bottom
  stops (overlap), retire to a back row (staging), all hop in turn at the reveal with uneven delays (no twins);
  2D cards/chips/tiles enter with wind-up + overshoot; MASS presets set personality by timing.
- **Timeline (src/riddle/timeline.ts)** is built FROM the measured voice durations: no line can overrun.
- **Sound (riddle/audio.mjs):** the bank bed public/promo/riddle/bed.mp3 (bought once; NEVER generate music again —
  owner ruling 2026-10-10: reuse the bank or synthesize) ducked with 0.25s ramps under the voice + synth hits on the
  choreography times in src/riddle/events.ts.

## Owner rulings 2026-10-10 (v2)
- Voice = **Chris**, one take per reel, a host talking to the viewer ("Four points…", "Last chance…", "Be honest").
- **The hook decides the reach.** The hook is the edition's most arresting true fact, spoken from frame 0; the whole
  sentence is on screen at frame 0 (muted feed) and each word lights on its spoken beat (`em` words go lime); the
  hook's object is already mid-fall and slams down at 0.16s; WHO AM I? slams in on the spoken "Who". The reveal pays
  the hook off ("The kid who couldn't grow").
- Caption never carries the player's name (it would spoil the riddle).

## Editions (2026-10-10)
v2: riddle-vardy 50.7s · riddle-messi 51.1s · riddle-modric 55.5s · riddle-drogba 59.5s. Facts, sources and dropped
disagreements live in riddle/editions.mjs (`notes`).
