import { BufferAttribute, BufferGeometry, CylinderGeometry, DefaultLoadingManager, Float32BufferAttribute, Mesh, type Object3D, Sphere, type Texture, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Disposer } from '@/game/arenas/kit';
import { readSheet } from '@/game/engine/assets';
import { assetUrl } from '@/services/assetUrl';
import { CLOCK } from '../../city/life';
import { CLOCK_Y, DRUM, GLOBE, local, moment, ringTurn } from '../../city/worldClock';
import { CELLS, CHUNK, type Chunk, chunkOf } from '../../core/chunk';
import { Hologram } from './Hologram';
import { life } from './LifeField';
import { type Frame, type Layer, type Shared, uStill } from './shared';
import { BEAMS, beams, LIT, metalAndEnamel, rose } from './WorldClockLook';

/** Metres from the player up to which it is there, and from the camera up to which its light on the ground is drawn. */
const SIGHT = 420, SHINE = 260;
/** Nobody has wound it up: it has stopped at five to twelve. */
const STOPPED = 11 + 55 / 60;
const SHEETS = ['light', 'names'] as const, PARTS = ['clock', 'hours', 'planets'] as const;

/**
 * The Weltzeituhr on Alexanderplatz. Its form and its light come from Blender (tools/worldclock); the ring with the hours shows the real time in all 24 fields, and the planets go around once a minute.
 * As long as nobody has wound it up it stands still at five to twelve, and the light above it only stutters. What happens when is in city/worldClock.ts and the same for everybody.
 */
export class WorldClock implements Layer {
  private readonly d = new Disposer();
  /** Seconds by which everybody sets their clocks; the session puts in its own. */
  now: () => number = () => Date.now() / 1000;
  /** Seconds since it was wound up; -1: nobody has looked yet. */
  private woke = -1; private hour = STOPPED; private planets = 0; private flick = 0;
  private readonly hueA = new Vector3(); private readonly hueB = new Vector3(); private readonly beam = new Vector3(); private readonly out = { show: 0, hueA: this.hueA, hueB: this.hueB, beam: this.beam, spin: 0 };
  private readonly own; private readonly holo: Hologram; private readonly parts: Mesh[]; private readonly rays: Mesh; private readonly floor: Mesh; private readonly foot = new Vector3(CLOCK.x, CLOCK_Y, CLOCK.z);
  private readonly here = new Map<string, Chunk>(); private readonly sheets = new Map<string, Texture>();
  private coming?: Promise<void>; private gone = false; private drawn = 0;

  constructor(private readonly s: Shared) {
    const { d, foot } = this, num = (value: number) => ({ value }), sheet = () => ({ value: null as Texture | null });
    this.own = { uFoot: { value: foot }, uLight: sheet(), uNames: sheet(), uClock: num(0), uBroken: num(0), uMinute: num(99), uAsk: num(-1), uShow: num(0), uHueA: { value: this.hueA }, uHueB: { value: this.hueB }, uBeam: { value: this.beam }, uHour: num(STOPPED), uSpin: num(0), uGain: num(1) };
    const mesh = <T extends Object3D>(o: T, order = 0) => { o.matrixAutoUpdate = false; o.visible = false; o.renderOrder = order; s.world.add(o); return o; };
    // a speck of it is there from the beginning, so that its shaders are made while the city loads
    const speck = d.add(new BufferGeometry()); for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['color', 4]] as const) speck.setAttribute(name, new Float32BufferAttribute(new Float32Array(3 * n), n));
    const metal = metalAndEnamel(d, s, this.own); this.parts = PARTS.map(() => mesh(new Mesh(speck, metal))); for (const p of this.parts) p.matrix.setPosition(foot);
    const cone = (n: number) => { const g = n < BEAMS ? new CylinderGeometry(2.3, 0.16, 46, 8, 1, true).translate(0, 23, 0) : new CylinderGeometry(6.4, 2.7, 11.5, 40, 1, true).translate(0, DRUM.top + 5.7, 0); g.setAttribute('aN', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(n), 1)); return g; };
    this.rays = mesh(new Mesh(d.add(mergeGeometries(Array.from({ length: BEAMS + 1 }, (_, n) => cone(n)))), beams(d, s, this.own)), 12); this.rays.matrix.setPosition(foot); this.rays.frustumCulled = false;
    this.floor = mesh(new Mesh(d.add(new BufferGeometry()), rose(d, s, this.own)), 1); this.floor.geometry.boundingSphere = new Sphere(foot.clone(), LIT + 5);
    this.holo = new Hologram(d, s, this.own); this.quality(s);
  }

  private load() {
    return this.coming ??= (async () => {
      // whoever waits for the city waits until it stands there, not only until its files have come
      DefaultLoadingManager.itemStart('worldclock');
      const [{ scene }] = await Promise.all([new GLTFLoader().loadAsync(assetUrl('assets/worldclock/clock.glb')), this.dress(), this.holo.load()]); if (this.gone) return;
      PARTS.forEach((name, i) => {
        // back into metres: two of the three turn around the middle, and the shader wants to know how high something is
        const from = scene.getObjectByName(name) as Mesh, g = from.geometry, p = g.attributes.position, flat = new Float32Array(p.count * 3), v = new Vector3(); for (let k = 0; k < p.count; k++) v.fromBufferAttribute(p, k).multiplyScalar(from.scale.x).add(from.position).toArray(flat, k * 3);
        g.setAttribute('position', new BufferAttribute(flat, 3)); g.computeBoundingSphere(); this.d.add(g); this.parts[i].geometry = g; this.parts[i].castShadow = true;
      }); this.drawn = 1;
    })().catch((e: unknown) => console.error('Weltzeituhr', e)).finally(() => DefaultLoadingManager.itemEnd('worldclock'));
  }
  /** The sheets for this device; those that are there already stay. */
  private async dress() {
    const names = SHEETS.map((n) => (this.s.q.texture > 1024 ? n : `${n}-low`)), fresh = names.filter((n) => !this.sheets.has(n));
    const got = await Promise.all(fresh.map((n) => readSheet(assetUrl(`assets/worldclock/${n}.webp`), false))); for (const t of got) this.d.add(t).anisotropy = 8; if (this.gone) { this.d.dispose(); return; }
    await this.s.gr.upload(got); fresh.forEach((n, i) => this.sheets.set(n, got[i])); this.own.uLight.value = this.sheets.get(names[0]) ?? null; this.own.uNames.value = this.sheets.get(names[1]) ?? null;
  }
  quality(s: Shared) {
    const metal = this.parts[0].material as ReturnType<typeof metalAndEnamel>, fine = s.q.detail; if (('FINE' in metal.defines) !== fine) { metal.defines = fine ? { FINE: 1 } : {}; metal.needsUpdate = true; }
    this.holo.quality(s); if (this.coming) void this.coming.then(() => this.dress()).catch((e: unknown) => console.error('Weltzeituhr', e));
  }

  add(c: Chunk) {
    const reach = (at: number, i: number) => at + LIT > i * CHUNK && at - LIT < (i + 1) * CHUNK; if (!reach(CLOCK.x, c.cx) || !reach(CLOCK.z, c.cz)) return;
    this.here.set(`${c.cx},${c.cz}`, c); this.ground(); void this.load();
  }
  remove(key: string) { if (this.here.delete(key)) this.ground(); }
  /** The ground around it once more, a finger's breadth higher, for the windrose and all the light. */
  private ground() {
    const side = CHUNK / CELLS, at: number[] = [], index: number[] = [], { geometry } = this.floor;
    for (const { cx, cz, heights } of this.here.values()) for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      const x = cx * CHUNK + i * side, z = cz * CHUNK + j * side; if (Math.hypot(x + side / 2 - CLOCK.x, z + side / 2 - CLOCK.z) > LIT + 2) continue;
      const k = at.length / 3; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) at.push(x + u * side, heights[(j + v) * (CELLS + 1) + i + u] + 0.025, z + v * side); index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); geometry.setIndex(index);
  }
  hidden(): Object3D[] { return [this.floor, this.rays]; }

  /** Somebody wants to know what time it is somewhere else: the earth turns that city to the front. Null while the clock stands still. */
  ask(): { name: string; time: string } | null { return this.woke > 0 ? this.holo.ask(this.now()) : null; }
  /** It runs, and everybody can hear it. */
  get runs(): boolean { return this.woke > 0; }

  update({ dt, x, z, time, lens }: Frame) {
    const near = this.here.has(`${chunkOf(CLOCK.x)},${chunkOf(CLOCK.z)}`) && Math.hypot(x - CLOCK.x, z - CLOCK.z) < SIGHT, first = this.drawn < 3, { own } = this; if (first) this.drawn++;
    if (near) {
      const now = this.now(), still = uStill.value ? 0.3 : 1, on = life.at(CLOCK.x, CLOCK.z, 'klang', true) > 0.4, m = moment(now); this.woke = this.woke < 0 ? (on ? 99 : 0) : on ? Math.min(99, this.woke + dt) : Math.max(0, Math.min(this.woke, 12) - dt * 4);
      // the ring runs to the right time, forwards, the faster the further it has to go; the planets start slowly
      const right = local(now, 'Europe/Berlin').hour, goal = this.woke > 0 ? right : STOPPED, way = (((goal - this.hour) % 24) + 24) % 24, late = this.woke < 1.2 && this.woke > 0; this.hour = this.woke > 98 || way < 0.02 || (way > 23.9 && this.woke > 0) ? goal : late ? this.hour : (this.hour + Math.min(way, dt * (0.4 + way * 0.9))) % 24;
      const turn = ringTurn(now) + ((this.hour - right) * Math.PI) / 12; this.parts[1].matrix.makeRotationY(-turn).setPosition(this.foot); this.planets += dt * (Math.PI / 30) * Math.min(1, this.woke / 6) * (m.stage === 'burst' ? 3 : 1); this.parts[2].matrix.makeRotationY(this.planets).setPosition(this.foot); for (const p of this.parts) p.matrixWorldNeedsUpdate = true;
      // it tries again and again, for a moment only
      const beat = (time * 0.37) % 1, spark = Math.abs(Math.sin(Math.floor(time * 16) * 127.1)); this.flick = this.woke > 0 || beat > 0.42 ? 0 : (spark > 0.45 ? 0.35 + 0.65 * spark : 0.08) * (uStill.value ? 0.3 : 1);
      this.holo.update({ now, m, dt, woke: this.woke, flick: this.flick, lens, high: this.s.gr.gl.domElement.height, near }, this.out);
      own.uClock.value = this.woke; own.uBroken.value = this.woke > 0 ? 0 : this.flick > 0 ? still : 0; own.uMinute.value = m.minute; own.uAsk.value = this.holo.field; own.uShow.value = this.out.show; own.uHour.value = this.hour; own.uSpin.value = this.out.spin;
    } else for (const o of this.holo.all) o.visible = false;
    const eye = Math.hypot(lens.position.x - CLOCK.x, lens.position.y - CLOCK_Y - GLOBE.y / 2, lens.position.z - CLOCK.z); for (const p of this.parts) p.visible = near || first; this.floor.visible = (near && eye < SHINE) || first; this.rays.visible = (near && (this.woke > 0 || this.flick > 0)) || first; if (first) for (const o of this.holo.all) o.visible = true;
  }
  dispose() { this.gone = true; for (const o of [...this.parts, this.rays, this.floor, ...this.holo.all]) o.removeFromParent(); this.d.dispose(); }
}
