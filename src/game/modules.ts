// Trailer modules (sheet 5) and the lab's tech tree.
import type { Price } from './catalog';

export type ModuleId = 'bunks' | 'kitchen' | 'workshop' | 'ammo' | 'medbay' | 'storage' | 'water' | 'greenhouse' | 'lab' | 'dronebay';
export type Skill = 'combat' | 'mech' | 'med' | 'cook' | 'sci';

export interface ModuleDef {
  name: string; size: 1 | 2; desc: string[]; // desc per level
  price: Price[]; // build, →2, →3
  tech?: string; skill: Skill | null; verb: string;
}

export const MODULES: Record<ModuleId, ModuleDef> = {
  bunks: { name: 'Жилой отсек', size: 1, skill: null, verb: 'спит', price: [{ scrap: 40, parts: 0 }, { scrap: 70, parts: 1 }, { scrap: 140, parts: 3 }], desc: ['3 койки', '4 койки, сон ×1.4', '5 коек, сон ×1.8, мораль'] },
  kitchen: { name: 'Кухня и столовая', size: 1, skill: 'cook', verb: 'готовит еду', price: [{ scrap: 50, parts: 0 }, { scrap: 90, parts: 1 }, { scrap: 160, parts: 3 }], desc: ['Еда из припасов, сытнее сырой', 'Готовит ×1.5', 'Готовит ×2, +мораль'] },
  workshop: { name: 'Мастерская и сварка', size: 1, skill: 'mech', verb: 'варит корпус', price: [{ scrap: 60, parts: 0 }, { scrap: 110, parts: 2 }, { scrap: 200, parts: 4 }], desc: ['Ремонт корпуса за лом', 'Ремонт ×1.6, стройка быстрее', 'Ремонт ×2.3, 2 рабочих'] },
  ammo: { name: 'Патронный пресс', size: 1, skill: 'mech', verb: 'штампует патроны', price: [{ scrap: 70, parts: 1 }, { scrap: 120, parts: 2 }, { scrap: 220, parts: 4 }], desc: ['4 патр/с из лома', '7 патр/с', '11 патр/с, 2 рабочих'] },
  medbay: { name: 'Медблок', size: 1, skill: 'med', verb: 'лечит', price: [{ scrap: 80, parts: 1 }, { scrap: 130, parts: 2 }, { scrap: 230, parts: 4 }], desc: ['Лечение 2 ОЗ/с', '4 ОЗ/с', '7 ОЗ/с, 2 койки'] },
  storage: { name: 'Склад', size: 1, skill: null, verb: 'перебирает груз', price: [{ scrap: 50, parts: 0 }, { scrap: 90, parts: 1 }, { scrap: 150, parts: 2 }], desc: ['+40 ко всем запасам', '+80', '+140'] },
  water: { name: 'Водоочистка', size: 1, skill: 'mech', verb: 'чистит воду', price: [{ scrap: 70, parts: 1 }, { scrap: 120, parts: 2 }, { scrap: 200, parts: 3 }], desc: ['+0.25 воды/с с рабочим', '+0.45', '+0.7, работает и без людей'] },
  greenhouse: { name: 'Теплица', size: 2, skill: 'cook', verb: 'ухаживает за грядками', price: [{ scrap: 110, parts: 2 }, { scrap: 170, parts: 3 }, { scrap: 260, parts: 5 }], tech: 'hydroponics', desc: ['+0.2 еды/с с рабочим', '+0.35', '+0.55'] },
  dronebay: { name: 'Дронная', size: 1, skill: 'mech', verb: 'управляет дроном', tech: 'drone', price: [{ scrap: 100, parts: 2 }, { scrap: 160, parts: 3 }, { scrap: 260, parts: 5 }], desc: ['Боевой дрон: 3 выстр/с вокруг фуры', '4 выстр/с, урон ×1.4', '5 выстр/с, урон ×2'] },
  lab: { name: 'Лаборатория', size: 1, skill: 'sci', verb: 'исследует', price: [{ scrap: 120, parts: 3 }, { scrap: 200, parts: 5 }, { scrap: 320, parts: 8 }], desc: ['Исследования 0.6 оч/с', '×1.6', '×2.4'] },
};
export const MOD3_TECH = 'mod3';
export const workerCap = (id: ModuleId, lvl: number) => (lvl >= 3 && (id === 'workshop' || id === 'ammo' || id === 'medbay') ? 2 : 1);
export const beds = (lvl: number) => lvl + 2;
export const storageBonus = (lvl: number) => [40, 80, 140][lvl - 1];

export interface Tech { name: string; cost: number; req?: string; desc: string; lvl?: number } // lvl: rig level needed
export const TECHS: Record<string, Tech> = {
  spikes: { name: 'Шипастый таран', cost: 40, desc: 'Бампер с шипами ×1.7 урона' },
  minigun: { name: 'Миниган', cost: 70, desc: 'Турель 18 выстр/с' },
  balloon: { name: 'Баллоны', cost: 50, desc: 'Колёса для песка' },
  radiator: { name: 'Бронерадиатор', cost: 60, desc: '−15% топлива, +25 корпуса' },
  saws: { name: 'Двойные пилы', cost: 90, req: 'spikes', desc: 'Пилят всё, что рядом' },
  blade: { name: 'Отвал-нож', cost: 90, req: 'spikes', desc: 'Таран ×2.4, сносит баррикады' },
  spiked: { name: 'Шипованные колёса', cost: 70, req: 'balloon', desc: 'Режут тех, кто трётся о борт' },
  payload: { name: 'Грузоподъёмность', cost: 70, desc: '+4 места в грузовом отсеке' },
  drone: { name: 'Боевой дрон', cost: 80, desc: 'Модуль «Дронная»: дрон отстреливается вокруг фуры' },
  armor2: { name: 'Военная броня', cost: 110, desc: 'Корпус 170' },
  frame2: { name: 'Рама «Форт»', cost: 120, desc: 'Чертёж рамы «Форт»: сварщик варит её в 1,5 раза быстрее', lvl: 3 },
  hydroponics: { name: 'Гидропоника', cost: 100, desc: 'Модуль «Теплица»' },
  autoloader: { name: 'Автозарядка', cost: 140, req: 'minigun', desc: 'Турели тратят −25% патронов', lvl: 3 },
  flak: { name: 'Зенитка', cost: 160, req: 'minigun', desc: 'Разрывные снаряды', lvl: 3 },
  turbo: { name: 'Турбонаддув', cost: 120, req: 'radiator', desc: '+15% скорости' },
  tracks: { name: 'Полугусеницы', cost: 150, req: 'spiked', desc: 'Песок как асфальт', lvl: 4 },
  mod3: { name: 'Модули ур. 3', cost: 200, req: 'frame2', desc: 'Третий уровень модулей', lvl: 4 },
  armor3: { name: 'Решётка и мешки', cost: 220, req: 'armor2', desc: 'Корпус 260', lvl: 5 },
  frame3: { name: 'Рама «Цитадель»', cost: 300, req: 'frame2', desc: 'Чертёж рамы «Цитадель»: сварщик варит её в 1,5 раза быстрее', lvl: 6 },
  mortar: { name: 'Миномёт', cost: 240, req: 'flak', desc: 'Навесной огонь на 95 м', lvl: 5 },
  medsuite: { name: 'Полевая хирургия', cost: 160, req: 'mod3', desc: 'Лечение ×1.5, мораль после боя', lvl: 4 },
  frame4: { name: 'Рама «Крепость»', cost: 600, req: 'frame3', desc: 'Чертёж рамы «Крепость»: сварщик варит её в 1,5 раза быстрее', lvl: 10 },
};
