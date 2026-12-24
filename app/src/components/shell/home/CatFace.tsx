/** The attic's cat, as the tab for its home and the mark on a game it won. */
export function CatFace({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 36 36" width={size} height={size} aria-hidden="true" className="hf-cat">
      <path d="M6 5l7 6h10l7-6v15q0 11-12 11T6 20z" fill="currentColor" />
      <ellipse cx="13" cy="19" rx="3" ry="3.5" className="fill-ink" />
      <ellipse cx="23" cy="19" rx="3" ry="3.5" className="fill-ink" />
    </svg>
  );
}
