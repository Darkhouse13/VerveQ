// The 3D stage: a night pitch under one floodlight. The ball is the lead actor — it has no face, so (Luxo Jr.)
// every feeling is timing: it looks up before each clue falls, flinches when it lands, hops over out of curiosity,
// trembles at the lock-in and leaps at the reveal. Each clue's prop is a thick card cut-out that drops in on an arc,
// squashes on landing and, when the next clue arrives, retires to the back row (staging: one idea at a time).
import React, { useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { act, arc3, breathe, clamp, EIO, hit, hop, lerp, MASS, settle, SNAP, type P3 } from "./acting";
import { ballTexture } from "./ball";
import { clueTimes, HOOK_PROP_BEAT, lockTicks, revealTimes } from "./events";
import { INK, propGeometry } from "./props";
import type { Beat, Edition } from "./timeline";
import { interpolate } from "remotion";

const R = 0.42; // ball radius
const BALL_HOME: P3 = [-0.66, 0, 0.4];
const SHOW: P3 = [0.52, 0, 0]; // where the current clue's prop stands
const BACK = (n: number): P3 => [[-1.6, -0.8, 0, 0.8, 1.6][n], 0, -2.6]; // the hook's object + four clues
const PROP_SIZE = 1.45;

const ease01 = (t: number, a: number, d: number, e = EIO) => interpolate(t, [a, a + d], [0, 1], { ...clamp, easing: e });

const pitchTexture = () => {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 2048;
  const g = c.getContext("2d")!;
  const stripes = 16;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? "#123a1f" : "#0f321a";
    g.fillRect(0, (i * c.height) / stripes, c.width, c.height / stripes);
  }
  // grain so the light reads as grass, not plastic
  const img = g.getImageData(0, 0, c.width, c.height);
  let s = 12345;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const n = ((s / 2147483648) - 0.5) * 18;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = "rgba(240,236,226,0.85)";
  g.lineWidth = 7;
  // halfway line + centre circle + spot (the ball starts on the spot)
  g.beginPath();
  g.moveTo(0, 1024);
  g.lineTo(2048, 1024);
  g.stroke();
  g.beginPath();
  g.arc(1024, 1024, 150, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "rgba(240,236,226,0.85)";
  g.beginPath();
  g.arc(1024, 1024, 9, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};

const Environment: React.FC = () => {
  const { gl, scene } = useThree();
  useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.12;
    scene.fog = new THREE.Fog("#070807", 9, 17);
  }, [gl, scene]);
  return null;
};

const Camera: React.FC<{ pos: P3; look: P3; fov: number }> = ({ pos, look, fov }) => {
  const { camera } = useThree();
  camera.position.set(...pos);
  (camera as THREE.PerspectiveCamera).fov = fov;
  camera.lookAt(...look);
  camera.updateProjectionMatrix();
  return null;
};

/** One prop: layers of extruded card, all casting and receiving shadows. */
const Prop: React.FC<{ name: string; pos: P3; rot: P3; sx: number; sy: number; scale: number; emissive?: number }> = ({ name, pos, rot, sx, sy, scale, emissive = 0 }) => {
  const layers = useMemo(() => propGeometry(name, PROP_SIZE), [name]);
  const mats = useMemo(
    () =>
      layers.map((l) => [
        new THREE.MeshStandardMaterial({ color: INK[l.fill], roughness: l.fill === "gold" ? 0.38 : 0.8, metalness: l.fill === "gold" ? 0.22 : 0 }),
        new THREE.MeshStandardMaterial({ color: INK.ink, roughness: 0.9 }), // the cut edge is ink: the brand card, given depth
      ]),
    [layers],
  );
  // paper glows a little with the light it catches (bounce), more at the reveal
  for (const [face] of mats) face.emissive.set(face.color).multiplyScalar(0.12 + emissive * 0.35);
  // the geometry's pivot is its lowest point, so a landing squash spreads along the pitch
  return (
    <group position={pos} rotation={rot} scale={[scale * sx, scale * sy, scale]}>
      {layers.map((l, i) => (
        <mesh key={i} geometry={l.geo} material={mats[i]} position={[0, 0, l.z]} castShadow receiveShadow />
      ))}
    </group>
  );
};

const LIGHT: P3 = [1.6, 9.5, 5.2];

/** The floodlight's beam: an open cone, additive, fading toward the pitch and at its edges — haze made visible. */
const Beam: React.FC<{ strength: number }> = ({ strength }) => {
  const { geo, mat } = useMemo(() => {
    const len = Math.hypot(...LIGHT);
    const geo = new THREE.ConeGeometry(Math.tan(0.3) * len * 1.05, len, 64, 1, true);
    geo.translate(0, -len / 2, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { k: { value: 1 } },
      vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
        void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float k; varying float vY; varying vec3 vN; varying vec3 vV;
        void main(){ float rim = pow(abs(dot(vN,vV)), 1.6); float fall = pow(vY, 1.4); gl_FragColor = vec4(vec3(1.,.95,.86) * 0.055 * k * rim * fall, 1.); }`,
    });
    return { geo, mat };
  }, []);
  mat.uniforms.k.value = strength;
  const dir = new THREE.Vector3(...LIGHT).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  return <mesh geometry={geo} material={mat} position={LIGHT} quaternion={q} />;
};

/** Dust drifting in the light: secondary action, so the frame is never dead still. */
const Dust: React.FC<{ t: number }> = ({ t }) => {
  const { geo, base } = useMemo(() => {
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const n = 260;
    const base = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const y = r() * 4.2;
      const spread = 0.4 + y * 0.28;
      base.set([LIGHT[0] * (y / 9.5) + (r() - 0.5) * 2 * spread, y, LIGHT[2] * (y / 9.5) + (r() - 0.5) * 2 * spread, r() * 6.28], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return { geo, base };
  }, []);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < base.length / 4; i++) {
    const ph = base[i * 4 + 3];
    pos.setXYZ(i, base[i * 4] + Math.sin(t * 0.35 + ph) * 0.12, (base[i * 4 + 1] + t * 0.06) % 4.2, base[i * 4 + 2] + Math.cos(t * 0.3 + ph * 1.3) * 0.12);
  }
  pos.needsUpdate = true;
  return (
    <points geometry={geo}>
      <pointsMaterial size={0.022} color="#fff6e0" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
};

export const Stage3D: React.FC<{ t: number; beats: Beat[]; ed: Edition }> = ({ t, beats, ed }) => {
  const ballTex = useMemo(() => ballTexture(), []);
  const pitch = useMemo(() => pitchTexture(), []);
  const clues = beats.filter((b) => b.kind === "clue");
  const lock = beats.find((b) => b.kind === "lock")!;
  const rev = beats.find((b) => b.kind === "reveal")!;
  const closer = beats.find((b) => b.kind === "closer")!;
  const rt = revealTimes(rev);

  // ── the ball ──────────────────────────────────────────────────────────────
  // the props in order of arrival: the hook's object (already falling on frame 0), then the four clues
  const hookBeat = { ...HOOK_PROP_BEAT, voAt: 0.9 } as Beat;
  const arrivals = [hookBeat, ...clues];
  let bx = BALL_HOME[0];
  let lift = 0;
  let sy = 1;
  let tiltX = 0;
  for (const b of arrivals) {
    const c = clueTimes(b);
    // looks up (anticipation): tilt back and crouch a touch
    const look = ease01(t, c.look, 0.22) - ease01(t, c.land + 0.1, 0.35);
    tiltX -= 0.35 * look;
    sy *= 1 - 0.06 * look;
    // flinch when the prop lands — snaps away in one inbetween, drifts back
    bx -= hit(t, c.land, 0.2, MASS.light);
    sy *= 1 - settle(t, c.land, 0.1, 3.2, 7);
    // curiosity: one small hop toward it
    const h = hop(t, c.hopToward, 0.32, MASS.light);
    lift += h.lift;
    sy *= h.sy;
  }
  // the lock-in: trembling, a squash on every tick
  const lockOn = ease01(t, lock.start, 0.2) - ease01(t, rev.start - 0.05, 0.1);
  bx += lockOn * Math.sin(t * 70) * 0.012;
  for (const tk of lockTicks(lock)) sy *= 1 - settle(t, tk, 0.14, 4, 9);
  // the reveal: a leap, slow at the top (slow in & out), stretch on the way
  const leap = hop(t, rt.launch, 1.05, MASS.light, 3.1);
  lift += leap.lift;
  sy *= leap.sy;
  // the closer: two happy hops, the second smaller and later (no twins)
  const h1 = hop(t, closer.start + 0.4, 0.42, MASS.light);
  const h2 = hop(t, closer.start + 1.05, 0.24, MASS.light);
  lift += h1.lift + h2.lift;
  sy *= h1.sy * h2.sy;
  const roll = (bx - BALL_HOME[0]) / R; // it rolls as it moves: no sliding
  const bs = breathe(t, 0.4, 0.008);
  const sxz = 1 / Math.sqrt(Math.max(0.5, sy));

  // ── the props ─────────────────────────────────────────────────────────────
  const props = arrivals.map((b, i) => {
    const c = clueTimes(b);
    const side = i % 2 ? -1 : 1;
    const fall = ease01(t, c.drop, c.land - c.drop, SNAP);
    const from: P3 = [SHOW[0] + side * 1.4, 4.6, SHOW[2] - 0.6];
    let p = arc3(from, SHOW, fall, 0.08);
    let rz = (1 - fall) * side * 0.9;
    let ry = -0.42 + (1 - fall) * side * 1.2;
    const sq = settle(t, c.land, 0.2, 3.4, 6.5); // landing squash, follow-through wobble
    let sY = 1 - sq,
      sX = 1 + sq * 0.8;
    rz += settle(t, c.land + 0.04, 0.09, 2.2, 4) * side; // the top sways after the bottom stops: overlap
    ry += Math.sin(t * 0.9 + i) * 0.05 * fall; // a living prop never freezes
    let scale = 1;
    // retire to the back row when the next clue arrives
    const next = arrivals[i + 1] ?? lock;
    const k = Math.min(1.04, Math.max(0, act(t, next.start + 0.08, MASS.medium)));
    if (k > 0) {
      p = arc3(p, BACK(i), Math.min(1, k), 0.35);
      scale = lerp(1, 0.62, Math.min(1, k));
      ry = lerp(ry, 0, Math.min(1, k));
      rz = lerp(rz, 0, Math.min(1, k));
    }
    // the reveal: every clue hops in turn (overlapping action; uneven delays so no two move as twins)
    const ph = hop(t, rt.launch + [0.14, 0.22, 0.35, 0.41, 0.53][i], 0.55, MASS.light);
    p = [p[0], p[1] + ph.lift, p[2]];
    sY *= ph.sy;
    sX /= Math.sqrt(ph.sy);
    const visible = t >= c.drop - 0.05;
    return { name: i === 0 ? ed.hook.prop : ed.clues[i - 1].prop, p, rot: [0, ry, rz] as P3, sX, sY, scale, visible, glow: ease01(t, rt.apex, 0.2) - ease01(t, rt.land + 0.4, 0.8) };
  });

  // ── camera: staging — it pushes in on whatever is acting ─────────────────
  // already close on frame 0 (the object is landing), easing back to the stage over the hook line
  const crane = ease01(t, 0, 3.2);
  let cz = lerp(6.9, 7.9, crane),
    cy = lerp(2.2, 2.75, crane),
    cx = 0;
  for (const b of clues) {
    const u = interpolate(t, [b.start, b.end], [0, 1], clamp);
    if (t >= b.start && t < b.end) {
      cz -= 0.6 * EIO(u);
      cx = 0.22 * Math.sin(Math.PI * u) * ((b.n ?? 1) % 2 ? 1 : 0.4); // drift toward the prop: it is the clue
    }
  }
  const push = ease01(t, lock.start, lock.end - lock.start);
  cz = lerp(cz, 6.1, push);
  cy = lerp(cy, 2.05, push);
  cx = lerp(cx, BALL_HOME[0] * 0.5, push);
  const pull = ease01(t, rev.start + 0.05, 0.55, SNAP);
  cz = lerp(cz, 8.6, pull);
  cy = lerp(cy, 3.1, pull);
  cx = lerp(cx, 0, pull);
  const shake = Math.exp(-6 * Math.max(0, t - rt.land)) * (t > rt.land ? 1 : 0);
  cx += shake * Math.sin(t * 61) * 0.06;
  cy += shake * Math.cos(t * 53) * 0.05;
  const orbit = ease01(t, closer.start, closer.end - closer.start);
  cx += Math.sin(orbit * 1.4) * 0.9;
  // at the reveal the camera tilts up so the stage sits low, under the name tiles and chips
  // during the hook the camera tilts up so the stage sits low, under the giant hook line
  const hookTilt = 1 - ease01(t, clues[0].start - 0.5, 0.9);
  const look: P3 = [lerp(0, BALL_HOME[0] * 0.6, push * (1 - pull)), lerp(lerp(0.42, 0.4, push), 1.15, pull) + 0.75 * hookTilt, 0];

  // ── light: the floodlight flares at the reveal apex ──────────────────────
  const flare = ease01(t, rt.apex - 0.08, 0.12) - ease01(t, rt.apex + 0.1, 1.1);
  const lockDim = lockOn * 0.35;

  return (
    <>
      <color attach="background" args={["#070807"]} />
      <Environment />
      <Camera pos={[cx, cy, cz]} look={look} fov={38} />
      <ambientLight intensity={0.05 * (1 - lockDim)} />
      {/* a soft key from the camera side, so card faces read (the floodlight only grazes them) */}
      <spotLight position={[0.6, 3.2, 7.5]} angle={0.42} penumbra={1} intensity={2.6 * (1 - lockDim * 0.5)} decay={0} color="#ffe9cf" />
      <Beam strength={1 - lockDim * 0.6 + flare * 1.2} />
      <Dust t={t} />
      <spotLight
        position={LIGHT}
        angle={0.3}
        penumbra={0.85}
        decay={1.6}
        intensity={(260 + flare * 520) * (1 - lockDim * 0.4)}
        color="#fff3df"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-radius={6}
      />
      {/* lime rim from behind-left: the brand, as light */}
      <spotLight position={[-4.5, 3.2, -4]} angle={0.5} penumbra={0.9} intensity={70 + flare * 160} color="#c8ff1a" />
      <pointLight position={[BALL_HOME[0], 0.25, 1.2]} intensity={flare * 14} color="#c8ff1a" distance={4} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial map={pitch} roughness={0.96} />
      </mesh>

      <group position={[bx, lift + R * sy * bs, BALL_HOME[2]]} rotation={[tiltX, 0, 0]} scale={[sxz * bs, sy * bs, sxz * bs]}>
        <mesh castShadow rotation={[0, 0.5, -roll]}>
          <sphereGeometry args={[R, 96, 64]} />
          <meshStandardMaterial map={ballTex} roughness={0.42} />
        </mesh>
      </group>

      {props.map((p, i) => (p.visible ? <Prop key={i} name={p.name} pos={p.p} rot={p.rot} sx={p.sX} sy={p.sY} scale={p.scale} emissive={p.glow} /> : null))}
    </>
  );
};
