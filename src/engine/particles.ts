import * as THREE from 'three';

const vert = `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
uniform float uScale; varying vec3 vColor; varying float vAlpha;
void main(){
  vColor = aColor; vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(-mv.z, 0.1);
  gl_Position = projectionMatrix * mv;
}`;
const frag = `
varying vec3 vColor; varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vColor, smoothstep(0.5, 0.05, d) * vAlpha);
}`;

export interface SpawnOpts { life: number; size: number; grow?: number; drag?: number; gravity?: number; alpha?: number }

/** Pooled point-sprite particles. One instance per blend mode. */
export class Particles {
  readonly points: THREE.Points;
  private n = 0;
  private pos: Float32Array; private col: Float32Array; private size: Float32Array; private alpha: Float32Array;
  private vel: Float32Array; private life: Float32Array; private maxLife: Float32Array;
  private size0: Float32Array; private grow: Float32Array; private drag: Float32Array; private grav: Float32Array; private a0: Float32Array;
  private mat: THREE.ShaderMaterial;

  constructor(private max: number, additive: boolean) {
    const f = (k: number) => new Float32Array(max * k);
    this.pos = f(3); this.col = f(3); this.size = f(1); this.alpha = f(1);
    this.vel = f(3); this.life = f(1); this.maxLife = f(1); this.size0 = f(1); this.grow = f(1); this.drag = f(1); this.grav = f(1); this.a0 = f(1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 } }, vertexShader: vert, fragmentShader: frag,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
  }

  spawn(p: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, o: SpawnOpts) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.col.set([c.r, c.g, c.b], i * 3);
    this.life[i] = this.maxLife[i] = o.life;
    this.size0[i] = this.size[i] = o.size;
    this.grow[i] = o.grow ?? 0; this.drag[i] = o.drag ?? 0; this.grav[i] = o.gravity ?? 0;
    this.a0[i] = this.alpha[i] = o.alpha ?? 1;
  }

  update(dt: number, scale: number) {
    this.mat.uniforms.uScale.value = scale;
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.kill(i); i--; continue; }
      const k = i * 3, dr = Math.exp(-this.drag[i] * dt);
      this.vel[k] *= dr; this.vel[k + 1] = this.vel[k + 1] * dr - this.grav[i] * dt; this.vel[k + 2] *= dr;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      const t = 1 - this.life[i] / this.maxLife[i];
      this.size[i] = this.size0[i] + this.grow[i] * t;
      this.alpha[i] = this.a0[i] * (1 - t) * Math.min(1, t * 8 + 0.3);
    }
    const g = this.points.geometry;
    for (const name of ['position', 'aColor', 'aSize', 'aAlpha']) g.attributes[name].needsUpdate = true;
    g.setDrawRange(0, this.n);
  }

  private kill(i: number) {
    const j = --this.n;
    if (i === j) return;
    const c3 = (a: Float32Array) => { a[i * 3] = a[j * 3]; a[i * 3 + 1] = a[j * 3 + 1]; a[i * 3 + 2] = a[j * 3 + 2]; };
    c3(this.pos); c3(this.vel); c3(this.col);
    for (const a of [this.size, this.alpha, this.life, this.maxLife, this.size0, this.grow, this.drag, this.grav, this.a0]) a[i] = a[j];
  }
}

/** Shared FX helpers so every module speaks the same visual language. */
export class FX {
  add = new Particles(3000, true);
  soft = new Particles(3000, false);
  private v = new THREE.Vector3();
  private c = new THREE.Color();
  flash = new THREE.PointLight(0xffa050, 0, 30, 1.6);
  trauma = 0;

  constructor(scene: THREE.Scene) { scene.add(this.add.points, this.soft.points, this.flash); }

  rnd(s: number) { return this.v.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s); }

  sparks(p: THREE.Vector3, n = 8, speed = 9) {
    for (let i = 0; i < n; i++) {
      this.rnd(speed * 2).y += speed * 0.5;
      this.add.spawn(p, this.v, this.c.setRGB(5, 3, 1.2), { life: 0.25 + Math.random() * 0.3, size: 0.12, drag: 2, gravity: 14 });
    }
  }
  muzzle(p: THREE.Vector3, big = false) {
    this.add.spawn(p, this.v.set(0, 0, 0), this.c.setRGB(6, 4, 1.5), { life: 0.05, size: big ? 1.4 : 0.7 });
  }
  dust(p: THREE.Vector3, vel: THREE.Vector3, amount = 1) {
    this.c.set('#cfa475');
    this.soft.spawn(p, vel, this.c, { life: 1.2 + Math.random() * 0.8, size: 1.2 * amount, grow: 6 * amount, drag: 1.2, gravity: -0.4, alpha: 0.32 });
  }
  splash(p: THREE.Vector3, speed: number) {
    for (let i = 0; i < 4; i++) {
      this.rnd(speed * 0.4).y = 2 + Math.random() * speed * 0.25;
      this.soft.spawn(p, this.v, this.c.setRGB(0.85, 0.95, 1), { life: 0.6 + Math.random() * 0.4, size: 0.5, grow: 2, drag: 1, gravity: 9, alpha: 0.6 });
    }
  }
  smoke(p: THREE.Vector3, dark = 0.25, size = 0.5) {
    this.rnd(1).y = 2.5 + Math.random();
    this.c.setRGB(dark, dark * 0.95, dark * 0.9);
    this.soft.spawn(p, this.v, this.c, { life: 1.6 + Math.random(), size, grow: 3.5, drag: 0.8, alpha: 0.5 });
  }
  explosion(p: THREE.Vector3, scale = 1) {
    for (let i = 0; i < 26 * scale; i++) {
      this.rnd(10 * scale).y = Math.abs(this.v.y) + 2;
      this.add.spawn(p, this.v, this.c.setRGB(6, 2.2 + Math.random() * 1.5, 0.5), { life: 0.4 + Math.random() * 0.4, size: 1.2 * scale, grow: 2.5 * scale, drag: 3 });
    }
    for (let i = 0; i < 16 * scale; i++) {
      this.rnd(5 * scale).y = 2 + Math.random() * 3;
      this.c.setRGB(0.16, 0.14, 0.13);
      this.soft.spawn(p, this.v, this.c, { life: 2 + Math.random() * 1.5, size: 2 * scale, grow: 6 * scale, drag: 1.2, alpha: 0.7 });
    }
    this.sparks(p, 20, 16);
    this.flash.position.copy(p).y += 2;
    this.flash.intensity = 400 * scale;
    this.trauma = Math.min(1, this.trauma + 0.35 * scale);
  }
  update(dt: number, scale: number) {
    this.add.update(dt, scale);
    this.soft.update(dt, scale);
    this.flash.intensity *= Math.exp(-dt * 9);
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
  }
}
