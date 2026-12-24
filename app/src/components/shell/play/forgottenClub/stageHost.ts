import { createFlatStage, loadWorldStage, type Stage } from "./stage";

/**
 * Owns the canvas behind the game. One stage is on show at a time; the 3D one
 * may load behind the flat one (a question left open must not wait for eight
 * megabytes) and takes over between two questions.
 */
export class StageHost {
  /** The stage on show; null until one is. */
  stage: Stage | null = null;
  private shown: HTMLCanvasElement | null = null;
  private waiting: { stage: Stage; canvas: HTMLCanvasElement } | null = null;
  private loading: Promise<boolean> | null = null;
  private dead = false;
  /** The player chose the flat stage, or the phone cannot keep the other. */
  private settled = false;
  private w = window.innerWidth;
  private h = window.innerHeight;
  private still = false;

  constructor(
    private readonly el: HTMLElement,
    private readonly lines: string[],
    private readonly on: { progress: (k: number) => void; swapped: () => void },
  ) {}

  private canvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.className = "fc-canvas";
    return c;
  }

  private show(stage: Stage, canvas: HTMLCanvasElement) {
    this.stage?.dispose();
    this.shown?.remove();
    this.stage = stage;
    this.shown = canvas;
    if (!canvas.isConnected) this.el.append(canvas);
    stage.calm(this.still);
    stage.size(this.w, this.h);
  }

  /** The drawn stage, now. `forGood`: do not swap to 3D later. */
  flat(forGood: boolean) {
    if (forGood) {
      this.settled = true;
      this.drop();
    }
    if (this.dead || this.stage?.flat) return;
    const c = this.canvas();
    this.show(createFlatStage(c, this.lines), c);
  }

  private drop() {
    this.waiting?.stage.dispose();
    this.waiting?.canvas.remove();
    this.waiting = null;
  }

  /** Loads the 3D stadium. False when this phone cannot show it. */
  load(): Promise<boolean> {
    if (this.settled) return Promise.resolve(false);
    this.loading ??= (async () => {
      const c = this.canvas();
      this.el.prepend(c);
      try {
        const stage = await loadWorldStage(
          c,
          this.lines,
          (k) => !this.dead && !this.settled && this.on.progress(k),
          () => this.lost(),
        );
        if (this.dead || this.settled) {
          stage.dispose();
          c.remove();
          return false;
        }
        this.waiting = { stage, canvas: c };
        return true;
      } catch (err) {
        c.remove();
        if (!this.dead) console.error("3D stadium failed:", err);
        return false;
      }
    })();
    return this.loading;
  }

  /** Puts the loaded 3D stadium on show, if there is one waiting. */
  adopt(): boolean {
    if (!this.waiting || this.dead) return false;
    const { stage, canvas } = this.waiting;
    this.waiting = null;
    this.show(stage, canvas);
    return true;
  }

  /** The phone took the 3D context back: carry on, drawn. */
  private lost() {
    if (this.dead) return;
    const wasShown = this.stage !== null && !this.stage.flat;
    this.flat(true);
    if (wasShown) this.on.swapped();
  }

  size(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.stage?.size(w, h);
  }

  calm(v: boolean) {
    this.still = v;
    this.stage?.calm(v);
  }

  dispose() {
    this.dead = true;
    this.drop();
    this.stage?.dispose();
    this.shown?.remove();
    this.stage = null;
  }
}
