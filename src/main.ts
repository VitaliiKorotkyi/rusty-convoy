import * as THREE from 'three';
import { createRenderer } from './engine/renderer';
import { startLoop, damp, clamp, slowmo } from './engine/loop';
import { input } from './engine/input';
import { FX } from './engine/particles';
import { World, type RoadEvent } from './world/world';
import { roadX, altX, terrainHeight, bindForks, forkAt, forkOptions } from './world/terrain';
import { Truck } from './truck/truck';
import { MountScene } from './truck/mount';
import type { Look } from './crew/figure';
import { Crew } from './crew/crew';
import { Combat, type Enemy } from './combat/combat';
import { KINDS } from './combat/enemies';
import { Hud } from './ui/hud';
import { sprite } from './ui/sprites';
import { card, type Card } from './game/choices';
import { LM_NAME, search } from './game/landmarks';
import { trailerHtml, trailerAct, stationHtml, stationAct, chooseResearch } from './ui/menus';
import { sfx } from './audio/sfx';
import { CABS, CLASSES, ENGINES, GARAGE_X, FRONTS, REGIONS, STATION_SIDE, WHEELS, nearestStationZ, nextStationZ, stationIndex, up } from './game/catalog';
import { TECHS } from './game/modules';
import { applyUpgrade, caps, load, makeCrew, newState, save, usedSlots, wipe, type GameState } from './game/state';
import { arrive, bedsTotal, onKill } from './game/quests';
import { artFx } from './game/loot';
import { Raid } from './game/raid';
import { deliver } from './game/freight';
import { truckXp, spend } from './game/skills';
import { cargoCap, cargoUsed } from './game/loot';
import { SITES, findPlan, rollLoot, type Drop } from './game/loot';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1400);
const gfx = createRenderer(camera, scene);
const fx = new FX(scene);
const world = new World(scene);

const saved = load();
const state: GameState = saved ?? newState();
bindForks(state.forks);
const truck = new Truck();
const mount = new MountScene(scene, truck, fx);
scene.add(truck.root);
/** Rebuild the rig's shape: trailer length follows installed modules, frame and cab kits follow their levels. */
function rebuildRig(placed = true) {
  truck.setClass(state.truckClass, usedSlots(state)); truck.setModules(state.modules); truck.applyLoadout(state.loadout); truck.setCab(state.cab);
  if (placed) truck.place(truck.pos.x, truck.pos.z, truck.yaw);
}
rebuildRig(false);
truck.place(roadX(state.dist), state.dist, 0);
const crew = new Crew(truck, state);
const combat = new Combat(scene, fx, truck, crew, state);
const hud = new Hud();
const raid = new Raid(scene, truck, crew, combat, state);
raid.onToast = (m) => hud.toast(m);
raid.onDone = (e) => { world.markDone(e); save(state); };
raid.onLoot = (title, drops) => { rigXp(40); hud.loot(title, drops); if (drops.some((d) => d.rarity >= 2)) sfx.chime(); if (drops.some((d) => d.rarity === 3)) setTimeout(() => sfx.chime(), 350); };

const chime = (m: string) => { hud.toast(m); if (/^[★🔧🧪✔]/u.test(m)) sfx.chime(); if (m.startsWith('☠') || m.startsWith('✘')) sfx.chime(false); };
crew.onToast = chime;
crew.onSparks = (p, big) => { fx.sparks(p, big ? 12 : 3, big ? 7 : 3); if (big) fx.muzzle(p); }; // welding outside flashes like an arc
crew.onModuleDone = () => { rebuildRig(); crew.replan(); };
crew.onProjectDone = (kind, to) => { applyUpgrade(state, kind, to); rebuildRig(); crew.replan(); save(state); sfx.chime(); fx.explosion(truck.spine(kind === 'cab' ? 0 : 0.6), 0.25); chime(`🔧 Сварщик закончил: ${kind === 'cab' ? CABS[to].name : 'рама «' + CLASSES[to].name + '»'}!`); };
combat.onToast = (m) => hud.toast(m);
/** Rig XP: kills, raids, deliveries, quests and kilometres all feed the same bar. */
const rigXp = (n: number) => { const up = truckXp(state, n); if (up) { chime(up); sfx.chime(); } };
combat.onKill = (k) => {
  nitro = Math.min(100, nitro + 12); streak++; streakT = 4;
  // streak bonus capped at ×10: a 40-kill raid streak must not flood the economy
  if (streak >= 3) { const bonus = Math.min(streak, 10) * 2; state.scrap += bonus; banner(`×${streak} <small>СЕРИЯ · +${bonus} лома</small>`, streak >= 6 ? 'hot' : ''); }
  if (streak === 6 || streak === 10) slowmo(0.3, 0.8);
  if (k === 'rig') slowmo(0.2, 1.4);
  rigXp(Math.max(1, Math.round(KINDS[k].loot / 3))); for (const m of onKill(state, k, KINDS[k].mutant)) { chime(m); rigXp(30); } };

const CAMS = ['Погоня', 'Тактика', 'Рентген прицепа'] as const;
let camMode = 0, zoom = 1, orbit = 0, camYaw = 0, t = 0;
let mode: 'title' | 'drive' | 'station' | 'over' | 'choice' | 'mount' = 'title';
let inBay = false; // docked under the garage crane: only there parts get mounted
let stalled = 0, fpsN = 0, fpsT = 0, fps = 0, dockedAt = -1, wasAlert = false;
let trailerOpen = false, trailerTab = 'modules', trailerSig = '';
let stationTab = 'supply', stationNote = '';
let salvage: { e: RoadEvent; t: number } | null = null;
/** Dead enemy rig waiting to be stripped; the crew takes 6 s (4 with a mechanic aboard). */
let wreck: { e: Enemy; t: number; on: boolean } | null = null;
combat.onBoss = (name) => banner(`☠ ${name.toUpperCase()} <small>вражеская фура вышла на охоту</small>`, 'boss');
combat.onWreck = (e) => { wreck = { e, t: 0, on: false }; rigXp(60); };
const $ = (id: string) => document.getElementById(id)!;

// ---------- screens ----------
function title() {
  hud.screen(`<div class="title">${sprite('title', Math.min(900, innerWidth * 0.8))}
    <h1>РЖАВЫЙ КОНВОЙ</h1><p>Преврати ржавый тягач в крепость на колёсах. Экипаж сам встаёт к турелям, штампует патроны, готовит и чинит —<br>твоя задача вести, строить модули, исследовать и выбирать дорогу.</p>
    <button class="big" id="new">Новый рейс</button>${saved ? '<button class="big" id="cont">Продолжить</button>' : ''}</div>`);
  $('new').onclick = () => { if (saved) { wipe(); location.reload(); } else start(); };
  document.getElementById('cont')?.addEventListener('click', start);
}
function start() { hud.screen(''); mode = 'drive'; hud.toast('Держи курс на станцию. Tab — заглянуть в прицеп.'); }
title();

function gameOver(why: string) {
  if (mode === 'over') return;
  mode = 'over';
  fx.explosion(truck.pos.clone().setY(2), 2);
  sfx.explosion(0, 2);
  wipe();
  setTrailer(false);
  hud.screen(`<div class="title"><h1>КОНВОЙ ПАЛ</h1><p>${why}</p><p>Пройдено ${(state.dist / 1000).toFixed(2)} км · врагов уничтожено: ${state.kills} · класс: ${CLASSES[state.truckClass].name}</p>
    <button class="big" id="again">Ещё рейс</button></div>`);
  $('again').onclick = () => location.reload();
}

// ---------- trailer menu ----------
function setTrailer(on: boolean) {
  trailerOpen = on;
  $('side').classList.toggle('on', on);
  truck.setXray(on || camMode === 2);
  trailerSig = '';
}
function drawTrailer() {
  if (!trailerOpen) return;
  const html = trailerHtml(state, crew.agents, trailerTab);
  if (html !== trailerSig) { $('side').innerHTML = html; trailerSig = html; }
}
$('side').addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el) return;
  sfx.click();
  const [act, ...rest] = el.dataset.act!.split(':'), arg = rest.join(':');
  if (act === 'ttab') trailerTab = arg;
  else if (act === 'tclose') setTrailer(false);
  else if (act === 'res') chooseResearch(state, arg);
  else if (act === 'skt' || act === 'skc') {
    const [a, b] = arg.split('|'), err = act === 'skt' ? spend(state, 'truck', a) : spend(state, 'crew', b, +a);
    if (err) hud.toast(err); else { sfx.chime(); save(state); }
  }
  else {
    const r = trailerAct(state, act, arg);
    if (r.msg) hud.toast(r.msg);
    if (r.rebuild) { rebuildRig(); crew.replan(); save(state); }
    if (r.loadout) { truck.applyLoadout(state.loadout); crew.replan(); save(state); }
    else if (act === 'upin' || act === 'unup' || act === 'artin' || act === 'weld') save(state);
  }
  trailerSig = '';
  drawTrailer();
});
hud.onCrewClick = () => { setTrailer(true); trailerTab = 'crew'; };

// ---------- station ----------
function openStation(bay = false) {
  mode = 'station'; inBay = bay;
  truck.speed = 0;
  combat.clear();
  dockedAt = nearestStationZ(truck.pos.z);
  const i = stationIndex(truck.pos.z), msgs = [...deliver(state, i), ...arrive(state, i)];
  rigXp(30 * msgs.filter((m) => m.startsWith('✔')).length);
  crew.sync();
  stationNote = msgs.join('<br>') || 'Безопасная зона. Торгуй, чинись, бери задания.';
  stationTab = bay ? 'garage' : 'supply';
  for (const m of crew.agents) m.m.morale = Math.min(100, m.m.morale + 10);
  save(state);
  drawStation();
}
function drawStation() { $('station').innerHTML = stationHtml(state, stationIndex(truck.pos.z), stationTab, stationNote, inBay); $('station').classList.add('on'); }
$('station').addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el) return;
  sfx.click();
  const [act, ...rest] = el.dataset.act!.split(':'), arg = rest.join(':');
  if (act === 'leave') { $('station').classList.remove('on'); mode = 'drive'; save(state); return; }
  if (act === 'stab') stationTab = arg;
  else {
    const r = stationAct(state, stationIndex(truck.pos.z), act, arg);
    if (r.msg) stationNote = r.msg;
    if ((act === 'equip' || act === 'cls' || act === 'cabbuy') && r.rebuild) { // the crew mounts it on camera, the part appears when the crane sets it down
      const [k, slot] = arg.split('|'), what = act === 'cls' ? 'frame' : act === 'cabbuy' ? 'cab' : k === 'turret' ? `turret:${slot}` : k;
      const looks = [...state.crew].filter((c) => c.role !== 'passenger').sort((a, b) => +(b.role === 'mechanic') - +(a.role === 'mechanic')).map((c) => c.role as Look);
      $('station').classList.remove('on'); mode = 'mount';
      mount.start(what, looks, () => { rebuildRig(); sfx.chime(); }, () => { mode = 'station'; crew.replan(); save(state); drawStation(); });
      return;
    }
    if (r.rebuild === 'class') { rebuildRig(); sfx.chime(); }
    if (r.rebuild === 'class' || r.rebuild === 'loadout') { truck.applyLoadout(state.loadout); crew.replan(); }
    if (r.rebuild === 'crew') crew.sync();
    if (act === 'quest' && state.quests.some((q) => q.kind === 'bounty')) combat.rigNext = Math.min(combat.rigNext, state.dist + 700); // the gang boss comes looking for you
    save(state);
  }
  drawStation();
});

// ---------- choice cards (sheet 9 encounters) ----------
let choice: { e: RoadEvent; c: Card } | null = null;
let stormT = 0;
function recruit(): string {
  if (Math.random() < 0.15) { combat.trap(); return 'Это ловушка! Рейдеры!'; }
  if (state.crew.length >= bedsTotal(state)) { state.scrap += 25; state.water = Math.max(0, state.water - 5); return 'Коек нет — выживший отдал 25 лома за воду'; }
  const roles = ['gunner', 'sniper', 'mechanic', 'medic', 'scientist'] as const;
  const m = makeCrew(state, roles[(Math.random() * 5) | 0]);
  state.crew.push(m); crew.sync(); return `✔ ${m.name} присоединяется к экипажу`;
}
function openChoice(e: RoadEvent) {
  e.triggered = true;
  const c = card(e.kind, {
    s: state, region: world.region, recruit,
    ambush: () => combat.ambush(e.x, e.z),
    clear: () => { if (e.kind !== 'convoy') e.obj.visible = false; },
    storm: (sec) => { stormT = sec; },
  });
  if (!c) return;
  choice = { e, c }; mode = 'choice'; sfx.alarm();
  $('choice').innerHTML = `<div class="panel ev">${sprite(c.art, 320)}<div class="grow"><h2>${c.title}</h2><p>${c.text}</p>` +
    c.opts.map((o, i) => `<button class="opt wide" data-act="ch:${i}" ${o.ok ? '' : 'disabled'}><b>${i + 1}. ${o.label}</b><small>${o.hint}</small></button>`).join('') + `</div></div>`;
  $('choice').classList.add('on');
}
function pick(i: number) {
  if (!choice) return;
  const { e, c } = choice, o = c.opts[i];
  if (!o?.ok) return;
  const msg = o.run();
  if (!(e.kind === 'ambush' && i === 0)) world.markDone(e); // ramming is finished by the barricade hit
  choice = null; mode = 'drive'; $('choice').classList.remove('on');
  chime(msg); save(state);
}
$('choice').addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (el?.dataset.act?.startsWith('ch:')) pick(+el.dataset.act.slice(3));
});

// ---------- road events ----------
function handleEvents(dt: number) {
  const p = truck.pos, slow = Math.abs(truck.speed) < 3;
  if (raid.active) return raid.update(dt, t, world.region);
  let prompt = '';
  if (wreck) {
    const w = wreck, d = w.e.pos.distanceTo(p), need = crew.mechanicAboard ? 4 : 6;
    if (d > 200) { wreck = null; hud.toast('Обломки остались позади'); }
    else if (d < 22) {
      if (w.on && !slow) { w.on = false; w.t = 0; hud.toast('Разбор прерван'); }
      else if (w.on && (w.t += dt) >= need) {
        wreck = null; combat.removeWreck(w.e.mesh);
        const drops = rollLoot(state, 'military', 1.6 + state.dist / 10000);
        state.parts += 4; state.scrap += 80;
        drops.unshift({ rarity: 1, text: '+80 лома, +4 детали' } satisfies Drop);
        if (Math.random() < 0.4) { const p = findPlan(state); if (p) drops.unshift(p); } // war rigs carry their builders' drawings
        raid.onLoot(`Обломки фуры «${w.e.name}»`, drops); save(state);
      } else if (w.on) prompt = `Экипаж разбирает фуру… ${Math.ceil(need - w.t)}`;
      else { prompt = slow ? `E — разобрать фуру «${w.e.name}» (${need} с)` : 'Остановись у обломков фуры'; if (slow && input.hit('KeyE')) w.on = true; }
    }
  }
  for (const e of world.events) {
    if (e.done) continue;
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    if (e.kind === 'ambush') {
      if (!e.triggered && d < 95) { openChoice(e); return ''; }
      if (d < 4.5) { // smash through the barricade
        const ram = FRONTS[state.loadout.front].ram * (1 + 0.2 * (state.truckSkills.ram ?? 0) + up(state.tuning, 'front', 'ram'));
        state.hull = Math.max(0, state.hull - Math.max(2, 16 - ram * 6));
        truck.speed *= ram >= 2.4 ? 0.8 : 0.4;
        fx.explosion(new THREE.Vector3(e.x, 1, e.z), 0.7); fx.trauma = 1;
        sfx.explosion(0, 0.7); sfx.hit();
        e.obj.visible = false;
        world.markDone(e);
      }
    } else if (e.kind === 'raid') {
      if (d < 42) {
        prompt = slow ? `E — рейд: ${SITES[e.site!].name} (двое уходят, остальные держат оборону)` : `${SITES[e.site!].name} — остановись для рейда`;
        if (slow && input.hit('KeyE')) raid.start(e);
      }
    } else if (e.kind === 'nest') {
      if (d < 110) { combat.nest(e.x, e.z); world.markDone(e); hud.toast('☢ Гнездо мутантов у дороги!'); sfx.creature('spitter', 40); }
    } else if (e.kind === 'landmark') {
      if (d < 34) {
        const name = LM_NAME[e.lm!];
        prompt = slow ? `E — обыскать: ${name}` : `${name} — остановись, чтобы обыскать`;
        if (slow && input.hit('KeyE')) {
          const r = search(state, e.lm!);
          world.markDone(e); chime('✔ ' + r.msg); rigXp(15);
          if (r.threat === 'nest') { combat.nest(e.x, e.z); hud.toast('Из вагонов полезли мутанты!'); }
          if (r.threat === 'raiders') { combat.trap(); hud.toast('Рейдеры! Закусочная была приманкой'); }
          save(state);
        }
      }
    } else if (e.kind === 'hitch' || e.kind === 'convoy' || e.kind === 'storm') {
      if (e.kind === 'convoy' && d < 160 && Math.random() < dt * 10) fx.smoke(e.obj.localToWorld((e.obj.userData.smoke as THREE.Vector3).clone()), 0.5, 1);
      if (!e.triggered && d < (e.kind === 'storm' ? 70 : 45)) { openChoice(e); return ''; }
    } else if (d < 14) {
      if (e.kind === 'cache') {
        if (salvage?.e === e) {
          if (!slow) { salvage = null; hud.toast('Разбор прерван'); }
          else if ((salvage.t += dt) >= 3) { lootCache(e); salvage = null; }
          else prompt = `Разбираем тайник… ${Math.ceil(3 - salvage.t)}`;
        } else {
          prompt = slow ? 'E — разобрать тайник (3 c)' : 'Остановись у тайника';
          if (slow && input.hit('KeyE')) salvage = { e, t: 0 };
        }
      }
    }
  }
  return prompt;
}
function lootCache(e: RoadEvent) {
  world.markDone(e);
  const mult = REGIONS[world.region].loot, scrap = Math.round((20 + Math.random() * 30) * mult);
  state.scrap += scrap;
  let msg = `Тайник: +${scrap} лома`;
  if (Math.random() < 0.45 * mult) { const n = 1 + (Math.random() < 0.3 ? 1 : 0); state.parts += n; msg += `, +${n} дет.`; }
  if (Math.random() < 0.2) {
    const open = Object.entries(TECHS).filter(([id, tt]) => !state.techs.includes(id) && (!tt.req || state.techs.includes(tt.req)));
    if (open.length) { const [id, tt] = open[(Math.random() * open.length) | 0]; state.techs.push(id); if (state.research?.id === id) state.research = null; msg += `, чертёж «${tt.name}»!`; }
  }
  if (Math.random() < 0.3) { state.ammo = Math.min(caps(state).ammo, state.ammo + 80); msg += ', +80 патр.'; }
  chime('✔ ' + msg);
}

function handleFork() {
  const f = forkAt(truck.pos.z);
  if (!f || f.t < 0.3 || f.t > 0.5 || state.forks[f.n] !== undefined) return;
  const main = Math.abs(truck.pos.x - roadX(truck.pos.z)), alt = Math.abs(truck.pos.x - (altX(truck.pos.z) ?? 1e9));
  state.forks[f.n] = alt < main ? -1 : 1;
  world.rebuildFrom(truck.pos.z);
  hud.toast(`Курс: ${REGIONS[forkOptions(f.n)[state.forks[f.n] === 1 ? 0 : 1]].name}`);
  save(state);
}

// ---------- simulation ----------
const ctl = { throttle: 0, steer: 0, brake: false, nitro: false };
let nitro = 100, streak = 0, streakT = 0; // nitro tank refills with kills; streak resets after 4 s without one
const banner = (html: string, cls = '') => { const el = document.getElementById('streak')!; el.className = ''; void el.offsetWidth; el.innerHTML = html; el.className = 'on ' + cls; };
function step(dt: number) {
  if (mode === 'title' || mode === 'over') return;
  crew.update(dt, t);
  crew.passive(dt);
  const s = state, n = s.crew.length;
  s.water = Math.max(0, s.water - dt * 0.025 * n);
  if (mode !== 'drive') return;
  ctl.throttle = (input.held('KeyW', 'ArrowUp') ? 1 : 0) - (input.held('KeyS', 'ArrowDown') ? 1 : 0);
  ctl.steer = (input.held('KeyA', 'ArrowLeft') ? 1 : 0) - (input.held('KeyD', 'ArrowRight') ? 1 : 0);
  ctl.brake = input.held('Space');
  ctl.nitro = input.held('ShiftLeft', 'ShiftRight') && ctl.throttle > 0 && nitro > 0 && s.fuel > 0;
  nitro = ctl.nitro ? Math.max(0, nitro - dt * 28) : Math.min(100, nitro + dt * 2);
  if (ctl.nitro) { fx.trauma = Math.max(fx.trauma, 0.18); if (Math.random() < dt * 60) for (const st of truck.stacks) { const p = st.getWorldPosition(new THREE.Vector3()); fx.muzzle(p, true); fx.sparks(p, 2, 6); } }
  if (Math.abs(truck.speed) > 2 && world.waterAt(truck.pos.x, truck.pos.z)) { // ford: wheels throw water, the stream drags the rig a little
    truck.speed *= 1 - dt * 0.5;
    if (Math.random() < dt * 30) for (const t of [0.15, 0.85]) fx.splash(truck.spine(t).setY(0.3), Math.abs(truck.speed));
  }
  if ((streakT -= dt) <= 0) streak = 0;
  if (input.hit('KeyG')) {
    if (s.parts < 1) chime('Нужна 1 деталь на мины');
    else { s.parts--; combat.dropMines(3 + (s.crew.some((c) => c.role === 'mechanic') ? 2 : 0)); chime('Мины сброшены с хвоста прицепа'); }
  }
  const w = WHEELS[s.loadout.wheels], C = CLASSES[s.truckClass], E = ENGINES[s.loadout.engine], k = C.speed * E.speed * (1 + artFx(s, 'speed')) * (1 - 0.08 * Math.min(1, cargoUsed(s) / cargoCap(s))) * (1 + 0.04 * (s.truckSkills.boost ?? 0) + up(s.tuning, 'engine', 'speed') + up(s.tuning, 'wheels', 'speed')); // a full hold is a little slower
  const before = truck.pos.clone();
  truck.update(dt, ctl, w.road * k, w.sand * k * (1 + up(s.tuning, 'wheels', 'sand')), s.fuel > 0);
  const prevDist = s.dist;
  s.dist = Math.max(s.dist, truck.pos.z);
  if (Math.floor(s.dist / 100) > Math.floor(prevDist / 100)) rigXp(1);
  s.fuel = Math.max(0, s.fuel - (before.distanceTo(truck.pos) * 0.02 + (ctl.throttle ? dt * 0.03 : 0)) * C.fuel * E.fuel * (1 + artFx(s, 'fuel')) * (1 - 0.06 * (s.truckSkills.diesel ?? 0)) * (1 + up(s.tuning, 'engine', 'fuel')));
  if (stormT > 0) { // sandstorm: no view, sand grinds the hull
    stormT -= dt; s.hull = Math.max(0, s.hull - dt * 0.4);
    if (Math.random() < dt * 40) fx.dust(truck.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 30, 1 + Math.random() * 4, 10 + Math.random() * 20)), new THREE.Vector3(-8, 0.5, -6), 2.5);
  }
  world.storm = stormT > 0;
  combat.quiet = !!raid.active;
  combat.update(dt, world.region);
  crew.alert = combat.alert || (!!raid.active && raid.active.phase !== 'out'); // hold the guns between raid waves
  if (crew.alert && !wasAlert) sfx.alarm();
  wasAlert = crew.alert;
  handleFork();

  if (Math.random() < dt * (8 + Math.max(0, ctl.throttle) * 20)) for (const st of truck.stacks) fx.smoke(st.getWorldPosition(new THREE.Vector3()), 0.2, 0.35);
  const sp = Math.abs(truck.speed);
  if (sp > 2 && Math.random() < dt * (truck.onRoad ? 14 : 40)) {
    for (const wl of truck.rearWheelsLocal) {
      const p = (wl.z < -3 ? truck.trailer : truck.tractor).localToWorld(wl.clone());
      fx.dust(p, new THREE.Vector3((Math.random() - 0.5) * 2, 0.8, 0).addScaledVector(truck.forward, -sp * 0.15), truck.onRoad ? 0.7 : 1.3);
    }
  }
  if (s.hull <= 0) gameOver('Корпус фуры разорван в клочья.');
  if (!s.crew.some((c) => c.role !== 'passenger')) gameOver('Никого из экипажа не осталось в живых.');
  stalled = s.fuel <= 0 && sp < 0.5 ? stalled + dt : 0;
  if (stalled > 6) gameOver('Бак пуст. Пустыня забрала вас.');
}

const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
function updateCamera(dt: number) {
  zoom = clamp(zoom * (1 + input.wheel * 0.1), 0.5, 2.2); input.wheel = 0;
  orbit = orbit * Math.exp(-dt * (input.dragX ? 0 : 0.8)) + input.dragX * 0.006; input.dragX = 0;
  camYaw = damp(camYaw, truck.yaw, 3, dt);
  const mid = truck.spine(0.4, tmp);
  let pos: THREE.Vector3, look: THREE.Vector3, k = 4;
  if (mount.active) { // side shot of the mount: from the bay's open side, slightly behind the part
    look = mount.target.clone().setY(Math.max(1.5, mount.target.y * 0.6)); // between the part and the crew on the ground
    pos = look.clone().addScaledVector(mount.side, 11 * zoom).addScaledVector(truck.forward, -5).setY(Math.min(look.y + 2, 6.6)); k = 3; // stay under the crane rails
  } else if (trailerOpen || camMode === 2) {
    const L = truck.bodyLen, tc = truck.trailer.localToWorld(new THREE.Vector3(0, 2.6, 0.6 - L / 2));
    const side = new THREE.Vector3(-Math.cos(truck.trailerYaw), 0, Math.sin(truck.trailerYaw)); // trailer's −x side, where the wall goes see-through
    const fwd = new THREE.Vector3(Math.sin(truck.trailerYaw), 0, Math.cos(truck.trailerYaw));
    const shift = trailerOpen ? -L * 0.18 : 0; // panel covers the right part of the screen
    pos = tc.clone().addScaledVector(side, (6 + L * 0.85) * zoom).add(new THREE.Vector3(0, (3 + L * 0.3) * zoom, 0)).addScaledVector(fwd, orbit * 6 + shift);
    look = tc.clone().addScaledVector(fwd, shift); k = 6;
  } else if (camMode === 0) {
    const a = camYaw + Math.PI + 0.55 + orbit, d = (17 + truck.bodyLen * 0.4) * zoom;
    pos = new THREE.Vector3(mid.x + Math.sin(a) * d, mid.y + 8.5 * zoom + 2, mid.z + Math.cos(a) * d);
    look = mid.clone().addScaledVector(truck.forward, 6).setY(mid.y + 0.5);
  } else {
    const a = camYaw + Math.PI * 0.75 + orbit, d = 26 * zoom;
    pos = new THREE.Vector3(mid.x + Math.sin(a) * d, mid.y + 34 * zoom, mid.z + Math.cos(a) * d);
    look = mid.clone();
  }
  pos.y = Math.max(pos.y, terrainHeight(pos.x, pos.z) + 1.5);
  camPos.lerp(pos, 1 - Math.exp(-k * dt));
  camLook.lerp(look, 1 - Math.exp(-k * 1.5 * dt));
  const shake = fx.trauma * fx.trauma * 0.6;
  camera.position.copy(camPos).add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
  camera.fov = damp(camera.fov, 58 + Math.abs(truck.speed) * 0.3, 3, dt);
  camera.updateProjectionMatrix();
  camera.lookAt(camLook);
}

let uiT = 0;
function render(dt: number) {
  t += dt;
  if (input.hit('KeyC')) { camMode = (camMode + 1) % CAMS.length; truck.setXray(trailerOpen || camMode === 2); }
  if (input.hit('Tab') && (mode === 'drive' || mode === 'station')) setTrailer(!trailerOpen);
  if (input.hit('KeyM')) hud.toast(sfx.toggle() ? 'Звук включён' : 'Звук выключен');
  if (mode === 'choice') for (let i = 0; i < 3; i++) if (input.hit(`Digit${i + 1}`)) pick(i);
  let prompt = '';
  if (mode === 'drive') {
    prompt = handleEvents(dt);
    const sz = nearestStationZ(truck.pos.z);
    const near = Math.hypot(truck.pos.x - (roadX(sz) + STATION_SIDE), truck.pos.z - sz) < 32;
    const mid = truck.spine(0.5), bx = roadX(sz) + STATION_SIDE + GARAGE_X;
    if (Math.abs(mid.x - bx) < 3.4 && Math.abs(mid.z - sz) < 13) { // under the crane: the garage, checked first so E isn't taken by the plain stop
      prompt = Math.abs(truck.speed) < 2 ? 'E — гараж: встать под кран и монтировать узлы' : 'Остановись под краном';
      if (input.hit('KeyE') && Math.abs(truck.speed) < 2) openStation(true);
    } else if (near && dockedAt !== sz) {
      prompt = Math.abs(truck.speed) < 4 ? 'E — заехать на станцию · монтаж узлов — в длинном боксе гаража слева' : 'Сбрось скорость, чтобы заехать на станцию';
      if (input.hit('KeyE') && Math.abs(truck.speed) < 4) openStation();
    }
    if (!near) dockedAt = -1;
  }
  mount.update(dt);
  document.body.classList.toggle('cine', mount.active);
  hud.prompt(prompt);
  input.hit('KeyE');

  updateCamera(dt);
  world.update(truck.pos, camera, t, dt);
  fx.update(dt, gfx.pointScale());
  sfx.engine(mode === 'drive' ? truck.speed : 0, mode === 'drive' ? Math.max(0, ctl.throttle) : 0);
  sfx.grind(mode === 'drive' && combat.grinding);

  fpsN++; fpsT += dt;
  if (fpsT > 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  if ((uiT -= dt) <= 0) { uiT = 0.25; drawTrailer(); }
  const boss = combat.boss, bossEl = document.getElementById('boss')!;
  bossEl.classList.toggle('on', !!boss);
  if (boss) { bossEl.querySelector('b')!.textContent = `☠ ${boss.name} — вражеская фура`; (bossEl.querySelector('i') as HTMLElement).style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`; }
  const nb = document.getElementById('nitro')!; nb.style.setProperty('--v', `${nitro}%`); nb.classList.toggle('burn', ctl.nitro);
  hud.update(state, crew.agents, truck.speed, nextStationZ(truck.pos.z) - truck.pos.z, world.region, trailerOpen ? 'Прицеп' : CAMS[camMode], fps, combat.hostiles, crew.alert);
  hud.minimap(truck.pos.x, truck.pos.z, truck.yaw,
    combat.enemies.filter((e) => !e.dead && e.st !== 'burrow').map((e) => ({ x: e.pos.x, z: e.pos.z, m: KINDS[e.kind].mutant })),
    nextStationZ(truck.pos.z), world.events.filter((e) => !e.done).map((e) => ({ x: e.x, z: e.z, kind: e.kind })));
  gfx.render(t);
}

camPos.set(truck.pos.x, 12, truck.pos.z - 30);
startLoop(step, render);
Object.assign(window, { __game: { state, truck, combat, crew, gfx, scene, world, fx, raid, getMode: () => mode } }); // debug handle
