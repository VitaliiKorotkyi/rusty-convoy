import { smooth } from '../engine/loop';
import { nearestStationZ, STATION_SIDE, stationZ, type Region } from '../game/catalog';

// Forks: after every station the road splits; the side you drive onto picks the next region.
// Decisions live in GameState.forks (bound here); undecided forks provisionally go +1 (left in chase view).
export const FORK_LEN = 320;
export const FORK_SHIFT = 46;
export const FORK_STUB = 70; // the abandoned branch runs on this far, then ends in a barricade
export const forkZ = (n: number) => stationZ(n) + 320;
const REG: Region[] = ['desert', 'canyon', 'ruins', 'rad'];
export function forkOptions(n: number): [Region, Region] {
  const a = (n * 7 + 1) % 4, b = (a + 1 + (n % 3)) % 4;
  return [REG[a], REG[b]];
}

let forks: number[] = [];
export const bindForks = (f: number[]) => { forks = f; };
const side = (n: number) => forks[n] ?? 1;
const ease = (t: number) => t * t * (3 - 2 * t);

const base = (z: number) => 42 * Math.sin(z * 0.0021) + 12 * Math.sin(z * 0.0083 + 1.3);
/** Sum of fully-completed fork shifts before fork n. */
function shiftBefore(n: number) { let s = 0; for (let i = 0; i < n; i++) s += side(i) * FORK_SHIFT; return s; }

export function forkAt(z: number): { n: number; t: number } | null {
  if (z < forkZ(0)) return null;
  const n = Math.floor((z - forkZ(0)) / 1500), t = (z - forkZ(n)) / FORK_LEN;
  return t <= 1 + FORK_STUB / FORK_LEN ? { n, t } : null;
}

export function roadX(z: number) {
  if (z < forkZ(0)) return base(z);
  const n = Math.floor((z - forkZ(0)) / 1500);
  const t = Math.min(1, (z - forkZ(n)) / FORK_LEN);
  return base(z) + shiftBefore(n) + side(n) * FORK_SHIFT * ease(t);
}
/** The branch you did not take (only inside a fork zone). */
export function altX(z: number): number | null {
  const f = forkAt(z);
  if (!f) return null;
  return base(z) + shiftBefore(f.n) - side(f.n) * FORK_SHIFT * ease(Math.min(1, f.t));
}
export function regionAt(z: number): Region {
  let r: Region = 'desert';
  for (let n = 0; forkZ(n) + FORK_LEN * 0.5 <= z; n++) r = forkOptions(n)[side(n) === 1 ? 0 : 1];
  return r;
}

export const ROAD_HALF = 5;

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Flat building pads (raid sites), registered by the world per chunk. */
export const pads = new Map<number, { x: number; z: number }>();

/** Flat along every road, on station pads and raid pads, rolling dunes beyond. */
export function terrainHeight(x: number, z: number) {
  let d = Math.abs(x - roadX(z));
  const a = altX(z);
  if (a !== null) d = Math.min(d, Math.abs(x - a));
  let m = smooth(9, 34, d);
  const sz = nearestStationZ(z);
  m *= Math.max(smooth(45, 75, Math.abs(z - sz)), smooth(40, 70, Math.abs(x - (roadX(sz) + STATION_SIDE))));
  for (const p of pads.values()) if (Math.abs(z - p.z) < 40) m *= smooth(13, 30, Math.hypot(x - p.x, z - p.z));
  if (m <= 0) return 0;
  const dunes = vnoise(x * 0.018, z * 0.012) * 8 + vnoise(x * 0.06, z * 0.05) * 1.6 + vnoise(x * 0.004, z * 0.004) * 14;
  return dunes * m;
}
