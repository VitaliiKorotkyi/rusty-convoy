// Needs-driven crew AI: every half second each person picks the most urgent job they can do,
// walks there through the trailer and works; production happens only while someone is on the spot.
import * as THREE from 'three';
import { animateWalk, makeFigure, type Look } from './figure';
import { FLOOR_Y, LANE, type Truck } from '../truck/truck';
import { caps, maxHull, type CrewMember, type GameState } from '../game/state';
import { artFx } from '../game/loot';
import { pk } from '../game/skills';
import { CABS, CLASSES } from '../game/catalog';
import { MODULES, TECHS, workerCap, type ModuleId, type Skill } from '../game/modules';

type Pose = 'stand' | 'sit' | 'lie' | 'climb';
interface Job { key: string; kind: 'turret' | 'snipe' | 'build' | 'work' | 'eat' | 'sleep' | 'heal' | 'idle'; spot: THREE.Vector3; pose: Pose; room?: number; turret?: number; skill?: Skill; base: number; cap: number; label: string }
export interface Agent { m: CrewMember; fig: THREE.Group; path: THREE.Vector3[]; job: Job | null; arrived: boolean; timer: number; activity: string; away?: boolean; post?: THREE.Vector3 }

const LEVEL_XP = (lvl: number) => 40 * lvl;
const eff = (m: CrewMember, skill?: Skill) => (0.5 + (skill ? m.skills[skill] : 2) * 0.12) * (0.55 + m.morale / 160);

export class Crew {
  agents: Agent[] = [];
  alert = false;
  private thinkT = 0;
  onToast: (s: string) => void = () => {};
  onModuleDone: () => void = () => {};
  onProjectDone: (kind: 'frame' | 'cab', to: number) => void = () => {};
  onSparks: (p: THREE.Vector3, big?: boolean) => void = () => {};

  constructor(private truck: Truck, private state: GameState) { this.sync(); }

  /** Make figures match state.crew (after recruiting, deaths, passengers). */
  sync() {
    for (const a of [...this.agents]) if (!this.state.crew.includes(a.m)) this.remove(a);
    for (const m of this.state.crew) if (!this.agents.some((a) => a.m === m)) {
      const fig = makeFigure((m.role === 'passenger' ? 'passenger' : m.role) as Look);
      fig.position.set(LANE, FLOOR_Y, -1 - this.agents.length * 0.6);
      this.truck.crewLayer.add(fig);
      this.agents.push({ m, fig, path: [], job: null, arrived: false, timer: 0, activity: 'Осматривается' });
    }
  }
  private remove(a: Agent) {
    this.release(a);
    a.fig.removeFromParent();
    this.agents.splice(this.agents.indexOf(a), 1);
  }

  gunnerAt(i: number) {
    const a = this.agents.find((o) => o.job?.kind === 'turret' && o.job.turret === i && o.arrived);
    return a ? a.m : null;
  }
  workers(room: number) { return this.agents.filter((a) => a.job?.room === room && a.arrived && (a.job.kind === 'work' || a.job.kind === 'build')); }

  /** After rebuilds (modules/class/loadout) spots move: send everyone to re-path. */
  /** Where snipers shoot from: the trailer roof, or their raid post on the ground. */
  snipers(): { m: CrewMember; pos: THREE.Vector3 }[] {
    const out: { m: CrewMember; pos: THREE.Vector3 }[] = [];
    for (const a of this.agents) {
      if (a.m.role !== 'sniper') continue;
      if (a.away && a.post) out.push({ m: a.m, pos: a.post.clone().setY(a.post.y + 0.6) });
      else if (!a.away && a.job?.kind === 'snipe' && a.arrived) out.push({ m: a.m, pos: this.truck.trailer.localToWorld(new THREE.Vector3(0.3, 4.7, 0.6 - this.truck.bodyLen + 1.2)) });
    }
    return out;
  }
  /** Medics aboard heal everyone during combat (perk «Полевая медицина»). */
  get fieldHeal() { return this.agents.filter((a) => !a.away && a.m.role === 'medic').reduce((h, a) => h + 0.4 * pk(a.m, 'field'), 0); }
  get mechanicAboard() { return this.agents.some((a) => a.m.role === 'mechanic' && !a.away); }
  xp(m: CrewMember, skill: Skill, n: number) { this.gain(m, skill, n); }

  /** Raid party: off the truck, no jobs, needs keep ticking. */
  sendAway(a: Agent) { this.release(a); a.job = null; a.away = true; a.fig.visible = false; a.activity = 'В рейде'; }
  comeBack(a: Agent) { a.away = false; a.fig.visible = true; a.fig.position.set(LANE, FLOOR_Y, -1); this.thinkT = 0; }

  replan() { for (const a of this.agents) { this.release(a); a.job = null; } this.thinkT = 0; }

  onKill(turret: number) {
    const g = this.gunnerAt(turret);
    if (g) this.gain(g, 'combat', 6);
  }
  onRigHit(dmg: number) {
    const exposed = this.agents.filter((a) => a.job?.kind === 'turret' && a.arrived);
    if (!exposed.length || Math.random() > 0.12) return;
    const a = exposed[(Math.random() * exposed.length) | 0];
    a.m.hp -= ((dmg * 1.6) / this.state.loadout.armor) * (1 - 0.12 * pk(a.m, 'tough'));
  }

  private jobs(): Job[] {
    const s = this.state, t = this.truck, out: Job[] = [], c = caps(s), crewN = this.agents.length;
    const V = (v: THREE.Vector3) => v.clone();
    if (this.alert) out.push({ key: 'snipe', kind: 'snipe', spot: new THREE.Vector3(LANE, 0, 0.6 - t.bodyLen + 0.5), pose: 'climb', base: 0, cap: 2, label: 'Снайперская точка' });
    if (this.alert) t.turrets.forEach((rig, i) => {
      if (rig && s.loadout.turrets[i] !== 'none') out.push({ key: `t${i}`, kind: 'turret', spot: t.ladder(i), pose: 'climb', turret: i, skill: 'combat', base: 100, cap: 1, label: i === 0 ? 'Турель кабины' : `Турель ${i}` });
    });
    if (s.project) { const p = s.project; out.push({ key: 'proj', kind: 'build', spot: new THREE.Vector3(LANE, 0, 0.1), pose: 'stand', skill: 'mech', base: 64, cap: 2, label: `Варит: ${p.kind === 'cab' ? CABS[p.to].name : 'раму «' + CLASSES[p.to].name + '»'}` }); }
    for (const room of t.rooms) {
      const m = s.modules[room.index];
      if (!m) continue;
      const def = MODULES[m.id], name = def.name;
      if (m.build < 1) { room.spots.work.forEach((p, k) => out.push({ key: `b${room.index}:${k}`, kind: 'build', spot: V(p), pose: 'stand', room: room.index, skill: 'mech', base: 62, cap: 2, label: `Строит: ${name}` })); continue; }
      const work = (base: number) => room.spots.work.slice(0, workerCap(m.id, m.level)).forEach((p, k) =>
        out.push({ key: `w${room.index}:${k}`, kind: 'work', spot: V(p), pose: 'stand', room: room.index, skill: def.skill ?? undefined, base, cap: 1, label: `${def.verb[0].toUpperCase()}${def.verb.slice(1)}` }));
      const id: ModuleId = m.id;
      if (id === 'workshop' && s.hull < c.hull - 0.5 && s.scrap > 1) work(s.hull < c.hull * 0.6 ? 72 : 44);
      if (id === 'ammo' && s.ammo < c.ammo - 1 && s.scrap > 1) work(s.ammo < c.ammo * 0.3 ? 76 : s.ammo < c.ammo * 0.7 ? 50 : 20);
      if (id === 'kitchen' && s.meals < crewN * 2 && s.food >= 3) work(48);
      if (id === 'medbay' && this.agents.some((a) => a.m.hp < 70)) work(56);
      if (id === 'water' && s.water < c.water - 1) work(s.water < c.water * 0.4 ? 52 : 26);
      if (id === 'greenhouse' && s.food < c.food - 1) work(s.food < c.food * 0.4 ? 46 : 24);
      if (id === 'lab' && s.research) work(34);
      room.spots.eat.forEach((p, k) => out.push({ key: `e${room.index}:${k}`, kind: 'eat', spot: V(p), pose: 'sit', room: room.index, base: 0, cap: 1, label: 'Ест' }));
      room.spots.sleep.forEach((p, k) => out.push({ key: `s${room.index}:${k}`, kind: 'sleep', spot: V(p), pose: 'lie', room: room.index, base: 0, cap: 1, label: 'Спит' }));
      room.spots.heal.forEach((p, k) => out.push({ key: `h${room.index}:${k}`, kind: 'heal', spot: V(p), pose: 'lie', room: room.index, base: 0, cap: 1, label: 'Лечится' }));
    }
    return out;
  }

  private score(a: Agent, j: Job) {
    const m = a.m, crit = (v: number) => (this.alert ? v - 45 : v);
    const sticky = a.job?.key === j.key ? 8 : 0;
    if (m.role === 'passenger' && !['eat', 'sleep', 'heal'].includes(j.kind)) return -1;
    switch (j.kind) {
      case 'snipe': return m.role === 'sniper' ? 150 + sticky : -1;
      case 'turret': return j.base + m.skills.combat * 5 + (m.role === 'gunner' ? 10 : 0) + sticky;
      case 'eat': return m.hunger > 55 ? crit(m.hunger) + (m.hunger > 95 ? 60 : 0) + sticky : -1;
      case 'sleep': return m.fatigue > 65 ? crit(m.fatigue - 10) + (m.fatigue > 97 ? 60 : 0) + sticky : a.job?.kind === 'sleep' && m.fatigue > 5 && !this.alert ? 60 : m.role === 'passenger' ? 5 : -1;
      case 'heal': return m.hp < 65 ? crit(110 - m.hp) + (m.hp < 25 ? 60 : 0) + sticky : -1;
      default: return j.base + (j.skill ? m.skills[j.skill] * 4 : 0) + sticky;
    }
  }

  private think() {
    const jobs = this.jobs(), pairs: [Agent, Job, number][] = [];
    for (const a of this.agents) if (!a.away) for (const j of jobs) { const s = this.score(a, j); if (s > 0) pairs.push([a, j, s]); }
    pairs.sort((x, y) => y[2] - x[2]);
    const used = new Map<string, number>(), done = new Set<Agent>();
    for (const [a, j] of pairs) {
      if (done.has(a) || (used.get(j.key) ?? 0) >= j.cap) continue;
      used.set(j.key, (used.get(j.key) ?? 0) + 1);
      done.add(a);
      if (a.job?.key !== j.key) this.assign(a, j);
      else a.job = j; // refresh priorities, keep position
    }
    for (const a of this.agents) if (!a.away && !done.has(a) && a.job?.kind !== 'idle') this.assign(a, { key: 'idle', kind: 'idle', spot: new THREE.Vector3(LANE + 0.35, 0, -1.2 - (a.m.id % 4) * 0.5), pose: 'stand', base: 0, cap: 99, label: 'Отдыхает' });
  }

  private assign(a: Agent, j: Job) {
    this.release(a);
    a.job = j; a.arrived = false; a.timer = 0;
    const p = a.fig.position;
    a.path = [new THREE.Vector3(LANE, 0, p.z), new THREE.Vector3(LANE, 0, j.spot.z), j.spot.clone()];
    a.activity = `Идёт: ${j.label}`;
  }
  private release(a: Agent) {
    if (a.job?.kind === 'turret' && a.arrived) {
      const rig = this.truck.turrets[a.job.turret!];
      if (rig) rig.gunner.visible = false;
    }
    if (a.job?.kind === 'snipe' && a.arrived) this.truck.sniperPost.visible = this.agents.some((o) => o !== a && o.job?.kind === 'snipe' && o.arrived);
    a.fig.visible = true;
    a.fig.rotation.set(0, 0, 0);
    a.arrived = false;
  }

  update(dt: number, t: number) {
    if (dt <= 0) return;
    const s = this.state;
    if ((this.thinkT -= dt) <= 0) { this.thinkT = 0.5; this.think(); }
    for (const a of [...this.agents]) {
      const m = a.m;
      // needs
      const sleeping = a.arrived && a.job?.kind === 'sleep';
      const hardy = 1 - 0.2 * pk(m, 'appetite');
      m.hunger = Math.min(100, m.hunger + dt * 0.28 * hardy);
      m.fatigue = Math.max(0, m.fatigue + dt * (sleeping ? -2.6 * this.bedMult(a) : 0.2 * hardy));
      if (this.alert && m.hp < 100) m.hp = Math.min(100, m.hp + dt * this.fieldHeal);
      if (m.hunger >= 100 || s.water <= 0) { m.hp -= dt * 0.4; m.morale -= dt * 0.4; }
      const moraleTarget = 55 + this.comfort() - (m.hp < 50 ? 15 : 0) - (m.fatigue > 85 ? 10 : 0);
      m.morale += (moraleTarget - m.morale) * Math.min(1, dt * 0.05);
      m.morale = Math.max(5, Math.min(100, m.morale));
      if (m.hp <= 0) { this.onToast(`☠ ${m.name} погиб(ла)`); s.crew.splice(s.crew.indexOf(m), 1); this.remove(a); continue; }

      if (a.away) continue;
      const p = a.fig.position;
      if (!a.arrived && a.job) {
        const target = a.path[0];
        const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz), step = (this.alert ? 3.4 : 2.2) * dt;
        if (d <= step) { p.x = target.x; p.z = target.z; a.path.shift(); }
        else { p.x += (dx / d) * step; p.z += (dz / d) * step; a.fig.rotation.y = Math.atan2(dx, dz); }
        p.y = FLOOR_Y + Math.abs(Math.sin(t * 10)) * 0.04;
        animateWalk(a.fig, t, true);
        if (!a.path.length) this.arrive(a);
        continue;
      }
      animateWalk(a.fig, t, false);
      if (a.job && a.arrived) this.work(a, dt, t);
    }
  }

  private bedMult(a: Agent) { const m = this.state.modules[a.job?.room ?? -1]; return m ? [1, 1.4, 1.8][m.level - 1] : 1; }
  private comfort() {
    let c = 0;
    for (const m of this.state.modules) if (m.build >= 1 && m.level >= 3 && (m.id === 'bunks' || m.id === 'kitchen')) c += 10;
    return c;
  }

  private arrive(a: Agent) {
    a.arrived = true;
    const j = a.job!, f = a.fig;
    f.position.set(j.spot.x, FLOOR_Y + Math.max(0, j.spot.y), j.spot.z);
    a.activity = j.label;
    if (j.kind === 'snipe') { f.visible = false; this.truck.sniperPost.visible = true; }
    else if (j.pose === 'climb') {
      const rig = this.truck.turrets[j.turret!];
      f.visible = false;
      if (rig) rig.gunner.visible = true;
    } else if (j.pose === 'sit') { f.rotation.set(0, Math.PI / 2, 0); f.position.y = FLOOR_Y + j.spot.y; }
    else if (j.pose === 'lie') { f.rotation.set(-Math.PI / 2, 0, 0); }
    else f.rotation.set(0, Math.PI / 2, 0);
  }

  private gain(m: CrewMember, skill: Skill, xp: number) {
    m.skills[skill] = Math.min(10, m.skills[skill] + xp * 0.01 / Math.sqrt(m.skills[skill]));
    m.xp += xp * (1 + artFx(this.state, 'xp'));
    while (m.xp >= LEVEL_XP(m.level)) {
      m.xp -= LEVEL_XP(m.level);
      m.level++;
      m.pts = (m.pts ?? 0) + 1;
      m.hp = Math.min(100, m.hp + 20);
      this.onToast(`★ ${m.name} — уровень ${m.level}`);
    }
  }

  private work(a: Agent, dt: number, t: number) {
    const s = this.state, j = a.job!, m = a.m, c = caps(s);
    if (j.kind === 'eat') {
      if ((a.timer += dt) < 3.5) return;
      if (s.meals >= 1) { s.meals--; m.hunger = 0; m.morale = Math.min(100, m.morale + 8); }
      else if (s.food >= 5) { s.food -= 5; m.hunger = 15; }
      else { a.activity = 'Нечего есть!'; return; }
      a.job = null; this.thinkT = 0; return;
    }
    if (j.kind === 'heal') {
      const mod = s.modules[j.room!], medic = this.workers(j.room!).length;
      const rate = [2, 4, 7][mod.level - 1] * (medic ? 1.8 : 1) * (s.techs.includes('medsuite') ? 1.5 : 1);
      m.hp = Math.min(100, m.hp + rate * dt);
      return;
    }
    if (j.key === 'proj' && s.project) { // welding outside the walls: sparks fly off the cab or the trailer sides, visible from the road
      const p = s.project, e = eff(m, 'mech'), tech = p.kind === 'frame' && CLASSES[p.to].tech && s.techs.includes(CLASSES[p.to].tech!) ? 1.5 : 1;
      p.progress += (dt * e * 0.03 * tech * (1 + 0.2 * pk(m, 'welder'))) / (1 + p.to);
      this.gain(m, 'mech', dt);
      if (Math.random() < dt * 6) { const side = Math.random() > 0.5 ? 1 : -1; this.onSparks(p.kind === 'cab' ? this.truck.tractor.localToWorld(new THREE.Vector3(1.25 * side, 1.6 + Math.random() * 1.2, 0.2 + Math.random() * 2.4)) : this.truck.trailer.localToWorld(new THREE.Vector3(1.45 * side, 1.6 + Math.random() * 2.4, 0.4 - Math.random() * this.truck.bodyLen)), true); }
      if (p.progress >= 1) { s.project = null; this.onProjectDone(p.kind, p.to); }
      return;
    }
    if (j.kind !== 'work' && j.kind !== 'build') return;
    const mod = s.modules[j.room!];
    if (!mod) return;
    const e = eff(m, j.skill), lvl = mod.level, prod = (1 + artFx(s, 'prod')) * (1 + 0.2 * pk(m, 'welder') + 0.15 * pk(m, 'tinker'));
    if (Math.random() < dt * 4 && (j.kind === 'build' || mod.id === 'workshop')) this.onSparks(this.truck.interior.localToWorld(new THREE.Vector3(j.spot.x + 0.5, FLOOR_Y + 1, j.spot.z)));
    a.fig.position.y = FLOOR_Y + Math.abs(Math.sin(t * 6)) * 0.03;
    if (j.skill) this.gain(m, j.skill, dt);
    if (j.kind === 'build') {
      const shop = s.modules.find((x) => x.id === 'workshop' && x.build >= 1);
      mod.build += (dt * e * 0.045 * (shop ? 1 + 0.3 * (shop.level - 1) : 0.8)) / MODULES[mod.id].size;
      if (mod.build >= 1) { mod.build = 1; this.onToast(`🔧 Готово: ${MODULES[mod.id].name} ур.${mod.level}`); this.onModuleDone(); }
      return;
    }
    switch (mod.id) {
      case 'workshop': {
        const hp = Math.min(maxHull(s) - s.hull, 1.2 * [1, 1.6, 2.3][lvl - 1] * e * prod * dt);
        s.hull += hp; s.scrap = Math.max(0, s.scrap - hp * 0.3); break;
      }
      case 'ammo': {
        const n = Math.min(c.ammo - s.ammo, [4, 7, 11][lvl - 1] * e * prod * dt);
        s.ammo += n; s.scrap = Math.max(0, s.scrap - n * 0.12); break;
      }
      case 'kitchen':
        a.timer += dt * e * [1, 1.5, 2][lvl - 1] * (1 + 0.3 * pk(m, 'chef'));
        if (a.timer >= 4 && s.food >= 3) { a.timer = 0; s.food -= 3; s.meals++; }
        break;
      case 'water': s.water = Math.min(c.water, s.water + [0.25, 0.45, 0.7][lvl - 1] * e * dt); break;
      case 'greenhouse': s.food = Math.min(c.food, s.food + [0.2, 0.35, 0.55][lvl - 1] * e * dt); break;
      case 'lab':
        if (s.research) {
          s.research.progress += 0.6 * [1, 1.6, 2.4][lvl - 1] * e * (1 + artFx(s, 'sci')) * (1 + 0.25 * pk(m, 'scholar')) * dt;
          const tech = TECHS[s.research.id];
          if (s.research.progress >= tech.cost) { s.techs.push(s.research.id); this.onToast(`🧪 Исследовано: ${tech.name}`); s.research = null; }
        }
        break;
    }
  }

  /** Passive production that needs no worker. */
  passive(dt: number) {
    const s = this.state, c = caps(s);
    for (const m of s.modules) if (m.build >= 1 && m.id === 'water' && m.level >= 3) s.water = Math.min(c.water, s.water + 0.2 * dt);
  }
}
