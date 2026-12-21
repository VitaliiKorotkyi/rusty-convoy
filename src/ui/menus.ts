// Trailer menu (Tab) and station panel. Pure HTML builders + one action dispatcher; main.ts owns side effects.
import { sprite } from './sprites';
import { ROLE, portrait } from './hud';
import { applyUpgrade, caps, maxHull, makeCrew, usedSlots, type GameState, type Quest, type Role } from '../game/state';
import { CABS, CLASSES, weldPrice, MOD_TABLE, SOCKETS, UPGRADES, modInfo, slotKind, stationName, type ModKind, type Price } from '../game/catalog';
import { MODULES, MOD3_TECH, TECHS, type ModuleId, type Skill } from '../game/modules';
import { offers, accept, bedsTotal, DANGER } from '../game/quests';
import type { Agent } from '../crew/crew';
import { ARTIFACTS, ART_PRICE, RARITY, cargoCap, cargoUsed } from '../game/loot';
import { HOLD, contracts } from '../game/freight';
import { TRUCK_SKILLS, perksFor, tr, pk, truckNeed } from '../game/skills';

export const priceText = (p: Price) => `${p.scrap} лома${p.parts ? ` · ${p.parts} дет.` : ''}`;
export const afford = (s: GameState, p: Price) => s.scrap >= p.scrap && s.parts >= p.parts;
export const pay = (s: GameState, p: Price) => { s.scrap -= p.scrap; s.parts -= p.parts; };
const half = (p: Price): Price => ({ scrap: Math.floor(p.scrap / 2), parts: Math.floor(p.parts / 2) });
const bar = (v: number, cls: string) => `<div class="bar"><i class="${cls}" style="width:${Math.max(0, Math.min(100, v)).toFixed(0)}%"></i></div>`;
const btn = (act: string, label: string, ok = true, cls = 'opt') => `<button class="${cls}" data-act="${act}" ${ok ? '' : 'disabled'}>${label}</button>`;
const SKILL: Record<Skill, string> = { combat: 'Бой', mech: 'Механика', med: 'Медицина', cook: 'Кухня', sci: 'Наука' };
const KIND_NAME: Record<ModKind, string> = { front: 'Таран', turret: 'Турель', armor: 'Броня', wheels: 'Колёса', engine: 'Двигатель' };
/** Welder's block: the next frame and cab level, paid in scrap and built on the road. */
function welderHtml(s: GameState) {
  const head = `<h3>Сварщик: рама и кабина</h3><h4>Сварщик сам варит из лома и деталей прямо в дороге — дешевле гаража (70% цены), но нужно время. Делает свободный член экипажа, механик быстрее.</h4>`;
  if (s.project) { const p = s.project, name = p.kind === 'cab' ? CABS[p.to].name : `Рама «${CLASSES[p.to].name}»`;
    return head + `<div class="row"><div class="grow"><b>🔧 Варится: ${name}</b><small>${(p.progress * 100).toFixed(0)}% · искры летят с ${p.kind === 'cab' ? 'кабины' : 'бортов прицепа'}</small>${bar(p.progress * 100, 'ammo')}</div></div>` + (s.plans.length ? `<p>📜 В запасе чертежи: ${s.plans.map((x) => { const [k, n] = x.split(':'); return k === 'cab' ? CABS[+n].name.toLowerCase() : 'рама «' + CLASSES[+n].name + '»'; }).join(', ')} — сварщик возьмётся, когда закончит.</p>` : ''); }
  const row = (kind: 'frame' | 'cab', n: number) => {
    const isCab = kind === 'cab', k = isCab ? CABS[n] : CLASSES[n]; if (!k) return `<div class="row"><div class="grow"><b>${isCab ? 'Кабина' : 'Рама'}: максимум</b></div></div>`;
    const plan = s.plans.includes(`${kind}:${n}`), p = plan ? { scrap: 0, parts: 0 } : weldPrice(k.price), bp = !isCab && CLASSES[n].tech && s.techs.includes(CLASSES[n].tech!);
    const what = isCab ? `корпус +${CABS[n].hull}, броня видна на кабине` : `${CLASSES[n].slots} отсеков, ${CLASSES[n].roof + 1} турели, корпус +${CLASSES[n].hull}, прицеп шире, новый обвес`;
    return `<div class="row"><div class="grow"><b>${isCab ? 'Кабина' : 'Рама прицепа'} → ${isCab ? k.name : '«' + k.name + '»'}</b><small>${what}${bp ? ' · технология: в 1,5 раза быстрее' : ''}${plan ? ' · <b style="color:#ffcf5a">📜 есть найденный чертёж — бесплатно</b>' : ''}</small></div>${btn(`weld:${kind}`, plan ? '📜 Варить по чертежу' : `Варить · ${priceText(p)}`, plan || afford(s, p))}</div>`;
  };
  return head + row('frame', s.truckClass + 1) + row('cab', s.cab + 1);
}

const hasLab = (s: GameState) => s.modules.some((m) => m.id === 'lab' && m.build >= 1);

// ---------- trailer ----------
export function trailerHtml(s: GameState, agents: Agent[], tab: string) {
  const C = CLASSES[s.truckClass], used = usedSlots(s);
  const ptsAll = s.truckPts + s.crew.reduce((a, c) => a + (c.pts ?? 0), 0);
  const tabs = [`modules:Модули${s.plans.length ? ' 📜' : ''}`, 'crew:Экипаж', `skills:Навыки${ptsAll ? ` (${ptsAll})` : ''}`, `tune:Тюнинг${tuneNew(s) ? ` (${tuneNew(s)})` : ''}`, 'cargo:Груз', 'research:Исследования'].map((x) => { const [k, l] = x.split(':'); return `<button class="tab ${tab === k ? 'on' : ''}" data-act="ttab:${k}">${l}</button>`; }).join('');
  let body = '';
  if (tab === 'modules') {
    body = welderHtml(s) + `<h3>Модули прицепа</h3><h4>Слоты: ${used}/${C.slots} · класс «${C.name}» · еда готовая: ${s.meals}</h4>` + s.modules.map((m, i) => {
      const d = MODULES[m.id], building = m.build < 1;
      const next = d.price[m.level], lockedLvl3 = m.level === 2 && !s.techs.includes(MOD3_TECH);
      return `<div class="row">${sprite(`mod:${m.id}`, 64)}<div class="grow"><b>${d.name}</b> <i class="lv">ур.${m.level}${d.size > 1 ? ' · 2 слота' : ''}</i>
        <small>${building ? `Стройка ${(m.build * 100).toFixed(0)}% — нужен свободный рабочий` : d.desc[m.level - 1]}</small>${building ? bar(m.build * 100, 'ammo') : ''}</div>
        <div class="acts">${m.level < 3 && !building ? btn(`mup:${i}`, lockedLvl3 ? '🔒 ур.3: «Модули ур.3»' : `▲ ${priceText(next)}`, !lockedLvl3 && afford(s, next)) : ''}
        ${btn(`msell:${i}`, `Разобрать +${priceText(half(d.price[0]))}`, true, 'opt ghost')}</div></div>`;
    }).join('') + `<h3>Построить</h3><div class="opts">` + (Object.keys(MODULES) as ModuleId[]).map((id) => {
      const d = MODULES[id], locked = d.tech && !s.techs.includes(d.tech), fits = used + d.size <= C.slots;
      return `<button class="opt" data-act="mbuild:${id}" ${!locked && fits && afford(s, d.price[0]) ? '' : 'disabled'} title="${d.desc[0]}">${sprite(`mod:${id}`, 96)}${d.name}<b>${locked ? '🔒 ' + TECHS[d.tech!].name : fits ? priceText(d.price[0]) : 'нет места'}</b></button>`;
    }).join('') + `</div>`;
  } else if (tab === 'crew') {
    body = `<h4>Койки: ${s.crew.length}/${bedsTotal(s)}</h4>` + agents.map((a) => {
      const m = a.m;
      const skills = (Object.keys(SKILL) as Skill[]).map((k) => `<span>${SKILL[k]} <b>${m.skills[k].toFixed(1)}</b></span>`).join('');
      return `<div class="row">${sprite(portrait(m.role), 64)}<div class="grow"><b>${m.name}</b> <i class="lv">${ROLE[m.role]}${m.role === 'passenger' ? '' : ` · ур.${m.level}`}</i>
        <small class="act">${a.activity}</small>
        <div class="needs"><span>Здоровье</span>${bar(m.hp, 'hull')}<span>Сытость</span>${bar(100 - m.hunger, 'food')}<span>Бодрость</span>${bar(100 - m.fatigue, 'water')}<span>Мораль</span>${bar(m.morale, 'fuel')}<span>Опыт</span>${bar((m.xp / (40 * m.level)) * 100, 'ammo')}</div>
        <div class="skills">${skills}</div></div></div>`;
    }).join('');
  } else if (tab === 'skills') {
    const pips = (n: number, max: number) => `<span class="pips">${'●'.repeat(n)}${'○'.repeat(max - n)}</span>`;
    body = `<h3>Фура — уровень ${s.truckLevel}</h3>${bar((s.truckXp / truckNeed(s.truckLevel)) * 100, 'ammo')}<h4>Опыт ${Math.floor(s.truckXp)}/${truckNeed(s.truckLevel)} · очков: ${s.truckPts} · опыт за убийства, рейды, доставки, задания и километры</h4>` +
      Object.entries(TRUCK_SKILLS).map(([id, d]) => `<div class="row"><div class="grow"><b>${d.name}</b> ${pips(tr(s, id), d.max)}<small>${d.desc}</small></div>${btn(`skt:${id}`, '+', s.truckPts > 0 && tr(s, id) < d.max)}</div>`).join('') +
      `<h3>Экипаж</h3>` + s.crew.filter((m) => m.role !== 'passenger').map((m) => `<div class="row col"><div><b>${m.name}</b> <i class="lv">${ROLE[m.role]} · ур.${m.level} · очков: ${m.pts ?? 0}</i></div>` +
        perksFor(m.role).map(([id, d]) => `<div class="perk"><span class="grow">${d.name} ${pips(pk(m, id), d.max)}<small>${d.desc}</small></span>${btn(`skc:${m.id}|${id}`, '+', (m.pts ?? 0) > 0 && pk(m, id) < d.max)}</div>`).join('') + `</div>`).join('');
  } else if (tab === 'tune') {
    const slots: [string, string, string][] = [['front', KIND_NAME.front, s.loadout.front], ...s.loadout.turrets.map((t, k): [string, string, string] => [`turret${k}`, k === 0 ? 'Турель кабины' : `Турель на крыше ${k}`, t]),
      ['armor', KIND_NAME.armor, String(s.loadout.armor)], ['engine', KIND_NAME.engine, s.loadout.engine], ['wheels', KIND_NAME.wheels, s.loadout.wheels]];
    const owned = (kind: ModKind) => Object.entries(s.stash).filter(([k, n]) => n > 0 && k.startsWith('up:') && UPGRADES[k.slice(3)].kind === kind);
    body = `<h4>Улучшения и артефакты ★ ставятся в гнёзда узлов прямо в дороге (по ${SOCKETS} на узел). Артефакт подходит в любое гнездо. Снятое возвращается в трюм.</h4>` + slots.map(([slot, label, cur]) => {
      const kind = slotKind(slot), ins = s.tuning[slot] ?? [];
      if (cur === 'none') return '';
      const socks = Array.from({ length: SOCKETS }, (_, j) => { const id = ins[j]; if (!id) return `<div class="perk"><span class="grow" style="opacity:.55">○ пустое гнездо</span></div>`;
        const u = id.startsWith('art:') ? { ...ARTIFACTS[id.slice(4)], name: '★ ' + ARTIFACTS[id.slice(4)].name } : UPGRADES[id]; return `<div class="perk"><span class="grow"><b style="color:${RARITY[u.rarity].color}">◆ ${u.name}</b><small>${u.desc}</small></span>${btn(`unup:${slot}|${j}`, 'Снять', true, 'opt ghost')}</div>`; }).join('');
      const can = ins.length < SOCKETS ? owned(kind).map(([k, n]) => { const u = UPGRADES[k.slice(3)]; return btn(`upin:${slot}|${k.slice(3)}`, `+ ${u.name} (${u.desc}) ×${n}`); }).join('') + s.cargo.map((id, k) => btn(`artin:${slot}|${k}`, `+ ★ ${ARTIFACTS[id].name} (${ARTIFACTS[id].desc})`)).join('') : '';
      const parts = Object.entries(s.stash).filter(([k, n]) => n > 0 && k.startsWith(kind + ':')).map(([k]) => btn(`tequip:${kind}|${slot === kind ? 0 : +slot.slice(6)}|${k.split(':')[1]}`, `⇄ Заменить на «${modInfo(k).name}»`)).join('');
      return `<div class="row col"><div>${sprite(`${kind}:${cur}`, 56)}<b>${label}: ${modInfo(`${kind}:${cur}`).name}</b></div>${socks}${can || parts ? `<div class="acts">${can}${parts}</div>` : ''}</div>`;
    }).join('') + (Object.keys(s.stash).some((k) => k.startsWith('up:') && s.stash[k] > 0) || s.cargo.length ? '' : '<p>Улучшений в трюме нет. Их приносят рейды, обломки вражеских фур и брошенные конвои.</p>');
  } else if (tab === 'cargo') {
    const arts = s.cargo.map((id, k) => { const a = ARTIFACTS[id]; return `<div class="row"><div class="gem" style="--c:${RARITY[a.rarity].color}">◆</div><div class="grow"><b style="color:${RARITY[a.rarity].color}">${a.name}</b><small>${RARITY[a.rarity].name} артефакт · ${a.desc} · работает, только когда стоит в гнезде (вкладка «Тюнинг»)</small></div>${btn(`drop:art|${k}`, 'Выбросить', true, 'opt ghost')}</div>`; }).join('');
    const mods = Object.entries(s.stash).filter(([, n]) => n > 0).map(([key, n]) => `<div class="row">${sprite(key, 80)}<div class="grow"><b>${modInfo(key).name}</b><small>×${n} · установить: вкладка «Тюнинг»</small></div>${btn(`drop:mod|${key}`, 'Выбросить', true, 'opt ghost')}</div>`).join('');
    const fr = s.freight.map((f) => `<div class="row"><div class="gem" style="--c:#ffd27a">▣</div><div class="grow"><b>${f.name}</b><small>Контракт: ${f.units} мест → «${stationName(f.dest)}», оплата ${priceText(f.pay)}</small></div></div>`).join('');
    body = `<h4>Грузовой отсек: ${cargoUsed(s)}/${cargoCap(s)} · больше места — подвеска на станции, класс машины, склад, технология</h4>${fr}${arts}${mods}` + (arts || mods || fr ? '' : '<p>Пусто. Рейды на здания у дороги приносят модули и артефакты.</p>');
  } else {
    if (!hasLab(s)) body = `<p>Постройте <b>Лабораторию</b> во вкладке «Модули» — без неё исследования стоят.</p>`;
    const cur = s.research ? `<h4>Сейчас: ${TECHS[s.research.id].name}</h4>${bar((s.research.progress / TECHS[s.research.id].cost) * 100, 'water')}` : '<h4>Выберите технологию</h4>';
    body += cur + `<div class="opts">` + Object.entries(TECHS).filter(([id, t]) => !s.techs.includes(id) && (!t.req || s.techs.includes(t.req))).map(([id, t]) => { const lock = (t.lvl ?? 0) > s.truckLevel;
      return `<button class="opt wide ${s.research?.id === id ? 'on' : ''}" data-act="res:${id}" ${lock ? 'disabled' : ''}>${t.name}<small>${t.desc}</small><b>${lock ? `🔒 фура ур.${t.lvl}` : `${t.cost} оч.`}</b></button>`; }).join('') + `</div>` +
      `<h4>Изучено: ${s.techs.map((t) => TECHS[t].name).join(', ') || '—'}</h4>`;
  }
  return `<div class="tabs">${tabs}<button class="tab x" data-act="tclose">✕ Tab</button></div>${sprite(`tier:${s.truckClass}`, 380, 'hero')}${body}`;
}

/** Returns a toast message or null. Mutates state; caller rebuilds the 3D trailer when `rebuild` is set. */
/** Upgrades in the hold that have a free socket to go into: the tab shows the count. */
function tuneNew(s: GameState) {
  const free = (kind: ModKind) => kind === 'turret'
    ? s.loadout.turrets.reduce((a, t, k) => a + (t === 'none' ? 0 : SOCKETS - (s.tuning[`turret${k}`]?.length ?? 0)), 0)
    : SOCKETS - (s.tuning[kind]?.length ?? 0);
  const anyFree = (['front', 'turret', 'armor', 'engine', 'wheels'] as ModKind[]).some((k) => free(k) > 0);
  return Object.entries(s.stash).filter(([k, n]) => n > 0 && k.startsWith('up:') && free(UPGRADES[k.slice(3)].kind) > 0).reduce((a, [, n]) => a + n, 0) + (anyFree ? s.cargo.length : 0);
}

export function trailerAct(s: GameState, act: string, arg: string): { msg?: string; rebuild?: boolean; loadout?: boolean } {
  if (act === 'weld') {
    if (s.project) return { msg: 'Сварщик уже занят' };
    const cab = arg === 'cab', to = cab ? s.cab + 1 : s.truckClass + 1, k = cab ? CABS[to] : CLASSES[to];
    if (!k) return {};
    const key = `${cab ? 'cab' : 'frame'}:${to}`, plan = s.plans.includes(key), p = weldPrice(k.price);
    if (!plan && !afford(s, p)) return { msg: 'Не хватает лома или деталей' };
    if (plan) s.plans.splice(s.plans.indexOf(key), 1); else pay(s, p);
    s.project = { kind: cab ? 'cab' : 'frame', to, progress: 0 };
    return { msg: `🔧 Сварщик взялся: ${cab ? k.name : 'рама «' + k.name + '»'}` };
  }
  if (act === 'upin') {
    const [slot, id] = arg.split('|'), key = `up:${id}`, ins = (s.tuning[slot] ??= []);
    if (!(s.stash[key] > 0) || ins.length >= SOCKETS || UPGRADES[id].kind !== slotKind(slot)) return { msg: 'Нет свободного гнезда' };
    s.stash[key]--; ins.push(id);
    s.hull = Math.min(s.hull, maxHull(s));
    return { msg: `Установлено: ${UPGRADES[id].name}` };
  }
  if (act === 'unup') {
    const [slot, j] = arg.split('|'), id = s.tuning[slot]?.[+j];
    if (!id) return {};
    s.tuning[slot].splice(+j, 1);
    if (id.startsWith('art:')) s.cargo.push(id.slice(4)); else s.stash[`up:${id}`] = (s.stash[`up:${id}`] ?? 0) + 1;
    s.hull = Math.min(s.hull, maxHull(s));
    return { msg: `Снято в трюм: ${id.startsWith('art:') ? ARTIFACTS[id.slice(4)].name : UPGRADES[id].name}` };
  }
  if (act === 'artin') {
    const [slot, k] = arg.split('|'), id = s.cargo[+k], ins = (s.tuning[slot] ??= []);
    if (!id || ins.length >= SOCKETS) return { msg: 'Нет свободного гнезда' };
    s.cargo.splice(+k, 1); ins.push(`art:${id}`);
    return { msg: `★ ${ARTIFACTS[id].name} установлен: ${ARTIFACTS[id].desc}` };
  }
  if (act === 'tequip') { // swap a part from the hold on the road: only parts you carry, no shop
    const [kind, , id] = arg.split('|');
    if (!(s.stash[`${kind}:${id}`] > 0)) return { msg: 'Этой детали нет в трюме' };
    const r = stationAct(s, 0, 'equip', arg);
    return { msg: r.msg ?? `Установлено: ${modInfo(`${kind}:${id}`).name}`, loadout: true };
  }
  if (act === 'drop') {
    const [kind, key] = arg.split('|');
    if (kind === 'art') s.cargo.splice(+key, 1); else if (s.stash[key] > 0) s.stash[key]--;
    return { msg: 'Выброшено' };
  }
  if (act === 'mbuild') {
    const id = arg as ModuleId, d = MODULES[id];
    if (usedSlots(s) + d.size > CLASSES[s.truckClass].slots || !afford(s, d.price[0])) return { msg: 'Не хватает места или ресурсов' };
    pay(s, d.price[0]);
    s.modules.push({ id, level: 1, build: 0 });
    return { msg: `Стройка: ${d.name}. Экипаж возьмётся, когда освободится`, rebuild: true };
  }
  const m = s.modules[+arg];
  if (!m) return {};
  if (act === 'mup') {
    const p = MODULES[m.id].price[m.level];
    if (!afford(s, p)) return { msg: 'Не хватает ресурсов' };
    pay(s, p); m.level++; m.build = 0;
    return { msg: `Улучшение: ${MODULES[m.id].name} → ур.${m.level}`, rebuild: true };
  }
  if (act === 'msell') {
    const r = half(MODULES[m.id].price[0]);
    s.scrap += r.scrap; s.parts += r.parts;
    s.modules.splice(+arg, 1);
    return { msg: `Разобрано: +${priceText(r)}`, rebuild: true };
  }
  return {};
}

// ---------- station ----------
interface Recruit { role: Exclude<Role, 'passenger'>; price: number; key: string }
const hired = new Set<string>();
function recruits(i: number): Recruit[] {
  const roles: Recruit['role'][] = ['gunner', 'sniper', 'mechanic', 'medic', 'scientist'];
  return [0, 1].map((k) => ({ role: roles[(i * 3 + k * 2 + 1) % 5], price: 60 + i * 20 + k * 15, key: `${i}:${k}` })).filter((r) => !hired.has(r.key));
}

export function stationHtml(s: GameState, i: number, tab: string, note: string, bay = false) {
  const c = caps(s), C = CLASSES[s.truckClass];
  const tabs = ['supply:Снабжение', 'freight:Грузы', 'garage:Гараж', 'class:Класс машины', 'quests:Задания', 'recruit:Вербовка', 'sell:Продажа'].map((x) => { const [k, l] = x.split(':'); return `<button class="tab ${tab === k ? 'on' : ''}" data-act="stab:${k}">${l}</button>`; }).join('');
  let body = '';
  if (tab === 'supply') {
    const fuelC = Math.ceil((c.fuel - s.fuel) / 2), rep = Math.ceil((maxHull(s) - s.hull) / 3);
    const svc = (act: string, icon: string, label: string, cost: number, ok: boolean) => `<button class="svc" data-act="buy:${act}" ${ok && s.scrap >= cost ? '' : 'disabled'}>${sprite(icon, 64)}${label}<b>${cost} лома</b></button>`;
    body = `<div class="svcs">${svc('fuel', 'fuel', 'Залить бак', fuelC, fuelC > 0)}${svc('food', 'food', '+30 еды', 8, s.food < c.food)}${svc('water', 'water', '+30 воды', 6, s.water < c.water)}${svc('ammo', 'ammo', '+150 патронов', 15, s.ammo < c.ammo)}${svc('repair', 'hull', 'Ремонт корпуса', rep, rep > 0)}
      <button class="svc" data-act="buy:parts" ${s.scrap >= 40 ? '' : 'disabled'}>${sprite('parts', 64)}+1 деталь<b>40 лома</b></button></div>`;
  } else if (tab === 'freight') {
    const free = cargoCap(s) - cargoUsed(s), next = HOLD[s.holdLvl + 1];
    body = `<h4>Грузовой отсек: ${cargoUsed(s)}/${cargoCap(s)} мест · подвеска «${HOLD[s.holdLvl].name}»</h4>` +
      (next ? `<div class="row"><div class="grow"><b>Улучшить: ${next.name}</b><small>+${next.bonus - HOLD[s.holdLvl].bonus} мест в трюме</small></div>${btn('hold:1', priceText(next.price), afford(s, next.price))}</div>` : '<p>Подвеска на максимуме.</p>') +
      `<h3>Везём</h3>` + (s.freight.length ? s.freight.map((f) => `<div class="row"><div class="grow"><b>${f.name}</b><small>${f.units} мест · в «${stationName(f.dest)}» · оплата ${priceText(f.pay)}</small></div></div>`).join('') : '<p>Ничего.</p>') +
      `<h3>Контракты на перевозку</h3>` + contracts(i, s.takenFreight).map((f, k) => `<div class="row"><div class="grow"><b>${f.name}</b><small>${f.units} мест · доставить в «${stationName(f.dest)}» (${f.dest - i} ст.) · оплата при доставке</small></div>${btn(`load:${k}`, free >= f.units ? `Взять · заплатят ${priceText(f.pay)}` : 'Нет места', free >= f.units)}</div>`).join('');
  } else if ((tab === 'garage' || tab === 'class') && !bay) {
    body = `<div class="row"><div class="grow"><b>🔧 Монтаж — только в боксе гаража</b><small>Выйди из меню, заедь в длинный навес с краном слева от дороги, остановись под краном и нажми E. Экипаж выйдет и смонтирует узел на твоих глазах.</small></div></div>`;
  } else if (tab === 'garage') {
    const sock = (label: string, kind: ModKind, slot: number, cur: string) => `<h4>${label}</h4><div class="opts">` + Object.entries(MOD_TABLE[kind]).map(([id, info]) => {
      const key = `${kind}:${id}`, owned = s.stash[key] ?? 0, locked = info.tech && !s.techs.includes(info.tech), on = id === cur;
      const tag = on ? 'установлено' : id === 'none' ? 'снять' : owned ? `на складе: ${owned}` : locked ? `🔒 ${TECHS[info.tech!].name}` : priceText(info.price);
      return `<button class="opt ${on ? 'on' : ''}" data-act="equip:${kind}|${slot}|${id}" ${on || (!owned && id !== 'none' && (locked || !afford(s, info.price))) ? 'disabled' : ''}>${id === 'none' ? '<div style="height:64px;display:grid;place-items:center">—</div>' : sprite(key, 112)}${info.name}<b>${tag}</b></button>`;
    }).join('') + `</div>`;
    body = sock(KIND_NAME.front, 'front', 0, s.loadout.front) +
      s.loadout.turrets.map((t, k) => sock(k === 0 ? 'Турель кабины' : `Турель на крыше ${k}`, 'turret', k, t)).join('') +
      sock(KIND_NAME.armor, 'armor', 0, String(s.loadout.armor)) + sock(KIND_NAME.wheels, 'wheels', 0, s.loadout.wheels) + sock(KIND_NAME.engine, 'engine', 0, s.loadout.engine);
  } else if (tab === 'class') {
    body = `<div class="opts">` + CLASSES.map((k, n) => {
      const locked = s.project?.kind === 'frame', cur = n === s.truckClass, next = n === s.truckClass + 1;
      return `<button class="opt wide ${cur ? 'on' : ''}" data-act="cls:${n}" ${next && !locked && afford(s, k.price) ? '' : 'disabled'}>${sprite(`tier:${n}`, 240)}<span><b style="font-size:15px">${k.name}</b></span>
        <small>${k.slots} слотов модулей · ${k.roof + 1} турели · корпус +${k.hull} · расход ×${k.fuel}</small><b>${cur ? 'ваш класс' : n < s.truckClass ? 'пройдено' : locked ? 'сварщик уже варит' : `купить сразу · ${priceText(k.price)}`}</b></button>`;
    }).join('') + `</div><h3>Броня кабины</h3><div class="opts">` + CABS.map((k, n) => { const cur = n === s.cab, next = n === s.cab + 1, busy = s.project?.kind === 'cab';
      return `<button class="opt wide ${cur ? 'on' : ''}" data-act="cabbuy:${n}" ${next && !busy && afford(s, k.price) ? '' : 'disabled'}><span><b>${k.name}</b></span><small>корпус +${k.hull}</small><b>${cur ? 'стоит сейчас' : n < s.cab ? 'пройдено' : busy ? 'сварщик уже варит' : `купить сразу · ${priceText(k.price)}`}</b></button>`; }).join('') +
      `</div><p>Сейчас: ${C.name}, ${CABS[s.cab].name.toLowerCase()}. Здесь — сразу за полную цену; сварщик в дороге сделает то же за 70% (прицеп → «Модули»).</p>`;
  } else if (tab === 'quests') {
    const prog = (q: Quest) => (q.kind === 'hunt' || q.kind === 'mutant' || q.kind === 'bounty' ? `${q.progress}/${q.target}` : `Цель: «${stationName(q.dest!)}»`);
    body = `<h4>Взято: ${s.quests.length}/3</h4>` + s.quests.map((q) => `<div class="row"><div class="grow"><b>${q.title}</b><small>${prog(q)} · награда ${priceText(q.reward)}</small></div></div>`).join('') +
      `<h3>Доска объявлений</h3><div class="board">` + offers(i).map((q, k) => { const [dn, dc] = DANGER[q.kind], taken = s.quests.some((x) => x.title === q.title);
        return `<div class="note-card" style="--r:${(k % 2 ? 1 : -1) * (1 + k)}deg"><i class="pin"></i><b>${q.title}</b><span>Опасность: <em style="color:${dc}">${dn}</em></span><span>Награда: ${priceText(q.reward)} · +30 опыта фуры${q.kind === 'rescue' ? ' · новый механик' : ''}</span>${btn(`quest:${k}`, taken ? 'Взято' : 'Принять контракт', !taken)}</div>`; }).join('') + `</div>`;
  } else if (tab === 'recruit') {
    const free = bedsTotal(s) - s.crew.length;
    body = `<h4>Свободных коек: ${free}</h4>` + recruits(i).map((r, k) => `<div class="row">${sprite(r.role, 64)}<div class="grow"><b>${ROLE[r.role]}</b><small>${{ gunner: 'Метко стреляет, быстрее перезаряжает', mechanic: 'Чинит, штампует патроны, минирует стоянку, ускоряет дрон', sniper: 'Выстрел раз в 10 с, урон ×5; в рейде занимает позицию', medic: 'Лечит и готовит', scientist: 'Двигает исследования в лаборатории' }[r.role]}</small></div>${btn(`hire:${k}`, `Нанять · ${r.price} лома`, free > 0 && s.scrap >= r.price)}</div>`).join('') +
      (free <= 0 ? '<p>Нет мест: стройте или улучшайте жилой отсек.</p>' : '');
  } else {
    const items = Object.entries(s.stash).filter(([, n]) => n > 0);
    body = s.cargo.map((id, k) => { const a = ARTIFACTS[id], r = ART_PRICE[a.rarity]; return `<div class="row"><div class="gem" style="--c:${RARITY[a.rarity].color}">◆</div><div class="grow"><b style="color:${RARITY[a.rarity].color}">${a.name}</b><small>${a.desc}</small></div>${btn(`sellart:${k}`, `Продать +${priceText(r)}`)}</div>`; }).join('') + (items.length ? items.map(([key, n]) => { const info = modInfo(key), r = half(info.price); return `<div class="row">${sprite(key, 96)}<div class="grow"><b>${info.name}</b><small>на складе: ${n}</small></div>${btn(`sell:${key}`, `Продать +${priceText(r)}`)}</div>`; }).join('')
      : (s.cargo.length ? '' : '<p>Грузовой отсек пуст. Снятые в гараже модули и находки из рейдов можно продать здесь.</p>'));
  }
  return `<div class="panel"><header>${sprite('station', 120, 'hero')}<div><h2>${stationName(i)}</h2><p>Лом: <b>${Math.floor(s.scrap)}</b> · Детали: <b>${s.parts}</b> · Корпус ${Math.ceil(s.hull)}/${maxHull(s)}</p><p class="note">${note}</p></div></header>
    <div class="tabs">${tabs}</div>${body}<button class="go" data-act="leave">В путь ▸</button></div>`;
}

export function stationAct(s: GameState, i: number, act: string, arg: string): { msg?: string; rebuild?: 'loadout' | 'class' | 'crew' } {
  const c = caps(s);
  if (act === 'buy') {
    const spend = (n: number) => { if (s.scrap < n) return false; s.scrap -= n; return true; };
    if (arg === 'fuel' && spend(Math.ceil((c.fuel - s.fuel) / 2))) s.fuel = c.fuel;
    if (arg === 'food' && spend(8)) s.food = Math.min(c.food, s.food + 30);
    if (arg === 'water' && spend(6)) s.water = Math.min(c.water, s.water + 30);
    if (arg === 'ammo' && spend(15)) s.ammo = Math.min(c.ammo, s.ammo + 150);
    if (arg === 'repair' && spend(Math.ceil((maxHull(s) - s.hull) / 3))) s.hull = maxHull(s);
    if (arg === 'parts' && spend(40)) s.parts++;
    return {};
  }
  if (act === 'equip') {
    const [kind, slotS, id] = arg.split('|') as [ModKind, string, string], slot = +slotS;
    const l = s.loadout as unknown as Record<string, unknown>;
    const cur = kind === 'turret' ? s.loadout.turrets[slot] : String(l[kind]);
    if (cur === id) return {};
    const key = `${kind}:${id}`;
    if (id !== 'none') {
      if ((s.stash[key] ?? 0) > 0) s.stash[key]--;
      else {
        const info = modInfo(key);
        if (info.tech && !s.techs.includes(info.tech)) return { msg: 'Нужна технология' };
        if (!afford(s, info.price)) return { msg: 'Не хватает ресурсов' };
        pay(s, info.price);
      }
    }
    if (cur !== 'none') s.stash[`${kind}:${cur}`] = (s.stash[`${kind}:${cur}`] ?? 0) + 1;
    if (kind === 'turret') s.loadout.turrets[slot] = id as never;
    else l[kind] = kind === 'armor' ? +id : id;
    s.hull = Math.min(s.hull, maxHull(s));
    return { rebuild: 'loadout' };
  }
  if (act === 'sell') {
    if (!(s.stash[arg] > 0)) return {};
    const r = half(modInfo(arg).price);
    s.stash[arg]--; s.scrap += r.scrap; s.parts += r.parts;
    return { msg: `Продано: +${priceText(r)}` };
  }
  if (act === 'hold') {
    const next = HOLD[s.holdLvl + 1];
    if (!next || !afford(s, next.price)) return {};
    pay(s, next.price); s.holdLvl++;
    return { msg: `Установлено: ${next.name}` };
  }
  if (act === 'load') {
    const f = contracts(i, s.takenFreight)[+arg];
    if (!f || cargoCap(s) - cargoUsed(s) < f.units) return { msg: 'Не хватает места в трюме' };
    s.freight.push(f); s.takenFreight.push(f.key);
    return { msg: `Загружено: ${f.name} → «${stationName(f.dest)}»` };
  }
  if (act === 'sellart') {
    const id = s.cargo[+arg];
    if (!id) return {};
    const r = ART_PRICE[ARTIFACTS[id].rarity];
    s.cargo.splice(+arg, 1); s.scrap += r.scrap; s.parts += r.parts;
    s.hull = Math.min(s.hull, maxHull(s));
    return { msg: `Продано: +${priceText(r)}` };
  }
  if (act === 'cls') {
    const n = +arg, k = CLASSES[n];
    if (n !== s.truckClass + 1 || !afford(s, k.price) || s.project?.kind === 'frame') return {};
    pay(s, k.price); applyUpgrade(s, 'frame', n);
    return { msg: `Новая рама: ${k.name}!`, rebuild: 'class' };
  }
  if (act === 'cabbuy') {
    const n = +arg, k = CABS[n];
    if (n !== s.cab + 1 || !afford(s, k.price) || s.project?.kind === 'cab') return {};
    pay(s, k.price); applyUpgrade(s, 'cab', n);
    return { msg: `Кабина: ${k.name}!`, rebuild: 'class' };
  }
  if (act === 'quest') { const err = accept(s, offers(i)[+arg]); return { msg: err ?? 'Задание принято', rebuild: err ? undefined : 'crew' }; }
  if (act === 'hire') {
    const r = recruits(i)[+arg];
    if (!r || s.scrap < r.price || bedsTotal(s) <= s.crew.length) return { msg: 'Нет коек или лома' };
    s.scrap -= r.price; hired.add(r.key);
    const m = makeCrew(s, r.role);
    s.crew.push(m);
    return { msg: `${m.name} (${ROLE[r.role]}) в команде!`, rebuild: 'crew' };
  }
  return {};
}

/** Research choice (trailer menu). */
export function chooseResearch(s: GameState, id: string) {
  if (s.research?.id === id) return;
  s.research = { id, progress: 0 };
}
