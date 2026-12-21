// Crops from the concept sheets in public/art, used directly as UI art (CSS sprites, no extra files).
type Box = [number, number, number, number];
const SHEETS: Record<string, [string, number]> = { icons: ['art/7.webp', 1280], crew: ['art/8.webp', 1179], parts: ['art/6.webp', 1280], bases: ['art/4.webp', 1280], rig: ['art/2.webp', 1280], mods: ['art/5.webp', 1280], events: ['art/9.webp', 1179] };

export const ART: Record<string, [string, Box]> = {
  fuel: ['icons', [48, 98, 90, 100]], food: ['icons', [200, 98, 120, 100]], water: ['icons', [360, 98, 105, 100]],
  scrap: ['icons', [500, 98, 110, 100]], ammo: ['icons', [655, 98, 120, 100]], medkit: ['icons', [810, 98, 110, 100]],
  parts: ['icons', [960, 98, 110, 100]], hull: ['icons', [470, 280, 120, 90]],
  driver: ['crew', [40, 110, 130, 145]], gunner: ['crew', [325, 110, 135, 145]], mechanic: ['crew', [608, 110, 130, 145]], medic: ['crew', [893, 110, 130, 145]],
  'front:ram': ['parts', [38, 145, 140, 130]], 'front:spikes': ['parts', [183, 145, 140, 130]], 'front:saws': ['parts', [330, 145, 142, 130]], 'front:blade': ['parts', [480, 145, 145, 130]],
  'turret:twinmg': ['parts', [652, 170, 140, 105]], 'turret:minigun': ['parts', [800, 170, 140, 105]], 'turret:flak': ['parts', [945, 170, 140, 105]],
  'armor:1': ['parts', [38, 395, 175, 135]], 'armor:2': ['parts', [238, 395, 175, 135]], 'armor:3': ['parts', [435, 380, 180, 150]],
  'wheels:offroad': ['parts', [1120, 380, 115, 115]], 'wheels:balloon': ['parts', [672, 380, 120, 115]], 'wheels:spiked': ['parts', [818, 375, 110, 120]],
  station: ['bases', [860, 60, 400, 400]],
  scientist: ['crew', [618, 532, 100, 95]], sniper: ['crew', [55, 532, 100, 95]], 'mod:dronebay': ['icons', [200, 98, 120, 100]], passenger: ['crew', [343, 532, 100, 95]],
  'mod:bunks': ['mods', [50, 150, 180, 140]], 'mod:kitchen': ['mods', [65, 390, 250, 180]], 'mod:workshop': ['mods', [380, 390, 250, 180]],
  'mod:ammo': ['mods', [985, 390, 260, 180]], 'mod:medbay': ['mods', [700, 390, 220, 180]], 'mod:storage': ['bases', [1040, 555, 105, 95]],
  'mod:water': ['bases', [550, 555, 90, 100]], 'mod:greenhouse': ['icons', [200, 98, 120, 100]], 'mod:lab': ['crew', [618, 532, 100, 95]],
  'tier:0': ['mods', [50, 150, 365, 140]], 'tier:1': ['mods', [455, 150, 365, 140]], 'tier:2': ['mods', [862, 150, 365, 140]], 'tier:3': ['mods', [862, 150, 365, 140]],
  'engine:stock': ['parts', [650, 560, 160, 120]], 'engine:turbo': ['parts', [865, 560, 170, 120]], 'engine:radiator': ['parts', [1085, 560, 150, 120]],
  'turret:mortar': ['parts', [1100, 150, 160, 125]], 'wheels:tracks': ['parts', [945, 380, 160, 115]],
  title: ['rig', [0, 0, 1280, 450]],
  'ev:convoy': ['events', [35, 551, 113, 68]], 'ev:storm': ['events', [317, 551, 113, 68]], 'ev:stranded': ['events', [599, 551, 114, 68]], 'ev:roadblock': ['events', [879, 551, 113, 68]],
};

export function sprite(key: string, width: number, cls = '') {
  const a = ART[key];
  if (!a) return `<div class="spr ${cls}" style="width:${width}px;height:${width}px"></div>`;
  const [sheet, [x, y, w, h]] = a, [url, W] = SHEETS[sheet], k = width / w;
  return `<div class="spr ${cls}" style="width:${width}px;height:${Math.round(h * k)}px;background-image:url(${url});background-size:${W * k}px auto;background-position:-${x * k}px -${y * k}px"></div>`;
}
