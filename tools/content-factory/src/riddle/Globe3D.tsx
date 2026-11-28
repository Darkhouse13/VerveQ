// The documentary stage: a real Earth (NASA Blue Marble, graded down to a night-documentary look) with Natural Earth
// hairline borders, an atmosphere rim, a star field, sharp regional patches for close-ups, the player's journey as
// great-circle arcs that draw ahead of the camera, and pulsing city markers. All grading happens in the shader.
import React, { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import { continueRender, delayRender, staticFile } from "remotion";
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { cameraAt, City, greatCircle, ll, makeCamera, Shot } from "./globe";

export type Leg = { from: City; to: City; at: number; dur: number };
export type Patch = { name: string; w: number; s: number; e: number; n: number };

const useTextures = (urls: string[]) => {
  const [tex, setTex] = useState<THREE.Texture[] | null>(null);
  const [handle] = useState(() => delayRender(`globe textures ${urls.join(",")}`));
  const { advance } = useThree();
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    Promise.all(urls.map((u) => loader.loadAsync(u))).then((ts) => {
      for (const t of ts) {
        t.anisotropy = 16;
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.colorSpace = THREE.SRGBColorSpace;
      }
      setTex(ts);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the canvas only redraws on frame changes: once the textures are in, draw with them, THEN release the frame
  useEffect(() => {
    if (!tex) return;
    requestAnimationFrame(() => {
      advance(performance.now());
      requestAnimationFrame(() => continueRender(handle));
    });
  }, [tex]); // eslint-disable-line react-hooks/exhaustive-deps
  return tex;
};

const EARTH_VS = `varying vec2 vUv; varying vec3 vN; varying vec3 vView;
void main(){ vUv = uv; vN = normalize(position); vec4 mv = modelViewMatrix*vec4(position,1.); vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix*mv; }`;
const EARTH_FS = `uniform sampler2D map; uniform sampler2D borders; uniform vec3 sun; uniform float borderK; uniform float opacity;
varying vec2 vUv; varying vec3 vN; varying vec3 vView;
void main(){
  vec3 c = texture2D(map, vUv).rgb;
  float l = dot(c, vec3(.299,.587,.114));
  c = mix(vec3(l), c, 0.62);                       // desaturate a little: documentary, not travel brochure
  c = pow(c, vec3(0.92)) * 1.3;                     // lift the land: the picture has to carry the frame
  c *= vec3(0.9, 0.97, 1.08);                       // cool grade
  float day = smoothstep(-0.35, 0.55, dot(vN, sun));
  c *= 0.45 + 0.7 * day;                            // a soft terminator: the far side of the world in the dark
  float b = texture2D(borders, vUv).r;
  c = mix(c, vec3(0.80, 1.0, 0.12), b * borderK);   // hairline borders in the brand lime, faint
  gl_FragColor = vec4(c, opacity);
}`;

const ATMO_FS = `varying vec3 vN; varying vec3 vView; uniform vec3 sun;
void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(vView))), 3.2);
  float lit = 0.35 + 0.65 * smoothstep(-0.4, 0.6, dot(vN, sun));
  gl_FragColor = vec4(vec3(0.38, 0.62, 1.0) * f * 1.25 * lit, f); }`;
const ATMO_VS = `varying vec3 vN; varying vec3 vView;
void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vView = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`;

const SUN = new THREE.Vector3(0.55, 0.45, 0.7).normalize(); // re-aimed every frame from the camera

const earthMaterial = (map: THREE.Texture, borders: THREE.Texture, transparent = false) =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, borders: { value: borders }, sun: { value: SUN }, borderK: { value: 0.32 }, opacity: { value: 1 } },
    vertexShader: EARTH_VS,
    fragmentShader: EARTH_FS,
    transparent,
    depthWrite: !transparent,
  });

const Stars: React.FC = () => {
  const geo = useMemo(() => {
    let s = 11;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const n = 2400;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(30);
      p.set([v.x, v.y, v.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  return (
    <points geometry={geo}>
      <pointsMaterial size={0.035} color="#dfe8ff" transparent opacity={0.55} depthWrite={false} sizeAttenuation />
    </points>
  );
};

/** A journey leg: a fat screen-space line along the lifted great circle, drawn progressively (`k` = drawn share);
 *  the line leads, the camera follows (overlap). Width in pixels, so it reads the same from orbit and from 300 km. */
const Arc: React.FC<{ leg: Leg; k: number; w: number; h: number }> = ({ leg, k, w, h }) => {
  const { pts, mat, line } = useMemo(() => {
    const ang = ll(leg.from.lat, leg.from.lon).angleTo(ll(leg.to.lat, leg.to.lon));
    const lift = 0.002 + ang * 0.1;
    const pts = Array.from({ length: 200 }, (_, i) => greatCircle(leg.from, leg.to, i / 199, lift));
    const mat = new LineMaterial({ color: 0xc8ff1a, linewidth: 5, transparent: true, depthTest: true, depthWrite: false });
    const line = new Line2(new LineGeometry(), mat);
    return { pts, mat, line };
  }, [leg]);
  const kk = Math.max(0, Math.min(1, k));
  if (kk <= 0) return null;
  const n = Math.max(2, Math.round(kk * (pts.length - 1)) + 1);
  const g = new LineGeometry();
  g.setPositions(pts.slice(0, n).flatMap((p) => [p.x, p.y, p.z]));
  line.geometry.dispose();
  line.geometry = g;
  line.computeLineDistances();
  mat.resolution.set(w, h);
  return <primitive object={line} />;
};

/** Natural Earth 10 m outlines as 1-px hairlines: crisp from orbit down to a city. */
const Borders: React.FC<{ data: number[][] | null; opacity: number }> = ({ data, opacity }) => {
  const geo = useMemo(() => {
    if (!data) return null;
    const pos: number[] = [];
    for (const l of data) {
      for (let i = 0; i + 3 < l.length; i += 2) {
        if (Math.abs(l[i + 1] - l[i + 3]) > 180) continue; // the antimeridian
        const a = ll(l[i], l[i + 1], 1.0008),
          b = ll(l[i + 2], l[i + 3], 1.0008);
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }, [data]);
  if (!geo) return null;
  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial color="#d9ff6a" transparent opacity={opacity} depthWrite={false} />
    </lineSegments>
  );
};

/** A city marker: a dot and a ring that pulses out (secondary action: the place is alive). Constant screen size. */
const Marker: React.FC<{ city: City; t: number; on: number; alt: number; strong: boolean }> = ({ city, t, on, alt, strong }) => {
  if (on <= 0) return null;
  const p = ll(city.lat, city.lon, 1.0006);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), p.clone().normalize());
  const s = Math.max(0.003, alt * 0.03);
  const pulse = (t * 0.7) % 1;
  return (
    <group position={p} quaternion={q} scale={[s, s, s]}>
      <mesh>
        <circleGeometry args={[0.16 * Math.min(1, on * 1.4), 32]} />
        <meshBasicMaterial color={strong ? "#c8ff1a" : "#f5efe6"} transparent opacity={on} depthWrite={false} />
      </mesh>
      <mesh>
        <ringGeometry args={[0.2 + pulse * 0.55, 0.24 + pulse * 0.55, 48]} />
        <meshBasicMaterial color="#c8ff1a" transparent opacity={on * (1 - pulse) * 0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
};

const PatchMesh: React.FC<{ p: Patch; map: THREE.Texture; borders: THREE.Texture; opacity: number }> = ({ p, map, borders, opacity }) => {
  const D = Math.PI / 180;
  const geo = useMemo(() => new THREE.SphereGeometry(1.0003, 256, 256, (p.w + 180) * D, (p.e - p.w) * D, (90 - p.n) * D, (p.n - p.s) * D), [p]);
  const mat = useMemo(() => earthMaterial(map, borders, true), [map, borders]);
  mat.uniforms.opacity.value = opacity;
  mat.uniforms.borderK.value = 0;
  if (opacity <= 0.001) return null;
  return <mesh geometry={geo} material={mat} />;
};

const useBorderLines = () => {
  const [data, setData] = useState<number[][] | null>(null);
  const [handle] = useState(() => delayRender("border lines"));
  useEffect(() => {
    fetch(staticFile("promo/riddle/globe/borders-lines.json"))
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        continueRender(handle);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
};

export const Globe3D: React.FC<{
  t: number;
  shots: Shot[];
  legs: Leg[];
  cities: { city: City; at: number; strong?: boolean }[];
  patches: Patch[];
}> = ({ t, shots, legs, cities, patches }) => {
  const { camera, size } = useThree();
  const urls = useMemo(() => [staticFile("promo/riddle/globe/earth-8k.jpg"), staticFile("promo/riddle/globe/borders-8k.png"), ...patches.flatMap((p) => [staticFile(`promo/riddle/globe/patch-${p.name}.jpg`), staticFile(`promo/riddle/globe/patch-${p.name}-borders.png`)])], [patches]);
  const tex = useTextures(urls);
  const borderData = useBorderLines();
  const earthMat = useMemo(() => (tex ? earthMaterial(tex[0], tex[1]) : null), [tex]);
  const atmo = useMemo(() => new THREE.ShaderMaterial({ uniforms: { sun: { value: SUN } }, vertexShader: ATMO_VS, fragmentShader: ATMO_FS, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), []);

  const c = cameraAt(shots, t);
  const cam = makeCamera(c, size.width / size.height);
  camera.position.copy(cam.position);
  camera.quaternion.copy(cam.quaternion);
  camera.up.copy(cam.up);
  (camera as THREE.PerspectiveCamera).fov = cam.fov;
  (camera as THREE.PerspectiveCamera).near = 0.0005;
  (camera as THREE.PerspectiveCamera).far = 60;
  camera.updateProjectionMatrix();

  // light the part of the world we're looking at, from the upper left: the terminator stays on the far side
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  SUN.copy(cam.position.clone().normalize().add(right.multiplyScalar(-0.55)).add(up.multiplyScalar(0.45)).normalize());
  if (!tex || !earthMat) return null;
  earthMat.uniforms.borderK.value = 0;
  const patchOn = Math.max(0, Math.min(1, (0.32 - c.alt) / 0.14)); // close-ups get the sharp patch; it fades in as we descend
  return (
    <>
      <color attach="background" args={["#05070a"]} />
      <Stars />
      <mesh material={earthMat}>
        <sphereGeometry args={[1, 256, 256]} />
      </mesh>
      {patches.map((p, i) => (
        <PatchMesh key={p.name} p={p} map={tex[2 + i * 2]} borders={tex[3 + i * 2]} opacity={patchOn} />
      ))}
      <Borders data={borderData} opacity={0.22 + 0.25 * Math.min(1, Math.max(0, (0.6 - c.alt) / 0.5))} />
      <mesh material={atmo} scale={1.035}>
        <sphereGeometry args={[1, 96, 96]} />
      </mesh>
      {legs.map((l, i) => (
        <Arc key={i} leg={l} k={(t - l.at) / l.dur} w={size.width} h={size.height} />
      ))}
      {cities.map((x, i) => (
        <Marker key={i} city={x.city} t={t} on={Math.min(1, Math.max(0, (t - x.at) / 0.35))} alt={c.alt} strong={!!x.strong} />
      ))}
    </>
  );
};
