// Skill points: the rig levels up from XP (kills, raids, deliveries, km) and each crew member from their own level-ups.
import type { CrewMember, GameState, Role } from './state';

export interface SkillDef { name: string; desc: string; max: number; role?: Role }

/** Rig skills: one point per rig level. Effects are read where they apply (combat, driving, caps). */
export const TRUCK_SKILLS: Record<string, SkillDef> = {
  frame: { name: 'Усиленная рама', desc: '+15 корпуса за ранг', max: 5 },
  diesel: { name: 'Экономичный дизель', desc: '−6% топлива за ранг', max: 4 },
  boost: { name: 'Форсаж', desc: '+4% скорости за ранг', max: 3 },
  stabil: { name: 'Стабилизаторы турелей', desc: '−15% разброса, +5% урона за ранг', max: 4 },
  ram: { name: 'Таранный бампер', desc: '+20% урона тараном за ранг', max: 3 },
  payload: { name: 'Грузовые крепления', desc: '+2 места в трюме за ранг', max: 4 },
  magazine: { name: 'Патронные короба', desc: '+60 к запасу патронов за ранг', max: 3 },
};

/** Crew perks: general ones for everyone, plus a branch per role. One point per personal level. */
export const PERKS: Record<string, SkillDef> = {
  tough: { name: 'Живучесть', desc: '−12% урона по человеку за ранг', max: 3 },
  appetite: { name: 'Неприхотливость', desc: '−20% голода и усталости за ранг', max: 3 },
  rapid: { name: 'Быстрая перезарядка', desc: 'Турель +10% скорострельности за ранг', max: 3, role: 'gunner' },
  aim: { name: 'Меткость', desc: 'Турель −15% разброса за ранг', max: 3, role: 'gunner' },
  steady: { name: 'Твёрдая рука', desc: 'Выстрел на 1.5 с чаще за ранг', max: 3, role: 'sniper' },
  pierce: { name: 'Бронебойные', desc: '+20% урона выстрела за ранг', max: 3, role: 'sniper' },
  welder: { name: 'Мастер-сварщик', desc: '+20% ремонта и пресса за ранг', max: 3, role: 'mechanic' },
  miner: { name: 'Минёр', desc: '+2 мины при рейде за ранг', max: 3, role: 'mechanic' },
  field: { name: 'Полевая медицина', desc: 'В бою лечит экипаж 0.4 ОЗ/с за ранг', max: 3, role: 'medic' },
  chef: { name: 'Шеф-повар', desc: '+30% к готовке за ранг', max: 3, role: 'medic' },
  scholar: { name: 'Исследователь', desc: '+25% к исследованиям за ранг', max: 3, role: 'scientist' },
  tinker: { name: 'Изобретатель', desc: '+15% к прессу и ремонту за ранг', max: 3, role: 'scientist' },
};

export const tr = (s: GameState, id: string) => s.truckSkills[id] ?? 0;
export const pk = (m: CrewMember, id: string) => m.perks?.[id] ?? 0;
export const perksFor = (role: Role) => Object.entries(PERKS).filter(([, p]) => !p.role || p.role === role);

export const truckNeed = (lvl: number) => Math.round(80 * lvl ** 1.4);

/** Adds rig XP; returns a level-up message or null. */
export function truckXp(s: GameState, n: number): string | null {
  s.truckXp += n;
  let up = 0;
  while (s.truckXp >= truckNeed(s.truckLevel)) { s.truckXp -= truckNeed(s.truckLevel); s.truckLevel++; s.truckPts++; up++; }
  return up ? `★ Фура — уровень ${s.truckLevel}! Очко навыка (Tab → Навыки)` : null;
}

export function spend(s: GameState, kind: 'truck' | 'crew', id: string, memberId?: number): string | null {
  if (kind === 'truck') {
    const d = TRUCK_SKILLS[id];
    if (!d || s.truckPts < 1 || tr(s, id) >= d.max) return 'Нет очков или навык на максимуме';
    s.truckPts--; s.truckSkills[id] = tr(s, id) + 1;
    return null;
  }
  const m = s.crew.find((c) => c.id === memberId), d = PERKS[id];
  if (!m || !d || m.pts < 1 || pk(m, id) >= d.max || (d.role && d.role !== m.role)) return 'Нет очков или навык на максимуме';
  m.pts--; m.perks[id] = pk(m, id) + 1;
  return null;
}

// self-check: level curve grows and xp carries over
{
  const s = { truckXp: 0, truckLevel: 1, truckPts: 0 } as GameState;
  truckXp(s, truckNeed(1) + truckNeed(2) + 5);
  console.assert(s.truckLevel === 3 && s.truckPts === 2 && s.truckXp === 5, 'truckXp level-up');
}
