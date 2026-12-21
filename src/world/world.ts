import * as THREE from 'three';
import { M, box, cyl, mat, roadTex, sandTex } from '../engine/materials';
import { roadX, altX, terrainHeight, vnoise, ROAD_HALF, forkAt, forkZ, forkOptions, regionAt, FORK_LEN, FORK_STUB, pads } from './terrain';
import { GARAGE_X, REGIONS, STATION_EVERY, STATION_FIRST, STATION_SIDE, nearestStationZ, type Region } from '../game/catalog';
import { raidSite, wreckedConvoy, oasis, brokenBridge, diner, trainWreck, adobeRuins, joshua, acacia, tumbleweed, naturalArch, guardrail, milePost, roadSign, boulders, juniper, pricklyPear, sagebrush, horizonRidges, ford } from './props';
import type { SiteKind } from '../game/loot';
import { barricade, cache, deadTree, glowBarrels, overpass, ruin, signpost, survivor, toxicPool } from './props';

const CHUNK = 100;
const NX = 81, NZ = 17, WIDTH = 560;
export const SUN_DIR = new THREE.Vector3(-0.55, 0.62, 0.55).normalize();
const HORIZON = new THREE.Color('#e8c49a');
const STORM = new THREE.Color('#b07a48');
const tint = new THREE.Color();

const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: sandTex, roughness: 1, metalness: 0 });
const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.92, metalness: 0 });
const ROCK = new THREE.DodecahedronGeometry(1, 0);
const MESA = new THREE.CylinderGeometry(1, 1.15, 1, 7);
const sandA = new THREE.Color('#e2b47a'), sandB = new THREE.Color('#b98552'), sandRoad = new THREE.Color('#c79a68');

function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Region ground tint (sheet 10): red canyon sandstone, grey ruin dust, sickly rad plains. */
const GROUND: Partial<Record<Region, [THREE.Color, number]>> = { canyon: [new THREE.Color('#c47448'), 0.4], ruins: [new THREE.Color('#b3a58f'), 0.35], rad: [new THREE.Color('#9fa070'), 0.35] };
const washPale = new THREE.Color('#ead3a6'), washDamp = new THREE.Color('#8e6c4c');

/** Dry wash crossing the road in some desert/canyon chunks (sheet 10 «Dry riverbed»); some carry a stream: a ford over the road. */
export function washAt(i: number) {
  const w = mulberry(i * 5323 + 29), z = i * CHUNK + 25 + w() * 50;
  if (w() > 0.2 || forkAt(z) || Math.abs(z - nearestStationZ(z)) < 220) return null;
  const reg = regionAt(z);
  if (reg !== 'desert' && reg !== 'canyon') return null;
  return { z, slope: (w() - 0.5) * 0.9, wet: w() < 0.45 };
}
const washD = (w: NonNullable<ReturnType<typeof washAt>>, x: number, z: number) => Math.abs(z - (w.z + (x - roadX(w.z)) * w.slope)) / Math.hypot(1, w.slope);

function groundGeo(z0: number) {
  const wash = washAt(Math.round(z0 / CHUNK));
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  for (let j = 0; j < NZ; j++) {
    const z = z0 + (j / (NZ - 1)) * CHUNK, rx = roadX(z), tintG = GROUND[regionAt(z)];
    for (let i = 0; i < NX; i++) {
      const x = rx + (i / (NX - 1) - 0.5) * WIDTH;
      const h = terrainHeight(x, z);
      pos.push(x, h - 0.02, z);
      uv.push(x / 9, z / 9);
      const t = THREE.MathUtils.clamp(h / 10 + (vnoise(x * 0.05, z * 0.05) - 0.5) * 0.5, 0, 1);
      c.copy(sandB).lerp(sandA, t);
      if (tintG) c.lerp(tintG[0], tintG[1]);
      if (wash) { const d = washD(wash, x, z); if (d < 10) c.lerp(washPale, 0.75 * (1 - d / 10)); if (wash.wet && d < 4.5) c.lerp(washDamp, 0.6); }
      const ax = altX(z);
      if (Math.abs(x - rx) < 14 || (ax !== null && Math.abs(x - ax) < 14)) c.lerp(sandRoad, 0.6);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const a = j * NX + i, b = a + 1, d = a + NX, e = d + 1;
    idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function roadGeo(z0: number, cx: (z: number) => number | null, z1 = z0 + CHUNK) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const rows = 26;
  for (let j = 0; j < rows; j++) {
    const z = z0 + (j / (rows - 1)) * (z1 - z0), rx = cx(z) ?? 0;
    pos.push(rx - ROAD_HALF, 0.03, z, rx + ROAD_HALF, 0.03, z);
    uv.push(0, z / 14, 1, z / 14);
    if (j) { const a = (j - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function onGround(o: THREE.Object3D, x: number, z: number, parent: THREE.Object3D) {
  o.position.set(x, terrainHeight(x, z), z);
  parent.add(o);
  return o;
}

function pole(): THREE.Group {
  const g = new THREE.Group();
  cyl(0.12, 0.15, 7, 6, M.wood, 0, 3.5, 0, g);
  box(1.8, 0.12, 0.12, M.wood, 0, 6.6, 0, g);
  return g;
}
function wreck(r: () => number): THREE.Group {
  const g = new THREE.Group();
  const paint = mat(['#6d3b23', '#5a5a4a', '#7a4c2c'][(r() * 3) | 0]);
  box(1.9, 0.7, 4.2, paint, 0, 0.55, 0, g);
  box(1.6, 0.6, 2, paint, 0, 1.15, -0.3, g);
  box(1.5, 0.45, 0.05, M.glass, 0, 1.15, 0.72, g).rotation.x = -0.4;
  for (const [x, z] of [[-0.9, 1.3], [0.9, 1.3], [-0.9, -1.3], [0.9, -1.3]]) cyl(0.33, 0.33, 0.25, 10, M.tire, x, 0.3, z, g, 'x');
  g.rotation.set((r() - 0.5) * 0.25, r() * 6.3, (r() - 0.5) * 0.4);
  return g;
}
function cactus(r: () => number): THREE.Group {
  const g = new THREE.Group();
  const h = 1.6 + r() * 2.2;
  cyl(0.22, 0.26, h, 7, M.cactus, 0, h / 2, 0, g);
  if (r() > 0.4) { cyl(0.14, 0.14, 0.8, 6, M.cactus, 0.42, h * 0.55, 0, g); cyl(0.14, 0.14, 0.4, 6, M.cactus, 0.28, h * 0.45, 0, g, 'x'); }
  return g;
}
function barrier(): THREE.Group {
  const g = new THREE.Group();
  box(2.4, 0.5, 0.15, mat('#b8892f'), 0, 0.9, 0, g);
  box(0.12, 1.1, 0.12, M.darkMetal, -1, 0.55, 0, g);
  box(0.12, 1.1, 0.12, M.darkMetal, 1, 0.55, 0, g);
  return g;
}

/** Fuel outpost after sheet 4 "Small Fuel Outpost" + sheet 1 "Station / Refueling outpost". */
function station(): THREE.Group {
  const g = new THREE.Group();
  box(34, 0.2, 40, M.concrete, 0, 0.1, 0, g);
  // canopy over pumps
  box(12, 0.4, 8, mat('#8a3b25'), 7, 5.2, -8, g);
  box(12.2, 0.25, 8.2, M.lamp, 7, 4.95, -8, g, false);
  for (const [x, z] of [[2, -11], [12, -11], [2, -5], [12, -5]]) box(0.35, 5, 0.35, M.darkMetal, x, 2.5, z, g);
  for (const x of [4, 7, 10]) {
    box(0.8, 1.6, 0.6, M.red, x, 0.9, -8, g);
    box(0.6, 0.4, 0.05, M.lamp, x, 1.4, -7.69, g, false);
  }
  // garage bay (drive-through, along the road): open side toward the road, slatted roof so the chase camera sees in, gantry rails for the crane
  const BX = GARAGE_X;
  for (let z = -16; z <= 16; z += 4) for (const x of [BX - 3.6, BX + 3.6]) box(0.4, 7.6, 0.4, M.darkMetal, x, 3.8, z, g);
  for (const x of [BX - 3.6, BX + 3.6]) box(0.5, 0.5, 33, M.hazard, x, 7.6, 0, g);
  for (let z = -16; z <= 16; z += 2) box(7.6, 0.25, 0.3, M.darkMetal, BX, 7.9, z, g);
  box(0.15, 4, 32, mat('#7c6a52'), BX + 3.8, 2, 0, g); // back wall
  for (let z = -12; z <= 12; z += 6) { box(0.5, 1.6, 3, M.darkMetal, BX + 3.4, 1.2, z, g); box(0.3, 0.3, 2.6, M.red, BX + 3.3, 2.2, z, g); } // workbenches
  for (const z of [-16.3, 16.3]) { box(7.6, 0.06, 0.8, M.hazard, BX, 0.22, z, g, false); }
  box(5, 0.9, 0.15, M.neon, BX, 8.6, -16.4, g, false); // sign over the entrance
  const crane = new THREE.Group(); crane.name = 'crane';
  box(7.6, 0.5, 0.8, M.yellow, 0, 0, 0, crane); box(1, 0.7, 1, M.darkMetal, 0, -0.5, 0, crane);
  crane.position.set(BX, 7.3, 0); g.add(crane);
  const bayLight = new THREE.PointLight(0xffd8a0, 50, 30, 1.6); bayLight.position.set(BX, 6.5, 0); g.add(bayLight);
  // water tower
  for (const [x, z] of [[1, 11], [4, 11], [1, 14], [4, 14]]) box(0.25, 7, 0.25, M.wood, x, 3.5, z, g);
  cyl(2.2, 2.2, 3.2, 14, M.paint, 2.5, 8.6, 12.5, g);
  // fuel tank + barrels + fence
  cyl(1.6, 1.6, 7, 14, mat('#b8b0a0'), 9, 1.8, 10, g, 'z');
  for (let i = 0; i < 7; i++) cyl(0.35, 0.35, 1, 10, [M.red, M.yellow, M.blue][i % 3], 13 + (i % 3) * 0.8, 0.6, 4 + ((i / 3) | 0) * 0.8, g);
  for (let z = -18; z <= 18; z += 3) box(0.15, 1.6, 2.8, mat('#6b5a48'), 16.5, 0.9, z, g).rotation.y = (Math.sin(z) * 0.08);
  // watchtower
  for (const [x, z] of [[12, -15], [14, -15], [12, -13], [14, -13]]) box(0.2, 6, 0.2, M.wood, x, 3, z, g);
  box(3, 0.2, 3, M.wood, 13, 6, -14, g);
  box(3, 1, 0.1, M.wood, 13, 6.6, -15.5, g);
  const light = new THREE.PointLight(0xffb060, 60, 30, 1.8);
  light.position.set(7, 4.4, -8);
  g.add(light);
  return g;
}

export type EventKind = 'hitch' | 'cache' | 'ambush' | 'nest' | 'raid' | 'convoy' | 'storm' | 'landmark';
export type Landmark = 'oasis' | 'bridge' | 'diner' | 'train' | 'adobe';
export interface RoadEvent { id: string; kind: EventKind; x: number; z: number; done: boolean; obj: THREE.Object3D; triggered: boolean; site?: SiteKind; lm?: Landmark }

export class World {
  events: RoadEvent[] = [];
  region: Region = 'desert';
  /** Sandstorm on (set by main); `dust` eases fog in and out. */
  storm = false; dust = 0;
  private chunks = new Map<number, THREE.Group>();
  private doneIds = new Set<string>();
  private sky: THREE.Mesh;
  sun = new THREE.DirectionalLight(0xffe0b5, 3.2);
  private motes: THREE.Points;

  private ridges = horizonRidges();
  /** A wet wash (ford) under this point: the truck splashes through. */
  waterAt(x: number, z: number) { const w = washAt(Math.floor(z / CHUNK)); return !!w?.wet && washD(w, x, z) < 3.5; }

  constructor(private scene: THREE.Scene) {
    scene.add(this.ridges);
    scene.fog = new THREE.Fog(HORIZON, 140, 620);
    scene.background = HORIZON;
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(900, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new THREE.Color('#6f9cc4') }, horizon: { value: HORIZON }, sunDir: { value: SUN_DIR }, sunCol: { value: new THREE.Color('#fff0d0') } },
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
        fragmentShader: `uniform vec3 top, horizon, sunDir, sunCol; varying vec3 vDir;
          void main(){ vec3 d = normalize(vDir); float h = max(d.y, 0.0);
            vec3 c = mix(horizon, top, pow(h, 0.55));
            float s = max(dot(d, sunDir), 0.0);
            c += sunCol * (pow(s, 900.0) * 12.0 + pow(s, 10.0) * 0.35);
            gl_FragColor = vec4(c, 1.0); }`,
      }),
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    scene.add(this.sky);

    scene.add(new THREE.HemisphereLight('#c4d8ea', '#b07a45', 1.1));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -45; sc.right = sc.top = 45; sc.near = 1; sc.far = 220;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);

    const n = 700, p = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) p[i] = (Math.random() - 0.5) * 80;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff0d6', size: 0.09, transparent: true, opacity: 0.55, depthWrite: false }));
    this.motes.frustumCulled = false;
    scene.add(this.motes);
  }

  update(focus: THREE.Vector3, camera: THREE.Camera, t: number, dt: number) {
    const k = Math.floor(focus.z / CHUNK);
    for (let i = k - 2; i <= k + 6; i++) if (!this.chunks.has(i)) this.build(i);
    for (const [i, g] of this.chunks) if (i < k - 2 || i > k + 6) this.drop(i, g);

    this.region = regionAt(focus.z);
    tint.set(REGIONS[this.region].tint);
    HORIZON.lerp(tint, 1 - Math.exp(-dt * 0.6));
    const fog = this.scene.fog as THREE.Fog;
    this.dust += ((this.storm ? 1 : 0) - this.dust) * (1 - Math.exp(-dt * 0.8));
    fog.color.copy(HORIZON).lerp(STORM, this.dust * 0.85);
    fog.near = 140 - 132 * this.dust; fog.far = 620 - 560 * this.dust;

    this.sky.position.copy(camera.position);
    this.ridges.position.set(camera.position.x, 0, camera.position.z);
    this.ridges.visible = this.dust < 0.5;
    const [rn, rf] = this.ridges.userData.mats as THREE.MeshBasicMaterial[];
    rn.color.copy(HORIZON).multiplyScalar(0.78); rf.color.copy(HORIZON).multiplyScalar(0.9); // hazy: just darker than the sky at the horizon
    this.sun.position.copy(focus).addScaledVector(SUN_DIR, 100);
    this.sun.target.position.copy(focus);
    const a = this.motes.geometry.attributes.position as THREE.BufferAttribute;
    const c = camera.position;
    const toxicDrift = this.region === 'rad' ? 0.02 : 0;
    for (let i = 0; i < a.count; i++) {
      let x = a.getX(i) + 0.03, y = a.getY(i) + Math.sin(t + i) * 0.004 + toxicDrift, z = a.getZ(i) - 0.02;
      x = c.x + ((((x - c.x + 40) % 80) + 80) % 80) - 40;
      y = c.y + ((((y - c.y + 20) % 40) + 40) % 40) - 20;
      z = c.z + ((((z - c.z + 40) % 80) + 80) % 80) - 40;
      a.setXYZ(i, x, y, z);
    }
    a.needsUpdate = true;
    (this.motes.material as THREE.PointsMaterial).color.set(this.region === 'rad' ? '#c8ff9a' : '#fff0d6');
  }

  markDone(e: RoadEvent) { e.done = true; this.doneIds.add(e.id); }

  /** After a fork decision: rebuild everything from the chunk after `fromZ` so the road follows the chosen branch. */
  rebuildFrom(fromZ: number) {
    const k0 = Math.floor(fromZ / CHUNK) + 1;
    for (const [i, g] of [...this.chunks]) if (i >= k0) this.drop(i, g);
  }

  private build(i: number) {
    const z0 = i * CHUNK, zm = z0 + CHUNK / 2, g = new THREE.Group(), r = mulberry(i * 9973 + 7);
    const region = regionAt(zm), R = REGIONS[region];
    // raid site decided first: its flat pad must exist before the ground mesh is built
    const rr = mulberry(i * 7919 + 3), rz = z0 + 30 + rr() * 40, rside = rr() > 0.5 ? 1 : -1;
    const raidHere = rz > 500 && Math.abs(rz - nearestStationZ(rz)) > 220 && !forkAt(rz) && rr() < (region === 'ruins' ? 0.5 : 0.35);
    if (raidHere) pads.set(i, { x: roadX(rz) + rside * 28, z: rz });
    // sheet 10 landmark: one in ~6 chunks, never with a raid site, station or fork
    const lr = mulberry(i * 6151 + 11), lz = z0 + 35 + lr() * 30, lside = lr() > 0.5 ? 1 : -1;
    const LM: Record<Region, Landmark[]> = { desert: ['oasis', 'oasis', 'diner', 'train', 'bridge', 'adobe'], canyon: ['adobe', 'bridge', 'train', 'oasis'], ruins: ['diner', 'bridge', 'train'], rad: ['train', 'diner', 'bridge'] };
    const lmPick = LM[region][(lr() * LM[region].length) | 0];
    const lmHere = !raidHere && lz > 400 && Math.abs(lz - nearestStationZ(lz)) > 200 && !forkAt(lz) && lr() < 0.17 ? lmPick : null;
    const lx = roadX(lz) + lside * (lmHere === 'bridge' ? 11 : 27); // the old highway runs right beside the road
    if (lmHere) pads.set(-(i + 1), { x: lx, z: lz });
    const ground = new THREE.Mesh(groundGeo(z0), groundMat);
    ground.receiveShadow = true;
    const road = new THREE.Mesh(roadGeo(z0, roadX), roadMat);
    road.receiveShadow = true;
    g.add(ground, road);
    g.userData.geos = [ground.geometry, road.geometry];

    // fork: second ribbon, signpost before it, barricade at the dead end of the stub
    const fz = forkAt(z0) ?? forkAt(z0 + CHUNK - 1);
    if (fz) {
      const start = forkZ(fz.n), end = start + FORK_LEN + FORK_STUB;
      const a0 = Math.max(z0, start), a1 = Math.min(z0 + CHUNK, end);
      if (a1 > a0) {
        const alt = new THREE.Mesh(roadGeo(a0, altX, a1), roadMat);
        alt.receiveShadow = true; g.add(alt); g.userData.geos.push(alt.geometry);
      }
      if (end >= z0 && end < z0 + CHUNK) { const b = barricade(); b.position.set(altX(end - 1)!, 0, end); g.add(b); }
    }
    for (let n = 0; n < 200; n++) { // sign ~60 m before each fork
      const sz = forkZ(n) - 60;
      if (sz > z0 + CHUNK) break;
      if (sz >= z0) { const [a, b] = forkOptions(n); const s = signpost(REGIONS[a].name.split(' ')[0], REGIONS[b].name.split(' ')[0]); s.position.set(roadX(sz) - 8, 0, sz); g.add(s); }
    }

    for (let z = z0; z < z0 + CHUNK; z += 40) if (region !== 'ruins' || r() > 0.5) onGround(pole(), roadX(z) + 9, z, g);
    const rocks = region === 'canyon' ? 26 : 14;
    for (let n = 0; n < rocks; n++) {
      const z = z0 + r() * CHUNK, side = r() > 0.5 ? 1 : -1, d = 14 + r() * r() * 200;
      const rock = new THREE.Mesh(ROCK, r() > 0.5 ? M.rock : M.rockDark);
      const s = 0.6 + r() * r() * (region === 'canyon' ? 7 : 4);
      rock.scale.set(s * (1 + r()), s * (0.5 + r() * 0.6), s * (1 + r()));
      rock.rotation.y = r() * 6;
      rock.castShadow = rock.receiveShadow = true;
      onGround(rock, roadX(z) + side * d, z, g);
    }
    const flora: [number, (r: () => number) => THREE.Object3D, number][] = region === 'desert' ? [[4, joshua, 14], [3, tumbleweed, 8], [2, acacia, 25]] : region === 'canyon' ? [[4, acacia, 18], [2, tumbleweed, 8]] : region === 'ruins' ? [[3, tumbleweed, 8]] : [];
    for (const [n, make, near] of flora) for (let k = 0; k < n; k++) {
      const z = z0 + r() * CHUNK, side = r() > 0.5 ? 1 : -1, x = roadX(z) + side * (near + r() * 110), rot = r() * 6;
      if (lmHere && Math.hypot(x - lx, z - lz) < 24) continue; // keep the landmark pad clear
      onGround(make(r), x, z, g).rotation.y = rot;
    }
    if (lmHere) {
      const obj = { oasis, bridge: brokenBridge, diner: () => diner(), train: trainWreck, adobe: adobeRuins }[lmHere](r);
      obj.position.set(lx, terrainHeight(lx, lz), lz);
      obj.rotation.y = Math.atan2(roadX(lz + 1) - roadX(lz), 1) + (lmHere === 'diner' ? (lside > 0 ? Math.PI / 2 : -Math.PI / 2) : lmHere === 'train' ? -lside * 0.55 : 0); // the train is turned to show its side to the road
      g.add(obj);
      const id = `${i}:lm`, done = this.doneIds.has(id);
      this.events.push({ id, kind: 'landmark', x: lx, z: lz, done, obj, triggered: done, lm: lmHere });
    }
    if (region === 'desert' || region === 'canyon') for (let n = 0; n < 9; n++) { const z = z0 + r() * CHUNK, side = r() > 0.5 ? 1 : -1; onGround(cactus(r), roadX(z) + side * (12 + r() * 120), z, g); }
    // sheet 10 dressing, from its own random stream so older chunk layouts (and saved event ids) stay the same
    const dr = mulberry(i * 4241 + 19), roadYaw = (z: number) => Math.atan2(roadX(z + 1) - roadX(z), 1);
    const clear = (x: number, z: number) => !(lmHere && Math.hypot(x - lx, z - lz) < 26) && !(raidHere && Math.abs(z - rz) < 40);
    const more: [number, (r: () => number) => THREE.Object3D, number][] = region === 'desert' ? [[4, sagebrush, 8], [2, pricklyPear, 10], [1, juniper, 20], [2, boulders, 16]]
      : region === 'canyon' ? [[3, juniper, 14], [3, sagebrush, 8], [2, pricklyPear, 12], [4, boulders, 12]] : region === 'ruins' ? [[2, sagebrush, 9], [1, boulders, 14]] : [[2, juniper, 16], [1, boulders, 14]];
    for (const [n, make, near] of more) for (let k = 0; k < n; k++) {
      const z = z0 + dr() * CHUNK, x = roadX(z) + (dr() > 0.5 ? 1 : -1) * (near + dr() * 90), rot = dr() * 6;
      if (clear(x, z)) onGround(make(dr), x, z, g).rotation.y = rot;
    }
    const wash = washAt(i);
    if (wash) { // dead trees, junipers and outcrops line the wash; a wet one gets a shallow stream across the road
      for (let k = 0; k < 8; k++) {
        const s = dr() > 0.5 ? 1 : -1, off = s * (14 + dr() * 100), x = roadX(wash.z) + off, z = wash.z + off * wash.slope + (dr() - 0.5) * 8;
        if (clear(x, z)) onGround([deadTree, juniper, boulders, sagebrush][k % 4](dr), x, z, g);
      }
      if (wash.wet) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(260, 6), ford); g.userData.geos.push(w.geometry);
        w.rotation.order = 'YXZ'; w.rotation.set(-Math.PI / 2, -Math.atan(wash.slope), 0); w.position.set(roadX(wash.z), 0.12, wash.z); g.add(w);
      }
    }
    if (region === 'canyon' && dr() < 0.16 && !forkAt(zm) && !lmHere && !raidHere && Math.abs(zm - nearestStationZ(zm)) > 220) {
      const a = naturalArch(dr); a.name = 'arch'; a.position.set(roadX(zm), 0, zm); a.rotation.y = roadYaw(zm); g.add(a); // arch over the canyon pass
    }
    if (region !== 'rad' && dr() < 0.35 && !forkAt(zm)) { const z = z0 + 10 + dr() * 80, s = dr() > 0.5 ? 1 : -1; const gr = guardrail(14 + dr() * 16, dr); gr.rotation.y = roadYaw(z); onGround(gr, roadX(z) + s * 6.6, z, g); }
    if (dr() < 0.3) { const z = z0 + dr() * CHUNK, s = dr() > 0.5 ? 1 : -1; onGround(roadSign(dr), roadX(z) + s * 7.5, z, g).rotation.y = roadYaw(z) + (s > 0 ? -Math.PI / 2 : Math.PI / 2); }
    { const km = Math.ceil(z0 / 1000) * 1000; if (km < z0 + CHUNK && km > 0) onGround(milePost(), roadX(km) + 7, km, g).rotation.y = roadYaw(km); }
    if (r() < (region === 'ruins' ? 0.9 : 0.45)) { const z = z0 + r() * CHUNK; onGround(wreck(r), roadX(z) + (r() > 0.5 ? 1 : -1) * (8 + r() * 10), z, g); }
    if (r() < 0.25) { const z = z0 + r() * CHUNK; onGround(barrier(), roadX(z) + (r() > 0.5 ? 1 : -1) * 6.5, z, g).rotation.y = r() - 0.5; }
    if (region === 'ruins') {
      for (let n = 0; n < 6; n++) { const z = z0 + r() * CHUNK, side = r() > 0.5 ? 1 : -1; onGround(ruin(r), roadX(z) + side * (20 + r() * 70), z, g).rotation.y = r() * 0.4; }
      if (r() < 0.35 && !forkAt(zm)) { const o = overpass(r, 18); o.position.set(roadX(zm), 0, zm); o.rotation.y = Math.atan2(roadX(zm + 1) - roadX(zm), 1); g.add(o); }
    }
    if (region === 'rad') {
      for (let n = 0; n < 5; n++) { const z = z0 + r() * CHUNK; onGround(toxicPool(r), roadX(z) + (r() > 0.5 ? 1 : -1) * (14 + r() * 60), z, g); }
      for (let n = 0; n < 7; n++) { const z = z0 + r() * CHUNK; onGround(deadTree(r), roadX(z) + (r() > 0.5 ? 1 : -1) * (12 + r() * 90), z, g); }
      if (r() < 0.5) { const z = z0 + r() * CHUNK; onGround(glowBarrels(), roadX(z) + (r() > 0.5 ? 1 : -1) * (10 + r() * 10), z, g); }
    }
    const mesaChance = region === 'canyon' ? 1 : region === 'rad' ? 0.2 : 0.6;
    for (let m = 0; m < (region === 'canyon' ? 3 : 1); m++) if (r() < mesaChance) {
      const z = z0 + r() * CHUNK, side = r() > 0.5 ? 1 : -1;
      const x = roadX(z) + side * (region === 'canyon' ? 45 + r() * 70 : 170 + r() * 110);
      const h = 25 + r() * 45, rad = (region === 'canyon' ? 14 : 20) + r() * 30, layers = new THREE.Group();
      for (let l = 0; l < 3; l++) {
        const mm = new THREE.Mesh(MESA, [M.rock, M.rockDark, mat('#b5774a', { flat: true, map: sandTex, rough: 1, metal: 0 })][l]);
        mm.scale.set(rad * (1 - l * 0.12), h / 3, rad * (1 - l * 0.12));
        mm.position.y = h / 6 + (l * h) / 3;
        mm.rotation.y = r() * 3;
        mm.castShadow = region === 'canyon';
        layers.add(mm);
      }
      onGround(layers, x, z, g);
    }
    const s = STATION_FIRST + Math.ceil((z0 - STATION_FIRST) / STATION_EVERY) * STATION_EVERY;
    if (s >= z0 && s < z0 + CHUNK) {
      const st = station();
      st.position.set(roadX(s) + STATION_SIDE, 0, s);
      g.add(st);
    }

    // roadside events, never near stations or inside a fork
    const ez = z0 + 20 + r() * 60, safe = Math.abs(ez - nearestStationZ(ez)) > 220 && !forkAt(ez) && ez > 400;
    const roll = r(), ambushP = 0.07 * R.ambush, cacheP = 0.1 * R.loot, hitchP = 0.08, nestP = region === 'rad' ? 0.3 : 0.04;
    let kind: EventKind | null = null;
    if (safe) {
      if (roll < ambushP && ez > 1000) kind = 'ambush';
      else if (roll < ambushP + cacheP) kind = 'cache';
      else if (roll < ambushP + cacheP + hitchP) kind = 'hitch';
      else if (roll < ambushP + cacheP + hitchP + nestP && ez > 900) kind = 'nest';
      else if (roll < ambushP + cacheP + hitchP + nestP + 0.06 && ez > 600) kind = 'convoy';
      else if (roll < ambushP + cacheP + hitchP + nestP + 0.1 && ez > 800 && (region === 'desert' || region === 'canyon')) kind = 'storm';
    }
    if (raidHere) kind = 'raid';
    if (kind) {
      const id = `${i}:${kind}`, side = kind === 'raid' ? rside : r() > 0.5 ? 1 : -1;
      const ezz = kind === 'raid' ? rz : ez;
      const x = kind === 'ambush' || kind === 'storm' ? roadX(ezz) : roadX(ezz) + side * (kind === 'nest' ? 16 : kind === 'raid' ? 28 : kind === 'convoy' ? 14 : 9);
      const site: SiteKind | undefined = kind === 'raid' ? (['warehouse', 'military', 'lab'] as const)[region === 'ruins' ? (r() < 0.5 ? 2 : 0) : region === 'canyon' ? 1 : (r() * 3) | 0] : undefined;
      const obj = site ? raidSite(site) : kind === 'ambush' ? barricade() : kind === 'cache' ? cache() : kind === 'hitch' ? survivor() : kind === 'convoy' ? wreckedConvoy() : new THREE.Group();
      if (kind === 'ambush') obj.rotation.y = Math.atan2(roadX(ezz + 1) - roadX(ezz), 1);
      if (site) obj.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      obj.position.set(x, terrainHeight(x, ezz), ezz);
      g.add(obj);
      const done = this.doneIds.has(id);
      if (done) obj.visible = kind === 'cache' || kind === 'nest' || kind === 'raid' || kind === 'convoy';
      this.events.push({ id, kind, x, z: ezz, done, obj, triggered: done, site });
    }
    this.chunks.set(i, g);
    this.scene.add(g);
  }

  private drop(i: number, g: THREE.Group) {
    for (const geo of g.userData.geos as THREE.BufferGeometry[]) geo.dispose();
    this.scene.remove(g);
    this.chunks.delete(i);
    pads.delete(i); pads.delete(-(i + 1));
    this.events = this.events.filter((e) => Math.floor(e.z / CHUNK) !== i);
  }
}
