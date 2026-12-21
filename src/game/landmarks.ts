// What a stop at a sheet-10 landmark gives. One search per landmark.
import { caps, type GameState } from './state';
import { ARTIFACTS, findPlan, randomUpgrade, stow } from './loot';
import type { Landmark } from '../world/world';

export const LM_NAME: Record<Landmark, string> = { oasis: 'Оазис', bridge: 'Рухнувший мост', diner: 'Закусочная «Дайнер 66»', train: 'Ржавый поезд', adobe: 'Глинобитные руины' };

/** Applies the find; `threat` asks the caller to spawn trouble. */
export function search(s: GameState, lm: Landmark): { msg: string; threat?: 'nest' | 'raiders' } {
  const c = caps(s), roll = Math.random();
  switch (lm) {
    case 'oasis': {
      const w = Math.round(c.water - s.water); s.water = c.water; s.food = Math.min(c.food, s.food + 12);
      for (const m of s.crew) { m.morale = Math.min(100, m.morale + 25); m.fatigue = Math.max(0, m.fatigue - 30); }
      return { msg: `Привал у оазиса: +${w} воды, +12 еды (финики), экипаж отдохнул` };
    }
    case 'diner': {
      s.food = Math.min(c.food, s.food + 25); s.scrap += 30;
      const fuel = roll < 0.5 ? 20 : 0; s.fuel = Math.min(c.fuel, s.fuel + fuel);
      return { msg: `Закусочная: +25 еды (консервы), +30 лома${fuel ? ', +20 топлива из колонки' : ''}`, threat: roll > 0.8 ? 'raiders' : undefined };
    }
    case 'train': {
      s.scrap += 70; s.parts += 2;
      const up = roll < 0.45 ? ', ' + stow(s, 'mod', randomUpgrade(roll < 0.12 ? 2 : 1), 1).text : '';
      const plan = Math.random() < 0.15 ? findPlan(s) : null;
      return { msg: `Поезд: +70 лома, +2 детали${up}${plan ? ', ' + plan.text : ''}`, threat: Math.random() < 0.3 ? 'nest' : undefined };
    }
    case 'bridge': {
      s.scrap += 45; s.parts += 1;
      return { msg: 'Мост: +45 лома, +1 деталь (арматура и балки)' };
    }
    case 'adobe': {
      if (roll < 0.45) { const pool = Object.keys(ARTIFACTS).filter((id) => ARTIFACTS[id].rarity <= 2); const id = pool[(Math.random() * pool.length) | 0]; return { msg: 'Руины: ' + stow(s, 'art', id, ARTIFACTS[id].rarity).text }; }
      s.scrap += 35; s.parts += 1;
      return { msg: 'Руины: +35 лома, +1 деталь' };
    }
  }
}
