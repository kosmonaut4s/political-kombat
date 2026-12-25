import { type Camera, Color, DirectionalLight, Group, type Mesh, type Scene, Vector3 } from 'three';
import { ambient, type Ambient, Disposer, haze } from '@/game/arenas/kit';
import { type BeamSet, beams, type People, people } from '@/game/arenas/kitCity';
import type { ArenaId, ArenaInstance } from '@/game/arenas/types';
import type { Fx } from '@/game/effects/Fx';
import type { QualityProfile } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import type { Block } from './Performer';

/** How the place feels: the light, the smoke and the people in it. All of them are 0..1 except the colour. */
export interface Weather {
  /** strength of all light there is; 0 is a black stage */
  light: number;
  /** search lights that sweep over the square */
  beams: number;
  smoke: number;
  /** how much the crowd gets carried away */
  crowd: number;
  /** what the main light is tinted with, and how much */
  tint: string;
  colour: number;
}
export const CALM: Weather = { light: 1, beams: 0.35, smoke: 0.45, crowd: 0.12, tint: '#ffffff', colour: 0 };

const dir = new Vector3(), tint = new Color();

/** Everything around the figures that is not part of the arena itself: spectators behind the barrier, search lights, drifting smoke, sparks. */
export class EnvironmentController {
  private group = new Group();
  private d = new Disposer();
  private crowd: People | null = null;
  private beam: BeamSet | null = null;
  private mist: Ambient[] = [];
  private smoke: { mesh: Mesh; update(t: number): void }[] = [];
  private now: Weather = { ...CALM };
  weather: Weather = CALM;
  /** what stands about in this place and has to be walked round */
  blocks: readonly Block[] = [];
  private arena: ArenaInstance;
  private base: { key: number; env: number; colour: Color };
  private rng = new Rng(77);
  private spark = 2;
  /** the lights behind the figures; on wet stone they blind whoever looks towards them */
  private rims: { l: DirectionalLight; power: number; x: number; z: number }[] = [];

  static async create(arena: ArenaInstance, id: ArenaId, q: QualityProfile): Promise<EnvironmentController> {
    const e = new EnvironmentController(arena), { d, group } = e;
    if (id === 'regierungsviertel') {
      e.blocks = [{ x: -4.7, z: -4.6, r: 0.5 }, { x: 4.7, z: -4.6, r: 0.5 }, ...[-1, 1].flatMap((s) => [-1.2, 0, 1.2].map((o) => ({ x: s * 6.4 + o, z: -7.4, r: 0.55 })))];
      const noise = await d.env('noise', { srgb: false }), rng = e.rng;
      // two rows behind the bollards, with a gap in the middle for the view of the building
      const n = Math.round(64 * q.density), spots = Array.from({ length: n }, (_, i) => { const s = i % 2 ? 1 : -1, r = Math.floor(i / 2) % 2; return { x: s * (2.6 + Math.floor(i / 4) * (15 / (n / 4)) + rng.range(-0.25, 0.25)), y: 0, z: -13.4 - r * 0.85 + rng.range(-0.2, 0.2), ry: -s * 0.18 }; });
      e.crowd = people(d, spots, { phones: 0.16, dim: 0.62 }); group.add(e.crowd.group);
      const m = ambient(d, { kind: 'mist', count: 16 * q.particles, box: [22, 1, 12], at: [0, 0.4, -4], velocity: [0.35, 0.02, 0.05], size: 3.6, color: '#6d5a55', opacity: 0.16, turbulence: 0.2 });
      e.mist.push(m); group.add(m.mesh);
      if (q.density > 0.5) for (const [x, z, w] of [[-7, -9.5, 13], [8, -10.5, 12]] as const) { const h = haze(d, noise, '#7a5140', w, 4.6, [x, -0.1, z], 0.42, 0.02); e.smoke.push(h); group.add(h.mesh); }
      if (q.id !== 'LOW') { e.beam = beams(d, 4, 46, 3.4, 0.12); group.add(e.beam.mesh); }
    }
    return e;
  }
  private constructor(arena: ArenaInstance) {
    this.arena = arena; this.base = { key: arena.key.intensity, env: arena.envIntensity, colour: arena.key.color.clone() };
    arena.root.traverse((o) => { const l = o as DirectionalLight; if (l.isDirectionalLight && l !== arena.key) { const n = Math.hypot(l.position.x, l.position.z) || 1; this.rims.push({ l, power: l.intensity, x: l.position.x / n, z: l.position.z / n }); } });
  }

  /** how bright it is at the moment, 0..1 */
  get light(): number { return this.now.light; }
  addTo(s: Scene) { s.add(this.group); }
  /** No soft change: the light is there at once. */
  snap() { this.now = { ...this.weather }; }

  update(t: number, dt: number, fx: Fx, scene: Scene, cam: Camera) {
    const n = this.now, w = this.weather, k = 1 - Math.exp(-dt * 2.4), l = 1 - Math.exp(-dt * 7);
    for (const c of ['beams', 'smoke', 'crowd', 'colour'] as const) n[c] += (w[c] - n[c]) * k;
    n.light += (w.light - n.light) * l;
    this.crowd?.update(t, n.crowd); for (const m of this.mist) { m.update(t); m.uniforms.uOpacity.value = 0.34 * n.smoke; } for (const h of this.smoke) h.update(t);
    if (this.beam) {
      for (let i = 0; i < 4; i++) {
        const s = i % 2 ? 1 : -1, a = t * (0.16 + i * 0.03) + i * 1.7;
        dir.set(-s * (0.25 + 0.34 * Math.sin(a)), 1, 0.1 * Math.cos(a * 0.7)).normalize();
        this.beam.aim(i, [s * (17 + (i >> 1) * 9), 0.4, -40 - (i >> 1) * 8], dir, tint.set(i % 2 ? '#ffb27a' : '#9cc0ff'), 0.4 * n.beams * n.light);
      }
      this.beam.commit();
    }
    const { key } = this.arena;
    key.intensity = this.base.key * n.light; key.color.copy(this.base.colour).lerp(tint.set(w.tint), n.colour * 0.7);
    scene.environmentIntensity = this.base.env * (0.12 + 0.88 * n.light);
    cam.getWorldDirection(dir); const flat = Math.hypot(dir.x, dir.z) || 1;
    for (const r of this.rims) { const a = Math.acos(Math.min(1, Math.max(-1, (dir.x * r.x + dir.z * r.z) / flat))), k2 = Math.min(1, Math.max(0, (a - 0.35) / 0.5)); r.l.intensity = r.power * (0.15 + 0.85 * n.light) * (0.34 + 0.66 * k2 * k2 * (3 - 2 * k2)); }
    // now and then one of the fire bowls spits
    if (t > this.spark) { this.spark = t + 1.4 + this.rng.next() * 4; if (n.light > 0.5) { const x = this.rng.chance(0.5) ? 4.7 : -4.7; this.spit(fx, x, 1.5, -4.6); } }
  }

  private spit(fx: Fx, x: number, y: number, z: number) {
    const { x: gx, z: gz } = fx.group.position;
    fx.particles.burst(9, () => ({ sprite: 'spark', x: x - gx + this.rng.range(-0.2, 0.2), y, z: z - gz, vx: this.rng.range(-0.7, 1.1), vy: this.rng.range(1.2, 3.4), vz: this.rng.range(-0.5, 0.5), size: 0.045, life: this.rng.range(0.4, 1), color: '#ff9a3d', power: 2.8, gravity: 3.4, drag: 0.9, stretch: 0.2 }));
  }
  dispose() { this.group.removeFromParent(); this.d.dispose(); }
}
