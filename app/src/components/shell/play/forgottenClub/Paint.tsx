import { useEffect, useRef, type ReactNode } from "react";

/** Puts a ready canvas in the page (stickers are painted once and reused). */
export function Paint({ canvas, className }: { canvas: HTMLCanvasElement | null; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    ref.current?.replaceChildren(...(canvas ? [canvas] : []));
  }, [canvas]);
  return <span ref={ref} className={className} aria-hidden="true" />;
}

/** The cat's face: a player nobody was found for. */
export function CatFace() {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <path d="M6 5l7 6h10l7-6v15q0 11-12 11T6 20z" fill="hsl(var(--ink))" stroke="hsl(var(--cream))" strokeWidth="1.6" strokeLinejoin="round" />
      <ellipse cx="13" cy="19" rx="3" ry="3.5" fill="hsl(var(--lime))" />
      <ellipse cx="23" cy="19" rx="3" ry="3.5" fill="hsl(var(--lime))" />
      <path d="M13 16.5v5M23 16.5v5" stroke="hsl(var(--ink))" strokeWidth="1.7" />
    </svg>
  );
}

/** The five players in the header: a sticker, the cat, the one on now, the ones to come. */
export function Shelf({ label, cells }: { label: string; cells: Array<"now" | "next" | "cat" | HTMLCanvasElement> }) {
  return (
    <div className="fc-shelf" role="img" aria-label={label} data-testid="forgotten-club-shelf">
      {cells.map((cell, i) => {
        let body: ReactNode = <i />;
        if (cell === "cat") body = <CatFace />;
        else if (cell instanceof HTMLCanvasElement) body = <Paint canvas={cell} />;
        return (
          <span key={i} className={cell === "now" ? "fc-now" : undefined}>
            {body}
          </span>
        );
      })}
    </div>
  );
}
