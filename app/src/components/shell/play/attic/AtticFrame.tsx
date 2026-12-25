/**
 * The 3D game frame: the attic behind, a thin header, and on top either a
 * game's own view (`view`) or any ordinary screen content (a result, a retry
 * card) on a sheet that scrolls over the scene.
 *
 * Phone first: the frame is sized to the part of the screen that is really
 * visible, so nothing hides under the keyboard or the browser's bars. The page
 * lays out its words first; each game says what must be seen, and the camera
 * fits that to the room that is left. No sizes for particular devices.
 */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Volume2, VolumeX, ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AtticGame } from "@/attic/world.js";
import { ExitButton, type ExitConfirm } from "@/components/ui/icon-button";
import { attic, reducedMotion, toggleAtticSound, useAtticSound, useAtticSoundBack, useIn3d } from "@/lib/attic";
import { useSlowLink } from "@/lib/slowLink";
import { frameTo } from "./framing";
import { StageContext, type AtticStage, type SceneSpec } from "./stage";
import stillTall from "../../home/img/front-tall.webp";
import stillWide from "../../home/img/front-wide.webp";
import "./attic.css";

const WIDE = "(min-aspect-ratio: 1/1) and (min-width: 560px)";
/** The camera needs this long to arrive before a scene's things may drop in. */
const ARRIVE_MS = 650;
const GUTTER = 16;
/** Normal, then answers side by side, then without what is only nice to read. */
const TIGHT = ["0", "1", "2"];

export interface AtticFrameProps {
  scene: AtticGame;
  title?: string;
  onExit?: () => void;
  exitLabel: string;
  exitDisabled?: boolean;
  exitConfirm?: ExitConfirm;
  progress?: ReactNode;
  score?: ReactNode;
  headerRight?: ReactNode;
  tabRule: string | null;
  /** Which run this is, when it is not today's: another day's board, or the endless one. */
  day?: string;
  /** The game's 3D view; without one, `children` go on the sheet. */
  view?: ReactNode;
  /** "ask" while a question is open, "told" while its answer is on show. */
  state?: "ask" | "told";
  children: ReactNode;
}

export function AtticFrame({
  scene,
  title,
  onExit,
  exitLabel,
  exitDisabled,
  exitConfirm,
  progress,
  score,
  headerRight,
  tabRule,
  day,
  view,
  state = "ask",
  children,
}: AtticFrameProps) {
  const { t } = useTranslation("play");
  const frame = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const space = useRef<HTMLDivElement>(null);
  const stage = useRef<AtticStage | null>(null);
  const soundOn = useAtticSound();
  const in3d = useIn3d();
  const playing = view != null;

  useLayoutEffect(() => {
    const el = frame.current!;
    const page = root.current!;
    // Without 3D the page is the same, over a still picture: nothing below may need the scene.
    const world = in3d ? attic.world() : null;
    const unhang = world ? attic.hang(el, "at-canvas") : () => {};
    const wide = window.matchMedia(WIDE);
    const side = () => el.dataset.side === "true";
    const vv = window.visualViewport;
    let specs: SceneSpec[] = [];
    let solved = false;
    let gone = false;
    let raf = 0;
    const timers = new Set<number>();
    const openedAt = performance.now();
    const queue: Array<() => void> = [];
    const spec = () => specs[specs.length - 1];
    const deck = () => page.querySelector<HTMLElement>(".at-deck");
    const kb = () => el.classList.contains("at-kbup");

    /** What must be seen, as large as the room allows: over the answers, or beside them. */
    const solve = () => {
      const s = spec();
      const all = s?.show && world?.marks(0, 1);
      const f = all && s?.show?.(all);
      if (!f) return;
      solved = true;
      const o = el.getBoundingClientRect();
      const r = space.current!.getBoundingClientRect();
      // The words keep the gutter, the picture may use some of it.
      const room = { top: r.top - o.top, bottom: r.bottom - o.top, width: r.width + GUTTER };
      const { lift, near } = frameTo(f, room, el.clientHeight);
      world?.lift(lift);
      world?.close(near);
    };
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (!gone) fn();
      }, ms);
      timers.add(id);
      return () => {
        window.clearTimeout(id);
        timers.delete(id);
      };
    };
    /** The words take less room, a step at a time, until the scene has enough. */
    const make = () => {
      const d = deck();
      const need = kb() ? 84 : Math.max(120, el.clientHeight * 0.24);
      for (const step of TIGHT) {
        el.dataset.tight = step;
        const cramped = side() ? (d?.offsetHeight ?? 0) > page.clientHeight : space.current!.offsetHeight < need;
        if (!cramped) break;
      }
      const { offsetWidth: w, offsetHeight: h } = space.current!;
      page.style.setProperty("--room-w", `${w}px`);
      page.style.setProperty("--room-h", `${h}px`);
    };
    const fit = () => {
      if (gone) return;
      const s = spec();
      make();
      if (!world) return;
      // Beside the answers, or beside the sheet.
      world.side(side() && (!s || deck()) ? 0.21 : 0);
      solved = !s?.show;
      if (solved) {
        // A result or a card: the scene keeps the top of the screen.
        world.close(1);
        world.lift(s?.lift ? s.lift() : s || side() ? 0 : 0.24);
      } else solve();
      world.pads.touch();
    };
    // The answers grew or shrank (a note, a longer question): frame again, on the next picture.
    // Not at once: that changes sizes while the browser is still reporting them, which it logs as an error.
    let stale = false;
    const watch = new ResizeObserver(() => (stale = true));
    const follow = () => {
      raf = requestAnimationFrame(follow);
      if (stale) {
        stale = false;
        fit();
      }
      const s = spec();
      if (!s || !world || attic.world() !== world) return;
      if (!solved) solve();
      if (!s.place) return;
      const m = world.marks();
      const down = page.offsetTop;
      for (const k in m) m[k]!.y -= down;
      s.place(m);
    };
    const send = (what: string, facts?: Record<string, unknown>) => {
      if (world && attic.world() === world) attic.cues(world.tell(what, facts ?? {}));
    };
    stage.current = {
      root: page,
      world: () => attic.world(),
      tell(what, facts) {
        const wait = reducedMotion() ? 0 : openedAt + ARRIVE_MS - performance.now();
        if (wait <= 0 && !queue.length) return send(what, facts);
        queue.push(() => send(what, facts));
        if (queue.length === 1) later(() => queue.splice(0).forEach((f) => f()), Math.max(0, wait));
      },
      fit,
      later,
      press: (e) => world?.pads.press(e),
      touch: () => world?.pads.touch(),
      wide: side,
      room: () => ({ w: space.current?.offsetWidth ?? 0, h: space.current?.offsetHeight ?? 0 }),
      calm: reducedMotion,
      use(s) {
        specs.push(s);
        fit();
        return () => {
          specs = specs.filter((x) => x !== s);
          fit();
        };
      },
    };

    let width = 0;
    let tallest = 0;
    const size = () => {
      // Pinch zoom also shrinks the visual viewport; only a keyboard may move the page.
      const zoomed = (vv?.scale ?? 1) > 1.05;
      const h = Math.round(zoomed || !vv ? window.innerHeight : vv.height);
      if (window.innerWidth !== width) tallest = 0;
      width = window.innerWidth;
      tallest = Math.max(tallest, window.innerHeight);
      // Most browsers lay the keyboard over the page; some shrink the page instead.
      el.classList.toggle("at-kbup", tallest - h > 120);
      page.classList.toggle("at-kb", tallest - h > 120);
      el.dataset.side = String(wide.matches);
      // Plain numbers, so every size can be worked out from the room there really is.
      el.style.setProperty("--w", String(width));
      el.style.setProperty("--h", String(h));
      el.style.setProperty("--at-h", `${h}px`);
      el.style.setProperty("--at-top", `${zoomed || !vv ? 0 : vv.offsetTop}px`);
      world?.size(width, h);
      fit();
    };
    world?.pads.use(page);
    world?.open(scene);
    size();
    watch.observe(space.current!);
    follow();
    attic.loadSound();
    if (attic.soundOn()) attic.bed({ attic_loop: 1, crowd_murmur: 0.5 });
    window.addEventListener("resize", size);
    vv?.addEventListener("resize", size);
    vv?.addEventListener("scroll", size);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      watch.disconnect();
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener("resize", size);
      vv?.removeEventListener("resize", size);
      vv?.removeEventListener("scroll", size);
      stage.current = null;
      attic.hush();
      if (world && attic.world() === world) {
        world.side(0);
        world.close(1);
        world.lift(0);
      }
      unhang();
    };
  }, [scene, in3d]);

  useAtticSoundBack();
  const waits = useSlowLink() && playing;

  return (
    <div ref={frame} className="at-frame" data-attic={in3d ? "on" : "still"} data-playing={playing}>
      {!in3d && (
        <picture className="at-still">
          <source media="(min-aspect-ratio: 1/1)" srcSet={stillWide} />
          <img src={stillTall} alt="" />
        </picture>
      )}
      <header className="at-head">
        {onExit && (
          <ExitButton
            className="at-round at-exit"
            onExit={onExit}
            label={exitLabel}
            icon={<ArrowLeft aria-hidden="true" />}
            disabled={exitDisabled}
            confirm={exitConfirm}
            data-testid="stage-exit"
          />
        )}
        <h1 className="sr-only">{title}</h1>
        <div className="at-mid">
          {progress ?? score}
          {progress && score && <div className="at-score">{score}</div>}
          {day && <p className="at-rule" data-testid="stage-day">{day}</p>}
          {/* In the rule's place, so nothing moves and no question is covered. */}
          <p className="at-rule at-slow" role="status" data-testid="stage-slow">
            {waits && t("stage.slow")}
          </p>
          {tabRule && playing && !waits && (
            <p className="at-rule" data-testid="stage-tab-rule">
              {tabRule}
            </p>
          )}
        </div>
        {headerRight}
        <button
          type="button"
          className="at-round"
          aria-label={t("forgottenClub.sound")}
          aria-pressed={soundOn}
          onClick={toggleAtticSound}
        >
          {soundOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
        </button>
      </header>
      <main ref={root} className="at-play" data-game={scene} data-state={playing ? state : "sheet"}>
        <div ref={space} className="at-room" aria-hidden="true" />
        <StageContext.Provider value={stage}>
          {view ?? (
            <div className="at-sheet">
              <div className="at-sheet-in">{children}</div>
            </div>
          )}
        </StageContext.Provider>
      </main>
    </div>
  );
}
