// Enemy models. Raiders after sheet 1 "Scavenger raiders", mutants after sheet 1 "Desert mutations".
import * as THREE from 'three';
import { M, box, cyl, mat, CONE, PHOTO } from '../engine/materials';
import { makeFigure } from '../crew/figure';

export type Kind = 'bike' | 'buggy' | 'wagon' | 'rig' | 'cripper' | 'burrower' | 'spitter' | 'behemoth';
export type Behavior = 'shooter' | 'melee' | 'charger' | 'static';
export const KINDS: Record<Kind, { name: string; hp: number; vmax: number; rate: number; dmg: number; radius: number; loot: number; parts: number; mutant: boolean; b: Behavior }> = {
  bike: { name: 'Байкер', hp: 22, vmax: 40, rate: 1.4, dmg: 3, radius: 0.9, loot: 7, parts: 0, mutant: false, b: 'shooter' },
  buggy: { name: 'Багги', hp: 60, vmax: 37, rate: 1.8, dmg: 4, radius: 1.5, loot: 14, parts: 0, mutant: false, b: 'shooter' },
  wagon: { name: 'Боевой фургон', hp: 260, vmax: 31, rate: 4, dmg: 3.5, radius: 2.4, loot: 45, parts: 2, mutant: false, b: 'shooter' },
  cripper: { name: 'Крипер', hp: 16, vmax: 39, rate: 0, dmg: 1.6, radius: 0.8, loot: 3, parts: 0, mutant: true, b: 'melee' },
  burrower: { name: 'Бурильщик', hp: 130, vmax: 35, rate: 0, dmg: 20, radius: 1.6, loot: 12, parts: 1, mutant: true, b: 'charger' },
  spitter: { name: 'Плевун', hp: 45, vmax: 0, rate: 0.7, dmg: 6, radius: 1.2, loot: 6, parts: 0, mutant: true, b: 'static' },
  rig: { name: 'Вражеская фура', hp: 450, vmax: 35, rate: 1.2, dmg: 3, radius: 2.2, loot: 60, parts: 3, mutant: false, b: 'shooter' },
  behemoth: { name: 'Бегемот', hp: 900, vmax: 33, rate: 0, dmg: 30, radius: 3.2, loot: 90, parts: 6, mutant: true, b: 'charger' },
};

export interface Built { mesh: THREE.Group; flash: THREE.MeshStandardMaterial; wheels: THREE.Object3D[]; legs: THREE.Object3D[] }

const flesh = () => mat('#8a5a4a', { map: null, metal: 0, rough: 0.8 }).clone();
const chitin = mat('#7a5a3a', { metal: 0.2, rough: 0.5, flat: true });
const glowGreen = mat('#9aff5a', { map: null, emissive: '#5aff2a', ei: 2.5 });
const tooth = mat('#e8dcc0', { map: null, metal: 0 });

function spikesRow(g: THREE.Object3D, n: number, x: number, y: number, z0: number, step: number, rz: number) {
  for (let i = 0; i < n; i++) {
    const c = new THREE.Mesh(CONE, M.darkMetal);
    c.position.set(x, y, z0 + i * step); c.rotation.z = rz; c.scale.setScalar(1.3);
    g.add(c);
  }
}

export function buildEnemy(kind: Kind): Built {
  const g = new THREE.Group(), wheels: THREE.Object3D[] = [], legs: THREE.Object3D[] = [];
  let flash: THREE.MeshStandardMaterial;
  const wheel = (x: number, y: number, z: number, r: number, w: number) => wheels.push(cyl(r, r, w, 14, M.tire, x, y, z, g, 'x'));
  if (kind === 'bike' || kind === 'buggy' || kind === 'wagon') {
    flash = mat(kind === 'wagon' ? '#6d4a30' : '#7a3a22').clone();
    if (kind === 'bike') {
      box(0.3, 0.35, 1.5, flash, 0, 0.7, 0, g);
      box(0.25, 0.25, 0.5, M.chrome, 0, 0.55, 0.1, g);
      wheel(0, 0.38, 0.75, 0.38, 0.15); wheel(0, 0.38, -0.75, 0.38, 0.2);
      const rider = makeFigure('raider'); rider.position.set(0, 0.45, -0.15); rider.rotation.x = 0.3; g.add(rider);
      box(0.08, 0.06, 0.06, M.lampRed, 0, 0.9, 0.78, g, false);
    } else if (kind === 'buggy') {
      box(1.6, 0.35, 3.0, flash, 0, 0.75, 0, g);
      for (const s of [-1, 1]) {
        cyl(0.05, 0.05, 1.3, 5, M.darkMetal, 0.7 * s, 1.5, -0.3, g);
        cyl(0.05, 0.05, 1.6, 5, M.darkMetal, 0.7 * s, 2.15, -0.3, g, 'z');
        spikesRow(g, 4, 0.85 * s, 0.75, -1.1, 0.7, (-Math.PI / 2) * s);
      }
      for (const [x, z] of [[-0.95, 1.05], [0.95, 1.05], [-0.95, -1.05], [0.95, -1.05]]) wheel(x, 0.55, z, 0.55, 0.45);
      box(0.12, 0.12, 1.6, M.gunMetal, 0, 2.3, 0.6, g);
      const tip = new THREE.Mesh(CONE, M.chrome); tip.position.set(0, 2.3, 1.5); tip.rotation.x = Math.PI / 2; tip.scale.setScalar(1.5); g.add(tip);
      const d = makeFigure('raider'); d.position.set(0, 0.6, -0.2); g.add(d);
      for (const s of [-1, 1]) box(0.12, 0.08, 0.05, M.lampRed, 0.5 * s, 0.85, 1.52, g, false);
    } else {
      box(2.5, 1.6, 6.5, flash, 0, 1.6, 0, g);
      box(2.3, 1.1, 1.8, flash, 0, 2.9, 2.0, g);
      box(2.0, 0.4, 0.06, M.glass, 0, 3.0, 2.92, g, false);
      for (let i = 0; i < 6; i++) box(0.06, 0.9, 0.06, M.darkMetal, -0.75 + i * 0.3, 2.9, 2.96, g, false);
      box(2.8, 0.9, 0.3, M.darkMetal, 0, 0.9, 3.35, g);
      for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(CONE, M.darkMetal); c.position.set(-1.2 + i * 0.48, 0.9, 3.65); c.rotation.x = Math.PI / 2; c.scale.setScalar(1.6); g.add(c); }
      for (const z of [2.2, -0.8, -2.2]) for (const x of [-1.25, 1.25]) wheel(x, 0.65, z, 0.65, 0.5);
      box(0.7, 0.5, 0.7, M.olive, 0, 2.65, -1.5, g);
      cyl(0.07, 0.07, 1.5, 6, M.gunMetal, 0, 2.75, -0.7, g, 'z');
      for (const x of [-0.6, 0.6]) { const r = makeFigure('raider'); r.position.set(x, 2.4, -2.2); g.add(r); }
      for (const s of [-1, 1]) box(0.2, 0.12, 0.05, M.lampRed, 0.8 * s, 1.5, 3.27, g, false);
    }
  } else if (kind === 'cripper') { // wasteland dog: lean, spiky back
    flash = flesh();
    box(0.45, 0.4, 1.2, flash, 0, 0.75, 0, g);
    box(0.35, 0.35, 0.45, flash, 0, 0.9, 0.75, g);
    box(0.25, 0.12, 0.3, tooth, 0, 0.75, 1.0, g);
    for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(CONE, chitin); c.position.set(0, 1.05, 0.4 - i * 0.22); c.scale.setScalar(0.9); g.add(c); }
    for (const [x, z] of [[-0.18, 0.4], [0.18, 0.4], [-0.18, -0.4], [0.18, -0.4]]) {
      const leg = new THREE.Group(); leg.position.set(x, 0.65, z); g.add(leg); legs.push(leg);
      box(0.1, 0.65, 0.1, flash, 0, -0.32, 0, leg);
    }
    box(0.06, 0.06, 0.6, flash, 0, 0.85, -0.85, g).rotation.x = 0.5;
    for (const s of [-1, 1]) box(0.06, 0.06, 0.04, M.lampRed, 0.12 * s, 0.98, 0.98, g, false);
  } else if (kind === 'burrower') { // chitin beast with sickle legs
    flash = mat('#8a6a42', { metal: 0.2, rough: 0.5, flat: true }).clone();
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), flash); body.scale.set(1, 0.6, 1.5); body.position.y = 1.1; g.add(body);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 0), chitin); head.position.set(0, 1.0, 1.6); g.add(head);
    for (const s of [-1, 1]) {
      const mand = new THREE.Mesh(CONE, tooth); mand.position.set(0.35 * s, 0.85, 2.1); mand.rotation.x = Math.PI / 2; mand.rotation.z = 0.4 * s; mand.scale.setScalar(2); g.add(mand);
      for (let i = 0; i < 3; i++) {
        const leg = new THREE.Group(); leg.position.set(0.9 * s, 1.1, 0.7 - i * 0.7); g.add(leg); legs.push(leg);
        box(1.2, 0.12, 0.12, chitin, 0.6 * s, 0.2, 0, leg).rotation.z = 0.6 * s;
        box(0.12, 1.2, 0.12, chitin, 1.2 * s, -0.4, 0, leg);
      }
    }
    const tail = new THREE.Mesh(CONE, chitin); tail.position.set(0, 1.4, -1.9); tail.rotation.x = -2.3; tail.scale.setScalar(3); g.add(tail);
  } else if (kind === 'spitter') { // mutated spore pod on root legs
    flash = mat('#6f8a3a', { map: null, metal: 0, rough: 0.6 }).clone();
    const stalk = cyl(0.25, 0.4, 1.4, 8, flash, 0, 0.7, 0, g);
    void stalk;
    const pod = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 10), flash); pod.position.y = 2.0; pod.scale.set(1, 0.9, 1); g.add(pod);
    for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.18 + (i % 3) * 0.05, 8, 6), glowGreen); const a = i * 0.7; b.position.set(Math.cos(a) * 0.85, 1.8 + (i % 3) * 0.35, Math.sin(a) * 0.85); g.add(b); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const r = cyl(0.08, 0.12, 1.3, 5, flash, Math.cos(a) * 0.6, 0.3, Math.sin(a) * 0.6, g); r.rotation.z = Math.cos(a) * 1.1; r.rotation.x = -Math.sin(a) * 1.1; }
    const mouth = new THREE.Object3D(); mouth.position.set(0, 2.2, 0.9); g.add(mouth); g.userData.mouth = mouth;
  } else if (kind === 'rig') { // raider rig like ours (sheet 1 "war rig"): black-red tractor, armored trailer, roof guns
    flash = mat('#5a2a20').clone();
    const dark = mat('#2a2522'), plate = mat('#8a7a70', { metal: 0.2, rough: 0.85, map: PHOTO.iron }), red = mat('#b05a40', { rough: 0.85, map: PHOTO.rust });
    // tractor at +z, trailer behind; origin at the middle of the body
    box(1.1, 0.35, 6.5, M.darkMetal, 0, 0.85, 4.2, g);
    box(2.4, 1.9, 1.9, flash, 0, 2.25, 4.6, g);
    box(2.1, 0.5, 0.06, M.glass, 0, 2.8, 5.56, g, false);
    for (let i = 0; i < 7; i++) box(0.06, 0.9, 0.06, dark, -0.9 + i * 0.3, 2.75, 5.6, g, false);
    box(2.0, 1.1, 1.9, flash, 0, 1.75, 6.5, g);
    box(2.8, 1.0, 0.35, dark, 0, 1.0, 7.55, g);
    for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(CONE, M.darkMetal); c.position.set(-1.3 + i * 0.43, 1.0, 7.9); c.rotation.x = Math.PI / 2; c.scale.setScalar(1.8); g.add(c); }
    for (const s of [-1, 1]) { cyl(0.13, 0.13, 3.2, 8, M.chrome, 1.12 * s, 3.0, 3.6, g); box(0.15, 0.1, 0.05, M.lampRed, 0.7 * s, 1.4, 7.42, g, false); }
    box(2.6, 2.8, 10, plate, 0, 2.85, -2.6, g);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) box(0.08, 1.2, 1.5, red, 1.34 * s, 2.4 + (i % 2) * 0.5, 1.6 - i * 1.7, g);
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { const c = new THREE.Mesh(CONE, M.darkMetal); c.position.set(1.4 * s, 4.1, 2 - i * 0.85); c.rotation.z = (-Math.PI / 2) * s; g.add(c); }
    for (const z of [5.7, 3.4, 2.2, -4.5, -5.7, -6.9]) for (const x of [-1.2, 1.2]) wheel(x, 0.6, z, 0.6, 0.5);
    const guns: THREE.Object3D[] = [], yaws: THREE.Object3D[] = [];
    for (const z of [0.5, -3.5, -6.5]) {
      const yaw = new THREE.Group(); yaw.position.set(0, 4.35, z); g.add(yaw); yaws.push(yaw);
      cyl(0.55, 0.65, 0.4, 10, dark, 0, 0.2, 0, yaw);
      box(0.8, 0.45, 0.8, M.olive, 0, 0.6, 0, yaw);
      for (const x of [-0.15, 0.15]) cyl(0.06, 0.06, 1.6, 6, M.gunMetal, x, 0.65, 0.9, yaw, 'z');
      const m = new THREE.Object3D(); m.position.set(0, 0.65, 1.75); yaw.add(m); guns.push(m);
      const r = makeFigure('raider'); r.position.set(0, 0.2, -0.6); r.scale.setScalar(0.85); yaw.add(r);
    }
    g.userData.guns = guns; g.userData.yaws = yaws;
    const skull = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16), new THREE.MeshBasicMaterial({ color: '#e8dcc0' }));
    skull.position.set(-1.4, 2.9, -2.6); skull.rotation.y = -Math.PI / 2; g.add(skull);
  } else { // behemoth: hulking brute with glowing boils
    flash = flesh();
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), flash); body.scale.set(1.1, 1, 1.3); body.position.y = 3.2; g.add(body);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 0), flash); head.position.set(0, 3.6, 2.6); g.add(head);
    box(1.2, 0.3, 0.6, tooth, 0, 3.0, 3.3, g);
    for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), glowGreen); const a = i * 1.3; b.position.set(Math.cos(a) * 2.0, 3 + Math.sin(i) * 1.2, Math.sin(a) * 1.6); g.add(b); }
    for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(CONE, chitin); c.position.set((i % 2 ? 1 : -1) * 0.8, 5.0, 1 - i * 0.5); c.scale.setScalar(3); g.add(c); }
    for (const s of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(2.2 * s, 3.6, 1.0); g.add(arm); legs.push(arm);
      box(0.9, 2.8, 0.9, flash, 0, -1.4, 0.3, arm);
      const leg = new THREE.Group(); leg.position.set(1.1 * s, 1.8, -1.0); g.add(leg); legs.push(leg);
      box(1.0, 1.9, 1.0, flash, 0, -0.9, 0, leg);
    }
    for (const s of [-1, 1]) box(0.15, 0.12, 0.05, M.lampRed, 0.35 * s, 3.8, 3.5, g, false);
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return { mesh: g, flash: flash!, wheels, legs };
}
