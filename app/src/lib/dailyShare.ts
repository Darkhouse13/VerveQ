/**
 * Pure helpers behind the daily games' share and follow pieces
 * (components/shell/play/whosOlder/DailyShare.tsx, docs/RETURN_LOOP.md).
 */
import type { DailyGame } from "@/components/shell/play/whosOlder/WhosOlderRetention";
import { drawBrandLockup } from "@/lib/brandCanvas";
import { brandColor } from "@/lib/brandTokens";
import roomTall from "@/components/shell/home/img/front-tall.webp";

export const INSTAGRAM_HANDLE = "playverveq";
export const INSTAGRAM_URL = `https://www.instagram.com/${INSTAGRAM_HANDLE}/`;

export const SHARE_UI = {
  older: { ns: "whosOlder", tid: "whos-older", prefix: "whos_older", theme: "theme-older", path: "verveq.com/older" },
  letters: { ns: "missingLetters", tid: "missing-letters", prefix: "missing_letters", theme: "theme-letters", path: "verveq.com/letters" },
  forgotten: { ns: "forgottenClub", tid: "forgotten-club", prefix: "forgotten_club", theme: "theme-ink", path: "verveq.com/forgotten" },
  top10: { ns: "top10", tid: "top-10", prefix: "top_10", theme: "theme-ink", path: "verveq.com/top10" },
} as const;

/** The games shared as a grid and a drawn story. Forgotten Club shares its team photo instead. */
export type StoryGame = Exclude<DailyGame, "forgotten">;

/** The ramp the round games share: three easy, three close, three tight, then one. */
const TIER_BREAKS = [3, 6, 9];
/** Where a new group of squares starts. Top 10's are its board's two columns. */
export const breaksOf = (game: DailyGame): readonly number[] => (game === "top10" ? [5] : TIER_BREAKS);

/** 🟩🟩🟩 🟩🟥🟩 🟥🟩🟥 🟩 — the result grid, grouped by difficulty tier. */
export function tierGrid(history: Array<{ correct: boolean }>, breaks: readonly number[] = TIER_BREAKS): string {
  return history
    .map((r, i) => (breaks.includes(i) ? " " : "") + (r.correct ? "🟩" : "🟥"))
    .join("");
}

/** Opened inside Instagram's in-app browser, or arrived from Instagram. */
export function isInstagramVisitor(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Instagram/i.test(navigator.userAgent) || /instagram\.com/i.test(document.referrer);
}

// ── Standing ───────────────────────────────────────────────────────────────

/** Below this many finishers "better than N%" is noise. */
export const MIN_FINISHERS_FOR_STANDING = 5;
/**
 * Owner decision 7 (VerveQ ONE): "Better than X% of today's players" is shown
 * only when it flatters — X ≥ 50. Below that the streak takes its place, on
 * the result screen and on the story image alike.
 */
export const MIN_STANDING_PCT = 50;

/** The percentage to show, or null when the standing line stays hidden. */
export function visibleStandingPct(standing: { below: number; finishers: number } | null | undefined): number | null {
  if (!standing || standing.finishers < MIN_FINISHERS_FOR_STANDING) return null;
  const pct = Math.round((standing.below / standing.finishers) * 100);
  return pct >= MIN_STANDING_PCT ? pct : null;
}

// ── Story image ────────────────────────────────────────────────────────────

/** The story is set in the attic the games are played in, with the pages' own title face. */
const INK = brandColor("ink");
const CREAM = brandColor("cream");
const LIME = brandColor("lime");

export type StoryInput = {
  game: StoryGame;
  title: string;
  edition: number;
  score: number;
  total: number;
  history: Array<{ correct: boolean }>;
  /** Today's standing; drawn only when `pct` clears MIN_STANDING_PCT. */
  standing: { pct: number; text: string } | null;
  /** The daily streak; drawn in the standing's place when that is hidden. */
  streak: { days: number; text: string } | null;
  cta: string;
};

/** The one status pill the story carries: standing at ≥ 50%, else the streak. */
export function storyStatus(input: Pick<StoryInput, "standing" | "streak">): string | null {
  if (input.standing && input.standing.pct >= MIN_STANDING_PCT) return input.standing.text;
  if (input.streak && input.streak.days > 0) return input.streak.text;
  return null;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The attic behind the story, dimmed so type reads on it. Without it (a lost connection) the ground stays ink. */
async function drawRoom(ctx: CanvasRenderingContext2D, w: number, h: number): Promise<void> {
  const room = new Image();
  room.src = roomTall;
  try {
    if (!room.decode) return;
    await room.decode();
  } catch {
    return;
  }
  const k = Math.max(w / room.naturalWidth, h / room.naturalHeight);
  const dw = room.naturalWidth * k, dh = room.naturalHeight * k;
  ctx.drawImage(room, (w - dw) / 2, (h - dh) / 2, dw, dh);
  ctx.globalAlpha = 0.52;
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
}

/** Shrinks the font until `text` fits `maxWidth`. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, maxWidth: number) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > 20 && ctx.measureText(text).width > maxWidth) {
    s -= 4;
    ctx.font = `${weight} ${s}px ${family}`;
  }
}

/**
 * 1080×1920, everything inside the reels' safe zone (top 220 / bottom 320 /
 * sides 60) so Instagram's story chrome never covers the score.
 */
export async function renderStoryImage(input: StoryInput): Promise<Blob> {
  const W = 1080, H = 1920, SIDE = 60, TOP = 220, BOTTOM = 320;
  const HEAD = "'Space Grotesk', sans-serif";
  const DISPLAY = "'Bowlby One', 'Arial Black', sans-serif";
  const MONO = "'JetBrains Mono', monospace";
  try {
    await Promise.all([document.fonts.load(`700 100px ${HEAD}`), document.fonts.load(`700 40px ${MONO}`), document.fonts.load(`400 100px ${DISPLAY}`)]);
  } catch {
    // A missing webfont falls back to the stack; the image still renders.
  }
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  await drawRoom(ctx, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Brand lockup + game title
  drawBrandLockup(ctx, { x: W / 2, y: TOP + 50, cap: 40, align: "center" });
  ctx.fillStyle = CREAM;
  fitFont(ctx, input.title.toUpperCase(), 400, 104, DISPLAY, W - SIDE * 2);
  ctx.fillText(input.title.toUpperCase(), W / 2, TOP + 190);
  ctx.font = `700 52px ${MONO}`;
  ctx.fillText(`#${input.edition}`, W / 2, TOP + 270);

  // The score, as large as the picture allows.
  const cy = TOP + 340, ch = 420;
  const scoreText = String(input.score);
  const totalText = `/${input.total}`;
  ctx.font = `400 330px ${DISPLAY}`;
  const scoreW = ctx.measureText(scoreText).width;
  ctx.font = `400 130px ${DISPLAY}`;
  const totalW = ctx.measureText(totalText).width;
  const startX = W / 2 - (scoreW + totalW) / 2;
  ctx.textAlign = "left";
  ctx.shadowColor = INK;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = CREAM;
  ctx.font = `400 330px ${DISPLAY}`;
  ctx.fillText(scoreText, startX, cy + 330);
  ctx.font = `400 130px ${DISPLAY}`;
  ctx.fillText(totalText, startX + scoreW, cy + 330);
  ctx.shadowColor = "transparent";
  ctx.shadowOffsetY = 0;
  ctx.textAlign = "center";

  // The grid, grouped by tier.
  const n = input.history.length;
  const breaks = breaksOf(input.game);
  const groups = n > 0 ? breaks.filter((b) => b < n).length : 0;
  const sq = 64, gap = 14, groupGap = 40;
  const gridW = n * sq + (n - 1 - groups) * gap + groups * groupGap;
  let gx = W / 2 - gridW / 2;
  const gy = cy + ch + 90;
  input.history.forEach((h, i) => {
    if (breaks.includes(i)) gx += groupGap - gap;
    ctx.fillStyle = h.correct ? brandColor("right") : brandColor("wrong");
    roundRect(ctx, gx, gy, sq, sq, 12);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    gx += sq + gap;
  });

  // Status pill: the standing when it flatters, else the streak (decision 7).
  let y = gy + sq + 110;
  const status = storyStatus(input);
  if (status) {
    ctx.font = `700 46px ${HEAD}`;
    const tw = Math.min(ctx.measureText(status).width, W - SIDE * 2 - 80);
    const pw = tw + 80, ph = 92;
    ctx.fillStyle = CREAM;
    roundRect(ctx, W / 2 - pw / 2, y - 64, pw, ph, ph / 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = INK;
    fitFont(ctx, status, 700, 46, HEAD, W - SIDE * 2 - 80);
    ctx.fillText(status, W / 2, y);
    y += 140;
  }

  // CTA + link, kept above the bottom safe strip.
  const footY = Math.min(Math.max(y + 60, H - BOTTOM - 130), H - BOTTOM - 70);
  ctx.fillStyle = CREAM;
  fitFont(ctx, input.cta, 700, 64, HEAD, W - SIDE * 2);
  ctx.fillText(input.cta, W / 2, footY);
  ctx.fillStyle = LIME;
  ctx.font = `700 48px ${MONO}`;
  ctx.fillText(SHARE_UI[input.game].path, W / 2, footY + 80);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png"),
  );
}

/**
 * Inside Instagram's in-app browser itself (user agent only). The streak-link
 * offer shows only here: this is the browser a player leaves, and their streak
 * stays behind unless they carry it out.
 */
export function isInstagramInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Instagram/i.test(navigator.userAgent);
}

/** The link that carries a streak to another browser (docs/RETURN_LOOP.md part C). */
export function streakLinkUrl(base: string, game: DailyGame, token: string): string {
  // A game's key is its short link: /older, /letters, /forgotten, /top10.
  return `${base}/${game}?st=${token}&ref=streak_link`;
}
