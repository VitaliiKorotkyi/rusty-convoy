// Loot by rarity, artifacts (bonuses while mounted in a part socket) and the cargo hold that limits what you keep.
import { CABS, CLASSES, MOD_TABLE, UPGRADES, modInfo, type ModKind } from './catalog';
import { TECHS } from './modules';
import type { GameState } from './state';
import { HOLD, freightUnits } from './freight';

export type Rarity = 0 | 1 | 2 | 3;
export const RARITY = [
  { name: 'Обычное', color: '#cfc6b4' },
  { name: 'Необычное', color: '#6fd06a' },
  { name: 'Редкое', color: '#5aa8ff' },
  { name: 'Эпическое', color: '#c47aff' },
];

export type Fx = 'hull' | 'dmg' | 'fuel' | 'prod' | 'sci' | 'xp' | 'speed';
export interface Artifact { name: string; rarity: Rarity; desc: string; fx: Partial<Record<Fx, number>> }
export const ARTIFACTS: Record<string, Artifact> = {
  carb: { name: 'Карбюратор «Эконом»', rarity: 1, desc: '−15% расхода топлива', fx: { fuel: -0.15 } },
  dies: { name: 'Матрицы пресса', rarity: 1, desc: '+25% к прессу и ремонту', fx: { prod: 0.25 } },
  compass: { name: 'Компас пустоши', rarity: 2, desc: '+8% скорости', fx: { speed: 0.08 } },
  scope: { name: 'Оптика «Сокол»', rarity: 2, desc: '+15% урона турелей', fx: { dmg: 0.15 } },
  medal: { name: 'Медаль ветерана', rarity: 2, desc: '+50% опыта экипажу', fx: { xp: 0.5 } },
  heart: { name: 'Сердце бегемота', rarity: 3, desc: '+60 к корпусу', fx: { hull: 60 } },
  chip: { name: 'Довоенный чип', rarity: 3, desc: '+60% к исследованиям', fx: { sci: 0.6 } },
  core: { name: 'Ядро реактора', rarity: 3, desc: '+25% урона, +30 корпуса', fx: { dmg: 0.25, hull: 30 } },
};
/** Sum of one effect over artifacts mounted in sockets (tuning entries "art:id"); ones lying in the hold do nothing. */
export const artFx = (s: GameState, k: Fx) => Object.values(s.tuning).flat().reduce((a, id) => a + (id.startsWith('art:') ? ARTIFACTS[id.slice(4)]?.fx[k] ?? 0 : 0), 0);

export const cargoCap = (s: GameState) => 6 + s.truckClass * 2 + s.modules.filter((m) => m.id === 'storage' && m.build >= 1).reduce((a, m) => a + m.level * 2, 0) + HOLD[s.holdLvl].bonus + (s.techs.includes('payload') ? 4 : 0) + 2 * (s.truckSkills.payload ?? 0);
export const cargoUsed = (s: GameState) => s.cargo.length + Object.values(s.stash).reduce((a, n) => a + n, 0) + freightUnits(s);
export const ART_PRICE = [{ scrap: 20, parts: 0 }, { scrap: 50, parts: 1 }, { scrap: 120, parts: 2 }, { scrap: 300, parts: 4 }];

export type SiteKind = 'warehouse' | 'military' | 'lab';
export const SITES: Record<SiteKind, { name: string; mods: ModKind[]; weights: number[]; rolls: number }> = {
  warehouse: { name: 'Заброшенный склад', mods: ['wheels', 'engine', 'front'], weights: [55, 30, 12, 3], rolls: 4 },
  military: { name: 'Военная часть', mods: ['turret', 'armor', 'front'], weights: [45, 32, 17, 6], rolls: 3 },
  lab: { name: 'Разрушенный НИИ', mods: ['engine', 'turret'], weights: [40, 30, 22, 8], rolls: 3 },
};

export interface Drop { text: string; rarity: Rarity }
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];

function rollRarity(w: number[], luck: number): Rarity {
  const ww = w.map((x, i) => x * (i ? luck ** i : 1)), sum = ww.reduce((a, b) => a + b, 0);
  let r = Math.random() * sum;
  for (let i = 0; i < 4; i++) if ((r -= ww[i]) < 0) return i as Rarity;
  return 0;
}

/** Puts an item into the hold, or scraps it when the hold is full. */
export function stow(s: GameState, kind: 'mod' | 'art', id: string, rarity: Rarity): Drop {
  const name = kind === 'mod' ? modInfo(id).name : ARTIFACTS[id].name;
  if (cargoUsed(s) >= cargoCap(s)) {
    const p = kind === 'mod' ? modInfo(id).price : ART_PRICE[rarity];
    s.scrap += Math.floor(p.scrap / 2);
    return { text: `${name} — трюм полон, разобрано на ${Math.floor(p.scrap / 2)} лома`, rarity };
  }
  if (kind === 'mod') s.stash[id] = (s.stash[id] ?? 0) + 1; else s.cargo.push(id);
  return { text: `${name}${kind === 'art' ? ` (${ARTIFACTS[id].desc}) → в гнездо: Tab → Тюнинг` : ' → в грузовой отсек'}`, rarity };
}

function modOfRarity(kinds: ModKind[], r: Rarity) {
  const pool = kinds.flatMap((k) => Object.entries(MOD_TABLE[k]).filter(([id, m]) => id !== 'none' && (r === 1 ? m.price.parts <= 1 : r === 2 ? m.price.parts >= 1 && m.price.parts <= 3 : m.price.parts >= 3)).map(([id]) => `${k}:${id}`));
  return pool.length ? pick(pool) : null;
}

/** Upgrade module of that rarity (or the nearest lower one). */
export function randomUpgrade(r: Rarity) {
  for (let q = r; q >= 1; q--) { const pool = Object.keys(UPGRADES).filter((id) => UPGRADES[id].rarity === q); if (pool.length) return `up:${pick(pool)}`; }
  return 'up:barrel';
}

/** A frame or cab blueprint for the next level you don't own or hold yet; null when both are maxed or held. */
export function findPlan(s: GameState): Drop | null {
  const open = ([['frame', s.truckClass + 1], ['cab', s.cab + 1]] as const).filter(([k, n]) => (k === 'cab' ? CABS[n] : CLASSES[n]) && !s.plans.includes(`${k}:${n}`));
  if (!open.length) return null;
  const [k, n] = pick([...open]);
  s.plans.push(`${k}:${n}`);
  return { text: `📜 Чертёж: ${k === 'cab' ? CABS[n].name.toLowerCase() : 'рама «' + CLASSES[n].name + '»'} — сварщик сварит без лома (прицеп → «Модули»)`, rarity: 3 };
}

export function rollLoot(s: GameState, site: SiteKind, luck: number): Drop[] {
  const S = SITES[site], out: Drop[] = [];
  for (let i = 0; i < S.rolls; i++) {
    const r = rollRarity(S.weights, luck);
    if (r === 0) {
      const k = pick(site === 'military' ? ['ammo', 'ammo', 'scrap', 'fuel'] : ['scrap', 'fuel', 'food', 'water']);
      const n = k === 'ammo' ? 80 + ((Math.random() * 80) | 0) : 15 + ((Math.random() * 25) | 0);
      if (k === 'scrap') s.scrap += n; else s[k as 'ammo'] += n; // clamped to caps by the caller
      out.push({ text: `+${n} ${{ scrap: 'лома', fuel: 'топлива', food: 'еды', water: 'воды', ammo: 'патронов' }[k]}`, rarity: 0 });
    } else if (r === 1 && Math.random() < 0.5) {
      const n = 1 + ((Math.random() * 3) | 0); s.parts += n;
      out.push({ text: `+${n} деталей`, rarity: 1 });
    } else if (r >= 2 && Math.random() < 0.18) { // frame/cab blueprint
      const p = findPlan(s);
      if (p) out.push(p); else { s.parts += 3; out.push({ text: '+3 детали', rarity: r }); }
    } else if (r >= 2 && Math.random() < (site === 'lab' ? 0.5 : 0.25)) {
      const open = Object.keys(TECHS).filter((id) => !s.techs.includes(id) && (!TECHS[id].req || s.techs.includes(TECHS[id].req!)));
      if (open.length) { const id = pick(open); s.techs.push(id); if (s.research?.id === id) s.research = null; out.push({ text: `Чертёж «${TECHS[id].name}»`, rarity: r }); }
      else { s.parts += 3; out.push({ text: '+3 детали', rarity: r }); }
    } else if (r >= 2 && (site === 'lab' || Math.random() < 0.4)) {
      const pool = Object.keys(ARTIFACTS).filter((id) => ARTIFACTS[id].rarity === r || (r === 2 && ARTIFACTS[id].rarity === 1));
      const id = pick(pool);
      out.push(stow(s, 'art', id, ARTIFACTS[id].rarity));
    } else if (Math.random() < 0.55) { // upgrade module for a part's socket
      out.push(stow(s, 'mod', randomUpgrade(r), r));
    } else {
      const id = modOfRarity(S.mods, r);
      if (id) out.push(stow(s, 'mod', id, r)); else { s.scrap += 40; out.push({ text: '+40 лома', rarity: 0 }); }
    }
  }
  return out.sort((a, b) => b.rarity - a.rarity);
}
