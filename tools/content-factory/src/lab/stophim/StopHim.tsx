// STOP ON HIM — 8.0s seamless loop. A 3×3 board of star names; a highlight
// hops cell to cell every 4 frames and sits on the target for only 3 of its
// 60 hops. Pause / screenshot when it's on him. Every frame is a finished
// still (hard cuts, nothing time-varying except on a 240-frame period), so
// frame 239 → frame 0 is just another hop.
import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from "remotion";
import { Bottom, COLORS, FONTS, Ground, PlayLine, Stage, Topline, neoShadow } from "../kit";
import FACTS from "./facts.json";

export const STOPHIM_TOTAL = FACTS.total; // 240
const fit = (s: string) => Math.min(54, Math.floor(270 / (s.length * 0.62)));

export const StopHim: React.FC = () => {
  const frame = useCurrentFrame();
  const hop = Math.floor(frame / FACTS.hop) % FACTS.path.length;
  const on = FACTS.path[hop];
  const onTarget = FACTS.cells[on] === FACTS.target;
  const pulse = 1 + 0.04 * Math.sin((frame / STOPHIM_TOTAL) * Math.PI * 2 * 8);
  return (
    <AbsoluteFill>
      <Ground color={COLORS.ink} />
      <Audio src={staticFile("promo/lab-stophim.wav")} />
      <Stage>
        <Topline right="SCREENSHOT IT" />
        <div style={{ position: "absolute", top: 90, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 30, letterSpacing: 6, color: "hsl(30 100% 97% / .7)" }}>PAUSE WHEN IT'S ON</div>
          <div style={{ marginTop: 14, display: "inline-block", transform: `scale(${pulse})`, background: COLORS.yellow, color: COLORS.ink, border: `6px solid ${COLORS.ink}`, borderRadius: 20, boxShadow: neoShadow(10), padding: "14px 44px", fontFamily: FONTS.head, fontWeight: 700, fontSize: 104, letterSpacing: -4 }}>
            {FACTS.target}
          </div>
        </div>
        <div style={{ position: "absolute", top: 400, left: 0, right: 0, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gridAutoRows: "200px", gap: 18 }}>
          {FACTS.cells.map((name, i) => {
            const lit = i === on;
            const tgt = name === FACTS.target;
            return (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 18,
                  border: `5px solid ${COLORS.ink}`,
                  background: lit ? (tgt ? COLORS.yellow : COLORS.blue) : COLORS.cream,
                  boxShadow: lit ? `0 0 0 8px ${COLORS.cream}` : neoShadow(7),
                  fontFamily: FONTS.head,
                  fontWeight: 700,
                  fontSize: fit(name),
                  letterSpacing: -1,
                  color: lit && !tgt ? COLORS.white : COLORS.ink,
                }}
              >
                {name}
              </div>
            );
          })}
        </div>
        <div style={{ position: "absolute", top: 1080, left: 0, right: 0, textAlign: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: 46, color: onTarget ? COLORS.yellow : "hsl(30 100% 97% / .85)" }}>
          {onTarget ? "GOT HIM? YOU'RE ELITE." : "STOP IT ON HIM 🎯"}
        </div>
        <Bottom>
          <PlayLine url="VERVEQ.COM" />
        </Bottom>
      </Stage>
    </AbsoluteFill>
  );
};
