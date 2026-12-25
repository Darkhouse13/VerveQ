/**
 * One line to type a name on, the key that sends it, and under them our own
 * keyboard on a phone (../keyboard). On a computer the real one does it.
 */
import type { RefObject } from "react";
import { Keys } from "../keyboard/Keys";
import { addKey, dropKey, useOwnKeys } from "../keyboard/useOwnKeys";
import { useStageRef } from "./stage";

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
  testId = "typing",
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
  /** Prefix of the keys' test ids. */
  testId?: string;
}) {
  const own = useOwnKeys();
  const stage = useStageRef();
  const ready = value.trim() !== "" && !busy;
  return (
    <form
      className={shake ? "at-typing at-shake" : "at-typing"}
      data-keys={own ? "" : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSubmit();
        else if (!own) inputRef?.current?.focus();
      }}
    >
      <Line value={value} onChange={onChange} label={label} own={own} autoFocus={autoFocus} inputRef={inputRef} testId={inputTestId} />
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
      {own && (
        <Keys
          testId={testId}
          disabled={busy}
          onLetter={(k) => onChange(addKey(value, k))}
          onSpace={() => onChange(addKey(value, " "))}
          onDelete={() => onChange(dropKey(value))}
          onPress={(key) => stage?.current?.press(key)}
        />
      )}
    </form>
  );
}

/** The line alone. With our own keys a tap on it must not raise the phone's keyboard. */
export function Line({
  value,
  onChange,
  label,
  own,
  autoFocus = false,
  inputRef,
  testId,
  enterKeyHint = "go",
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  own: boolean;
  autoFocus?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  testId?: string;
  enterKeyHint?: "go" | "search";
}) {
  return (
    <div className="at-field" data-pad="plate" data-c="cream" data-thick="6" data-typing={own && value !== "" ? "" : undefined} onPointerDown={own ? (e) => e.preventDefault() : undefined}>
      <input
        // Never handed out with our own keys: a screen that focuses it would raise the phone's.
        ref={own ? undefined : inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode={own ? "none" : undefined}
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        autoCapitalize="words"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint={enterKeyHint}
        autoFocus={autoFocus && !own}
        data-testid={testId}
      />
    </div>
  );
}
