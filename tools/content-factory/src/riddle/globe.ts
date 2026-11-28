// Globe math for the RIDDLE documentary stage: lat/lon ↔ world, great circles, and the flight camera. Pure (three's
// math only), so the DOM layer can project a city to the screen with exactly the camera the 3D layer used.
import * as THREE from "three";

export type City = { name?: string; lat: number; lon: number };
export type Shot = { t: number; lat: number; lon: number; alt: number; tilt?: number; lead?: number; heading?: number };

const D = Math.PI / 180;
export const R_EARTH = 1;

/** A point on (or above) the sphere, matching three's SphereGeometry UVs on an equirectangular texture
 *  (u = 0 at lon −180): lon 0 faces +x, lon 90°E faces −z. */
export const ll = (lat: number, lon: number, r = R_EARTH) =>
  new THREE.Vector3(r * Math.cos(lat * D) * Math.cos(lon * D), r * Math.sin(lat * D), -r * Math.cos(lat * D) * Math.sin(lon * D));

const toLL = (v: THREE.Vector3) => {
  const n = v.clone().normalize();
  return { lat: Math.asin(n.y) / D, lon: Math.atan2(-n.z, n.x) / D };
};

/** Angular distance in radians. */
export const arcAngle = (a: City, b: City) => ll(a.lat, a.lon).angleTo(ll(b.lat, b.lon));

/** Point k∈[0,1] along the great circle a→b, lifted by `lift`×sin(πk) (a flight path is an arc, never a chord). */
export const greatCircle = (a: City, b: City, k: number, lift = 0.06) => {
  const va = ll(a.lat, a.lon),
    vb = ll(b.lat, b.lon);
  const ang = va.angleTo(vb);
  if (ang < 1e-6) return va.multiplyScalar(1 + lift * Math.sin(Math.PI * k));
  const s = Math.sin(ang);
  const p = va.multiplyScalar(Math.sin((1 - k) * ang) / s).add(vb.multiplyScalar(Math.sin(k * ang) / s));
  return p.normalize().multiplyScalar(R_EARTH + lift * Math.sin(Math.PI * k));
};

const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2); // slow in, slow out

/** The camera between shots: the ground point slerps along the great circle (eased), altitude rises mid-flight in
 *  proportion to the distance (you climb to travel far), tilt/lead/heading blend. Before the first and after the last
 *  shot it holds, drifting very slowly so the frame is never dead. */
export const cameraAt = (shots: Shot[], t: number) => {
  let i = 0;
  while (i < shots.length - 1 && t >= shots[i + 1].t) i++;
  const a = shots[i],
    b = shots[Math.min(i + 1, shots.length - 1)];
  const span = b.t - a.t;
  const u = b === a || span <= 0 ? 0 : Math.min(1, Math.max(0, (t - a.t) / span));
  const k = ease(u);
  const g = toLL(greatCircle(a, b, k, 0));
  const dist = arcAngle(a, b);
  const climb = Math.min(1.6, dist * 1.1) * Math.sin(Math.PI * k);
  const drift = (t - a.t) * 0.004; // a slow living drift on holds
  return {
    lat: g.lat,
    lon: g.lon + (b === a ? drift * 40 : 0),
    alt: a.alt + (b.alt - a.alt) * k + climb,
    tilt: (a.tilt ?? 0.5) + ((b.tilt ?? 0.5) - (a.tilt ?? 0.5)) * k,
    lead: (a.lead ?? 0) + ((b.lead ?? 0) - (a.lead ?? 0)) * k,
    heading: (a.heading ?? 0) + ((b.heading ?? 0) - (a.heading ?? 0)) * k,
  };
};

/** Build a THREE camera for a ground point: it hovers `alt` above the surface, pitched back by `tilt` rad so it looks
 *  "north-ish" across the land (heading rotates that), aiming `lead` degrees beyond the point so the point itself
 *  sits low in the frame, under the story's type. */
export const makeCamera = (c: ReturnType<typeof cameraAt>, aspect: number, fov = 34) => {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.001, 50);
  const N = ll(c.lat, c.lon).normalize();
  const northPole = new THREE.Vector3(0, 1, 0);
  let north = northPole.clone().sub(N.clone().multiplyScalar(northPole.dot(N)));
  if (north.lengthSq() < 1e-8) north = new THREE.Vector3(0, 0, -1);
  north.normalize();
  north.applyAxisAngle(N, c.heading);
  const ground = N.clone().multiplyScalar(R_EARTH);
  const back = N.clone().multiplyScalar(Math.cos(c.tilt)).sub(north.clone().multiplyScalar(Math.sin(c.tilt)));
  cam.position.copy(ground.clone().add(back.multiplyScalar(c.alt)));
  const target = ground.clone().add(north.clone().multiplyScalar(c.lead * D)).normalize().multiplyScalar(R_EARTH);
  cam.up.copy(north.clone().add(N.clone().multiplyScalar(0.3)).normalize());
  cam.lookAt(target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
};

/** Screen position (px) of a lat/lon for a camera, and whether it faces the camera. */
export const project = (cam: THREE.PerspectiveCamera, lat: number, lon: number, w: number, h: number) => {
  const p = ll(lat, lon);
  const facing = p.clone().normalize().dot(cam.position.clone().sub(p).normalize()) > 0.05;
  const s = p.clone().project(cam);
  return { x: ((s.x + 1) / 2) * w, y: ((1 - s.y) / 2) * h, facing };
};
