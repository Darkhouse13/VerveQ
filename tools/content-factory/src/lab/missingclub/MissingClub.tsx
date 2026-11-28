// MISSING CLUB — a player's whole senior career, loans included, one club
// blanked out. Seven rounds, easy → impossible: the early rounds hide a
// marquee permanent move, the late ones hide a loan. Each round: name plate +
// career on screen from the cut (round 1 from frame 0), a 6s clock drains,
// then the blank fills lime. Every spell (club, loan tag, years) is gated by
// lab/missingclub-facts.mjs (career paths + Wikipedia infobox + Wikidata P54).
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Bottom, COLORS, Closer, FONTS, Ground, Middle, Pips, Stage, Stripes, TimerBar, Topline, neoShadow, shake, spr } from "../kit";
import GRID from "../grid.json";
import FACTS from "./facts.json";

const G = GRID.missingclub;
const FPS = GRID.fps;
const R = FACTS.rounds;
const N = R.length;
export const MISSINGCLUB_TOTAL = N * G.round + G.closer;

const TIER: Record<string, { bg: string; fg: string }> = {
  EASY: { bg: COLORS.green, fg: COLORS.white },
  MEDIUM: { bg: COLORS.yellow, fg: COLORS.ink },
  HARD: { bg: COLORS.red, fg: COLORS.white },
  IMPOSSIBLE: { bg: COLORS.ink, fg: COLORS.lime },
};

// "2011–2013" → "2011–13"; a one-season loan "2011–2011" → "2011"; current → "2023–"
const years = (from: number, to: number | null) => {
  if (to === null) return `${from}–`;
  if (to === from) return `${from}`;
  return Math.floor(from / 100) === Math.floor(to / 100) ? `${from}–${String(to).slice(2)}` : `${from}–${to}`;
};

const Round: React.FC<{ ri: number }> = ({ ri }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const r = R[ri];
  const tier = TIER[r.tier];
  const cold = ri === 0;
  const accent = tier.bg === COLORS.ink ? COLORS.lime : tier.bg;
  const revealed = frame >= G.revealAt;
  const timerFrac = 1 - interpolate(frame, [0, G.timerTo], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const heat = frame >= G.timerTo - 30 && !revealed;
  const pop = spr(frame, fps, G.revealAt, 9, 16);
  const sh = revealed ? shake(frame, G.revealAt, 4, 6) : { x: 0, y: 0 };
  const stamp = spr(frame, fps, G.revealAt + 14, 9, 14);
  const n = r.rows.length;
  const rowH = Math.min(84, Math.floor(700 / n) - 12);
  const font = Math.round(rowH * 0.46);
  const plate = cold ? 1 : spr(frame, fps, 0, 10, 14);
  return (
    <AbsoluteFill>
      <Ground color={COLORS.ink}>
        <Stripes frame={ri * G.round + frame} color={accent} ground={COLORS.ink} opacity={0.06} />
      </Ground>
      <Stage>
        <Topline right={`ROUND ${r.n} / ${N}`} accent={COLORS.lime} />
        <div style={{ marginTop: 18 }}>
          <Pips n={N} done={ri} current={ri} />
        </div>
        <Middle top={84} bottom={70}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 60, lineHeight: 0.92, letterSpacing: -3, color: COLORS.cream }}>
              NAME THE
              <br />
              MISSING CLUB
            </div>
            <div style={{ background: tier.bg, color: tier.fg, border: `4px solid ${tier.bg === COLORS.ink ? COLORS.lime : COLORS.ink}`, borderRadius: 12, padding: "10px 18px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 24, letterSpacing: 3, boxShadow: neoShadow(5) }}>{r.tier}</div>
          </div>
          <div
            style={{
              marginTop: 24,
              background: COLORS.cream,
              color: COLORS.ink,
              border: `5px solid ${COLORS.ink}`,
              borderRadius: 14,
              boxShadow: neoShadow(7),
              padding: "12px 22px",
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              transform: `translateX(${(1 - plate) * -60}px)`,
              opacity: Math.min(1, plate * 2),
            }}
          >
            <span style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: r.show.length > 18 ? 44 : 54, letterSpacing: -1 }}>{r.show}</span>
            <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 2, opacity: 0.6 }}>{r.nation.toUpperCase()}</span>
          </div>
          <div style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 10 }}>
            {r.rows.map((row, k) => {
              const hidden = k === r.hide;
              const land = cold ? 1 : spr(frame, fps, 4 + k * G.rowStep, 11, 15);
              const filled = hidden && revealed;
              const idle = hidden && !filled ? Math.sin(frame / 6) * 2 : 0;
              const name = row.club.toUpperCase();
              const fs = Math.min(font, Math.floor(560 / (name.length * 0.6)));
              return (
                <div key={k} style={{ display: "flex", alignItems: "center", gap: 14, height: rowH, opacity: Math.min(1, land * 2), transform: `translateY(${(1 - land) * 30}px)` }}>
                  <div style={{ width: 150, flexShrink: 0, fontFamily: FONTS.mono, fontWeight: 700, fontSize: Math.round(rowH * 0.32), letterSpacing: 1, color: "hsl(30 100% 97% / .7)", textAlign: "right" }}>{years(row.from, row.to)}</div>
                  <div style={{ width: 40, flexShrink: 0, textAlign: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: Math.round(rowH * 0.5), color: row.loan ? COLORS.yellow : "transparent" }}>↳</div>
                  <div
                    style={{
                      flex: 1,
                      height: "100%",
                      borderRadius: 12,
                      border: `5px solid ${hidden && !filled ? COLORS.lime : COLORS.ink}`,
                      borderStyle: hidden && !filled ? "dashed" : "solid",
                      background: filled ? COLORS.lime : hidden ? "hsl(75 100% 55% / .08)" : COLORS.cream,
                      boxShadow: !hidden || filled ? neoShadow(5) : "none",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "0 18px",
                      color: COLORS.ink,
                      transform: `translate(${hidden ? sh.x : 0}px, ${(hidden ? sh.y : 0) + idle}px) scale(${filled ? 0.82 + 0.18 * pop : heat && hidden ? 1 + 0.02 * Math.sin(frame * 1.3) : 1})`,
                    }}
                  >
                    <span style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: hidden && !filled ? font : fs, letterSpacing: hidden && !filled ? 10 : 0, color: hidden && !filled ? COLORS.lime : COLORS.ink, whiteSpace: "nowrap" }}>{hidden && !filled ? "? ? ?" : name}</span>
                    {row.loan && (
                      <span style={{ background: COLORS.yellow, color: COLORS.ink, border: `3px solid ${COLORS.ink}`, borderRadius: 8, padding: "2px 10px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: Math.round(rowH * 0.26), letterSpacing: 2 }}>LOAN</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 30, minHeight: 74, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {!revealed ? (
              <div style={{ width: "100%", transform: `scale(${heat ? 1 + 0.015 * Math.sin(frame * 1.3) : 1})` }}>
                <TimerBar frac={timerFrac} color={timerFrac < 0.3 ? COLORS.red : COLORS.lime} border={COLORS.cream} height={26} />
              </div>
            ) : (
              <div style={{ transform: `scale(${0.5 + 0.5 * stamp}) rotate(${-2 * (1 - stamp)}deg)`, opacity: Math.min(1, stamp * 2) }}>
                <div style={{ background: COLORS.cream, color: COLORS.ink, border: `5px solid ${COLORS.ink}`, borderRadius: 16, padding: "12px 28px", boxShadow: neoShadow(8), fontFamily: FONTS.head, fontWeight: 700, fontSize: 44, letterSpacing: -1 }}>GOT IT? +1</div>
              </div>
            )}
          </div>
        </Middle>
        <Bottom>
          <div style={{ textAlign: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: "hsl(30 100% 97% / .62)" }}>
            {r.rows[r.hide].loan ? "IT'S A LOAN. GOOD LUCK." : "LOANS INCLUDED. DON'T SKIP THEM."}
          </div>
        </Bottom>
      </Stage>
      {!cold && <div style={{ position: "absolute", inset: 0, background: accent, opacity: interpolate(frame, [0, 4], [0.28, 0], { extrapolateRight: "clamp" }), pointerEvents: "none" }} />}
    </AbsoluteFill>
  );
};

export const MissingClub: React.FC = () => (
  <AbsoluteFill style={{ background: COLORS.ink }}>
    <Audio src={staticFile("promo/lab-missingclub.wav")} />
    {R.map((_, i) => (
      <Sequence key={i} from={i * G.round} durationInFrames={G.round} premountFor={FPS}>
        <Round ri={i} />
      </Sequence>
    ))}
    <Sequence from={N * G.round} durationInFrames={G.closer} premountFor={FPS}>
      <Closer line1="HOW MANY?" line2={`0 TO ${N}. COMMENTS.`} sub="LOANS COUNT. NO GOOGLING." />
    </Sequence>
  </AbsoluteFill>
);
