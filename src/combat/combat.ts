import * as THREE from 'three';
import { clamp, wrapAngle } from '../engine/loop';
import type { FX } from '../engine/particles';
import { terrainHeight, roadX } from '../world/terrain';
import type { Truck } from '../truck/truck';
import type { Crew } from '../crew/crew';
import type { GameState } from '../game/state';
import { FRONTS, REGIONS, TURRETS, WHEELS, nearestStationZ, up, type Region } from '../game/catalog';
import { sfx } from '../audio/sfx';
import { artFx } from '../game/loot';
import { pk, tr } from '../game/skills';
import { KINDS, buildEnemy, type Kind } from './enemies';

type St = 'chase' | 'parked' | 'burrow' | 'latched' | 'charge' | 'retreat' | 'idle';
export interface Enemy {
  kind: Kind; mesh: THREE.Group; flashMat: THREE.MeshStandardMaterial; wheels: THREE.Object3D[]; legs: THREE.Object3D[];
  pos: THREE.Vector3; yaw: number; speed: number; hp: number; cd: number; flash: number;
  side: number; off: number; knock: THREE.Vector3; dead: number; st: St; timer: number; latchT: number;
  maxHp: number; wreck?: boolean; guns?: number; name?: string;
}
interface Shot { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; dmg: number; enemy: boolean; splash: number; grav: number; src: number; acid: boolean }

const TRACER = new THREE.BoxGeometry(0.07, 0.07, 2.2);
const BLOB = new THREE.SphereGeometry(0.28, 8, 6);
const SHELL = new THREE.SphereGeometry(0.22, 8, 6);
const tracerMine = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4, 1.4) });
const tracerEnemy = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1.2, 0.7) });
const acidMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 6, 0.8) });
const shellMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.5, 1) });
const G = 22;
const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 7, 4) });
const mineMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.6, 0.3) });
const SNIPE_DMG = 12 * 5, SNIPE_CD = 10;

function buildDrone() {
  const g = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color: '#3a3f46', metalness: 0.6, roughness: 0.4 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  add(new THREE.BoxGeometry(0.7, 0.22, 0.7), body, 0, 0, 0);
  add(new THREE.BoxGeometry(0.12, 0.12, 0.5), body, 0, -0.18, 0.2);
  const rotors: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
    add(new THREE.BoxGeometry(0.5, 0.05, 0.08), body, x / 2, 0, z / 2).rotation.y = Math.atan2(x, z);
    rotors.push(add(new THREE.BoxGeometry(0.7, 0.02, 0.07), body, x, 0.12, z));
  }
  add(new THREE.SphereGeometry(0.06, 6, 4), mineMat, 0, 0.1, 0.36);
  g.userData.rotors = rotors;
  return g;
}

export class Combat {
  enemies: Enemy[] = [];
  private shots: Shot[] = [];
  private spawnT = 3;
  private mutantT = 20;
  private turretCd: number[] = [];
  private v = new THREE.Vector3();
  private w = new THREE.Vector3();
  private w2 = new THREE.Vector3();
  grinding = false;
  private beams: { mesh: THREE.Mesh; life: number }[] = [];
  private snipeCd = new Map<number, number>();
  private mines: { mesh: THREE.Group; pos: THREE.Vector3 }[] = [];
  drone = buildDrone();
  private droneCd = 0;
  private droneAng = 0;
  private droneOut = false;
  onToast: (s: string) => void = () => {};
  onKill: (k: Kind) => void = () => {};
  onWreck: (e: Enemy) => void = () => {};
  onBoss: (name: string) => void = () => {};
  rigNext = 2200;
  /** Alive enemy war rig, for the HUD boss bar. */
  get boss() { return this.enemies.find((e) => e.kind === 'rig' && !e.dead) ?? null; }
  removeWreck(obj: THREE.Object3D) { const i = this.enemies.findIndex((e) => e.mesh === obj); if (i >= 0) this.removeAt(i); }

  constructor(private scene: THREE.Scene, private fx: FX, private truck: Truck, private crew: Crew, private state: GameState) { this.drone.visible = false; scene.add(this.drone); }

  get hostiles() { return this.enemies.filter((e) => !e.dead && e.st !== 'parked').length; }
  /** Anyone close and awake → crew runs to the turrets. */
  get alert() { return this.enemies.some((e) => !e.dead && e.st !== 'parked' && e.pos.distanceTo(this.truck.pos) < 110); }

  spawn(kind: Kind, pos: THREE.Vector3, st: St = 'chase') {
    const b = buildEnemy(kind);
    this.scene.add(b.mesh);
    const e: Enemy = {
      kind, mesh: b.mesh, flashMat: b.flash, wheels: b.wheels, legs: b.legs, pos: pos.clone(), yaw: this.truck.yaw, speed: st === 'chase' ? Math.max(10, this.truck.speed) : 0,
      hp: KINDS[kind].hp * (1 + this.state.dist / 12000), cd: 1.5 + Math.random(), flash: 0, side: Math.random() > 0.5 ? 1 : -1, off: -6 + Math.random() * 14,
      knock: new THREE.Vector3(), dead: 0, st, timer: 0, latchT: 0.15 + Math.random() * 0.8, maxHp: 0,
    };
    e.maxHp = e.hp;
    if (kind === 'burrower' && st === 'chase') { e.st = 'burrow'; b.mesh.visible = false; }
    this.enemies.push(e);
    return e;
  }

  /** Spawn behind/alongside the rig. */
  private around(back: number, side: number) {
    const t = this.truck, f = t.forward;
    const p = t.pos.clone().addScaledVector(f, -back);
    p.x += Math.cos(t.yaw) * side; p.z += -Math.sin(t.yaw) * side;
    return p;
  }

  ambush(x: number, z: number) {
    const n = 3 + Math.min(3, Math.floor(this.state.dist / 2500));
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1, zz = z - 8 - Math.random() * 25;
      const kind: Kind = i === 0 && this.state.dist > 2500 ? 'wagon' : Math.random() < 0.5 ? 'buggy' : 'bike';
      const e = this.spawn(kind, new THREE.Vector3(x + s * (12 + Math.random() * 6), 0, zz), 'parked');
      e.side = s; e.yaw = this.truck.yaw + Math.PI * 0.5 * -s;
    }
  }
  nest(x: number, z: number) {
    for (let i = 0; i < 3; i++) this.spawn('spitter', new THREE.Vector3(x + (Math.random() - 0.5) * 14, 0, z + (Math.random() - 0.5) * 20), 'idle');
    for (let i = 0; i < 4; i++) this.spawn('cripper', new THREE.Vector3(x + (Math.random() - 0.5) * 10, 0, z + 10 + Math.random() * 10), 'parked');
  }
  /** Defence wave while parked at a raid site: monsters from every side. */
  raidWave(w: number, site: string) {
    const km = this.state.dist / 1000, t = this.truck;
    const at = (r: number) => { const a = Math.random() * Math.PI * 2; return t.pos.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); };
    // sized to firepower, not only distance: a stock rig with one turret must be able to hold
    // only turrets someone can man count: the raid party is away, so 3 turrets with 1 free hand fire like 1
    const hands = this.crew.agents.filter((a) => !a.away && a.m.role !== 'passenger').length;
    const guns = Math.min(this.state.loadout.turrets.filter((x) => x !== 'none').length, hands);
    const power = guns + (this.state.modules.some((m) => m.id === 'dronebay' && m.build >= 1) ? 1 : 0) + this.crew.agents.filter((a) => a.m.role === 'sniper').length;
    const n = Math.min(14, 1 + w + power + Math.floor(km * 0.4));
    for (let i = 0; i < n; i++) this.spawn('cripper', at(50 + i * 7 + Math.random() * 10)); // staggered arrival
    if (w >= 3 && power >= 2 && km > 1.5) this.spawn('burrower', at(60)); // chargers need a second gun to answer
    if (site === 'military' && w === 2) for (let i = 0; i < 2; i++) this.spawn(i ? 'bike' : 'buggy', at(70));
    if (w === 4) { if (power >= 2) this.spawn(km > 5 ? 'behemoth' : 'burrower', at(80)); else for (let i = 0; i < 3; i++) this.spawn('cripper', at(80 + i * 6)); }
    sfx.creature('cripper', 50);
  }
  trap() { for (let i = 0; i < 3; i++) this.spawn(i ? 'bike' : 'buggy', this.around(40 + i * 8, (i % 2 ? 1 : -1) * 7)); }

  /** Set during raids: only the raid's own waves come. */
  quiet = false;
  update(dt: number, region: Region) {
    if (!this.quiet) this.spawnWaves(dt, region);
    this.grinding = false;
    this.updateEnemies(dt);
    this.updateTurrets(dt);
    this.updateSnipers(dt);
    this.updateDrone(dt);
    this.updateMines();
    this.updateShots(dt);
  }

  private spawnWaves(dt: number, region: Region) {
    const z = this.truck.pos.z, km = this.state.dist / 1000, R = REGIONS[region];
    if (Math.abs(z - nearestStationZ(z)) < 140 || z < 150) return;
    const alive = this.hostiles;
    // war rig: a mini-boss every ~3 km, one at a time
    if (this.state.dist > this.rigNext && !this.boss) {
      this.rigNext = this.state.dist + 2500 + Math.random() * 1000;
      const e = this.spawn('rig', this.around(75, (Math.random() > 0.5 ? 1 : -1) * 10));
      e.guns = Math.min(3, 1 + Math.floor(km / 3));
      e.hp = e.maxHp = 750 + km * 90;
      (e.mesh.userData.yaws as THREE.Object3D[]).forEach((y, i) => (y.visible = i < e.guns!));
      e.name = ['Ржавый Барон', 'Пыльная Вдова', 'Костолом', 'Железный Пастор', 'Красная Борода'][Math.floor(Math.random() * 5)];
      this.onToast(`⚠ Вражеская фура «${e.name}»!`);
      this.onBoss(e.name);
      sfx.alarm(); sfx.creature('behemoth', 5); this.fx.trauma = Math.min(1, this.fx.trauma + 0.6);
    }
    this.spawnT -= dt * R.raiders;
    if (this.spawnT <= 0 && alive < 2 + Math.floor(km * 1.2) && !this.boss) { // the rig is the whole wave
      this.spawnT = Math.max(2.5, 8 - km * 1.5) * (0.7 + Math.random() * 0.6);
      const roll = Math.random();
      const kind: Kind = km > 1.5 && roll < 0.12 + km * 0.02 ? 'wagon' : roll < 0.55 ? 'bike' : 'buggy';
      this.spawn(kind, this.around(45 + Math.random() * 25, (Math.random() > 0.5 ? 1 : -1) * 8));
      if (kind === 'wagon') this.onToast('⚠ Боевой фургон рейдеров!');
    }
    this.mutantT -= dt * R.mutants;
    if (this.mutantT <= 0 && km > 0.8) {
      this.mutantT = Math.max(10, 30 - km * 3) * (0.7 + Math.random() * 0.6);
      const r = Math.random();
      if (km > 4 && r < 0.08 + (region === 'rad' ? 0.06 : 0)) { this.spawn('behemoth', this.around(70, 12)); this.onToast('☢ БЕГЕМОТ! Держите дистанцию'); sfx.creature('behemoth', 40); }
      else if (r < 0.45) { const n = 3 + Math.floor(Math.random() * (2 + km)); for (let i = 0; i < Math.min(n, 9); i++) this.spawn('cripper', this.around(30 + Math.random() * 30, (Math.random() - 0.5) * 30)); this.onToast('Стая криперов!'); }
      else if (r < 0.75 && km > 1.5) { this.spawn('burrower', this.around(50, (Math.random() > 0.5 ? 1 : -1) * 14)); this.onToast('Под песком что-то движется…'); }
      else if (region === 'rad' || Math.random() < 0.3) { // spitters by the road ahead
        const zz = z + 120 + Math.random() * 60;
        for (let i = 0; i < 2; i++) this.spawn('spitter', new THREE.Vector3(roadX(zz) + (i ? 1 : -1) * (10 + Math.random() * 6), 0, zz + i * 15), 'idle');
      }
    }
  }

  private updateEnemies(dt: number) {
    const t = this.truck, f = t.forward, right = new THREE.Vector3(Math.cos(t.yaw), 0, -Math.sin(t.yaw));
    const front = FRONTS[this.state.loadout.front], sideDmg = WHEELS[this.state.loadout.wheels].side + 25 * up(this.state.tuning, 'wheels', 'side');
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i], k = KINDS[e.kind];
      if (e.dead > 0) {
        e.dead += dt;
        e.speed *= Math.exp(-dt * 1.5);
        e.pos.addScaledVector(this.v.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), e.speed * dt).addScaledVector(e.knock, dt);
        e.knock.multiplyScalar(Math.exp(-dt * 2));
        e.mesh.position.copy(e.pos); e.mesh.position.y = terrainHeight(e.pos.x, e.pos.z) - (k.mutant ? e.dead * 0.3 : 0);
        if (!k.mutant && e.kind !== 'rig') e.mesh.rotation.z += dt * 1.5 * e.side;
        if (Math.random() < dt * (k.mutant ? 6 : 20)) this.fx.smoke(e.mesh.position.clone().setY(e.mesh.position.y + 1), k.mutant ? 0.3 : 0.15, 1);
        if ((e.dead > 3.5 && !e.wreck) || e.pos.distanceTo(t.pos) > 220) this.removeAt(i); // wrecks stay until salvaged
        continue;
      }
      const dist = e.pos.distanceTo(t.pos);
      e.timer += dt;
      const steerTo = (tx: number, tz: number, vmax: number, turnK: number) => {
        const want = Math.atan2(tx - e.pos.x, tz - e.pos.z), d = Math.hypot(tx - e.pos.x, tz - e.pos.z);
        e.yaw += clamp(wrapAngle(want - e.yaw), -turnK * dt, turnK * dt);
        const desired = clamp(t.speed + d * 0.6 * Math.cos(wrapAngle(want - e.yaw)), 0, vmax);
        e.speed += clamp(desired - e.speed, -16 * dt, 10 * dt);
        return want;
      };
      let want = e.yaw;
      switch (e.st) {
        case 'parked': case 'idle':
          e.speed = 0;
          if (e.st === 'parked' && dist < 70) { e.st = 'chase'; if (!k.mutant) this.onToast('ЗАСАДА!'); else sfx.creature(e.kind, dist); }
          break;
        case 'chase': {
          if (k.b === 'melee') {
            const p = t.spine(e.latchT, this.w).addScaledVector(right, e.side * 1.9);
            want = steerTo(p.x, p.z, k.vmax, 4);
            if (p.distanceTo(this.v.copy(e.pos).setY(p.y)) < 1.6) { e.st = 'latched'; sfx.creature('cripper', dist); }
          } else if (k.b === 'charger') {
            const p = t.spine(0.5, this.w).addScaledVector(right, e.side * 12);
            want = steerTo(p.x, p.z, k.vmax, 2);
            if (e.timer > 3 && dist < 30) { e.st = 'charge'; e.timer = 0; sfx.creature(e.kind, dist); }
          } else {
            if (e.kind === 'rig' && e.timer > 9 && dist < 30) { e.st = 'charge'; e.timer = 0; e.latchT = 0.5; this.onToast(`«${e.name}» идёт на таран!`); }
            const lateral = (e.kind === 'rig' ? 8 : e.kind === 'wagon' ? 5 : 3.6) + Math.abs(e.off) * 0.2;
            const p = this.v.copy(t.pos).addScaledVector(f, e.off).addScaledVector(right, e.side * lateral);
            want = steerTo(p.x, p.z, k.vmax, e.kind === 'bike' ? 2.4 : 1.6);
            if (Math.random() < dt * 0.15) e.off = -6 + Math.random() * 14;
            if (Math.random() < dt * 0.05) e.side *= -1;
          }
          break;
        }
        case 'burrow': {
          const p = t.spine(0.5, this.w).addScaledVector(right, e.side * 9);
          want = steerTo(p.x, p.z, k.vmax + 4, 3);
          if (Math.random() < dt * 25) this.fx.dust(e.pos.clone().setY(terrainHeight(e.pos.x, e.pos.z) + 0.2), this.v.set(0, 1.5, 0), 0.8);
          if (dist < 22) { e.st = 'charge'; e.timer = 0; e.mesh.visible = true; this.fx.explosion(e.pos.clone().setY(0.5), 0.3); sfx.creature('burrower', dist); }
          break;
        }
        case 'latched': {
          const p = t.spine(e.latchT, this.w).addScaledVector(right, e.side * 1.45);
          e.pos.set(p.x, 0, p.z); e.yaw = t.yaw + e.side * 0.4; e.speed = t.speed;
          this.damageRig(k.dmg * dt);
          if (sideDmg) this.hit(e, sideDmg * dt * 2, -1);
          if (Math.random() < dt * 0.6) sfx.creature('cripper', dist);
          break;
        }
        case 'charge': {
          const p = t.spine(clamp(e.latchT, 0.2, 0.8), this.w);
          want = steerTo(p.x, p.z, k.vmax + 8, 2.5);
          e.speed = Math.max(e.speed, t.speed + 6);
          if (this.v.copy(p).setY(e.pos.y).distanceTo(e.pos) < k.radius + 1.6) {
            this.damageRig(e.kind === 'rig' ? 14 : k.dmg);
            t.speed *= e.kind === 'behemoth' ? 0.65 : 0.85;
            this.fx.trauma = Math.min(1, this.fx.trauma + 0.5);
            this.fx.sparks(p, 14, 10);
            sfx.hit(); sfx.explosion(5, 0.4);
            e.st = 'retreat'; e.timer = 0;
            e.knock.copy(right).multiplyScalar(e.side * 10);
          }
          if (e.timer > 6) { e.st = 'retreat'; e.timer = 0; }
          break;
        }
        case 'retreat': {
          const p = t.spine(0.5, this.w).addScaledVector(right, e.side * 18);
          want = steerTo(p.x, p.z, k.vmax, 2);
          if (e.kind === 'rig' && e.timer > 2.5) { e.st = 'chase'; e.timer = 0; }
          else if (e.timer > (e.kind === 'behemoth' ? 3 : 2.5)) { e.st = 'charge'; e.timer = 0; e.latchT = 0.2 + Math.random() * 0.6; }
          break;
        }
      }
      if (e.st !== 'latched') {
        e.pos.x += Math.sin(e.yaw) * e.speed * dt + e.knock.x * dt;
        e.pos.z += Math.cos(e.yaw) * e.speed * dt + e.knock.z * dt;
      }
      e.knock.multiplyScalar(Math.exp(-dt * 3));

      // contact with the rig body (not for latched/burrowed)
      if (e.st === 'chase' || e.st === 'charge' || e.st === 'retreat') {
        const rel = this.v.copy(e.pos).sub(t.pos), lz = rel.dot(f), lx = rel.dot(right);
        if (lz > 2.4 && lz < 5.2 + k.radius && Math.abs(lx) < 1.5 + k.radius * 0.6) {
          const impact = t.speed - e.speed * Math.cos(wrapAngle(e.yaw - t.yaw));
          if (impact > 2.5) {
            this.hit(e, impact * 2.2 * front.ram * (1 + 0.2 * tr(this.state, 'ram') + up(this.state.tuning, 'front', 'ram')), -1);
            e.knock.copy(right).multiplyScalar((lx >= 0 ? 1 : -1) * (8 + impact * 0.4)).addScaledVector(f, impact * 0.6);
            t.speed *= e.kind === 'wagon' || e.kind === 'behemoth' ? 0.75 : 0.93;
            this.fx.trauma = Math.min(1, this.fx.trauma + 0.3);
            this.damageRig(e.kind === 'wagon' ? 6 : e.kind === 'behemoth' ? 15 : 1);
            sfx.hit();
          }
          if (front.grind) { this.grinding = true; this.hit(e, front.grind * dt, -1); if (Math.random() < dt * 30) this.fx.sparks(t.tractor.localToWorld(new THREE.Vector3(0, 1.1, 4.7)), 4, 8); }
        } else if (lz < 2.4 && lz > -t.bodyLen - 4 && Math.abs(lx) < 1.4 + k.radius && e.kind !== 'behemoth') {
          const push = (1.4 + k.radius - Math.abs(lx)) * (lx >= 0 ? 1 : -1);
          e.pos.addScaledVector(right, push);
          e.knock.addScaledVector(right, push * 6);
          if (sideDmg) this.hit(e, sideDmg * dt * 4, -1);
          if (Math.random() < dt * 20) this.fx.sparks(e.pos.clone().setY(1), 3, 6);
        }
      }

      const gy = terrainHeight(e.pos.x, e.pos.z);
      e.mesh.position.set(e.pos.x, gy, e.pos.z);
      e.mesh.rotation.set(0, e.yaw, e.kind === 'bike' ? clamp(-wrapAngle(want - e.yaw) * 0.8, -0.5, 0.5) : 0, 'YXZ');
      for (const w of e.wheels) w.rotation.x += (e.speed * dt) / 0.5;
      e.legs.forEach((l, j) => (l.rotation.x = Math.sin(e.timer * (e.speed * 0.6 + 2) + j * 1.7) * (e.speed > 1 ? 0.6 : 0.08)));
      if (e.kind === 'spitter') e.mesh.scale.setScalar(1 + Math.sin(e.timer * 3) * 0.04);
      if (e.kind === 'rig') { // roof guns track us
        e.mesh.updateMatrixWorld();
        const l = e.mesh.worldToLocal(t.spine(0.4));
        for (const y of e.mesh.userData.yaws as THREE.Object3D[]) y.rotation.y = Math.atan2(l.x - y.position.x, l.z - y.position.z);
      }
      e.flash = Math.max(0, e.flash - dt);
      const fk = e.kind === 'rig' ? 1.5 : 8; // a big target is hit nonstop: full flash would turn it white
      e.flashMat.emissive.setRGB(e.flash * fk, e.flash * fk * 0.75, e.flash * fk * 0.5);
      if (e.speed > 5 && e.st !== 'burrow' && Math.random() < dt * 12) this.fx.dust(e.pos.clone().setY(gy + 0.3), this.v.set(0, 0.6, 0), e.kind === 'wagon' || e.kind === 'behemoth' ? 1.2 : 0.6);

      // ranged attacks
      e.cd -= dt;
      if (k.rate && e.cd <= 0 && e.st !== 'parked') {
        const range = e.kind === 'spitter' ? 55 : e.kind === 'rig' ? 48 : 38;
        if (dist < range) {
          e.cd = (1 / (k.rate * (e.guns ?? 1))) * (0.6 + Math.random() * 0.8);
          if (e.kind === 'spitter') {
            const from = (e.mesh.userData.mouth as THREE.Object3D).getWorldPosition(new THREE.Vector3());
            this.lob(from, t.spine(Math.random() * 0.9).addScaledVector(f, t.speed * 1.2), k.dmg, true, -1, 0);
            sfx.creature('spitter', dist);
          } else {
            const guns = e.mesh.userData.guns as THREE.Object3D[] | undefined;
            const from = guns ? guns[(Math.random() * (e.guns ?? 1)) | 0].getWorldPosition(new THREE.Vector3()) : e.mesh.position.clone().setY(gy + (e.kind === 'wagon' ? 2.8 : 1.5));
            this.fire(from, t.spine(Math.random() * 0.9), 85, 0.035, k.dmg, true, 0, -1);
            sfx.shot('enemy', dist);
          }
        }
      }
      if (dist > 260 && e.st !== 'idle' && e.st !== 'parked') this.removeAt(i);
      else if (dist > 300) this.removeAt(i);
    }
  }

  private updateTurrets(dt: number) {
    const s = this.state, starving = s.food <= 0 && s.meals <= 0;
    this.truck.turrets.forEach((rig, i) => {
      if (!rig) return;
      const id = s.loadout.turrets[i], stats = TURRETS[id];
      this.turretCd[i] = (this.turretCd[i] ?? 0) - dt;
      rig.recoil.position.z += (0.15 - rig.recoil.position.z) * Math.min(1, dt * 12);
      const gunner = this.crew.gunnerAt(i);
      if (!gunner) return;
      const base = rig.yaw.getWorldPosition(new THREE.Vector3());
      let best: Enemy | null = null, bs = Infinity;
      for (const e of this.enemies) {
        if (e.dead || e.st === 'burrow' || e.st === 'parked' && e.pos.distanceTo(base) > 40) continue;
        const d = e.pos.distanceTo(base);
        if (d > stats.range) continue;
        const score = d - (e.st === 'latched' ? 25 : 0) - (e.st === 'charge' ? 15 : 0);
        if (score < bs) { bs = score; best = e; }
      }
      if (!best) return;
      const d = best.pos.distanceTo(base);
      const lead = best.pos.clone().addScaledVector(this.v.set(Math.sin(best.yaw), 0, Math.cos(best.yaw)), best.speed * (stats.lob ? Math.min(2.4, d / 40) : d / stats.speed));
      lead.y = best.mesh.position.y + 1;
      const local = rig.yaw.parent!.worldToLocal(lead.clone());
      const diff = wrapAngle(Math.atan2(local.x, local.z) - rig.yaw.rotation.y);
      rig.yaw.rotation.y += clamp(diff, -4 * dt, 4 * dt);
      if (rig.spinner) rig.spinner.rotation.z += dt * 25;
      if (Math.abs(diff) > 0.12 || this.turretCd[i] > 0) return;
      const sl = `turret${i}`;
      const ammo = stats.ammo * (s.techs.includes('autoloader') ? 0.75 : 1) * (1 + up(s.tuning, sl, 'ammo'));
      if (s.ammo < ammo) { if (Math.random() < dt) this.onToast('Нет патронов! Нужен пресс'); return; }
      const rate = stats.rate * (gunner.role === 'gunner' ? 1.35 : 1) * (1 + (gunner.skills.combat - 1) * 0.04) * (starving ? 0.5 : 1) * (1 + 0.1 * pk(gunner, 'rapid')) * (1 + up(s.tuning, sl, 'rate'));
      this.turretCd[i] = 1 / rate;
      s.ammo -= ammo;
      const m = rig.muzzles[(Math.random() * rig.muzzles.length) | 0].getWorldPosition(new THREE.Vector3());
      const dmg = stats.dmg * (1 + artFx(s, 'dmg')) * (1 + 0.05 * tr(s, 'stabil')) * (1 + up(s.tuning, sl, 'dmg'));
      if (stats.lob) this.lob(m, lead, dmg, false, i, stats.splash);
      else this.fire(m, lead, stats.speed, (stats.spread / (1 + gunner.skills.combat * 0.05)) * (1 - 0.15 * pk(gunner, 'aim')) * (1 - 0.15 * tr(s, 'stabil')) * (1 + up(s.tuning, sl, 'spread')), dmg, false, stats.splash, i);
      this.fx.muzzle(m, stats.splash > 0);
      sfx.shot(id, m.distanceTo(this.truck.pos) * 0.3);
      rig.recoil.position.z = stats.splash ? -0.25 : 0.05;
      if (stats.splash) this.fx.trauma = Math.min(1, this.fx.trauma + 0.06);
    });
  }

  /** Sniper: one aimed shot every 10 s at the toughest target in reach, ×5 damage. */
  private updateSnipers(dt: number) {
    for (let i = this.beams.length - 1; i >= 0; i--) if ((this.beams[i].life -= dt) <= 0) { this.scene.remove(this.beams[i].mesh); this.beams.splice(i, 1); }
    for (const { m, pos } of this.crew.snipers()) {
      const cd = (this.snipeCd.get(m.id) ?? 2) - dt;
      this.snipeCd.set(m.id, cd);
      if (cd > 0 || this.state.ammo < 3) continue;
      let best: Enemy | null = null;
      for (const e of this.enemies) if (!e.dead && e.st !== 'burrow' && e.st !== 'parked' && e.pos.distanceTo(pos) < 150 && (!best || e.hp > best.hp)) best = e;
      if (!best) continue;
      this.snipeCd.set(m.id, SNIPE_CD * (1 - m.skills.combat * 0.03) - 1.5 * pk(m, 'steady'));
      this.state.ammo -= 3;
      const to = best.mesh.position.clone(); to.y += best.kind === 'behemoth' ? 3 : 1;
      const d = pos.distanceTo(to), mesh = new THREE.Mesh(TRACER, beamMat);
      mesh.position.lerpVectors(pos, to, 0.5); mesh.lookAt(to); mesh.scale.set(0.6, 0.6, d / 2.2);
      this.scene.add(mesh); this.beams.push({ mesh, life: 0.35 });
      const post = this.truck.sniperPost; // the roof sniper turns toward the shot (head points along −z after lying down)
      if (post.visible && post.parent) { const l = post.parent.worldToLocal(to.clone()); post.rotation.order = 'YXZ'; post.rotation.y = Math.atan2(-(l.x - post.position.x), -(l.z - post.position.z)); }
      this.fx.muzzle(pos); this.fx.sparks(to, 10, 10);
      sfx.shot('flak', 10);
      this.hit(best, SNIPE_DMG * (1 + artFx(this.state, 'dmg')) * (1 + m.skills.combat * 0.05) * (1 + 0.2 * pk(m, 'pierce')), -1);
      if (best.dead) { this.crew.xp(m, 'combat', 8); this.onToast(`🎯 ${m.name}: точный выстрел`); }
    }
  }

  /** Drone from the drone bay: launches on alert, circles the rig, shoots; a mechanic aboard speeds it up. */
  private updateDrone(dt: number) {
    const bay = this.state.modules.find((m) => m.id === 'dronebay' && m.build >= 1), d = this.drone, t = this.truck;
    const dock = t.trailer.localToWorld(new THREE.Vector3(0, 4.6, 0.6 - t.bodyLen * 0.5));
    const fly = !!bay && this.alert;
    if (fly && !this.droneOut) { this.droneOut = true; d.position.copy(dock); d.visible = true; this.onToast('🛸 Дрон в воздухе'); }
    if (!this.droneOut) return;
    for (const r of d.userData.rotors as THREE.Object3D[]) r.rotation.y += dt * 40;
    let target: THREE.Vector3;
    if (fly) { this.droneAng += dt * 0.7; target = t.pos.clone().add(new THREE.Vector3(Math.cos(this.droneAng) * 10, 8 + Math.sin(this.droneAng * 2) * 0.6, Math.sin(this.droneAng) * 10)); }
    else { target = dock; if (d.position.distanceTo(dock) < 0.8) { this.droneOut = false; d.visible = false; return; } }
    d.position.lerp(target, 1 - Math.exp(-dt * 3));
    if (!fly || !bay) return;
    let best: Enemy | null = null, bd = 45;
    for (const e of this.enemies) { if (e.dead || e.st === 'burrow' || e.st === 'parked') continue; const dd = e.pos.distanceTo(d.position); if (dd < bd) { bd = dd; best = e; } }
    if (!best) return;
    d.lookAt(best.mesh.position.x, d.position.y, best.mesh.position.z);
    if ((this.droneCd -= dt) > 0 || this.state.ammo < 1) return;
    const lvl = bay.level, rate = [3, 4, 5][lvl - 1] * (this.crew.mechanicAboard ? 1.5 : 1);
    this.droneCd = 1 / rate;
    this.state.ammo -= 1;
    const to = best.mesh.position.clone(); to.y += 0.8;
    this.fire(d.position.clone(), to, 160, 0.03, 5 * [1, 1.4, 2][lvl - 1] * (1 + artFx(this.state, 'dmg')), false, 0, -1);
    if (Math.random() < 0.3) sfx.shot('twinmg', d.position.distanceTo(t.pos) + 10);
  }

  /** Technician lays a ring of mines around the parked rig. */
  layMines(n: number) {
    const c = this.truck.spine(0.5);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3, r = 6 + Math.random() * 4; // inside the crippers' approach to the hull
      this.placeMine(new THREE.Vector3(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r));
    }
  }
  /** On the move: mines roll off the trailer's tail across the lane, for whoever is chasing. */
  dropMines(n: number) {
    const tail = this.truck.spine(1), side = new THREE.Vector3(Math.cos(this.truck.yaw), 0, -Math.sin(this.truck.yaw));
    for (let i = 0; i < n; i++) this.placeMine(tail.clone().addScaledVector(this.truck.forward, -2 - i * 1.5).addScaledVector(side, (i - (n - 1) / 2) * 2.5));
    sfx.click();
  }
  private placeMine(pos: THREE.Vector3) {
    pos.y = terrainHeight(pos.x, pos.z);
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.15, 10), new THREE.MeshStandardMaterial({ color: '#4a4a3a', metalness: 0.5 }));
    disc.position.y = 0.07; g.add(disc);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), mineMat); led.position.y = 0.18; g.add(led);
    g.position.copy(pos); this.scene.add(g);
    this.mines.push({ mesh: g, pos });
  }
  clearMines() { for (const m of this.mines) this.scene.remove(m.mesh); this.mines = []; }
  private updateMines() {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (m.pos.distanceTo(this.truck.pos) > 400) { this.scene.remove(m.mesh); this.mines.splice(i, 1); continue; } // left far behind
      if (!this.enemies.some((e) => !e.dead && e.st !== 'burrow' && e.pos.distanceTo(m.pos) < 3 + KINDS[e.kind].radius * 0.5)) continue;
      this.scene.remove(m.mesh); this.mines.splice(i, 1);
      this.fx.explosion(m.pos.clone().setY(m.pos.y + 0.5), 0.7);
      sfx.explosion(m.pos.distanceTo(this.truck.pos), 0.7);
      for (const e of this.enemies) if (!e.dead && e.st !== 'burrow') { const d = e.pos.distanceTo(m.pos); if (d < 6) this.hit(e, 70 * (1 - d / 10), -1); }
    }
  }

  private fire(from: THREE.Vector3, to: THREE.Vector3, speed: number, spread: number, dmg: number, enemy: boolean, splash: number, src: number) {
    const dir = to.clone().sub(from).normalize();
    dir.x += (Math.random() - 0.5) * spread * 2; dir.y += (Math.random() - 0.5) * spread; dir.z += (Math.random() - 0.5) * spread * 2;
    dir.normalize();
    const mesh = new THREE.Mesh(TRACER, enemy ? tracerEnemy : tracerMine);
    mesh.position.copy(from);
    mesh.lookAt(from.clone().add(dir));
    if (splash) mesh.scale.set(2.5, 2.5, 0.8);
    this.scene.add(mesh);
    const vel = dir.multiplyScalar(speed).addScaledVector(this.truck.forward, enemy ? 0 : this.truck.speed);
    this.shots.push({ mesh, vel, life: 1.2, dmg, enemy, splash, grav: 0, src, acid: false });
  }
  /** Ballistic arc that lands on `to` (mortar shells, acid globs). */
  private lob(from: THREE.Vector3, to: THREE.Vector3, dmg: number, enemy: boolean, src: number, splash: number) {
    const tFlight = clamp(from.distanceTo(to) / 30, 0.8, 2.6);
    const vel = new THREE.Vector3((to.x - from.x) / tFlight, (to.y - from.y) / tFlight + 0.5 * G * tFlight, (to.z - from.z) / tFlight);
    if (!enemy) vel.addScaledVector(this.truck.forward, this.truck.speed * 0.2);
    const mesh = new THREE.Mesh(enemy ? BLOB : SHELL, enemy ? acidMat : shellMat);
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.shots.push({ mesh, vel, life: tFlight + 1, dmg, enemy, splash: enemy ? 2.5 : splash, grav: G, src, acid: enemy });
  }

  private updateShots(dt: number) {
    const t = this.truck;
    const a = t.spine(0), b = t.spine(1), ab = b.clone().sub(a), abl = ab.lengthSq();
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], p = s.mesh.position;
      s.vel.y -= s.grav * dt;
      p.addScaledVector(s.vel, dt);
      if (s.grav && !s.acid) s.mesh.lookAt(p.clone().add(s.vel));
      if (s.acid && Math.random() < dt * 30) this.fx.add.spawn(p, this.v.set(0, 0, 0), new THREE.Color(1, 4, 0.5), { life: 0.3, size: 0.4 });
      s.life -= dt;
      let done = s.life <= 0;
      const ground = terrainHeight(p.x, p.z);
      if (p.y < ground) {
        done = true;
        if (s.splash && !s.enemy) this.blast(p, s);
        else this.fx.dust(p.clone().setY(ground + 0.1), this.v.set(0, 2, 0), s.acid ? 0.8 : 0.4);
      }
      if (!done && s.enemy) {
        const tt = clamp(this.v.copy(p).sub(a).dot(ab) / abl, 0, 1);
        if (this.w.copy(a).addScaledVector(ab, tt).distanceTo(p) < (s.acid ? 2.2 : 1.6)) {
          done = true;
          this.damageRig(s.dmg * (1 + up(this.state.tuning, 'armor', s.acid ? 'acid' : 'bullet')));
          this.crew.onRigHit(s.dmg);
          if (s.acid) { for (let k = 0; k < 12; k++) this.fx.add.spawn(p, this.fx.rnd(6), new THREE.Color(1.2, 5, 0.6), { life: 0.6, size: 0.3, gravity: 10 }); }
          else { this.fx.sparks(p, 6, 7); sfx.hit(); }
          this.fx.trauma = Math.min(1, this.fx.trauma + 0.06);
        }
      } else if (!done) {
        for (const e of this.enemies) {
          if (e.dead || e.st === 'burrow') continue;
          const c = this.v.copy(e.mesh.position); c.y += e.kind === 'behemoth' ? 3 : e.kind === 'rig' ? 2.2 : 1;
          if (e.kind === 'rig') { const ax = this.w.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)); c.addScaledVector(ax, clamp(this.w2.copy(p).sub(c).dot(ax), -7.5, 7.5)); } // long body: nearest point on its spine
          if (c.distanceTo(p) < KINDS[e.kind].radius + 0.4) {
            done = true;
            if (s.splash) this.blast(p, s); else { this.hit(e, s.dmg, s.src); this.fx.sparks(p, 5, 8); }
            break;
          }
        }
      }
      if (done) { this.scene.remove(s.mesh); this.shots.splice(i, 1); }
    }
  }

  private blast(p: THREE.Vector3, s: Shot) {
    this.fx.explosion(p, s.splash > 6 ? 0.8 : 0.5);
    sfx.explosion(p.distanceTo(this.truck.pos), 0.6);
    for (const e of this.enemies) if (!e.dead && e.st !== 'burrow') {
      const d = e.pos.distanceTo(p);
      if (d < s.splash) this.hit(e, s.dmg * (1 - (d / s.splash) * 0.6), s.src);
    }
  }

  private damageRig(d: number) { this.state.hull = Math.max(0, this.state.hull - d); }

  private hit(e: Enemy, dmg: number, src: number) {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 0.12;
    if (e.st === 'parked' || e.st === 'idle') { if (e.kind !== 'spitter') e.st = 'chase'; }
    if (e.hp > 0) return;
    const k = KINDS[e.kind];
    e.dead = 0.001;
    e.flashMat.color.set(k.mutant ? '#3a2a20' : '#262220');
    e.flashMat.emissive.set(0);
    e.mesh.visible = true;
    const big = e.kind === 'wagon' || e.kind === 'behemoth' ? 1.6 : 1;
    if (k.mutant) {
      for (let j = 0; j < 20; j++) this.fx.soft.spawn(e.mesh.position.clone().setY(e.mesh.position.y + 1), this.fx.rnd(8), new THREE.Color(e.kind === 'spitter' ? '#7dff4a' : '#7a1a10'), { life: 0.8, size: 0.4, gravity: 12 });
      sfx.creature(e.kind, e.pos.distanceTo(this.truck.pos));
      if (e.kind === 'behemoth') this.fx.explosion(e.mesh.position.clone().setY(2), 1.5);
    } else {
      this.fx.explosion(e.mesh.position.clone().setY(e.mesh.position.y + 1), big);
      sfx.explosion(e.pos.distanceTo(this.truck.pos), big);
    }
    e.knock.set((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8);
    if (e.kind === 'rig') { e.wreck = true; e.knock.set(0, 0, 0); this.fx.explosion(e.mesh.position.clone().setY(3), 2); this.onToast(`«${e.name}» подбита! Остановись у обломков — экипаж разберёт`); this.onWreck(e); }
    const s = this.state;
    s.scrap += k.loot; s.kills++;
    let msg = `+${k.loot} лома`;
    if (k.parts && Math.random() < (e.kind === 'burrower' ? 0.4 : 1)) { s.parts += k.parts; msg += `, +${k.parts} дет.`; }
    this.onToast(msg);
    if (src >= 0) this.crew.onKill(src);
    this.onKill(e.kind);
  }

  private removeAt(i: number) { this.scene.remove(this.enemies[i].mesh); this.enemies.splice(i, 1); }

  clear() {
    this.clearMines();
    for (const e of this.enemies) this.scene.remove(e.mesh);
    for (const s of this.shots) this.scene.remove(s.mesh);
    this.enemies = []; this.shots = [];
  }
}
