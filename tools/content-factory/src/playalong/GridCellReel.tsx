import React from "react";
import { AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import FACTS from "./facts.json";
import TIMING from "./timing.json";
import { BrandLine, COLORS, Countdown, FONTS, Ground, Prompt, Safe, neoShadow, springIn } from "./kit";

const { challenge: CHALLENGE, answerAt: ANSWER_AT, hold: HOLD } = TIMING.grid;
export const GRID_CELL_TOTAL = CHALLENGE + HOLD;

const short = (s: string) => s === "MANCHESTER UNITED" ? "MAN UNITED" : s;

export const GridCellReel: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const target = FACTS.grid.target;
  const answerMode = frame >= ANSWER_AT;
  const pop = springIn(frame, fps, 0, 12);
  const ask = springIn(frame, fps, ANSWER_AT, 11);
  const shake = answerMode ? Math.sin((frame - ANSWER_AT) * 1.9) * Math.max(0, 8 - (frame - ANSWER_AT) * 0.4) : 0;
  const pulse = 1 + Math.sin(frame / 4) * 0.025;

  return (
    <AbsoluteFill>
      <Audio src={staticFile("promo/playalong-grid-cell.wav")} />
      <Ground accent={COLORS.pink}>
        <Safe>
          <BrandLine mode="VERVEGRID" right="ONE SQUARE" accent={COLORS.pink} />

          <div style={{ position: "absolute", top: 105, left: 0, right: 0, textAlign: "center" }}>
            <Prompt size={66}>NAME ONE PLAYER.</Prompt>
            <div style={{ marginTop: 12, fontFamily: FONTS.mono, fontSize: 21, letterSpacing: 2.5, opacity: 0.62 }}>WHO PLAYED FOR BOTH?</div>
          </div>

          <div style={{ position: "absolute", top: 300, left: 0, right: 0, transform: `scale(${0.83 + pop * 0.17})` }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "145px repeat(3, 1fr)",
                gridTemplateRows: "115px repeat(3, 150px)",
                gap: 5,
                padding: 5,
                background: COLORS.ink,
                border: `5px solid ${COLORS.ink}`,
                borderRadius: 21,
                boxShadow: neoShadow(14),
                overflow: "hidden",
              }}
            >
              <div style={{ background: COLORS.ink, color: COLORS.yellow, display: "grid", placeItems: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: 42 }}>▦</div>
              {FACTS.grid.cols.map((c, ci) => (
                <div key={c} style={{ background: ci === target.col ? COLORS.pink : COLORS.card, display: "grid", placeItems: "center", textAlign: "center", padding: 7, fontFamily: FONTS.head, fontWeight: 700, fontSize: 20, lineHeight: 0.95 }}>{short(c)}</div>
              ))}
              {FACTS.grid.rows.map((r, ri) => (
                <React.Fragment key={r}>
                  <div style={{ background: ri === target.row ? COLORS.pink : COLORS.card, display: "grid", placeItems: "center", textAlign: "center", padding: 8, fontFamily: FONTS.head, fontWeight: 700, fontSize: r.length > 12 ? 18 : 22, lineHeight: 0.95 }}>{short(r)}</div>
                  {FACTS.grid.cols.map((_, ci) => {
                    const on = ri === target.row && ci === target.col;
                    return (
                      <div
                        key={ci}
                        style={{
                          position: "relative",
                          background: on ? COLORS.lime : COLORS.cream,
                          display: "grid",
                          placeItems: "center",
                          transform: on ? `translate(${shake}px, 0) scale(${pulse})` : undefined,
                          zIndex: on ? 2 : 1,
                          boxShadow: on ? `inset 0 0 0 7px ${COLORS.ink}` : undefined,
                        }}
                      >
                        {on ? (
                          <div style={{ width: 74, height: 74, border: `5px dashed ${COLORS.ink}`, borderRadius: 15, display: "grid", placeItems: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: 45 }}>?</div>
                        ) : (
                          <div style={{ width: 50, height: 50, border: `4px dashed hsl(0 0% 7% / .25)`, borderRadius: 11 }} />
                        )}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>

          <div style={{ position: "absolute", left: 78, right: 78, bottom: 105 }}>
            {!answerMode ? (
              <Countdown frame={frame} end={ANSWER_AT} color={COLORS.pink} label="NO GOOGLE" />
            ) : (
              <div style={{ opacity: ask, transform: `translateY(${(1 - ask) * 24}px) scale(${0.9 + ask * 0.1})`, textAlign: "center" }}>
                <div style={{ display: "inline-block", background: COLORS.ink, color: COLORS.cream, padding: "18px 26px", border: `5px solid ${COLORS.ink}`, borderRadius: 12, boxShadow: neoShadow(8), fontFamily: FONTS.head, fontWeight: 700, fontSize: 55, lineHeight: 1 }}>DROP ONE NAME ↓</div>
                <div style={{ marginTop: 18, fontFamily: FONTS.mono, fontSize: 18, letterSpacing: 2, opacity: 0.62 }}>NO REVEAL. THE COMMENTS FINISH THIS.</div>
              </div>
            )}
          </div>
        </Safe>
      </Ground>
    </AbsoluteFill>
  );
};
