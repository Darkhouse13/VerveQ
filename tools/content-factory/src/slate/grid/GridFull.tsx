// FULL BOARD — one complete VerveGrid, played on screen. The whole 3×3 is on
// the board at frame 0 (spec #9: frame 0 states the game) with the first cell
// already lit and the clock already draining. Nine cells on a metronomic 5.5s
// beat: 3.0s to think, then OUR answer lands in the cell exactly the way the
// product prints it — name, green check, rarity pill, points — and the
// scoreboard top-right ticks. Every answer is a verified member of the real
// prod board's answer pool (slate/grid-facts.mjs). Nothing is withheld: the
// ask is the viewer's own score, which only they can count.
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Bottom, COLORS, Closer, FONTS, Ground, Middle, Stage, Stripes, TimerBar, Topline, neoShadow, shake, spr } from "../kit";
import GRID from "../grid.json";
import FACTS from "./facts.json";

const G = GRID.grid;
const FPS = GRID.fps;
const P = FACTS.picks;
const N = P.length;
export const GRIDFULL_TOTAL = N * G.cell + G.closer;

const TIER: Record<string, { bg: string; fg: string }> = {
  RARE: { bg: COLORS.pink, fg: COLORS.white },
  UNCOMMON: { bg: COLORS.blue, fg: COLORS.white },
  COMMON: { bg: "hsl(0 0% 60%)", fg: COLORS.ink },
};

// board geometry inside the 952-wide stage
const HEAD_W = 156;
const HEAD_H = 104;
const GAP = 6;
const BORDER = 5;
// 952 stage − 2×border − 2×padding(GAP) − header column − 3 gaps, split three ways
const CELL_W = (952 - BORDER * 2 - GAP * 2 - HEAD_W - GAP * 3) / 3; // = 252
const CELL_H = 214;
const BOARD_H = HEAD_H + CELL_H * 3 + GAP * 3;

const monogram = (label: string) => {
  const words = label.split(" ").filter(Boolean);
  return words.length >= 2 ? (words[0][0] + words[1][0]).toUpperCase() : label.slice(0, 2).toUpperCase();
};

const Header: React.FC<{ label: string; kind: "row" | "col"; lit: boolean }> = ({ label, kind, lit }) => {
  const badge = kind === "row" ? COLORS.pink : COLORS.blue;
  const rot = kind === "row" ? 3 : -3;
  return (
    <div style={{ background: lit ? COLORS.yellow : COLORS.card, display: "flex", flexDirection: kind === "row" ? "column" : "row", alignItems: "center", justifyContent: "center", gap: 8, padding: 6, textAlign: "center" }}>
      <div style={{ width: 46, height: 46, borderRadius: 10, background: badge, color: COLORS.white, border: `3px solid ${COLORS.ink}`, boxShadow: neoShadow(3), display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 20, transform: `rotate(${rot}deg)`, flex: "none" }}>{monogram(label)}</div>
      <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: label.length > 10 ? 19 : 22, lineHeight: 0.95, letterSpacing: -0.5, color: COLORS.ink }}>{label}</div>
    </div>
  );
};

type Pick = (typeof P)[number];

const Cell: React.FC<{ pick?: Pick; state: "empty" | "live" | "landing" | "done"; frame: number; fps: number; revealAt: number }> = ({ pick, state, frame, fps, revealAt }) => {
  const live = state === "live";
  const landing = state === "landing";
  const done = state === "done" || landing;
  const land = landing ? spr(frame, fps, revealAt, 9, 14) : 1;
  const sh = landing ? shake(frame, revealAt, 9, 9) : { x: 0, y: 0 };
  const pulse = live ? 1 + 0.02 * Math.sin(frame / 3) : 1;
  const tier = pick ? TIER[pick.tier] : TIER.COMMON;
  return (
    <div
      style={{
        position: "relative",
        background: done ? COLORS.card : live ? COLORS.lime : COLORS.cream,
        boxShadow: live ? `inset 0 0 0 7px ${COLORS.ink}` : undefined,
        transform: `translate(${sh.x}px, ${sh.y}px) scale(${pulse})`,
        zIndex: live || landing ? 2 : 1,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {state === "empty" && (
        <div style={{ width: 56, height: 56, borderRadius: 12, border: "4px dashed hsl(0 0% 7% / .28)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: 34, color: "hsl(0 0% 7% / .3)" }}>+</div>
      )}
      {live && (
        <div style={{ width: 82, height: 82, borderRadius: 16, border: `5px dashed ${COLORS.ink}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: 52, color: COLORS.ink, transform: `rotate(${Math.sin(frame / 5) * 4}deg)` }}>?</div>
      )}
      {done && pick && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: `scale(${0.6 + 0.4 * land})`, opacity: Math.min(1, land * 2) }}>
          <div style={{ position: "absolute", top: 8, right: 8, width: 30, height: 30, borderRadius: 15, background: COLORS.green, color: COLORS.white, border: `3px solid ${COLORS.ink}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 16 }}>✓</div>
          <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 14, letterSpacing: 2, color: "hsl(0 0% 7% / .55)" }}>{pick.first}</div>
          <div style={{ marginTop: 2, fontFamily: FONTS.head, fontWeight: 700, fontSize: pick.show.length > 10 ? 27 : 34, letterSpacing: -1, lineHeight: 1, color: COLORS.ink, textAlign: "center", padding: "0 6px" }}>{pick.show}</div>
          <div style={{ marginTop: 10, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 12, letterSpacing: 2, color: "hsl(0 0% 7% / .5)" }}>LOCKED IN</div>
          <div style={{ position: "absolute", bottom: 8, left: 8, right: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ background: tier.bg, color: tier.fg, border: `2px solid ${COLORS.ink}`, borderRadius: 7, padding: "3px 8px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 13, letterSpacing: 1.5 }}>{pick.tier}</span>
            <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 18, color: COLORS.ink }}>{pick.points}P</span>
          </div>
        </div>
      )}
    </div>
  );
};

const Turn: React.FC<{ i: number }> = ({ i }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pick = P[i];
  const revealed = frame >= G.revealAt;
  const donePicks = P.slice(0, i);
  const cellsDone = donePicks.length + (revealed ? 1 : 0);
  const pts = donePicks.reduce((a, p) => a + p.points, 0) + (revealed ? pick.points : 0);
  const timerFrac = 1 - interpolate(frame, [0, G.think], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const heat = frame >= G.think - 30 && !revealed;
  const score = spr(frame, fps, G.revealAt + 4, 9, 12);
  const last = i === N - 1;
  const stateOf = (r: number, c: number): "empty" | "live" | "landing" | "done" => {
    if (r === pick.row && c === pick.col) return revealed ? "landing" : "live";
    return donePicks.some((p) => p.row === r && p.col === c) ? "done" : "empty";
  };
  const pickOf = (r: number, c: number) => P.find((p) => p.row === r && p.col === c);
  return (
    <AbsoluteFill>
      <Ground color={COLORS.cream}>
        <Stripes frame={i * G.cell + frame} color={pick.tier === "RARE" ? COLORS.pink : COLORS.blue} ground={COLORS.cream} opacity={0.05} />
      </Ground>
      <Stage>
        <Topline light mode="VERVE GRID" right={<span style={{ transform: `scale(${1 + 0.12 * (1 - Math.min(1, score))})`, display: "inline-block" }}>CELLS {cellsDone}/9 · {pts} PTS</span>} />
        <Middle top={52} bottom={92}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 16 }}>
            <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 68, lineHeight: 0.9, letterSpacing: -3, color: COLORS.ink }}>
              {revealed ? (last ? "BOARD DONE." : "LOCKED.") : "NAME ONE."}
            </div>
            <div style={{ textAlign: "right", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 20, letterSpacing: 2.5, color: "hsl(0 0% 7% / .62)", lineHeight: 1.4 }}>
              {revealed ? (
                <>
                  <span style={{ color: pick.tier === "RARE" ? COLORS.pink : COLORS.blue }}>{pick.tier}</span> · {pick.valid} VALID
                  <br />+{pick.points} PTS
                </>
              ) : (
                <>
                  9 GUESSES · NO REPEATS
                  <br />
                  {FACTS.difficulty} BOARD
                </>
              )}
            </div>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `${HEAD_W}px repeat(3, ${CELL_W}px)`,
              gridTemplateRows: `${HEAD_H}px repeat(3, ${CELL_H}px)`,
              gap: GAP,
              padding: GAP,
              background: COLORS.ink,
              border: `${BORDER}px solid ${COLORS.ink}`,
              borderRadius: 22,
              boxShadow: neoShadow(10),
              height: BOARD_H + GAP * 2 + 10,
              boxSizing: "border-box",
            }}
          >
            <div style={{ background: COLORS.ink, color: COLORS.yellow, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: 40, lineHeight: 1 }}>
              ▦<span style={{ fontFamily: FONTS.mono, fontSize: 16, letterSpacing: 2, color: COLORS.cream, marginTop: 6 }}>3×3</span>
            </div>
            {FACTS.cols.map((c, ci) => (
              <Header key={c} label={c} kind="col" lit={ci === pick.col} />
            ))}
            {FACTS.rows.map((r, ri) => (
              <React.Fragment key={r}>
                <Header label={r} kind="row" lit={ri === pick.row} />
                {FACTS.cols.map((_, ci) => (
                  <Cell key={ci} pick={pickOf(ri, ci)} state={stateOf(ri, ci)} frame={frame} fps={fps} revealAt={G.revealAt} />
                ))}
              </React.Fragment>
            ))}
          </div>
        </Middle>
        <Bottom>
          {!revealed ? (
            <div style={{ transform: `scale(${heat ? 1 + 0.015 * Math.sin(frame * 1.3) : 1})` }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 21, letterSpacing: 3, color: COLORS.ink }}>
                <span>
                  {FACTS.rows[pick.row]} × {FACTS.cols[pick.col]}
                </span>
                <span>{Math.max(0, Math.ceil((G.think - frame) / FPS))}</span>
              </div>
              <TimerBar frac={timerFrac} color={timerFrac < 0.3 ? COLORS.red : pick.tier === "RARE" ? COLORS.pink : COLORS.blue} track={COLORS.card} height={26} />
            </div>
          ) : (
            <div style={{ textAlign: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: "hsl(0 0% 7% / .62)" }}>{last ? `9 / 9 · ${FACTS.totalPoints} PTS · COUNT YOURS` : "ANY PLAYER WHO FITS COUNTS. KEEP SCORE."}</div>
          )}
        </Bottom>
      </Stage>
      {i > 0 && <div style={{ position: "absolute", inset: 0, background: COLORS.blue, opacity: interpolate(frame, [0, 4], [0.22, 0], { extrapolateRight: "clamp" }), pointerEvents: "none" }} />}
    </AbsoluteFill>
  );
};

export const GridFull: React.FC = () => (
  <AbsoluteFill style={{ background: COLORS.cream }}>
    <Audio src={staticFile("promo/slate-grid.wav")} />
    {P.map((_, i) => (
      <Sequence key={i} from={i * G.cell} durationInFrames={G.cell} premountFor={FPS}>
        <Turn i={i} />
      </Sequence>
    ))}
    <Sequence from={N * G.cell} durationInFrames={G.closer} premountFor={FPS}>
      <Closer line1="YOUR SCORE?" line2="OUT OF 9. COMMENTS." sub={`ANY PLAYER WHO FITS COUNTS · WE WENT 9/9 · ${FACTS.totalPoints} PTS`} accent={COLORS.pink} ground={COLORS.ink} />
    </Sequence>
  </AbsoluteFill>
);
