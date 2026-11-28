// CAREER PATH — "Name him from his clubs". Six players, easy → impossible.
// Each round: the player's whole senior career lands row by row (oldest
// first, loans tagged), a clock drains, then the name fills the plate.
// Every spell is gated by lab/careerpath-facts.mjs (career paths + Wikipedia
// infobox + Wikidata P54). Timing lives in facts.json (grid).
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Bottom, COLORS, Closer, FONTS, Ground, Middle, Pips, PlayLine, Stage, Stripes, TimerBar, Topline, neoShadow, shake, spr } from "../kit";
import GRID from "../grid.json";
import FACTS from "./facts.json";

const G = FACTS.grid;
const FPS = GRID.fps;
const R = FACTS.rounds;
const N = R.length;
export const CAREERPATH_TOTAL = N * G.round + G.closer;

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
  const n = r.rows.length;
  const rowsDone = G.rowStart + n * G.rowStep;
  const timerFrac = 1 - interpolate(frame, [rowsDone, G.timerTo], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const heat = frame >= G.timerTo - 30 && !revealed;
  const pop = spr(frame, fps, G.revealAt, 9, 16);
  const sh = revealed ? shake(frame, G.revealAt, 4, 6) : { x: 0, y: 0 };
  const stamp = spr(frame, fps, G.revealAt + 14, 9, 14);
  const rowH = Math.min(92, Math.floor(790 / n) - 10);
  const font = Math.round(rowH * 0.48);
  const plate = cold ? 1 : spr(frame, fps, 0, 10, 14);
  const nameFs = r.show.length > 20 ? 46 : r.show.length > 15 ? 56 : 66;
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
            <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 64, lineHeight: 1, letterSpacing: -2, color: COLORS.cream, whiteSpace: "nowrap" }}>NAME HIM</div>
            <div style={{ background: tier.bg, color: tier.fg, border: `4px solid ${tier.bg === COLORS.ink ? COLORS.lime : COLORS.ink}`, borderRadius: 12, padding: "10px 18px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 24, letterSpacing: 3, boxShadow: neoShadow(5) }}>{r.tier}</div>
          </div>
          <div
            style={{
              marginTop: 16,
              height: 104,
              boxSizing: "border-box",
              background: revealed ? COLORS.lime : "hsl(75 100% 55% / .08)",
              color: COLORS.ink,
              border: `5px ${revealed ? "solid" : "dashed"} ${revealed ? COLORS.ink : COLORS.lime}`,
              borderRadius: 14,
              boxShadow: revealed ? neoShadow(7) : "none",
              padding: "0 22px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              transform: revealed ? `translate(${sh.x}px, ${sh.y}px) scale(${0.9 + 0.1 * pop})` : `translateX(${(1 - plate) * -60}px) translateY(${Math.sin(frame / 6) * 2}px)`,
              opacity: Math.min(1, plate * 2),
            }}
          >
            <span style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: revealed ? nameFs : 54, letterSpacing: revealed ? -1 : 14, color: revealed ? COLORS.ink : COLORS.lime, whiteSpace: "nowrap" }}>{revealed ? r.show : "? ? ? ?"}</span>
            <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 2, opacity: revealed ? 0.7 : 0.9, color: revealed ? COLORS.ink : COLORS.cream, marginLeft: 14 }}>{r.nation.toUpperCase()}</span>
          </div>
          <div style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 10 }}>
            {r.rows.map((row, k) => {
              const land = cold && k === 0 ? 1 : spr(frame, fps, G.rowStart + k * G.rowStep, 11, 15);
              const name = row.club.toUpperCase();
              const fs = Math.min(font, Math.floor(520 / (name.length * 0.62)));
              return (
                <div key={k} style={{ display: "flex", alignItems: "center", gap: 14, height: rowH, opacity: Math.min(1, land * 2), transform: `translateY(${(1 - land) * 30}px)` }}>
                  <div style={{ width: 150, flexShrink: 0, fontFamily: FONTS.mono, fontWeight: 700, fontSize: Math.round(rowH * 0.32), letterSpacing: 1, color: "hsl(30 100% 97% / .7)", textAlign: "right" }}>{years(row.from, row.to)}</div>
                  <div style={{ width: 40, flexShrink: 0, textAlign: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: Math.round(rowH * 0.5), color: row.loan ? COLORS.yellow : "transparent" }}>↳</div>
                  <div style={{ flex: 1, height: "100%", boxSizing: "border-box", borderRadius: 12, border: `5px solid ${COLORS.ink}`, background: COLORS.cream, boxShadow: neoShadow(5), display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 18px", color: COLORS.ink, minWidth: 0 }}>
                    <span style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: fs, whiteSpace: "nowrap" }}>{name}</span>
                    {row.loan && (
                      <span style={{ background: COLORS.yellow, color: COLORS.ink, border: `3px solid ${COLORS.ink}`, borderRadius: 8, padding: "2px 10px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: Math.round(rowH * 0.26), letterSpacing: 2, marginLeft: 12 }}>LOAN</span>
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
          {ri >= 1 ? (
            <PlayLine url="VERVEQ.COM/CAREER-PATH" />
          ) : (
            <div style={{ textAlign: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: "hsl(30 100% 97% / .62)" }}>LOANS INCLUDED. NO GOOGLING.</div>
          )}
        </Bottom>
      </Stage>
      {!cold && <div style={{ position: "absolute", inset: 0, background: accent, opacity: interpolate(frame, [0, 4], [0.28, 0], { extrapolateRight: "clamp" }), pointerEvents: "none" }} />}
    </AbsoluteFill>
  );
};

export const CareerPath: React.FC = () => (
  <AbsoluteFill style={{ background: COLORS.ink }}>
    <Audio src={staticFile("promo/lab-careerpath.wav")} />
    {R.map((_, i) => (
      <Sequence key={i} from={i * G.round} durationInFrames={G.round} premountFor={FPS}>
        <Round ri={i} />
      </Sequence>
    ))}
    <Sequence from={N * G.round} durationInFrames={G.closer} premountFor={FPS}>
      <Closer line1="HOW MANY?" line2={`0 TO ${N}. COMMENTS.`} sub="LOANS COUNT. NO GOOGLING." url="VERVEQ.COM/CAREER-PATH" tagline="ENDLESS CAREERS TO CRACK. FREE." />
    </Sequence>
  </AbsoluteFill>
);
