// DID HE PLAY THERE? — ten yes/no cards, easy → impossible. Each card: the
// player, the club in its colours, YES / NO; a 3.5s clock drains, then the
// right answer lights (YES lime, NO red), the other dims, and the receipt
// lands (the infobox years, or NEVER). The ten-pip rail is the scoreboard.
// Facts are gated by lab/didhe-facts.mjs (career paths + Wikidata P54 +
// Wikipedia infobox, all three).
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Bottom, COLORS, Closer, PlayLine, FONTS, Ground, Middle, Pips, Stage, Stripes, TimerBar, Topline, neoShadow, shake, spr } from "../kit";
import GRID from "../grid.json";
import FACTS from "./facts.json";

const G = GRID.didhe;
const FPS = GRID.fps;
const R = FACTS.rounds;
const N = R.length;
export const DIDHE_TOTAL = N * G.round + G.closer;

const TIER: Record<string, { bg: string; fg: string }> = {
  EASY: { bg: COLORS.green, fg: COLORS.white },
  MEDIUM: { bg: COLORS.yellow, fg: COLORS.ink },
  HARD: { bg: COLORS.red, fg: COLORS.white },
  IMPOSSIBLE: { bg: COLORS.ink, fg: COLORS.lime },
};

const Choice: React.FC<{ label: "YES" | "NO"; right: boolean; revealed: boolean; rv: number; frame: number }> = ({ label, right, revealed, rv, frame }) => {
  const lit = revealed && right;
  const bg = lit ? (label === "YES" ? COLORS.lime : COLORS.red) : COLORS.cream;
  const fg = lit && label === "NO" ? COLORS.white : COLORS.ink;
  const sh = lit ? shake(frame, G.revealAt, 5, 8) : { x: 0, y: 0 };
  const idle = revealed ? 0 : Math.sin((frame + (label === "YES" ? 0 : 11)) / 7) * 3;
  return (
    <div
      style={{
        flex: 1,
        height: 150,
        borderRadius: 20,
        background: bg,
        color: fg,
        border: `6px solid ${COLORS.ink}`,
        boxShadow: neoShadow(lit ? 12 : 8),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: FONTS.head,
        fontWeight: 700,
        fontSize: 88,
        letterSpacing: -3,
        opacity: revealed && !right ? interpolate(rv, [0, 1], [1, 0.35]) : 1,
        transform: `translate(${sh.x}px, ${sh.y + idle - (lit ? 8 * rv : 0)}px)`,
      }}
    >
      {label}
    </div>
  );
};

const Round: React.FC<{ ri: number }> = ({ ri }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const r = R[ri];
  const tier = TIER[r.tier];
  const cold = ri === 0;
  const accent = tier.bg === COLORS.ink ? COLORS.lime : tier.bg;
  const revealed = frame >= G.revealAt;
  const rv = spr(frame, fps, G.revealAt, 9, 14);
  const rc = spr(frame, fps, G.receiptAt, 9, 14);
  const timerFrac = 1 - interpolate(frame, [0, G.timerTo], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const land = cold ? 1 : spr(frame, fps, 0, 10, 14);
  const clubIn = cold ? 1 : spr(frame, fps, 5, 9, 14);
  const heat = frame >= G.timerTo - 30 && !revealed;
  const nameSize = r.show.length > 18 ? 74 : r.show.length > 13 ? 88 : 104;
  const yes = r.answer === "YES";
  return (
    <AbsoluteFill>
      <Ground color={COLORS.ink}>
        <Stripes frame={ri * G.round + frame} color={accent} ground={COLORS.ink} opacity={0.06} />
      </Ground>
      <Stage>
        <Topline right={`CARD ${r.n} / ${N}`} accent={COLORS.lime} />
        <div style={{ marginTop: 18 }}>
          <Pips n={N} done={ri} current={ri} />
        </div>
        <Middle top={100} bottom={60}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 62, lineHeight: 0.9, letterSpacing: -3, color: COLORS.cream }}>DID HE PLAY THERE?</div>
            <div style={{ background: tier.bg, color: tier.fg, border: `4px solid ${tier.bg === COLORS.ink ? COLORS.lime : COLORS.ink}`, borderRadius: 12, padding: "10px 16px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 3, boxShadow: neoShadow(5) }}>{r.tier}</div>
          </div>
          <div style={{ marginTop: 40, transform: `translateY(${(1 - land) * 50}px)`, opacity: Math.min(1, land * 2) }}>
            <div style={{ background: COLORS.blue, color: COLORS.white, border: `6px solid ${COLORS.ink}`, borderRadius: 22, boxShadow: neoShadow(8), padding: "34px 28px 30px", textAlign: "center" }}>
              <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: nameSize, lineHeight: 0.92, letterSpacing: -4, textShadow: `6px 6px 0 ${COLORS.ink}` }}>{r.show}</div>
              <div style={{ marginTop: 26, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 26, letterSpacing: 4, opacity: 0.85 }}>EVER PLAYED FOR</div>
              <div style={{ marginTop: 16, display: "inline-block", transform: `scale(${0.6 + 0.4 * clubIn}) rotate(${-2 + Math.sin(frame / 9) * 0.7}deg)`, opacity: Math.min(1, clubIn * 2) }}>
                <div style={{ background: r.club.bg, color: r.club.fg, border: `6px solid ${COLORS.ink}`, borderRadius: 16, padding: "12px 30px", fontFamily: FONTS.head, fontWeight: 700, fontSize: 70, letterSpacing: -2, boxShadow: neoShadow(7) }}>{r.club.show}?</div>
              </div>
            </div>
          </div>
          <div style={{ marginTop: 40, display: "flex", gap: 28 }}>
            <Choice label="YES" right={yes} revealed={revealed} rv={rv} frame={frame} />
            <Choice label="NO" right={!yes} revealed={revealed} rv={rv} frame={frame} />
          </div>
          <div style={{ marginTop: 36, minHeight: 74, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {!revealed ? (
              <div style={{ width: "100%", transform: `scale(${heat ? 1 + 0.015 * Math.sin(frame * 1.3) : 1})` }}>
                <TimerBar frac={timerFrac} color={timerFrac < 0.3 ? COLORS.red : COLORS.lime} border={COLORS.cream} height={26} />
              </div>
            ) : frame >= G.receiptAt ? (
              <div style={{ transform: `scale(${0.5 + 0.5 * rc}) rotate(${-2 * (1 - rc)}deg)`, opacity: Math.min(1, rc * 2) }}>
                <div style={{ display: "inline-flex", alignItems: "baseline", gap: 16, background: COLORS.cream, color: COLORS.ink, border: `5px solid ${COLORS.ink}`, borderRadius: 16, padding: "12px 28px", boxShadow: neoShadow(8) }}>
                  <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 24, letterSpacing: 3, opacity: 0.6 }}>{yes ? "YES" : "NO"}</span>
                  <span style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 50, letterSpacing: -1, color: yes ? COLORS.ink : COLORS.red, fontVariantNumeric: "tabular-nums" }}>{r.receipt}</span>
                </div>
              </div>
            ) : null}
          </div>
        </Middle>
        <Bottom>
          {ri >= 1 ? <PlayLine url="VERVEQ.COM/CAREER-PATH" /> : (
            <div style={{ textAlign: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: "hsl(30 100% 97% / .62)" }}>YES OR NO. COUNT YOUR SCORE.</div>
          )}
        </Bottom>
      </Stage>
      {!cold && <div style={{ position: "absolute", inset: 0, background: accent, opacity: interpolate(frame, [0, 4], [0.28, 0], { extrapolateRight: "clamp" }), pointerEvents: "none" }} />}
    </AbsoluteFill>
  );
};

export const DidHe: React.FC = () => (
  <AbsoluteFill style={{ background: COLORS.ink }}>
    <Audio src={staticFile("promo/lab-didhe.wav")} />
    {R.map((_, i) => (
      <Sequence key={i} from={i * G.round} durationInFrames={G.round} premountFor={FPS}>
        <Round ri={i} />
      </Sequence>
    ))}
    <Sequence from={N * G.round} durationInFrames={G.closer} premountFor={FPS}>
      <Closer line1="YOUR SCORE?" line2="0 TO 10. COMMENTS." sub="THE LAST ONE GOT EVERYONE" url="VERVEQ.COM/CAREER-PATH" tagline="NAME THE PLAYER FROM HIS CAREER. FREE." />
    </Sequence>
  </AbsoluteFill>
);
