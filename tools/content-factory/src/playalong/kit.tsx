import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadHeading } from "@remotion/google-fonts/SpaceGrotesk";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { COLORS, neoShadow } from "../theme";

const heading = loadHeading("normal", { weights: ["500", "700"], subsets: ["latin", "latin-ext"] });
const mono = loadMono("normal", { weights: ["700"], subsets: ["latin"] });

export const FONTS = { head: heading.fontFamily, mono: mono.fontFamily };
export { COLORS, neoShadow };

export const SAFE = { top: 230, bottom: 330, x: 62 } as const;

export const Ground: React.FC<{ color?: string; accent?: string; children: React.ReactNode }> = ({
  color = COLORS.cream,
  accent = COLORS.orange,
  children,
}) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: color, color: COLORS.ink }}>
      <div
        style={{
          position: "absolute",
          inset: -100,
          opacity: 0.055,
          backgroundImage: `radial-gradient(${accent} 3px, transparent 3px)`,
          backgroundSize: "54px 54px",
          backgroundPosition: `${(frame * 0.45) % 54}px ${(frame * 0.22) % 54}px`,
        }}
      />
      {children}
    </div>
  );
};

export const Safe: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ position: "absolute", top: SAFE.top, bottom: SAFE.bottom, left: SAFE.x, right: SAFE.x, ...style }}>{children}</div>
);

export const springIn = (frame: number, fps: number, delay = 0, damping = 13) =>
  spring({ frame: frame - delay, fps, durationInFrames: 18, config: { damping } });

export const BrandLine: React.FC<{ mode: string; right: React.ReactNode; accent?: string }> = ({ mode, right, accent = COLORS.orange }) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: FONTS.mono, fontWeight: 700, fontSize: 22, letterSpacing: 2.5 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <span style={{ background: COLORS.ink, color: COLORS.cream, padding: "8px 12px", borderRadius: 7 }}>VERVEQ</span>
      <span style={{ color: accent }}>{mode}</span>
    </div>
    <span>{right}</span>
  </div>
);

export const Prompt: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties }> = ({ children, size = 66, color = COLORS.ink, style }) => (
  <div style={{ fontFamily: FONTS.head, fontWeight: 700, fontSize: size, lineHeight: 0.98, letterSpacing: -2.5, color, ...style }}>{children}</div>
);

export const Chip: React.FC<{ children: React.ReactNode; bg?: string; fg?: string; rotate?: number; style?: React.CSSProperties }> = ({ children, bg = COLORS.yellow, fg = COLORS.ink, rotate = 0, style }) => (
  <span style={{ display: "inline-block", padding: "10px 16px", border: `4px solid ${COLORS.ink}`, borderRadius: 10, background: bg, color: fg, boxShadow: neoShadow(6), transform: `rotate(${rotate}deg)`, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 23, lineHeight: 1, letterSpacing: 1.5, ...style }}>{children}</span>
);

export const Progress: React.FC<{ total: number; active: number; color?: string }> = ({ total, active, color = COLORS.orange }) => (
  <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
    {Array.from({ length: total }, (_, i) => (
      <div key={i} style={{ flex: 1, height: 14, border: `3px solid ${COLORS.ink}`, borderRadius: 9, background: i < active ? color : COLORS.card }} />
    ))}
  </div>
);

export const Countdown: React.FC<{ frame: number; end: number; color?: string; label?: string }> = ({ frame, end, color = COLORS.orange, label = "THINK" }) => {
  const frac = interpolate(frame, [0, end], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 9, fontFamily: FONTS.mono, fontSize: 19, letterSpacing: 2 }}>
        <span>{label}</span><span>{Math.max(0, Math.ceil((end - frame) / 30))}</span>
      </div>
      <div style={{ height: 24, border: `4px solid ${COLORS.ink}`, borderRadius: 14, background: COLORS.card, overflow: "hidden", boxShadow: neoShadow(5) }}>
        <div style={{ width: `${frac * 100}%`, height: "100%", background: color }} />
      </div>
    </div>
  );
};

export const CommentFinish: React.FC<{ kicker: string; line: string; accent: string; sub?: string }> = ({ kicker, line, accent, sub }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = springIn(frame, fps, 0, 12);
  const b = springIn(frame, fps, 9, 12);
  const pulse = 1 + Math.sin(frame / 3) * 0.022;
  return (
    <Ground color={COLORS.ink} accent={accent}>
      <Safe style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", textAlign: "center" }}>
        <div style={{ opacity: a, transform: `translateY(${(1 - a) * 36}px)`, fontFamily: FONTS.mono, color: accent, fontSize: 25, letterSpacing: 5 }}>{kicker}</div>
        <div style={{ marginTop: 28, opacity: b, transform: `scale(${(0.76 + b * 0.24) * pulse})`, fontFamily: FONTS.head, fontWeight: 700, fontSize: 104, lineHeight: 0.9, letterSpacing: -5, color: COLORS.cream }}>{line}</div>
        <div style={{ marginTop: 42, background: accent, color: COLORS.ink, padding: "18px 28px", borderRadius: 12, border: `5px solid ${COLORS.cream}`, fontFamily: FONTS.mono, fontWeight: 700, fontSize: 29, letterSpacing: 2, boxShadow: `9px 9px 0 ${COLORS.cream}` }}>{sub ?? "DROP IT BELOW ↓"}</div>
      </Safe>
    </Ground>
  );
};
