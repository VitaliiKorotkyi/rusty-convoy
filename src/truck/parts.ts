// Modular parts modelled after sheet 6 ("Modular truck upgrades") and sheet 2 ("Armored rig").
import * as THREE from 'three';
import { M, box, cyl, mat, CONE } from '../engine/materials';
import { makeFigure } from '../crew/figure';
import type { ArmorId, FrontId, TurretId, WheelId } from '../game/catalog';

export interface TurretRig { group: THREE.Group; yaw: THREE.Object3D; recoil: THREE.Object3D; muzzles: THREE.Object3D[]; spinner?: THREE.Object3D; gunner: THREE.Object3D }

function cone(m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, s = 1, rx = Math.PI / 2) {
  const c = new THREE.Mesh(CONE, m);
  c.position.set(x, y, z); c.rotation.x = rx; c.scale.setScalar(s); c.castShadow = true;
  parent.add(c);
  return c;
}

export function buildTurret(id: TurretId): TurretRig | null {
  if (id === 'none') return null;
  const group = new THREE.Group();
  cyl(0.6, 0.7, 0.25, 14, M.darkMetal, 0, 0.12, 0, group);
  for (let i = 0; i < 8; i++) { // sandbag ring, as on sheet 2
    const a = (i / 8) * Math.PI * 2;
    const b = box(0.55, 0.22, 0.3, M.sandbag, Math.sin(a) * 0.95, 0.12, Math.cos(a) * 0.95, group);
    b.rotation.y = a;
  }
  const yaw = new THREE.Group(); yaw.position.y = 0.25; group.add(yaw);
  cyl(0.45, 0.5, 0.35, 12, M.olive, 0, 0.17, 0, yaw);
  const recoil = new THREE.Group(); recoil.position.set(0, 0.6, 0.15); yaw.add(recoil);
  const muzzles: THREE.Object3D[] = [];
  const muzzle = (x: number, y: number, z: number, p: THREE.Object3D) => { const m = new THREE.Object3D(); m.position.set(x, y, z); p.add(m); muzzles.push(m); };
  let spinner: THREE.Object3D | undefined;

  if (id === 'twinmg') {
    box(0.55, 0.32, 0.7, M.olive, 0, 0, 0, recoil);
    for (const x of [-0.15, 0.15]) { cyl(0.045, 0.045, 1.4, 6, M.gunMetal, x, 0.03, 1.0, recoil, 'z'); muzzle(x, 0.03, 1.72, recoil); }
    box(0.28, 0.26, 0.35, M.ammoGreen, 0.42, -0.05, -0.05, recoil);
    box(1.0, 0.55, 0.06, M.olive, 0, 0.12, 0.42, recoil);
  } else if (id === 'minigun') {
    box(0.5, 0.4, 0.8, M.darkMetal, 0, 0, -0.1, recoil);
    spinner = new THREE.Group(); spinner.position.set(0, 0, 0.9); recoil.add(spinner);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; cyl(0.035, 0.035, 1.2, 6, M.gunMetal, Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0, spinner, 'z'); }
    cyl(0.16, 0.16, 0.12, 10, M.darkMetal, 0, 0, 0.45, spinner, 'z');
    muzzle(0, 0, 1.55, recoil);
    box(0.35, 0.35, 0.45, M.ammoGreen, -0.45, -0.05, -0.1, recoil);
    box(0.06, 0.06, 0.6, M.yellow, -0.27, 0.0, 0.2, recoil); // feed chute
  } else if (id === 'mortar') { // sheet 6: high-angle launcher with optical sight
    const tube = new THREE.Group(); tube.rotation.x = -0.9; recoil.add(tube);
    cyl(0.17, 0.2, 1.5, 12, M.olive, 0, 0, 0.55, tube, 'z');
    cyl(0.22, 0.22, 0.15, 12, M.darkMetal, 0, 0, 1.3, tube, 'z');
    muzzle(0, 0, 1.4, tube);
    box(0.5, 0.25, 0.5, M.darkMetal, 0, -0.25, 0, recoil);
    box(0.08, 0.2, 0.25, M.glass, 0.3, 0.1, 0.1, recoil);
  } else { // flak
    box(0.9, 0.5, 1.0, M.olive, 0, 0, 0, recoil);
    for (const x of [-0.28, 0.28]) {
      cyl(0.09, 0.09, 2.2, 8, M.gunMetal, x, 0.1, 1.5, recoil, 'z');
      cyl(0.13, 0.13, 0.3, 8, M.darkMetal, x, 0.1, 2.55, recoil, 'z');
      muzzle(x, 0.1, 2.75, recoil);
    }
    cyl(0.12, 0.12, 0.6, 8, M.chrome, 0, -0.2, 0.6, recoil, 'z'); // shock absorber
  }
  const gunner = makeFigure('gunner');
  gunner.scale.setScalar(0.85);
  gunner.position.set(0, -0.55, -0.75);
  gunner.visible = false;
  yaw.add(gunner);
  return { group, yaw, recoil, muzzles, spinner, gunner };
}

/** Front socket. userData.saws = discs that spin. */
export function buildFront(id: FrontId): THREE.Group {
  const g = new THREE.Group(), saws: THREE.Object3D[] = [];
  const steel = mat('#6e6a62', { rough: 0.55, metal: 0.7 });
  if (id === 'ram') {
    for (const y of [-0.3, 0.15, 0.6]) cyl(0.06, 0.06, 2.3, 8, steel, 0, y, 0.15, g, 'x');
    for (const x of [-1.05, -0.5, 0, 0.5, 1.05]) cyl(0.06, 0.06, 1.2, 8, steel, x, 0.15, 0.15, g);
  } else if (id === 'spikes') {
    const plate = box(2.4, 1.1, 0.15, M.hazard, 0, 0.1, 0.2, g);
    plate.rotation.x = -0.2;
    for (let i = 0; i < 7; i++) for (const y of [-0.2, 0.35]) cone(M.darkMetal, -1.0 + i * 0.33 + (y > 0 ? 0.16 : 0), y, 0.55, g, 1.6);
  } else if (id === 'saws') {
    for (const x of [-0.95, 0.95]) {
      box(0.15, 0.15, 1.2, M.yellow, x, 0.25, 0.1, g);
      cyl(0.07, 0.07, 0.8, 8, M.chrome, x, 0.45, -0.2, g, 'z');
      const disc = new THREE.Group(); disc.position.set(x, -0.05, 0.85); g.add(disc);
      cyl(0.72, 0.72, 0.05, 28, M.chrome, 0, 0, 0, disc, 'x');
      cyl(0.15, 0.15, 0.12, 10, M.darkMetal, 0, 0, 0, disc, 'x');
      for (let t = 0; t < 18; t++) {
        const a = (t / 18) * Math.PI * 2;
        const tooth = box(0.05, 0.14, 0.1, M.darkMetal, 0, Math.sin(a) * 0.76, Math.cos(a) * 0.76, disc, false);
        tooth.rotation.x = -a;
      }
      saws.push(disc);
    }
  } else { // blade
    const b = box(2.9, 1.2, 0.18, mat('#7b5a34'), 0, 0.05, 0.8, g);
    b.rotation.x = 0.25;
    for (let i = 0; i < 9; i++) cone(M.darkMetal, -1.3 + i * 0.325, -0.55, 0.95, g, 1.2, Math.PI / 2 + 0.6);
    for (const x of [-0.8, 0.8]) { cyl(0.08, 0.08, 1.1, 8, M.chrome, x, 0.5, 0.2, g, 'z'); cyl(0.12, 0.12, 0.6, 8, M.yellow, x, 0.5, -0.2, g, 'z'); }
  }
  g.userData.saws = saws;
  return g;
}

/** A wheel assembly: the returned group steers, child[0] spins. */
export function buildWheel(id: WheelId, dual = false): THREE.Group {
  const holder = new THREE.Group(), spin = new THREE.Group();
  holder.add(spin);
  const r = id === 'balloon' ? 0.64 : 0.56, w = (id === 'balloon' ? 0.6 : 0.45) * (dual ? 1.6 : 1);
  cyl(r, r, w, 20, M.tire, 0, 0, 0, spin, 'x');
  cyl(r * 0.55, r * 0.55, w + 0.04, 10, mat('#6d6355', { metal: 0.6 }), 0, 0, 0, spin, 'x');
  cyl(0.1, 0.1, w + 0.1, 6, M.chrome, 0, 0, 0, spin, 'x');
  const n = id === 'balloon' ? 0 : 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (id === 'spiked') {
      const c = cone(M.chrome, 0, Math.sin(a) * (r + 0.05), Math.cos(a) * (r + 0.05), spin, 0.9, 0);
      c.rotation.x = Math.PI / 2 - a;
    } else {
      box(w * 0.9, 0.12, 0.12, M.tire, 0, Math.sin(a) * r, Math.cos(a) * r, spin, false);
    }
  }
  holder.userData.r = r;
  return holder;
}

/** Armor tiers from sheet 6: patchwork scrap / military plating / slat cage + sandbags. */
export function buildArmor(tier: ArmorId, L = 12): { cab: THREE.Group; trailer: THREE.Group } {
  const cab = new THREE.Group(), trailer = new THREE.Group();
  if (tier === 1) {
    const plate = M.rivet;
    for (const [x, y, z, w, h, r] of [[1.23, 2.1, 0.9, 0.9, 0.7, 0.1], [-1.23, 2.3, 1.1, 0.8, 0.6, -0.15], [1.02, 1.75, 2.8, 1.0, 0.5, 0.05], [-1.02, 1.8, 2.4, 0.7, 0.45, 0.2]] as const) {
      const p = box(0.05, h, w, plate, x, y, z, cab);
      p.rotation.x = r;
    }
    for (let i = 0; i < 7; i++) box(0.03, 0.75, 0.03, M.darkMetal, -0.9 + i * 0.3, 2.7, 1.9, cab, false); // mesh over windshield
    for (let i = 0; i < 3; i++) box(2.0, 0.03, 0.03, M.darkMetal, 0, 2.4 + i * 0.3, 1.9, cab, false);
    for (let i = 0; i < Math.floor(L / 2.4); i++) box(0.05, 0.9, 1.3, plate, 1.33, 2.6, -1.5 - i * 2.2, trailer).rotation.x = (i % 2 ? 0.08 : -0.06);
  } else if (tier === 2) {
    const mil = mat('#6c6f4a', { rough: 0.6, metal: 0.5 });
    for (const s of [-1, 1]) {
      box(0.08, 1.5, 1.9, mil, 1.24 * s, 2.25, 0.9, cab);
      box(0.08, 0.9, 1.9, mil, 1.03 * s, 1.75, 2.85, cab);
      box(0.1, 2.4, L - 0.4, mil, 1.36 * s, 2.85, 0.6 - L / 2, trailer);
    }
    for (let i = 0; i < 5; i++) box(1.7, 0.06, 0.12, M.darkMetal, 0, 2.45 + i * 0.12, 1.92, cab, false); // louvers
    box(2.05, 0.08, 1.9, mil, 0, 2.33, 2.85, cab);
  } else {
    const slat = mat('#8b6a3e', { metal: 0.5 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 9; i++) box(0.05, 2.0, 0.05, slat, 1.45 * s, 2.3, 0 + i * 0.25, cab, false);
      box(0.05, 0.05, 2.3, slat, 1.45 * s, 3.2, 1.0, cab, false);
      box(0.05, 0.05, 2.3, slat, 1.45 * s, 1.4, 1.0, cab, false);
      for (let i = 0; i < Math.floor(L / 0.29); i++) box(0.05, 2.6, 0.05, slat, 1.5 * s, 2.85, 0.4 - i * 0.29, trailer, false);
      box(0.05, 0.06, L - 0.2, slat, 1.5 * s, 4.1, 0.6 - L / 2, trailer, false);
      box(0.05, 0.06, L - 0.2, slat, 1.5 * s, 1.6, 0.6 - L / 2, trailer, false);
    }
    for (let i = 0; i < 6; i++) box(0.6, 0.25, 0.4, M.sandbag, -0.7 + (i % 3) * 0.7, 2.43 + ((i / 3) | 0) * 0.24, 3.2 - ((i / 3) | 0) * 0.3, cab);
    for (let i = 0; i < 7; i++) box(0.04, 0.8, 0.04, M.darkMetal, -0.9 + i * 0.3, 2.7, 1.92, cab, false);
  }
  return { cab, trailer };
}
