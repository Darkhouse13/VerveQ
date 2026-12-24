/**
 * The 3D game frame: the attic behind, a thin header, and on top either a
 * game's own view (`view`) or any ordinary screen content (a result, a retry
 * card) on a sheet that scrolls over the scene.
 *
 * Phone first: the frame is sized to the part of the screen that is really
 * visible, so nothing hides under the keyboard or the browser's bars, and the
 * camera makes way until everything in the scene stands clear of the answers.
 */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Volume2, VolumeX, ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AtticGame } from "@/attic/world.js";
import { ExitButton, type ExitConfirm } from "@/components/ui/icon-button";
import { attic, reducedMotion, useAtticSound } from "@/lib/attic";
import { StageContext, type AtticStage, type SceneSpec } from "./stage";
import "./attic.css";

const WIDE = "(min-aspect-ratio: 1/1) and (min-width: 560px)";
/** The camera needs this long to arrive before a scene's things may drop in. */
const ARRIVE_MS = 650;
/** The camera has settled: measure where everything ended up. */
const SETTLED_S = 1.15;
const MAX_EXTRA = 0.26;
const MAX_LIFT = 0.31;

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
  view,
  state = "ask",
  children,
}: AtticFrameProps) {
  const { t } = useTranslation("play");
  const frame = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<AtticStage | null>(null);
  const soundOn = useAtticSound();
  const playing = view != null;

  useLayoutEffect(() => {
    const el = frame.current!;
    const page = root.current!;
    const world = attic.world();
    if (!world) return;
    const unhang = attic.hang(el, "at-canvas");
    const wide = window.matchMedia(WIDE);
    const vv = window.visualViewport;
    let specs: SceneSpec[] = [];
    let base = 0;
    let extra = 0;
    let solved = false;
    let gone = false;
    let raf = 0;
    const timers = new Set<number>();
    const openedAt = performance.now();
    const queue: Array<() => void> = [];
    const spec = () => specs[specs.length - 1];
    const deck = () => page.querySelector<HTMLElement>(".at-deck");
    // The answers grew or shrank (a note, a longer question): make way again.
    let watched: HTMLElement | null = null;
    let deckHeight = 0;
    const watch = new ResizeObserver(() => {
      if (watched?.isConnected && Math.abs(watched.offsetHeight - deckHeight) > 2) fit();
    });
    const kb = () => el.classList.contains("at-kbup");

    /** Whatever the phone, nothing in the scene may end up behind the answers. */
    const clear = () => {
      const s = spec();
      if (solved || !s?.low || (world.when() < SETTLED_S && !reducedMotion())) return;
      solved = true;
      const d = deck();
      const top = !d || wide.matches ? page.clientHeight : d.offsetTop - 2;
      const ok = (x: number) => (s.low?.(world.marks(base + x)) ?? 0) <= top;
      if (ok(0)) extra = 0;
      else {
        let a = 0;
        let b = MAX_EXTRA;
        for (let k = 0; k < 8; k++) {
          const c = (a + b) / 2;
          if (ok(c)) b = c;
          else a = c;
        }
        extra = b;
      }
      world.lift(base + extra);
    };
    /** The keyboard leaves little room: the camera moves in on the thing being answered. */
    const read = () => {
      const f = spec()?.read;
      const d = deck();
      if (gone || !f || !d || !kb()) return;
      const top = 40;
      // Beside the scene the answers take none of its height.
      const room = (wide.matches ? page.clientHeight : d.offsetTop) - top - 6;
      let l = base;
      let z = 1;
      for (let k = 0; k < 7; k++) {
        const r = f(world.marks(l, z));
        if (!r) return;
        const s = Math.min((page.clientWidth * (wide.matches ? 0.54 : 0.94)) / r.w, room / r.h);
        z = Math.max(0.3, Math.min(1.2, z / (1 + (s - 1) * 0.8)));
        l += ((r.y - (top + room / 2)) / page.clientHeight) * 0.8;
      }
      solved = true;
      world.lift(l);
      world.close(z);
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
    const fit = () => {
      if (gone) return;
      solved = false;
      const d = deck();
      const s = spec();
      world.close(1);
      if (!s) {
        // A result or a card: the scene keeps the top of the screen.
        world.side(wide.matches ? 0.21 : 0);
        world.lift(wide.matches ? 0 : 0.24);
        return;
      }
      world.side(wide.matches && d ? 0.21 : 0);
      base = s.lift ? s.lift() : !d || wide.matches ? 0 : Math.min(MAX_LIFT, (d.offsetHeight - 20) / page.clientHeight / 2);
      world.lift(base + extra);
      if (d) {
        deckHeight = d.offsetHeight;
        page.style.setProperty("--deck", `${deckHeight}px`);
        if (watched !== d) {
          watch.disconnect();
          watched = d;
          watch.observe(d);
        }
      }
      if (d && s.read && kb()) later(read, 30);
      world.pads.touch();
    };
    const follow = () => {
      raf = requestAnimationFrame(follow);
      const s = spec();
      if (!s || attic.world() !== world) return;
      s.place?.(world.marks());
      clear();
    };
    const send = (what: string, facts?: Record<string, unknown>) => {
      if (attic.world() === world) attic.cues(world.tell(what, facts ?? {}));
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
      press: (e) => world.pads.press(e),
      touch: () => world.pads.touch(),
      wide: () => wide.matches,
      calm: reducedMotion,
      use(s) {
        specs.push(s);
        fit();
        return () => {
          specs = specs.filter((x) => x !== s);
          extra = 0;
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
      el.style.setProperty("--at-h", `${h}px`);
      el.style.setProperty("--at-top", `${zoomed || !vv ? 0 : vv.offsetTop}px`);
      world.size(width, h);
      fit();
    };
    world.pads.use(page);
    world.open(scene);
    size();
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
      if (attic.world() === world) {
        world.side(0);
        world.close(1);
        world.lift(0);
      }
      unhang();
    };
  }, [scene]);

  // Sound that was on last time comes back with the first tap: only a tap may start it.
  useEffect(() => {
    if (!attic.soundWanted() || attic.soundOn()) return;
    const on = () => void attic.switchSound(true).then(() => attic.bed({ attic_loop: 1, crowd_murmur: 0.5 }));
    window.addEventListener("pointerdown", on, { once: true });
    return () => window.removeEventListener("pointerdown", on);
  }, []);

  return (
    <div ref={frame} className="at-frame" data-attic="on" data-playing={playing}>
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
          {tabRule && playing && (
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
          onClick={() => void attic.switchSound(!soundOn, true).then(() => attic.soundOn() && attic.bed({ attic_loop: 1, crowd_murmur: 0.5 }))}
        >
          {soundOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
        </button>
      </header>
      <main ref={root} className="at-play" data-game={scene} data-state={playing ? state : "sheet"}>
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
