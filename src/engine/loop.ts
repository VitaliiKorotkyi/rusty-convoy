// Fixed-step simulation + per-frame render. dt is clamped so a hidden tab doesn't fling everything into space.
export const STEP = 1 / 120;
/** Simulation speed: slow-motion for epic moments (render keeps real time so the camera stays smooth). */
export const time = { scale: 1, until: 0 };
export const slowmo = (scale: number, sec: number) => { time.scale = scale; time.until = performance.now() + sec * 1000; };

export function startLoop(step: (dt: number) => void, render: (dt: number) => void) {
  let acc = 0;
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (time.scale < 1 && now > time.until) time.scale = 1;
    acc += dt * time.scale;
    let n = 0;
    while (acc >= STEP && n < 12) { step(STEP); acc -= STEP; n++; }
    if (n === 12) acc = 0;
    render(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
