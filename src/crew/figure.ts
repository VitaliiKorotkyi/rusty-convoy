import * as THREE from 'three';
import { M, mat } from '../engine/materials';

// Palettes after sheet 8 (crew classes) and sheet 1 (raiders).
export const LOOKS = {
  driver: { body: '#6b4a2e', legs: '#4a3f33', hat: '#5a3a22' },
  gunner: { body: '#5e6440', legs: '#4c4a36', hat: '#a02a20' },
  mechanic: { body: '#3e5f82', legs: '#3e5f82', hat: '#5f5f5f' },
  medic: { body: '#e6e2d6', legs: '#5a5650', hat: '#cfcac0' },
  scientist: { body: '#c9b48a', legs: '#4a4038', hat: '#9a9a9a' },
  sniper: { body: '#7a6a4a', legs: '#4f4636', hat: '#6a5a3a' },
  passenger: { body: '#8a7a5e', legs: '#5a5040', hat: '#6e5a40' },
  raider: { body: '#3a2a22', legs: '#2d2622', hat: '#8a1c14' },
} as const;
export type Look = keyof typeof LOOKS;

const CAP = new THREE.CapsuleGeometry(0.2, 0.5, 4, 8);
const LEG = new THREE.CapsuleGeometry(0.09, 0.45, 3, 6);
const HEAD = new THREE.SphereGeometry(0.16, 10, 8);
const HAT = new THREE.CylinderGeometry(0.17, 0.17, 0.1, 10);
const plain = (c: string) => mat(c, { map: null, metal: 0, rough: 0.9 });

/** ~1.7m stylized figure; origin at the feet. userData.legs for walk animation. */
export function makeFigure(look: Look): THREE.Group {
  const p = LOOKS[look], g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  const legs = [add(LEG, plain(p.legs), -0.1, 0.32, 0), add(LEG, plain(p.legs), 0.1, 0.32, 0)];
  add(CAP, plain(p.body), 0, 0.98, 0);
  add(HEAD, M.head, 0, 1.43, 0.02);
  add(HAT, plain(p.hat), 0, 1.55, 0);
  g.userData.legs = legs;
  return g;
}

export function animateWalk(fig: THREE.Group, t: number, moving: boolean) {
  const legs = fig.userData.legs as THREE.Mesh[];
  const s = moving ? Math.sin(t * 10) * 0.5 : 0;
  legs[0].rotation.x = s;
  legs[1].rotation.x = -s;
}
