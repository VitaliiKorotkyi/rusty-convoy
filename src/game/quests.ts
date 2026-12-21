import { stationName } from './catalog';
import { makeCrew, type GameState, type Quest } from './state';
import { beds } from './modules';
import type { Kind } from '../combat/enemies';

const GANGS = ['Ржавые Шипы', 'Саблезубые', 'Пыльные Псы', 'Железный Приход'];
export const DANGER: Record<Quest['kind'], [string, string]> = {
  deliver: ['Низкая', '#7fd06a'], supply: ['Низкая', '#7fd06a'], hunt: ['Средняя', '#ffc35a'], mutant: ['Средняя', '#ffc35a'], rescue: ['Средняя', '#ffc35a'], bounty: ['Высокая', '#ff5a3a'],
};

/** Board offers at station i — deterministic per station so reopening shows the same list. */
export function offers(i: number): Quest[] {
  const r = (k: number) => { const x = Math.sin(i * 91.7 + k * 13.3) * 43758.5; return x - Math.floor(x); };
  const d1 = i + 1, d2 = i + 2;
  return [
    r(1) < 0.5
      ? { kind: 'deliver', title: `Отвезти беглеца в «${stationName(d1)}»`, target: 1, progress: 0, dest: d1, reward: { scrap: 70 + i * 15, parts: 1 }, from: i }
      : { kind: 'deliver', title: `Доставить ящик медикаментов в «${stationName(d2)}»`, target: 1, progress: 0, dest: d2, reward: { scrap: 120 + i * 20, parts: 2 }, from: i },
    { kind: 'hunt', title: `Перебить ${6 + i * 2} рейдеров на трассе`, target: 6 + i * 2, progress: 0, reward: { scrap: 90 + i * 20, parts: 1 + (i >> 1) }, from: i },
    r(2) < 0.5
      ? { kind: 'mutant', title: `Зачистить ${8 + i * 2} мутантов`, target: 8 + i * 2, progress: 0, reward: { scrap: 80 + i * 20, parts: 2 + (i >> 1) }, from: i }
      : { kind: 'supply', title: `Привезти 50 воды в «${stationName(d1)}»`, target: 50, progress: 0, dest: d1, reward: { scrap: 110 + i * 15, parts: 2 }, from: i },
    r(3) < 0.5
      ? { kind: 'bounty', title: `Награда: главарь банды «${GANGS[i % GANGS.length]}» на фуре`, target: 1, progress: 0, reward: { scrap: 220 + i * 40, parts: 4 }, from: i }
      : { kind: 'rescue', title: `Спасти пропавшего механика — ждёт в «${stationName(d2)}»`, target: 1, progress: 0, dest: d2, reward: { scrap: 90 + i * 15, parts: 1 }, from: i },
  ];
}

export const bedsTotal = (s: GameState) => s.modules.filter((m) => m.id === 'bunks' && m.build >= 1).reduce((a, m) => a + beds(m.level), 0);
export const passengerQuest = (q: Quest) => q.kind === 'deliver' && q.title.startsWith('Отвезти беглеца');

export function accept(s: GameState, q: Quest): string | null {
  if (s.quests.length >= 3) return 'Не больше 3 заданий';
  if (s.quests.some((x) => x.title === q.title)) return 'Уже взято';
  if (passengerQuest(q)) {
    if (s.crew.length >= bedsTotal(s)) return 'Нет свободной койки';
    const p = makeCrew(s, 'passenger', 'Беглец');
    p.dest = q.dest;
    s.crew.push(p);
  }
  s.quests.push({ ...q });
  return null;
}

function pay(s: GameState, q: Quest) { s.scrap += q.reward.scrap; s.parts += q.reward.parts; s.quests.splice(s.quests.indexOf(q), 1); }

/** Kill counters; returns a message per completed quest. */
export function onKill(s: GameState, k: Kind, mutant: boolean): string[] {
  const out: string[] = [];
  for (const q of [...s.quests]) if ((q.kind === 'hunt' && !mutant) || (q.kind === 'mutant' && mutant) || (q.kind === 'bounty' && k === 'rig')) {
    q.progress++;
    if (q.progress >= q.target) { pay(s, q); out.push(`✔ Задание выполнено: +${q.reward.scrap} лома, +${q.reward.parts} дет.`); }
  }
  return out;
}

/** On docking at station i: deliveries and supplies. */
export function arrive(s: GameState, i: number): string[] {
  const out: string[] = [];
  for (const q of [...s.quests]) {
    if (q.dest !== i) continue;
    if (q.kind === 'supply') { if (s.water < q.target) { out.push(`Не хватает воды для задания (${Math.floor(s.water)}/${q.target})`); continue; } s.water -= q.target; }
    if (passengerQuest(q)) { const p = s.crew.find((c) => c.role === 'passenger' && c.dest === i); if (p) s.crew.splice(s.crew.indexOf(p), 1); }
    if (q.kind === 'rescue') {
      if (s.crew.length < bedsTotal(s)) { s.crew.push(makeCrew(s, 'mechanic', 'Гайка')); out.push('✔ Механик Гайка спасён и вступает в экипаж'); }
      else out.push('Механик спасён, но коек нет — остался на станции');
    }
    pay(s, q);
    out.push(`✔ ${q.title}: +${q.reward.scrap} лома, +${q.reward.parts} дет.`);
  }
  for (const q of [...s.quests]) if (q.dest !== undefined && q.dest < i) { // passed the destination: failed
    s.quests.splice(s.quests.indexOf(q), 1);
    const p = s.crew.find((c) => c.role === 'passenger' && c.dest === q.dest);
    if (p) s.crew.splice(s.crew.indexOf(p), 1);
    out.push(`✘ Провалено: ${q.title}`);
  }
  return out;
}
