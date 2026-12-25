import { BufferAttribute, Group, PerspectiveCamera, SkinnedMesh, SphereGeometry, Vector3, Vector4 } from 'three';
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Scene } from 'three';
import { buildFighterDef } from '@/game/characters/derive';
import { Detail, refine } from '@/game/characters/detail';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { Bout, type BoutOptions } from '@/game/cinematic/Bout';
import { canPlay, MANNERS } from '@/game/cinematic/manners';
import { type Block, Performer, round } from '@/game/cinematic/Performer';
import { Timeline } from '@/game/cinematic/Timeline';
import { motion } from '@/game/animation/motion';
import type { Fx } from '@/game/effects/Fx';
import type { FighterFrame, FighterView } from '@/game/rendering/FighterView';
import { Puppet, readMotion } from './stage';

beforeAll(readMotion);

describe('timeline', () => {
  const log: string[] = [], note = (s: string) => () => { log.push(s); };
  it('runs moments in order and always ends a stretch with exactly 1', () => {
    log.length = 0;
    const u: number[] = [], t = new Timeline([{ at: 0.5, run: note('b') }, { at: 0, run: note('a') }, { at: 0.2, for: 0.35, run: (x) => u.push(x) }, { at: 0.5, run: note('c') }], 1, note('end'));
    for (let i = 0; i < 70; i++) t.update(1 / 60);
    expect(log).toEqual(['a', 'b', 'c', 'end']);
    expect(u[u.length - 1]).toBe(1); expect(u.every((x, i) => !i || x >= u[i - 1])).toBe(true); expect(u.filter((x) => x === 1)).toHaveLength(1);
    expect(t.done).toBe(true);
  });
  it('stands still while paused', () => {
    const t = new Timeline([], 1); t.paused = true; for (let i = 0; i < 200; i++) t.update(1 / 60);
    expect(t.t).toBe(0); expect(t.done).toBe(false);
  });
  it('leaves the same stage behind when it is skipped, without the noise on the way', () => {
    log.length = 0; let last = 0;
    const t = new Timeline([{ at: 0, for: 2, run: (x) => { last = x; } }, { at: 1, run: note('place') }, { at: 1, run: note('bang'), passing: true }, { at: 3, run: note('light') }], 4, note('end'));
    t.update(0.3); t.skip(); t.skip(); t.update(9);
    expect(log).toEqual(['place', 'light', 'end']); expect(last).toBe(1);
  });
});

/** A figure of the unit tests in the place of the one that needs a graphics card. */
class Double {
  puppet: Puppet; cfg; def; x = 0; y = 0;
  constructor(id: string, side: 0 | 1) {
    this.puppet = new Puppet(id); this.cfg = getCharacter(id); this.def = buildFighterDef(this.cfg);
    this.puppet.enter({ def: [this.def, this.def], rules: { roundsToWin: 1, time: 0, finishers: false } }, side);
  }
  get body() { return this.puppet.body; }
  get model() { return { rig: this.puppet.figure.rig }; }
  get eye() { return this.puppet.figure.height * 0.93; }
  get direction() { return this.body.facing; }
  update(i: FighterFrame) { this.body.update(i); this.puppet.group.updateMatrixWorld(true); this.x = this.body.x; this.y = this.body.y; }
  joint(n: string, out?: Vector3) { return this.puppet.joint(n, out); }
  addTo(_s: Scene) { /* nobody looks */ }
  dispose() { /* nothing to free */ }
  onHit(...a: [Parameters<FighterView['onHit']>[0], unknown, unknown]) { void a; }
  onBlock() { /* no sparks */ }
  onCatch() { return new Vector3(); }
  strikePoint() { return false; }
}
const actor = (id: string, side: 0 | 1 = 0) => new Performer(new Double(id, side) as unknown as FighterView, side);

const slides: string[] = []; afterAll(() => writeFileSync(process.env.SLIDES ?? '/dev/null', slides.join('\n')));
describe('performers', () => {
  it('everybody has gestures that exist', () => {
    for (const id of CHARACTER_IDS) { const m = MANNERS[id]; expect(m, id).toBeDefined(); for (const a of [...m.rest, ...m.fidget, ...m.present, m.taunt]) expect(canPlay(a), `${id}: ${a}`).toBe(true); expect(motion(m.gait)?.dist, `${id}: ${m.gait}`).toBeGreaterThan(0); }
  });

  it.each(CHARACTER_IDS.map((id) => [id]))('%s walks to a place, stops there and turns as told, with feet that stay where they are put', (id) => {
    const a = actor(id).place(-2.4, -1, Math.PI / 2), way: Record<'l' | 'r', Vector3[]> = { l: [], r: [] };
    let done = false, worst = 0;
    a.walk({ path: [{ x: 0, z: -0.4 }, { x: 1.6, z: 0.8 }], heading: -0.5, then: () => { done = true; } });
    let t = 0;
    for (; t < 14 && !(done && a.free); t += 1 / 60) {
      const x = a.x, z = a.z;
      a.update(1 / 60, t, [a]);
      worst = Math.max(worst, Math.hypot(a.x - x, a.z - z) * 60);
      if (t > 0.3) for (const s of ['l', 'r'] as const) way[s].push(a.view.joint(`ball_${s}`, new Vector3()));
    }
    // one foot always carries the body: whichever of the two is slower must not move at all
    const pace = (w: Vector3[], i: number) => Math.hypot(w[i].x - w[i - 1].x, w[i].z - w[i - 1].z) * 60, slow = way.l.slice(1).map((_, i) => Math.min(pace(way.l, i + 1), pace(way.r, i + 1)));
    const slide = slow.reduce((a, b) => a + b, 0) / slow.length, high = slow.sort((a, b) => a - b)[Math.floor(slow.length * 0.95)];
    slides.push(`${id} ${slide.toFixed(3)} ${high.toFixed(3)} ${t.toFixed(1)}`);
    expect(done, `${id} has not arrived after ${t.toFixed(1)} s`).toBe(true);
    expect(Math.hypot(a.x - 1.6, a.z - 0.8)).toBeLessThan(0.05); expect(Math.abs(round(a.heading + 0.5))).toBeLessThan(0.02);
    expect(worst, 'metres a second').toBeLessThan(2.6);
    expect(slide, 'metres a second the foot that carries slides').toBeLessThan(0.15);
  });

  it('goes round people and things that stand in the way', () => {
    const a = actor('merz').place(-3, 0, Math.PI / 2), b = actor('gysi', 1).place(-1, 0.05), c = actor('weidel').place(1.2, -0.1), blocks: Block[] = [{ x: 2.6, z: 0, r: 0.6 }];
    let done = false, near = 9, thing = 9;
    a.walk({ path: [{ x: 4.4, z: 0 }], then: () => { done = true; } });
    for (let t = 0; t < 16 && !done; t += 1 / 60) {
      for (const p of [a, b, c]) p.update(1 / 60, t, [a, b, c], blocks);
      for (const p of [b, c]) near = Math.min(near, Math.hypot(a.x - p.x, a.z - p.z));
      thing = Math.min(thing, Math.hypot(a.x - 2.6, a.z));
    }
    expect(done).toBe(true); expect(near).toBeGreaterThan(0.52); expect(thing).toBeGreaterThan(0.78);
    expect(Math.hypot(b.x + 1, b.z - 0.05), 'who stands does not have to move').toBeLessThan(0.03);
  });

  it('plays a gesture once and says when it is over', () => {
    const a = actor('scholz').place(0, 0); let n = 0;
    a.play('adjust', { then: () => n++ }); expect(a.playing).toBe('adjust');
    for (let t = 0; t < 6; t += 1 / 60) a.update(1 / 60, t, [a]);
    expect(n).toBe(1); expect(a.playing).toBeNull(); expect(a.free).toBe(true);
    a.play('no such thing', { then: () => n++ }); expect(n).toBe(2);
  });
});

describe('sparring', () => {
  const none = new Proxy(() => none, { get: (_, k): unknown => (k === Symbol.toPrimitive ? () => 0 : none), apply: (): unknown => none, set: () => true }) as unknown as Fx;
  it.each([[1], [2], [3], [4]])('is a real exchange of blows that comes to an end where both can go on from (seed %i)', (seed) => {
    const a = actor('habeck'), b = actor('lindner', 1), heard: string[] = [];
    let blows = 0, far = 0, high = 0;
    const o: BoutOptions = { at: { x: 1.5, z: -3.5 }, seed, skill: 0.62, seconds: 7, room: 1.2, onBlow: () => blows++ };
    a.place(Bout.corner(o, 0).x, o.at.z, Math.PI / 2); b.place(Bout.corner(o, 1).x, o.at.z, -Math.PI / 2);
    const m = new Bout(a, b, o);
    let t = 0;
    for (; t < 20 && !m.done; t += 1 / 60) {
      m.update(1 / 60, t, none, (id) => heard.push(id));
      const r = m.reach(); far = Math.max(far, Math.abs(a.x - o.at.x), Math.abs(b.x - o.at.x)); high = Math.max(high, r.top);
      expect(Number.isFinite(r.x + r.span)).toBe(true);
    }
    expect(m.done, 'it ends').toBe(true); expect(blows).toBeGreaterThan(2); expect(heard.some((x) => /^(block|hit)/.test(x))).toBe(true);
    expect(far, 'metres from the middle').toBeLessThan(3.4); expect(high, 'metres above standing').toBeLessThan(1.8);
    expect(a.engaged).toBeNull(); expect(b.engaged).toBeNull();
    // both walk away from where the fight has left them, without a jump
    const x = a.x, z = a.z; a.update(1 / 60, t, [a, b]); expect(Math.hypot(a.x - x, a.z - z)).toBeLessThan(0.05);
  });
});

describe('levels of detail', () => {
  const ball = () => {
    const g = new SphereGeometry(0.4, 96, 72), n = g.attributes.position.count;
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(n * 4), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(n * 4).fill(0.25), 4));
    const m = new SkinnedMesh(g); m.name = 'm_body'; return m;
  };
  it('adds coarser lists of the same corners, one after the other', async () => {
    const m = ball(), all = m.geometry.index!.count, scene = new Group(); scene.add(m);
    await refine(scene);
    const l = m.geometry.userData.detail as { start: number; count: number; off: number }[], index = m.geometry.index!;
    expect(l.length).toBeGreaterThan(2); expect(l[0]).toEqual({ start: 0, count: all, off: 0 });
    for (let i = 1; i < l.length; i++) { expect(l[i].start).toBe(l[i - 1].start + l[i - 1].count); expect(l[i].count).toBeLessThan(l[i - 1].count * 0.81); expect(l[i].count % 3).toBe(0); }
    expect(index.count).toBe(l[l.length - 1].start + l[l.length - 1].count);
    for (let i = 0; i < index.count; i++) if (index.getX(i) >= m.geometry.attributes.position.count) throw new Error(`corner ${i} does not exist`);
    await refine(scene); expect(m.geometry.index!.count, 'a second time changes nothing').toBe(index.count);
  });
  it('shows everything close up, less from afar and never anything in between two lists', async () => {
    const m = ball(), scene = new Group(), pelvis = new Group(); scene.add(m); await refine(scene);
    const d = new Detail([m]); d.follow(pelvis);
    const l = m.geometry.userData.detail as { start: number; count: number }[], cam = new PerspectiveCamera(35, 16 / 9, 0.1, 400), gl = { getCurrentViewport: (v: Vector4) => v.set(0, 0, 1920, 1080) };
    const at = (z: number) => { cam.position.set(0, 0, z); cam.updateMatrixWorld(); (m.onBeforeRender as unknown as (...a: unknown[]) => void)(gl, null, cam); const r = m.geometry.drawRange; expect(l.some((x) => x.start === r.start && x.count === r.count)).toBe(true); return r.count; };
    const seen = [1.2, 3, 6, 12, 30, 80].map(at);
    expect(seen[0]).toBe(l[0].count); expect(seen[5]).toBe(l[l.length - 1].count);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1]);
    expect(m.frustumCulled).toBe(true);
  });
});
