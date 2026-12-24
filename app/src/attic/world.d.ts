/** Types for the synced 3D engine (research/forgotten-club-2026-12/tools/sync-app.sh). */
export type AtticKit = { p: string; a: string; b: string; s: string; k: string };
export type AtticLook = { skin: number; hair: number; style: string };
/** [seconds, sound, gain?, rate?] */
export type AtticCue = [number, string, number?, number?];

export interface AtticWorld {
  /** Compiles every shader and buffer the scenes use, then starts the frame loop. */
  warm(lines: string[]): Promise<void>;
  title(lines: string[]): void;
  ask(i: number, no: number, kits: AtticKit[], look: AtticLook): void;
  /** Each scene returns the seconds until its verdict. */
  shot(i: number, no: number, tier: number, kit: AtticKit, name: string, look: AtticLook): number;
  cat(i: number, no: number, lit: boolean, look: AtticLook): number;
  team(
    list: Array<{ kit: AtticKit | null; no: number; i: number; look: AtticLook }>,
    score: number,
    lines: string[],
  ): number;
  photo(): Promise<string>;
  cues(from?: number): AtticCue[];
  lift(k: number, now?: boolean): void;
  left(k: number, perSecond?: number): void;
  score(goals: number): void;
  nope(): void;
  skip(t: number): void;
  after(): void;
  calm(v: boolean): void;
  size(w: number, h: number): void;
  icon(i: number, kit: AtticKit, no: number, look: AtticLook): HTMLCanvasElement;
  dispose?(): void;
}

export function createWorld(
  canvas: HTMLCanvasElement,
  progress: (k: number) => void,
  opts?: { base?: string },
): Promise<AtticWorld>;
