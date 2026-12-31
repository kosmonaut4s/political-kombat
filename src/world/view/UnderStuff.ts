import { BufferAttribute, BufferGeometry, type Material, Mesh, MeshStandardMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { BENCH, PLATFORM, plays, type Room, STANDS } from '../under/area';
import { PLAN } from '../under/club';
import { JOINTS, UnderBand } from './UnderBand';
import { pieces } from './city/Pieces';

/** `grain` in tools/blender/kit.py: so many are 1 in the picture coordinates. */
const GRAIN = 8192;

/** What stands on every platform: benches, a kiosk and machines. It is the same everywhere, in the colours of the station, so there is one shape of it. */
export class UnderStuff {
  private band: ((name: string) => BufferGeometry) | null = null; private readonly bands = new Map<Mesh, UnderBand>();
  private solid: BufferGeometry | null = null; private panes: BufferGeometry | null = null; private asked = false; private gone = false;
  private readonly glass = new MeshStandardMaterial({ color: '#aab8dd', transparent: true, opacity: 0.1, roughness: 0.08, depthWrite: false });
  constructor(private readonly d: Disposer) { d.add(this.glass); d.add({ dispose: () => { this.gone = true; } }); }
  /** the benches of the hidden club */
  benches: BufferGeometry | null = null;
  get here(): boolean { return !!this.solid; }
  /** Called when somebody comes near: nobody needs it in the city. */
  load() {
    if (this.asked) return; this.asked = true;
    Promise.all([pieces('assets/under/platform.glb'), pieces('assets/under/band.glb')]).then(([of, band]) => {
      if (this.gone) return; const own = new Map<string, BufferGeometry>(); this.band = (name) => { let g = own.get(name); if (!g) { own.set(name, g = this.d.add(join([[band(name), 0]]))); const j = JOINTS[name as keyof typeof JOINTS] as readonly number[] | undefined; if (j) g.translate(-j[0], -j[1], -j[2]).computeBoundingSphere(); } return g; };
      const set = (names: readonly (readonly [string, readonly number[]])[]) => this.d.add(join(names.flatMap(([name, at]) => at.map((a) => [of(name), a] as const))));
      this.benches = set([['bench', PLAN.SEATS.at]]); this.solid = set([['bench', BENCH.at], ['machine', STANDS.vending.at], ['stall', STANDS.stall.at]]); this.panes = set([['machineglass', STANDS.vending.at], ['stallglass', STANDS.stall.at]]);
    }).catch((e: unknown) => { this.asked = false; console.warn('Die Bahnsteige ließen sich nicht einrichten.', e); });
  }
  /** Puts it into a hall that has none yet. */
  dress(hall: Mesh, r: Room) {
    if (!this.solid || !this.panes || !r.id || hall.children.length) return;
    const own = new Mesh(this.solid, hall.material as Material), panes = new Mesh(this.panes, this.glass); own.castShadow = own.receiveShadow = true; panes.renderOrder = 2;
    for (const m of [own, panes]) { m.position.set(r.x, r.floor + PLATFORM.high, r.z); m.rotation.y = Math.atan2(r.dx, r.dz); hall.add(m); }
    if (plays(r)) { const b = new UnderBand(r, this.band!, hall.material as Material); hall.add(b.group); this.bands.set(hall, b); }
  }
  /** Those who play go on with it. */
  play(time: number) { for (const [hall, b] of this.bands) if (hall.parent) b.play(time); else this.bands.delete(hall); }
}

/** One shape of several, each moved along the platform by so many metres, with what the material of the halls reads. */
function join(all: readonly (readonly [BufferGeometry, number])[]): BufferGeometry {
  const n = all.reduce((s, [g]) => s + g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), part = new Float32Array(n), shade = new Float32Array(n), idx: number[] = []; let o = 0;
  for (const [g, along] of all) {
    const { position: p, normal: q, uv: u, _part: k } = g.attributes; for (let i = 0; i < g.index!.count; i++) idx.push(g.index!.getX(i) + o);
    for (let i = 0; i < p.count; i++, o++) { pos.set([p.getX(i), p.getY(i), p.getZ(i) + along], o * 3); nor.set([q.getX(i), q.getY(i), q.getZ(i)], o * 3); uv.set([u.getX(i) / GRAIN, u.getY(i) / GRAIN], o * 2); part[o] = k.getX(i); shade[o] = 1 - k.getY(i) / 255; }
  }
  const g = new BufferGeometry(); for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aPart', part, 1], ['aShade', shade, 1]] as const) g.setAttribute(name, new BufferAttribute(list, size)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
