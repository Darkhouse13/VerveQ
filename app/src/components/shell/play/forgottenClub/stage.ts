/**
 * What the game is played in front of. The real one is the 3D attic stadium
 * (src/attic, loaded only by this route); the flat one is a drawn pitch for a
 * phone that cannot run it, loses it half way, or whose player will not wait.
 * The screen talks to either through this one interface and never asks which.
 */
import type { AtticCue, AtticMark, AtticMarks } from "@/attic/world.js";
import { attic } from "@/lib/attic";
import { around, frameTo, type Room, type Shown } from "../attic/framing";
import { brandColor } from "@/lib/brandTokens";
import { BARE_KIT, drawShirt } from "./shirt";
import type { Club, Kit, Player, Reveal } from "./types";

/** The banner over the pitch, the player to come, the scorer under his banner, the cat with the board. */
export type Framed = "title" | "ask" | "goal" | "cat";

/** Smaller than this the pitch looks far away. */
const MIN_SIZE = 0.72;

const SHOWN: Record<Framed, (m: AtticMarks) => Shown | undefined> = {
  title: (m) => boxed(around(m.banner, m.goal)),
  ask: (m) => boxed(m.hero, around(m.hero, m.goal)),
  goal: (m) => boxed(around(m.banner, m.bust)),
  cat: (m) => boxed(around(m.board, m.cat)),
};
const boxed = (box: AtticMark | undefined, above?: AtticMark): Shown | undefined => box && { box, above };

export interface Stage {
  readonly flat: boolean;
  title(): void;
  /** Goals so far: what the scoreboard shows until the next one goes in. */
  score(goals: number): void;
  ask(i: number, player: Player): void;
  nope(): void;
  /** Share of the clock left, 1 → 0, and how much of it goes each second, so the camera glides between calls. */
  left(k: number, perSecond?: number): void;
  /** Moves the scene up or down to keep it clear of the panels. */
  lift(k: number): void;
  /** Fits what matters now to the room the page leaves (`height`: the whole page). `flat`: the lift that does it without 3D. */
  frame(what: Framed, room: Room, height: number, flat: number): void;
  /** The finishes: seconds until the verdict may be shown. */
  shot(i: number, player: Player, pts: number, club: Club): number;
  cat(i: number, player: Player, lit: boolean): number;
  team(history: ReadonlyArray<Reveal>, score: number): number;
  skip(t: number): void;
  photo(): Promise<string>;
  /** The figure in a kit, or null where the plain shirt should be used. */
  icon(i: number, kit: Kit, player: Player): HTMLCanvasElement | null;
  cues(): AtticCue[];
  after(): void;
  calm(v: boolean): void;
  /** The part of the page whose keys the scene draws as solid things; false when the page must paint them itself. */
  solid(root: HTMLElement | null): boolean;
  size(w: number, h: number): void;
  dispose(): void;
}

/** `lines`: the game's name as the two rows of the banner in the stadium. The world itself is shared (lib/attic). */
export async function loadWorldStage(
  lines: string[],
  onProgress: (k: number) => void,
  onLost: () => void,
): Promise<{ stage: Stage; hang: (host: HTMLElement) => () => void } | null> {
  let gone = false;
  const tell = () => {
    if (gone) return;
    if (attic.status() !== "off") onProgress(attic.progress());
  };
  const stopProgress = attic.subscribe(tell);
  const ok = await attic.load("forgotten");
  stopProgress();
  const world = attic.world();
  if (!ok || !world) return null;
  const stopLost = attic.subscribe(() => {
    if (!gone && attic.status() === "off") onLost();
  });
  const banner = lines.map((l) => l.toUpperCase());
  let unhang: (() => void) | null = null;
  /** Counts the framings: only the last one asked for goes on. */
  let framing = 0;
  const stage: Stage = {
    flat: false,
    title: () => world.title(banner),
    score: (goals) => world.score(goals),
    // No kits here: the engine must not know a club before the server says so.
    ask: (i, p) => world.ask(i, p.no, [], p.look),
    nope: () => world.nope(),
    left: (k, perSecond) => world.left(k, perSecond),
    lift: (k) => {
      framing++;
      world.lift(k);
      world.close(1);
    },
    frame: (what, room, height) => {
      const mine = ++framing;
      // The page has just been laid out again: the keys may have moved.
      world.pads.touch();
      // A new scene has no picture yet, and its camera takes a moment to settle; behind the scorer it goes on moving.
      const until = performance.now() + 1500;
      const fit = () => {
        if (gone || mine !== framing || attic.world() !== world) return;
        const marks = world.marks(0, 1);
        let shown = marks && SHOWN[what](marks);
        // Too low a room for both (a phone on its side): the banner's words come first.
        let min = MIN_SIZE;
        if (shown && marks?.banner && (what === "title" || what === "goal") && (room.bottom - room.top) / shown.box.h < MIN_SIZE) {
          shown = { box: marks.banner };
          min = 0.5;
        }
        if (shown) {
          const { lift, near } = frameTo(shown, room, height, { min, max: 1.12 });
          world.lift(lift);
          world.close(near);
        }
        if (!shown || what === "goal" || performance.now() < until) requestAnimationFrame(fit);
      };
      fit();
    },
    shot: (i, p, pts, club) => world.shot(i, p.no, pts, club.kit, club.short ?? club.name, p.look),
    cat: (i, p, lit) => world.cat(i, p.no, lit, p.look),
    team: (history, score) =>
      world.team(history.map((r, i) => ({ kit: r.club?.kit ?? null, no: r.no, i, look: r.look })), score, banner),
    skip: (t) => world.skip(t),
    photo: () => world.photo(),
    icon: (i, kit, p) => world.icon(i, kit, p.no, p.look),
    cues: () => world.cues(),
    after: () => world.after(),
    calm: (v) => world.calm(v),
    solid: (root) => {
      if (gone || attic.world() !== world) return false;
      world.pads.use(root);
      return true;
    },
    size: (w, h) => {
      world.size(w, h);
      world.pads.touch();
    },
    dispose: () => {
      gone = true;
      world.close(1);
      stopLost();
      unhang?.();
    },
  };
  return { stage, hang: (host) => (unhang = attic.hang(host, "fc-canvas")) };
}

// ── The flat stage ──────────────────────────────────────────────────────────

type Scene =
  | { kind: "title" }
  | { kind: "ask"; player: Player }
  | { kind: "shot"; player: Player; pts: number; club: Club }
  | { kind: "cat"; player: Player }
  | { kind: "team"; history: ReadonlyArray<Reveal>; score: number };

const SHOT_S = 1.2;
const CAT_S = 1;
const ease = (k: number) => 1 - (1 - k) ** 3;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Less than this between the panels is no place for a goal and a shirt. */
const MIN_ROOM = 90;

export function createFlatStage(canvas: HTMLCanvasElement, lines: string[]): Stage {
  const g = canvas.getContext("2d");
  let w = canvas.clientWidth || window.innerWidth;
  let h = canvas.clientHeight || window.innerHeight;
  let scene: Scene = { kind: "title" };
  let started = 0;
  let still = false;
  let left = 1;
  let lift = 0;
  /** What the page leaves free, screen by screen: name, goal and shirt share it. */
  let free: Partial<Record<Framed, Room>> = {};
  /** A phone on its side: the panels cover the place of the shirt, and the ticket that of the goal too. */
  let bare = false;
  let nope = -1e9;
  let raf = 0;
  const cream = brandColor("cream");

  /** Paints the scene `t` seconds in, on any canvas of W × H. */
  function paint(c: CanvasRenderingContext2D, W: number, H: number, s: Scene, t: number) {
    const dark = s.kind === "cat" ? 1 - 0.75 * clamp(t / 0.4) : 1;
    const u = Math.min(W, H * 0.62);
    const cx = W / 2;
    // Name, goal and shirt stand under each other in the room there is, with the same air around each.
    const own =
      s.kind === "title" ? (free.title ?? { top: H * 0.13, bottom: H * 0.78 }) : s.kind === "team" ? undefined : free[s.kind === "shot" ? "goal" : s.kind];
    const word = Math.min(u * 0.15, (W * 0.86) / Math.max(...lines.map((l) => l.length)) / 0.72);
    const tall = [s.kind === "title" ? lines.length * word : 0, u * 0.27, u * 0.37];
    const all = tall[0] + tall[1] + tall[2];
    const fit = own ? Math.min(1, ((own.bottom - own.top) * 0.84) / all) : 1;
    const gap = own ? (own.bottom - own.top - all * fit) / (tall[0] ? 4 : 3) : 0;
    const ground = own ? own.bottom - 2 * gap - tall[2] * fit : H * 0.46;
    c.fillStyle = brandColor("ink");
    c.fillRect(0, 0, W, H);
    // Two desk lamps over a pitch.
    for (const side of [-1, 1]) {
      const lamp = c.createRadialGradient(cx + side * u * 0.5, H * 0.16, 0, cx + side * u * 0.3, H * 0.5, u * 0.95);
      lamp.addColorStop(0, "wheat");
      lamp.addColorStop(1, "transparent");
      c.globalAlpha = 0.34 * dark;
      c.fillStyle = lamp;
      c.fillRect(0, 0, W, H);
    }
    c.globalAlpha = 0.55 * dark;
    c.fillStyle = "darkgreen";
    c.beginPath();
    c.moveTo(cx - u * 0.52, ground);
    c.lineTo(cx + u * 0.52, ground);
    c.lineTo(cx + W, H);
    c.lineTo(cx - W, H);
    c.fill();
    // The goal.
    const gw = u * 0.62 * fit;
    const gh = tall[1] * fit;
    const gy = ground - gh;
    if (s.kind !== "team" && !(s.kind === "ask" && bare)) {
      c.globalAlpha = 0.28 * dark;
      c.strokeStyle = cream;
      c.lineWidth = 1;
      c.beginPath();
      for (let i = 1; i < 12; i++) {
        c.moveTo(cx - gw / 2 + (gw * i) / 12, gy);
        c.lineTo(cx - gw / 2 + (gw * i) / 12, gy + gh);
      }
      for (let i = 1; i < 5; i++) {
        c.moveTo(cx - gw / 2, gy + (gh * i) / 5);
        c.lineTo(cx + gw / 2, gy + (gh * i) / 5);
      }
      c.stroke();
      c.globalAlpha = dark;
      c.lineWidth = Math.max(4, u * 0.014);
      c.strokeRect(cx - gw / 2, gy, gw, gh);
    }
    c.globalAlpha = 1;

    const py = own ? ground + gap + (tall[2] * fit) / 2 : H * 0.62;
    const ps = u * 0.36 * fit;
    if (s.kind === "title") {
      c.fillStyle = cream;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const size = word * fit;
      c.font = `${size}px 'Bowlby One', 'Arial Black', sans-serif`;
      lines.forEach((line, i) => c.fillText(line.toUpperCase(), cx, ground - gh - gap - (lines.length - i - 0.5) * size));
      drawShirt(c, BARE_KIT, 9, { x: cx, y: py, size: ps });
    } else if (s.kind === "ask") {
      if (bare) return;
      const shake = still ? 0 : Math.max(0, 1 - (performance.now() - nope) / 350);
      drawShirt(c, BARE_KIT, s.player.no, {
        x: cx + Math.sin(performance.now() / 22) * shake * 9,
        y: py,
        size: ps,
        alpha: 0.6 + 0.4 * left,
      });
    } else if (s.kind === "cat") {
      if (!bare) drawShirt(c, BARE_KIT, s.player.no, { x: cx, y: py, size: ps, alpha: 0.35 });
      const open = clamp((t - 0.35) / 0.2);
      c.fillStyle = brandColor("lime");
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(cx + side * u * 0.075, gy + gh * 0.52, u * 0.042, u * 0.05 * open, 0, 0, 7);
        c.fill();
      }
      c.fillStyle = brandColor("ink");
      for (const side of [-1, 1]) c.fillRect(cx + side * u * 0.075 - u * 0.006, gy + gh * 0.52 - u * 0.035 * open, u * 0.012, u * 0.07 * open);
    } else if (s.kind === "shot") {
      if (!bare) {
        drawShirt(c, BARE_KIT, s.player.no, { x: cx, y: py, size: ps });
        drawShirt(c, s.club.kit, s.player.no, { x: cx, y: py, size: ps, alpha: clamp(t / 0.45) });
      }
      const k = ease(clamp((t - 0.45) / 0.55));
      const bx = cx + (s.pts % 2 ? 1 : -1) * k * gw * 0.34;
      const by = py + ps * 0.62 + (gy + gh * 0.36 - py - ps * 0.62) * k;
      c.fillStyle = cream;
      c.beginPath();
      c.arc(bx, by, u * (0.045 - 0.021 * k), 0, 7);
      c.fill();
    } else {
      const size = Math.min(W * 0.27, H * 0.24);
      s.history.forEach((r, i) => {
        const back = i % 2 === 1;
        drawShirt(c, r.club?.kit ?? BARE_KIT, r.no, {
          x: cx + (i - 2) * size * 0.66,
          y: H * (back ? 0.44 : 0.58),
          size,
          alpha: r.club ? 1 : 0.4,
        });
      });
      c.fillStyle = cream;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const fs = Math.min((W * 0.8) / lines.join(" ").length / 0.72, H * 0.09);
      c.font = `${fs}px 'Bowlby One', 'Arial Black', sans-serif`;
      c.fillText(lines.join(" ").toUpperCase(), cx, H * 0.2);
    }
  }

  function frame() {
    raf = 0;
    if (!g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = brandColor("ink");
    g.fillRect(0, 0, w, h);
    g.translate(0, -lift * h * 0.5);
    const t = still ? 99 : (performance.now() - started) / 1000;
    paint(g, w, h, scene, t);
    const moving = scene.kind === "shot" ? t < SHOT_S : scene.kind === "cat" ? t < CAT_S : performance.now() - nope < 400;
    if (moving && !still) again();
  }
  const again = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const start = (s: Scene) => {
    scene = s;
    started = performance.now();
    nope = -1e9;
    again();
  };

  const moveBy = (k: number) => {
    lift = k;
    again();
  };
  return {
    flat: true,
    solid: () => false,
    title: () => start({ kind: "title" }),
    score: () => {},
    ask: (_i, player) => {
      left = 1;
      start({ kind: "ask", player });
    },
    nope: () => {
      nope = performance.now();
      again();
    },
    left: (k) => {
      if (Math.abs(k - left) < 0.02 && k > 0) return;
      left = k;
      again();
    },
    frame: (what, room, _height, flat) => {
      const fits = room.bottom - room.top > MIN_ROOM;
      free = fits ? { [what]: room } : {};
      bare = !fits;
      moveBy(fits ? 0 : flat);
    },
    lift: (k) => {
      free = {};
      bare = false;
      moveBy(k);
    },
    shot: (_i, player, pts, club) => {
      start({ kind: "shot", player, pts, club });
      return SHOT_S;
    },
    cat: (_i, player) => {
      start({ kind: "cat", player });
      return CAT_S;
    },
    team: (history, score) => {
      start({ kind: "team", history, score });
      return 0.4;
    },
    skip: (t) => {
      started = performance.now() - t * 1000;
      again();
    },
    photo: async () => {
      const c = document.createElement("canvas");
      c.width = c.height = 900;
      const pg = c.getContext("2d");
      if (!pg) throw new Error("No 2D canvas");
      paint(pg, 900, 900, scene, 99);
      return c.toDataURL("image/jpeg", 0.9);
    },
    icon: () => null,
    cues: () => {
      if (scene.kind === "shot") {
        const crowd = ["", "clap_one", "crowd_small", "crowd_mid", "crowd_big", "crowd_huge"][scene.pts];
        return [
          [0.45, scene.pts > 3 ? "kick_hard" : "kick_soft"],
          [0.95, "net_soft"],
          [1, crowd],
          [1.2, `point_${scene.pts}`],
        ];
      }
      if (scene.kind === "cat") return [[0.4, "cat_meow_low"]];
      return scene.kind === "team" ? [[0, "final_theme"]] : [];
    },
    after: () => {},
    calm: (v) => {
      still = v;
      again();
    },
    size: (nw, nh) => {
      w = nw;
      h = nh;
      again();
    },
    dispose: () => cancelAnimationFrame(raf),
  };
}
