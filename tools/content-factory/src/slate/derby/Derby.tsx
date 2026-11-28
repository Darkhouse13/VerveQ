// DERBY DAY — the favorite-club dilemma. Two LEGAL 91.0 squads for GW5 that
// share the same nine players and differ only in the four the favorite-club
// rule lets you stack from one club: four from United, or four from City —
// and the two fours meet each other on Sunday. Frame 0 is the shared nine
// already on the pitch with four holes pulsing. Side A fills them, side B
// fills them, the compare card puts the two fours side by side under one
// draining clock, and the reel never says which four is right (the
// withhold law). Every fact: slate/derby-facts.mjs, re-asserted per render.
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Bottom, COLORS, Closer, FONTS, Ground, Middle, Stage, Stripes, TimerBar, Topline, WKND, neoShadow, shake, spr } from "../kit";
import GRID from "../grid.json";
import FACTS from "./facts.json";

const G = GRID.derby;
const FPS = GRID.fps;
const NINE = FACTS.nine;
const SIDES = [FACTS.sides.A, FACTS.sides.B];
const NINE_END = G.nine;
const A_END = NINE_END + G.side;
const B_END = A_END + G.side;
const CMP_END = B_END + G.compare;
export const DERBY_TOTAL = CMP_END + G.closer;

const SIDE_COLOR: Record<string, string> = { A: "hsl(1 85% 52%)", B: "hsl(200 72% 60%)" };
const money = (x: number) => x.toFixed(1);

const PITCH_W = 952;
const PITCH_H = 690;
const PLATE_W = 228;
const PLATE_H = 78;
// 3-4-3, attack at the top, fractions of the pitch box
const SLOTS: Record<string, [number, number]> = {
  GK: [0.5, 0.9],
  LB: [0.17, 0.7],
  CB: [0.5, 0.76],
  RB: [0.83, 0.7],
  CM1: [0.13, 0.47],
  CM2: [0.37, 0.42],
  CM3: [0.63, 0.42],
  CM4: [0.87, 0.47],
  LW: [0.17, 0.19],
  ST: [0.5, 0.12],
  RW: [0.83, 0.19],
};
const FOUR_SLOTS = ["CM4", "ST", "F1", "F2"];

type Row = (typeof NINE)[number] & { side?: string };

const PitchLines: React.FC = () => (
  <svg viewBox={`0 0 ${PITCH_W} ${PITCH_H}`} width={PITCH_W} height={PITCH_H} style={{ position: "absolute", inset: 0, opacity: 0.45 }}>
    <g fill="none" stroke="#eefdc4" strokeWidth="4">
      <rect x="4" y="4" width={PITCH_W - 8} height={PITCH_H - 8} rx="18" />
      <line x1="4" y1={PITCH_H / 2} x2={PITCH_W - 4} y2={PITCH_H / 2} />
      <ellipse cx={PITCH_W / 2} cy={PITCH_H / 2} rx="96" ry="70" />
      <rect x={PITCH_W / 2 - 250} y="4" width="500" height="132" />
      <rect x={PITCH_W / 2 - 110} y="4" width="220" height="50" />
      <rect x={PITCH_W / 2 - 250} y={PITCH_H - 136} width="500" height="132" />
      <rect x={PITCH_W / 2 - 110} y={PITCH_H - 54} width="220" height="50" />
    </g>
  </svg>
);

const Plate: React.FC<{ row?: Row; x: number; y: number; frame: number; fps: number; landAt?: number; hole?: boolean; color?: string; idleSeed: number }> = ({ row, x, y, frame, fps, landAt, hole, color, idleSeed }) => {
  const idle = Math.sin((frame + idleSeed * 11) / 10) * 2;
  if (hole || !row) {
    const pulse = 1 + 0.06 * Math.sin(frame / 4 + idleSeed);
    return (
      <div style={{ position: "absolute", left: x - PLATE_W / 2, top: y - PLATE_H / 2, width: PLATE_W, height: PLATE_H, borderRadius: 14, border: `4px dashed ${WKND.lime}`, opacity: 0.85, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: 40, color: WKND.lime, transform: `translateY(${idle}px) scale(${pulse})` }}>?</div>
    );
  }
  const land = landAt === undefined ? 1 : spr(frame, fps, landAt, 9, 14);
  const sh = landAt === undefined ? { x: 0, y: 0 } : shake(frame, landAt, 10, 9);
  const bg = color ?? WKND.cream;
  const fg = color ? COLORS.white : COLORS.ink;
  return (
    <div style={{ position: "absolute", left: x - PLATE_W / 2, top: y - PLATE_H / 2, width: PLATE_W, height: PLATE_H, transform: `translate(${sh.x}px, ${sh.y + idle}px) scale(${0.6 + 0.4 * land}) rotate(${-4 * (1 - land)}deg)`, opacity: Math.min(1, land * 2) }}>
      <div style={{ width: "100%", height: "100%", borderRadius: 14, background: bg, color: fg, border: `4px solid ${COLORS.ink}`, boxShadow: `7px 7px 0 #000`, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 10px 0 12px", boxSizing: "border-box", gap: 6 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 12, letterSpacing: 1.5, opacity: 0.7 }}>{row.finisher ? `F·${row.pos}` : row.pos}</div>
          <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: row.show.length > 9 ? 19 : row.show.length > 7 ? 22 : 27, letterSpacing: -1, lineHeight: 1, whiteSpace: "nowrap" }}>{row.show}</div>
        </div>
        <div style={{ background: color ? COLORS.ink : "#1a1a1a", color: WKND.cream, borderRadius: 8, padding: "6px 8px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 21, fontVariantNumeric: "tabular-nums", flex: "none" }}>{money(row.price)}</div>
      </div>
    </div>
  );
};

const Pitch: React.FC<{ frame: number; fps: number; four?: Row[]; landAt?: (i: number) => number; color?: string; shakeAt?: number }> = ({ frame, fps, four, landAt, color, shakeAt }) => {
  const rsh = shakeAt !== undefined ? shake(frame, shakeAt, 5, 12) : { x: 0, y: 0 };
  const at = (slot: string) => {
    const [fx, fy] = SLOTS[slot];
    return [fx * PITCH_W, fy * PITCH_H] as const;
  };
  const fourAt = (slot: string) => four?.find((r) => r.slot === slot);
  const fourIdx = (slot: string) => four?.findIndex((r) => r.slot === slot) ?? -1;
  const landOf = (slot: string) => (landAt && fourIdx(slot) >= 0 ? landAt(fourIdx(slot)) : undefined);
  const landed = (slot: string) => {
    const r = fourAt(slot);
    const l = landOf(slot);
    return r && (l === undefined || frame >= l) ? r : undefined;
  };
  return (
    <div style={{ transform: `translate(${rsh.x}px, ${rsh.y}px)` }}>
      <div style={{ position: "relative", width: PITCH_W, height: PITCH_H, borderRadius: 22, border: `5px solid ${COLORS.ink}`, boxShadow: `12px 12px 0 #000`, background: WKND.turfDark }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: 18, overflow: "hidden" }}>
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} style={{ position: "absolute", left: 0, right: 0, top: (i * PITCH_H) / 9, height: PITCH_H / 9, background: i % 2 ? WKND.turfLight : WKND.turfDark }} />
          ))}
          <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 0%, hsl(75 100% 72% / .16), transparent 60%)" }} />
          <PitchLines />
        </div>
        {NINE.map((r, i) => {
          const [x, y] = at(r.slot);
          return <Plate key={r.slot} row={r} x={x} y={y} frame={frame} fps={fps} idleSeed={i} />;
        })}
        {["CM4", "ST"].map((slot, i) => {
          const [x, y] = at(slot);
          const r = landed(slot);
          return <Plate key={slot} row={r} hole={!r} x={x} y={y} frame={frame} fps={fps} landAt={landOf(slot)} color={color} idleSeed={20 + i} />;
        })}
      </div>
      {/* the finisher touchline — the product's separate strip below the pitch */}
      <div style={{ marginTop: 18, position: "relative", height: 104, borderRadius: 16, border: `4px solid ${COLORS.ink}`, background: WKND.turfLight, boxShadow: `8px 8px 0 #000`, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 20px" }}>
        <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 18, letterSpacing: 3, color: "hsl(30 100% 97% / .7)", width: 150, lineHeight: 1.3 }}>
          FINISHERS
          <br />
          <span style={{ opacity: 0.6, fontSize: 14 }}>ANY POSITION</span>
        </div>
        {["F1", "F2"].map((slot, i) => {
          const r = landed(slot);
          return (
            <div key={slot} style={{ position: "relative", width: PLATE_W + 8, height: PLATE_H }}>
              <Plate row={r} hole={!r} x={(PLATE_W + 8) / 2} y={PLATE_H / 2} frame={frame} fps={fps} landAt={landOf(slot)} color={color} idleSeed={30 + i} />
            </div>
          );
        })}
      </div>
    </div>
  );
};

const Tally: React.FC<{ spent: number; stamp?: React.ReactNode; accent?: string }> = ({ spent, stamp, accent = WKND.lime }) => {
  const left = FACTS.budget - spent;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontFamily: FONTS.mono, fontWeight: 700, letterSpacing: 2, color: WKND.cream, marginBottom: 8 }}>
        <span style={{ fontSize: 18, opacity: 0.7 }}>SPENT</span>
        <span style={{ fontSize: 30, fontVariantNumeric: "tabular-nums" }}>
          {money(spent)} <span style={{ opacity: 0.55, fontSize: 22 }}>/ {money(FACTS.budget)}</span>
        </span>
      </div>
      <TimerBar frac={spent / FACTS.budget} color={accent} track="hsl(0 0% 100% / .12)" border={WKND.border} height={18} />
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 18, letterSpacing: 2, color: "hsl(30 100% 97% / .7)" }}>
        <span>{stamp ?? `${FACTS.formation} · 2 FINISHERS`}</span>
        <span style={{ color: left === 0 ? accent : undefined }}>{money(left)} LEFT</span>
      </div>
    </div>
  );
};

const Head: React.FC<{ line1: React.ReactNode; line2: React.ReactNode; right: React.ReactNode }> = ({ line1, line2, right }) => (
  <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 16 }}>
    <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 66, lineHeight: 0.9, letterSpacing: -3, color: WKND.cream }}>
      {line1}
      <br />
      {line2}
    </div>
    <div style={{ textAlign: "right", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 20, letterSpacing: 2.5, color: "hsl(30 100% 97% / .72)", lineHeight: 1.45 }}>{right}</div>
  </div>
);

const NineScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Ground color={WKND.ink}>
        <Stripes frame={frame} color={WKND.lime} ground={WKND.ink} opacity={0.05} />
      </Ground>
      <Stage>
        <Topline mode="THE WEEKEND" accent={WKND.lime} right={`GW${FACTS.gw} · DERBY ${FACTS.derby.day}`} />
        <Middle top={54} bottom={100}>
          <Head line1="SAME NINE." line2={<span style={{ color: WKND.lime }}>DIFFERENT FOUR.</span>} right={<>4 FROM YOUR<br />FAVORITE CLUB.<br />3 FROM ANY OTHER.</>} />
          <Pitch frame={frame} fps={fps} />
        </Middle>
        <Bottom>
          <Tally spent={FACTS.nineTotal} />
        </Bottom>
      </Stage>
    </AbsoluteFill>
  );
};

const SideScene: React.FC<{ side: (typeof SIDES)[number] }> = ({ side }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const color = SIDE_COLOR[side.key];
  const landAt = (i: number) => G.landAt + i * G.landStep;
  const landedFour = side.four.filter((_, i) => frame >= landAt(i));
  const spent = FACTS.nineTotal + landedFour.reduce((a, r) => a + r.price, 0);
  const stamped = frame >= G.stampAt;
  const st = spr(frame, fps, G.stampAt, 8, 14);
  const flash = interpolate(frame, [0, 5], [0.35, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Ground color={WKND.ink}>
        <Stripes frame={frame} color={color} ground={WKND.ink} opacity={0.07} />
      </Ground>
      <Stage>
        <Topline mode="THE WEEKEND" accent={WKND.lime} right={`SIDE ${side.key} · ${side.label}`} />
        <Middle top={54} bottom={100}>
          <Head
            line1={<span style={{ color }}>SIDE {side.key}.</span>}
            line2={<>FAVORITE: {side.label}.</>}
            right={
              <>
                4 × {side.chip}
                <br />
                {side.four[0].isHome ? "v" : "at"} {SIDES.find((s) => s.key !== side.key)?.chip} · {side.four[0].day}
              </>
            }
          />
          <Pitch frame={frame} fps={fps} four={side.four as Row[]} landAt={landAt} color={color} shakeAt={G.stampAt} />
        </Middle>
        <Bottom>
          <Tally
            spent={spent}
            accent={stamped ? WKND.lime : color}
            stamp={
              stamped ? (
                <span style={{ display: "inline-block", transform: `scale(${0.6 + 0.4 * st})`, background: WKND.lime, color: COLORS.ink, border: `3px solid ${COLORS.ink}`, borderRadius: 8, padding: "4px 12px" }}>
                  LEGAL · 13 SHIRTS · {money(FACTS.budget)}
                </span>
              ) : undefined
            }
          />
        </Bottom>
      </Stage>
      <div style={{ position: "absolute", inset: 0, background: color, opacity: flash, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

const CompareScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const frac = 1 - interpolate(frame, [0, G.compare], [0, 1], { extrapolateRight: "clamp" });
  const a = spr(frame, fps, 0, 10, 14);
  const b = spr(frame, fps, 5, 10, 14);
  const rule = spr(frame, fps, 24, 10, 14);
  const Card: React.FC<{ side: (typeof SIDES)[number]; land: number }> = ({ side, land }) => (
    <div style={{ flex: 1, background: WKND.card, border: `5px solid ${COLORS.ink}`, borderRadius: 20, boxShadow: `10px 10px 0 #000`, padding: "18px 20px", transform: `translateY(${(1 - land) * 40}px)`, opacity: Math.min(1, land * 2) }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span style={{ background: SIDE_COLOR[side.key], color: COLORS.white, border: `3px solid ${COLORS.ink}`, borderRadius: 10, padding: "6px 14px", fontFamily: FONTS.head, fontWeight: 700, fontSize: 30 }}>{side.key}</span>
        <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 17, letterSpacing: 2, color: "hsl(30 100% 97% / .75)" }}>4 × {side.chip}</span>
      </div>
      {side.four.map((r) => (
        <div key={r.slot} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "8px 0", borderTop: `2px solid hsl(30 40% 90% / .15)`, color: WKND.cream }}>
          <span style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 30, letterSpacing: -1 }}>
            {r.show} <span style={{ fontFamily: FONTS.mono, fontSize: 14, letterSpacing: 1.5, opacity: 0.6 }}>{r.finisher ? `F·${r.pos}` : r.pos}</span>
          </span>
          <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 28, fontVariantNumeric: "tabular-nums" }}>{money(r.price)}</span>
        </div>
      ))}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 8, paddingTop: 10, borderTop: `3px solid ${WKND.border}`, fontFamily: FONTS.mono, fontWeight: 700, color: WKND.lime }}>
        <span style={{ fontSize: 16, letterSpacing: 2 }}>THE FOUR</span>
        <span style={{ fontSize: 30, fontVariantNumeric: "tabular-nums" }}>{money(FACTS.fourTotal)}</span>
      </div>
    </div>
  );
  return (
    <AbsoluteFill>
      <Ground color={WKND.ink}>
        <Stripes frame={frame} color={WKND.lime} ground={WKND.ink} opacity={0.05} />
      </Ground>
      <Stage>
        <Topline mode="THE WEEKEND" accent={WKND.lime} right="A OR B" />
        <Middle top={54} bottom={110}>
          <Head line1="ONE FOUR." line2={<span style={{ color: WKND.lime }}>PICK IT ONCE.</span>} right={<>SAME NINE · {money(FACTS.nineTotal)}<br />+ THE FOUR · {money(FACTS.fourTotal)}<br />= {money(FACTS.budget)} EACH</>} />
          <div style={{ display: "flex", gap: 18 }}>
            <Card side={SIDES[0]} land={a} />
            <Card side={SIDES[1]} land={b} />
          </div>
          <div style={{ marginTop: 22, transform: `scale(${0.8 + 0.2 * rule})`, opacity: Math.min(1, rule * 2), textAlign: "center" }}>
            <div style={{ display: "inline-block", background: WKND.lime, color: COLORS.ink, border: `5px solid ${COLORS.ink}`, borderRadius: 16, boxShadow: `8px 8px 0 #000`, padding: "16px 28px", fontFamily: FONTS.head, fontWeight: 700, fontSize: 34, letterSpacing: -1, lineHeight: 1.1 }}>
              YOUR FAVORITE CLUB IS PERMANENT.
              <div style={{ fontFamily: FONTS.mono, fontSize: 18, letterSpacing: 2.5, marginTop: 6, opacity: 0.8 }}>4 SHIRTS FROM IT · EVERY GAMEWEEK · NEVER CHANGED</div>
            </div>
          </div>
        </Middle>
        <Bottom>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 21, letterSpacing: 3, color: WKND.cream }}>
            <span>DECIDE</span>
            <span>{Math.max(0, Math.ceil((G.compare - frame) / FPS))}</span>
          </div>
          <TimerBar frac={frac} color={frac < 0.3 ? COLORS.red : WKND.lime} track="hsl(0 0% 100% / .12)" border={WKND.border} height={24} />
        </Bottom>
      </Stage>
    </AbsoluteFill>
  );
};

export const Derby: React.FC = () => (
  <AbsoluteFill style={{ background: WKND.ink }}>
    <Audio src={staticFile("promo/slate-derby.wav")} />
    <Sequence from={0} durationInFrames={G.nine} premountFor={FPS}>
      <NineScene />
    </Sequence>
    <Sequence from={NINE_END} durationInFrames={G.side} premountFor={FPS}>
      <SideScene side={SIDES[0]} />
    </Sequence>
    <Sequence from={A_END} durationInFrames={G.side} premountFor={FPS}>
      <SideScene side={SIDES[1]} />
    </Sequence>
    <Sequence from={B_END} durationInFrames={G.compare} premountFor={FPS}>
      <CompareScene />
    </Sequence>
    <Sequence from={CMP_END} durationInFrames={G.closer} premountFor={FPS}>
      <Closer line1={`${SIDES[0].label} OR ${SIDES[1].label}?`} line2="A OR B. COMMENTS." sub="NO RIGHT ANSWER · SAME NINE, DIFFERENT FOUR" accent={WKND.lime} ground={WKND.ink} brand="VERVEQ.COM/WEEKEND · FREE" />
    </Sequence>
  </AbsoluteFill>
);
