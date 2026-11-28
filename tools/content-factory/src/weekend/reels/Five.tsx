// CF-FIVE — one current-board fact, turned into a conversion reel:
// Yamal + Mbappé + Haaland + Bellingham + Bruno (59.0) plus eight legal
// 4.0 picks (32.0) fit the 91.0 budget exactly. The reel shows the build,
// not an ad for the build. Facts are re-verified against prod before every
// render by weekend/five-live.mjs; a stale price, fixture or formation stops
// the pipeline.
import React from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  COLORS,
  FONTS,
  Ground,
  Pill,
  Slam,
  Stripes,
  neoShadow,
  shake,
  spr,
} from "../../promo/kit";
import { FIVE, FPS, startsOf, totalOf } from "./timeline";
import FACTS from "./five-facts.json";
import LIVE from "./five-live.json";

const START = startsOf(FIVE.scenes);
export const FIVE_TOTAL = totalOf(FIVE.scenes);
const NAME_STEP = FIVE.nameStep ?? 14;
const STAR_STEP = FIVE.starStep ?? 10;
const FILL_STEP = FIVE.fillStep ?? 5;

const STAGE = { top: 340, bottom: 340, x: 64 } as const;
const fmt = (n: number) => n.toFixed(1);
const squad = FACTS.squad;
const stars = FACTS.starOrder.map((i) => squad[i]);
const fillers = FACTS.fillOrder.map((i) => squad[i]);

const Stage: React.FC<{ children: React.ReactNode; center?: boolean }> = ({ children, center }) => (
  <div
    style={{
      position: "absolute",
      top: STAGE.top,
      bottom: STAGE.bottom,
      left: STAGE.x,
      right: STAGE.x,
      ...(center
        ? { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }
        : {}),
    }}
  >
    {children}
  </div>
);

// The vertical middle of a scene: everything between the pinned Topline and
// whatever is pinned to the stage bottom (budget bar / ticker / stamp) is
// CENTERED in the leftover band, never top-anchored — a top-anchored column
// reads "high" on the phone and leaves a hollow lower half (owner note,
// 2026-08-19). `bottom` reserves the pinned bottom block's height.
const Middle: React.FC<{ bottom?: number; children: React.ReactNode }> = ({ bottom = 0, children }) => (
  <div
    style={{
      position: "absolute",
      top: 56,
      bottom,
      left: 0,
      right: 0,
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
    }}
  >
    {children}
  </div>
);

const Backdrop: React.FC<{ frame: number; accent?: string }> = ({ frame, accent = COLORS.lime }) => {
  const sweep = ((frame * 8) % 1380) - 220;
  return (
    <>
      <Ground color={COLORS.ink}>
        <Stripes frame={frame} color={accent} ground={COLORS.ink} opacity={0.055} />
      </Ground>
      <div
        style={{
          position: "absolute",
          top: -300,
          bottom: -300,
          left: sweep,
          width: 180,
          transform: "rotate(12deg)",
          background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
          opacity: 0.035,
        }}
      />
    </>
  );
};

const Topline: React.FC<{ right?: string }> = ({ right = "GW2 · LIVE BOARD" }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      fontFamily: FONTS.mono,
      fontWeight: 700,
      fontSize: 23,
      letterSpacing: 4,
      color: "hsl(30 100% 97% / 0.68)",
    }}
  >
    <span style={{ color: COLORS.lime }}>VERVEQ</span>
    <span>{right}</span>
  </div>
);

const BudgetBar: React.FC<{ spent: number; big?: boolean }> = ({ spent, big }) => {
  const frac = Math.min(1, spent / FACTS.budget);
  return (
    <div style={{ width: "100%" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          fontFamily: FONTS.mono,
          fontWeight: 700,
          fontSize: big ? 30 : 23,
          letterSpacing: 2,
          color: COLORS.cream,
        }}
      >
        <span>SPENT</span>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(spent)} / {fmt(FACTS.budget)}</span>
      </div>
      <div
        style={{
          height: big ? 28 : 20,
          borderRadius: 20,
          border: `4px solid ${COLORS.cream}`,
          background: "hsl(0 0% 6%)",
          overflow: "hidden",
          marginTop: 10,
        }}
      >
        <div style={{ width: `${frac * 100}%`, height: "100%", background: spent >= FACTS.budget ? COLORS.red : COLORS.lime }} />
      </div>
      <div
        style={{
          textAlign: "right",
          marginTop: 7,
          fontFamily: FONTS.mono,
          fontWeight: 700,
          fontSize: big ? 27 : 21,
          letterSpacing: 2,
          color: spent >= FACTS.budget ? COLORS.red : COLORS.lime,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {fmt(Math.max(0, FACTS.budget - spent))} LEFT
      </div>
    </div>
  );
};

const Jersey: React.FC<{ size?: number; empty?: boolean }> = ({ size = 62, empty }) => (
  <svg viewBox="0 0 24 22" width={size} height={(size * 22) / 24} style={{ filter: "drop-shadow(3px 4px 0 hsl(0 0% 0% / .55))" }}>
    <path
      d="M8.6 1.4C9.6 2.7 14.4 2.7 15.4 1.4l3.8 1.5 4 4.7-3.5 2.8-1.8-2v11.2c0 .9-.5 1.4-1.5 1.4H7.6c-1 0-1.5-.5-1.5-1.4V8.4l-1.8 2L.8 7.6l4-4.7z"
      fill={empty ? "none" : COLORS.cream}
      stroke={empty ? COLORS.lime : COLORS.ink}
      strokeWidth={empty ? 1.1 : 1}
      strokeDasharray={empty ? "2.6 1.8" : undefined}
      strokeLinejoin="round"
    />
    {empty ? (
      <g stroke={COLORS.lime} strokeWidth="1.5" strokeLinecap="round"><path d="M12 9.5v5.2M9.4 12.1h5.2" /></g>
    ) : (
      <path d="M12 2.38c1.5 0 3-.38 3.4-.98l3.8 1.5 4 4.7-3.5 2.8-1.8-2v11.2c0 .9-.5 1.4-1.5 1.4H12z" fill="hsl(0 0% 0% / .1)" />
    )}
  </svg>
);

const PlayerChip: React.FC<{ player: (typeof squad)[number]; compact?: boolean; star?: boolean }> = ({ player, compact, star }) => (
  <div
    style={{
      background: star ? COLORS.cream : "hsl(0 0% 10%)",
      color: star ? COLORS.ink : COLORS.cream,
      border: `4px solid ${star ? COLORS.lime : "hsl(30 100% 97% / .45)"}`,
      borderRadius: 13,
      boxShadow: neoShadow(star ? 7 : 4),
      padding: compact ? "10px 12px" : "15px 17px",
      minWidth: 0,
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: compact ? 8 : 12 }}>
      <Jersey size={compact ? 40 : 50} empty={!star} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: compact ? 22 : 29, lineHeight: 1, whiteSpace: "nowrap", overflow: "hidden" }}>{player.surname}</div>
        {!compact && <div style={{ marginTop: 6, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 14, letterSpacing: 1.5, opacity: .62 }}>{player.pos} · {player.chip}</div>}
      </div>
      <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: compact ? 27 : 36, color: star ? COLORS.red : COLORS.lime, fontVariantNumeric: "tabular-nums" }}>{fmt(player.price)}</div>
    </div>
  </div>
);

const Names: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Backdrop frame={frame} />
      <Stage>
        <Topline />
        <Middle>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 92, lineHeight: .88, letterSpacing: -5, color: COLORS.cream }}>
            ALL FIVE.<br /><span style={{ color: COLORS.lime }}>ONE TEAM?</span>
          </div>
        </div>
        <div style={{ marginTop: 30, display: "flex", flexDirection: "column", gap: 10 }}>
          {stars.map((p, i) => {
            const at = i * NAME_STEP;
            const s = spr(frame + 4, fps, at, 10, 14);
            const sh = shake(frame, at, 8, 8);
            return (
              <div key={p.surname} style={{ transform: `translate(${sh.x}px, ${sh.y}px) scale(${.92 + .08 * s})`, opacity: .28 + .72 * Math.min(1, s * 1.8) }}>
                <div style={{ display: "flex", alignItems: "center", background: i % 2 ? COLORS.cream : COLORS.lime, color: COLORS.ink, border: `5px solid ${COLORS.ink}`, borderRadius: 14, boxShadow: neoShadow(7), padding: "11px 22px" }}>
                  <div style={{ width: 55, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 17, letterSpacing: 2, opacity: .55 }}>0{i + 1}</div>
                  <div style={{ flex: 1, fontFamily: FONTS.head, fontWeight: 700, fontSize: 49, lineHeight: 1 }}>{p.surname}</div>
                  <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 49, color: COLORS.red }}>{fmt(p.price)}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 22, textAlign: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 20, letterSpacing: 3, color: "hsl(30 100% 97% / .7)" }}>
          CURRENT GW2 PRICES
        </div>
        </Middle>
      </Stage>
    </AbsoluteFill>
  );
};

const Board: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const landed = stars.map((p, i) => ({ p, at: 4 + i * STAR_STEP }));
  const spent = landed.reduce((sum, x) => sum + x.p.price * interpolate(frame, [x.at, x.at + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), 0);
  return (
    <AbsoluteFill>
      <Backdrop frame={START.board + frame} accent={COLORS.blue} />
      <Stage>
        <Topline right="91.0 BUDGET" />
        <Middle bottom={170}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 66, color: COLORS.cream, letterSpacing: -3 }}>START WITH FIVE.</div>
          <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, color: COLORS.lime, letterSpacing: 2 }}>5 / 13</div>
        </div>
        <div style={{ marginTop: 26, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
          {landed.map(({ p, at }, i) => {
            const s = spr(frame, fps, at, 9, 14);
            const sh = shake(frame, at, 9, 8);
            // Once landed, the five cards keep a tiny independent stadium
            // float. It is visible enough to keep the board alive between
            // price hits, but small enough that the names stay effortless to
            // read. The paid-conversion motion gate measures this interval.
            const idle = Math.sin((frame + i * 9) / 6) * 3.5;
            return (
              <div key={p.surname} style={{ gridColumn: i === 4 ? "1 / span 2" : undefined, transform: `translate(${sh.x}px, ${-35 * (1 - s) + sh.y + idle * s}px) scale(${.86 + .14 * s})`, opacity: Math.min(1, s * 2) }}>
                <PlayerChip player={p} star />
              </div>
            );
          })}
        </div>
        </Middle>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <BudgetBar spent={spent} big />
        </div>
      </Stage>
    </AbsoluteFill>
  );
};

const Squeeze: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = spr(frame, fps, 3, 10, 14);
  const b = spr(frame, fps, 23, 10, 14);
  const c = spr(frame, fps, 43, 10, 14);
  const pulse = 1 + .025 * Math.sin(frame / 2.2);
  return (
    <AbsoluteFill>
      <Backdrop frame={START.squeeze + frame} accent={COLORS.red} />
      <Stage>
        <Topline right="THE CATCH" />
        <Middle bottom={170}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 71, color: COLORS.cream, lineHeight: .95, letterSpacing: -3 }}>FIVE STARS COST</div>
          <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 146, color: COLORS.lime, lineHeight: .9, letterSpacing: -7, transform: `scale(${.7 + .3 * a})`, opacity: Math.min(1, a * 2) }}>59.0</div>
        </div>
        <div style={{ marginTop: 42, display: "flex", justifyContent: "center", gap: 20, alignItems: "center" }}>
          <div style={{ transform: `scale(${.65 + .35 * b})`, opacity: Math.min(1, b * 2) }}><Pill bg={COLORS.cream} fg={COLORS.ink} size={35}>8 SLOTS</Pill></div>
          <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 58, color: COLORS.red }}>×</div>
          <div style={{ transform: `scale(${.65 + .35 * b})`, opacity: Math.min(1, b * 2) }}><Pill bg={COLORS.cream} fg={COLORS.ink} size={35}>4.0 FLOOR</Pill></div>
        </div>
        <div style={{ marginTop: 56, textAlign: "center", transform: `scale(${(.75 + .25 * c) * pulse})`, opacity: Math.min(1, c * 2) }}>
          <div style={{ display: "inline-block", background: COLORS.red, color: COLORS.cream, border: `6px solid ${COLORS.cream}`, borderRadius: 18, boxShadow: `10px 10px 0 ${COLORS.cream}`, padding: "24px 44px", fontFamily: FONTS.head, fontWeight: 700, fontSize: 80, letterSpacing: -2 }}>
            +32.0
          </div>
        </div>
        </Middle>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}><BudgetBar spent={FACTS.starSum + FACTS.fillSum * interpolate(frame, [23, 65], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} big /></div>
      </Stage>
    </AbsoluteFill>
  );
};

const Zero: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fillProgress = fillers.map((p, i) => ({ p, at: 2 + i * FILL_STEP }));
  const stamp = spr(frame, fps, 44, 8, 15);
  const sh = shake(frame, 44, 18, 12);
  return (
    <AbsoluteFill>
      <Backdrop frame={START.zero + frame} />
      <Stage>
        <Topline right="13 / 13" />
        <Middle bottom={210}>
        <div style={{ textAlign: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: 62, color: COLORS.cream, letterSpacing: -2 }}>THE EXACT 91.</div>
        <div style={{ marginTop: 24, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
          {squad.map((p, i) => {
            const isStar = p.star;
            const fillerIndex = FACTS.fillOrder.indexOf(i);
            const at = isStar ? -10 : 2 + fillerIndex * FILL_STEP;
            const s = spr(frame, fps, at, 9, 12);
            return (
              <div key={`${p.surname}-${i}`} style={{ gridColumn: i === 12 ? "2" : undefined, transform: `scale(${.72 + .28 * s})`, opacity: Math.min(1, s * 2) }}>
                <PlayerChip player={p} compact star={isStar} />
              </div>
            );
          })}
        </div>
        </Middle>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, transform: `translate(${sh.x}px, ${sh.y}px)` }}>
          <BudgetBar spent={FACTS.budget} />
          <div style={{ marginTop: 13, textAlign: "center", transform: `scale(${.55 + .45 * stamp}) rotate(${-2 * (1 - stamp)}deg)`, opacity: Math.min(1, stamp * 2) }}>
            <Pill bg={COLORS.lime} fg={COLORS.ink} size={34} rot={-1.2}>IT FITS. EXACTLY.</Pill>
          </div>
        </div>
      </Stage>
    </AbsoluteFill>
  );
};

const Rules: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cards = [
    ["13", "PLAYERS"],
    ["91.0", "BUDGET"],
    ["GW2", "OPEN"],
  ];
  const ticker = FACTS.marquee.map((m) => `${m.day} · ${m.show}`).join("     •     ");
  return (
    <AbsoluteFill>
      <Backdrop frame={START.rules + frame} accent={COLORS.blue} />
      <Stage>
        <Topline right={`BUILD BEFORE ${LIVE.firstLockDayTag}`} />
        <Middle bottom={100}>
        <div style={{ textAlign: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: 84, lineHeight: .9, color: COLORS.cream, letterSpacing: -4 }}>NOW BUILD<br /><span style={{ color: COLORS.lime }}>YOURS.</span></div>
        <div style={{ marginTop: 48, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
          {cards.map(([big, small], i) => {
            const s = spr(frame, fps, 5 + i * 11, 9, 14);
            return (
              <div key={big} style={{ background: i === 1 ? COLORS.lime : COLORS.cream, border: `5px solid ${COLORS.ink}`, borderRadius: 16, boxShadow: neoShadow(8), padding: "25px 10px", textAlign: "center", transform: `scale(${.65 + .35 * s})`, opacity: Math.min(1, s * 2) }}>
                <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 58, color: COLORS.ink, lineHeight: 1 }}>{big}</div>
                <div style={{ marginTop: 8, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 17, letterSpacing: 2, color: COLORS.ink }}>{small}</div>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 54, textAlign: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 2.5, color: "hsl(30 100% 97% / .72)" }}>EVERY PLAYER LOCKS AT HIS OWN KICKOFF</div>
        </Middle>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 8, overflow: "hidden", borderTop: `3px solid ${COLORS.lime}`, borderBottom: `3px solid ${COLORS.lime}`, padding: "14px 0", whiteSpace: "nowrap" }}>
          <div style={{ display: "inline-block", transform: `translateX(${30 - (frame * 5.5) % 1250}px)`, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 20, letterSpacing: 2, color: COLORS.cream }}>{ticker}</div>
        </div>
      </Stage>
    </AbsoluteFill>
  );
};

const Cta: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const flash = interpolate(frame, [0, 5], [1, 0], { extrapolateRight: "clamp" });
  const title = spr(frame, fps, 1, 9, 14);
  const button = spr(frame, fps, 15, 9, 14);
  const url = spr(frame, fps, 28, 10, 14);
  const pulse = 1 + .035 * Math.sin(frame / 2.5);
  return (
    <AbsoluteFill>
      <Backdrop frame={START.cta + frame} />
      <div style={{ position: "absolute", inset: 0, background: COLORS.lime, opacity: flash * .9 }} />
      <Stage center>
        <div style={{ transform: `scale(${.7 + .3 * title})`, opacity: Math.min(1, title * 2) }}>
          <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 116, lineHeight: .86, letterSpacing: -6, color: COLORS.cream, textShadow: `10px 10px 0 ${COLORS.ink}` }}>
            BUILD<br /><span style={{ color: COLORS.lime }}>YOUR 13.</span>
          </div>
        </div>
        <div style={{ marginTop: 56, transform: `scale(${(.65 + .35 * button) * pulse})`, opacity: Math.min(1, button * 2) }}>
          <div style={{ background: COLORS.red, color: COLORS.cream, border: `6px solid ${COLORS.cream}`, borderRadius: 18, boxShadow: `11px 11px 0 ${COLORS.cream}`, padding: "25px 48px", fontFamily: FONTS.head, fontWeight: 700, fontSize: 60, letterSpacing: -1 }}>
            PLAY FREE →
          </div>
        </div>
        <div style={{ marginTop: 40, transform: `scale(${.75 + .25 * url})`, opacity: Math.min(1, url * 2) }}>
          <div style={{ background: COLORS.lime, color: COLORS.ink, border: `5px solid ${COLORS.ink}`, borderRadius: 15, boxShadow: neoShadow(8), padding: "20px 34px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 38, letterSpacing: 0 }}>
            VERVEQ.COM/WEEKEND
          </div>
        </div>
        <div style={{ marginTop: 31, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 23, letterSpacing: 4, color: "hsl(30 100% 97% / .72)" }}>NO SIGNUP · NO APP</div>
      </Stage>
    </AbsoluteFill>
  );
};

const SCENES: Record<string, React.FC> = { names: Names, board: Board, squeeze: Squeeze, zero: Zero, rules: Rules, cta: Cta };

export const Five: React.FC = () => (
  <AbsoluteFill style={{ background: COLORS.ink }}>
    <Audio src={staticFile("promo/wknd-five.wav")} />
    {FIVE.scenes.map((scene) => {
      const Scene = SCENES[scene.key];
      return <Sequence key={scene.key} from={START[scene.key]} durationInFrames={scene.dur} premountFor={FPS}><Scene /></Sequence>;
    })}
  </AbsoluteFill>
);
