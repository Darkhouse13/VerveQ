/** The answers as solid keys. The scene lights the right one and the miss. */
import type { AnswerState } from "../answerState";
import type { AtticStage } from "./stage";

const LIT: Partial<Record<AnswerState, string>> = { pending: "on", right: "right", wrong: "wrong" };

export function Choices({
  options,
  states,
  under,
  disabled,
  onPick,
  stage,
}: {
  options: ReadonlyArray<string>;
  states: ReadonlyArray<AnswerState>;
  /** A small line under each answer. */
  under?: ReadonlyArray<string>;
  disabled: boolean;
  onPick: (idx: number) => void;
  stage: { current: AtticStage | null };
}) {
  return (
    <div className="at-opts" aria-live="polite">
      {options.map((label, idx) => (
        <button
          key={idx}
          type="button"
          className="at-opt"
          data-pad="key"
          data-c="paper"
          data-state={states[idx]}
          data-lit={LIT[states[idx]]}
          data-off={states[idx] === "dim" ? "" : undefined}
          disabled={disabled}
          aria-busy={states[idx] === "pending" || undefined}
          onClick={(e) => {
            stage.current?.press(e.currentTarget);
            onPick(idx);
          }}
        >
          <span>{label}</span>
          {under?.[idx] && <small>{under[idx]}</small>}
        </button>
      ))}
    </div>
  );
}
