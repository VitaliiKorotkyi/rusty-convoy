// The rig after sheet 2: long-nose rusty tractor + ribbed living trailer whose length grows with the truck class.
import * as THREE from 'three';
import { M, box, cyl, mat } from '../engine/materials';
import { clamp, damp } from '../engine/loop';
import { roadX, terrainHeight, ROAD_HALF } from '../world/terrain';
import { buildArmor, buildFront, buildTurret, buildWheel, type TurretRig } from './parts';
import { buildModule, SLOT, type Spots } from './interior';
import { makeFigure } from '../crew/figure';
import type { Loadout, ModuleInst } from '../game/state';
import { CLASSES } from '../game/catalog';
import { MODULES } from '../game/modules';

export const HITCH_Z = -1.8;
export const FLOOR_Y = 1.45;
export const LANE = -0.75; // walkway along the see-through wall

export interface Controls { throttle: number; steer: number; brake: boolean; nitro?: boolean }
export interface Room { index: number; z: number; spots: Spots }

const xrayMat = new THREE.MeshBasicMaterial({ color: '#7fd8ff', transparent: true, opacity: 0.08, depthWrite: false });

export class Truck {
  root = new THREE.Group();
  tractor = new THREE.Group();
  trailer = new THREE.Group();
  /** visible only in x-ray; holds rooms and crew */
  interior = new THREE.Group();
  crewLayer = new THREE.Group();
  turrets: (TurretRig | null)[] = [];
  rooms: Room[] = [];
  saws: THREE.Object3D[] = [];
  /** prone sniper on the roof's rear, shown while someone holds the post */
  sniperPost = makeFigure('sniper');
  stacks: THREE.Object3D[] = [];
  rearWheelsLocal: THREE.Vector3[] = [];
  bodyLen = 10;
  trailerLen = 7.6; // kingpin → trailer axle centre
  cls = 0;

  pos = new THREE.Vector3();
  yaw = 0; speed = 0; steer = 0; yawRate = 0;
  axle = new THREE.Vector3();
  trailerYaw = 0;
  onRoad = true;
  xray = false;

  private shell = new THREE.Group();
  private rooms3d = new THREE.Group();
  private sockets: { front: THREE.Group; roof: THREE.Group[]; cab: THREE.Group };
  private wheels: { h: THREE.Group; steer: boolean }[] = [];
  private armor = { cab: new THREE.Group(), trailer: new THREE.Group() };
  private cabKit = new THREE.Group();
  private xrayMeshes: THREE.Mesh[] = [];
  private lights: THREE.PointLight[] = [];
  private spin = 0;
  private sus = { y: 0, p: 0, r: 0, tp: 0, tr: 0 };

  constructor() {
    this.root.add(this.tractor, this.trailer);
    this.trailer.add(this.shell, this.interior);
    this.interior.add(this.rooms3d, this.crewLayer);
    this.buildTractor();
    const sock = (p: THREE.Object3D, x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
    this.sockets = { front: sock(this.tractor, 0, 1.15, 3.95), cab: sock(this.tractor, 0, 3.25, 0.7), roof: [] };
    this.interior.visible = false;
  }

  private buildTractor() {
    const t = this.tractor, paint = M.cabPaint;
    box(1.1, 0.35, 7.6, M.darkMetal, 0, 0.85, 0.5, t);
    for (const s of [-1, 1]) {
      cyl(0.38, 0.38, 1.3, 14, M.chrome, 1.15 * s, 1.0, 0.3, t, 'z');
      box(0.5, 0.12, 1.4, M.darkMetal, 1.15 * s, 0.55, 0.3, t);
      cyl(0.12, 0.12, 3.4, 10, M.chrome, 1.12 * s, 2.9, -0.15, t);
      const top = new THREE.Object3D(); top.position.set(1.12 * s, 4.65, -0.15); t.add(top); this.stacks.push(top);
      cyl(0.16, 0.16, 0.5, 10, M.darkMetal, 1.12 * s, 2.0, -0.15, t);
      box(0.55, 0.12, 1.3, paint, 1.15 * s, 1.55, 2.75, t).rotation.z = -0.25 * s;
      box(0.1, 0.35, 0.25, M.chrome, 1.3 * s, 2.7, 1.75, t);
    }
    box(2.4, 1.9, 1.9, paint, 0, 2.25, 0.9, t);
    box(2.1, 0.75, 0.06, M.glass, 0, 2.75, 1.86, t, false);
    for (const s of [-1, 1]) box(0.06, 0.6, 1.0, M.glass, 1.21 * s, 2.75, 1.1, t, false);
    box(2.42, 1.6, 1.0, paint, 0, 2.1, -0.5, t);
    box(2.0, 1.1, 1.95, paint, 0, 1.75, 2.85, t);
    box(1.9, 0.12, 1.9, paint, 0, 2.33, 2.8, t).rotation.x = -0.04;
    box(1.6, 1.05, 0.1, M.chrome, 0, 1.75, 3.84, t);
    for (let i = 0; i < 8; i++) box(0.04, 0.9, 0.06, M.darkMetal, -0.7 + i * 0.2, 1.75, 3.9, t, false);
    for (const s of [-1, 1]) {
      cyl(0.17, 0.17, 0.12, 12, M.lamp, 0.8 * s, 1.35, 3.88, t, 'z');
      for (let i = 0; i < 2; i++) cyl(0.1, 0.1, 0.1, 10, M.lamp, (0.35 + i * 0.3) * s, 3.28, 1.75, t, 'z');
    }
    box(0.5, 0.12, 0.12, M.lampRed, 0, 3.25, 1.4, t, false);
    box(1.6, 0.18, 1.0, M.darkMetal, 0, 1.2, HITCH_Z, t);
    const driver = makeFigure('driver');
    driver.position.set(0.5, 1.4, 1.1);
    t.add(driver);
    t.add(this.armor.cab, this.cabKit);
  }

  /** Welded cab armour, 0–3: door plates → window grilles, bull frame, hazard hood → armoured windshield with a vision slit. */
  setCab(lvl: number) {
    const k = this.cabKit; k.clear();
    if (lvl >= 1) for (const s of [-1, 1]) { box(0.08, 1.0, 1.6, M.rivet, 1.25 * s, 2.0, 0.9, k); box(0.06, 0.6, 1.8, M.rivet, 1.03 * s, 1.6, 2.85, k); }
    if (lvl >= 2) {
      for (let i = 0; i < 6; i++) box(0.05, 0.75, 0.05, M.darkMetal, -0.9 + i * 0.36, 2.75, 1.92, k, false);
      box(2.3, 0.12, 0.12, M.darkMetal, 0, 2.5, 3.95, k); for (const s of [-1, 1]) box(0.12, 1.2, 0.12, M.darkMetal, 1.05 * s, 1.95, 3.95, k);
      box(1.9, 0.03, 0.5, M.hazard, 0, 2.42, 3.4, k, false);
    }
    if (lvl >= 3) {
      box(2.2, 0.3, 0.08, M.rivet, 0, 3.0, 1.95, k); box(2.2, 0.3, 0.08, M.rivet, 0, 2.5, 1.95, k);
      box(2.5, 0.12, 2.0, M.rivet, 0, 3.27, 0.9, k);
      for (const s of [-1, 1]) box(0.08, 0.6, 1.0, M.rivet, 1.27 * s, 2.75, 1.1, k);
    }
  }

  /** Rebuild the trailer shell, roof sockets and axles for a truck class. Call applyLoadout() after. */
  /** Length follows the modules actually installed (min 3 bays); the frame class sets width, armour kit and turret count. */
  setClass(cls: number, used = CLASSES[cls].slots) {
    this.cls = cls;
    const C = CLASSES[cls], slots = Math.min(C.slots, Math.max(3, used));
    const L = (this.bodyLen = 1.2 + slots * SLOT), zc = 0.6 - L / 2, zr = 0.6 - L;
    this.shell.clear();
    this.xrayMeshes = [];
    const r = this.shell, wallMat = mat(['#b89a74', '#9c9a7a', '#8f9396', '#7f8a86'][cls]);
    box(1.2, 0.3, L, M.darkMetal, 0, 1.25, zc, r);
    box(2.6, 0.1, L, M.wood, 0, FLOOR_Y - 0.05, zc, r);
    const far = new THREE.Group(), near = new THREE.Group(), roof = new THREE.Group();
    r.add(far, near, roof);
    box(0.08, 2.8, L, wallMat, 1.3, 2.85, zc, far);
    box(0.08, 2.8, L, wallMat, -1.3, 2.85, zc, near);
    box(2.68, 0.1, L, wallMat, 0, 4.28, zc, roof);
    box(2.6, 2.8, 0.08, wallMat, 0, 2.85, 0.6, r);
    box(2.6, 2.8, 0.08, wallMat, 0, 2.85, zr, r);
    const ribs = Math.round(L / 1.2);
    for (let i = 0; i <= ribs; i++) {
      const z = 0.55 - (i * (L - 0.1)) / ribs;
      box(0.12, 2.9, 0.14, M.darkMetal, 1.36, 2.85, z, far);
      box(0.12, 2.9, 0.14, M.darkMetal, -1.36, 2.85, z, near);
      box(2.8, 0.12, 0.14, M.darkMetal, 0, 4.33, z, roof);
    }
    for (let i = 0; i < slots; i++) {
      const z = -SLOT * i - SLOT / 2;
      box(0.06, 0.38, 0.6, i % 2 ? M.window : M.glass, 1.34, 3.2, z, far, false);
      box(0.06, 0.38, 0.6, i % 2 ? M.window : M.glass, -1.34, 3.2, z, near, false);
    }
    for (const s of [-1, 1]) {
      const posts = Math.round(L / 1.6);
      for (let i = 0; i <= posts; i++) box(0.05, 0.7, 0.05, M.darkMetal, 1.25 * s, 4.65, 0.4 - (i * (L - 0.4)) / posts, roof, false);
      box(0.05, 0.05, L - 0.2, M.darkMetal, 1.25 * s, 5.0, zc, roof, false);
    }
    for (let i = 0; i < 9; i++) box(0.5, 0.05, 0.05, M.darkMetal, 0.7, 1.7 + i * 0.32, zr - 0.08, r, false);
    box(2.6, 0.6, 0.3, M.red, 0, 1.0, zr + 0.1, r);
    box(0.3, 0.15, 0.05, M.lampRed, 0.9, 1.0, zr - 0.07, r, false);
    box(0.3, 0.15, 0.05, M.lampRed, -0.9, 1.0, zr - 0.07, r, false);
    // frame kit: riveted belt → hazard-striped skirts and roof rails → spikes along the sides
    for (const s of [-1, 1]) {
      const side = s > 0 ? far : near;
      if (cls >= 1) box(0.1, 0.7, L - 0.3, M.rivet, 1.42 * s, 1.75, zc, side);
      if (cls >= 2) { box(0.1, 0.35, L - 0.3, M.hazard, 1.44 * s, 1.2, zc, side); box(0.12, 0.12, L - 0.4, M.darkMetal, 1.3 * s, 4.55, zc, roof); }
      if (cls >= 3) for (let i = 0; i < Math.round(L / 1.4); i++) cyl(0, 0.12, 0.6, 6, M.chrome, 1.55 * s, 2.3, 0.2 - i * 1.4, side).rotation.z = -s * Math.PI / 2;
    }
    this.xrayMeshes.push(...(near.children as THREE.Mesh[]), ...(roof.children as THREE.Mesh[]));
    for (const m of this.xrayMeshes) m.userData.mat = m.material;

    for (const s of this.sockets.roof) s.removeFromParent();
    this.sockets.roof = [];
    for (let k = 0; k < C.roof; k++) {
      const z = this.roofZ(k);
      cyl(0.75, 0.75, 0.12, 14, M.darkMetal, 0, 4.33, z, roof);
      const s = new THREE.Group(); s.position.set(0, 4.3, z); this.trailer.add(s); this.sockets.roof.push(s);
      for (const x of [LANE - 0.3, LANE + 0.3]) box(0.05, 2.8, 0.05, M.chrome, x, FLOOR_Y + 1.4, z, r, false);
      for (let i = 0; i < 8; i++) box(0.6, 0.04, 0.04, M.chrome, LANE, FLOOR_Y + 0.3 + i * 0.33, z, r, false);
    }
    r.scale.x = 1 + 0.07 * cls; // wider frames: walls, skirts and slat cage spread out, the crew space stays the same
    r.add(this.armor.trailer);
    this.sniperPost.rotation.set(-Math.PI / 2, 0, 0);
    this.sniperPost.position.set(0.3, 4.42, zr + 1.6);
    this.sniperPost.visible = false;
    r.add(this.sniperPost);

    const zA = zr + 2.2;
    this.trailerLen = -zA;
    this.trailer.userData.axles = [zA + 0.6, zA - 0.6, ...(cls >= 2 ? [zA + 1.8] : []), ...(cls >= 3 ? [zA + 3.0] : [])];
    this.rearWheelsLocal = [new THREE.Vector3(1.2, 0.2, -2.3), new THREE.Vector3(-1.2, 0.2, -2.3), new THREE.Vector3(1.2, 0.2, zA - 0.6), new THREE.Vector3(-1.2, 0.2, zA - 0.6)];

    for (const l of this.lights) l.removeFromParent();
    this.lights = [];
    for (let i = 0; i < Math.ceil(slots / 3); i++) {
      const l = new THREE.PointLight(0xffb070, 8, 8, 1.5);
      l.position.set(0, 3.8, -1.5 - i * 3 * SLOT);
      this.interior.add(l); this.lights.push(l);
    }
    this.setXray(this.xray);
  }

  roofZ(k: number) { const n = CLASSES[this.cls].roof; return 0.6 - (this.bodyLen * (k + 0.5)) / n; }
  /** Trailer-local point where crew climbs to turret i (0 = cab turret, via the front door). */
  ladder(i: number) { return i === 0 ? new THREE.Vector3(LANE, 0, 0.3) : new THREE.Vector3(LANE, 0, this.roofZ(i - 1)); }

  setModules(mods: ModuleInst[]) {
    this.rooms3d.clear();
    this.rooms = [];
    let slot = 0;
    mods.forEach((m, index) => {
      const size = MODULES[m.id].size, z = -SLOT * slot - (SLOT * size) / 2;
      const { group, spots } = buildModule(m.id, m.level, m.build >= 1);
      group.position.set(0, FLOOR_Y, z);
      this.rooms3d.add(group);
      for (const s of [...spots.work, ...spots.sleep, ...spots.eat, ...spots.heal]) s.z += z;
      this.rooms.push({ index, z, spots });
      slot += size;
      box(1.3, 2.7, 0.06, mat('#6b5a46'), 0.62, FLOOR_Y + 1.35, -SLOT * slot, this.rooms3d, false);
    });
  }

  applyLoadout(l: Loadout) {
    const fill = (s: THREE.Group, o: THREE.Object3D | null) => { s.clear(); if (o) s.add(o); };
    const front = buildFront(l.front);
    fill(this.sockets.front, front);
    this.saws = front.userData.saws;
    const socks = [this.sockets.cab, ...this.sockets.roof];
    this.turrets = socks.map((s, i) => {
      const rig = buildTurret(l.turrets[i] ?? 'none');
      fill(s, rig?.group ?? null);
      return rig;
    });
    const a = buildArmor(l.armor, this.bodyLen);
    this.armor.cab.clear(); this.armor.cab.add(a.cab);
    this.armor.trailer.clear(); this.armor.trailer.add(a.trailer);
    for (const w of this.wheels) w.h.removeFromParent();
    const slots = [
      { p: this.tractor, x: 1.2, z: 2.75, steer: true, dual: false }, { p: this.tractor, x: -1.2, z: 2.75, steer: true, dual: false },
      ...[-1.0, -2.3].flatMap((z) => [{ p: this.tractor, x: 1.15, z, steer: false, dual: true }, { p: this.tractor, x: -1.15, z, steer: false, dual: true }]),
      ...(this.trailer.userData.axles as number[]).flatMap((z) => [{ p: this.trailer, x: 1.15, z, steer: false, dual: true }, { p: this.trailer, x: -1.15, z, steer: false, dual: true }]),
    ];
    this.wheels = slots.map((s) => {
      const h = buildWheel(l.wheels, s.dual);
      h.position.set(s.x, h.userData.r, s.z);
      s.p.add(h);
      return { h, steer: s.steer };
    });
  }

  place(x: number, z: number, yaw: number) {
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.speed = 0;
    this.axle.set(x - Math.sin(yaw) * (this.trailerLen - HITCH_Z), 0, z - Math.cos(yaw) * (this.trailerLen - HITCH_Z));
  }

  setXray(on: boolean) {
    this.xray = on;
    for (const m of this.xrayMeshes) { m.material = on ? xrayMat : m.userData.mat; m.castShadow = !on; }
    this.interior.visible = on;
    this.armor.trailer.visible = !on; // slat cage would hide the cutaway
  }

  update(dt: number, c: Controls, roadMax: number, sandMax: number, hasFuel: boolean) {
    this.onRoad = Math.abs(this.pos.x - roadX(this.pos.z)) < ROAD_HALF + 1.5;
    const vmax = (this.onRoad ? roadMax : sandMax) * (c.nitro ? 1.45 : 1);
    let acc = 0;
    if (c.throttle > 0 && hasFuel) acc = (c.nitro ? 14 : 6.5) * (1 - clamp(this.speed / vmax, 0, 1)) + 0.4;
    else if (c.throttle < 0) acc = this.speed > 0.5 ? -14 : -4;
    if (c.brake) acc = -Math.sign(this.speed) * 20;
    const drag = (this.speed > vmax ? (this.speed - vmax) * 1.2 : 0) + Math.sign(this.speed) * (this.onRoad ? 0.35 : 1.4);
    const prev = this.speed;
    this.speed += (acc - drag) * dt;
    if (c.brake && Math.sign(prev) !== Math.sign(this.speed)) this.speed = 0;
    if (c.throttle === 0 && !c.brake && Math.abs(this.speed) < 0.3) this.speed = 0;
    this.speed = clamp(this.speed, -6, c.nitro ? 55 : 40);

    const maxSteer = 0.55 / (1 + Math.abs(this.speed) * 0.06);
    this.steer = damp(this.steer, c.steer * maxSteer, 5, dt);
    this.yawRate = (this.speed * Math.tan(this.steer)) / 4.6;
    this.yaw += this.yawRate * dt;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    this.pos.x += fx * this.speed * dt;
    this.pos.z += fz * this.speed * dt;

    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const h = (f: number, s: number) => terrainHeight(this.pos.x + fx * f + rx * s, this.pos.z + fz * f + rz * s);
    const hf = (h(2.7, 1.1) + h(2.7, -1.1)) / 2, hb = (h(-1.7, 1.1) + h(-1.7, -1.1)) / 2;
    const hl = (h(2.7, 1.1) + h(-1.7, 1.1)) / 2, hr = (h(2.7, -1.1) + h(-1.7, -1.1)) / 2;
    const lean = clamp(this.speed * this.yawRate * 0.012, -0.08, 0.08);
    const bump = this.onRoad ? 0 : Math.sin(this.pos.z * 1.7) * 0.012 * Math.min(1, Math.abs(this.speed) / 10);
    this.sus.y = damp(this.sus.y, (hf + hb) / 2, 10, dt);
    this.sus.p = damp(this.sus.p, Math.atan2(hb - hf, 4.4) + bump, 8, dt);
    this.sus.r = damp(this.sus.r, Math.atan2(hl - hr, 2.2) + lean, 6, dt);
    this.pos.y = this.sus.y;
    this.tractor.position.copy(this.pos);
    this.tractor.rotation.set(this.sus.p, this.yaw, this.sus.r, 'YXZ');
    this.tractor.updateMatrixWorld();

    const king = this.tractor.localToWorld(new THREE.Vector3(0, 0, HITCH_Z));
    const dx = king.x - this.axle.x, dz = king.z - this.axle.z, len = Math.hypot(dx, dz) || 1;
    this.axle.set(king.x - (dx / len) * this.trailerLen, 0, king.z - (dz / len) * this.trailerLen);
    this.trailerYaw = Math.atan2(dx, dz);
    const trx = Math.cos(this.trailerYaw), trz = -Math.sin(this.trailerYaw);
    const ha = terrainHeight(this.axle.x, this.axle.z);
    const hal = terrainHeight(this.axle.x + trx, this.axle.z + trz), har = terrainHeight(this.axle.x - trx, this.axle.z - trz);
    this.sus.tp = damp(this.sus.tp, Math.atan2(ha - king.y, this.trailerLen), 8, dt);
    this.sus.tr = damp(this.sus.tr, Math.atan2(hal - har, 2.2) + lean * 0.7, 5, dt);
    this.trailer.position.copy(king);
    this.trailer.rotation.set(this.sus.tp, this.trailerYaw, this.sus.tr, 'YXZ');
    this.trailer.updateMatrixWorld();

    this.spin += (this.speed * dt) / 0.56;
    for (const w of this.wheels) {
      w.h.children[0].rotation.x = this.spin;
      if (w.steer) w.h.rotation.y = this.steer;
    }
    for (const s of this.saws) s.rotation.x += dt * 30;
  }

  /** World-space point on the rig's spine, t∈[0,1] from bumper to trailer tail. */
  spine(t: number, out = new THREE.Vector3()) {
    const front = this.tractor.localToWorld(new THREE.Vector3(0, 2, 3.9));
    const tail = this.trailer.localToWorld(new THREE.Vector3(0, 2.5, 0.6 - this.bodyLen));
    return out.lerpVectors(front, tail, t);
  }
  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
}
