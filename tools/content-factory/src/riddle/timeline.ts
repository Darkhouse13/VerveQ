// The riddle's clock, built FROM the measured voice: a beat is as long as its line plus fixed breaths, so the voice
// can never overrun and the reel is exactly as long as its story. All times in seconds.
export type Word = { word: string; t0: number; t1: number };
export type Line = { key: string; text: string; dur: number; words: Word[] };
export type Clue = { text: string; say: string; chip: string; prop: string };
export type Edition = {
  slug: string;
  name: string;
  hook: { text: string; say: string; prop: string; em: string[] };
  clues: Clue[];
  reveal: { nation: string; oneLine: string; say: string };
};

export type Beat = { key: string; kind: "hook" | "clue" | "lock" | "reveal" | "closer"; start: number; end: number; voAt: number; line?: Line; n?: number };

// breaths, by beat: the lead-in before the voice (the action that introduces it) and the tail after (thinking time)
// the hook's lead is 0: the voice starts on frame 0, so the hook IS the first second
export const LEAD = { hook: 0, clue: 0.85, lock: 0.25, reveal: 0.75, closer: 0.3 };
export const TAIL = { hook: 0.5, clue: 1.25, lock: 1.35, reveal: 0.9, closer: 1.5 };

export const buildTimeline = (lines: Line[]) => {
  const by = new Map(lines.map((l) => [l.key, l]));
  const order: { key: string; kind: Beat["kind"]; n?: number }[] = [
    { key: "hook", kind: "hook" },
    ...[1, 2, 3, 4].map((n) => ({ key: `c${n}`, kind: "clue" as const, n })),
    { key: "lock", kind: "lock" },
    { key: "reveal", kind: "reveal" },
    { key: "closer", kind: "closer" },
  ];
  const beats: Beat[] = [];
  let t = 0;
  for (const o of order) {
    const line = by.get(o.key);
    const dur = line?.dur ?? 3;
    const lead = LEAD[o.kind];
    const len = lead + dur + TAIL[o.kind];
    beats.push({ key: o.key, kind: o.kind, n: o.n, start: t, end: t + len, voAt: t + lead, line });
    t += len;
  }
  return { beats, total: t };
};

export const beatAt = (beats: Beat[], t: number) => beats.find((b) => t >= b.start && t < b.end) ?? beats[beats.length - 1];
