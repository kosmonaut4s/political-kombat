import { Group } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { Chunk } from '../../core/chunk';
import type { Frame, Layer, Shared } from './shared';
import { ShowBear } from './ShowBear';
import { ShowDrones } from './ShowDrones';
import { ShowLasers } from './ShowLasers';
import { ShowPlaza } from './ShowPlaza';
import { ShowStage } from './ShowStage';

/** What the city puts on in its sky: the bear over Potsdamer Platz, a dance of drones by the Reichstag, the lasers on the towers and the lights over Leipziger Platz. */
export class Show implements Layer {
  private readonly d = new Disposer();
  private readonly root = new Group();
  private readonly bear; private readonly stage; private readonly drones; private readonly lasers; private readonly plaza;
  private readonly off;
  private readonly calm;

  constructor(s: Shared) {
    const { d, root } = this;
    this.calm = s.uniforms.uCalm; this.bear = new ShowBear(d, s); this.stage = new ShowStage(d, s, this.bear.awake); this.drones = new ShowDrones(d, s); this.lasers = new ShowLasers(d, s); this.plaza = new ShowPlaza(d, s);
    root.add(this.stage.mesh, this.stage.ground, this.bear.depth, this.bear.body, this.bear.sparks, this.drones.mesh, this.lasers.mesh, this.plaza.root);
    root.userData.layer = true; s.world.add(root);
    this.off = [this.stage.ground, this.bear.depth, this.bear.sparks, ...this.plaza.low];
  }

  add(c: Chunk) { this.stage.add(c); }
  remove(key: string) { this.stage.remove(key); }
  quality({ q }: Shared) { this.bear.quality(q); this.stage.quality(q); this.drones.quality(q); this.lasers.quality(q); this.plaza.quality(q); }
  update(f: Frame) {
    this.root.visible = this.calm.value < 0.995;
    if (this.root.visible) { this.bear.update(f.time); this.drones.update(f); }
  }
  /** The mirror on the streets does without what is too small or too faint to be seen in it. */
  hidden() { return this.off; }
  dispose() { this.root.removeFromParent(); this.bear.dispose(); this.stage.dispose(); this.drones.dispose(); this.d.dispose(); }
}
