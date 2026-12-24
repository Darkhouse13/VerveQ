/**
 * The attic behind the home page: a camera that flies to the picked game's
 * place. The page never waits for it. Until it is there, and on a phone that
 * cannot show it, a still picture of the same room stands in.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { attic, reducedMotion, slowConnection, useAtticSoundBack, useAtticStatus } from "@/lib/attic";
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
  const on = useAtticStatus() === "on";
  const now = useRef({ stop, board });
  now.current = { stop, board };
  useAtticSoundBack();

  // The words and the pictures of the page come first, then the room.
  useEffect(() => {
    if (attic.status() !== "idle" || typeof WebGL2RenderingContext === "undefined" || slowConnection()) return;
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
      const top = card.current ? card.current.offsetTop + 40 : h * 0.6;
      world.lift(wide.matches ? 0.1 : Math.max(0.12, Math.min(0.27, 0.5 - (top + 30) / h / 2)), first);
    };
    frame(true);
    world.after();
    world.visit(now.current.stop, true);
    world.home(BANNER, now.current.board);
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
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", gaze);
      attic.hush();
      if (attic.world() === world) world.lift(0);
      unhang();
    };
  }, [on, room, card]);

  useEffect(() => {
    if (on) attic.world()?.visit(stop);
  }, [on, stop]);
  useEffect(() => {
    if (on) attic.world()?.board(board);
  }, [on, board]);
  return on;
}
