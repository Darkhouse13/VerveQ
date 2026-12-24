/** One line to type a name on, and the key that sends it. */
import type { RefObject } from "react";

export function Typing({
  value,
  onChange,
  onSubmit,
  label,
  go,
  busy = false,
  shake = false,
  autoFocus = false,
  inputRef,
  inputTestId,
  goTestId,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  label: string;
  go: string;
  busy?: boolean;
  shake?: boolean;
  autoFocus?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  inputTestId?: string;
  goTestId?: string;
}) {
  const ready = value.trim() !== "" && !busy;
  return (
    <form
      className={shake ? "at-typing at-shake" : "at-typing"}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSubmit();
        else inputRef?.current?.focus();
      }}
    >
      <div className="at-field" data-pad="plate" data-c="cream" data-thick="6">
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          placeholder={label}
          autoComplete="off"
          autoCapitalize="words"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          autoFocus={autoFocus}
          data-testid={inputTestId}
        />
      </div>
      <button
        type="submit"
        className="at-go at-s"
        data-pad="key"
        data-c="lime"
        data-off={ready ? undefined : ""}
        aria-disabled={!ready || undefined}
        // The keyboard stays up: the key must not take the focus from the line.
        onPointerDown={(e) => e.preventDefault()}
        data-testid={goTestId}
      >
        {go}
      </button>
    </form>
  );
}
