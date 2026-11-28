import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import FACTS from "./facts.json";
import TIMING from "./timing.json";
import { BrandLine, COLORS, CommentFinish, Countdown, FONTS, Ground, Progress, Prompt, Safe, neoShadow, springIn } from "./kit";

const { round: ROUND, revealAt: REVEAL, closer: CLOSER } = TIMING.higherLower;
const CALLS = FACTS.higherLower.players.length - 1;
export const HIGHER_LOWER_TOTAL = CALLS * ROUND + CLOSER;

const PlayerCard: React.FC<{ name: string; value?: number; bg: string; muted?: boolean }> = ({ name, value, bg, muted }) => (
  <div style={{ flex: 1, minWidth: 0, height: 310, border: `6px solid ${COLORS.ink}`, borderRadius: 24, background: muted ? COLORS.card : bg, boxShadow: neoShadow(12), display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", textAlign: "center", padding: 24, opacity: muted ? 0.5 : 1 }}>
    <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: name.length > 15 ? 43 : 52, lineHeight: 0.94, letterSpacing: -2 }}>{name}</div>
    <div style={{ marginTop: 25, fontFamily: FONTS.mono, fontWeight: 700, fontSize: value === undefined ? 86 : 62, lineHeight: 1 }}>{value === undefined ? "?" : value}</div>
  </div>
);

const Round: React.FC<{ index: number }> = ({ index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = FACTS.higherLower.players[index];
  const b = FACTS.higherLower.players[index + 1];
  const isReveal = frame >= REVEAL;
  const direction = b.value > a.value ? "HIGHER" : "LOWER";
  const enter = springIn(frame, fps, 0, 12);
  const stamp = springIn(frame, fps, REVEAL, 10);
  const flash = interpolate(frame, [REVEAL, REVEAL + 4, REVEAL + 13], [0, 0.64, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const accent = index % 2 ? COLORS.pink : COLORS.blue;

  return (
    <Ground color={COLORS.ink} accent={COLORS.lime}>
      <div style={{ position: "absolute", inset: 0, background: COLORS.lime, opacity: flash }} />
      <Safe style={{ color: COLORS.cream }}>
        <BrandLine mode="HIGHER / LOWER" right={`STREAK ${index} / ${CALLS}`} accent={COLORS.lime} />
        <Progress total={CALLS} active={index} color={COLORS.lime} />
        <div style={{ position: "absolute", top: 112, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ fontFamily: FONTS.mono, fontSize: 21, letterSpacing: 3, color: COLORS.lime }}>{FACTS.higherLower.competition} · {FACTS.higherLower.season}</div>
          <Prompt size={63} color={COLORS.cream} style={{ marginTop: 18 }}>{b.name}: HIGHER OR LOWER?</Prompt>
        </div>

        <div style={{ position: "absolute", top: 330, left: 0, right: 0, display: "flex", gap: 28, transform: `translateY(${(1 - enter) * 35}px)`, opacity: enter }}>
          <PlayerCard name={a.name} value={a.value} bg={COLORS.blue} muted={isReveal} />
          <div style={{ alignSelf: "center", margin: "0 -7px", zIndex: 2, width: 70, height: 70, borderRadius: 99, background: COLORS.cream, color: COLORS.ink, border: `5px solid ${COLORS.ink}`, display: "grid", placeItems: "center", fontFamily: FONTS.mono, fontSize: 19, boxShadow: neoShadow(5) }}>VS</div>
          <PlayerCard name={b.name} value={isReveal ? b.value : undefined} bg={accent} />
        </div>

        <div style={{ position: "absolute", left: 80, right: 80, bottom: 135 }}>
          {!isReveal ? (
            <>
              <div style={{ display: "flex", gap: 18, marginBottom: 23 }}>
                <div style={{ flex: 1, border: `4px solid ${COLORS.cream}`, borderRadius: 11, padding: "15px 8px", textAlign: "center", color: COLORS.cream, fontFamily: FONTS.mono, fontSize: 24 }}>↑ HIGHER</div>
                <div style={{ flex: 1, border: `4px solid ${COLORS.cream}`, borderRadius: 11, padding: "15px 8px", textAlign: "center", color: COLORS.cream, fontFamily: FONTS.mono, fontSize: 24 }}>↓ LOWER</div>
              </div>
              <Countdown frame={frame} end={REVEAL} color={COLORS.lime} label={`${FACTS.higherLower.stat} · CALL ${index + 1}`} />
            </>
          ) : (
            <div style={{ textAlign: "center", transform: `scale(${0.7 + stamp * 0.3}) rotate(${(1 - stamp) * -4}deg)`, opacity: stamp }}>
              <div style={{ display: "inline-block", background: COLORS.lime, color: COLORS.ink, border: `6px solid ${COLORS.cream}`, borderRadius: 14, boxShadow: `9px 9px 0 ${COLORS.cream}`, padding: "17px 34px", fontFamily: FONTS.head, fontWeight: 700, fontSize: 60 }}>{direction} ✓</div>
            </div>
          )}
        </div>
      </Safe>
    </Ground>
  );
};

export const HigherLowerReel: React.FC = () => (
  <AbsoluteFill>
    <Audio src={staticFile("promo/playalong-higher-lower.wav")} />
    {Array.from({ length: CALLS }, (_, i) => (
      <Sequence key={i} from={i * ROUND} durationInFrames={ROUND} premountFor={30}>
        <Round index={i} />
      </Sequence>
    ))}
    <Sequence from={CALLS * ROUND} durationInFrames={CLOSER} premountFor={30}>
      <CommentFinish kicker="ONE MISS ENDS THE RUN." line="YOUR STREAK?" accent={COLORS.lime} sub="0–6. COMMENT IT ↓" />
    </Sequence>
  </AbsoluteFill>
);
