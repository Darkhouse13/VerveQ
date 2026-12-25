/**
 * Home's button on a finished game says "See your answers". It hands this
 * along, and the result page then opens on them instead of folding them away
 * under everything else.
 */
export const FOR_ANSWERS = { answers: true } as const;

/** React Router keeps a navigation's own state under `usr`; it survives a reload. */
export function cameForAnswers(): boolean {
  return (window.history.state as { usr?: { answers?: unknown } } | null)?.usr?.answers === true;
}
