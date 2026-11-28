// THE BOARD SAYS — call the price. Eight famous names, one live board price
// each (slate/price-facts.mjs). Frame 0 is round one already running: the
// name is up, the dial's cursor is sweeping the 4.0 → 13.0 scale, the clock
// is draining. 3.5s to call it, then the board's number slams onto the dial.
// The rail along the bottom keeps every revealed price on screen, so the
// whole board the viewer is arguing with is visible at any exit point. The
// reel resolves every price; the ask is the one thing the board cannot
// answer — which price is wrong.
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Bottom, COLORS, Closer, FONTS, Ground, Middle, Pips, Stage, Stripes, TimerBar, Topline, WKND, neoShadow, shake, spr } from "../kit";
import GRID from "../grid.json";
import FACTS from "./facts.json";

const G = GRID.price;
const FPS = GRID.fps;
const R = FACTS.rounds;
const N = R.length;
export const PRICE_TOTAL = N * G.round + G.closer;

const money = (x: number) => x.toFixed(1);
const DIAL_W = 952;
const PAD = 40;
const xOf = (price: number) => PAD + ((price - FACTS.floor) / (FACTS.ceiling - FACTS.floor)) * (DIAL_W - PAD * 2);

const Round: React.FC<{ i: number }> = ({ i }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const r = R[i];
  const cold = i === 0;
  const revealed = frame >= G.revealAt;
  const callFrac = 1 - interpolate(frame, [cold ? 0 : G.callFrom, G.callTo], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const heat = frame >= G.callTo - 30 && !revealed;
  const land = cold ? 1 : spr(frame, fps, 0, 10, 14);
  const rv = spr(frame, fps, G.revealAt, 8, 14);
  const rsh = shake(frame, G.revealAt, 12, 10);
  const tag = spr(frame, fps, G.revealAt + 10, 9, 14);
  // the cursor sweeps the whole scale while the call is open, then snaps
  const sweep = FACTS.floor + (FACTS.ceiling - FACTS.floor) * (0.5 + 0.5 * Math.sin(frame / 7 + i));
  const cursorPrice = revealed ? sweep + (r.price - sweep) * Math.min(1, rv) : sweep;
  const accent = r.tag ? COLORS.pink : WKND.lime;
  const rail = R.slice(0, revealed ? i + 1 : i);
  return (
    <AbsoluteFill>
      <Ground color={WKND.ink}>
        <Stripes frame={i * G.round + frame} color={accent} ground={WKND.ink} opacity={0.06} />
      </Ground>
      <Stage>
        <Topline mode="THE WEEKEND" accent={WKND.lime} right={`${i + 1} / ${N}`} />
        <div style={{ marginTop: 18 }}>
          <Pips n={N} done={revealed ? i + 1 : i} current={revealed ? -1 : i} color={WKND.lime} />
        </div>
        <Middle top={104} bottom={150}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
            <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 74, lineHeight: 0.9, letterSpacing: -3, color: WKND.cream }}>{revealed ? "THE BOARD SAYS" : "CALL THE PRICE."}</div>
            <div style={{ textAlign: "right", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 19, letterSpacing: 2.5, color: "hsl(30 100% 97% / .7)", lineHeight: 1.45 }}>
              BOARD RUNS
              <br />
              {money(FACTS.floor)} → {money(FACTS.ceiling)}
            </div>
          </div>

          {/* the name card */}
          <div style={{ marginTop: 26, transform: `translate(${rsh.x * 0.3}px, ${(1 - land) * 40 + rsh.y * 0.3}px) scale(${0.92 + 0.08 * land})`, opacity: Math.min(1, land * 2) }}>
            <div style={{ background: WKND.card, border: `5px solid ${COLORS.ink}`, borderRadius: 22, boxShadow: `10px 10px 0 #000`, padding: "26px 30px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10 }}>
                  <span style={{ background: WKND.lime, color: COLORS.ink, border: `3px solid ${COLORS.ink}`, borderRadius: 8, padding: "5px 12px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 18, letterSpacing: 2 }}>{r.chip}</span>
                  <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 18, letterSpacing: 2, color: "hsl(30 100% 97% / .6)" }}>{r.position}</span>
                </div>
                <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: r.show.length > 8 ? 82 : 96, lineHeight: 0.9, letterSpacing: -4, color: WKND.cream }}>{r.show}</div>
              </div>
              <div style={{ width: 200, height: 130, borderRadius: 16, border: `4px ${revealed ? "solid" : "dashed"} ${revealed ? COLORS.ink : "hsl(30 100% 97% / .4)"}`, background: revealed ? accent : "transparent", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: revealed ? 70 : 60, letterSpacing: -3, color: revealed ? COLORS.ink : "hsl(30 100% 97% / .5)", transform: `scale(${revealed ? 0.5 + 0.5 * Math.min(1, rv) : 1 + 0.03 * Math.sin(frame / 4)}) rotate(${revealed ? -3 * (1 - Math.min(1, rv)) : 0}deg)`, boxShadow: revealed ? `8px 8px 0 #000` : undefined, fontVariantNumeric: "tabular-nums" }}>
                {revealed ? money(r.price) : "?"}
              </div>
            </div>
          </div>

          {/* the dial */}
          <div style={{ marginTop: 34, position: "relative", height: 150 }}>
            <div style={{ position: "absolute", left: 0, right: 0, top: 70, height: 20, borderRadius: 10, background: "hsl(0 0% 100% / .12)", border: `4px solid ${WKND.border}` }}>
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${((cursorPrice - FACTS.floor) / (FACTS.ceiling - FACTS.floor)) * 100}%`, background: revealed ? accent : "hsl(30 100% 97% / .35)", borderRadius: 10 }} />
            </div>
            {Array.from({ length: 10 }, (_, k) => FACTS.floor + k).map((p) => (
              <div key={p} style={{ position: "absolute", left: xOf(p) - 20, top: 100, width: 40, textAlign: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 17, letterSpacing: 1, color: "hsl(30 100% 97% / .55)" }}>
                {p}
              </div>
            ))}
            <div style={{ position: "absolute", left: xOf(cursorPrice) - 34, top: 22, width: 68, height: 68, borderRadius: 34, background: revealed ? accent : WKND.cream, color: COLORS.ink, border: `5px solid ${COLORS.ink}`, boxShadow: `6px 6px 0 #000`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.head, fontWeight: 700, fontSize: revealed ? 24 : 34, transform: `translate(${rsh.x}px, ${rsh.y}px) scale(${revealed ? 1 + 0.15 * (1 - Math.min(1, rv)) : 1})`, fontVariantNumeric: "tabular-nums" }}>
              {revealed ? money(r.price) : "?"}
            </div>
            {revealed && r.tag && (
              <div style={{ position: "absolute", left: r.price > 8.5 ? "auto" : xOf(r.price) + 44, right: r.price > 8.5 ? DIAL_W - xOf(r.price) + 44 : "auto", top: 26, transform: `scale(${0.5 + 0.5 * tag}) rotate(${-4 * (1 - tag)}deg)`, opacity: Math.min(1, tag * 2) }}>
                <div style={{ background: COLORS.pink, color: COLORS.white, border: `4px solid ${COLORS.ink}`, borderRadius: 12, padding: "10px 18px", fontFamily: FONTS.head, fontWeight: 700, fontSize: 30, letterSpacing: 0, boxShadow: neoShadow(6), whiteSpace: "nowrap" }}>{r.tag}</div>
              </div>
            )}
          </div>

          <div style={{ marginTop: 8, minHeight: 70, display: "flex", alignItems: "center" }}>
            {!revealed ? (
              <div style={{ width: "100%", transform: `scale(${heat ? 1 + 0.015 * Math.sin(frame * 1.3) : 1})` }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 19, letterSpacing: 3, color: WKND.cream }}>
                  <span>LOCK A NUMBER</span>
                  <span>{Math.max(0, Math.ceil((G.callTo - frame) / FPS))}</span>
                </div>
                <TimerBar frac={callFrac} color={callFrac < 0.3 ? COLORS.red : WKND.lime} track="hsl(0 0% 100% / .12)" border={WKND.border} height={22} />
              </div>
            ) : (
              <div style={{ width: "100%", textAlign: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: "hsl(30 100% 97% / .7)" }}>
                {r.tag === "THE FLOOR" ? "NOBODY ON THE BOARD IS CHEAPER." : r.tag === "THE CEILING" ? `${FACTS.ceilingHolders} MEN SHARE THE TOP PRICE.` : "WITHIN 0.5? THAT'S A HIT."}
              </div>
            )}
          </div>
        </Middle>
        <Bottom>
          {/* the rail: every revealed price stays on screen */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, minHeight: 116, alignContent: "flex-end" }}>
            {rail.map((x, k) => {
              const fresh = k === i;
              const l = fresh ? spr(frame, fps, G.revealAt + 6, 10, 14) : 1;
              return (
                <div key={x.n} style={{ background: fresh ? accent : WKND.card, color: fresh ? COLORS.ink : WKND.cream, border: `3px solid ${fresh ? COLORS.ink : WKND.border}`, borderRadius: 10, padding: "8px 12px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 19, letterSpacing: 1, transform: `scale(${0.7 + 0.3 * l})`, opacity: Math.min(1, l * 2), whiteSpace: "nowrap" }}>
                  {x.show} <span style={{ opacity: 0.75 }}>{money(x.price)}</span>
                </div>
              );
            })}
          </div>
        </Bottom>
      </Stage>
      {!cold && <div style={{ position: "absolute", inset: 0, background: WKND.lime, opacity: interpolate(frame, [0, 4], [0.22, 0], { extrapolateRight: "clamp" }), pointerEvents: "none" }} />}
    </AbsoluteFill>
  );
};

export const PriceCheck: React.FC = () => (
  <AbsoluteFill style={{ background: WKND.ink }}>
    <Audio src={staticFile("promo/slate-price.wav")} />
    {R.map((_, i) => (
      <Sequence key={i} from={i * G.round} durationInFrames={G.round} premountFor={FPS}>
        <Round i={i} />
      </Sequence>
    ))}
    <Sequence from={N * G.round} durationInFrames={G.closer} premountFor={FPS}>
      <Closer line1="WHICH PRICE IS WRONG?" line2="NAME HIM. COMMENTS." sub="THE BOARD SET THEM. YOU ARGUE THEM." accent={WKND.lime} ground={WKND.ink} brand="VERVEQ.COM/WEEKEND · FREE" />
    </Sequence>
  </AbsoluteFill>
);
