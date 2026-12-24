/**
 * Kits drawn in 2D: the stickers' backing and, without WebGL, the shirts
 * themselves (the flat stage, its team photo). Kit colors are the clubs' own
 * and come from the server with the reveal.
 */
import { brandColor } from "@/lib/brandTokens";
import type { Kit } from "./types";

/** The unpainted toy's shirt: a player whose club is not known yet, or was not remembered. */
export const BARE_KIT: Kit = { p: "plain", a: "gray", b: "gray", s: "gray", k: "gray" };

type Rgb = [number, number, number];

function rgbOf(color: string): Rgb {
  const n = parseInt(color.slice(1), 16);
  return Number.isNaN(n) ? [128, 128, 128] : [n >> 16, (n >> 8) & 255, n & 255];
}

const mixed = (a: Rgb, b: Rgb, k: number) => `rgb(${a.map((v, i) => Math.round(v * (1 - k) + b[i] * k)).join(",")})`;
const luma = ([r, g, b]: Rgb) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;

function outline(g: CanvasRenderingContext2D) {
  g.beginPath();
  g.moveTo(-24, -46);
  g.quadraticCurveTo(0, -30, 24, -46);
  g.lineTo(52, -34);
  g.lineTo(68, 0);
  g.lineTo(44, 12);
  g.lineTo(38, 0);
  g.lineTo(38, 54);
  g.lineTo(-38, 54);
  g.lineTo(-38, 0);
  g.lineTo(-44, 12);
  g.lineTo(-68, 0);
  g.lineTo(-52, -34);
  g.closePath();
}

/** One shirt centred on (x, y); `size` is its height in px. */
export function drawShirt(
  g: CanvasRenderingContext2D,
  kit: Kit,
  no: number | null,
  { x, y, size, alpha = 1 }: { x: number; y: number; size: number; alpha?: number },
): void {
  const k = size / 100;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.scale(k, k);
  outline(g);
  g.save();
  g.clip();
  g.fillStyle = kit.a;
  g.fillRect(-70, -50, 140, 110);
  g.fillStyle = kit.b;
  if (kit.p === "stripes") for (let i = -3; i <= 3; i += 2) g.fillRect(i * 11 - 5.5, -50, 11, 110);
  else if (kit.p === "hoops") for (let i = 0; i < 4; i++) g.fillRect(-70, -34 + i * 24, 140, 12);
  else if (kit.p === "halves") g.fillRect(0, -50, 70, 110);
  else if (kit.p === "sleeves") {
    g.fillRect(-70, -50, 32, 110);
    g.fillRect(38, -50, 32, 110);
  }
  g.restore();
  g.lineWidth = 3;
  g.strokeStyle = brandColor("ink");
  g.stroke();
  if (no !== null) {
    g.font = "44px 'Bowlby One', 'Arial Black', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const pale = luma(rgbOf(kit.a)) > 0.5;
    g.lineWidth = 7;
    g.lineJoin = "round";
    g.strokeStyle = pale ? brandColor("cream") : brandColor("ink");
    g.fillStyle = pale ? brandColor("ink") : brandColor("cream");
    g.strokeText(String(no), 0, 16);
    g.fillText(String(no), 0, 16);
  }
  g.restore();
}

/** A football sticker: rays in the club's color behind the figure (or its shirt). */
export function sticker(figure: HTMLCanvasElement | null, kit: Kit, no: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 176;
  const g = c.getContext("2d");
  if (!g) return c;
  const main = rgbOf(kit.a);
  const pale = luma(main) > 0.42;
  const ground: Rgb = pale ? [18, 18, 24] : [255, 247, 240];
  g.fillStyle = mixed(main, ground, pale ? 0.72 : 0.74);
  g.fillRect(0, 0, 176, 176);
  g.fillStyle = mixed(main, ground, 0.6);
  g.beginPath();
  for (let a = 0; a < 12; a += 2) {
    g.moveTo(88, 96);
    g.arc(88, 96, 140, (a * Math.PI) / 6 + 0.2, ((a + 1) * Math.PI) / 6 + 0.2);
  }
  g.fill();
  if (figure) g.drawImage(figure, 0, 0);
  else drawShirt(g, kit, no, { x: 88, y: 90, size: 112 });
  return c;
}
