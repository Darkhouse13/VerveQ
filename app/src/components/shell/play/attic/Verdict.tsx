import type { CSSProperties } from "react";
/** The verdict and the answer, over the scene. The box is always there, so it is read out when it fills. */
export function Verdict({
  told,
  testId,
}: {
  told: { correct: boolean; verdict: string; lines: ReadonlyArray<string> } | null;
  testId?: string;
}) {
  return (
    <div className="at-live" aria-live="polite" data-testid={testId}>
      {told && (
        <div className="at-pv" data-ok={told.correct}>
          {/* A long verdict ("Mauvaise réponse") gets smaller letters, never a second line. */}
          <b className="at-big" style={{ "--len": told.verdict.length } as CSSProperties}>
            {told.verdict}
          </b>
          {told.lines.length > 0 && (
            <span className="at-paper">
              {told.lines.map((line, i) => (
                <i key={i}>{line}</i>
              ))}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
