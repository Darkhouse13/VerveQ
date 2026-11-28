import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import FACTS from "./facts.json";
import TIMING from "./timing.json";
import { BrandLine, COLORS, CommentFinish, Countdown, FONTS, Ground, Progress, Prompt, Safe, neoShadow, springIn } from "./kit";

const { round: ROUND, revealAt: REVEAL, closer: CLOSER } = TIMING.survival;
export const SURVIVAL_TOTAL = FACTS.survival.rounds.length * ROUND + CLOSER;

const Hearts: React.FC = () => (
  <div style={{ display: "flex", gap: 7 }}>
    {[0, 1, 2].map((i) => <span key={i} style={{ color: COLORS.red, fontSize: 29, textShadow: `2px 2px 0 ${COLORS.ink}` }}>♥</span>)}
  </div>
);

const Round: React.FC<{ index: number; initials: string; example: string }> = ({ index, initials, example }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = springIn(frame, fps, 0, 11);
  const reveal = springIn(frame, fps, REVEAL, 12);
  const isReveal = frame >= REVEAL;
  const flash = interpolate(frame, [REVEAL, REVEAL + 4, REVEAL + 14], [0, 0.72, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <Ground accent={COLORS.orange}>
      <div style={{ position: "absolute", inset: 0, background: COLORS.lime, opacity: flash }} />
      <Safe>
        <BrandLine mode="SURVIVAL" right={<Hearts />} accent={COLORS.orange} />
        <Progress total={FACTS.survival.rounds.length} active={index + (isReveal ? 1 : 0)} color={COLORS.orange} />

        <div style={{ position: "absolute", top: 130, left: 0, right: 0, textAlign: "center" }}>
          <Prompt size={61}>NAME A FOOTBALLER.</Prompt>
          <div style={{ marginTop: 14, fontFamily: FONTS.mono, fontSize: 22, letterSpacing: 2, opacity: 0.62 }}>FIRST + LAST INITIALS</div>
        </div>

        <div style={{ position: "absolute", top: 330, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
          <div
            style={{
              width: 560,
              height: 410,
              display: "grid",
              placeItems: "center",
              background: isReveal ? COLORS.ink : index % 2 ? COLORS.pink : COLORS.blue,
              color: isReveal ? COLORS.cream : COLORS.white,
              border: `7px solid ${COLORS.ink}`,
              borderRadius: 34,
              boxShadow: neoShadow(18),
              transform: `scale(${0.72 + pop * 0.28}) rotate(${(1 - pop) * -5}deg)`,
            }}
          >
            <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 230, lineHeight: 1, letterSpacing: -12 }}>{initials}</div>
          </div>
        </div>

        <div style={{ position: "absolute", left: 80, right: 80, bottom: 170 }}>
          {!isReveal ? (
            <Countdown frame={frame} end={REVEAL} color={COLORS.orange} label={`ROUND ${index + 1} / ${FACTS.survival.rounds.length}`} />
          ) : (
            <div style={{ opacity: reveal, transform: `translateY(${(1 - reveal) * 25}px)`, textAlign: "center" }}>
              <div style={{ fontFamily: FONTS.mono, fontSize: 20, letterSpacing: 4, opacity: 0.55 }}>WE HAD</div>
              <div style={{ marginTop: 12, display: "inline-block", background: COLORS.lime, border: `5px solid ${COLORS.ink}`, borderRadius: 13, padding: "17px 28px", boxShadow: neoShadow(8), fontFamily: FONTS.head, fontWeight: 700, fontSize: 48 }}>{example}</div>
              <div style={{ marginTop: 20, fontFamily: FONTS.mono, fontSize: 18, letterSpacing: 1.5, opacity: 0.7 }}>YOUR ANSWER CAN BE DIFFERENT.</div>
            </div>
          )}
        </div>
      </Safe>
    </Ground>
  );
};

export const SurvivalReel: React.FC = () => (
  <AbsoluteFill>
    <Audio src={staticFile("promo/playalong-survival.wav")} />
    {FACTS.survival.rounds.map((r, i) => (
      <Sequence key={r.initials} from={i * ROUND} durationInFrames={ROUND} premountFor={30}>
        <Round index={i} {...r} />
      </Sequence>
    ))}
    <Sequence from={FACTS.survival.rounds.length * ROUND} durationInFrames={CLOSER} premountFor={30}>
      <CommentFinish kicker="NO EXCUSES. NO GOOGLE." line="YOUR SCORE /6?" accent={COLORS.orange} sub="COMMENT THE NUMBER ↓" />
    </Sequence>
  </AbsoluteFill>
);
