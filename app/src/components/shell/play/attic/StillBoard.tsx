/**
 * The letter board for a phone without 3D: the same tiles the scene would
 * draw, painted by the page. What is on it is read out elsewhere (each view
 * has its words for a screen reader), so the tiles themselves are silent.
 */
import type { CSSProperties, ReactNode } from "react";

export interface Flap {
  char: string | null;
  tone?: "open" | "right" | "wrong" | "head";
  /** A tile to tap takes the place of the painted one. */
  tap?: ReactNode;
}

export function StillBoard({ rows, testId }: { rows: ReadonlyArray<ReadonlyArray<Flap>>; testId?: string }) {
  const size = { "--cols": Math.max(1, ...rows.map((r) => r.length)), "--rows": rows.length } as CSSProperties;
  return (
    <div className="at-flaps" style={size} data-testid={testId}>
      {rows.map((row, r) => (
        <div key={r}>
          {row.map((f, i) =>
            f.tap ? (
              <span key={i}>{f.tap}</span>
            ) : (
              <i key={i} data-tone={f.tone} aria-hidden="true">
                {f.char}
              </i>
            ),
          )}
        </div>
      ))}
    </div>
  );
}
