import { type Color, Group, type Object3D } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { Chunk } from '../../core/chunk';
import { AirDust } from './AirDust';
import { AirHero } from './AirHero';
import { AirMist } from './AirMist';
import { AirShafts } from './AirShafts';
import type { Frame, Layer, Shared } from './shared';
import { noise } from './SkyDome';

/** Mist, dust and shafts of light between the houses, and the light on whoever walks through them. */
export class Air implements Layer {
  private readonly d = new Disposer();
  private readonly root = new Group();
  private readonly hero; private readonly mist; private readonly shafts; private readonly dust;
  private readonly off = [this.root];

  constructor(private readonly s: Shared) {
    this.hero = new AirHero(s.glow); this.mist = new AirMist(this.d, s, this.d.add(noise())); this.shafts = new AirShafts(this.d, s); this.dust = new AirDust(this.d, s);
    this.root.add(this.mist.mesh, this.shafts.mesh, this.dust.mesh); this.root.userData.layer = true; s.world.add(this.root);
  }
  /** Gives a figure the light of the street it stands in. */
  light(figure: Object3D) { this.hero.light(figure); }
  under(glow: Color, dt: number) { this.hero.under(glow, dt); }

  add(c: Chunk, key: string) { if (!c.city) return; this.mist.add(c, key); this.shafts.add(c, key); }
  remove(key: string) { this.mist.remove(key); this.shafts.remove(key); }
  quality({ q }: Shared) { this.mist.quality(q); this.dust.quality(q); this.shafts.quality(q); }

  /** Share of grass around a place in the west, where the Tiergarten is: only there the pollen flies. */
  private park(x: number, z: number): number {
    let n = 0;
    if (x < -110) for (let i = 0; i < 8; i++) if (!this.s.glow.paved(x + Math.sin(i * 0.785) * (i % 2 ? 5 : 12), z + Math.cos(i * 0.785) * (i % 2 ? 5 : 12))) n++;
    return Math.min(1, n / 5);
  }
  update(f: Frame) { this.hero.update(f, this.s.uniforms.uCalm.value); this.mist.update(); this.shafts.update(); this.dust.update(f, this.park(f.x, f.z)); }

  hidden() { return this.off; }
  dispose() { this.mist.dispose(); this.shafts.dispose(); this.root.removeFromParent(); this.d.dispose(); }
}
