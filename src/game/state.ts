import { ARMORS, CABS, CLASSES, ENGINES, up, type ArmorId, type EngineId, type FrontId, type TurretId, type WheelId } from './catalog';
import { MODULES, storageBonus, type ModuleId, type Skill } from './modules';
import { artFx } from './loot';
import type { Freight } from './freight';

export type Role = 'gunner' | 'mechanic' | 'medic' | 'scientist' | 'sniper' | 'passenger';
export interface CrewMember {
  id: number; name: string; role: Role;
  hp: number; hunger: number; fatigue: number; morale: number;
  xp: number; level: number; skills: Record<Skill, number>;
  pts: number; perks: Record<string, number>;
  dest?: number; // passenger: station index to drop off
}
export interface ModuleInst { id: ModuleId; level: number; build: number } // build: 0..1, 1 = finished
export interface Loadout { front: FrontId; turrets: TurretId[]; armor: ArmorId; wheels: WheelId; engine: EngineId }
export interface Quest { kind: 'deliver' | 'hunt' | 'mutant' | 'supply' | 'bounty' | 'rescue'; title: string; target: number; progress: number; dest?: number; reward: { scrap: number; parts: number }; from: number }

export interface GameState {
  fuel: number; food: number; water: number; ammo: number; scrap: number; parts: number; meals: number; hull: number;
  dist: number; kills: number; truckClass: number;
  truckXp: number; truckLevel: number; truckPts: number; truckSkills: Record<string, number>;
  loadout: Loadout; modules: ModuleInst[];
  /** Cab armour level, and what the welder is building now (paid up front). */
  /** Found blueprints "frame:2" / "cab:1": the welder builds that level for free. */
  plans: string[];
  cab: number; project: { kind: 'frame' | 'cab'; to: number; progress: number } | null;
  stash: Record<string, number>; tuning: Record<string, string[]>; cargo: string[]; freight: Freight[]; takenFreight: string[]; holdLvl: number; techs: string[]; research: { id: string; progress: number } | null;
  crew: CrewMember[]; quests: Quest[]; forks: number[]; nextId: number;
}

const BASE = { fuel: 100, food: 100, water: 100, ammo: 500 };
export function caps(s: GameState) {
  const bonus = s.modules.filter((m) => m.id === 'storage' && m.build >= 1).reduce((a, m) => a + storageBonus(m.level), 0);
  return { fuel: BASE.fuel + bonus, food: BASE.food + bonus, water: BASE.water + bonus, ammo: BASE.ammo + bonus * 3 + 60 * (s.truckSkills.magazine ?? 0) + 500 * s.loadout.turrets.filter((t) => t !== 'none').length, hull: maxHull(s) }; // every mounted turret brings its own 500-round box
}
export const maxHull = (s: GameState) => ARMORS[s.loadout.armor].hull + CLASSES[s.truckClass].hull + CABS[s.cab].hull + ENGINES[s.loadout.engine].hull + artFx(s, 'hull') + 15 * (s.truckSkills.frame ?? 0) + up(s.tuning, 'armor', 'hull') + up(s.tuning, 'engine', 'hull') + builtHull(s);
/** Everything you build or bolt on adds plating: 8 per module level, 4 per trailer bay, 8 per socket upgrade, 10 per turret. */
const builtHull = (s: GameState) => s.modules.reduce((a, m) => a + (m.build >= 1 ? 8 * m.level : 0) + 4 * MODULES[m.id].size, 0)
  + 8 * Object.values(s.tuning).flat().filter((id) => !id.startsWith('art:')).length + 10 * s.loadout.turrets.filter((t) => t !== 'none').length;
export const usedSlots = (s: GameState) => s.modules.reduce((a, m) => a + MODULES[m.id].size, 0);

const NAMES = ['Шрам', 'Искра', 'Док', 'Ржавый', 'Лиса', 'Болт', 'Пыль', 'Гайка', 'Ворон', 'Соль', 'Коготь', 'Мира', 'Клёпа', 'Тихий', 'Зола', 'Бур', 'Вега', 'Чиж'];
const ROLE_SKILLS: Record<Exclude<Role, 'passenger'>, Partial<Record<Skill, number>>> = {
  gunner: { combat: 4 }, sniper: { combat: 5 }, mechanic: { mech: 4 }, medic: { med: 3, cook: 3 }, scientist: { sci: 4, mech: 2 },
};
export function makeCrew(s: GameState, role: Role, name?: string): CrewMember {
  const skills: Record<Skill, number> = { combat: 1, mech: 1, med: 1, cook: 1, sci: 1 };
  if (role !== 'passenger') Object.assign(skills, ROLE_SKILLS[role]);
  for (const k of Object.keys(skills) as Skill[]) skills[k] += Math.random() * 0.8;
  return { id: s.nextId++, name: name ?? NAMES[(Math.random() * NAMES.length) | 0], role, hp: 100, hunger: 20, fatigue: 10, morale: 70, xp: 0, level: 1, skills, pts: 0, perks: {} };
}

export function newState(): GameState {
  const s: GameState = {
    fuel: 100, food: 80, water: 80, ammo: 400, scrap: 80, parts: 2, meals: 3, hull: 100,
    dist: 0, kills: 0, truckClass: 0, truckXp: 0, truckLevel: 1, truckPts: 0, truckSkills: {}, cab: 0, project: null, plans: [],
    loadout: { front: 'ram', turrets: ['twinmg', 'none'], armor: 1, wheels: 'offroad', engine: 'stock' },
    modules: [{ id: 'bunks', level: 1, build: 1 }, { id: 'kitchen', level: 1, build: 1 }, { id: 'workshop', level: 1, build: 1 }, { id: 'ammo', level: 1, build: 1 }],
    stash: {}, tuning: {}, cargo: [], freight: [], takenFreight: [], holdLvl: 0, techs: [], research: null, crew: [], quests: [], forks: [], nextId: 1,
  };
  s.crew = [makeCrew(s, 'gunner', 'Шрам'), makeCrew(s, 'mechanic', 'Искра'), makeCrew(s, 'medic', 'Док')];
  s.hull = maxHull(s); s.ammo = Math.round(caps(s).ammo * 0.6); // start with plating full and boxes 60% loaded
  return s;
}

const KEY = 'rig-wasteland-save-v2';
export const save = (s: GameState) => localStorage.setItem(KEY, JSON.stringify(s));
export const wipe = () => localStorage.removeItem(KEY);
export function load(): GameState | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (s) { s.plans ??= []; s.cab ??= 0; s.project ??= null; s.tuning ??= {}; s.truckXp ??= 0; s.truckLevel ??= 1; s.truckPts ??= 0; s.truckSkills ??= {}; for (const c of s.crew ?? []) { c.pts ??= 0; c.perks ??= {}; } s.cargo ??= []; s.freight ??= []; s.takenFreight ??= []; s.holdLvl ??= 0; }
    return s && s.modules && s.crew && s.loadout?.turrets ? s : null;
  } catch { return null; }
}

/** Finish a frame or cab upgrade (welder's project or garage purchase): stats and hull follow. */
export function applyUpgrade(s: GameState, kind: 'frame' | 'cab', n: number) {
  s.plans = s.plans.filter((p) => { const [k, l] = p.split(':'); return k !== kind || +l > n; }); // plans for levels you already have are spent
  if (kind === 'cab') { s.hull += CABS[n].hull - CABS[s.cab].hull; s.cab = n; return; }
  const k = CLASSES[n];
  s.hull += k.hull - CLASSES[s.truckClass].hull;
  s.truckClass = n;
  while (s.loadout.turrets.length < k.roof + 1) s.loadout.turrets.push('none');
}
