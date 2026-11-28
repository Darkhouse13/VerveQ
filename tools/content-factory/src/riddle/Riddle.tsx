// WHO AM I? — a football story told as four clues, hardest first, over a 3D night-pitch stage. The 2D layer (cards,
// points, captions, the reveal tiles) moves by the same Lasseter rules as the 3D actors: every entrance has an
// anticipation and an overshoot, every exit a wind-up, nothing moves linearly, and nothing that pairs moves as a twin.
import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { COLORS, FONTS, neoShadow } from "../promo/kit";
import { act, clamp, EIO, hit, hold, lerp, MASS, settle } from "./acting";
import { lockTicks, revealTimes } from "./events";
import { Stage3D } from "./Stage3D";
import { beatAt, buildTimeline, type Edition, type Line } from "./timeline";
import { interpolate } from "remotion";

export type RiddleProps = { ed: Edition; vo: { lines: Line[] } };
const BG = "#070807";
const POINTS = [4, 3, 2, 1];

const ease01 = (t: number, a: number, d: number) => interpolate(t, [a, a + d], [0, 1], { ...clamp, easing: EIO });

/** An element that enters with anticipation + overshoot and leaves with a wind-up: y offset, scale, rotation. */
const entrance = (t: number, a: number, b: number, from = 120, m = MASS.light) => {
  const k = hold(t, a, b, m, MASS.medium);
  return { k, y: (1 - k) * from, rot: (1 - Math.min(1, Math.max(0, k))) * -4, opacity: interpolate(k, [0, 0.25], [0, 1], clamp) };
};

const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ background: COLORS.card, color: COLORS.ink, border: `6px solid ${COLORS.ink}`, borderRadius: 26, boxShadow: neoShadow(12), ...style }}>{children}</div>
);

const Chip: React.FC<{ children: React.ReactNode; bg?: string; fg?: string }> = ({ children, bg = COLORS.lime, fg = COLORS.ink }) => (
  <span style={{ display: "inline-block", background: bg, color: fg, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 30, letterSpacing: 3, padding: "10px 20px", border: `4px solid ${COLORS.ink}`, borderRadius: 14, boxShadow: neoShadow(6) }}>{children}</span>
);

/** Burned captions from Charlie's own word timestamps: ≤4 words a chunk, the spoken word lit lime. */
const Captions: React.FC<{ t: number; line?: Line; at: number }> = ({ t, line, at }) => {
  if (!line) return null;
  const local = t - at;
  const chunks: { words: Line["words"] }[] = [];
  let cur: Line["words"] = [];
  for (const w of line.words) {
    cur.push(w);
    if (cur.length >= 4 || /[.,?!:]$/.test(w.word)) {
      chunks.push({ words: cur });
      cur = [];
    }
  }
  if (cur.length) chunks.push({ words: cur });
  const idx = chunks.findIndex((c, i) => local < (chunks[i + 1]?.words[0].t0 ?? c.words[c.words.length - 1].t1 + 0.35));
  if (local < -0.05 || idx < 0) return null;
  const c = chunks[idx];
  return (
    <div style={{ position: "absolute", left: 70, right: 70, top: 1400, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 18px" }}>
      {c.words.map((w, i) => {
        const on = local >= w.t0 - 0.03;
        const pop = act(t, at + w.t0 - 0.02, { ...MASS.light, antic: 0.04, a: 0.04 });
        return (
          <span
            key={i}
            style={{
              fontFamily: FONTS.head,
              fontWeight: 700,
              fontSize: 64,
              lineHeight: 1.08,
              textTransform: "uppercase",
              color: on ? COLORS.lime : "hsl(30 100% 97% / .9)",
              transform: `translateY(${(1 - Math.min(1, pop)) * 14}px) scale(${0.92 + 0.08 * pop})`,
              textShadow: "0 6px 0 #000, 0 0 22px rgba(0,0,0,.9)",
            }}
          >
            {w.word}
          </span>
        );
      })}
    </div>
  );
};

/** The points sticker: drops in with a squash, and loses a point with a recoil (a hit, not a fade). */
const Points: React.FC<{ t: number; starts: number[]; end: number }> = ({ t, starts, end }) => {
  const i = starts.filter((s) => t >= s + 0.12).length - 1;
  if (i < 0 || t > end) return null;
  const k = act(t, starts[0] + 0.12, MASS.light);
  const out = act(t, end - 0.35, MASS.medium);
  const swap = starts[i] + 0.12;
  const recoil = i > 0 ? hit(t, swap, 1, MASS.light) : 0;
  const sq = settle(t, swap, 0.16, 3.2, 7) + (i === 0 ? settle(t, starts[0] + 0.44, 0.2, 3, 6) : 0);
  const y = lerp(-260, 0, Math.min(1.1, k)) - out * 300;
  return (
    <div style={{ position: "absolute", right: 54, top: 548, transform: `translateY(${y}px) rotate(${8 - recoil * 14}deg) scale(${1 + sq}, ${1 - sq})`, transformOrigin: "50% 100%" }}>
      <div style={{ width: 176, height: 176, borderRadius: 999, background: COLORS.lime, border: `6px solid ${COLORS.ink}`, boxShadow: neoShadow(8), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: COLORS.ink }}>
        <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 92, lineHeight: 0.9 }}>{POINTS[i]}</div>
        <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 24, letterSpacing: 3 }}>{POINTS[i] === 1 ? "POINT" : "POINTS"}</div>
      </div>
    </div>
  );
};

export const Riddle: React.FC<RiddleProps> = ({ ed, vo }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const { beats, total } = buildTimeline(vo.lines);
  const b = beatAt(beats, t);
  const clues = beats.filter((x) => x.kind === "clue");
  const hook = beats[0];
  const lock = beats.find((x) => x.kind === "lock")!;
  const rev = beats.find((x) => x.kind === "reveal")!;
  const closer = beats.find((x) => x.kind === "closer")!;
  const rt = revealTimes(rev);

  // ── HOOK: the line itself, word by word on the voice, huge — then WHO AM I? slams in on "Who" ─────────
  const hookWords = hook.line?.words ?? [];
  const whoIdx = hookWords.findIndex((w) => /^who$/i.test(w.word));
  const whoAt = hook.voAt + (hookWords[whoIdx]?.t0 ?? 3) - 0.05;
  const lineWords = (whoIdx > 0 ? hookWords.slice(0, whoIdx) : hookWords).map((w) => ({ ...w, word: w.word.toUpperCase() }));
  const lineOut = act(t, whoAt + 0.02, MASS.light);
  const hookSize = lineWords.length > 13 ? 76 : lineWords.length > 10 ? 86 : 96; // ≤ 5 lines, clear of the stage
  const title = "WHO AM I?".split("");
  const titleOut = act(t, hook.end - 0.3, MASS.medium);
  const titleDelays = [-0.12, -0.08, -0.03, 0.08, 0.12, 0.24, 0.3, 0.33, 0.38]; // uneven: no twins
  const hookCard = entrance(t, whoAt + 0.4, hook.end - 0.15, 90);

  // ── CLUE headline cards ──────────────────────────────────────────────────
  const clueIdx = clues.findIndex((c) => t >= c.start && t < c.end);

  // ── LOCK ─────────────────────────────────────────────────────────────────
  const ticks = lockTicks(lock);
  const tickN = ticks.filter((x) => t >= x).length;

  // ── REVEAL tiles ─────────────────────────────────────────────────────────
  const name = ed.name;
  const words = name.split(" ");
  const flash = ease01(t, rt.apex - 0.06, 0.08) - ease01(t, rt.apex + 0.05, 0.5);

  const vignette = `radial-gradient(ellipse 72% 52% at 50% 52%, rgba(7,8,7,0) 40%, rgba(7,8,7,.55) 70%, ${BG} 100%)`;

  return (
    <AbsoluteFill style={{ background: BG }}>
      <ThreeCanvas width={width} height={height} shadows>
        <Stage3D t={t} beats={beats} ed={ed} />
      </ThreeCanvas>

      {/* staging: the frame edges fall to black, so the platform chrome strips stay clean (CF-SAFEZONE) */}
      <AbsoluteFill style={{ background: vignette }} />
      <AbsoluteFill style={{ background: `linear-gradient(${BG} 0px, ${BG} 236px, rgba(7,8,7,0) 330px, rgba(7,8,7,0) 1480px, ${BG} 1590px)` }} />
      <AbsoluteFill style={{ background: `linear-gradient(90deg, ${BG} 0px, ${BG} 70px, rgba(7,8,7,0) 150px, rgba(7,8,7,0) 930px, ${BG} 1010px, ${BG} 1080px)` }} />
      <AbsoluteFill style={{ background: "radial-gradient(circle at 42% 50%, rgba(200,255,26,.55) 0%, rgba(200,255,26,0) 46%)", opacity: flash, mixBlendMode: "screen" }} />

      {/* topline: brand bug left, progress right — never leaves */}
      <div style={{ position: "absolute", top: 244, left: 70, right: 70, display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 26, letterSpacing: 4, color: "hsl(30 100% 97% / .72)" }}>
        <span style={{ color: COLORS.lime }}>VERVEQ · WHO AM I?</span>
        <span style={{ display: "flex", gap: 12 }}>
          {[0, 1, 2, 3].map((i) => {
            const on = clueIdx >= i || t >= lock.start;
            const pop = act(t, (clues[i]?.start ?? 0) + 0.12, MASS.light);
            return <span key={i} style={{ width: 22, height: 22, borderRadius: 99, background: on ? COLORS.lime : "hsl(30 100% 97% / .2)", transform: `scale(${on ? 0.7 + 0.3 * pop : 1})` }} />;
          })}
        </span>
      </div>

      {/* HOOK line: the strangest true fact, on screen from frame 0, each word landing on its spoken beat */}
      {t < whoAt + 0.6 && (
        <div style={{ position: "absolute", top: 330, left: 64, right: 64, display: "flex", flexWrap: "wrap", gap: "0 22px", opacity: 1 - Math.min(1, Math.max(0, lineOut)), transform: `translateY(${-lineOut * 120}px)` }}>
          {lineWords.map((w, i) => {
            const at = hook.voAt + w.t0 - 0.1;
            // the whole sentence is readable on frame 0 (most of the feed scrolls muted); each word lights on its beat
            const k = act(t, at, { ...MASS.light, antic: 0.06, a: 0.06 });
            const lit = interpolate(k, [0, 0.35], [0, 1], clamp);
            const sq = settle(t, at + 0.16, 0.12, 3.6, 8);
            const key = ed.hook.em.includes(w.word.replace(/[^A-Z0-9-]/g, "")); // the words that carry the shock
            return (
              <span
                key={i}
                style={{
                  display: "inline-block",
                  fontFamily: FONTS.head,
                  fontWeight: 700,
                  fontSize: hookSize,
                  lineHeight: 1.02,
                  letterSpacing: -2,
                  color: key && lit > 0.5 ? COLORS.lime : COLORS.cream,
                  textShadow: `6px 6px 0 ${COLORS.ink}`,
                  opacity: 0.32 + 0.68 * lit,
                  transform: `translateY(${-Math.sin(Math.PI * Math.min(1, Math.max(0, k))) * 14}px) scale(${1 + sq}, ${1 - sq})`,
                  transformOrigin: "50% 100%",
                }}
              >
                {w.word}
              </span>
            );
          })}
        </div>
      )}

      {/* HOOK title: WHO AM I? */}
      {t >= whoAt - 0.3 && t < hook.end + 0.2 && (
        <div style={{ position: "absolute", top: 360, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ display: "flex", justifyContent: "center", gap: 4 }}>
            {title.map((ch, i) => {
              const at = whoAt + titleDelays[i];
              const k = act(t, at, MASS.light);
              const sq = settle(t, at + MASS.light.dur, 0.18, 3.4, 7);
              return (
                <span
                  key={i}
                  style={{
                    display: "inline-block",
                    width: ch === " " ? 40 : undefined,
                    fontFamily: FONTS.head,
                    fontWeight: 700,
                    fontSize: 170,
                    lineHeight: 1,
                    color: ch === "?" ? COLORS.lime : COLORS.cream,
                    textShadow: `8px 8px 0 ${COLORS.ink}`,
                    opacity: interpolate(k, [0, 0.2], [0, 1], clamp) * (1 - Math.min(1, titleOut)),
                    transform: `translateY(${(1 - k) * -160 - titleOut * 90}px) scale(${1 + sq}, ${1 - sq}) rotate(${(1 - Math.min(1, k)) * (i % 2 ? 9 : -7)}deg)`,
                    transformOrigin: "50% 100%",
                  }}
                >
                  {ch}
                </span>
              );
            })}
          </div>
          <div style={{ marginTop: 34, opacity: hookCard.opacity, transform: `translateY(${hookCard.y}px) rotate(${hookCard.rot}deg)` }}>
            <Chip>4 CLUES · GUESS EARLY, SCORE MORE</Chip>
          </div>
        </div>
      )}

      {/* CLUES: chip + headline card, each with its own entrance (the chip lags the card: overlap) */}
      {clues.map((c, i) => {
        if (t < c.start - 0.1 || t > c.end + 0.6) return null;
        const card = entrance(t, c.start + 0.22, c.end - 0.28, 150);
        const chip = entrance(t, c.start + 0.36, c.end - 0.34, 80);
        const clue = ed.clues[i];
        return (
          <div key={i} style={{ position: "absolute", top: 336, left: 70, right: 70 }}>
            <div style={{ opacity: chip.opacity, transform: `translateY(${chip.y}px) rotate(${chip.rot * 0.5}deg)`, marginBottom: 22, display: "flex", gap: 14 }}>
              <Chip bg={COLORS.ink} fg={COLORS.lime}>
                CLUE {i + 1}
              </Chip>
              <Chip>{clue.chip}</Chip>
            </div>
            <Card style={{ padding: "28px 34px", opacity: card.opacity, transform: `translateY(${card.y}px) rotate(${card.rot}deg)`, transformOrigin: "0% 100%" }}>
              <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 64, lineHeight: 1.04, letterSpacing: -1 }}>{clue.text}</div>
            </Card>
          </div>
        );
      })}

      <Points t={t} starts={clues.map((c) => c.start)} end={lock.start + 0.2} />

      {/* LOCK: 3-2-1, each numeral slams (exaggeration) and squashes */}
      {t >= lock.start - 0.1 && t < rev.start + 0.15 && (
        <div style={{ position: "absolute", top: 380, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ transform: `translateY(${entrance(t, lock.start, rev.start, 80).y}px)`, opacity: entrance(t, lock.start, rev.start).opacity }}>
            <Chip>LOCK IN YOUR ANSWER</Chip>
          </div>
          {tickN > 0 && (
            <div
              style={{
                marginTop: 30,
                fontFamily: FONTS.head,
                fontWeight: 700,
                fontSize: 260,
                lineHeight: 1,
                color: COLORS.cream,
                textShadow: `10px 10px 0 ${COLORS.ink}`,
                transform: `scale(${1 + settle(t, ticks[tickN - 1], 0.3, 3.6, 8)}, ${1 - settle(t, ticks[tickN - 1], 0.3, 3.6, 8)}) translateY(${(1 - Math.min(1, act(t, ticks[tickN - 1], { ...MASS.light, antic: 0.05 }))) * -80}px)`,
                transformOrigin: "50% 100%",
              }}
            >
              {4 - tickN}
            </div>
          )}
        </div>
      )}

      {/* REVEAL: the name as tiles that flip from ? to a letter, staggered unevenly */}
      {t >= rev.start && (
        <div style={{ position: "absolute", top: 352, left: 40, right: 40, display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          {words.map((w, wi) => (
            <div key={wi} style={{ display: "flex", gap: 10 }}>
              {[...w].map((ch, ci) => {
                const idx = words.slice(0, wi).join("").length + ci;
                const at = rt.tiles + idx * 0.055 + (idx % 3) * 0.018;
                const k = act(t, at, MASS.light);
                const flipped = k > 0.5;
                const rot = flipped ? -(1 - k) * 180 : Math.max(0, k) * 180;
                const tile = Math.min(96, Math.floor(900 / Math.max(...words.map((x) => x.length))) - 10);
                return (
                  <div
                    key={ci}
                    style={{
                      width: tile,
                      height: tile * 1.18,
                      borderRadius: 14,
                      border: `5px solid ${COLORS.ink}`,
                      background: flipped ? COLORS.lime : COLORS.card,
                      boxShadow: neoShadow(7),
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: FONTS.head,
                      fontWeight: 700,
                      fontSize: tile * 0.74,
                      color: COLORS.ink,
                      transform: `perspective(600px) rotateX(${rot}deg) translateY(${(1 - Math.min(1, act(t, at - 0.25, MASS.light))) * -60}px)`,
                      opacity: interpolate(t, [at - 0.3, at - 0.15], [0, 1], clamp),
                    }}
                  >
                    {flipped ? ch : "?"}
                  </div>
                );
              })}
            </div>
          ))}
          <div style={{ marginTop: 22, display: "flex", gap: 14, ...(() => {
            const e = entrance(t, rt.tiles + name.length * 0.06 + 0.25, closer.end + 9, 70);
            return { opacity: e.opacity, transform: `translateY(${e.y}px) rotate(${e.rot}deg)` };
          })() }}>
            <Chip bg={COLORS.ink} fg={COLORS.lime}>
              {ed.reveal.nation}
            </Chip>
            <Chip>{ed.reveal.oneLine}</Chip>
          </div>
        </div>
      )}

      {/* CLOSER: the scoring, so every viewer has a number to type */}
      {t >= closer.start - 0.1 && (
        <div style={{ position: "absolute", top: 1170, left: 70, right: 70, display: "flex", justifyContent: "center" }}>
          {(() => {
            const e = entrance(t, closer.start + 0.1, closer.end + 9, 110);
            return (
              <Card style={{ padding: "22px 30px", textAlign: "center", opacity: e.opacity, transform: `translateY(${e.y}px) rotate(${e.rot}deg)` }}>
                <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 60, lineHeight: 1 }}>HOW MANY POINTS?</div>
                <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 25, letterSpacing: 2, marginTop: 14 }}>CLUE 1 = 4 · CLUE 2 = 3 · CLUE 3 = 2 · CLUE 4 = 1</div>
              </Card>
            );
          })()}
        </div>
      )}

      {/* captions everywhere but the hook, where the giant kinetic line already is the caption */}
      {b.kind !== "hook" && <Captions t={t} line={b.line} at={b.voAt} />}

      {/* sound: the voice on its beats, the music bed ducked under it, the choreographed hits */}
      {beats.map((x) =>
        x.line ? (
          <Sequence key={x.key} from={Math.round(x.voAt * fps)} durationInFrames={Math.ceil((x.line.dur + 0.4) * fps)}>
            <Audio src={staticFile(`promo/vo-riddle/${ed.slug}/${x.key}.wav`)} />
          </Sequence>
        ) : null,
      )}
      {/* bed (ducked under the voice) + choreographed hits, premixed by riddle/audio.mjs */}
      <Audio src={staticFile(`promo/riddle/mix-${ed.slug}.wav`)} />
    </AbsoluteFill>
  );
};

export const riddleDuration = (vo: { lines: Line[] }, fps = 30) => Math.ceil(buildTimeline(vo.lines).total * fps);
