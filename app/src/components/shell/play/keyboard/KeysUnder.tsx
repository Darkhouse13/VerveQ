/** Our keys under an ordinary text line, on a phone; nothing on a computer. Give the line `inputMode={keysMode()}`. */
import { Keys } from "./Keys";
import { addKey, dropKey, useOwnKeys } from "./useOwnKeys";

export function KeysUnder({ value, onChange, testId, disabled }: { value: string; onChange: (value: string) => void; testId: string; disabled?: boolean }) {
  if (!useOwnKeys()) return null;
  return (
    <Keys
      className="kb-flat"
      testId={testId}
      disabled={disabled}
      onLetter={(k) => onChange(addKey(value, k))}
      onSpace={() => onChange(addKey(value, " "))}
      onDelete={() => onChange(dropKey(value))}
    />
  );
}
