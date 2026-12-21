import { sprite } from './sprites';
import { caps, type GameState } from '../game/state';
import { REGIONS, type Region } from '../game/catalog';
import { roadX, altX, forkZ, FORK_LEN } from '../world/terrain';
import type { Agent } from '../crew/crew';
import { RARITY, type Drop } from '../game/loot';

const $ = (id: string) => document.getElementById(id)!;
const BARS = ['fuel', 'food', 'water', 'ammo', 'hull'] as const;
const LABEL = { fuel: 'Топливо', food: 'Еда', water: 'Вода', ammo: 'Патроны', hull: 'Корпус' };
export const portrait = (role: string) => (role === 'gunner' || role === 'mechanic' || role === 'medic' || role === 'scientist' || role === 'sniper' || role === 'passenger' ? role : 'driver');
export const ROLE: Record<string, string> = { gunner: 'Стрелок', mechanic: 'Техник-механик', medic: 'Медик / кок', scientist: 'Учёный', sniper: 'Снайпер', passenger: 'Пассажир' };

export class Hud {
  private bars: Record<string, HTMLElement> = {};
  private toastT = 0;
  private crewSig = '';
  onCrewClick: () => void = () => {};

  constructor() {
    $('res').innerHTML = BARS.map((k) => `
      <div class="res">${sprite(k === 'hull' ? 'hull' : k, 40)}
        <div class="rb"><div class="rl">${LABEL[k]}<span id="v-${k}"></span></div><div class="bar"><i id="b-${k}" class="${k}"></i></div></div>
      </div>`).join('') + `<div class="res scrap">${sprite('scrap', 40)}<div class="rb"><div class="rl">Лом</div><b id="v-scrap"></b></div>${sprite('parts', 40)}<div class="rb"><div class="rl">Детали</div><b id="v-parts"></b></div></div>`;
    for (const k of BARS) this.bars[k] = $(`b-${k}`);
    $('crew').addEventListener('click', () => this.onCrewClick());
  }

  update(s: GameState, agents: Agent[], speed: number, nextStation: number, region: Region, camLabel: string, fps: number, hostiles: number, alert: boolean) {
    const c = caps(s);
    for (const k of BARS) {
      const f = Math.max(0, s[k] / c[k]);
      this.bars[k].style.width = `${Math.min(1, f) * 100}%`;
      this.bars[k].classList.toggle('low', f < 0.2);
      $(`v-${k}`).textContent = `${Math.ceil(s[k])}/${Math.round(c[k])}`;
    }
    $('v-scrap').textContent = String(Math.floor(s.scrap));
    $('v-parts').textContent = String(s.parts);
    const sig = agents.map((a) => a.m.id).join();
    if (sig !== this.crewSig) {
      this.crewSig = sig;
      $('crew').innerHTML = `<div class="card fixed">${sprite('driver', 52)}<div><b>Ты</b><small>Водитель</small><em>Кабина</em></div></div>` +
        agents.map((a) => `<div class="card">${sprite(portrait(a.m.role), 52)}<div><b>${a.m.name} <i class="lv" id="lv-${a.m.id}"></i></b><em id="ac-${a.m.id}"></em>
          <div class="mini"><i class="hp" id="hp-${a.m.id}"></i></div><div class="mini"><i class="food" id="hu-${a.m.id}"></i></div><div class="mini"><i class="water" id="fa-${a.m.id}"></i></div></div></div>`).join('') +
        `<div class="card open">Прицеп<br><kbd>Tab</kbd></div>`;
    }
    for (const a of agents) {
      $(`ac-${a.m.id}`).textContent = a.activity;
      $(`lv-${a.m.id}`).textContent = a.m.role === 'passenger' ? '' : `ур.${a.m.level}`;
      $(`hp-${a.m.id}`).style.width = `${a.m.hp}%`;
      $(`hu-${a.m.id}`).style.width = `${100 - a.m.hunger}%`;
      $(`fa-${a.m.id}`).style.width = `${100 - a.m.fatigue}%`;
    }
    $('speed').textContent = String(Math.round(Math.abs(speed) * 3.6));
    $('dist').textContent = (s.dist / 1000).toFixed(2);
    $('next').textContent = nextStation < 1000 ? `${Math.round(nextStation)} м` : `${(nextStation / 1000).toFixed(1)} км`;
    $('region').textContent = REGIONS[region].name;
    $('cam').textContent = camLabel;
    $('fps').textContent = `${fps} FPS`;
    $('threat').textContent = hostiles ? `Враги: ${hostiles}` : '';
    $('alert').classList.toggle('on', alert);
    $('quests').innerHTML = s.quests.map((q) => `<div>• ${q.title}${q.kind === 'hunt' || q.kind === 'mutant' ? ` <b>${q.progress}/${q.target}</b>` : ''}</div>`).join('');
    if (this.toastT > 0 && (this.toastT -= 1 / 60) <= 0) $('toast').classList.remove('on');
  }

  toast(msg: string) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('on');
    this.toastT = 2.4;
  }
  prompt(msg: string) { $('prompt').textContent = msg; $('prompt').classList.toggle('on', !!msg); }

  minimap(cx: number, cz: number, yaw: number, enemies: { x: number; z: number; m: boolean }[], stationZ: number, events: { x: number; z: number; kind: string }[]) {
    const c = $('map') as HTMLCanvasElement, g = c.getContext('2d')!, S = c.width, k = S / 360;
    g.clearRect(0, 0, S, S);
    g.save();
    g.translate(S / 2, S * 0.7);
    g.rotate(yaw);
    g.scale(-k, -k);
    g.translate(-cx, -cz);
    g.strokeStyle = 'rgba(60,45,30,.85)'; g.lineWidth = 9 / k;
    g.beginPath();
    for (let z = cz - 200; z < cz + 400; z += 10) g.lineTo(roadX(z), z);
    g.stroke();
    g.strokeStyle = 'rgba(60,45,30,.5)';
    g.beginPath();
    for (let n = 0; n < 50; n++) {
      const f = forkZ(n);
      if (f > cz + 400) break;
      if (f + FORK_LEN < cz - 200) continue;
      g.moveTo(altX(f + 1)!, f);
      for (let z = f; z < f + FORK_LEN + 70; z += 10) { const a = altX(z); if (a !== null) g.lineTo(a, z); }
    }
    g.stroke();
    g.fillStyle = '#ff2f8f';
    g.fillRect(roadX(stationZ) + 20 - 7 / k, stationZ - 7 / k, 14 / k, 14 / k);
    for (const e of events) {
      g.fillStyle = e.kind === 'ambush' ? '#ff4630' : e.kind === 'cache' ? '#ffd27a' : e.kind === 'hitch' ? '#7fd8ff' : e.kind === 'raid' ? '#c47aff' : e.kind === 'convoy' ? '#e0904a' : e.kind === 'storm' ? '#c9a070' : e.kind === 'landmark' ? '#ffffff' : '#7dff4a';
      g.beginPath(); g.arc(e.x, e.z, 5 / k, 0, 7); g.fill();
    }
    for (const r of enemies) { g.fillStyle = r.m ? '#9aff5a' : '#ff4630'; g.beginPath(); g.arc(r.x, r.z, 4 / k, 0, 7); g.fill(); }
    g.restore();
    g.fillStyle = '#ffd27a';
    g.beginPath(); g.moveTo(S / 2, S * 0.7 - 9); g.lineTo(S / 2 - 6, S * 0.7 + 6); g.lineTo(S / 2 + 6, S * 0.7 + 6); g.fill();
  }

  private lootT = 0;
  loot(title: string, drops: Drop[]) {
    const el = $('loot');
    el.innerHTML = `<h3>${title}</h3>` + drops.map((d) => `<div style="color:${RARITY[d.rarity].color}">${d.rarity ? `<small>${RARITY[d.rarity].name}</small> ` : ''}${d.text}</div>`).join('');
    el.classList.add('on');
    clearTimeout(this.lootT);
    this.lootT = window.setTimeout(() => el.classList.remove('on'), 8000);
  }

  screen(html: string) { $('screen').innerHTML = html; $('screen').classList.toggle('on', !!html); }
}
