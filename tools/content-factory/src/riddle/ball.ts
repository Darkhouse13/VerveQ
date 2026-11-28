// A real football panel layout, computed rather than drawn: the 12 pentagons sit on an icosahedron's vertices and
// the 20 hexagons on its face centres. The Voronoi cells of those 32 points on the sphere ARE the truncated
// icosahedron (the Telstar), so each texel just asks which centre is nearest and how close the runner-up is (seam).
import * as THREE from "three";

const PHI = (1 + Math.sqrt(5)) / 2;
const norm = (v: number[]) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};

const ICO: number[][] = [];
for (const a of [-1, 1]) for (const b of [-PHI, PHI]) ICO.push(norm([0, a, b]), norm([a, b, 0]), norm([b, 0, a]));
const FACES: number[][] = [];
for (let i = 0; i < 12; i++)
  for (let j = i + 1; j < 12; j++)
    for (let k = j + 1; k < 12; k++) {
      const d = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      const edge = 1 / Math.sqrt(5) + 1e-6; // neighbouring icosahedron vertices have dot = 1/√5
      if (d(ICO[i], ICO[j]) > edge - 2e-6 && d(ICO[j], ICO[k]) > edge - 2e-6 && d(ICO[i], ICO[k]) > edge - 2e-6)
        FACES.push(norm([ICO[i][0] + ICO[j][0] + ICO[k][0], ICO[i][1] + ICO[j][1] + ICO[k][1], ICO[i][2] + ICO[j][2] + ICO[k][2]]));
    }
const CENTRES = [...ICO.map((p) => ({ p, pent: true })), ...FACES.map((p) => ({ p, pent: false }))];

let cached: THREE.CanvasTexture | null = null;
export const ballTexture = (dark = "#141414", light = "#fbf6ee", seam = "#2a2724") => {
  if (cached) return cached;
  const W = 1024,
    H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(W, H);
  const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const [D, L, S] = [hex(dark), hex(light), hex(seam)];
  for (let y = 0; y < H; y++) {
    const lat = Math.PI * (0.5 - (y + 0.5) / H);
    for (let x = 0; x < W; x++) {
      // three.js SphereGeometry UV: u=0 at -x, going round through +z
      const lon = 2 * Math.PI * ((x + 0.5) / W) - Math.PI;
      const v = [-Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
      let b1 = -2,
        b2 = -2,
        pent = false;
      for (const cc of CENTRES) {
        const d = v[0] * cc.p[0] + v[1] * cc.p[1] + v[2] * cc.p[2];
        if (d > b1) {
          b2 = b1;
          b1 = d;
          pent = cc.pent;
        } else if (d > b2) b2 = d;
      }
      const seamW = b1 - b2 < 0.012;
      const col = seamW ? S : pent ? D : L;
      const o = (y * W + x) * 4;
      img.data[o] = col[0];
      img.data[o + 1] = col[1];
      img.data[o + 2] = col[2];
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cached = new THREE.CanvasTexture(c);
  cached.colorSpace = THREE.SRGBColorSpace;
  cached.anisotropy = 8;
  return cached;
};
