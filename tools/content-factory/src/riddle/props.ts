// The riddle props: each clue's object is a thick card cut-out (cream face, ink edge — the brand's neo-brutalist
// card, given depth) with ink and accent layers on top. Drawn in a 200×200 box, y down, centred on (100,100).
// A prop is a stack of layers; every layer is extruded, so details stand proud of the card like stuck-on paper.
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";

export type Ink = "card" | "ink" | "lime" | "orange" | "gold" | "red" | "blue" | "grey";
export const INK: Record<Ink, string> = {
  card: "#fbf3e6",
  ink: "#161514",
  lime: "#c8ff1a",
  orange: "#ff7a00",
  gold: "#ffc21a",
  red: "#ff3b36",
  blue: "#1a8cff",
  grey: "#8d8780",
};
export type Layer = { d: string; fill: Ink; depth?: number };

const ring = (cx: number, cy: number, r: number) => `M${cx - r},${cy} a${r},${r} 0 1,0 ${r * 2},0 a${r},${r} 0 1,0 ${-r * 2},0 Z`;
// the same circle wound the other way: as a second subpath it cuts a hole (nonzero fill)
const hole = (cx: number, cy: number, r: number) => `M${cx - r},${cy} a${r},${r} 0 1,1 ${r * 2},0 a${r},${r} 0 1,1 ${-r * 2},0 Z`;
const rect = (x: number, y: number, w: number, h: number, r = 0) =>
  r === 0
    ? `M${x},${y} H${x + w} V${y + h} H${x} Z`
    : `M${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h} H${x + r} Q${x},${y + h} ${x},${y + h - r} V${y + r} Q${x},${y} ${x + r},${y} Z`;
const line = (x1: number, y1: number, x2: number, y2: number, w = 5) => {
  const dx = x2 - x1,
    dy = y2 - y1,
    l = Math.hypot(dx, dy),
    nx = (-dy / l) * (w / 2),
    ny = (dx / l) * (w / 2);
  return `M${x1 + nx},${y1 + ny} L${x2 + nx},${y2 + ny} L${x2 - nx},${y2 - ny} L${x1 - nx},${y1 - ny} Z`;
};

export const PROPS: Record<string, Layer[]> = {
  // a paper napkin, one corner folded, a contract scrawled on it
  napkin: [
    { d: "M30,40 L170,30 L176,150 L130,172 L36,166 Z", fill: "card" },
    { d: "M130,172 L176,150 L150,142 Z", fill: "grey" },
    { d: line(50, 64, 150, 58, 6), fill: "ink" },
    { d: line(50, 88, 140, 84, 6), fill: "ink" },
    { d: line(50, 112, 120, 109, 6), fill: "ink" },
    { d: "M58,146 C70,126 80,160 92,138 S112,128 124,146 L120,150 C110,138 100,150 92,148 C80,170 70,140 62,150 Z", fill: "blue" },
  ],
  suitcase: [
    { d: rect(28, 62, 144, 104, 14), fill: "card" },
    { d: "M74,62 V42 Q74,32 84,32 H116 Q126,32 126,42 V62 H114 V46 H86 V62 Z", fill: "ink" },
    { d: rect(28, 104, 144, 10), fill: "orange" },
    { d: rect(54, 62, 10, 104), fill: "ink" },
    { d: rect(136, 62, 10, 104), fill: "ink" },
  ],
  trophy: [
    { d: "M60,30 H140 V70 Q140,112 108,122 V148 H128 V168 H72 V148 H92 V122 Q60,112 60,70 Z", fill: "gold" },
    { d: "M60,42 H38 Q30,42 30,52 Q30,86 64,92 L66,80 Q44,76 44,56 H60 Z", fill: "gold" },
    { d: "M140,42 H162 Q170,42 170,52 Q170,86 136,92 L134,80 Q156,76 156,56 H140 Z", fill: "gold" },
    { d: rect(62, 160, 76, 14, 3), fill: "ink" },
    { d: line(84, 48, 84, 84, 7), fill: "card" },
  ],
  boot: [
    { d: "M40,40 H96 L102,104 Q150,108 168,128 Q176,138 168,150 H40 Q30,150 30,140 V50 Q30,40 40,40 Z", fill: "card" },
    { d: "M30,138 H170 Q170,158 160,158 H40 Q30,158 30,148 Z", fill: "ink" },
    { d: line(70, 112, 98, 104, 5), fill: "ink" },
    { d: line(76, 124, 108, 114, 5), fill: "ink" },
    { d: "M40,92 Q80,84 118,120 L110,128 Q78,100 40,104 Z", fill: "lime" },
    { d: ring(56, 168, 7), fill: "ink" },
    { d: ring(96, 168, 7), fill: "ink" },
    { d: ring(140, 168, 7), fill: "ink" },
  ],
  shirt: [
    { d: "M70,30 Q100,46 130,30 L172,52 L156,88 L140,80 V172 H60 V80 L44,88 L28,52 Z", fill: "card" },
    { d: "M70,30 Q100,46 130,30 L124,26 Q100,40 76,26 Z", fill: "ink" },
    { d: "M84,96 H116 L104,118 H118 L92,154 L98,126 H84 Z", fill: "lime" },
  ],
  ticket: [
    { d: `M24,58 H176 V82 ${"A12,12 0 0,0 176,118"} V142 H24 V118 A12,12 0 0,0 24,82 Z`, fill: "card" },
    { d: line(128, 62, 128, 138, 3), fill: "grey" },
    { d: "M44,104 L78,96 L96,74 L104,76 L96,96 L116,92 L122,84 L128,86 L124,98 L118,104 L96,108 L102,126 L94,128 L80,110 L46,114 Z", fill: "ink" },
    { d: rect(140, 76, 22, 8), fill: "orange" },
    { d: rect(140, 94, 22, 8), fill: "orange" },
    { d: rect(140, 112, 22, 8), fill: "orange" },
  ],
  key: [
    { d: `${ring(62, 74, 34)} ${hole(62, 74, 14)}`, fill: "gold" },
    { d: "M90,82 H172 V96 H160 V114 H146 V96 H134 V108 H120 V96 H90 Z", fill: "gold" },
    { d: "M40,104 L28,170 H82 L72,104 Z", fill: "card" },
    { d: rect(40, 132, 36, 6), fill: "ink" },
    { d: rect(44, 146, 28, 6), fill: "ink" },
  ],
  mic: [
    { d: `${rect(74, 24, 52, 84, 26)}`, fill: "grey" },
    { d: "M56,84 Q56,128 100,128 Q144,128 144,84 H132 Q132,116 100,116 Q68,116 68,84 Z", fill: "ink" },
    { d: rect(94, 126, 12, 34), fill: "ink" },
    { d: rect(66, 158, 68, 14, 6), fill: "ink" },
    { d: rect(84, 44, 32, 6), fill: "card" },
    { d: rect(84, 58, 32, 6), fill: "card" },
    { d: rect(84, 72, 32, 6), fill: "card" },
    { d: ring(150, 40, 9), fill: "red" },
  ],
  syringe: [
    { d: rect(46, 82, 100, 36, 6), fill: "card" },
    { d: rect(52, 88, 54, 24, 3), fill: "lime" },
    { d: rect(146, 94, 24, 12), fill: "ink" },
    { d: line(170, 100, 194, 100, 4), fill: "ink" },
    { d: rect(16, 92, 30, 16), fill: "ink" },
    { d: rect(10, 76, 8, 48, 3), fill: "ink" },
    { d: rect(36, 74, 10, 52, 3), fill: "grey" },
    { d: line(70, 82, 70, 94, 3), fill: "ink" },
    { d: line(88, 82, 88, 94, 3), fill: "ink" },
    { d: line(106, 82, 106, 94, 3), fill: "ink" },
    { d: line(124, 82, 124, 94, 3), fill: "ink" },
  ],
  // an electronic ankle tag: a strap and a box with a red light
  tag: [
    { d: `${ring(100, 108, 64)} ${hole(100, 108, 44)}`, fill: "orange" },
    { d: rect(60, 20, 80, 56, 12), fill: "card" },
    { d: ring(118, 48, 10), fill: "red" },
    { d: rect(74, 36, 28, 7), fill: "ink" },
    { d: rect(74, 52, 22, 7), fill: "ink" },
    { d: rect(96, 162, 8, 14), fill: "ink" },
  ],
  // a factory clock card with punched times
  timecard: [
    { d: rect(46, 22, 108, 156, 6), fill: "card" },
    { d: rect(46, 22, 108, 26, 6), fill: "orange" },
    ...[60, 80, 100, 120, 140, 160].flatMap((y) => [
      { d: rect(58, y, 40, 8), fill: "ink" as Ink },
      { d: rect(108, y, 34, 8), fill: "grey" as Ink },
    ]),
  ],
  // a medal on a ribbon
  medal: [
    { d: "M64,20 H96 L112,86 H88 Z", fill: "blue" },
    { d: "M136,20 H104 L88,86 H112 Z", fill: "red" },
    { d: ring(100, 124, 46), fill: "gold" },
    { d: ring(100, 124, 30), fill: "orange" },
    { d: "M100,104 L106,118 L121,119 L109,128 L113,143 L100,134 L87,143 L91,128 L79,119 L94,118 Z", fill: "gold" },
  ],
  // a golden ball on a plinth
  goldenball: [
    { d: ring(100, 80, 58), fill: "gold" },
    { d: "M100,52 L124,68 L116,96 H84 L76,68 Z", fill: "orange" },
    { d: "M68,150 H132 L138,176 H62 Z", fill: "ink" },
    { d: rect(84, 136, 32, 16), fill: "gold" },
  ],
  // a stopwatch
  stopwatch: [
    { d: ring(100, 112, 64), fill: "card" },
    { d: `${ring(100, 112, 64)} ${hole(100, 112, 54)}`, fill: "ink" },
    { d: rect(88, 26, 24, 22, 4), fill: "ink" },
    { d: line(100, 112, 100, 70, 7), fill: "red" },
    { d: line(100, 112, 128, 124, 7), fill: "ink" },
    { d: ring(100, 112, 7), fill: "ink" },
  ],
  // a house: home, family, the place left behind
  house: [
    { d: "M100,26 L176,92 H156 V172 H44 V92 H24 Z", fill: "card" },
    { d: "M100,26 L176,92 H156 L100,44 L44,92 H24 Z", fill: "orange" },
    { d: rect(86, 120, 28, 52), fill: "ink" },
    { d: rect(56, 104, 22, 22), fill: "blue" },
    { d: rect(122, 104, 22, 22), fill: "blue" },
  ],
  // an envelope / letter
  letter: [
    { d: rect(24, 52, 152, 104, 6), fill: "card" },
    { d: "M24,58 L100,112 L176,58 V70 L100,124 L24,70 Z", fill: "ink" },
    { d: rect(140, 64, 24, 28), fill: "red" },
  ],
  // a whistle
  whistle: [
    { d: "M40,92 H120 V80 H160 V108 H136 Q140,150 96,150 Q52,150 52,120 Q40,120 40,108 Z", fill: "grey" },
    { d: ring(96, 120, 18), fill: "ink" },
    { d: rect(122, 84, 34, 8), fill: "ink" },
    { d: `${ring(40, 72, 18)} ${hole(40, 72, 10)}`, fill: "red" },
  ],
  // a goat (Modrić's childhood): a simple side-on silhouette with horns
  goat: [
    { d: "M52,82 Q50,64 70,62 H128 Q140,48 150,50 Q166,52 166,68 Q166,84 152,88 L146,92 V118 L140,154 H128 L130,120 H80 L78,154 H66 L64,118 Q50,112 52,82 Z", fill: "card" },
    { d: "M148,50 Q140,30 128,28 Q142,38 140,52 Z", fill: "ink" },
    { d: "M156,86 L158,104 L150,98 Z", fill: "ink" },
    { d: ring(156, 64, 4), fill: "ink" },
    { d: "M52,82 Q40,76 40,64 Q48,70 54,72 Z", fill: "ink" },
  ],
  // a cheque with a big number on it
  cheque: [
    { d: rect(18, 56, 164, 92, 6), fill: "card" },
    { d: rect(18, 56, 164, 20, 6), fill: "lime" },
    { d: line(34, 98, 120, 98, 5), fill: "ink" },
    { d: line(34, 116, 96, 116, 5), fill: "grey" },
    { d: rect(130, 90, 40, 30, 4), fill: "ink" },
    { d: "M40,134 C52,122 60,142 72,128 S92,124 100,134 L98,138 C90,130 80,140 72,136 C60,150 52,130 44,138 Z", fill: "blue" },
  ],
  // a contract: a sheet, lines of text, a signature, a seal
  contract: [
    { d: "M44,20 H136 L160,44 V180 H44 Z", fill: "card" },
    { d: "M136,20 L160,44 H136 Z", fill: "grey" },
    ...[48, 64, 80, 96, 112].map((y) => ({ d: line(60, y, y === 48 ? 120 : 144, y, 5), fill: "ink" as Ink })),
    { d: "M60,150 C72,136 80,160 92,144 S110,138 120,152 L118,156 C108,144 100,156 92,152 C80,168 72,146 64,154 Z", fill: "blue" },
    { d: ring(140, 154, 14), fill: "red" },
  ],
  // a desk calculator: the accountant he nearly became
  calculator: [
    { d: rect(46, 18, 108, 164, 12), fill: "card" },
    { d: rect(60, 32, 80, 34, 6), fill: "ink" },
    { d: rect(70, 42, 40, 14), fill: "lime" },
    ...[0, 1, 2, 3].flatMap((r) => [0, 1, 2].map((c) => ({ d: rect(62 + c * 27, 80 + r * 24, 21, 17, 4), fill: (r === 3 && c === 2 ? "orange" : "grey") as Ink }))),
  ],
  // a ball (a plain one, for pitch moments)
  ball: [
    { d: ring(100, 100, 70), fill: "card" },
    { d: "M100,72 L126,90 L116,120 H84 L74,90 Z", fill: "ink" },
    { d: "M100,30 L114,40 L100,52 L86,40 Z", fill: "ink" },
    { d: "M168,90 L158,104 L146,92 L156,78 Z", fill: "ink" },
    { d: "M32,90 L42,104 L54,92 L44,78 Z", fill: "ink" },
    { d: "M70,160 L78,146 L92,152 L88,166 Z", fill: "ink" },
    { d: "M130,160 L122,146 L108,152 L112,166 Z", fill: "ink" },
  ],
};

const loader = new SVGLoader();
const cache = new Map<string, { geo: THREE.ExtrudeGeometry; fill: Ink; z: number }[]>();

/** World-unit geometry for a prop: `size` = world width of the 200-unit box. Layers stack 0.02 apart. */
// props drawn lying down that should stand at an angle on the pitch (degrees, counter-clockwise)
const TILT: Record<string, number> = { syringe: 38 };

export const propGeometry = (name: string, size = 2.6) => {
  const key = `${name}@${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const layers = PROPS[name] ?? PROPS.ball;
  const s = size / 200;
  const out = layers.map((l, i) => {
    const data = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${l.d}"/></svg>`);
    const shapes = data.paths.flatMap((p) => SVGLoader.createShapes(p));
    const base = i === 0;
    const depth = (l.depth ?? (base ? 14 : 3)) * s;
    const geo = new THREE.ExtrudeGeometry(shapes, {
      depth,
      bevelEnabled: true,
      bevelThickness: base ? 1.6 * s : 0.6 * s,
      bevelSize: base ? 1.4 * s : 0.5 * s,
      bevelSegments: 2,
      curveSegments: 24,
    });
    // svg y runs down; flip into y-up world units centred on the box
    geo.applyMatrix4(new THREE.Matrix4().makeScale(s, -s, 1));
    geo.applyMatrix4(new THREE.Matrix4().makeTranslation(-100 * s, 100 * s, 0));
    return { geo, fill: l.fill, z: base ? 0 : 14 * s + i * 0.6 * s };
  });
  if (TILT[name]) for (const o of out) o.geo.applyMatrix4(new THREE.Matrix4().makeRotationZ((TILT[name] * Math.PI) / 180));
  // stand every prop on its real lowest point (legs, feet, a plinth), centred on its real width
  const box = new THREE.Box3();
  for (const o of out) {
    o.geo.computeBoundingBox();
    box.union(o.geo.boundingBox!);
  }
  const shift = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, 0);
  for (const o of out) o.geo.applyMatrix4(shift);
  cache.set(key, out);
  return out;
};
