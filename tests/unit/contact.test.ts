import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { otherHand, reachOf, strokeOf } from '@/game/animation/aim';
import { type Limb, strikingLimb } from '@/game/animation/Animator';
import { BARREL, GONE, swell } from '@/game/animation/tool';
import { getCharacter } from '@/game/characters/roster';
import { Btn, type MoveDef } from '@/game/combat/types';
import { saluteLike } from './salute';
import { Puppet, readMotion, Stage } from './stage';

/**
 * Hits have to be seen where they are counted: whenever the simulation says that a blow has landed, the fist, the foot or the tool
 * on the picture touches the body of the opponent, whatever size the two of them have and however far apart they stand.
 */
const { LP, HP, LK, HK, DOWN, UP, LEFT, RIGHT, SPECIAL, BLOCK } = Btn;
type Keys = [mask: number, frames: number][];
const OTHER: Record<Limb, Limb> = { hand_l: 'hand_r', hand_r: 'hand_l', foot_l: 'foot_r', foot_r: 'foot_l' };
const p = new Vector3(), q = new Vector3();

/** The limb that strikes at this moment, with left and right as they are on the stage. */
function limbOf(a: Puppet, m: MoveDef, mf: number, facing: number): Limb {
  const main = strikingLimb(m, getCharacter(a.id)), l = otherHand(m, strokeOf(m, mf)) ? OTHER[main] : main;
  return facing < 0 ? OTHER[l] : l;
}
/** Middle of the fist or the sole; elbow or shoulder where these strike. */
function surface(a: Puppet, m: MoveDef, limb: Limb, facing: number): Vector3 {
  const s = limb.slice(-1), k = a.figure.rig.scale;
  if (m.anim === 'elbow') { a.joint(`lowerarm_${s}`, p).x += facing * 0.05 * k; return p; }
  if (m.anim === 'shoulder') { a.joint(`upperarm_${s}`, p).x += facing * 0.08 * k; return p; }
  a.joint(limb, p); a.joint(limb.startsWith('hand') ? `lowerarm_${s}` : `calf_${s}`, q);
  return p.add(q.sub(p).setLength(0.075 * k).negate());
}
/** Metres between what strikes and the body of the opponent: the fist, elbow or shoulder, and of a leg the whole shoe, the instep and the shin above it. */
function between(a: Puppet, b: Puppet, m: MoveDef, limb: Limb, facing: number): number {
  const { rig } = a.figure, k = rig.scale;
  if (!limb.startsWith('foot')) return b.body.solid(q.copy(surface(a, m, limb, facing)), 0.055 * k);
  const s = limb.slice(-1) as 'l' | 'r', sole = rig.limbs!.sole[s], { pos, turn } = rig.joints;
  let d = Infinity;
  for (const [part, joint] of [[sole.foot, `foot_${s}`], [sole.toe, `ball_${s}`]] as const) for (const x of part) d = Math.min(d, b.body.solid(p.copy(x).applyQuaternion(turn.get(joint)!).add(pos.get(joint)!).applyMatrix4(a.turned.matrixWorld), 0));
  for (const t of [0.7, 0.85, 1]) d = Math.min(d, b.body.solid(a.joint(`calf_${s}`, p).lerp(a.joint(limb, q), t), 0.045 * k));
  return d;
}
/** The head of a hammer as it is drawn: metres to the body of the opponent, and from its lowest edge to the ground; and what is seen of its shaft between fist and head. */
function hammer(a: Puppet, b: Puppet): { body: number; ground: number; shaft: number } {
  const { dir, go, half, thick, strikes } = a.body.tool, place = a.turned.matrixWorld, mid = a.body.toolEnd(new Vector3()), up = dir.clone().transformDirection(place), face = go.clone().transformDirection(place), side = new Vector3().crossVectors(up, face);
  const spot = (u: number, v: number, w: number) => p.copy(mid).addScaledVector(face, u * half).addScaledVector(up, v * thick).addScaledVector(side, w * thick);
  let body = Infinity, ground = Infinity;
  for (const [u, v, w, r] of BARREL) body = Math.min(body, b.body.solid(spot(u, v, w), r));
  for (const u of [-1, 1]) for (let i = 0; i < 12; i++) ground = Math.min(ground, spot(u, Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)).y);
  let shaft = Infinity; for (let l = 0.05; l < strikes - thick; l += 0.04) shaft = Math.min(shaft, b.body.solid(p.copy(mid).addScaledVector(up, l - strikes), 0.02));
  return { body, ground, shaft };
}
/** What is seen of a tool of any kind that is drawn at this size around the hand which holds it: metres to the trunk and the head of the opponent. */
function seen(a: Puppet, b: Puppet, size: number): number {
  const { tool } = a.body, place = a.turned.matrixWorld, up = tool.dir.clone().transformDirection(place), face = tool.go.clone().transformDirection(place), grip = a.body['grip'](new Vector3()), { r } = tool['tool']!;
  const from = (l: number, f: number, thick: number) => b.body['torso'](p.copy(grip).addScaledVector(up, l * size).addScaledVector(face, f * size), thick * size);
  let d = Infinity; for (let l = 0.2; l <= tool.length; l += 0.05) d = Math.min(d, from(l, 0, tool.thick > 0 ? 0.02 : r[l > tool.length * 0.8 ? 1 : 0]));
  if (tool.thick > 0) for (const f of [-1, -0.5, 0, 0.5, 1]) d = Math.min(d, from(tool.strikes, f * (tool.half - tool.thick * 0.5), tool.thick * 0.9));
  return d;
}
/** Plays the keys of both and calls back in every frame. */
function play(st: Stage, mine: Keys, theirs: Keys, see: (r: ReturnType<Stage['tick']>) => void) {
  const at = (keys: Keys, i: number) => { for (const [mask, n] of keys) { if (i < n) return mask; i -= n; } return 0; }, n = mine.reduce((s, [, f]) => s + f, 0);
  for (let i = 0; i < n; i++) see(st.tick(at(mine, i), at(theirs, i)));
}
const moveOf = (st: Stage, i: 0 | 1 = 0) => { const { move } = st.s.f[i]; return move ? st.env.def[i].moves[move] : undefined; };

interface Contact { what: string; gap: number }
/** Every blow that lands while the keys are played, with the smallest distance between what strikes and the body around that moment, in centimetres. */
function contacts(a: Puppet, b: Puppet, gap: number, keys: Keys): Contact[] {
  const st = new Stage(a, b, gap), out: Contact[] = [], open: { c: Contact; n: number }[] = [];
  let before = Infinity;
  play(st, keys, [], (r) => {
    const f = st.s.f[0], m = moveOf(st);
    if (!m || m.projectile || !m.hits.length) { before = Infinity; open.length = 0; return; }
    let d = Infinity;
    if (m.prop) {
      // a tool touches with its whole length, a hammer with its head
      const { dir, length, k, thick } = a.body.tool;
      if (k > 0 && thick > 0) d = hammer(a, b).body;
      else if (k > 0) { a.joint(`hand_${f.facing < 0 ? 'l' : 'r'}`, p); const way = dir.clone().transformDirection(a.turned.matrixWorld); for (let u = 0.3; u <= 1; u += 0.05) d = Math.min(d, b.body.solid(q.copy(p).addScaledVector(way, u * length), 0.05)); }
    } else d = between(a, b, m, limbOf(a, m, f.mf, f.facing), f.facing);
    d *= 100;
    for (const e of r.events) if (e.t === 'hit' && e.by === 0 && e.move === m.id) { const c = { what: `${m.id} (${m.anim}) from ${(st.s.f[1].x - f.x).toFixed(2)} m`, gap: Math.min(d, before) }; out.push(c); open.push({ c, n: m.prop ? 5 : 3 }); }
    for (const o of open) if (o.n-- > 0) o.c.gap = Math.min(o.c.gap, d);
    before = d;
  });
  return out;
}

const tap = (m: number, hold = 0): Keys => [[hold, hold ? 8 : 1], [m | hold, 3], [hold, 46]];
const STANDING: [Keys, number[]][] = [
  [[[LP, 3], [0, 5], [LP, 3], [0, 7], [LP, 3], [0, 40]], [0.85, 1.05, 1.3]],
  [tap(HP), [0.85, 1.15, 1.45]], [tap(LK), [0.85, 1.15, 1.5]], [tap(HK), [0.85, 1.2, 1.6]],
  [tap(LP, DOWN), [0.85, 1.15]], [tap(HP, DOWN), [0.85, 1.15]], [tap(LK, DOWN), [0.85, 1.2]], [tap(HK, DOWN), [0.85, 1.2]],
];
const JUMPING: [Keys, number[]][] = [[[[UP | RIGHT, 4], [0, 16], [HP, 3], [0, 40]], [2, 2.4]], [[[UP | RIGHT, 4], [0, 14], [HK, 3], [0, 40]], [2.1, 2.5]]];
const SPECIALS: Keys[] = [SPECIAL, SPECIAL | RIGHT, SPECIAL | DOWN].map((m) => [[0, 1], [m, 3], [0, 80]]);
/** What touches with something else than one fist or one foot: both feet on somebody's shoulders, a shoulder behind a shield of light, and the light itself. */
const ELSE = new Set(['stomp', 'shoulder', 'powerup']);

describe('blows land where the picture shows them', () => {
  beforeAll(() => { readMotion(); });

  it('knows how far every strike reaches', () => {
    const seen = new Map<string, number[]>(), far = new Puppet('merz');
    for (const id of ['merkel', 'trump', 'baerbock', 'gysi', 'lindner', 'scholz', 'weidel', 'zelensky']) {
      const a = new Puppet(id);
      for (const keys of [...STANDING.map(([k]) => k), ...SPECIALS]) {
        const st = new Stage(a, far, 7);
        play(st, keys, [], () => {
          const f = st.s.f[0], m = moveOf(st);
          if (!m || m.projectile || m.prop || !m.hits.length || m.kind === 'throw' || m.anim === 'stomp' || f.mf !== m.hits[0].at + 1) return;
          const x = (surface(a, m, limbOf(a, m, f.mf, f.facing), f.facing).x - f.x) * f.facing / a.figure.rig.scale;
          seen.set(m.anim, [...(seen.get(m.anim) ?? []), x - reachOf(m)]);
        });
      }
    }
    const off = [...seen].map(([anim, l]) => ({ anim, mean: l.reduce((s, x) => s + x, 0) / l.length, most: Math.max(...l.map(Math.abs)) }));
    expect(off.length).toBeGreaterThan(12);
    expect(off.filter((o) => Math.abs(o.mean) > 0.04 || o.most > 0.1)).toEqual([]);
    // ten seconds of computing: on a busy machine that takes longer than a test usually may
  }, 120_000);

  it.each([['merkel', 'merz'], ['merz', 'merkel'], ['baerbock', 'trump'], ['soeder', 'gysi'], ['scholz', 'putin'], ['lindner', 'weidel'], ['wagenknecht', 'soeder'], ['trump', 'lauterbach']])('%s touches %s', (one, two) => {
    const a = new Puppet(one), b = new Puppet(two), all: Contact[] = [];
    for (const [keys, gaps] of [...STANDING, ...JUMPING]) for (const g of gaps) all.push(...contacts(a, b, g, keys));
    for (const keys of SPECIALS) for (const g of [0.85, 1.3]) all.push(...contacts(a, b, g, keys).filter((c) => ![...ELSE].some((n) => c.what.includes(`(${n})`))));
    expect(all.length).toBeGreaterThan(24);
    expect(all.filter((c) => c.gap > 7)).toEqual([]);
  });

  it.each([['merz', 'scholz'], ['merz', 'soeder'], ['habeck', 'scholz'], ['habeck', 'merkel']])('the hammer of %s meets %s with its head and goes on into the ground, a guard holds it', (one, two) => {
    for (const gap of [0.85, 1.1, 1.4, 1.7]) for (const guard of [0, BLOCK]) {
      const a = new Puppet(one), b = new Puppet(two), st = new Stage(a, b, gap), what = `gap ${gap}, ${guard ? 'guard' : 'hit'}`, after: ReturnType<typeof hammer>[] = [];
      let met = false, touched = false, stop = 0, shift = 0;
      play(st, [[0, 1], [SPECIAL | DOWN, 3], [0, 70]], [[guard, 74]], (r) => {
        shift = Math.max(shift, Math.abs(a.body.x - r.s.f[0].x));
        const landed = r.events.some((e) => (e.t === 'hit' || e.t === 'block') && e.by === 0);
        if (landed) { met = true; touched = a.body.tool.touched; }
        if (!met || a.body.tool.k < 0.99) return;
        after.push(hammer(a, b)); if (r.s.freeze > 0) stop = after.length;
      });
      expect(touched, `${what}: touches in the picture of the hit`).toBe(true);
      // whoever is hit snaps back in the same picture, the hammer follows in the next ones
      const still = after.slice(0, stop).map((x) => x.body * 100).sort((x, y) => x - y);
      expect(after[0].body * 100, `${what}: from the body in the picture of the hit, cm`).toBeLessThan(8);
      expect(Math.abs(still[still.length >> 1]), `${what}: from the body while the picture stands still, cm`).toBeLessThan(4);
      expect(still[0], `${what}: inside the body while the picture stands still, cm`).toBeGreaterThan(-8);
      expect(Math.min(...after.slice(0, stop).map((x) => x.shaft)) * 100, `${what}: the shaft does not hit, cm`).toBeGreaterThan(-1);
      expect(shift * 100, `${what}: drawn further away than the fight says, cm`).toBeLessThan(15);
      const low = Math.min(...after.map((x) => x.ground)) * 100;
      if (guard) expect(low, `${what}: held above the ground, cm`).toBeGreaterThan(50); else { expect(low, `${what}: down on the ground, cm`).toBeLessThan(2); expect(low, `${what}: not through the ground, cm`).toBeGreaterThan(-7); }
    }
  });

  it.each(['merkel', 'merz', 'soeder', 'gysi', 'zelensky'])('whoever jumps onto %s lands on the shoulders with both feet and gets off again', (foe) => {
    for (const gap of [0.85, 1.3, 1.9]) for (const guard of [0, BLOCK, DOWN, DOWN | BLOCK]) {
      const a = new Puppet('baerbock'), b = new Puppet(foe), st = new Stage(a, b, gap), soles: number[] = [], heads: number[] = [];
      let from = 0, how = '';
      play(st, [[0, 1], [SPECIAL | DOWN, 3], [0, 90]], [[guard, 94]], (r) => {
        for (const e of r.events) if ((e.t === 'hit' || e.t === 'block') && e.by === 0) { from = r.s.f[0].x; how = e.t; }
        if (!from || r.s.freeze === 0 || r.s.freeze > 11) return;
        for (const s of ['l', 'r']) { a.joint(`foot_${s}`, p).y -= 0.085 * a.figure.rig.scale; soles.push(b.body.solid(q.copy(p), 0.02) * 100); heads.push(p.y - b.joint('pelvis').y); }
      });
      // it comes from above: whoever ducks behind their guard is hit all the same
      expect(how, `gap ${gap}, guard ${guard}`).toBe(guard === BLOCK ? 'block' : 'hit');
      expect(soles.length, `gap ${gap} landed`).toBeGreaterThan(4);
      // shoulders that give way are followed within two or three pictures
      expect(soles.sort((x, y) => x - y)[soles.length >> 1], `gap ${gap}: soles above the body, cm`).toBeLessThan(8);
      expect(soles.at(-1), `gap ${gap}: soles above the body at most, cm`).toBeLessThan(12);
      expect(Math.min(...heads), `gap ${gap}: height above the hips`).toBeGreaterThan(0.3);
      expect(st.s.f[0].x - from, `gap ${gap}: jumped off`).toBeGreaterThan(0.6);
    }
  });

  it('whoever jumps at somebody who is not there comes down on the floor', () => {
    const a = new Puppet('baerbock');
    for (const gap of [2.8, 3, 3.4, 4.5]) {
      let before = 0, step = 0, sole = 9;
      play(new Stage(a, new Puppet('merkel'), gap), [[0, 1], [SPECIAL | DOWN, 3], [0, 70]], [], (r) => {
        const y = a.joint('pelvis').y; if (r.frame > 2) step = Math.max(step, Math.abs(y - before)); before = y;
        if (r.s.f[0].state === 'IDLE' && r.frame > 20) { a.flesh.update(); sole = Math.min(9, Math.max(sole === 9 ? 0 : sole, Math.min(a.flesh.sole('l'), a.flesh.sole('r')))); }
      });
      expect(step, `gap ${gap}: hips, metres per picture`).toBeLessThan(0.24);
      expect(sole, `gap ${gap}: lower shoe above the floor after landing`).toBeLessThan(0.02);
    }
  });

  // two hammers, a pretzel, a barrier and a golf club; from both sides
  it.each([['merz', DOWN, 'scholz'], ['habeck', DOWN, 'merkel'], ['soeder', RIGHT, 'gysi'], ['trump', 0, 'merkel'], ['trump', RIGHT, 'soeder']] as const)('the hand of a counter stops what %s swings (%i) at %s', (one, dir, two) => {
    for (const gap of [0.85, 1.1, 1.4]) for (const me of [0, 1] as const) {
      const a = new Puppet(one), b = new Puppet(two), st = me ? new Stage(b, a, gap) : new Stage(a, b, gap), s = me ? 'l' : 'r', what = `gap ${gap}, ${me ? 'from the right' : 'from the left'}`, rig = b.figure.rig;
      const tip = rig.joints.rest.get(`middle_03_${s}`)!.clone().sub(rig.joints.rest.get(`hand_${s}`)!), still: number[] = [], lies: number[] = [], goes: number[] = [], up = new Vector3(), go = new Vector3(), palm = new Vector3();
      let since = -1, held = 0, pop = 1, after = 0;
      for (let i = 0; i < 70; i++) {
        const f = st.s.f[me], m = f.move ? st.env.def[me].moves[f.move] : null, mine = i > 0 && i < 4 ? SPECIAL | (me && dir === RIGHT ? LEFT : dir) : 0, due = m ? f.mf - m.startup : -99, theirs = due < -9 ? 0 : due < -7 ? BLOCK : BLOCK | LP;
        const r = me ? st.tick(theirs, mine) : st.tick(mine, theirs);
        if (r.events.some((e) => e.t === 'parry')) since = 0; else if (since >= 0) since++;
        if (b.body.catch.reach > 0) expect(saluteLike(rig, b.body['shown'], s, tip), `${what}: arm of the counter, picture ${i}`).toBe(0);
        const { tool } = a.body;
        // it is drawn until it has shrunk away, and by then the one who countered comes forward
        if (since > 3) {
          if (!tool.kept) pop = Math.max(0, pop - 1 / GONE);
          if (pop > 0) { (tool.kept ? lies : goes).push(seen(a, b, swell(pop)) * 100); if (st.s.freeze === 0) after++; }
        }
        if (since < 0 || since > 13) continue;
        if (tool.k > 0.99) held++;
        // the blow goes the last bit in the first pictures after it has been stopped
        if (since < 4 || tool.k <= 0) continue;
        const place = a.body.root.matrixWorld; up.copy(tool.dir).transformDirection(place); go.copy(tool.go).transformDirection(place);
        if (tool.flat) b.body['palm'](s, palm); else b.body['grip'](palm, s);
        p.copy(palm).sub(a.body.toolEnd(q));
        // in front of the face of a head and not beside it, or at the surface of a shaft
        if (tool.thick > 0) { const off = p.dot(go) - tool.half; still.push(Math.hypot(off, Math.max(0, p.addScaledVector(go, -off - tool.half).length() - tool.thick)) * 100); }
        else { p.addScaledVector(up, -Math.min(0, p.dot(up))); still.push(Math.abs(p.length() - (tool.flat ? tool.radius : 0)) * 100); }
      }
      expect(since, `${what}: caught`).toBeGreaterThan(0);
      expect(held, `${what}: pictures of the pause in which both have hold of it`).toBeGreaterThan(12);
      expect(Math.max(...still), `${what}: from the palm to what it stops, cm`).toBeLessThan(3);
      expect(after, `${what}: pictures until it is gone after the pause`).toBeLessThan(8);
      expect(goes.length, `${what}: pictures in which it shrinks`).toBeGreaterThan(2);
      // a pretzel is an open ring, but measured through its middle
      expect(Math.min(...goes), `${what}: from what is let go of to the trunk, cm`).toBeGreaterThan(Math.min(a.body.tool.thick > 0 ? 0 : -6, ...lies) - 1);
    }
  });

  it.each([['merkel', 'merz'], ['scholz', 'trump'], ['putin', 'merkel'], ['wagenknecht', 'soeder'], ['lauterbach', 'merkel'], ['merz', 'gysi']])('the raised hand of %s holds the blow of %s', (one, two) => {
    const a = new Puppet(two), b = new Puppet(one), wrist = new Vector3(), still: number[] = [], pulled: number[] = [];
    let held = 0;
    for (const key of [HP, HK]) {
      const st = new Stage(a, b, 0.95);
      let caught = false;
      play(st, [[0, 8], [key, 3], [0, 60]], [[0, key === HP ? 12 : 13], [BLOCK, 2], [BLOCK | LP, 3], [0, 60]], (r) => {
        caught ||= r.events.some((e) => e.t === 'parry' && e.who === 1);
        const c = b.body.catch, limb = a.body.caught as Limb | null;
        if (!caught || !limb || c.grip < 0.95) return;
        held++;
        const s = st.s.f[1].facing < 0 ? 'r' : 'l';
        b.joint(`hand_${s}`, wrist);
        a.joint(limb, p); a.joint(limb.startsWith('hand') ? `lowerarm_${limb.slice(-1)}` : `calf_${limb.slice(-1)}`, q);
        p.add(q.sub(p).setLength(0.06 * a.figure.rig.scale).negate());
        // while the picture stands still the fist lies in the palm; in the first picture it arrives there, and when it is pulled away it may lag behind a little
        (st.s.freeze > 0 && st.s.freeze < 14 ? still : pulled).push(wrist.distanceTo(p) * 100);
      });
      expect(caught, `${two} was not caught`).toBe(true);
    }
    expect(held).toBeGreaterThan(20);
    // from the wrist to the knuckles of a closed grip it is about 13 centimetres
    expect(Math.max(...still)).toBeLessThan(16.5);
    expect(Math.max(...pulled)).toBeLessThan(22);
  });
});
