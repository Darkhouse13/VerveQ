// VO lookup for the STORY lane. Manifest written by story/vo.mjs; mp3s
// mirrored into public/promo/vo-story/. Optional at render time so a grid can
// be proofed silent before a credit is spent — a keyless clone renders
// complete-but-mute, behind the runner's warning. A PROOF MUST NEVER BE
// POSTED: the pacing is the voice, and the burned subtitles come from the
// voice's own word timestamps.
import manifest from "./zlatan/vo.json";

export type VoWord = { word: string; t0: number; t1: number };
export type VoLine = { key: string; text: string; dur: number; words?: VoWord[] };

const LINES: VoLine[] = ((manifest as { lines?: VoLine[] }).lines ?? []) as VoLine[];
const BY_KEY = new Map(LINES.map((l) => [l.key, l]));

export const hasVo = LINES.length > 0;
export const vo = (key: string): VoLine | undefined => BY_KEY.get(key);
