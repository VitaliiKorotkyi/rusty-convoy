// Trailer room modules after sheet 5 (tiers 1–3, isometric breakdowns). Module-local coords: centre z=0, floor y=0, furniture on +x.
import * as THREE from 'three';
import { M, box, cyl, mat } from '../engine/materials';
import type { ModuleId } from '../game/modules';

export const SLOT = 2.2;
export interface Spots { work: THREE.Vector3[]; sleep: THREE.Vector3[]; eat: THREE.Vector3[]; heal: THREE.Vector3[] }
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const steel = mat('#8d918f', { metal: 0.7, rough: 0.4, map: null });
const tierWall = ['#6b5a46', '#7d7462', '#8d9194'];
const screen = (c: string) => mat(c, { map: null, emissive: c, ei: 2.5 });
const plant = mat('#5f9a3a', { map: null, metal: 0, rough: 0.8, flat: true });
const growLight = mat('#ff8ad8', { map: null, emissive: '#ff4fd0', ei: 3 });

function bulb(g: THREE.Object3D, z: number, lvl: number) {
  box(0.25, 0.05, 0.25, lvl >= 3 ? screen('#bfe8ff') : M.lamp, 0, 2.7, z, g, false);
}

export function buildModule(id: ModuleId, lvl: number, built: boolean): { group: THREE.Group; spots: Spots } {
  const g = new THREE.Group();
  const spots: Spots = { work: [], sleep: [], eat: [], heal: [] };
  const len = (id === 'greenhouse' ? 2 : 1) * SLOT;
  box(0.06, 2.75, len - 0.1, mat(tierWall[lvl - 1]), 1.26, 1.4, 0, g, false); // inner lining
  bulb(g, 0, lvl);
  if (!built) { // scaffold and a work spot for the welder
    const y = mat('#d8a020', { map: null });
    for (const x of [0.15, 1.15]) for (const z of [-len / 2 + 0.3, len / 2 - 0.3]) box(0.06, 2.4, 0.06, y, x, 1.2, z, g, false);
    for (const h of [0.8, 1.6, 2.4]) box(1.06, 0.05, len - 0.5, y, 0.65, h, 0, g, false);
    spots.work.push(V(0.1, 0, 0));
    return { group: g, spots };
  }
  switch (id) {
    case 'bunks': {
      const ys = [0.35, 0.85, 1.35, 1.85, 2.35].slice(0, lvl + 2); // must match beds(lvl)
      for (const y of ys) {
        box(0.9, 0.08, 2.0, lvl >= 2 ? steel : M.darkMetal, 0.78, y, 0, g);
        box(0.8, 0.12, 1.85, lvl >= 3 ? mat('#5b7a8c', { map: null }) : M.cloth, 0.78, y + 0.1, 0, g);
        spots.sleep.push(V(0.78, y + 0.12, 0.85));
      }
      for (const z of [-1, 1]) box(0.05, 2.7, 0.05, M.darkMetal, 0.35, 1.35, z, g, false);
      if (lvl >= 2) box(0.4, 1.8, 0.45, mat('#5b5f55'), 1.0, 0.9, -0.85, g);
      spots.work.push(V(0.0, 0, 0));
      break;
    }
    case 'kitchen': {
      box(0.6, 0.9, 1.2, lvl >= 3 ? steel : M.wood, 0.95, 0.45, -0.5, g);
      box(0.5, 0.06, 0.5, M.lamp, 0.95, 0.93, -0.75, g, false); // stove top
      box(0.25, 1.5, 0.9, M.wood, 1.12, 1.8, 0.4, g); // food shelves
      for (let i = 0; i < 4; i++) cyl(0.08, 0.08, 0.2, 6, [M.red, M.yellow, M.blue][i % 3], 1.05, 1.5 + (i % 2) * 0.45, 0.1 + i * 0.18, g);
      box(0.7, 0.06, 0.9, M.wood, 0.65, 0.75, 0.55, g); // table
      box(0.3, 0.4, 0.9, M.wood, 0.15, 0.22, 0.55, g); // bench
      if (lvl >= 2) box(0.4, 0.4, 0.4, steel, 1.0, 1.15, -0.2, g); // microwave/galley
      spots.work.push(V(0.4, 0, -0.55));
      spots.eat.push(V(0.15, -0.28, 0.3), V(0.15, -0.28, 0.85));
      if (lvl >= 3) spots.eat.push(V(0.15, -0.28, -0.1));
      break;
    }
    case 'workshop': {
      box(0.75, 0.9, 1.4, mat('#5a4a38'), 0.85, 0.45, 0.2, g);
      box(0.2, 1.3, 0.2, M.yellow, 0.95, 1.55, -0.7, g); // welding rig
      box(0.9, 0.15, 0.15, M.yellow, 0.6, 2.1, -0.7, g);
      cyl(0.14, 0.14, 1.1, 8, M.red, 1.05, 0.55, -0.35, g);
      cyl(0.14, 0.14, 1.1, 8, M.blue, 1.05, 0.55, -0.65, g);
      box(0.06, 0.8, 1.2, mat('#6b5a46'), 1.2, 1.6, 0.3, g); // tool rack
      if (lvl >= 2) cyl(0.25, 0.25, 0.1, 12, steel, 0.85, 1.0, 0.6, g, 'x'); // grinder
      spots.work.push(V(0.35, 0, 0.2));
      if (lvl >= 3) spots.work.push(V(0.35, 0, -0.6));
      break;
    }
    case 'ammo': {
      box(0.6, 1.4, 0.6, M.red, 0.9, 0.7, -0.4, g); // ammo press (sheet 5)
      box(0.4, 0.3, 0.3, M.darkMetal, 0.75, 1.5, -0.4, g);
      for (let i = 0; i < 4; i++) box(0.5, 0.3, 0.35, M.ammoGreen, 0.9, 0.15 + (i % 2) * 0.3, 0.3 + ((i / 2) | 0) * 0.4, g);
      box(0.06, 1.2, 1.6, mat('#5a4a38'), 1.2, 1.6, 0, g); // weapon rack
      for (let i = 0; i < 4; i++) box(0.05, 1.0, 0.05, M.gunMetal, 1.15, 1.6, -0.6 + i * 0.4, g, false);
      spots.work.push(V(0.35, 0, -0.4));
      if (lvl >= 3) spots.work.push(V(0.35, 0, 0.5));
      break;
    }
    case 'medbay': {
      const bedY = [0.6, 1.55].slice(0, lvl >= 3 ? 2 : 1);
      for (const y of bedY) {
        box(0.75, 0.1, 1.9, mat('#9fd0c8', { map: null }), 0.8, y, 0.1, g);
        spots.heal.push(V(0.8, y + 0.1, 0.9));
      }
      box(0.3, 0.35, 0.08, screen('#4dff9a'), 1.1, 1.6, -0.9, g); // vitals monitor
      cyl(0.1, 0.1, 1.0, 8, mat('#3a7a4a'), 1.05, 0.5, -0.75, g);
      box(0.4, 0.6, 0.3, M.red, 1.0, 0.3, -0.35, g); // med locker
      spots.work.push(V(0.3, 0, -0.5));
      if (lvl >= 3) spots.work.push(V(0.3, 0, 0.6));
      break;
    }
    case 'storage': {
      for (const y of [0.4, 1.2, 2.0]) box(0.7, 0.05, 1.9, M.darkMetal, 0.85, y, 0, g);
      for (let i = 0; i < 3 + lvl * 2; i++) {
        const y = [0.45, 1.25, 2.05][i % 3];
        if (i % 2) cyl(0.2, 0.2, 0.55, 8, [M.red, M.yellow, M.blue][i % 3], 0.85, y + 0.28, -0.7 + (i * 0.33) % 1.4, g);
        else box(0.5, 0.45, 0.4, M.ammoGreen, 0.85, y + 0.23, -0.6 + (i * 0.37) % 1.3, g);
      }
      spots.work.push(V(0.3, 0, 0));
      break;
    }
    case 'water': {
      cyl(0.4, 0.4, 1.8, 12, mat('#4a7fa8'), 0.85, 0.9, -0.4, g);
      if (lvl >= 2) cyl(0.35, 0.35, 1.6, 12, mat('#4a7fa8'), 0.85, 0.8, 0.5, g);
      cyl(0.05, 0.05, 1.2, 6, M.chrome, 0.85, 2.2, 0, g, 'z');
      box(0.3, 0.25, 0.08, screen('#5fd0ff'), 1.15, 1.4, 0.1, g);
      spots.work.push(V(0.35, 0, 0));
      break;
    }
    case 'greenhouse': {
      for (const z of [-1.4, -0.3, 0.8]) {
        box(0.8, 0.5, 0.9, M.wood, 0.8, 0.25, z, g);
        for (let i = 0; i < 2 + lvl; i++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16 + i * 0.02, 0), plant); p.position.set(0.6 + (i % 2) * 0.35, 0.62, z - 0.3 + i * 0.18); g.add(p); }
      }
      box(0.9, 0.05, 3.6, growLight, 0.8, 2.3, -0.3, g, false);
      spots.work.push(V(0.3, 0, -0.9), V(0.3, 0, 0.6));
      break;
    }
    case 'lab': {
      box(0.7, 0.8, 1.4, steel, 0.85, 0.4, 0, g);
      box(0.06, 0.5, 0.7, screen('#5ff2ff'), 1.15, 1.25, -0.2, g);
      box(0.06, 0.35, 0.4, screen('#ffd65f'), 1.15, 1.2, 0.5, g);
      for (let i = 0; i < lvl + 1; i++) cyl(0.06, 0.06, 0.35, 8, screen(['#7dff4a', '#ff7de9', '#7dd8ff'][i % 3]), 0.7 + i * 0.12, 0.98, -0.55, g);
      box(0.25, 1.6, 0.6, mat('#5a5f66'), 1.1, 2.0, 0.6, g);
      spots.work.push(V(0.35, 0, -0.1));
      break;
    }
    case 'dronebay': { // console + docked drone on a rack
      box(0.6, 0.9, 0.9, steel, 0.9, 0.45, -0.4, g);
      box(0.06, 0.45, 0.6, screen('#7dd8ff'), 1.2, 1.25, -0.4, g);
      box(0.9, 0.08, 0.9, mat('#5a5f66'), 0.75, 1.5, 0.55, g);
      box(0.35, 0.15, 0.35, mat('#3a3f46'), 0.75, 1.62, 0.55, g);
      for (const [x, z] of [[0.45, 0.25], [1.05, 0.25], [0.45, 0.85], [1.05, 0.85]]) cyl(0.12, 0.12, 0.02, 10, steel, x, 1.68, z, g);
      spots.work.push(V(0.3, 0, -0.4));
      break;
    }
  }
  return { group: g, spots };
}
