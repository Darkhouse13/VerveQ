/**
 * The square code a phone's camera reads, for a room's address and nothing
 * longer: one size (version 3, level M, 29 by 29), up to 42 plain characters.
 * Written here because a package for it does forty sizes; read back by an
 * independent reader before it shipped, and pinned in scanCode.test.ts.
 */
export const SCAN_SIZE = 29;
const DATA = 44;
const CHECK = 26;
const MOST = 42;

// Arithmetic in GF(256), the field the check bytes live in.
const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = x & 128 ? (x << 1) ^ 0x11d : x << 1;
}
const times = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function checkBytes(data: number[]): number[] {
  let poly = [1];
  for (let i = 0; i < CHECK; i++) {
    const next = [...poly, 0];
    poly.forEach((c, k) => (next[k + 1] ^= times(c, EXP[i])));
    poly = next;
  }
  const rest = [...data, ...Array<number>(CHECK).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i];
    poly.forEach((c, k) => (rest[i + k] ^= times(c, lead)));
  }
  return rest.slice(data.length);
}

function codewords(text: string): number[] {
  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  put(4, 4);
  put(text.length, 8);
  for (const c of text) put(c.charCodeAt(0), 8);
  put(0, 4);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 0xec; data.length < DATA; pad ^= 0xec ^ 0x11) data.push(pad);
  return [...data, ...checkBytes(data)];
}

const MASKS: Array<(r: number, c: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** How hard a pattern is to read: long runs, solid blocks, and shapes that look like a corner square. */
function penalty(m: boolean[][]): number {
  let cost = 0;
  let dark = 0;
  const lines = [...m, ...m.map((_, c) => m.map((row) => row[c]))].map((l) => l.map(Number).join(""));
  for (const line of lines) {
    for (const run of line.match(/0{5,}|1{5,}/g) ?? []) cost += run.length - 2;
    for (let i = 0; i + 11 <= SCAN_SIZE; i++) {
      const at = line.slice(i, i + 11);
      if (at === "10111010000" || at === "00001011101") cost += 40;
    }
  }
  m.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v) dark++;
      if (r && c && v === m[r - 1][c] && v === row[c - 1] && v === m[r - 1][c - 1]) cost += 3;
    }),
  );
  return cost + 10 * Math.floor(Math.abs((dark * 20) / SCAN_SIZE ** 2 - 10));
}

/** Rows of dark (true) and light squares, or null for an address this size cannot hold. */
export function scanCode(text: string): boolean[][] | null {
  if (text.length > MOST || /[^\x20-\x7e]/.test(text)) return null;
  const n = SCAN_SIZE;
  const base: Array<Array<boolean | null>> = Array.from({ length: n }, () => Array<boolean | null>(n).fill(null));
  // Three corner squares with their light border, one small square, two dotted lines.
  for (const [top, left] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        if (base[top + r]?.[left + c] === undefined) continue;
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        base[top + r][left + c] = ring !== 2 && ring !== 4;
      }
    }
  }
  for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) base[22 + r][22 + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
  for (let i = 8; i < n - 8; i++) base[6][i] = base[i][6] = i % 2 === 0;

  // Where the fifteen bits that name the level and the mask go, twice.
  const names: Array<[[number, number], [number, number]]> = Array.from({ length: 15 }, (_, i) => [
    i < 6 ? [i, 8] : i < 8 ? [i + 1, 8] : i === 8 ? [8, 7] : [8, 14 - i],
    i < 8 ? [8, n - 1 - i] : [n - 15 + i, 8],
  ]);
  for (const pair of names) for (const [r, c] of pair) base[r][c] = false;
  base[n - 8][8] = true;

  const bits = codewords(text).flatMap((w) => Array.from({ length: 8 }, (_, i) => ((w >> (7 - i)) & 1) === 1));
  const path: Array<[number, number]> = [];
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let k = 0; k < n; k++) {
      const r = up ? n - 1 - k : k;
      for (const c of [right, right - 1]) if (base[r][c] === null) path.push([r, c]);
    }
  }

  let best: boolean[][] | null = null;
  let least = Infinity;
  MASKS.forEach((mask, id) => {
    const m = base.map((row) => row.map((v) => v === true));
    path.forEach(([r, c], i) => (m[r][c] = (bits[i] ?? false) !== mask(r, c)));
    let rest = id << 10;
    for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
    const name = ((id << 10) | rest) ^ 0x5412;
    names.forEach((pair, i) => {
      for (const [r, c] of pair) m[r][c] = ((name >> i) & 1) === 1;
    });
    const cost = penalty(m);
    if (cost < least) [least, best] = [cost, m];
  });
  return best;
}
