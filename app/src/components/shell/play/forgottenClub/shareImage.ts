/**
 * The picture a finished day is shared as: the team photo as a printed
 * snapshot, the title won, the score, and where to play. 1080 × 1350, the
 * tallest a feed shows whole; a story letterboxes it on ink.
 */
import { brandColor } from "@/lib/brandTokens";
import { drawBrandLockup } from "@/lib/brandCanvas";

const W = 1080;
const H = 1350;
const DISPLAY = "'Bowlby One', 'Arial Black', sans-serif";
const PAPER = "antiquewhite";

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("photo failed"));
    img.src = src;
  });
}

function fit(g: CanvasRenderingContext2D, text: string, font: (px: number) => string, px: number, max: number) {
  let size = px;
  g.font = font(size);
  while (g.measureText(text).width > max && size > 20) g.font = font((size -= 2));
}

export async function renderPhotoCard(input: {
  /** Data URL of the square team photo. */
  photo: string;
  /** "Forgotten Club #12" */
  eyebrow: string;
  rank: string;
  score: string;
  cta: string;
  path: string;
}): Promise<Blob> {
  const photo = await load(input.photo);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  if (!g) throw new Error("No 2D canvas");
  g.fillStyle = brandColor("ink");
  g.fillRect(0, 0, W, H);
  drawBrandLockup(g, { x: W / 2, y: 92, cap: 34, align: "center" });

  g.save();
  g.translate(W / 2, 630);
  g.rotate(-0.022);
  g.fillStyle = PAPER;
  g.fillRect(-440, -480, 880, 1010);
  g.drawImage(photo, -412, -452, 824, 824);
  g.fillStyle = brandColor("ink");
  g.textBaseline = "alphabetic";
  g.textAlign = "right";
  g.font = `76px ${DISPLAY}`;
  g.fillText(input.score, 408, 478);
  const scoreW = g.measureText(input.score).width;
  g.textAlign = "left";
  fit(g, input.rank.toUpperCase(), (px) => `${px}px ${DISPLAY}`, 58, 780 - scoreW);
  g.fillText(input.rank.toUpperCase(), -408, 452);
  g.font = "700 30px 'Space Grotesk', sans-serif";
  g.fillText(input.eyebrow, -408, 498);
  g.restore();

  g.textAlign = "center";
  g.fillStyle = brandColor("cream");
  fit(g, input.cta, (px) => `700 ${px}px 'Space Grotesk', sans-serif`, 44, W - 120);
  g.fillText(input.cta, W / 2, 1240);
  g.fillStyle = brandColor("lime");
  g.font = "700 38px 'JetBrains Mono', monospace";
  g.fillText(input.path, W / 2, 1300);

  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/jpeg", 0.9),
  );
}
