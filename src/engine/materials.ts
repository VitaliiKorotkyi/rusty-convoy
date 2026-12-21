import * as THREE from 'three';

let seed = 1337;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, w = size) {
  const c = document.createElement('canvas');
  c.width = w; c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function blotch(g: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}

/** Neutral light base with rust blotches and streaks: the material color tints the paint, rust stays rust. */
export const rustTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#d2cdc4'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) {
    const v = (150 + rnd() * 100) | 0;
    g.fillStyle = `rgba(${v},${v - 8},${v - 16},0.22)`;
    g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 3, 1 + rnd() * 3);
  }
  for (let i = 0; i < 80; i++) blotch(g, rnd() * s, rnd() * s, 3 + rnd() * 24, '125,55,20', 0.75);
  for (let i = 0; i < 50; i++) { g.fillStyle = 'rgba(105,48,18,0.22)'; g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 2, 12 + rnd() * 60); }
  g.strokeStyle = 'rgba(60,40,30,0.35)'; g.lineWidth = 1;
  for (let i = 0; i < 6; i++) { const y = rnd() * s; g.beginPath(); g.moveTo(0, y); g.lineTo(s, y + (rnd() - 0.5) * 6); g.stroke(); }
});

export const sandTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) {
    const v = (200 + rnd() * 55) | 0;
    g.fillStyle = `rgba(${v},${v - 10},${v - 25},0.5)`;
    g.fillRect(rnd() * s, rnd() * s, 1, 1);
  }
  for (let i = 0; i < 30; i++) blotch(g, rnd() * s, rnd() * s, 10 + rnd() * 40, '190,160,120', 0.25);
});

export const roadTex = canvasTex(512, (g, s) => {
  const w = 128;
  g.fillStyle = '#5b5750'; g.fillRect(0, 0, w, s);
  for (let i = 0; i < 8000; i++) {
    const v = (60 + rnd() * 60) | 0;
    g.fillStyle = `rgba(${v},${v - 3},${v - 8},0.5)`;
    g.fillRect(rnd() * w, rnd() * s, 1, 1);
  }
  for (let i = 0; i < 20; i++) blotch(g, rnd() * w, rnd() * s, 6 + rnd() * 20, '200,165,115', 0.35); // sand drifting over
  g.strokeStyle = 'rgba(30,28,25,0.7)';
  for (let i = 0; i < 12; i++) { // cracks
    let x = rnd() * w, y = rnd() * s;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 20; y += rnd() * 18; g.lineTo(x, y); }
    g.stroke();
  }
  g.fillStyle = 'rgba(225,215,190,0.75)';
  g.fillRect(6, 0, 3, s); g.fillRect(w - 9, 0, 3, s);
  g.fillStyle = 'rgba(230,175,60,0.85)';
  for (let y = 0; y < s; y += 128) g.fillRect(w / 2 - 2, y, 4, 64);
}, 128);

/** Texture cut from the concept sheet 11 swatches; mirrored 2×2 so the photo tiles without seams. */
function photoTex(x: number, y: number, w: number, h: number) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!; g.fillStyle = '#9a9088'; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const img = new Image(); img.src = 'art/11.webp';
  img.onload = () => {
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      g.save(); g.translate(sx > 0 ? 0 : 256, sy > 0 ? 0 : 256); g.scale(sx, sy);
      g.drawImage(img, x, y, w, h, 0, 0, 128, 128); g.restore();
    }
    t.needsUpdate = true;
  };
  return t;
}
export const PHOTO = {
  rust: photoTex(467, 378, 46, 31), dust: photoTex(524, 378, 46, 31), rivet: photoTex(595, 378, 46, 31),
  hazard: photoTex(467, 430, 46, 32), olive: photoTex(524, 430, 46, 32), iron: photoTex(722, 378, 46, 31),
};

const cache = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, o: { rough?: number; metal?: number; map?: THREE.Texture | null; emissive?: string; ei?: number; flat?: boolean } = {}) {
  const key = JSON.stringify([color, o.rough, o.metal, o.map?.uuid, o.emissive, o.ei, o.flat]);
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, roughness: o.rough ?? 0.75, metalness: o.metal ?? 0.35,
      map: o.map === undefined ? rustTex : o.map, flatShading: o.flat ?? false,
    });
    if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.ei ?? 2; }
    cache.set(key, m);
  }
  return m;
}

export const M = {
  paint: mat('#d8b898', { map: PHOTO.rust }),
  cabPaint: mat('#c88660', { map: PHOTO.rust }),
  olive: mat('#d0d0c0', { rough: 0.7, map: PHOTO.olive }),
  darkMetal: mat('#6a6460', { rough: 0.6, metal: 0.5, map: PHOTO.iron }),
  gunMetal: mat('#2c2b2a', { rough: 0.45, metal: 0.8, map: null }),
  chrome: mat('#c9c5bd', { rough: 0.25, metal: 0.95, map: null }),
  tire: mat('#1e1c1b', { rough: 0.95, metal: 0, map: null }),
  glass: mat('#1a2328', { rough: 0.1, metal: 0.6, map: null }),
  wood: mat('#7a5634', { rough: 0.9, metal: 0, map: null }),
  cloth: mat('#8c8466', { rough: 1, metal: 0, map: null }),
  sandbag: mat('#b39b6c', { rough: 1, metal: 0, map: null, flat: true }),
  ammoGreen: mat('#a8b090', { rough: 0.7, map: PHOTO.olive }),
  red: mat('#9b2e22', { rough: 0.6 }),
  yellow: mat('#c9a23a', { rough: 0.6 }),
  hazard: mat('#ffffff', { rough: 0.6, map: PHOTO.hazard }),
  rivet: mat('#d8d0c8', { rough: 0.55, metal: 0.5, map: PHOTO.rivet }),
  blue: mat('#2f5878', { rough: 0.6 }),
  head: mat('#c79a76', { rough: 0.8, metal: 0, map: null }),
  lamp: mat('#ffd9a0', { map: null, emissive: '#ffb860', ei: 3 }),
  lampRed: mat('#ff6040', { map: null, emissive: '#ff3010', ei: 4 }),
  window: mat('#ffcf8a', { map: null, emissive: '#ff9c40', ei: 1.6 }),
  neon: mat('#ff6ab0', { map: null, emissive: '#ff2f8f', ei: 5 }),
  rock: mat('#a0663f', { rough: 0.95, metal: 0, flat: true, map: sandTex }),
  rockDark: mat('#7e4a2e', { rough: 0.95, metal: 0, flat: true, map: sandTex }),
  cactus: mat('#5d6b3c', { rough: 0.9, metal: 0, map: null, flat: true }),
  concrete: mat('#b5a990', { rough: 0.95, metal: 0, map: sandTex }),
};

type P = THREE.Object3D;
const BOX = new THREE.BoxGeometry(1, 1, 1);
export function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, parent: P, shadow = true) {
  const mesh = new THREE.Mesh(BOX, m);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const cylCache = new Map<string, THREE.CylinderGeometry>();
/** axis: 'y' upright, 'x' sideways (wheels), 'z' forward (barrels) */
export function cyl(rt: number, rb: number, h: number, seg: number, m: THREE.Material, x: number, y: number, z: number, parent: P, axis: 'x' | 'y' | 'z' = 'y') {
  const key = `${rt},${rb},${h},${seg}`;
  let g = cylCache.get(key);
  if (!g) cylCache.set(key, (g = new THREE.CylinderGeometry(rt, rb, h, seg)));
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export const CONE = new THREE.ConeGeometry(0.08, 0.4, 6);
