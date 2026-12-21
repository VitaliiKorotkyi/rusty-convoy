// Garage mount scene: the crew walks out of the trailer, the bay crane lowers the part in a crate,
// welders fix it in place with sparks, then everyone walks back. The part pops on mid-scene.
import * as THREE from 'three';
import { M, box } from '../engine/materials';
import { animateWalk, makeFigure, type Look } from '../crew/figure';
import { terrainHeight } from '../world/terrain';
import type { Truck } from './truck';
import type { FX } from '../engine/particles';
import { sfx } from '../audio/sfx';

const LEN = 6.5, DROP = [0.6, 2.6], WELD = [2.6, 5.2]; // seconds

/** Where on the rig a part goes: 0 = bumper … 1 = trailer tail, plus height. */
const SPOT: Record<string, [number, number]> = { front: [0, 1.2], engine: [0.04, 2.2], cab: [0.1, 2.6], wheels: [0.2, 0.6], armor: [0.5, 2.2], frame: [0.6, 2.4], turret: [0.12, 4.2] };

export class MountScene {
  active = false;
  t = 0;
  target = new THREE.Vector3();
  side = new THREE.Vector3();
  private g = new THREE.Group();
  private figs: { f: THREE.Group; from: THREE.Vector3; to: THREE.Vector3 }[] = [];
  private crate = new THREE.Group();
  private rope: THREE.Mesh;
  private applied = false;
  private onApply: () => void = () => {};
  private onDone: () => void = () => {};

  constructor(scene: THREE.Scene, private truck: Truck, private fx: FX) {
    scene.add(this.g);
    box(1.3, 1.0, 1.3, M.wood, 0, 0, 0, this.crate);
    box(1.35, 0.12, 1.35, M.hazard, 0, 0.3, 0, this.crate);
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), M.darkMetal);
    this.g.add(this.crate, this.rope);
    this.g.visible = false;
  }

  /** kind: 'front' | 'turret:2' | 'armor' | 'wheels' | 'engine' | 'frame' | 'cab'. */
  start(kind: string, looks: Look[], onApply: () => void, onDone: () => void) {
    const [k, slot] = kind.split(':');
    let [u, h] = SPOT[k] ?? [0.5, 2];
    if (k === 'turret' && +slot > 0) { u = 0.25 + (0.7 * +slot) / 4; h = 4.6; } // roof turrets sit along the trailer
    this.target.copy(this.truck.spine(u)).setY(h);
    this.side.set(-Math.cos(this.truck.yaw), 0, Math.sin(this.truck.yaw)); // the rig's left: the bay's open, road-facing side
    const door = this.truck.spine(1).addScaledVector(this.side, 1.8);
    for (const f of this.figs) this.g.remove(f.f);
    this.figs = looks.slice(0, 3).map((look, i) => {
      const f = makeFigure(look);
      const to = this.target.clone().addScaledVector(this.side, 1.9).addScaledVector(this.truck.forward, (i - 1) * 1.1);
      to.y = terrainHeight(to.x, to.z);
      const from = door.clone().addScaledVector(this.truck.forward, -i * 0.8); from.y = to.y;
      f.position.copy(from); this.g.add(f);
      return { f, from, to };
    });
    this.onApply = onApply; this.onDone = onDone;
    this.t = 0; this.applied = false; this.active = true; this.g.visible = true;
    sfx.click();
  }

  update(dt: number) {
    if (!this.active) return;
    const t = (this.t += dt);
    // crew: walk out (0–1.6 s), work, walk back after the welding
    const out = Math.min(1, t / 1.6), back = Math.max(0, (t - WELD[1]) / 1.2), k = back > 0 ? 1 - Math.min(1, back) : out;
    for (const { f, from, to } of this.figs) {
      f.position.lerpVectors(from, to, k);
      const moving = (out < 1) || (back > 0 && back < 1);
      const look = moving ? (back > 0 ? from : to) : this.target;
      f.lookAt(look.x, f.position.y, look.z);
      animateWalk(f, t, moving);
      f.position.y = to.y + (!moving && t > WELD[0] ? Math.abs(Math.sin(t * 9 + f.id)) * 0.05 : 0);
    }
    // crane: crate rides down on the rope from the gantry to the socket
    const d = THREE.MathUtils.clamp((t - DROP[0]) / (DROP[1] - DROP[0]), 0, 1), top = 7.2;
    const cy = THREE.MathUtils.lerp(top - 0.8, this.target.y + 0.7, d * d * (3 - 2 * d));
    this.crate.visible = this.rope.visible = t < DROP[1] + 0.05;
    this.crate.position.set(this.target.x, cy, this.target.z);
    this.rope.position.set(this.target.x, (top + cy + 0.5) / 2, this.target.z); this.rope.scale.y = Math.max(0.1, top - cy - 0.5);
    if (!this.applied && t >= DROP[1]) { this.applied = true; this.onApply(); this.fx.sparks(this.target, 30, 9); sfx.hit(); }
    // welding: arc flashes and sparks around the part
    if (t > WELD[0] && t < WELD[1] && Math.random() < dt * 14) {
      const p = this.target.clone().addScaledVector(this.side, 0.9).add(this.fx.rnd(1.6).setY((Math.random() - 0.5) * 1.2));
      this.fx.muzzle(p); this.fx.sparks(p, 6, 6);
      if (Math.random() < 0.3) sfx.click();
    }
    if (t >= LEN) { this.active = false; this.g.visible = false; this.onDone(); }
  }
}
