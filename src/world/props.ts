// Region set dressing (sheets 1 and 4) and roadside event props.
import * as THREE from 'three';
import { M, box, cyl, mat, CONE, sandTex } from '../engine/materials';
import { makeFigure } from '../crew/figure';

const concrete = mat('#a89c88', { map: sandTex, metal: 0, rough: 0.95 });
const concreteDark = mat('#7d7366', { map: sandTex, metal: 0, rough: 0.95 });
const rebar = mat('#5a3a26', { metal: 0.6 });
const toxic = new THREE.MeshStandardMaterial({ color: '#7dff4a', emissive: '#4dff2a', emissiveIntensity: 1.6, roughness: 0.2 });
const deadWood = mat('#4a3b2e', { map: null, metal: 0, rough: 1 });

/** Gutted concrete building: floors of slabs with missing chunks and rebar. */
export function ruin(r: () => number): THREE.Group {
  const g = new THREE.Group();
  const w = 6 + r() * 8, d = 6 + r() * 8, floors = 1 + ((r() * 4) | 0), fh = 3.4;
  for (let f = 0; f < floors; f++) {
    const y = f * fh;
    const keep = floors - f;
    for (const [x, z, sw, sd] of [[-w / 2, 0, 0.35, d], [w / 2, 0, 0.35, d], [0, -d / 2, w, 0.35], [0, d / 2, w, 0.35]] as const) {
      if (r() < 0.18 * (f + 1)) continue; // collapsed wall
      const hh = f === floors - 1 ? fh * (0.4 + r() * 0.6) : fh;
      box(sw, hh, sd, r() > 0.5 ? concrete : concreteDark, x, y + hh / 2, z, g);
    }
    if (f > 0 && r() > 0.3) box(w * (0.5 + r() * 0.5), 0.3, d * (0.5 + r() * 0.5), concreteDark, (r() - 0.5) * 2, y, (r() - 0.5) * 2, g);
    for (let i = 0; i < 3 && keep; i++) { // windows: dark holes
      box(1.2, 1.4, 0.4, M.glass, (r() - 0.5) * (w - 2), y + 1.8, d / 2, g, false);
    }
  }
  for (let i = 0; i < 5; i++) {
    const b = cyl(0.03, 0.03, 1.5 + r() * 2, 4, rebar, (r() - 0.5) * w, floors * fh + 0.5, (r() - 0.5) * d, g);
    b.rotation.z = (r() - 0.5) * 0.8;
  }
  for (let i = 0; i < 6; i++) { // rubble
    const s = 0.5 + r() * 1.4;
    box(s, s * 0.6, s, concreteDark, (r() - 0.5) * (w + 6), s * 0.3, (r() - 0.5) * (d + 6), g).rotation.set(r(), r(), r());
  }
  return g;
}

/** Broken highway overpass spanning the road. */
export function overpass(r: () => number, span: number): THREE.Group {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    box(1.4, 7.5, 1.4, concrete, (s * span) / 2, 3.75, -2, g);
    box(1.4, 7.5, 1.4, concrete, (s * span) / 2, 3.75, 2, g);
  }
  const gap = r() > 0.5;
  const piece = (x0: number, x1: number, tilt: number) => {
    const b = box(x1 - x0, 0.9, 6, concreteDark, (x0 + x1) / 2, 7.9, 0, g);
    b.rotation.z = tilt;
  };
  if (gap) { piece(-span / 2 - 6, -2, 0.03); piece(3, span / 2 + 6, -0.05); }
  else piece(-span / 2 - 6, span / 2 + 6, 0);
  for (const s of [-1, 1]) box(span + 12, 0.6, 0.2, M.darkMetal, 0, 8.6, s * 2.9, g).visible = !gap;
  box(8, 3, 0.2, mat('#2f5878'), span / 2 + 2, 10.5, 0, g); // faded highway sign
  return g;
}

export function toxicPool(r: () => number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(2 + r() * 5, 14), toxic);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.06;
  m.scale.set(1, 0.6 + r() * 0.8, 1);
  return m;
}
export function deadTree(r: () => number): THREE.Group {
  const g = new THREE.Group(), h = 3 + r() * 3;
  cyl(0.12, 0.22, h, 5, deadWood, 0, h / 2, 0, g).rotation.z = (r() - 0.5) * 0.3;
  for (let i = 0; i < 3; i++) { const b = cyl(0.04, 0.07, 1.4, 4, deadWood, 0.4, h * (0.5 + i * 0.15), 0, g); b.rotation.z = -0.9 - r() * 0.6; b.rotation.y = r() * 6; }
  return g;
}
export function glowBarrels(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const b = cyl(0.35, 0.35, 1, 10, M.yellow, (i % 2) * 0.8, 0.5, ((i / 2) | 0) * 0.8, g);
    if (i === 3) { b.rotation.z = 1.5; b.position.y = 0.35; }
  }
  const p = new THREE.Mesh(new THREE.CircleGeometry(1.2, 10), toxic); p.rotation.x = -Math.PI / 2; p.position.set(1, 0.05, 1.2); g.add(p);
  return g;
}

function signTex(text: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d8c39a'; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#5a3a22'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 118);
  g.fillStyle = '#3a2416'; g.font = 'bold 54px Russo One, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Two-board signpost: the + side board points left in the chase view. */
export function signpost(left: string, right: string): THREE.Group {
  const g = new THREE.Group();
  cyl(0.12, 0.14, 5, 6, M.wood, 0, 2.5, 0, g);
  const board = (text: string, y: number, dx: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshStandardMaterial({ map: signTex(text), roughness: 0.9, side: THREE.DoubleSide }));
    m.position.set(dx, y, 0); m.rotation.y = Math.PI; m.castShadow = true;
    g.add(m);
  };
  board('◄ ' + left, 4.2, -1.6); // plane is turned to face the driver, so its local +x is world −x
  board(right + ' ►', 3.0, 1.6);
  return g;
}

export function barricade(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const x = -4 + i * 2;
    const c = box(2.2, 1.1, 0.4, i % 2 ? mat('#7a4c2c') : mat('#5c5c50'), x, 0.6, 0, g);
    c.rotation.y = (i % 2 ? 0.15 : -0.1);
  }
  for (let i = 0; i < 4; i++) { // tank traps / cheval de frise (sheet 4)
    const x = -3.5 + i * 2.4;
    const a = box(0.15, 0.15, 2.4, M.darkMetal, x, 0.8, 0.9, g); a.rotation.set(0.7, 0.6, 0);
    const b = box(0.15, 0.15, 2.4, M.darkMetal, x, 0.8, 0.9, g); b.rotation.set(-0.7, -0.6, 0);
  }
  cyl(0.5, 0.5, 1.6, 8, M.tire, -5.2, 0.4, 0.3, g, 'x');
  cyl(0.5, 0.5, 1.6, 8, M.tire, 5.2, 0.4, 0.3, g, 'x');
  return g;
}

export function survivor(): THREE.Group {
  const g = new THREE.Group();
  const f = makeFigure('passenger'); f.rotation.y = Math.PI; g.add(f);
  cyl(0.3, 0.35, 0.8, 8, M.red, 1.2, 0.4, 0, g); // burning barrel
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.2, 0.4) }));
  fire.position.set(1.2, 1.05, 0); g.add(fire);
  cyl(0.04, 0.04, 1.8, 4, M.wood, -0.9, 0.9, 0, g);
  box(1.0, 0.6, 0.04, mat('#d8c39a', { map: null }), -0.9, 1.7, 0, g);
  g.userData.fire = fire.position.clone();
  return g;
}

/** Burnt-out convoy (sheet 9 «Abandoned convoy»): tipped tanker truck, a wrecked car, tyres and drums. */
export function wreckedConvoy(): THREE.Group {
  const g = new THREE.Group(), burnt = mat('#3a2c24', { rough: 0.95 }), rust = mat('#8a4a2a', { rough: 0.9 });
  const truck = new THREE.Group(); g.add(truck);
  box(2.3, 1.8, 2, rust, 0, 1.5, 3.2, truck); box(2.1, 0.5, 0.06, M.glass, 0, 1.9, 4.22, truck, false);
  box(1, 0.3, 7, M.darkMetal, 0, 0.6, 0, truck);
  cyl(1.2, 1.2, 5.2, 12, burnt, 0, 1.9, -0.6, truck, 'z');
  for (const z of [3, -1.5, -2.8]) for (const x of [-1.1, 1.1]) cyl(0.5, 0.5, 0.4, 10, M.tire, x, 0.5, z, truck, 'x');
  truck.rotation.set(0, 0.35, 0.22);
  const car = new THREE.Group(); car.position.set(-4, 0, -7); car.rotation.set(0.1, -0.9, Math.PI * 0.9); g.add(car);
  box(1.8, 0.7, 3.8, burnt, 0, 0.6, 0, car); box(1.5, 0.5, 1.8, burnt, 0, 1.2, -0.3, car);
  for (let i = 0; i < 4; i++) cyl(0.45, 0.45, 0.35, 10, M.tire, 3 + i * 0.6, 0.18, -4 + (i % 2) * 0.8, g);
  for (let i = 0; i < 3; i++) cyl(0.3, 0.3, 0.85, 8, i ? M.red : burnt, -1.5 + i * 0.7, 0.43, -3.5, g);
  g.userData.smoke = new THREE.Vector3(0, 3, -0.5);
  return g;
}

/** Salvage cache: wrecked crate stack with a red beacon pole. */
export function cache(): THREE.Group {
  const g = new THREE.Group();
  box(1.2, 0.8, 0.9, M.ammoGreen, 0, 0.4, 0, g).rotation.y = 0.3;
  box(0.8, 0.6, 0.8, M.olive, 0.9, 0.3, 0.6, g);
  cyl(0.35, 0.35, 0.9, 10, M.red, -0.9, 0.45, 0.3, g);
  cyl(0.04, 0.04, 3.2, 4, M.darkMetal, 0.2, 1.6, -0.6, g);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.8, 0.3) }));
  beacon.position.set(0.2, 3.25, -0.6); g.add(beacon);
  return g;
}

export function spikeStrip(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 14; i++) { const c = new THREE.Mesh(CONE, M.darkMetal); c.position.set(-4 + i * 0.6, 0.15, 0); c.rotation.z = (i % 2 ? 0.5 : -0.5); g.add(c); }
  return g;
}

/** Raid sites (sheet 4 style): door faces local +z; userData.door is the entrance in local coords. */
export function raidSite(kind: 'warehouse' | 'military' | 'lab'): THREE.Group {
  const g = new THREE.Group();
  const sign = (text: string, y: number, z: number, w = 6) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshStandardMaterial({ map: signTex(text), roughness: 0.9 }));
    m.position.set(0, y, z); g.add(m);
  };
  const corrugated = mat('#8a8070', { metal: 0.5, rough: 0.6 });
  if (kind === 'warehouse') { // corrugated hangar with a half-open roller door
    box(14, 6, 12, corrugated, 0, 3, 0, g);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 12.2, 16, 1, false, -Math.PI / 2, Math.PI), corrugated);
    roof.rotation.x = Math.PI / 2; roof.rotation.z = Math.PI / 2; roof.scale.set(1, 1, 0.45); roof.position.y = 6; roof.castShadow = true; g.add(roof);
    box(5, 2.4, 0.2, M.darkMetal, 0, 4.6, 6.05, g);
    box(5, 3.4, 0.1, mat('#1a1410'), 0, 1.7, 6.02, g, false);
    for (let i = 0; i < 5; i++) box(1.1, 0.9, 1.1, i % 2 ? M.ammoGreen : M.wood, -5 + i * 0.6, 0.45, 7 + (i % 3), g);
    sign('СКЛАД 17', 7.2, 6.1);
  } else if (kind === 'military') { // concrete bunker, sandbags, watchtower
    box(12, 4, 10, concrete, 0, 2, 0, g);
    box(12.6, 0.6, 10.6, concreteDark, 0, 4.3, 0, g);
    box(3, 2.8, 0.1, mat('#1a1410'), 0, 1.4, 5.02, g, false);
    for (let i = 0; i < 8; i++) box(1.2, 0.5, 0.7, M.sandbag, -5 + i * 1.4, 0.25 + (i % 2) * 0.5, 7, g);
    for (const x of [-7.5, 7.5]) { for (const z of [-1, 1]) cyl(0.12, 0.12, 7, 5, M.darkMetal, x + z * 0.9, 3.5, 4 + z * 0.9, g); box(2.4, 0.2, 2.4, M.wood, x, 7, 4, g); box(2.4, 1, 0.1, M.olive, x, 7.6, 5.2, g); }
    box(1.6, 1.2, 0.1, M.red, 0, 3.4, 5.05, g);
    sign('ВОЕН. ЧАСТЬ', 5.6, 5.4);
  } else { // research institute: pale block, green-lit windows, dish
    const pale = mat('#c8c4b4', { map: sandTex, metal: 0, rough: 0.9 }), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 4, 1) });
    box(12, 8, 9, pale, 0, 4, 0, g);
    for (let f = 0; f < 2; f++) for (let i = 0; i < 4; i++) { const w = box(1.4, 1, 0.1, i % 3 ? M.glass : glow, -4.5 + i * 3, 2.5 + f * 3.2, 4.52, g, false); w.castShadow = false; }
    box(2.4, 2.8, 0.1, mat('#1a1410'), 0, 1.4, 4.53, g, false);
    cyl(0.15, 0.15, 3, 6, M.darkMetal, 3, 9.5, 0, g);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 3), M.chrome);
    dish.position.set(3, 11, 0); dish.rotation.x = 2.2; g.add(dish);
    sign('НИИ «ВОСХОД»', 8.8, 4.6);
  }
  g.userData.door = new THREE.Vector3(0, 0, kind === 'warehouse' ? 6.5 : kind === 'military' ? 5.5 : 5);
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return g;
}

// ---------- sheet 10: roadside landmarks and flora ----------
const leaf = mat('#5e7a34', { map: null, metal: 0, rough: 0.9, flat: true });
const leafDry = mat('#7d7a45', { map: null, metal: 0, rough: 1, flat: true });
const bark = mat('#6b5038', { map: null, metal: 0, rough: 1 });
const adobe = mat('#c79a6a', { map: sandTex, metal: 0, rough: 1, flat: true });
const water = new THREE.MeshStandardMaterial({ color: '#3fa6b8', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.85, emissive: '#0e3a44', emissiveIntensity: 0.4 });

export function palm(r: () => number): THREE.Group {
  const g = new THREE.Group(), h = 5 + r() * 3, lean = (r() - 0.5) * 0.5;
  for (let i = 0; i < 5; i++) { const t = cyl(0.22 - i * 0.02, 0.26 - i * 0.02, h / 5 + 0.05, 6, bark, lean * i * 0.4, (h / 5) * (i + 0.5), 0, g); t.rotation.z = -lean * 0.4; }
  for (let i = 0; i < 7; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.35, 3.2, 3), leaf);
    const a = (i / 7) * Math.PI * 2;
    f.position.set(lean * 2 + Math.cos(a) * 1.3, h + 0.1, Math.sin(a) * 1.3);
    f.rotation.set(Math.sin(a) * 1.9, 0, -Math.cos(a) * 1.9); f.scale.z = 0.25; g.add(f);
  }
  return g;
}
export function acacia(r: () => number): THREE.Group {
  const g = new THREE.Group(), h = 3 + r() * 2;
  const t = cyl(0.15, 0.25, h, 5, bark, 0, h / 2, 0, g); t.rotation.z = (r() - 0.5) * 0.3;
  const c = new THREE.Mesh(new THREE.CylinderGeometry(3 + r(), 2.2, 0.7, 7), r() > 0.5 ? leaf : leafDry); c.position.y = h + 0.2; g.add(c);
  return g;
}
export function joshua(r: () => number): THREE.Group {
  const g = new THREE.Group(), h = 2 + r() * 1.5;
  cyl(0.18, 0.24, h, 5, bark, 0, h / 2, 0, g);
  for (let i = 0; i < 3; i++) {
    const a = r() * 6, arm = new THREE.Group(); arm.position.y = h * (0.6 + r() * 0.3); arm.rotation.set(0, a, 0.7 + r() * 0.4); g.add(arm);
    cyl(0.12, 0.14, 1.4, 5, bark, 0, 0.7, 0, arm);
    const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), leafDry); tuft.position.y = 1.5; arm.add(tuft);
  }
  return g;
}
export function tumbleweed(r: () => number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 + r() * 0.3, 1), new THREE.MeshStandardMaterial({ color: '#9a7a4a', wireframe: true }));
  m.position.y = 0.4; return m;
}

/** Oasis (sheet 10): spring lake, palms, reeds and a rusty water tower. Fits a 20 m pad. */
export function oasis(r: () => number): THREE.Group {
  const g = new THREE.Group();
  const lake = new THREE.Mesh(new THREE.CircleGeometry(9, 20), water); lake.rotation.x = -Math.PI / 2; lake.position.y = 0.08; lake.scale.set(1, 0.75, 1); g.add(lake);
  const shore = new THREE.Mesh(new THREE.RingGeometry(8.6, 10.5, 20), mat('#7a6a48', { map: sandTex, metal: 0, rough: 1 })); shore.rotation.x = -Math.PI / 2; shore.position.y = 0.05; shore.scale.set(1, 0.75, 1); g.add(shore);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + r() * 0.4, p = palm(r); p.position.set(Math.cos(a) * (10.5 + r() * 3), 0, Math.sin(a) * (8 + r() * 3)); g.add(p); }
  for (let i = 0; i < 14; i++) { const a = r() * 6.28, c = new THREE.Mesh(CONE, leaf); c.scale.set(0.5, 2.4, 0.5); c.position.set(Math.cos(a) * 8.8, 0.5, Math.sin(a) * 6.6); g.add(c); }
  const tw = new THREE.Group(); tw.position.set(13, 0, -6); g.add(tw);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(0.12, 0.12, 6, 5, M.darkMetal, x, 3, z, tw);
  cyl(1.7, 1.7, 2.4, 10, M.paint, 0, 7.2, 0, tw);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1, 10), M.darkMetal); roof.position.y = 8.9; tw.add(roof);
  g.userData.name = 'Оазис';
  return g;
}

/** Crumbled highway bridge: old elevated road alongside, one span fallen. */
export function brokenBridge(r: () => number): THREE.Group {
  const g = new THREE.Group();
  for (const z of [-14, -2, 10]) for (const x of [-2.5, 2.5]) box(1.2, 6, 1.2, concrete, x, 3, z, g);
  box(7, 0.9, 13, concreteDark, 0, 6.4, -8, g);
  const fallen = box(7, 0.9, 12, concreteDark, 0, 3, 5.5, g); fallen.rotation.x = 0.5;
  box(7, 0.9, 6, concreteDark, 0, 6.4, 13, g);
  for (let i = 0; i < 6; i++) cyl(0.04, 0.04, 2 + r() * 2, 4, rebar, -3 + i * 1.2, 6.4, 0.4 + r(), g).rotation.x = 0.8;
  for (let i = 0; i < 5; i++) box(1 + r() * 2, 0.6, 1 + r() * 2, concrete, (r() - 0.5) * 8, 0.3, 4 + (r() - 0.5) * 8, g).rotation.y = r() * 3;
  for (const x of [-3.4, 3.4]) box(0.1, 0.5, 13, M.darkMetal, x, 7.1, -8, g);
  g.userData.name = 'Рухнувший мост';
  return g;
}

/** Abandoned roadhouse / diner with fuel pumps and a dead neon sign. */
export function diner(): THREE.Group {
  const g = new THREE.Group(), wall = mat('#d8c8a8', { map: sandTex, metal: 0, rough: 0.9 });
  box(12, 3.6, 7, wall, 0, 1.8, 0, g);
  box(12.6, 0.4, 7.6, M.red, 0, 3.8, 0, g);
  box(12, 0.3, 2.4, M.darkMetal, 0, 3, -4.6, g); // awning
  for (let i = 0; i < 5; i++) box(1.6, 1.3, 0.1, M.glass, -4.5 + i * 2.2, 1.9, -3.52, g, false);
  box(1.2, 2.2, 0.1, M.wood, 4.8, 1.1, -3.52, g, false);
  cyl(0.12, 0.12, 6, 6, M.darkMetal, -7.5, 3, -5, g);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshStandardMaterial({ map: signTex('ДАЙНЕР 66'), roughness: 0.9, side: THREE.DoubleSide }));
  sign.position.set(-7.5, 6.2, -5); sign.rotation.y = Math.PI / 2; g.add(sign);
  for (const x of [-2, 2]) { // fuel pumps (sheet 11 «refueling pump»)
    box(0.7, 1.6, 0.5, M.red, x, 0.8, -8, g); box(0.5, 0.4, 0.06, M.glass, x, 1.25, -8.26, g, false);
    cyl(0.03, 0.03, 0.8, 4, M.tire, x + 0.4, 0.8, -8, g);
  }
  box(9, 0.2, 3, concreteDark, 0, 0.1, -8, g);
  g.userData.name = 'Придорожная закусочная';
  return g;
}

/** Rusted train wreck: locomotive and two boxcars on a buried track, one car tipped. */
export function trainWreck(r: () => number): THREE.Group {
  const g = new THREE.Group(), rust = mat('#c07a50', { rough: 0.9 }), dark = mat('#5a3a2a', { rough: 0.9 });
  for (const x of [-0.75, 0.75]) box(0.12, 0.15, 40, M.darkMetal, x, 0.08, 0, g);
  for (let z = -19; z < 20; z += 1.4) box(2.4, 0.1, 0.3, M.wood, 0, 0.03, z, g);
  const loco = new THREE.Group(); loco.position.z = 11; loco.rotation.z = 0.06; g.add(loco);
  cyl(1.2, 1.2, 7, 12, rust, 0, 2.2, 0.5, loco, 'z');
  box(2.6, 3, 3, dark, 0, 2.6, -4, loco);
  cyl(0.4, 0.5, 1.6, 8, M.darkMetal, 0, 4, 3, loco);
  for (const z of [-4, -2, 0.5, 2.5]) for (const x of [-1.1, 1.1]) cyl(0.7, 0.7, 0.3, 12, M.darkMetal, x, 0.7, z, loco, 'x');
  box(2.8, 0.6, 0.6, M.darkMetal, 0, 0.8, 4.3, loco);
  const car = (z: number, tip: number) => { const c = new THREE.Group(); c.position.set(tip ? 2.5 : 0, 0, z); c.rotation.set(0, (r() - 0.5) * 0.2, tip); g.add(c);
    box(2.8, 2.8, 8.5, rust, 0, 2.2, 0, c); box(1.4, 2.2, 0.1, dark, 1.41, 2, 0, c, false).rotation.y = Math.PI / 2;
    for (const zz of [-3, 3]) for (const x of [-1.1, 1.1]) cyl(0.5, 0.5, 0.25, 10, M.darkMetal, x, 0.5, zz, c, 'x'); };
  car(1, 0); car(-9.5, 1.35);
  g.userData.name = 'Ржавый поезд';
  return g;
}

/** Ancient adobe ruins: mud-brick walls, an arch and a crumbling tower. */
export function adobeRuins(r: () => number): THREE.Group {
  const g = new THREE.Group();
  const walls: [number, number, number, number, number][] = [[-6, 0, 10, 2.5, 0], [4, -5, 6, 3.2, Math.PI / 2], [6, 4, 5, 1.6, 0], [-9, 6, 4, 2.2, Math.PI / 2]];
  for (const [x, z, w, h, ry] of walls) { const b = box(w, h * (0.7 + r() * 0.3), 0.7, adobe, x, h / 2, z, g); b.rotation.y = ry; }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.45, 6, 10, Math.PI), adobe); arch.position.set(-2, 3, 0); g.add(arch);
  for (const x of [-3.6, -0.4]) box(0.9, 3, 0.9, adobe, x, 1.5, 0, g);
  box(3.2, 7, 3.2, adobe, 8, 3.5, -1, g);
  for (let i = 0; i < 4; i++) box(0.6, 0.6, 0.6, adobe, 6.7 + (i % 2) * 2.6, 7.3, -2.3 + (i >> 1) * 2.6, g);
  box(0.9, 1.3, 0.1, M.tire, 8, 5, 0.62, g, false);
  for (let i = 0; i < 8; i++) box(0.5 + r(), 0.4, 0.5 + r(), adobe, (r() - 0.5) * 18, 0.2, (r() - 0.5) * 12, g).rotation.y = r() * 3;
  g.userData.name = 'Глинобитные руины';
  return g;
}

// ---------- sheet 10, part 2: canyon arch, dry wash and ford, roadside details, more flora ----------
const sage = mat('#8f9a78', { map: null, metal: 0, rough: 1, flat: true });
const pear = mat('#6f8f4a', { map: null, metal: 0, rough: 0.9, flat: true });
const juniperLeaf = mat('#4b5e3a', { map: null, metal: 0, rough: 1, flat: true });
const steel = mat('#9a9890', { metal: 0.6, rough: 0.5 });
export const ford = water;

/** Natural sandstone arch over the canyon road (sheet 10, «Natural Arch Landmark»); spans ±12 m, ~15 m tall. */
export function naturalArch(r: () => number): THREE.Group {
  const g = new THREE.Group(), R = 12 + r() * 2;
  for (const s of [-1, 1]) { box(6, 5, 7, M.rockDark, s * (R + 1), 2.5, 0, g); box(4.5, 4, 6, M.rock, s * R, 6.5, 0, g); }
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI, b = box(3.6, 3, 5.5 - Math.sin(a) * 1.5, i % 3 ? M.rock : M.rockDark, Math.cos(a) * R, 6 + Math.sin(a) * (8 + r() * 0.6), 0, g);
    b.rotation.z = a - Math.PI / 2;
  }
  for (let i = 0; i < 7; i++) { const s = r() > 0.5 ? 1 : -1, b = box(1 + r() * 2, 0.8 + r(), 1 + r() * 2, M.rock, s * (R + 4 + r() * 6), 0.4, (r() - 0.5) * 12, g); b.rotation.y = r() * 3; } // scree
  return g;
}
/** Steel guardrail section with posts, a few dents (sheet 10 «Roadside guardrails»). */
export function guardrail(len: number, r: () => number): THREE.Group {
  const g = new THREE.Group();
  box(0.12, 0.35, len, steel, 0, 0.75, 0, g).rotation.x = (r() - 0.5) * 0.04;
  for (let z = -len / 2; z <= len / 2; z += 2) box(0.12, 0.8, 0.12, M.darkMetal, 0.1, 0.4, z, g);
  return g;
}
/** Kilometre post: white with a red cap. */
export function milePost(): THREE.Group {
  const g = new THREE.Group();
  box(0.25, 1.1, 0.12, mat('#e8e2d2', { map: null, metal: 0 }), 0, 0.55, 0, g);
  box(0.26, 0.2, 0.13, M.red, 0, 1.0, 0, g, false);
  return g;
}
/** Rusty, bent road sign: diamond or round plate on a leaning pole. */
export function roadSign(r: () => number): THREE.Group {
  const g = new THREE.Group(), lean = (r() - 0.5) * 0.4;
  const pole = new THREE.Group(); pole.rotation.z = lean; g.add(pole);
  cyl(0.05, 0.05, 2.6, 5, M.darkMetal, 0, 1.3, 0, pole);
  const plate = r() > 0.5 ? box(0.9, 0.9, 0.05, r() > 0.4 ? M.yellow : M.rivet, 0, 2.6, 0, pole) : cyl(0.5, 0.5, 0.05, 12, M.red, 0, 2.6, 0, pole, 'z');
  plate.rotation.z = r() > 0.5 ? Math.PI / 4 : 0;
  for (let i = 0; i < 3; i++) box(0.06, 0.06, 0.06, M.darkMetal, (r() - 0.5) * 0.6, 2.4 + r() * 0.4, 0.04, pole, false); // bullet holes
  return g;
}
/** Low-poly boulder cluster (sheet 10 «Rock clusters & boulders»). */
export function boulders(r: () => number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0, n = 3 + ((r() * 4) | 0); i < n; i++) {
    const s = 0.6 + r() * 1.8, m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), r() > 0.5 ? M.rock : M.rockDark);
    m.position.set((r() - 0.5) * 5, s * 0.6, (r() - 0.5) * 5); m.rotation.set(r() * 3, r() * 3, 0); m.scale.y = 0.7; m.castShadow = true; g.add(m);
  }
  return g;
}
/** Dead gnarly juniper: twisted trunk, a couple of dark tufts. */
export function juniper(r: () => number): THREE.Group {
  const g = new THREE.Group(), h = 2 + r() * 2;
  const t = cyl(0.1, 0.28, h, 5, deadWood, 0, h / 2, 0, g); t.rotation.z = (r() - 0.5) * 0.6;
  for (let i = 0; i < 2 + ((r() * 2) | 0); i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 + r() * 0.5, 0), juniperLeaf); b.position.set((r() - 0.5) * 1.6, h * (0.7 + r() * 0.4), (r() - 0.5) * 1.2); b.scale.y = 0.6; b.castShadow = true; g.add(b); }
  return g;
}
/** Prickly pear: flat oval pads stacked at angles. */
export function pricklyPear(r: () => number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 4 + ((r() * 4) | 0); i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 4), pear); p.scale.set(1, 1.3, 0.3); p.position.set((r() - 0.5) * 1, 0.35 + r() * 0.9, (r() - 0.5) * 0.6); p.rotation.set(0, r() * 3, (r() - 0.5) * 1.2); p.castShadow = true; g.add(p); }
  return g;
}
/** Sagebrush / desert scrub: a low grey-green clump. */
export function sagebrush(r: () => number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 + r() * 0.3, 0), sage); b.position.set((r() - 0.5) * 0.9, 0.25, (r() - 0.5) * 0.9); b.scale.y = 0.6; g.add(b); }
  return g;
}
/** Distant horizon ridges (sheet 10): unlit, unfogged, they sit just inside the sky and follow the camera. */
export function horizonRidges(): THREE.Group {
  const g = new THREE.Group(), near = new THREE.MeshBasicMaterial({ color: '#b98d6c', fog: false }), far = new THREE.MeshBasicMaterial({ color: '#d2b296', fog: false });
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + Math.sin(i * 7.3) * 0.03, back = i % 2 === 0, d = back ? 820 : 700;
    const h = (back ? 120 : 60) + Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1 * (back ? 140 : 90);
    const m = new THREE.Mesh(new THREE.ConeGeometry(h * (2.2 + (i % 4) * 0.4), h, 6 + (i % 3), 1), back ? far : near);
    m.position.set(Math.cos(a) * d, h / 2 - 25, Math.sin(a) * d); m.rotation.y = i; m.scale.z = 0.5; m.renderOrder = -1; // flattened cones read as ridgelines, not pyramids
    g.add(m);
  }
  g.userData.mats = [near, far];
  return g;
}
