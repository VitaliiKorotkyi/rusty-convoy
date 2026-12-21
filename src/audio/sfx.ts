// All sound is synthesized with WebAudio: no files. Starts on the first user gesture (browser autoplay rule).
let ctx: AudioContext | null = null;
let master: GainNode, noiseBuf: AudioBuffer;
let engine: { o1: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null;
let wind: GainNode | null = null;
let grind: { o: OscillatorNode; g: GainNode } | null = null;
let muted = localStorage.getItem('rig-muted') === '1';
let voices = 0;

function init() {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // diesel: two detuned saws through a low-pass
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0;
  o1.connect(f); o2.connect(f); f.connect(g).connect(master);
  o1.start(); o2.start();
  engine = { o1, o2, f, g };

  const n = noise(true), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.5;
  wind = ctx.createGain(); wind.gain.value = 0.05;
  n.connect(bp).connect(wind).connect(master); n.start();

  const go = ctx.createOscillator(), gg = ctx.createGain();
  go.type = 'sawtooth'; go.frequency.value = 1400; gg.gain.value = 0;
  go.connect(gg).connect(master); go.start();
  grind = { o: go, g: gg };
}
['pointerdown', 'keydown'].forEach((e) => addEventListener(e, () => { init(); ctx?.resume(); }, { once: false }));

function noise(loop = false) {
  const s = ctx!.createBufferSource();
  s.buffer = noiseBuf; s.loop = loop;
  return s;
}
function env(g: GainNode, peak: number, attack: number, decay: number) {
  const t = ctx!.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}
function voice(fn: () => number) {
  if (!ctx || muted || voices > 24) return;
  voices++;
  const life = fn();
  setTimeout(() => voices--, life * 1000 + 50);
}

/** distance → volume */
const atten = (d: number) => Math.max(0, 1 - d / 140) ** 1.5;

export const sfx = {
  toggle() { muted = !muted; localStorage.setItem('rig-muted', muted ? '1' : '0'); if (ctx) master.gain.value = muted ? 0 : 0.55; return !muted; },
  get muted() { return muted; },

  engine(speed: number, throttle: number) {
    if (!ctx || !engine) return;
    const rpm = 38 + Math.abs(speed) * 2.2 + throttle * 14, t = ctx.currentTime;
    engine.o1.frequency.setTargetAtTime(rpm, t, 0.1);
    engine.o2.frequency.setTargetAtTime(rpm * 0.502, t, 0.1);
    engine.f.frequency.setTargetAtTime(180 + throttle * 500 + Math.abs(speed) * 12, t, 0.1);
    engine.g.gain.setTargetAtTime(0.06 + throttle * 0.05, t, 0.2);
    wind!.gain.setTargetAtTime(0.03 + Math.abs(speed) * 0.003, t, 0.3);
  },
  grind(on: boolean) { if (ctx && grind) grind.g.gain.setTargetAtTime(on ? 0.05 : 0, ctx.currentTime, 0.05); },

  shot(kind: string, dist: number) {
    const v = atten(dist);
    if (v < 0.03) return;
    voice(() => {
      const c = ctx!, n = noise(), f = c.createBiquadFilter(), g = c.createGain();
      const heavy = kind === 'flak' || kind === 'mortar';
      f.type = 'lowpass'; f.frequency.value = heavy ? 900 : kind === 'enemy' ? 2600 : 1800;
      n.connect(f).connect(g).connect(master);
      const dur = heavy ? 0.5 : 0.09;
      env(g, (heavy ? 0.9 : 0.35) * v, 0.003, dur);
      n.start(); n.stop(c.currentTime + dur + 0.05);
      if (heavy) { // thump
        const o = c.createOscillator(), og = c.createGain();
        o.frequency.setValueAtTime(110, c.currentTime); o.frequency.exponentialRampToValueAtTime(35, c.currentTime + 0.3);
        o.connect(og).connect(master); env(og, 0.8 * v, 0.005, 0.35); o.start(); o.stop(c.currentTime + 0.4);
      }
      return dur;
    });
  },
  explosion(dist: number, big = 1) {
    const v = atten(dist * 0.6);
    if (v < 0.02) return;
    voice(() => {
      const c = ctx!, n = noise(), f = c.createBiquadFilter(), g = c.createGain();
      f.type = 'lowpass'; f.frequency.setValueAtTime(1800, c.currentTime); f.frequency.exponentialRampToValueAtTime(120, c.currentTime + 1.2);
      n.connect(f).connect(g).connect(master);
      env(g, Math.min(1.4, 0.9 * big) * v, 0.01, 1.3 * big);
      n.start(); n.stop(c.currentTime + 1.5 * big);
      return 1.5 * big;
    });
  },
  hit() {
    voice(() => {
      const c = ctx!, o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(900 + Math.random() * 600, c.currentTime); o.frequency.exponentialRampToValueAtTime(300, c.currentTime + 0.08);
      o.connect(g).connect(master); env(g, 0.18, 0.002, 0.1); o.start(); o.stop(c.currentTime + 0.12);
      return 0.12;
    });
  },
  creature(kind: string, dist: number) {
    const v = atten(dist);
    if (v < 0.05) return;
    voice(() => {
      const c = ctx!, o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain();
      const base = kind === 'behemoth' ? 55 : kind === 'burrower' ? 140 : kind === 'spitter' ? 320 : 420;
      o.type = 'sawtooth'; o.frequency.value = base;
      lfo.frequency.value = kind === 'cripper' ? 30 : 12; lg.gain.value = base * 0.4;
      lfo.connect(lg).connect(o.frequency);
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = base * 2; f.Q.value = 2;
      o.connect(f).connect(g).connect(master);
      const dur = kind === 'behemoth' ? 1.4 : 0.5;
      env(g, 0.4 * v, 0.05, dur);
      o.start(); lfo.start(); o.stop(c.currentTime + dur + 0.1); lfo.stop(c.currentTime + dur + 0.1);
      return dur;
    });
  },
  alarm() {
    voice(() => {
      const c = ctx!, o = c.createOscillator(), g = c.createGain();
      o.type = 'square';
      for (let i = 0; i < 3; i++) { o.frequency.setValueAtTime(620, c.currentTime + i * 0.36); o.frequency.setValueAtTime(470, c.currentTime + i * 0.36 + 0.18); }
      o.connect(g).connect(master); g.gain.value = 0.07; o.start(); o.stop(c.currentTime + 1.08);
      return 1.1;
    });
  },
  chime(up = true) {
    voice(() => {
      const c = ctx!;
      [0, 0.09, 0.18].forEach((dt, i) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = (up ? [523, 659, 784] : [392, 330, 262])[i];
        o.connect(g).connect(master);
        const t = c.currentTime + dt;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
        o.start(t); o.stop(t + 0.45);
      });
      return 0.7;
    });
  },
  click() {
    voice(() => {
      const c = ctx!, o = c.createOscillator(), g = c.createGain();
      o.frequency.value = 1800; o.connect(g).connect(master); env(g, 0.08, 0.001, 0.03); o.start(); o.stop(c.currentTime + 0.05);
      return 0.05;
    });
  },
};
