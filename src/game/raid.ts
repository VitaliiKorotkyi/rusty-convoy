// Raid on a roadside building: two crew walk in, the parked rig holds off monster waves until they return with loot.
import * as THREE from 'three';
import { makeFigure, animateWalk, type Look } from '../crew/figure';
import { terrainHeight } from '../world/terrain';
import type { RoadEvent } from '../world/world';
import type { Truck } from '../truck/truck';
import type { Crew, Agent } from '../crew/crew';
import type { Combat } from '../combat/combat';
import { caps, type GameState } from './state';
import { REGIONS, type Region } from './catalog';
import { rollLoot, SITES, type Drop } from './loot';

const DUR = 32, WAVE_EVERY = 7, WALK = 4;

interface Active { e: RoadEvent; party: Agent[]; walkers: THREE.Group[]; posts: { a: Agent; fig: THREE.Group; to: THREE.Vector3 }[]; phase: 'out' | 'in' | 'back'; t: number; wave: number; waveT: number; park: THREE.Vector3 }

export class Raid {
  active: Active | null = null;
  onToast: (m: string) => void = () => {};
  onLoot: (title: string, drops: Drop[]) => void = () => {};
  onDone: (e: RoadEvent) => void = () => {};

  constructor(private scene: THREE.Scene, private truck: Truck, private crew: Crew, private combat: Combat, private state: GameState) {}

  /** Two least combat-skilled hands go; shooters and snipers stay to defend. */
  pickParty(): Agent[] | string {
    const hands = this.crew.agents.filter((a) => a.m.role !== 'passenger' && !a.away);
    if (hands.length < 3) return 'Для рейда нужно минимум 3 человека: двое идут, один у турели';
    const key = (a: Agent) => a.m.skills.combat + (a.m.role === 'sniper' ? 20 : 0);
    return [...hands].sort((a, b) => key(a) - key(b)).slice(0, 2);
  }

  private truckDoor() { const p = this.truck.trailer.localToWorld(new THREE.Vector3(-1.8, 0, -2)); p.y = terrainHeight(p.x, p.z); return p; }
  private siteDoor(e: RoadEvent) { return e.obj.localToWorld((e.obj.userData.door as THREE.Vector3).clone()); }

  start(e: RoadEvent) {
    const party = this.pickParty();
    if (typeof party === 'string') { this.onToast(party); return; }
    const from = this.truckDoor();
    const walkers = party.map((a, i) => {
      const f = makeFigure((a.m.role === 'passenger' ? 'passenger' : a.m.role) as Look);
      f.position.copy(from).add(new THREE.Vector3(i * 0.9, 0, i * 0.6));
      this.scene.add(f);
      this.crew.sendAway(a);
      return f;
    });
    // technician mines the stop before anyone leaves; snipers take a post on the far side from the building
    const tech = this.crew.agents.filter((a) => a.m.role === 'mechanic').sort((a, b) => b.m.skills.mech - a.m.skills.mech)[0];
    if (tech) { const n = 4 + Math.round(tech.m.skills.mech) + 2 * (tech.m.perks?.miner ?? 0); this.combat.layMines(n); this.crew.xp(tech.m, 'mech', 5); }
    const away = this.truck.pos.clone().sub(e.obj.position).setY(0).normalize();
    const posts = this.crew.agents.filter((a) => a.m.role === 'sniper' && !a.away).map((a, i) => {
      const to = this.truck.pos.clone().addScaledVector(away, 14).add(new THREE.Vector3((i - 0.5) * 6, 0, (i - 0.5) * 6));
      to.y = terrainHeight(to.x, to.z);
      const fig = makeFigure('sniper'); fig.position.copy(from); this.scene.add(fig);
      this.crew.sendAway(a); a.activity = 'Идёт на позицию';
      return { a, fig, to };
    });
    this.active = { e, party, walkers, posts, phase: 'out', t: 0, wave: 0, waveT: 3, park: this.truck.pos.clone() };
    this.onToast(`${party.map((a) => a.m.name).join(' и ')} идут на рейд.${tech ? ` ${tech.m.name} минирует стоянку.` : ''}${posts.length ? ` ${posts.map((p) => p.a.m.name).join(', ')} — на снайперскую позицию.` : ''}`);
  }

  private walk(f: THREE.Group, to: THREE.Vector3, dt: number, t: number) {
    const dx = to.x - f.position.x, dz = to.z - f.position.z, d = Math.hypot(dx, dz);
    if (d < 0.5) return true;
    const k = Math.min(1, (WALK * dt) / d);
    f.position.x += dx * k; f.position.z += dz * k;
    f.position.y = terrainHeight(f.position.x, f.position.z);
    f.rotation.y = Math.atan2(dx, dz);
    animateWalk(f, t, true);
    return false;
  }

  /** Returns the HUD prompt while a raid runs. */
  update(dt: number, t: number, region: Region): string {
    const r = this.active;
    if (!r) return '';
    const name = SITES[r.e.site!].name;
    for (const p of r.posts) if (!p.a.post && this.walk(p.fig, p.to, dt, t)) { p.a.post = p.to.clone(); p.a.activity = 'Снайперская позиция'; p.fig.rotation.x = -Math.PI / 2; p.fig.position.y += 0.2; }
    if (r.phase !== 'back' && this.truck.pos.distanceTo(r.park) > 30) { this.finish(false); this.onToast('Рейд сорван: фура уехала, группа еле догнала'); return ''; }
    if (r.phase === 'out') {
      const door = this.siteDoor(r.e);
      if (r.walkers.map((f, i) => this.walk(f, door.clone().add(new THREE.Vector3(i * 0.8, 0, 0)), dt, t)).every(Boolean)) { r.phase = 'in'; r.walkers.forEach((f) => (f.visible = false)); }
      return `Группа идёт к зданию «${name}»…`;
    }
    if (r.phase === 'in') {
      r.t += dt;
      if ((r.waveT -= dt) <= 0 && r.wave < 5) { this.combat.raidWave(r.wave++, r.e.site!); r.waveT = WAVE_EVERY; }
      if (r.t >= DUR) { r.phase = 'back'; const door = this.siteDoor(r.e); r.walkers.forEach((f, i) => { f.visible = true; f.position.copy(door).add(new THREE.Vector3(i * 0.8, 0, 0)); }); }
      return `Рейд «${name}»: ${Math.floor((r.t / DUR) * 100)}% · стой на месте и отбивайся`;
    }
    const home = this.truckDoor();
    if (r.walkers.map((f) => this.walk(f, home, dt, t)).every(Boolean)) this.finish(true, region);
    return 'Группа возвращается с добычей — прикрой их!';
  }

  private finish(ok: boolean, region: Region = 'desert') {
    const r = this.active!;
    this.active = null;
    for (const f of r.walkers) this.scene.remove(f);
    for (const p of r.posts) { this.scene.remove(p.fig); p.a.post = undefined; this.crew.comeBack(p.a); }
    this.combat.clearMines();
    for (const a of r.party) {
      this.crew.comeBack(a);
      if (ok) a.m.hp = Math.max(8, a.m.hp - Math.random() * 22 * (1 - a.m.skills.combat * 0.06));
    }
    if (!ok) { this.onDone(r.e); return; }
    const s = this.state, luck = REGIONS[region].loot * (1 + s.dist / 20000);
    const drops = rollLoot(s, r.e.site!, luck);
    const c = caps(s);
    s.fuel = Math.min(c.fuel, s.fuel); s.food = Math.min(c.food, s.food); s.water = Math.min(c.water, s.water); s.ammo = Math.min(c.ammo, s.ammo);
    for (const a of r.party) a.m.xp += 25;
    this.onLoot(`Добыча: ${SITES[r.e.site!].name}`, drops);
    this.onDone(r.e); // saves: must run after the loot is in the state
  }
}
