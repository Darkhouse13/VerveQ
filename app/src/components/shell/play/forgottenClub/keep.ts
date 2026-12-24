/**
 * What survives a reload in the middle of a question: the club being typed and
 * an answer that was sent but never confirmed. Per tab, cleared as soon as the
 * question is over. Storage may be blocked; then a reload just starts blank.
 */
export type Sent = {
  sessionId: string;
  roundIndex: number;
  text?: string;
  clubId?: string;
  final?: boolean;
  elapsedMs: number;
};
type Draft = { sessionId: string; roundIndex: number; text: string };

const DRAFT = "vq.forgotten.draft";
const SENT = "vq.forgotten.sent";
const SOUND = "vq.forgotten.sound";

function read<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked.
  }
}

export const keepDraft = (draft: Draft | null) => write(DRAFT, draft);
export const keepSent = (sent: Sent | null) => write(SENT, sent);
export const readSent = () => read<Sent>(SENT);

export function readDraft(sessionId: string, roundIndex: number): string {
  const d = read<Draft>(DRAFT);
  return d && d.sessionId === sessionId && d.roundIndex === roundIndex ? d.text : "";
}

/** Sound is off until asked for, then remembered on this device. */
export function soundWanted(): boolean {
  try {
    return localStorage.getItem(SOUND) === "1";
  } catch {
    return false;
  }
}

export function rememberSound(on: boolean): void {
  try {
    localStorage.setItem(SOUND, on ? "1" : "0");
  } catch {
    // Storage blocked.
  }
}
