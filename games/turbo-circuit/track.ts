import * as THREE from 'three';

export const TRACK_WIDTH = 17.5;
export const TRACK_SAMPLES = 260;

// Closed Grand Prix circuit control points (smooth fast straights, sweeping hairpins & chicanes)
const CONTROL_POINTS: Array<[number, number]> = [
  [0, 0],
  [0, -75],
  [28, -125],
  [92, -135],
  [145, -102],
  [162, -45],
  [124, 5],
  [148, 65],
  [118, 122],
  [48, 134],
  [-22, 108],
  [-45, 58],
  [-12, 24],
];

export const TRACK_CURVE = new THREE.CatmullRomCurve3(
  CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  true,
  'catmullrom',
  0.5
);

export interface TrackSample {
  t: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
}

export const TRACK_POINTS: TrackSample[] = (() => {
  const pts: TrackSample[] = [];
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const t = i / TRACK_SAMPLES;
    const p = TRACK_CURVE.getPointAt(t);
    const tang = TRACK_CURVE.getTangentAt(t).normalize();
    // Right normal in XZ plane
    const nx = -tang.z;
    const nz = tang.x;
    pts.push({
      t,
      x: p.x,
      z: p.z,
      tx: tang.x,
      tz: tang.z,
      nx,
      nz,
    });
  }
  return pts;
})();

export interface BoostPadDef {
  id: number;
  t: number;
  x: number;
  z: number;
  rotY: number;
}

export const BOOST_PADS: BoostPadDef[] = [0.08, 0.23, 0.39, 0.56, 0.72, 0.89].map(
  (t, idx) => {
    const p = TRACK_CURVE.getPointAt(t);
    const tang = TRACK_CURVE.getTangentAt(t).normalize();
    const lateral = idx % 2 === 0 ? -3.2 : 3.2;
    const nx = -tang.z;
    const nz = tang.x;
    return {
      id: idx + 1,
      t,
      x: p.x + nx * lateral,
      z: p.z + nz * lateral,
      rotY: Math.atan2(-tang.x, -tang.z),
    };
  }
);

export interface TrackProjection {
  t: number;
  nearestX: number;
  nearestZ: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  lateral: number;
  distSq: number;
}

export function projectOntoTrack(x: number, z: number): TrackProjection {
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < TRACK_POINTS.length; i++) {
    const s = TRACK_POINTS[i];
    const dx = x - s.x;
    const dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = i;
    }
  }
  const s = TRACK_POINTS[bestIdx];
  const dx = x - s.x;
  const dz = z - s.z;
  const lateral = dx * s.nx + dz * s.nz;
  return {
    t: s.t,
    nearestX: s.x,
    nearestZ: s.z,
    tx: s.tx,
    tz: s.tz,
    nx: s.nx,
    nz: s.nz,
    lateral,
    distSq: bestDistSq,
  };
}
