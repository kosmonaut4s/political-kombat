import { Color, Group, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { beams } from '@/game/arenas/kitCity';
import { HAZE } from './CityView';
import type { Frame, Layer, Shared } from './shared';
import { skyCity } from './SkyCity';
import { dome } from './SkyDome';
import { SkyRain } from './SkyRain';
import { SkyShip } from './SkyShip';
import { SkyTraffic } from './SkyTraffic';
import { woods } from './SkyWoods';

/** Search lights behind the border: where they stand, and their colour. */
const SEARCH: readonly (readonly [number, number, string])[] = [[820, -20, '#7fd4ff'], [-420, -900, '#b9a6ff'], [-760, 1560, '#ff7ad0'], [900, 1300, '#9fb4ff'], [-1500, 1080, '#8ff0ff'], [420, -860, '#ff8ad8'], [180, 1720, '#a4b8ff'], [-1450, -420, '#c79bff'], [1150, 420, '#ffb48a']];

/** The sky over the city, the rest of the city below it, and what falls or flies there. */
export class Sky implements Layer {
  private readonly d = new Disposer();
  private readonly root = new Group();
  private readonly dome; private readonly rain; private readonly traffic; private readonly ship; private readonly search;
  private readonly colors = SEARCH.map(([, , c]) => new Color(c));
  private readonly dir = new Vector3();
  private readonly off;

  constructor(s: Shared) {
    const { d, root } = this, { uTime } = s.uniforms, uHaze = { value: new Color(HAZE) }, city = skyCity(d, uTime, uHaze);
    this.dome = dome(d, uTime, uHaze); this.rain = new SkyRain(d, s); this.traffic = new SkyTraffic(d, uTime, uHaze, city.beacons); this.ship = new SkyShip(d, uTime, uHaze); this.search = beams(d, SEARCH.length, 620, 30, 1.6);
    root.add(this.dome.mesh, city.mesh, woods(d, uHaze), this.search.mesh, this.traffic.bodies, this.traffic.lights, this.ship.mesh, ...this.rain.meshes);
    root.userData.layer = true; s.world.add(root);
    this.off = [this.search.mesh, this.traffic.bodies, ...this.rain.meshes];
  }

  quality({ q }: Shared) {
    this.dome.octaves.value = q.detail ? 5 : q.id === 'LOW' ? 3 : 4; this.search.mesh.count = Math.round(SEARCH.length * Math.min(1, q.density));
    this.rain.quality(q); this.traffic.quality(q); this.ship.quality(q);
  }

  update(f: Frame) {
    const { search, dir, colors } = this;
    for (let i = 0; i < search.mesh.count; i++) {
      const t = f.time * (0.07 + i * 0.006) + i * 2.1, lean = 0.42 + 0.3 * Math.sin(t * 1.3), turn = i * 1.7 + Math.sin(t) * 1.3;
      search.aim(i, [SEARCH[i][0], 4, SEARCH[i][1]], dir.set(Math.sin(turn) * lean, 1, Math.cos(turn) * lean).normalize(), colors[i], 0.13);
    }
    search.commit(); this.rain.update(f); this.traffic.update(f); this.ship.update(f.time);
  }

  /** The mirror on the streets does without what is too small or too faint to be seen in it. */
  hidden() { return this.off; }
  dispose() { this.root.removeFromParent(); this.d.dispose(); }
}
