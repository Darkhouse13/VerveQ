/** Types for the synced 3D engine (research/forgotten-club-2026-12/tools/sync-app.sh). */
export type AtticKit = { p: string; a: string; b: string; s: string; k: string };
export type AtticLook = { skin: number; hair: number; style: string };
/** [seconds, sound, gain?, rate?] */
export type AtticCue = [number, string, number?, number?];

/** Plain wood, for a player whose looks we do not know. */
export type AtticToy = { skin: number; hair: number; h: string[]; wood: 1 };
export type AtticGame = "older" | "letters" | "quiz" | "blitz" | "high" | "path" | "grid" | "survival" | "arena" | "draw" | "ten";
/** Something to get ready: a game, Forgotten Club, or "" for the front page. */
export type AtticScene = AtticGame | "forgotten" | "";
export type AtticMark = { x: number; y: number; w: number; h: number };
export type AtticMarks = Record<string, AtticMark | undefined>;

export interface AtticWorld {
  /** Makes everything `first` shows (the front page without it), then starts the frame loop. */
  warm(lines: string[], first?: AtticScene): Promise<void>;
  /** Whether a scene was got ready, and nothing else is being got ready. */
  has(scene: AtticScene): boolean;
  /** Roughly how many ms of its work are left, once the first few effects show how fast this phone is; else null. */
  left(): number | null;
  /** Gets one more scene ready. Only while no page shows the room. */
  ready(scene: AtticScene): Promise<void>;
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
  icon(i: number, kit: AtticKit, no: number, look: AtticLook | AtticToy): HTMLCanvasElement;
  /** The home page: the banner's two lines and what the scoreboard says. */
  home(lines: string[], board: string): void;
  board(text: string): void;
  /** Flies to stop `n` (0 the cat, 1 to 5 the shelf's games, 6 the moon); `now`: be there already. */
  visit(n: number, now?: boolean): void;
  /** Where the finger is, -1 to 1: the cat looks at it. */
  gaze(x: number, y: number): void;
  /** Another game: go to its place in the attic. */
  open(name: AtticGame): void;
  /** What just happened in it; returns the sounds that go with it. */
  tell(what: string, facts?: Record<string, unknown>): AtticCue[];
  /** Where its things are on the page, in px. */
  marks(): AtticMarks;
  /** Where they will be once the camera has arrived; `null` while the scene is not up yet. */
  marks(lift: number, near: number): AtticMarks | null;
  /** Seconds since the camera arrived. */
  when(): number;
  /** Moves the scene sideways, for answers beside it. */
  side(k: number): void;
  /** Camera distance: 1 is normal, less is closer. */
  close(k: number, now?: boolean): void;
  /** Stops drawing while no page shows it. */
  pause(v: boolean): void;
  pads: {
    /** The part of the page whose `data-pad` elements get a solid body. */
    use(root: HTMLElement | null): void;
    /** Something moved without the page's structure changing. */
    touch(): void;
    press(el: Element | null): void;
    /** What stands in hole `i` of the cabinet. */
    picture(i: number, canvas: HTMLCanvasElement | null): void;
  };
  /** Even the plainest picture comes too late on this machine: play the flat screens. */
  tooSlow(): boolean;
  /** `tier`: the picture quality it settled on, 0 (best) to 4. `bench`: ms for one picture while loading; `beat`: ms from one to the next at play. 0: not measured. */
  info(): { tier: number; bench: number; beat: number };
  dispose?(): void;
}

export function createWorld(
  canvas: HTMLCanvasElement,
  progress: (k: number) => void,
  opts?: { base?: string; first?: AtticScene; fonts?: Promise<unknown>; level?: number },
): Promise<AtticWorld>;
/** While true, nothing more is got ready (downloads go on). */
export function hold(v: boolean): void;
