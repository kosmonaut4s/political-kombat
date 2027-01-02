import { Color, Group, Matrix4, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { beams } from '@/game/arenas/kitCity';
import { useSettings } from '@/store/settings';
import type { SkyRide } from '../../play/seat';
import type { Offer } from './CarsTaken';
import { inDistrict } from '../../city/life';
import { life } from './LifeField';
import { type Frame, type Layer, type Shared, uStill } from './shared';
import { skyCity } from './SkyCity';
import { dome } from './SkyDome';
import { SkyRain } from './SkyRain';
import { SkyShip } from './SkyShip';
import { SkyTraffic } from './SkyTraffic';
import { woods } from './SkyWoods';

/**
 * Search lights: where they stand, how high, their colour and how strong they are. Most of them are behind the border, some on roofs around the
 * Reichstag and Potsdamer Platz. Those are coloured, few, lean far over and never stop: columns of white light side by side stood over other rallies.
 */
const SEARCH: readonly (readonly [number, number, number, string, number])[] = [
  [-219.4, 41.4, -18.2, '#4fd8ff', 0.15], [-276, 104, 1034, '#ff4fc0', 0.24], [-223, 41.4, 97.6, '#ff58c4', 0.13], [-249, 75, 1149, '#46e6ff', 0.2], [2760, 4, -620, '#7fd4ff', 0.13], [-420, 4, -1560, '#b9a6ff', 0.13], [-760, 4, 2760, '#ff7ad0', 0.13], [900, 4, 2710, '#9fb4ff', 0.13],
  [-654, 37, -144, '#ffa04a', 0.18], [-240, 74, 965, '#9a6bff', 0.22], [-2620, 4, 1290, '#8ff0ff', 0.13], [420, 4, -1540, '#ff8ad8', 0.13], [180, 4, 2840, '#a4b8ff', 0.13], [-2600, 4, -440, '#c79bff', 0.13], [2740, 4, 720, '#ffb48a', 0.13],
];

/** which of them stand in a district that waits for its light */
const NEAR = SEARCH.map(([x, , z]) => inDistrict(x, z));

/** Metres around the airship, on the ground, within which it takes somebody up. */
const BELOW = 110, RAY = new Color('#7fe8ff');
/** The sky over the city, the rest of the city below it, and what falls or flies there. */
export class Sky implements Layer {
  private readonly d = new Disposer();
  private readonly root = new Group();
  /** what is painted around the surveyed city, for eyes in the street */
  readonly suburb = new Group();
  private readonly dome; private readonly rain; private readonly traffic; private readonly ship; private readonly search;
  private readonly colors = SEARCH.map(([, , , c]) => new Color(c));
  private readonly dir = new Vector3();
  private readonly off;
  private readonly calm; private readonly beam; private readonly turn = new Matrix4(); private readonly lies = new Matrix4();

  constructor(s: Shared) {
    const { d, root } = this, { uniforms } = s, city = skyCity(d, uniforms);
    this.dome = dome(d, uniforms); this.rain = new SkyRain(d, s); this.traffic = new SkyTraffic(d, s, city.beacons); this.ship = new SkyShip(d, s); this.search = beams(d, SEARCH.length, 620, 30, 1.6);
    this.beam = beams(d, 1, 1, 1, 0.35); this.beam.mesh.visible = false;
    this.suburb.add(city.mesh, woods(d)); root.add(this.dome.mesh, this.suburb, this.search.mesh, this.traffic.bodies, this.traffic.lights, this.ship.group, this.beam.mesh, ...this.rain.meshes);
    this.calm = uniforms.uCalm; root.userData.layer = true; s.world.add(root);
    this.off = [this.search.mesh, this.traffic.bodies, ...this.rain.meshes];
  }

  quality({ q }: Shared) {
    this.dome.octaves.value = q.detail ? 5 : q.id === 'LOW' ? 3 : 4; this.search.mesh.count = Math.round(SEARCH.length * Math.min(1, q.density));
    this.rain.quality(q); this.traffic.quality(q); this.ship.quality(q);
  }

  /** Nobody looks yet: what otherwise comes some seconds later is fetched at once. */
  hasten() { this.traffic.hasten(); this.ship.load(); }
  get waits(): boolean { return this.traffic.waits || this.ship.waits; }

  update(f: Frame) {
    const { search, dir, colors, calm } = this;
    uStill.value = useSettings.getState().graphics.reducedMotion ? 1 : 0;
    for (let i = 0; i < search.mesh.count; i++) {
      const t = f.time * (0.07 + i * 0.006) + i * 2.1, lean = 0.5 + 0.3 * Math.sin(t * 1.3), turn = i * 1.7 + Math.sin(t) * 1.3, [x, y, z, , power] = SEARCH[i];
      search.aim(i, [x, y, z], dir.set(Math.sin(turn) * lean, 1, Math.cos(turn) * lean).normalize(), colors[i], power * (1 - calm.value) * (NEAR[i] ? life.power(x, z) ** 2 : 1));
    }
    search.commit(); this.dome.update(f.time); this.traffic.update(f); this.ship.update(f, this.taken); this.rain.update(f, this.ship.hang.matrix); this.ray();
  }

  get taken() { return this.traffic.taken; }
  /** What somebody there could get into: a hover car or a drone, or the airship when it is above them. */
  nearest(x: number, z: number): Offer<SkyRide> | null {
    const o = this.traffic.nearest(x, z), { x: sx, y, z: sz, yaw } = this.ship.now; if (o || this.taken.gone(-1) || Math.hypot(sx - x, sz - z) > BELOW) return o;
    return { kind: 'sky-ship', car: 0, x: sx, y, z: sz, yaw, pitch: 0, bank: 0, solid: 1, brake: 0, turn: 0, burn: 0, flies: true };
  }
  /** The light of the one that comes, down to where it lands or to whom it takes up. */
  private ray() {
    const own = [this.taken.own, ...this.taken.lent].find((o) => o?.beam), b = own?.beam, { beam: { mesh }, beam } = this; mesh.visible = !!b; if (!own || !b) return;
    const from = own.y + 0.2, long = Math.max(0.1, Math.hypot(own.x - b.x, from - b.y, own.z - b.z)), wide = own.kind === 'sky-ship' ? 5 : 2; mesh.position.set(own.x, from, own.z);
    // it leans to where it lands; a little longer than the way, for its light fades towards the end
    beam.aim(0, [0, 0, 0], this.dir.set(b.x - own.x, b.y - from, b.z - own.z).normalize(), RAY, 0.9 * (1 - this.calm.value)); this.turn.makeScale(wide, long * 1.3, wide); mesh.getMatrixAt(0, this.lies); mesh.setMatrixAt(0, this.lies.multiply(this.turn)); beam.commit();
  }

  /** The mirror on the streets does without what is too small or too faint to be seen in it. */
  hidden() { return this.off; }
  dispose() { this.root.removeFromParent(); this.d.dispose(); }
}
