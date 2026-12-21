// Everything buyable or researchable. Balance numbers live here.
export type TurretId = 'none' | 'twinmg' | 'minigun' | 'flak' | 'mortar';
export type FrontId = 'ram' | 'spikes' | 'saws' | 'blade';
export type WheelId = 'offroad' | 'balloon' | 'spiked' | 'tracks';
export type ArmorId = 1 | 2 | 3;
export type EngineId = 'stock' | 'turbo' | 'radiator';
export interface Price { scrap: number; parts: number }

export interface TurretStats { name: string; price: Price; tech?: string; rate: number; dmg: number; range: number; speed: number; spread: number; ammo: number; splash: number; lob?: boolean }
export const TURRETS: Record<TurretId, TurretStats> = {
  none: { name: 'Пусто', price: { scrap: 0, parts: 0 }, rate: 0, dmg: 0, range: 0, speed: 1, spread: 0, ammo: 0, splash: 0 },
  twinmg: { name: 'Спарка .50', price: { scrap: 60, parts: 0 }, rate: 7, dmg: 7, range: 50, speed: 170, spread: 0.022, ammo: 1, splash: 0 },
  minigun: { name: 'Миниган', price: { scrap: 120, parts: 1 }, tech: 'minigun', rate: 18, dmg: 4, range: 44, speed: 180, spread: 0.05, ammo: 1, splash: 0 },
  flak: { name: 'Зенитка', price: { scrap: 220, parts: 3 }, tech: 'flak', rate: 1.3, dmg: 30, range: 70, speed: 100, spread: 0.01, ammo: 4, splash: 5 },
  mortar: { name: 'Миномёт', price: { scrap: 260, parts: 4 }, tech: 'mortar', rate: 0.55, dmg: 55, range: 95, speed: 1, spread: 0.02, ammo: 6, splash: 7, lob: true },
};
export const FRONTS: Record<FrontId, { name: string; price: Price; tech?: string; ram: number; grind: number }> = {
  ram: { name: 'Кенгурятник', price: { scrap: 30, parts: 0 }, ram: 1, grind: 0 },
  spikes: { name: 'Шипастый таран', price: { scrap: 80, parts: 1 }, tech: 'spikes', ram: 1.7, grind: 0 },
  saws: { name: 'Двойные пилы', price: { scrap: 180, parts: 2 }, tech: 'saws', ram: 1.3, grind: 60 },
  blade: { name: 'Отвал-нож', price: { scrap: 150, parts: 2 }, tech: 'blade', ram: 2.4, grind: 0 },
};
export const WHEELS: Record<WheelId, { name: string; price: Price; tech?: string; road: number; sand: number; side: number }> = {
  offroad: { name: 'Внедорожные', price: { scrap: 40, parts: 0 }, road: 30, sand: 17, side: 0 },
  balloon: { name: 'Баллоны', price: { scrap: 90, parts: 1 }, tech: 'balloon', road: 27, sand: 25, side: 0 },
  spiked: { name: 'Шипованные', price: { scrap: 110, parts: 1 }, tech: 'spiked', road: 29, sand: 20, side: 25 },
  tracks: { name: 'Полугусеницы', price: { scrap: 200, parts: 3 }, tech: 'tracks', road: 23, sand: 27, side: 12 },
};
export const ARMORS: Record<ArmorId, { name: string; price: Price; tech?: string; hull: number }> = {
  1: { name: 'Лом и заплатки', price: { scrap: 30, parts: 0 }, hull: 100 },
  2: { name: 'Военная броня', price: { scrap: 160, parts: 2 }, tech: 'armor2', hull: 170 },
  3: { name: 'Решётка + мешки', price: { scrap: 300, parts: 4 }, tech: 'armor3', hull: 260 },
};
export const ENGINES: Record<EngineId, { name: string; price: Price; tech?: string; speed: number; fuel: number; hull: number }> = {
  stock: { name: 'Стоковый дизель', price: { scrap: 30, parts: 0 }, speed: 1, fuel: 1, hull: 0 },
  turbo: { name: 'Турбонаддув', price: { scrap: 140, parts: 2 }, tech: 'turbo', speed: 1.15, fuel: 1.3, hull: 0 },
  radiator: { name: 'Бронерадиатор + лебёдка', price: { scrap: 120, parts: 1 }, tech: 'radiator', speed: 1, fuel: 0.85, hull: 25 },
};

/** Exterior mods share one inventory: "kind:id" → count in the stash. */
export type ModKind = 'turret' | 'front' | 'wheels' | 'armor' | 'engine';
export const MOD_TABLE: Record<ModKind, Record<string, { name: string; price: Price; tech?: string }>> = {
  turret: TURRETS, front: FRONTS, wheels: WHEELS, armor: ARMORS, engine: ENGINES,
};
/** Upgrade modules that go into a part's sockets (2 per part). Found on the road, installed anywhere. Stash key "up:id". */
export type UpStat = 'dmg' | 'rate' | 'spread' | 'ammo' | 'hull' | 'bullet' | 'acid' | 'speed' | 'fuel' | 'sand' | 'side' | 'ram';
export interface Upgrade { name: string; kind: ModKind; desc: string; rarity: 1 | 2 | 3; price: Price; fx: Partial<Record<UpStat, number>> }
export const UPGRADES: Record<string, Upgrade> = {
  barrel: { name: 'Длинный ствол', kind: 'turret', desc: '+20% урона', rarity: 1, price: { scrap: 60, parts: 1 }, fx: { dmg: 0.2 } },
  gyro: { name: 'Гиростабилизатор', kind: 'turret', desc: '−35% разброса', rarity: 1, price: { scrap: 60, parts: 1 }, fx: { spread: -0.35 } },
  drive: { name: 'Ускоренный привод', kind: 'turret', desc: '+20% скорострельности', rarity: 2, price: { scrap: 110, parts: 2 }, fx: { rate: 0.2 } },
  belt: { name: 'Ленточный короб', kind: 'turret', desc: '−25% расхода патронов', rarity: 2, price: { scrap: 100, parts: 2 }, fx: { ammo: -0.25 } },
  apcore: { name: 'Бронебойные сердечники', kind: 'turret', desc: '+35% урона', rarity: 3, price: { scrap: 220, parts: 4 }, fx: { dmg: 0.35 } },
  comp: { name: 'Композитные плиты', kind: 'armor', desc: '+25 корпуса', rarity: 1, price: { scrap: 70, parts: 1 }, fx: { hull: 25 } },
  mesh: { name: 'Сетка от плевков', kind: 'armor', desc: '−40% урона от кислоты', rarity: 1, price: { scrap: 50, parts: 1 }, fx: { acid: -0.4 } },
  reflect: { name: 'Отражатели пуль', kind: 'armor', desc: '−20% урона от пуль', rarity: 2, price: { scrap: 120, parts: 2 }, fx: { bullet: -0.2 } },
  ceramic: { name: 'Керамическая броня', kind: 'armor', desc: '+50 корпуса, −10% урона от пуль', rarity: 3, price: { scrap: 240, parts: 4 }, fx: { hull: 50, bullet: -0.1 } },
  turbo: { name: 'Турбина', kind: 'engine', desc: '+6% скорости', rarity: 2, price: { scrap: 110, parts: 2 }, fx: { speed: 0.06 } },
  filter: { name: 'Воздушный фильтр', kind: 'engine', desc: '−12% топлива', rarity: 1, price: { scrap: 60, parts: 1 }, fx: { fuel: -0.12 } },
  oilcool: { name: 'Масляный радиатор', kind: 'engine', desc: '+15 корпуса, −5% топлива', rarity: 1, price: { scrap: 60, parts: 1 }, fx: { hull: 15, fuel: -0.05 } },
  grips: { name: 'Грунтозацепы', kind: 'wheels', desc: '+15% скорости по песку', rarity: 1, price: { scrap: 50, parts: 1 }, fx: { sand: 0.15 } },
  hubs: { name: 'Колпаки-резаки', kind: 'wheels', desc: 'Режут прилипших тварей (+25 урона/с)', rarity: 2, price: { scrap: 90, parts: 2 }, fx: { side: 0.6 } },
  pump: { name: 'Самоподкачка', kind: 'wheels', desc: '+4% скорости', rarity: 1, price: { scrap: 60, parts: 1 }, fx: { speed: 0.04 } },
  teeth: { name: 'Заточенные зубья', kind: 'front', desc: '+25% урона тараном', rarity: 1, price: { scrap: 60, parts: 1 }, fx: { ram: 0.25 } },
  plow: { name: 'Отвал-клин', kind: 'front', desc: '+50% урона тараном', rarity: 3, price: { scrap: 200, parts: 3 }, fx: { ram: 0.5 } },
};
export const SOCKETS = 2;
/** Part slots that carry sockets: front, turret0..N, armor, engine, wheels. */
export const slotKind = (slot: string): ModKind => (slot.startsWith('turret') ? 'turret' : slot as ModKind);
/** Sum of one stat over the upgrades installed in a slot ('turret' sums every turret is wrong — pass 'turret0' etc.). */
export const up = (tuning: Record<string, string[]>, slot: string, k: UpStat) => (tuning[slot] ?? []).reduce((a, id) => a + (UPGRADES[id]?.fx[k] ?? 0), 0);
export const modInfo = (key: string): { name: string; price: Price; tech?: string } => {
  const [k, id] = key.split(':');
  return k === 'up' ? UPGRADES[id] : MOD_TABLE[k as ModKind][id];
};

export interface TruckClass { name: string; slots: number; roof: number; hull: number; fuel: number; speed: number; price: Price; tech?: string }
export const CLASSES: TruckClass[] = [
  { name: 'Ржавый тягач', slots: 4, roof: 1, hull: 0, fuel: 1, speed: 1, price: { scrap: 0, parts: 0 } },
  { name: 'Дорожный форт', slots: 5, roof: 2, hull: 40, fuel: 1.15, speed: 0.98, price: { scrap: 250, parts: 4 }, tech: 'frame2' }, // tech = blueprint: the welder builds this frame 1.5× faster
  { name: 'Стальная цитадель', slots: 7, roof: 3, hull: 90, fuel: 1.3, speed: 0.95, price: { scrap: 600, parts: 10 }, tech: 'frame3' },
  { name: 'Крепость на колёсах', slots: 9, roof: 4, hull: 160, fuel: 1.5, speed: 0.92, price: { scrap: 1200, parts: 20 }, tech: 'frame4' },
];

/** Cab armour the welder plates on (or a garage sells): more hull, and it shows on the tractor. */
export const CABS: { name: string; hull: number; price: Price }[] = [
  { name: 'Голая кабина', hull: 0, price: { scrap: 0, parts: 0 } },
  { name: 'Бронелисты на кабине', hull: 25, price: { scrap: 120, parts: 2 } },
  { name: 'Решётки и силовая рама', hull: 55, price: { scrap: 260, parts: 5 } },
  { name: 'Бронекабина с бойницами', hull: 95, price: { scrap: 480, parts: 9 } },
];
/** Welding it yourself costs 70% of the garage price, but takes time. */
export const weldPrice = (p: Price): Price => ({ ...p, scrap: Math.round(p.scrap * 0.7), parts: Math.ceil(p.parts * 0.7) });

export type Region = 'desert' | 'canyon' | 'ruins' | 'rad';
export const REGIONS: Record<Region, { name: string; raiders: number; mutants: number; ambush: number; loot: number; tint: string }> = {
  desert: { name: 'Дюны ничейной земли', raiders: 1, mutants: 0.35, ambush: 0.6, loot: 1, tint: '#e8c49a' },
  canyon: { name: 'Ржавые каньоны', raiders: 1.3, mutants: 0.4, ambush: 1.6, loot: 1.1, tint: '#e0b088' },
  ruins: { name: 'Руины старого города', raiders: 1.1, mutants: 0.6, ambush: 1, loot: 2, tint: '#cfc0a8' },
  rad: { name: 'Рад-штормовые равнины', raiders: 0.4, mutants: 2.2, ambush: 0.3, loot: 1.4, tint: '#c9d29a' },
};

export const STATION_FIRST = 700;
export const STATION_EVERY = 1500;
export const STATION_SIDE = 20;
/** Garage bay centre, station-local x (toward the road): the rig drives in along the road. */
export const GARAGE_X = -10;
export const stationIndex = (z: number) => Math.max(0, Math.round((z - STATION_FIRST) / STATION_EVERY));
export const stationZ = (i: number) => STATION_FIRST + i * STATION_EVERY;
export const nearestStationZ = (z: number) => stationZ(stationIndex(z));
export const nextStationZ = (z: number) => STATION_FIRST + Math.max(0, Math.ceil((z - STATION_FIRST + 40) / STATION_EVERY)) * STATION_EVERY;
export const STATION_NAMES = ['Пыльная заправка', 'Ржавый бастион', 'Оазис «Последний глоток»', 'Форт Кактус', 'Сварочный двор', 'Радио-вышка 9', 'Солёный колодец', 'Гараж Механика'];
export const stationName = (i: number) => STATION_NAMES[i % STATION_NAMES.length] + (i >= STATION_NAMES.length ? ` ${Math.floor(i / STATION_NAMES.length) + 1}` : '');
