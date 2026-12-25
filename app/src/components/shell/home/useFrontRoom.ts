/**
 * The attic behind the home page: a camera that flies to the picked game's
 * place. The page never waits for it. Until it is there, and on a phone that
 * cannot show it, a still picture of the same room stands in.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { attic, reducedMotion, slowConnection, useAtticHas, useAtticSoundBack } from "@/lib/attic";
import { frameTo } from "../play/attic/framing";
import { CLUB_NAME } from "./frontGames";

const WIDE = "(min-aspect-ratio: 1/1) and (min-width: 560px)";
const BANNER = CLUB_NAME.map((l) => l.toUpperCase());

export function useFrontRoom({
  room,
  card,
  stop,
  board,
}: {
  room: RefObject<HTMLDivElement>;
  /** What stands in front of the room's lower half. */
  card: RefObject<HTMLElement>;
  /** The camera's stop. */
  stop: number;
  /** The scoreboard: you against the cat. */
  board: string;
}): boolean {
  const on = useAtticHas("");
  const now = useRef({ stop, board });
  now.current = { stop, board };
  const placing = useRef<(() => void) | null>(null);
  useAtticSoundBack();

  // The words and the pictures of the page come first, then the room.
  useEffect(() => {
    if (attic.status() === "off" || attic.has("") || typeof WebGL2RenderingContext === "undefined" || slowConnection()) return;
    const id = window.setTimeout(() => void attic.load(), 250);
    return () => window.clearTimeout(id);
  }, []);

  useLayoutEffect(() => {
    const el = room.current;
    const world = attic.world();
    if (!on || !el || !world) return;
    const unhang = attic.hang(el, "hf-canvas");
    const wide = window.matchMedia(WIDE);
    world.pads.use(null);
    world.side(0);
    world.close(1);
    const frame = (first = false) => {
      const h = window.innerHeight;
      // A keyboard shrinks some browsers' pages: the room keeps its size behind it.
      if (document.activeElement instanceof HTMLInputElement && !first) return;
      world.size(window.innerWidth, h);
      place(first);
    };
    // What the stop is about stands between the top bar and the words, however tall the screen.
    let waiting = 0;
    const place = (first = false) => {
      cancelAnimationFrame(waiting);
      if (wide.matches) {
        world.close(1);
        return world.lift(0.1, first);
      }
      const h = window.innerHeight;
      const words = card.current?.querySelector<HTMLElement>("h1");
      const bar = el.parentElement?.querySelector(".hf-head");
      const marks = world.marks(0, 1);
      if (!marks?.show || !words) {
        if (first) world.lift(0.18, true);
        // The camera has not turned to the new stop yet: ask again on the next picture.
        waiting = requestAnimationFrame(() => place());
        return;
      }
      // Measured by layout, not by sight: the words slide in, and the page may be scrolled.
      const road = words.closest<HTMLElement>(".hf-road");
      let wordsTop = road?.getBoundingClientRect().top ?? 0;
      for (let e: HTMLElement | null = words; e && e !== road; e = e.offsetParent as HTMLElement | null) wordsTop += e.offsetTop;
      const room = {
        top: (bar?.getBoundingClientRect().bottom ?? 60) - 4,
        bottom: wordsTop - 8,
        width: window.innerWidth - 16,
      };
      const { lift, near } = frameTo({ box: marks.show, above: marks.above }, room, h, { min: 0.7, max: 1.25 });
      world.lift(lift, first);
      world.close(near, first);
    };
    placing.current = place;
    frame(true);
    world.after();
    world.visit(now.current.stop, true);
    world.home(BANNER, now.current.board);
    place(true);
    const resize = () => frame();
    window.addEventListener("resize", resize);
    const watch = new ResizeObserver(resize);
    if (card.current) watch.observe(card.current);
    const gaze = (e: PointerEvent) =>
      world.gaze(
        Math.max(-1, Math.min(1, (e.clientX / window.innerWidth - (wide.matches ? 0.67 : 0.5)) * 2)),
        Math.max(-1, Math.min(1, (e.clientY / window.innerHeight - 0.3) * 2)),
      );
    if (!reducedMotion()) window.addEventListener("pointermove", gaze, { passive: true });
    attic.loadSound();
    if (attic.soundOn()) attic.bed({ attic_loop: 1, crowd_murmur: 0.5 });
    return () => {
      watch.disconnect();
      cancelAnimationFrame(waiting);
      placing.current = null;
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", gaze);
      attic.hush();
      if (attic.world() === world) {
        world.lift(0);
        world.close(1);
      }
      unhang();
    };
  }, [on, room, card]);

  useEffect(() => {
    if (!on) return;
    attic.world()?.visit(stop);
    placing.current?.();
  }, [on, stop]);
  useEffect(() => {
    if (on) attic.world()?.board(board);
  }, [on, board]);
  return on;
}
