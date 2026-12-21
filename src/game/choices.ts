// Road encounters with a choice (sheet 9): the game pauses on a card with three options.
import { caps, type GameState } from './state';
import { REGIONS, type Region } from './catalog';
import { randomUpgrade, stow } from './loot';

export interface Opt { label: string; hint: string; ok: boolean; run: () => string }
export interface Ctx {
  s: GameState; region: Region;
  ambush: () => void; // raiders roll out of the dunes
  clear: () => void; // the event object is gone (barricade down, wreck stripped)
  storm: (sec: number) => void;
  recruit: () => string; // the old «hitch» logic: survivor, trap or no bed
}
export interface Card { title: string; text: string; art: string; opts: Opt[] }

const pct = (p: number) => Math.random() < p;

export function card(kind: string, c: Ctx): Card | null {
  const { s } = c, km = s.dist / 1000, cap = caps(s), loot = REGIONS[c.region].loot;
  switch (kind) {
    case 'convoy': return {
      title: 'Брошенный конвой', art: 'ev:convoy',
      text: 'У обочины чадит сожжённая колонна. Кто-то её уже разбивал — и может вернуться.',
      opts: [
        { label: 'Разобрать на лом', hint: 'Лом и детали · риск засады 35%', ok: true, run: () => {
          const scrap = Math.round((40 + Math.random() * 40) * loot), parts = 1 + (pct(0.4) ? 1 : 0);
          s.scrap += scrap; s.parts += parts; c.clear();
          const extra = pct(0.4) ? ', ' + stow(s, 'mod', randomUpgrade(pct(0.25) ? 2 : 1), 1).text : '';
          if (pct(0.35)) { c.ambush(); return `+${scrap} лома, +${parts} дет.${extra} — ЗАСАДА!`; }
          return `+${scrap} лома, +${parts} дет.${extra}`;
        } },
        { label: 'Искать топливо', hint: '+20…35 топлива · риск засады 20%', ok: true, run: () => {
          const f = Math.round(20 + Math.random() * 15); s.fuel = Math.min(cap.fuel, s.fuel + f); c.clear();
          if (pct(0.2)) { c.ambush(); return `+${f} топлива — ЗАСАДА!`; }
          return `+${f} топлива`;
        } },
        { label: 'Проехать мимо', hint: 'Без риска', ok: true, run: () => 'Конвой остался позади' },
      ] };
    case 'storm': {
      const canyon = c.region === 'canyon';
      return {
        title: 'Идёт песчаная буря', art: 'ev:storm',
        text: 'Горизонт затянуло рыжей стеной. Через минуту будет не видно капота.',
        opts: [
          { label: 'Задраиться и переждать', hint: '−6 еды, −6 воды', ok: true, run: () => { s.food = Math.max(0, s.food - 6); s.water = Math.max(0, s.water - 6); return 'Буря прошла стороной, пока экипаж сидел в прицепе'; } },
          { label: 'Прорваться', hint: '−12 топлива · 25 с без видимости, песок точит корпус', ok: s.fuel >= 12, run: () => { s.fuel -= 12; c.storm(25); return 'Вперёд, сквозь бурю!'; } },
          { label: 'Укрыться в каньоне', hint: canyon ? 'Без потерь' : 'Нет каньона рядом', ok: canyon, run: () => 'Переждали бурю под скалой' },
        ] };
    }
    case 'hitch': return {
      title: 'Путник в пустыне', art: 'ev:stranded',
      text: 'Человек у разбитого мотоцикла машет красным файером.',
      opts: [
        { label: 'Подвезти', hint: 'Новый член экипажа, если есть койка · бывают ловушки', ok: true, run: () => { c.clear(); return c.recruit(); } },
        { label: 'Обменяться', hint: '−10 воды → лом или детали', ok: s.water >= 10, run: () => {
          s.water -= 10; c.clear();
          if (pct(0.5)) { s.scrap += 40; return 'Обмен: +40 лома'; }
          s.parts += 2; return 'Обмен: +2 детали';
        } },
        { label: 'Проехать мимо', hint: 'Он останется ждать другую машину', ok: true, run: () => 'Файер погас в зеркале' },
      ] };
    case 'ambush': {
      const toll = 30 + Math.floor(km * 12);
      return {
        title: 'Блокпост рейдеров', art: 'ev:roadblock',
        text: 'Дорогу перегородили баррикадой и ежами. Из-за неё кричат: «Плати — или проваливай!»',
        opts: [
          { label: 'Таранить', hint: 'Урон корпусу зависит от бампера · рейдеры атакуют', ok: true, run: () => { c.ambush(); return 'Газ в пол — на баррикаду!'; } },
          { label: 'Открыть огонь', hint: '−40 патронов: турели сносят баррикаду · рейдеры атакуют', ok: s.ammo >= 40, run: () => { s.ammo -= 40; c.clear(); c.ambush(); return 'Турели разнесли баррикаду!'; } },
          { label: 'Заплатить пошлину', hint: `−${toll} лома, без боя`, ok: s.scrap >= toll, run: () => { s.scrap -= toll; c.clear(); return `Заплатили ${toll} лома — проезд открыт`; } },
        ] };
    }
  }
  return null;
}
