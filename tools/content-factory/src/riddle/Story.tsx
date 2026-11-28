// WHO AM I? v3 — a football story told over a real globe. The camera flies the player's life city to city (the arc
// draws ahead of it), the type layer is editorial (Instrument Serif for the story's lines, the brand grotesk/mono for
// data), captions are phrase-level from Chris's own timings, and the name is the last thing said. Motion follows
// Lasseter's timing rules, applied with restraint: every move eases in and out, entrances overshoot a hair and settle,
// type leads and the camera follows (overlap), one idea on screen at a time (staging), nothing moves linearly.
import React, { useMemo } from "react";
import { AbsoluteFill, Audio, interpolate, Easing, staticFile, useCurrentFrame, useVideoConfig, random } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { loadFont as loadSerif } from "@remotion/google-fonts/InstrumentSerif";
import { COLORS, FONTS } from "../promo/kit";
import { Globe3D, Leg, Patch } from "./Globe3D";
import { arcAngle, cameraAt, City, makeCamera, project, Shot } from "./globe";

const SERIF = loadSerif("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] }).fontFamily;
const SERIF_I = loadSerif("italic", { weights: ["400"], subsets: ["latin", "latin-ext"] }).fontFamily;

type At = { city: string; lat: number; lon: number; label?: string; alt?: number };
type Card =
  | { kind: "line"; text: string }
  | { kind: "stat"; value: string; unit: string; text: string }
  | { kind: "score"; home: string; away: string; hs: string; as: string; minute: string; note: string };
type Segment = { say: string; scene: { at?: At; card?: Card; rewind?: boolean; reveal?: boolean } };
export type StoryData = { slug: string; name: string; hookText: string; segments: Segment[] };
export type StoryVo = { dur: number; words: { word: string; t0: number; t1: number }[]; segStarts: number[]; phrases: { text: string; t0: number; t1: number }[] };
export type StoryProps = { story: StoryData; vo: StoryVo; patches: Patch[] };

export const TAIL = 3.2; // after the name: the reveal holds, then the question
export const storyDuration = (vo: StoryVo, fps = 30) => Math.ceil((vo.dur + TAIL) * fps);

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const EIO = Easing.bezier(0.45, 0, 0.55, 1);
const OUT = Easing.bezier(0.16, 1, 0.3, 1); // fast out, long settle
const ease = (t: number, a: number, d: number, e = EIO) => interpolate(t, [a, a + d], [0, 1], { ...clamp, easing: e });
const BG = "#05070a";
const CREAM = "hsl(36 60% 95%)";
const LIME = COLORS.lime;

/** Build the flight plan from the scenes: arrive as the place is named, hold, fly on great circles. */
const plan = (story: StoryData, vo: StoryVo) => {
  const shots: Shot[] = [];
  const legs: Leg[] = [];
  const marks: { city: City; at: number; strong?: boolean }[] = [];
  const labels: { at: At; t0: number; t1: number }[] = [];
  let prev: { at: At; t: number } | null = null;
  const iRewind = story.segments.findIndex((g) => g.scene.rewind);
  const ats = story.segments.map((g, i) => ({ g, i })).filter((x) => x.g.scene.at);
  ats.forEach(({ g, i }, n) => {
    const at = g.scene.at!;
    const t0 = vo.segStarts[i];
    const alt = Math.max(0.11, at.alt ?? 0.11); // keep coastlines and country shapes in frame: the geography is the picture
    const rewound = i > iRewind; // the hook is a flash-forward: the journey only draws itself after the rewind
    if (!prev) {
      // the hook: already moving on frame 0, descending slowly toward the hook's place
      shots.push({ t: 0, lat: at.lat - 4, lon: at.lon - 6, alt: alt * 1.5, tilt: 0.35, lead: 2 });
      shots.push({ t: vo.segStarts[iRewind] - 0.2, lat: at.lat, lon: at.lon, alt, tilt: 0.45, lead: 1.5 });
    } else {
      const ang = arcAngle(prev.at, at);
      const fd = Math.min(2.8, Math.max(1.1, 0.9 + ang * 1.3));
      const arrive = g.scene.reveal ? t0 + 0.3 : t0 + 0.45;
      const last = shots[shots.length - 1];
      const depart = Math.max(last.t + 0.05, arrive - fd);
      // a hold is never static: the camera keeps pushing in and turning slowly until it leaves (Ken Burns, eased)
      shots.push({ ...last, t: depart, alt: last.alt * 0.8, heading: (last.heading ?? 0) + (n % 2 ? 0.14 : -0.14) });
      // every place gets its own angle: heading and tilt vary, so a career inside one county still moves
      shots.push({ t: arrive, lat: at.lat, lon: at.lon, alt, tilt: g.scene.reveal ? 0.25 : [0.55, 0.7, 0.45, 0.64, 0.5][n % 5], lead: 0.45, heading: g.scene.reveal ? 0 : [-0.32, 0.26, -0.12, 0.38, -0.24][n % 5] });
      const firstAfterRewind = ats.findIndex((x) => x.i > iRewind) === n;
      if (rewound && !firstAfterRewind && !g.scene.reveal && (prev.at.lat !== at.lat || prev.at.lon !== at.lon)) legs.push({ from: prev.at, to: at, at: depart + fd * 0.08, dur: fd * 0.8 });
    }
    if (rewound && !g.scene.reveal) {
      const arrived = shots[shots.length - 1].t;
      marks.push({ city: at, at: arrived - 0.1, strong: n === ats.length - 2 });
      labels.push({ at, t0: arrived - 0.05, t1: (vo.segStarts[i + 1] ?? vo.dur) - 0.1 });
    }
    prev = { at, t: t0 };
  });
  // the rewind: the first post-rewind place is where the camera goes during "Okay. Rewind." (handled by the shots)
  const end = vo.dur + TAIL;
  const lastShot = shots[shots.length - 1];
  shots.push({ ...lastShot, t: end, alt: lastShot.alt * 1.15, heading: (lastShot.heading ?? 0) + 0.12 });
  return { shots, legs, marks, labels };
};

/** A word-by-word hook: the whole sentence readable on frame 0 (most of the feed is muted), each word lit on its beat. */
const Hook: React.FC<{ t: number; text: string; vo: StoryVo; end: number }> = ({ t, text, vo, end }) => {
  const words = text.split(" ");
  const spoken = vo.words.filter((w) => w.t0 < end);
  const out = ease(t, end - 0.15, 0.45);
  return (
    <div style={{ position: "absolute", top: 300, left: 70, right: 70, opacity: 1 - out, transform: `translateY(${-out * 40}px)` }}>
      <div style={{ fontFamily: SERIF, fontSize: words.length > 16 ? 86 : 98, lineHeight: 1.04, color: CREAM, letterSpacing: -1, textShadow: "0 4px 30px rgba(0,0,0,.65)" }}>
        {words.map((w, i) => {
          // light words in step with the voice (proportional mapping: the on-screen line is a condensed version)
          const k = spoken.length ? Math.min(spoken.length - 1, Math.floor((i / words.length) * spoken.length)) : 0;
          const at = spoken[k]?.t0 ?? 0;
          const lit = ease(t, at - 0.05, 0.22);
          const isKey = /\d|kitchen|over\.|worst|Ballon|sent|last|kick|World/.test(w);
          return (
            <span key={i} style={{ opacity: 0.38 + 0.62 * lit, color: isKey && lit > 0.5 ? LIME : CREAM }}>
              {w}{" "}
            </span>
          );
        })}
      </div>
    </div>
  );
};

const Caption: React.FC<{ t: number; vo: StoryVo; hide: (t: number) => boolean }> = ({ t, vo, hide }) => {
  if (hide(t)) return null;
  const i = vo.phrases.findIndex((p, j) => t >= p.t0 - 0.08 && t < (vo.phrases[j + 1]?.t0 ?? p.t1 + 0.6) - 0.08);
  if (i < 0) return null;
  const p = vo.phrases[i];
  const k = ease(t, p.t0 - 0.08, 0.2, OUT);
  return (
    <div style={{ position: "absolute", left: 80, right: 80, top: 1430, textAlign: "center" }}>
      <span style={{ fontFamily: FONTS.head, fontWeight: 600, fontSize: 52, lineHeight: 1.12, color: CREAM, opacity: k, display: "inline-block", transform: `translateY(${(1 - k) * 14}px)`, textShadow: "0 3px 18px rgba(0,0,0,.85)" }}>
        {p.text.replace(/[“”]/g, "\"")}
      </span>
    </div>
  );
};

/** The story's line: serif, revealed through a rising mask, settling (slow in), leaving upward. */
const LineCard: React.FC<{ t: number; t0: number; t1: number; text: string }> = ({ t, t0, t1, text }) => {
  const k = ease(t, t0, 0.55, OUT);
  const out = ease(t, t1 - 0.3, 0.3);
  const quote = text.startsWith("“");
  return (
    <div style={{ position: "absolute", top: 330, left: 70, right: 70, opacity: 1 - out }}>
      <div style={{ overflow: "hidden", paddingBottom: 12 }}>
        <div style={{ fontFamily: quote ? SERIF_I : SERIF, fontSize: text.length > 30 ? 92 : 116, lineHeight: 1.02, color: CREAM, letterSpacing: -1, transform: `translateY(${(1 - k) * 110}%)`, textShadow: "0 4px 30px rgba(0,0,0,.6)" }}>{text}</div>
      </div>
      <div style={{ height: 3, width: `${ease(t, t0 + 0.25, 0.7, OUT) * 140}px`, background: LIME, marginTop: 14 }} />
    </div>
  );
};

const StatCard: React.FC<{ t: number; t0: number; t1: number; c: Extract<Card, { kind: "stat" }> }> = ({ t, t0, t1, c }) => {
  const k = ease(t, t0, 0.5, OUT);
  const out = ease(t, t1 - 0.3, 0.3);
  // count up the numeric part (anticipation: it starts slow, races, then eases into the figure)
  const m = c.value.match(/^([^\d]*)([\d.]+)(.*)$/);
  let shown = c.value;
  if (m && parseFloat(m[2]) >= 10) {
    const target = parseFloat(m[2]);
    const dec = (m[2].split(".")[1] ?? "").length;
    const v = target * ease(t, t0 + 0.05, 0.75, EIO);
    shown = `${m[1]}${v.toFixed(dec)}${m[3]}`;
  }
  return (
    <div style={{ position: "absolute", top: 320, left: 70, right: 70, opacity: k * (1 - out), transform: `translateY(${(1 - k) * 30 - out * 30}px)` }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 18 }}>
        <span style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 200, lineHeight: 0.9, color: LIME, letterSpacing: -6, fontVariantNumeric: "tabular-nums" }}>{shown}</span>
        {c.unit && <span style={{ fontFamily: FONTS.head, fontWeight: 600, fontSize: 56, color: CREAM, letterSpacing: 2 }}>{c.unit}</span>}
      </div>
      <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 28, letterSpacing: 5, color: CREAM, opacity: 0.85, marginTop: 14 }}>{c.text}</div>
    </div>
  );
};

/** A broadcast scoreboard: the football-native receipt. The scores tick in after the bar lands (overlap). */
const ScoreCard: React.FC<{ t: number; t0: number; t1: number; c: Extract<Card, { kind: "score" }> }> = ({ t, t0, t1, c }) => {
  const k = ease(t, t0, 0.5, OUT);
  const s = ease(t, t0 + 0.35, 0.35, OUT);
  const out = ease(t, t1 - 0.3, 0.3);
  const team = (name: string) => <span style={{ fontFamily: FONTS.head, fontWeight: 600, fontSize: 40, letterSpacing: 2, color: CREAM, flex: 1 }}>{name}</span>;
  const score = (v: string) => <span style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 64, color: CREAM, width: 64, textAlign: "center", opacity: s, display: "inline-block", transform: `translateY(${(1 - s) * 18}px)` }}>{v}</span>;
  return (
    <div style={{ position: "absolute", top: 330, left: 60, right: 60, opacity: k * (1 - out), transform: `translateX(${(1 - k) * -60}px)` }}>
      <div style={{ background: "rgba(8,10,12,.82)", border: "1.5px solid rgba(255,250,240,.16)", borderRadius: 18, padding: "22px 28px", backdropFilter: "blur(6px)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {team(c.home)}
          {score(c.hs)}
          <span style={{ width: 2, height: 46, background: "rgba(255,250,240,.25)" }} />
          {score(c.as)}
          <span style={{ flex: 1, textAlign: "right" }}>{team(c.away)}</span>
        </div>
      </div>
      <div style={{ display: "flex", gap: 14, marginTop: 14, alignItems: "center" }}>
        <span style={{ background: LIME, color: COLORS.ink, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 26, padding: "6px 14px", borderRadius: 8, letterSpacing: 2 }}>{c.minute}</span>
        <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 26, letterSpacing: 4, color: CREAM, opacity: 0.85 }}>{c.note}</span>
      </div>
    </div>
  );
};

/** A place label pinned to its marker by a leader line that draws out (follow-through: the text lands after the line). */
const PlaceLabel: React.FC<{ t: number; t0: number; t1: number; at: At; x: number; y: number; facing: boolean }> = ({ t, t0, t1, at, x, y, facing }) => {
  if (!facing) return null;
  const line = ease(t, t0, 0.4, OUT);
  const txt = ease(t, t0 + 0.2, 0.45, OUT);
  const out = ease(t, t1 - 0.25, 0.25);
  const up = 120 * line;
  const flip = x > 640;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, opacity: 1 - out }}>
      <div style={{ position: "absolute", left: x - 1, top: y - up, width: 2, height: up, background: `linear-gradient(${LIME}, rgba(200,255,26,.2))` }} />
      <div style={{ position: "absolute", top: y - 120 - 74, left: flip ? undefined : x - 4, right: flip ? 1080 - x - 4 : undefined, textAlign: flip ? "right" : "left", opacity: txt, transform: `translateY(${(1 - txt) * 12}px)` }}>
        <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: 40, letterSpacing: 6, color: CREAM, whiteSpace: "nowrap", textShadow: "0 2px 16px rgba(0,0,0,.9)" }}>{at.city}</div>
        {at.label && <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 4, color: LIME, whiteSpace: "nowrap", marginTop: 4, textShadow: "0 2px 12px rgba(0,0,0,.9)" }}>{at.label}</div>}
      </div>
    </div>
  );
};

const Grain: React.FC<{ frame: number }> = ({ frame }) => (
  <AbsoluteFill style={{ opacity: 0.09, mixBlendMode: "overlay", pointerEvents: "none" }}>
    <svg width="1080" height="1920">
      <filter id="g">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={Math.floor(random(`grain-${frame}`) * 1000)} />
      </filter>
      <rect width="100%" height="100%" filter="url(#g)" />
    </svg>
  </AbsoluteFill>
);

export const Story: React.FC<StoryProps> = ({ story, vo, patches }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const P = useMemo(() => plan(story, vo), [story, vo]);
  const segAt = (i: number) => vo.segStarts[i];
  const segEnd = (i: number) => vo.segStarts[i + 1] ?? vo.dur + TAIL;
  const iRewind = story.segments.findIndex((g) => g.scene.rewind);
  const iReveal = story.segments.findIndex((g) => g.scene.reveal);
  const hookEnd = segAt(iRewind);

  const cam = makeCamera(cameraAt(P.shots, t), width / height);

  // the reveal: his name, letter by letter, after the last word lands
  const nameAt = vo.words[vo.words.length - Math.max(1, story.name.split(" ").length)].t0 - 0.05;
  const nameLetters = story.name.split("");

  return (
    <AbsoluteFill style={{ background: BG }}>
      <ThreeCanvas width={width} height={height}>
        <Globe3D t={t} shots={P.shots} legs={P.legs} cities={P.marks} patches={patches} />
      </ThreeCanvas>

      {/* the grade: type needs dark above and below; the frame edges fall away (and the chrome strips stay clean) */}
      <AbsoluteFill style={{ background: `linear-gradient(${BG} 0px, rgba(5,7,10,.9) 230px, rgba(5,7,10,.45) 560px, rgba(5,7,10,0) 760px, rgba(5,7,10,0) 1250px, rgba(5,7,10,.75) 1420px, ${BG} 1600px)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 65% at 50% 55%, rgba(5,7,10,0) 62%, rgba(5,7,10,.5) 100%)` }} />
      <AbsoluteFill style={{ background: `linear-gradient(90deg, ${BG} 0px, ${BG} 66px, rgba(5,7,10,0) 150px, rgba(5,7,10,0) 930px, ${BG} 1014px, ${BG} 1080px)` }} />

      {/* the brand bug: quiet, always there */}
      <div style={{ position: "absolute", top: 244, left: 70, right: 70, display: "flex", justifyContent: "space-between", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 5, color: "rgba(255,250,240,.6)" }}>
        <span style={{ color: LIME }}>VERVEQ</span>
        <span>WHO AM I?</span>
      </div>

      {/* the hook sits on its own dark scrim: legible over any terrain on frame 0 */}
      {t < hookEnd + 0.5 && <AbsoluteFill style={{ background: "linear-gradient(rgba(5,7,10,.85) 0px, rgba(5,7,10,.8) 640px, rgba(5,7,10,0) 900px)", opacity: 1 - ease(t, hookEnd - 0.1, 0.5) }} />}
      {t < hookEnd + 0.5 && <Hook t={t} text={story.hookText} vo={vo} end={hookEnd} />}

      {/* OKAY. REWIND. — the years run backwards under a fast camera move */}
      {iRewind >= 0 && t >= segAt(iRewind) - 0.1 && t < segEnd(iRewind) + 0.3 && (
        <div style={{ position: "absolute", top: 330, left: 70, opacity: ease(t, segAt(iRewind) + 0.3, 0.2) * (1 - ease(t, segEnd(iRewind), 0.3)) }}>
          <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 34, letterSpacing: 8, color: LIME }}>◀◀ REWIND</div>
        </div>
      )}

      {story.segments.map((g, i) => {
        const c = g.scene.card;
        if (!c || t < segAt(i) - 0.2 || t > segEnd(i) + 0.4) return null;
        const t0 = segAt(i) + 0.05,
          t1 = segEnd(i);
        if (c.kind === "line") return <LineCard key={i} t={t} t0={t0} t1={t1} text={c.text} />;
        if (c.kind === "stat") return <StatCard key={i} t={t} t0={t0} t1={t1} c={c} />;
        return <ScoreCard key={i} t={t} t0={t0} t1={t1} c={c} />;
      })}

      {/* place labels pinned to the globe, unless a card already holds the top of the frame (one idea at a time) */}
      {P.labels.map((l, i) => {
        if (t < l.t0 - 0.1 || t > l.t1 + 0.3) return null;
        const p = project(cam, l.at.lat, l.at.lon, width, height);
        if (p.y < 760 || p.y > 1380 || p.x < 120 || p.x > 960) return null;
        return <PlaceLabel key={i} t={t} t0={l.t0} t1={l.t1} at={l.at} x={p.x} y={p.y} facing={p.facing} />;
      })}

      {/* THE NAME */}
      {iReveal >= 0 && t >= nameAt - 0.1 && (
        <div style={{ position: "absolute", top: 520, left: 40, right: 40, textAlign: "center" }}>
          <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 26, letterSpacing: 8, color: LIME, opacity: ease(t, nameAt - 0.1, 0.3) }}>IT WAS</div>
          <div style={{ fontFamily: SERIF, fontSize: story.name.length > 12 ? 128 : 150, lineHeight: 1, color: CREAM, marginTop: 10, whiteSpace: "nowrap" }}>
            {nameLetters.map((ch, i) => {
              const k = ease(t, nameAt + i * 0.035 + (i % 3) * 0.012, 0.5, OUT); // uneven: no two letters twins
              return (
                <span key={i} style={{ display: "inline-block", opacity: k, transform: `translateY(${(1 - k) * 40}px)`, minWidth: ch === " " ? 36 : undefined }}>
                  {ch}
                </span>
              );
            })}
          </div>
          <div style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 26, letterSpacing: 4, color: CREAM, opacity: ease(t, vo.dur + 0.9, 0.5) * 0.9, marginTop: 34 }}>WHEN DID YOU GUESS IT? COMMENTS.</div>
        </div>
      )}

      <Caption t={t} vo={vo} hide={(tt) => tt < hookEnd - 0.05 || tt >= nameAt - 0.1} />

      <Grain frame={frame} />

      <Audio src={staticFile(`promo/vo-riddle/${story.slug}/story.wav`)} />
      <Audio src={staticFile(`promo/riddle/story-bed-${story.slug}.wav`)} />
    </AbsoluteFill>
  );
};
