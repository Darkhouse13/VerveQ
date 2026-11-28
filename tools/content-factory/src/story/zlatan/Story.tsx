// STORY · ZLATAN — one career told as eleven dated chapters, and the whole
// story is visible at frame 0: the year rail across the top (1999 → 2023),
// the chapter card in the middle, and the scoreboard pinned at the bottom —
// LEAGUE TITLES climbing, CHAMPIONS LEAGUE stuck on zero — which is the
// argument the closer asks. The voice reads only what the fact gate passed
// (story/zlatan-facts.mjs → facts.json); its own word timestamps drive the
// burned subtitle so the piece reads muted.
//
// Standing laws honoured: no crests, no likenesses, brand type only; safe
// zone + centered stage (lab kit); motion at frame 0, no intro card; the
// brand bug pinned top-left; one ask on the payoff frame, never a pitch.
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Bottom, COLORS, FONTS, Ground, Middle, Stage, Stripes, Topline, neoShadow, shake, spr } from "../../lab/kit";
import GRID from "../grid.json";
import FACTS from "./facts.json";
import { hasVo, vo } from "../vo";

const G = GRID.zlatan;
const FPS = GRID.fps;
const C = FACTS.chapters;
const N = C.length;
const PAY_AT = N * G.chapter;
const CLOSER_AT = PAY_AT + G.payoff;
export const ZLATAN_TOTAL = CLOSER_AT + G.closer;

type Chapter = (typeof C)[number];

// a chapter's accent: the country's colour family, kept inside the brand set
const ACCENT: Record<string, string> = { SWE: COLORS.yellow, NED: COLORS.orange, ITA: COLORS.green, ESP: COLORS.red, FRA: COLORS.blue, ENG: COLORS.pink, USA: COLORS.lime };
const accentOf = (c: Chapter) => (c.country ? ACCENT[c.country] ?? COLORS.lime : COLORS.cream);

// ---- the burned subtitle: the VO line, word by word, from its own timestamps
const Subtitle: React.FC<{ cueKey: string; frame: number; light?: boolean }> = ({ cueKey, frame, light }) => {
  const line = vo(cueKey);
  if (!line) return null;
  const t = frame / FPS;
  const ws = line.words ?? [];
  const spokenUpTo = ws.filter((w) => w.t0 <= t).length;
  const words = ws.length > 0 ? ws.map((w) => w.word) : line.text.split(/\s+/);
  const inFrac = interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  return (
    <div style={{ opacity: inFrac, fontFamily: FONTS.body, fontWeight: 700, fontSize: 40, lineHeight: 1.2, textAlign: "center", color: light ? COLORS.ink : COLORS.cream, textShadow: light ? "none" : `0 3px 0 ${COLORS.ink}`, padding: "0 12px" }}>
      {words.map((w, i) => (
        <span key={i} style={{ opacity: ws.length > 0 ? (i < spokenUpTo ? 1 : 0.38) : 1, marginRight: 11, display: "inline-block" }}>
          {w}
        </span>
      ))}
    </div>
  );
};

// ---- the year rail: the whole story at frame 0. Done chips fill, the
// current chip pulses, the future is dim — a viewer at any exit point can see
// how much is left (the retention promise, spec #1 + #26).
const Rail: React.FC<{ current: number; frame: number }> = ({ current, frame }) => (
  <div style={{ display: "flex", gap: 6 }}>
    {C.map((c, i) => {
      const done = i < current;
      const cur = i === current;
      const pulse = cur ? 1 + 0.08 * Math.sin(frame / 3) : 1;
      return (
        <div key={c.key} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          <div style={{ width: "100%", height: 14, borderRadius: 7, background: done ? COLORS.lime : cur ? COLORS.cream : "hsl(30 100% 97% / .18)", border: `2px solid ${done || cur ? COLORS.ink : "transparent"}`, transform: `scaleY(${pulse})` }} />
          <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 20, letterSpacing: 0, color: done ? COLORS.lime : cur ? COLORS.cream : "hsl(30 100% 97% / .35)" }}>{String(c.year).slice(2)}</div>
        </div>
      );
    })}
  </div>
);

// ---- the scoreboard: LEAGUE TITLES (climbing) · CHAMPIONS LEAGUE (0)
const Counter: React.FC<{ label: string; value: number; hot: boolean; struck?: boolean; color: string }> = ({ label, value, hot, struck, color }) => {
  const frame = useCurrentFrame();
  const bump = hot ? 1 + 0.06 * Math.max(0, Math.sin(frame / 2)) : 1;
  return (
    <div style={{ flex: 1, background: COLORS.cream, color: COLORS.ink, border: `5px solid ${COLORS.ink}`, borderRadius: 18, boxShadow: neoShadow(7), padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 21, letterSpacing: 3, opacity: 0.7, lineHeight: 1.1 }}>{label}</div>
      <div style={{ position: "relative", fontFamily: FONTS.head, fontWeight: 700, fontSize: 64, letterSpacing: -2, lineHeight: 1, color, transform: `scale(${bump})`, fontVariantNumeric: "tabular-nums" }}>
        {String(value).padStart(2, "0")}
        {struck && <div style={{ position: "absolute", left: -6, right: -6, top: "48%", height: 8, background: COLORS.red, transform: "rotate(-12deg)", borderRadius: 4 }} />}
      </div>
    </div>
  );
};

const Scoreboard: React.FC<{ titles: number; struck?: boolean; hot: boolean }> = ({ titles, struck, hot }) => (
  <div style={{ display: "flex", gap: 14 }}>
    <Counter label={"LEAGUE\nTITLES"} value={titles} hot={hot} struck={struck} color={COLORS.ink} />
    <Counter label={"CHAMPIONS\nLEAGUE"} value={FACTS.totals.championsLeague} hot={false} color={COLORS.red} />
  </div>
);

// ---- one chapter
const ChapterScene: React.FC<{ i: number }> = ({ i }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const c = C[i];
  const cold = i === 0;
  const accent = accentOf(c);
  const land = cold ? 1 : spr(frame, fps, G.cardAt, 11, 14);
  const sh = cold ? { x: 0, y: 0 } : shake(frame, G.cardAt, 7, 8);
  const head = spr(frame, fps, cold ? 4 : G.headAt, 10, 14);
  const chip = spr(frame, fps, cold ? 16 : G.chipAt, 10, 14);
  const idle = Math.sin(frame / 9) * 3;
  const progress = interpolate(frame, [0, G.chapter], [0, 1], { extrapolateRight: "clamp" });

  // the scoreboard beat: titles land one by one from counterAt; Juventus
  // climbs to the peak then the strike lands and it falls back
  const before = c.titlesAfter - c.titles;
  let shown = before;
  let struck = false;
  const gained = c.titles + c.revoked;
  if (frame >= G.counterAt) shown = before + Math.min(gained, Math.floor((frame - G.counterAt) / 6) + 1);
  // the strike: the peak (04) is crossed out for a beat, THEN the counter
  // falls back to what stands (02) — the viewer sees what was taken away
  if (c.revoked > 0 && frame >= G.strikeAt) {
    struck = frame < G.strikeAt + 26;
    shown = struck ? c.titlesPeak : c.titlesAfter;
  }
  const hot = frame >= G.counterAt && frame < G.counterAt + gained * 6 + 10;
  const strikeShake = c.revoked > 0 ? shake(frame, G.strikeAt, 9, 10) : { x: 0, y: 0 };

  const isRetire = c.key === "retire";
  const cardBg = isRetire ? COLORS.ink : accent;
  const cardFg = isRetire ? COLORS.cream : accent === COLORS.yellow || accent === COLORS.lime || accent === COLORS.orange ? COLORS.ink : COLORS.white;

  return (
    <AbsoluteFill>
      <Ground color={COLORS.ink}>
        <Stripes frame={i * G.chapter + frame} color={accent} ground={COLORS.ink} opacity={0.05} />
      </Ground>
      <Stage>
        <Topline right={`${String(c.n).padStart(2, "0")} / ${N}`} accent={COLORS.lime} />
        <div style={{ marginTop: 16 }}>
          <Rail current={i} frame={frame} />
        </div>
        {/* chapter clock */}
        <div style={{ marginTop: 14, height: 6, borderRadius: 3, background: "hsl(30 100% 97% / .14)", overflow: "hidden" }}>
          <div style={{ width: `${progress * 100}%`, height: "100%", background: accent }} />
        </div>

        <Middle top={190} bottom={250}>
          <div style={{ transform: `translate(${sh.x + strikeShake.x}px, ${(1 - land) * 70 + sh.y + strikeShake.y + idle}px) scale(${0.92 + 0.08 * land})`, opacity: Math.min(1, land * 2) }}>
            {/* year + club */}
            <div style={{ display: "flex", alignItems: "baseline", gap: 18 }}>
              <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 58, letterSpacing: -1, color: COLORS.cream, fontVariantNumeric: "tabular-nums" }}>{c.year}</div>
              {c.country && <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 4, color: "hsl(30 100% 97% / .6)" }}>{c.country}</div>}
            </div>
            <div style={{ marginTop: 6, background: cardBg, color: cardFg, border: `6px solid ${isRetire ? COLORS.cream : COLORS.ink}`, borderRadius: 24, boxShadow: neoShadow(10), padding: "26px 30px 28px" }}>
              <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: c.club.length > 9 ? 84 : 104, lineHeight: 0.9, letterSpacing: -5, textShadow: isRetire ? "none" : `6px 6px 0 ${COLORS.ink}` }}>{c.club}</div>
              <div style={{ marginTop: 22, transform: `translateY(${(1 - head) * 20}px)`, opacity: Math.min(1, head * 2), fontFamily: FONTS.head, fontWeight: 700, fontSize: c.head.length > 22 ? 40 : 50, lineHeight: 1.02, letterSpacing: -1.5 }}>{c.head}</div>
              <div style={{ marginTop: 18, transform: `scale(${0.7 + 0.3 * chip})`, transformOrigin: "left center", opacity: Math.min(1, chip * 2) }}>
                <div style={{ display: "inline-block", background: isRetire ? COLORS.cream : COLORS.ink, color: isRetire ? COLORS.ink : COLORS.cream, borderRadius: 12, padding: "8px 16px", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 21, letterSpacing: 2, maxWidth: 860, lineHeight: 1.25 }}>{c.chip}</div>
              </div>
            </div>
          </div>
        </Middle>

        <Bottom>
          <div style={{ minHeight: 120, display: "flex", alignItems: "flex-end", justifyContent: "center", marginBottom: 22 }}>
            <Subtitle cueKey={`ch-${c.key}`} frame={frame} />
          </div>
          <Scoreboard titles={shown} struck={struck} hot={hot} />
        </Bottom>
      </Stage>
      {!cold && <div style={{ position: "absolute", inset: 0, background: accent, opacity: interpolate(frame, [0, 5], [0.26, 0], { extrapolateRight: "clamp" }), pointerEvents: "none" }} />}
    </AbsoluteFill>
  );
};

// ---- the payoff: the three numbers, then the question. Never a resolution.
const Payoff: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const T = FACTS.totals;
  const flash = interpolate(frame, [0, 6], [1, 0], { extrapolateRight: "clamp" });
  const a = spr(frame, fps, 0, 9, 14);
  const b = spr(frame, fps, 10, 9, 14);
  const c = spr(frame, fps, 22, 9, 14);
  const qAt = G.payoffCues[1]?.at ?? 105;
  const q = spr(frame, fps, qAt, 9, 16);
  const qsh = shake(frame, qAt, 8, 9);
  const cue = frame < qAt ? "pay-a" : "pay-b";
  const Row: React.FC<{ n: string; label: string; p: number; color?: string }> = ({ n, label, p, color = COLORS.ink }) => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 18, transform: `translateX(${(1 - p) * -60}px)`, opacity: Math.min(1, p * 2), background: COLORS.cream, color: COLORS.ink, border: `5px solid ${COLORS.ink}`, borderRadius: 18, boxShadow: neoShadow(7), padding: "12px 26px" }}>
      <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 26, letterSpacing: 4, opacity: 0.75 }}>{label}</div>
      <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 84, letterSpacing: -3, lineHeight: 1, color, fontVariantNumeric: "tabular-nums" }}>{n}</div>
    </div>
  );
  return (
    <AbsoluteFill>
      <Ground color={COLORS.ink}>
        <Stripes frame={PAY_AT + frame} color={COLORS.lime} ground={COLORS.ink} opacity={0.06} />
      </Ground>
      <div style={{ position: "absolute", inset: 0, background: COLORS.lime, opacity: flash * 0.85 }} />
      <Stage>
        <Topline right="THE RECEIPT" accent={COLORS.lime} />
        <div style={{ marginTop: 16 }}>
          <Rail current={N} frame={frame} />
        </div>
        <Middle top={120} bottom={200}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Row n={String(T.titles)} label="LEAGUE TITLES" p={a} />
            <Row n={String(T.countries.length)} label="COUNTRIES" p={b} />
            <Row n={String(T.championsLeague)} label="CHAMPIONS LEAGUE" p={c} color={COLORS.red} />
          </div>
          {frame >= qAt && (
            <div style={{ marginTop: 34, transform: `translate(${qsh.x}px, ${qsh.y + (1 - q) * 30}px) scale(${0.85 + 0.15 * q})`, opacity: Math.min(1, q * 2), textAlign: "center" }}>
              <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 62, lineHeight: 0.98, letterSpacing: -2.5, color: COLORS.cream }}>BEST PLAYER NEVER TO WIN IT?</div>
              <div style={{ marginTop: 14, fontFamily: FONTS.head, fontWeight: 700, fontSize: 62, lineHeight: 0.98, letterSpacing: -2.5, color: COLORS.lime }}>OR THE REASON HE NEVER DID?</div>
            </div>
          )}
        </Middle>
        <Bottom>
          <div style={{ minHeight: 120, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
            <Subtitle cueKey={cue} frame={frame - (cue === "pay-b" ? qAt : 0)} />
          </div>
        </Bottom>
      </Stage>
    </AbsoluteFill>
  );
};

// ---- the closer: the ask, then the brand. Not a pitch.
const Closer: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const flash = interpolate(frame, [0, 6], [1, 0], { extrapolateRight: "clamp" });
  const a = spr(frame, fps, 1, 9, 14);
  const b = spr(frame, fps, 12, 9, 14);
  const c = spr(frame, fps, 26, 10, 14);
  const pulse = 1 + 0.03 * Math.sin(frame / 2.6);
  return (
    <>
      <Ground color={COLORS.ink}>
        <Stripes frame={CLOSER_AT + frame} color={COLORS.lime} ground={COLORS.ink} opacity={0.06} />
      </Ground>
      <div style={{ position: "absolute", inset: 0, background: COLORS.lime, opacity: flash * 0.9 }} />
      <Stage>
        <Middle>
          <div style={{ textAlign: "center" }}>
            <div style={{ transform: `scale(${0.7 + 0.3 * a})`, opacity: Math.min(1, a * 2), fontFamily: FONTS.head, fontWeight: 700, fontSize: 104, lineHeight: 0.9, letterSpacing: -5, color: COLORS.cream }}>PICK A SIDE.</div>
            <div style={{ marginTop: 34, transform: `scale(${(0.7 + 0.3 * b) * pulse})`, opacity: Math.min(1, b * 2) }}>
              <div style={{ display: "inline-block", background: COLORS.lime, color: COLORS.ink, border: `6px solid ${COLORS.ink}`, borderRadius: 18, boxShadow: neoShadow(10), padding: "22px 44px", fontFamily: FONTS.head, fontWeight: 700, fontSize: 64, letterSpacing: -1 }}>COMMENTS.</div>
            </div>
            <div style={{ marginTop: 40, opacity: Math.min(1, c * 2), transform: `translateY(${(1 - c) * 20}px)`, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 26, letterSpacing: 3, color: "hsl(30 100% 97% / .72)" }}>IF HE'S THE REASON, NAME THE SEASON</div>
          </div>
        </Middle>
        <Bottom>
          <div style={{ textAlign: "center", opacity: Math.min(1, c * 2), fontFamily: FONTS.mono, fontWeight: 700, fontSize: 30, letterSpacing: 5, color: COLORS.cream }}>VERVEQ.COM</div>
        </Bottom>
      </Stage>
    </>
  );
};

export const Zlatan: React.FC = () => {
  const cues: { key: string; at: number }[] = [
    ...C.map((c, i) => ({ key: `ch-${c.key}`, at: i * G.chapter + (i === 0 ? 2 : G.cardAt) })),
    ...G.payoffCues.map((p) => ({ key: p.key, at: PAY_AT + p.at })),
  ];
  return (
    <AbsoluteFill style={{ background: COLORS.ink }}>
      <Audio src={staticFile("promo/story-zlatan.wav")} />
      {hasVo
        ? cues.map((c) => {
            const line = vo(c.key);
            if (!line) return null;
            return (
              <Sequence key={c.key} from={c.at} durationInFrames={Math.ceil(line.dur * FPS) + 8} layout="none">
                <Audio src={staticFile(`promo/vo-story/${c.key}.mp3`)} />
              </Sequence>
            );
          })
        : null}
      {C.map((_, i) => (
        <Sequence key={i} from={i * G.chapter} durationInFrames={G.chapter} premountFor={FPS}>
          <ChapterScene i={i} />
        </Sequence>
      ))}
      <Sequence from={PAY_AT} durationInFrames={G.payoff} premountFor={FPS}>
        <Payoff />
      </Sequence>
      <Sequence from={CLOSER_AT} durationInFrames={G.closer} premountFor={FPS}>
        <Closer />
      </Sequence>
    </AbsoluteFill>
  );
};
