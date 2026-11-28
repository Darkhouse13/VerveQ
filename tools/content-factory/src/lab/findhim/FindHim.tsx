// FIND HIM — 15s. Three real names hide once each in a 7×11 grid of
// near-miss spellings. 10s clock, then the three are ringed one by one.
// Built for YouTube Shorts / Facebook (short, replayable), tested on IG too.
import React from "react";
import { AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Bottom, COLORS, FONTS, Ground, PlayLine, Stage, Stripes, TimerBar, Topline, neoShadow, spr } from "../kit";
import FACTS from "./facts.json";

export const FPS = 30;
export const T = { search: 12, clock: 300, reveal0: 318, revealGap: 26 } as const;
export const FINDHIM_TOTAL = 450; // 15.0s

const GRID_W = 952;
const GAP = 8;
const COLS = FACTS.cols;
const ROWS = FACTS.rows;
const CELL_W = (GRID_W - GAP * (COLS - 1)) / COLS;
const CELL_H = 74;
const fit = (s: string) => Math.min(32, Math.floor((CELL_W - 10) / (s.length * 0.6)));
const COLORS3 = [COLORS.lime, COLORS.blue, COLORS.pink];

export const FindHim: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const clockFrac = interpolate(frame, [T.search, T.search + T.clock], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const secsLeft = Math.max(0, Math.ceil(((1 - interpolate(frame, [T.search, T.search + T.clock], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })) * T.clock) / FPS));
  const revealAt = (k: number) => T.reveal0 + k * T.revealGap;
  const revealing = frame >= T.reveal0;
  const found = FACTS.targets.map((_, k) => frame >= revealAt(k));
  const head = spr(frame, fps, 0, 8, 14);
  return (
    <AbsoluteFill>
      <Ground color={COLORS.ink}>
        <Stripes frame={frame} color={COLORS.lime} ground={COLORS.ink} opacity={0.05} />
      </Ground>
      <Audio src={staticFile("promo/lab-findhim.wav")} />
      <Stage>
        <Topline right={revealing ? "FOUND THEM?" : `${secsLeft}S LEFT`} />
        <div style={{ position: "absolute", top: 40, left: 0, right: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", transform: `scale(${0.85 + 0.15 * head})`, transformOrigin: "left center" }}>
            <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 64, letterSpacing: -2, color: COLORS.cream }}>FIND ALL THREE</div>
            <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 20, letterSpacing: 3, color: "hsl(30 100% 97% / .6)" }}>{FACTS.theme}</div>
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 14 }}>
            {FACTS.targets.map((t, k) => (
              <div
                key={t}
                style={{
                  flex: 1,
                  textAlign: "center",
                  padding: "10px 0",
                  borderRadius: 14,
                  border: `4px solid ${COLORS.ink}`,
                  boxShadow: neoShadow(5),
                  background: found[k] ? COLORS3[k] : COLORS.cream,
                  color: COLORS.ink,
                  fontFamily: FONTS.head,
                  fontWeight: 700,
                  fontSize: 34,
                  letterSpacing: -1,
                }}
              >
                {found[k] ? "✓ " : ""}
                {t}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 18 }}>
            <TimerBar frac={clockFrac} color={clockFrac < 0.3 ? COLORS.red : COLORS.lime} height={18} />
          </div>
        </div>
        <div style={{ position: "absolute", top: 246, left: 0, right: 0, display: "grid", gridTemplateColumns: `repeat(${COLS}, ${CELL_W}px)`, gridAutoRows: `${CELL_H}px`, gap: GAP }}>
          {FACTS.cells.map((text, i) => {
            const k = FACTS.targets.indexOf(text);
            const hit = k >= 0 && frame >= revealAt(k);
            const pop = spr(frame, fps, Math.floor(i / COLS) * 1, 7, 16);
            const dim = revealing && !hit;
            const ringPop = hit ? spr(frame, fps, revealAt(k), 7, 12) : 0;
            return (
              <div
                key={i}
                style={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 10,
                  background: hit ? COLORS3[k] : COLORS.cream,
                  opacity: (dim ? 0.28 : 1) * Math.min(1, pop * 1.5),
                  transform: `scale(${(0.6 + 0.4 * pop) * (hit ? 1 + 0.05 * ringPop : 1)})`,
                  border: `3px solid ${COLORS.ink}`,
                  boxShadow: hit ? `0 0 0 ${3 * ringPop}px ${COLORS.ink}, 0 0 0 ${6 * ringPop}px ${COLORS3[k]}` : "none",
                  zIndex: hit ? 2 : 1,
                  fontFamily: FONTS.head,
                  fontWeight: 700,
                  fontSize: fit(text),
                  letterSpacing: 0,
                  color: COLORS.ink,
                }}
              >
                {text}
              </div>
            );
          })}
        </div>
        <Bottom>
          <PlayLine url="VERVEQ.COM" />
        </Bottom>
      </Stage>
    </AbsoluteFill>
  );
};
