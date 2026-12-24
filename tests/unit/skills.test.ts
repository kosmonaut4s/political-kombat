import { Vector3 } from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { Btn, type MatchState } from '@/game/combat/types';
import { AZURE, GOLD, GREEN, LAVA } from '@/game/effects/skills/given';
import type { Anchors } from '@/game/effects/skills/look';
import { LOOKS, lookOf } from '@/game/effects/skills/looks';
import { rng } from '@/game/effects/skills/noise';
import { Easel, type Mark } from './easel';
import { Puppet, readMotion, type Shown, Stage } from './stage';

const { SPECIAL, RIGHT, DOWN, LP, HP } = Btn;
const SPECIALS = [['sp0', 0], ['sp1', RIGHT], ['sp2', DOWN]] as const, FOE = (id: string) => (id === 'merkel' ? 'merz' : 'merkel');
const puppets = new Map<string, Puppet>(), puppet = (id: string) => { let p = puppets.get(id); if (!p) { p = new Puppet(id); puppets.set(id, p); } return p; };

beforeAll(() => { readMotion(); });
// sparks are scattered at random: the same scatter every time
beforeEach(() => { vi.spyOn(Math, 'random').mockImplementation(rng(7)); });
afterEach(() => { vi.restoreAllMocks(); });

const p = new Vector3(), way = new Vector3(), q = new Vector3();
function toLine(m: Mark, from: Vector3, to: Vector3): number {
  p.set(m.x, m.y, m.z); way.copy(to).sub(from);
  return p.distanceTo(q.copy(from).addScaledVector(way, Math.min(1, Math.max(0, p.clone().sub(from).dot(way) / Math.max(1e-9, way.lengthSq())))));
}
const BONES = (a: Anchors) => [[a.hips, a.chest], [a.chest, a.head], [a.chest, a.elbow], [a.elbow, a.hand], [a.hand, a.tip], [a.chest, a.offElbow], [a.offElbow, a.off], [a.hips, a.knee], [a.knee, a.foot], [a.hips, a.offKnee], [a.offKnee, a.offFoot]] as const;
/** Metres from something that is drawn to the bones of a figure or to what it holds. */
const toBody = (m: Mark, a: Anchors) => Math.min(...BONES(a).map(([x, y]) => toLine(m, x, y)));
const from = (m: Mark, t: Vector3) => Math.hypot(m.x - t.x, m.y - t.y, m.z - t.z);
const mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / Math.max(1, l.length), most = (l: number[]) => Math.max(0, ...l);
const START = -0.7;

interface Picture { now: Shown; marks: Mark[]; e: Easel; i: number; cast: Mark[]; flight: Mark[]; burst: Mark[]; me: Anchors; foe: Anchors }
interface Play { gap?: number; frames?: number; theirs?: (i: number) => number; setup?: (s: MatchState) => void; quality?: 'LOW' | 'HIGH' }
/** Plays one attack of the first fighter and shows what is drawn in every picture. `see` returns true when it has seen enough. */
function play(id: string, foe: string, mine: (i: number) => number, see: (x: Picture, st: Stage) => boolean | void, { gap = 1.4, frames = 130, theirs = () => 0, setup, quality = 'HIGH' }: Play = {}) {
  const st = new Stage(puppet(id), puppet(foe), gap, setup), e = new Easel(st, quality), by = (l: Mark[], k: Mark['by']) => l.filter((m) => m.by === k);
  for (let i = 0; i < frames; i++) {
    const now = st.tick(mine(i), theirs(i)), marks = e.paint(now);
    if (see({ now, marks, e, i, cast: by(marks, 'cast'), flight: by(marks, 'flight'), burst: by(marks, 'burst'), me: e.actors[0].at, foe: e.actors[1].at }, st)) return;
  }
}
const press = (mask: number) => (i: number) => (i >= 3 && i < 6 ? mask : 0);
const of = (l: Mark[], ...kinds: string[]) => l.filter((m) => kinds.includes(m.kind));

describe('effects of all skills', () => {
  it('every special and every finisher has a look of its own, and what strikes shows its contact', () => {
    const used = new Set<string>();
    for (const c of CHARACTER_IDS.map(getCharacter)) {
      for (const m of [...c.specials, ...c.combos.flatMap((r) => (r.ender ? [r.ender] : []))]) {
        expect(lookOf(m), `${c.id} ${m.name}`).toBeDefined(); used.add(m.look!);
        expect(lookOf(m)!.cast ?? lookOf(m)!.flight, `${c.id} ${m.name}: nothing is seen while it runs`).toBeDefined();
        if (m.hits.length || m.projectile) expect(lookOf(m)!.hit, `${c.id} ${m.name}: nothing is seen at the contact`).toBeDefined();
      }
      if (c.answer?.look) used.add(c.answer.look);
      for (const f of c.finishers) { expect(LOOKS[f.look]?.hit, `${c.id} ${f.name}`).toBeDefined(); used.add(f.look); }
    }
    expect(Object.keys(LOOKS).filter((k) => !used.has(k)), 'looks nobody uses').toEqual([]);
  });

  it.each(CHARACTER_IDS)('%s: what a special draws hangs on the bones', (id) => {
    for (const [name, mask] of SPECIALS) {
      const been: Vector3[] = [];
      let pictures = 0;
      play(id, FOE(id), press(SPECIAL | mask), ({ now, cast, e, i, me: at }) => {
        const f = now.s.f[0], m = f.state === 'ATTACKING' ? e.actors[0].def.moves[f.move!] : undefined, mine = cast.filter((x) => x.kind !== 'lamp');
        been.unshift(at.tip.clone()); been.length = Math.min(been.length, 24);
        if (!m || !mine.length) return;
        // a trail lies where fist, foot or tool have just been, light from above and marks on the floor belong to whoever stands there, and a dash or a passage lies on the way that was gone
        const lies = (x: Mark) => Math.abs(x.x - at.floor.x), onWay = (x: Mark) => Math.hypot(Math.max(0, Math.min(START, at.floor.x) - x.x, x.x - Math.max(START, at.floor.x)), Math.max(0, x.y - at.tall), Math.max(0, Math.abs(x.z) - 0.6));
        const off = (x: Mark) => Math.min(toBody(x, at), ...been.map((t) => from(x, t)), x.y < 0.12 || x.kind === 'cone' ? lies(x) : 9, m.teleport || m.anim === 'rush' ? onWay(x) : 9);
        const far = mine.map(off).sort((a, b) => a - b), where = `${name} ${m.look}, picture ${i}`;
        pictures++;
        expect(far[0], `${where}: nearest mark, metres from the body`).toBeLessThan(0.3);
        expect(far[far.length >> 1], `${where}: middle of all marks`).toBeLessThan(0.7);
        expect(far[far.length - 1], `${where}: farthest mark`).toBeLessThan(1.6);
      }, { setup: (s) => { s.f[0].x = START; s.f[1].x = START + 1.4; } });
      expect(pictures, `${id} ${name}`).toBeGreaterThan(20);
    }
  });

  it.each(CHARACTER_IDS)('%s: a contact is drawn and lit where the blow meets the body of the opponent', (id) => {
    for (const [name, mask] of SPECIALS) for (const gap of [0.95, 1.3, 2.2, 3.2]) {
      play(id, FOE(id), press(SPECIAL | mask), ({ now, burst, e, i, foe }) => {
        for (const h of now.events) if (h.t === 'hit' && h.by === 0) {
          const m = e.actors[0].def.moves[h.move], where = `${name} ${m.look}, ${gap} m, picture ${i}`, mine = burst.filter((x) => !['lamp', 'thrown'].includes(x.kind) && x.y > 0.12);
          expect(mine.length, where).toBeGreaterThan(0);
          expect(Math.min(...mine.map((x) => toBody(x, foe))), `${where}: from the opponent, metres`).toBeLessThan(0.45);
          if (!m.projectile) expect(Math.min(...mine.map((x) => Math.hypot(x.x - e.struck.x, x.y - e.struck.y))), `${where}: from the striking point, metres`).toBeLessThan(0.12);
          const lamps = of(burst, 'lamp').map((l) => ({ ...l, z: 0 }));
          expect(lamps.length, `${where}: light`).toBeGreaterThan(0);
          expect(Math.min(...lamps.map((x) => toBody(x, foe))), `${where}: light, metres from the opponent`).toBeLessThan(0.75);
        }
      }, { gap });
    }
  });

  it.each(CHARACTER_IDS)('%s: an interrupted special takes its effect with it', (id) => {
    for (const [name, mask] of SPECIALS) {
      let cut = -1, before = 0, left = 0;
      play(id, FOE(id), press(SPECIAL | mask), ({ now, cast, e, i }, st) => {
        const f = now.s.f[0], m = f.state === 'ATTACKING' ? e.actors[0].def.moves[f.move!] : undefined, mine = cast.filter((x) => x.kind !== 'thrown');
        if (cut < 0 && m && f.mf >= Math.max(8, Math.min(m.startup, m.projectile?.at ?? 99) - 2)) {
          before = mine.length; cut = i;
          Object.assign(st.s.f[0], { state: 'HITSTUN', sf: 0, stun: 40, move: null, mf: 0, y: 0, vx: 0, vy: 0 });
        } else if (cut >= 0 && i === cut + 12) { left = mine.length; return true; }
        return false;
      });
      expect(before, `${name}: drawn before`).toBeGreaterThan(0);
      expect(left, `${name}: still drawn 12 pictures later`).toBe(0);
    }
  });

  it.each(CHARACTER_IDS)('%s: every special is seen on the lowest quality as well', (id) => {
    for (const [name, mask] of SPECIALS) {
      let cast = 0, met = 0, hits = 0;
      play(id, FOE(id), press(SPECIAL | mask), (x) => {
        cast = Math.max(cast, x.cast.length + x.flight.length);
        for (const h of x.now.events) if (h.t === 'hit' && h.by === 0) { hits++; if (x.burst.length > 0) met++; }
      }, { gap: 1.1, quality: 'LOW' });
      expect(cast, `${name}: while it runs`).toBeGreaterThan(3);
      expect(met, `${name}: contacts`).toBe(hits);
    }
  });

  it.each(CHARACTER_IDS)('%s: at another place of the stage exactly the same is drawn there', (id) => {
    const MOVE = 1.7;
    for (const [name, mask] of SPECIALS) {
      const st = new Stage(puppet(id), puppet(FOE(id)), 1.4), here = new Easel(st), there = new Easel(st, 'HIGH', MOVE);
      for (let i = 0; i < 90; i++) {
        const now = st.tick(press(SPECIAL | mask)(i), 0), [a, b] = [here, there].map((e) => { vi.spyOn(Math, 'random').mockImplementation(rng(i + 5)); return e.paint(now); });
        expect(b.map((m) => m.kind), `${name}, picture ${i}`).toEqual(a.map((m) => m.kind));
        const off = a.map((m, k) => Math.hypot(b[k].x - m.x - MOVE, b[k].y - m.y, b[k].z - m.z));
        expect(Math.max(0, ...off), `${name}, picture ${i}: ${a[off.indexOf(Math.max(...off))]?.kind}`).toBeLessThan(0.001);
      }
    }
  });
});

describe('the four supplied skills', () => {
  it('Kanzlerblock: energy at the hands, a shield in front of the chest that takes a blow, a pressure wave, and it goes in sparks', () => {
    expect(lookOf(getCharacter('scholz').specials[2])).toBe(LOOKS.block); expect(LOOKS.block.tint).toBe(AZURE);
    const wave: number[] = []; let hands = 0, shield = 0, felt = 0, sparks = 0, met = -1;
    play('scholz', 'merkel', press(SPECIAL | DOWN), ({ now, cast, burst, e, i, me }) => {
      const f = now.s.f[0], m = f.state === 'ATTACKING' ? e.actors[0].def.moves[f.move!] : undefined, [s] = of(cast, 'shield');
      if (m && f.mf < m.startup * 0.5 && of(cast, 'glow').some((x) => from(x, me.hand) < 0.12) && of(cast, 'glow').some((x) => from(x, me.off) < 0.12)) hands++;
      if (m && s && met < 0) { shield++; expect((s.x - me.chest.x) * me.dir, `picture ${i}: the shield stands in front of the chest`).toBeGreaterThan(0.2); expect((s.x - me.chest.x) * me.dir).toBeLessThan(0.65); expect(Math.abs(s.y - me.chest.y), `picture ${i}: at its height`).toBeLessThan(0.4); }
      // the blow of the opponent goes into the shield and does not end the attack
      if (now.events.some((x) => x.t === 'armor' && x.who === 0)) { felt++; expect(f.state).toBe('ATTACKING'); expect(burst.length, 'the shield answers the blow').toBeGreaterThan(0); }
      if (met < 0 && now.events.some((x) => x.t === 'hit' && x.by === 0)) met = i;
      if (met >= 0) { wave.push(most(of(burst, 'ring').map((x) => x.r))); if (i < met + 40) sparks += of(cast, 'thrown').length; }
    }, { gap: 1.25, theirs: (i) => (i >= 6 && i < 8 ? LP : 0) });
    expect(hands, 'pictures with energy at both hands').toBeGreaterThan(3); expect(shield).toBeGreaterThan(5); expect(felt, 'blows taken by the shield').toBe(1);
    expect(met, 'it has met the opponent').toBeGreaterThan(0);
    expect(most(wave) - wave[0], 'the pressure wave runs outwards, metres').toBeGreaterThan(0.5); expect(sparks, 'the shield breaks up into sparks').toBeGreaterThan(8);
  });

  it('Grüner Wirbel: wind and leaves round the body, it travels to the opponent, a green wave breaks loose, the opponent is thrown', () => {
    expect(lookOf(getCharacter('habeck').specials[0])).toBe(LOOKS.spiral); expect(LOOKS.spiral.tint).toBe(GREEN);
    let round = 0, leaves = 0, met = -1, last = -9, flown = 0; const wave: number[] = [], states = new Set<string>();
    play('habeck', 'merkel', press(SPECIAL), ({ now, cast, flight, burst, i, me }) => {
      const [pr] = now.s.proj, h = of(cast, 'helix');
      if (h.length && !pr && met < 0 && now.s.f[0].state === 'ATTACKING') { round++; leaves = Math.max(leaves, of(cast, 'leaf').length); expect(most(h.map((x) => Math.abs(x.x - me.hips.x))), `picture ${i}: the whirl is round the body`).toBeLessThan(0.35); }
      if (pr && of(flight, 'helix').length) {
        const x = mean(of(flight, 'helix').map((v) => v.x));
        // it starts at the body and never leaps
        if (last > -9) expect(Math.abs(x - last), `picture ${i}: metres per picture`).toBeLessThan(0.25);
        last = x; flown++;
        if (pr.age > 14) expect(Math.abs(x - pr.x), `picture ${i}: the whirl is where the blow is`).toBeLessThan(0.12);
      }
      if (met < 0 && now.events.some((x) => x.t === 'hit' && x.by === 0)) met = i;
      if (met >= 0) { wave.push(most(of(burst, 'ring').map((x) => x.r))); states.add(now.s.f[1].state); }
    }, { gap: 3 });
    expect(round, 'pictures round the body').toBeGreaterThan(6); expect(leaves).toBeGreaterThan(10); expect(flown).toBeGreaterThan(12); expect(met).toBeGreaterThan(0);
    expect(most(wave) - wave[0], 'the wave runs outwards, metres').toBeGreaterThan(0.8); expect([...states].some((x) => x === 'HITSTUN' || x === 'LAUNCHED'), 'the opponent reacts').toBe(true);
  });

  it('Schwarzfels-Schlag: rocks gather at the fist and go along with it, a dark trail, splinters and a crack in the floor, the opponent flies', () => {
    expect(lookOf(getCharacter('merz').specials[2])).toBe(LOOKS.rock); expect(LOOKS.rock.tint).toBe(LAVA);
    const near: number[] = [], tips: Vector3[] = []; let trail = 0, met = -1, foot = 0, splinters = 0, crack = 0, launched = false, wave = 0;
    play('merz', 'merkel', press(SPECIAL | DOWN), ({ now, cast, burst, e, i, me, foe }) => {
      const f = now.s.f[0], m = f.state === 'ATTACKING' ? e.actors[0].def.moves[f.move!] : undefined, rocks = of(cast, 'rock');
      if (m && met < 0 && rocks.length && f.mf <= m.startup) { near.push(mean(rocks.map((x) => from(x, me.tip)))); tips.push(me.tip.clone()); }
      if (m && f.mf > m.startup * 0.6 && of(cast, 'band').length) trail++;
      if (met < 0 && now.events.some((x) => x.t === 'hit' && x.by === 0)) { met = i; foot = foe.floor.x; }
      if (met >= 0) {
        splinters = Math.max(splinters, of(burst, 'rock').length); wave = Math.max(wave, ...of(burst, 'ring').filter((x) => x.y < 0.12).map((x) => x.r));
        for (const c of of(burst, 'crack')) { crack++; expect(Math.abs(c.x - foot), 'the floor breaks where the opponent stood').toBeLessThan(0.7); }
        launched ||= now.s.f[1].state === 'LAUNCHED';
      }
    }, { gap: 1.2 });
    expect(near.length).toBeGreaterThan(8); expect(near[0] - near[near.length - 1], 'the rocks close in on the fist, metres').toBeGreaterThan(0.1); expect(most(near.slice(-4)), 'at the blow they are at the fist').toBeLessThan(0.55);
    expect(tips[0].distanceTo(tips[tips.length - 1]), 'way of the fist, metres').toBeGreaterThan(0.3);
    expect(trail, 'pictures with a trail').toBeGreaterThan(3); expect(splinters).toBeGreaterThan(20); expect(crack).toBeGreaterThan(10); expect(wave, 'wave over the floor, metres').toBeGreaterThan(1.4); expect(launched).toBe(true);
  });

  it('Kanzler-Konter: gold round the whole body, the blow is caught, the picture stands still, and a golden wave answers', () => {
    expect(lookOf(getCharacter('merkel').specials[2])).toBe(LOOKS.riposte); expect(LOOKS.riposte.tint).toBe(GOLD); expect(LOOKS.riposte.punch, 'jolt of the camera').toBeGreaterThan(0.5);
    let low = 9, high = 0, caught = -1, still = 0, met = -1, grip = 9; const wave: number[] = [];
    play('merkel', 'merz', press(SPECIAL | DOWN), ({ now, cast, burst, i, me }, st) => {
      if (caught < 0 && now.s.f[0].state === 'ATTACKING') for (const x of cast) if (x.kind !== 'lamp') { low = Math.min(low, x.y); high = Math.max(high, x.y); }
      if (now.events.some((x) => x.t === 'parry' && x.who === 0)) { caught = i; expect(burst.length, 'light at the hand that catches').toBeGreaterThan(0); grip = Math.min(...of(burst, 'ring', 'glow').map((x) => Math.hypot(x.x - st.p[0].body.catch.at.x, x.y - st.p[0].body.catch.at.y))); }
      if (caught >= 0 && met < 0 && now.s.freeze > 0) still++;
      if (caught >= 0 && met < 0 && now.events.some((x) => x.t === 'hit' && x.by === 0)) met = i;
      if (met >= 0) wave.push(most(of(burst, 'ring').filter((x) => x.y < 0.12).map((x) => x.r)));
      expect(me.tall).toBeGreaterThan(1.5);
    }, { gap: 0.95, theirs: (i) => (i >= 9 && i < 12 ? HP : 0) });
    expect(low, 'from the feet').toBeLessThan(0.2); expect(high, 'to the head').toBeGreaterThan(1.4);
    expect(caught, 'the blow was caught').toBeGreaterThan(0); expect(grip, 'light at the hand, metres').toBeLessThan(0.1); expect(still, 'pictures that stand still').toBeGreaterThanOrEqual(12);
    expect(met, 'the answer has met').toBeGreaterThan(caught); expect(most(wave), 'golden wave over the floor, metres').toBeGreaterThan(2);
  });
});
