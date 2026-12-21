// Freight contracts (paid on delivery) and cargo hold upgrades (suspension → payload).
import { stationName, type Price } from './catalog';
import type { GameState } from './state';

export interface Freight { key: string; name: string; units: number; dest: number; pay: Price }

/** Hold upgrades: each step adds cargo units. Bought at stations, one after another. */
export const HOLD = [
  { name: 'Штатные рессоры', bonus: 0, price: { scrap: 0, parts: 0 } },
  { name: 'Усиленные рессоры', bonus: 4, price: { scrap: 90, parts: 1 } },
  { name: 'Пневмоподвеска', bonus: 8, price: { scrap: 180, parts: 3 } },
  { name: 'Усиленный пол трюма', bonus: 13, price: { scrap: 320, parts: 5 } },
  { name: 'Тяжёлая платформа', bonus: 20, price: { scrap: 520, parts: 8 } },
];

const GOODS = ['Ящики с медикаментами', 'Бочки с водой', 'Запчасти для насосов', 'Семенной фонд', 'Патроны для ополчения', 'Солнечные панели', 'Сухпайки', 'Генератор', 'Фильтры для воды', 'Почта и письма'];

export function contracts(i: number, taken: string[]): Freight[] {
  const r = (k: number) => { const x = Math.sin(i * 57.1 + k * 31.7) * 43758.5; return x - Math.floor(x); };
  return [0, 1, 2].map((k) => {
    const hops = 1 + Math.floor(r(k) * 3), units = 2 + Math.floor(r(k + 9) * 5);
    return { key: `${i}:${k}`, name: GOODS[Math.floor(r(k + 20) * GOODS.length)], units, dest: i + hops, pay: { scrap: units * (18 + 14 * hops) + i * 8, parts: hops >= 2 ? Math.ceil(units / 3) : 0 } };
  }).filter((c) => !taken.includes(c.key));
}

export const freightUnits = (s: GameState) => s.freight.reduce((a, f) => a + f.units, 0);

/** On docking at station i: pay for arrived freight, drop what was carried past its stop. */
export function deliver(s: GameState, i: number): string[] {
  const out: string[] = [];
  for (const f of [...s.freight]) {
    if (f.dest === i) { s.scrap += f.pay.scrap; s.parts += f.pay.parts; out.push(`✔ Груз «${f.name}» доставлен: +${f.pay.scrap} лома${f.pay.parts ? `, +${f.pay.parts} дет.` : ''}`); }
    else if (f.dest < i) out.push(`✘ Груз «${f.name}» не довезли до «${stationName(f.dest)}» — контракт сорван`);
    else continue;
    s.freight.splice(s.freight.indexOf(f), 1);
  }
  return out;
}
