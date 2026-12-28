/** What the hands are after in every pose of src/game/animation/touch.ts. Places are seen from the neck, in metres of a figure of 1.75 m that stands upright. */
import { Vector3 } from 'three';
import { SHAPES } from '../../src/game/animation/fingers';
import { type Lay, openLay, type TouchId } from '../../src/game/animation/touch';
import { flipGoal, flipLay, type Fitter, type Goal, type Try } from './fitter';

type Pads = Goal['pads'];
/** where the search begins, seen from where the arm was laid by hand: in units of 3 cm (across, up, ahead), 17 degrees (turn of the hand), 17 degrees (elbow) */
const STARTS: readonly (readonly number[])[] = [[], [0.3, 0.4, 0.6, 0.5, -0.3, 0.3, 0.6], [-0.4, -0.3, 0.5, -0.5, 0.4, -0.3, -0.6], [0.2, -0.5, 0.8, 0.2, 0.6, 0.5, 0.2], [-0.2, 0.6, 0.7, -0.3, -0.6, -0.5, 0]];
/** and for a finger: spread, three joints; for the thumb: away, down, roll, two joints; in units of 9 degrees */
const FINGER: readonly number[][] = [[], [0, -2.5], [0, 2.5], [0, 0, 3, 1.5], [0, -2, 3, 1]], THUMB: readonly number[][] = [[], [2.5], [-2], [0, 2], [0, -2.5], [1.5, 1.5, 0, 2, 2], [0, 0, 2.5, 1, 1]];
const mix = (a: readonly number[], b: readonly number[], t: number) => a.map((x, i) => x + (b[i] - x) * t);
/** the whole hand lies on something */
const FLAT: Pads = { heads: [1, -0.5, 1.5], heel: [0.25, 0, 8], index_1: [0.4, -0.5, 3], middle_1: [0.4, -0.5, 3], ring_1: [0.4, -0.5, 3], pinky_1: [0.3, -0.5, 4], index_2: [0.8, -0.5, 1.5], middle_2: [0.8, -0.5, 1.5], ring_2: [0.8, -0.5, 1.5], pinky_2: [0.6, -0.5, 1.5], index_tip: [1.2, -0.3, 1], middle_tip: [1.2, -0.3, 1], ring_tip: [1.2, -0.3, 1], pinky_tip: [1, -0.3, 1], thumb_tip: [0.8, -0.3, 1.5], thumb_3: [0.4, -0.3, 3] };
/** it lies over something round: the palm and the tips touch it, the fingers in between form an arch */
const ARCH: Pads = { ...FLAT, heel: [0.2, 0, 14], index_1: [0.2, -0.5, 13], middle_1: [0.2, -0.5, 13], ring_1: [0.2, -0.5, 13], pinky_1: [0.2, -0.5, 13], index_2: [0.3, -0.5, 7], middle_2: [0.3, -0.5, 7], ring_2: [0.3, -0.5, 7], pinky_2: [0.3, -0.5, 7] };
const LAID = mix(SHAPES.loose, SHAPES.flat, 0.85), CALM = SHAPES.loose, OPEN = mix(SHAPES.loose, SHAPES.flat, 0.45), CURL = mix(SHAPES.loose, SHAPES.grip, 0.3), WRAP = mix(SHAPES.loose, SHAPES.grip, 0.55);

/**
 * Finds out how `f` lays its hands, for a figure that looks to the right and for one that looks to the left; returns what the game will read.
 * `known`: how it was the last time, when only little has changed since then.
 */
export function layHands(f: Fitter, what: TouchId, known?: Record<string, number[]>, tell: (line: string) => void = () => {}): Record<string, number[]> {
  const out = {}, last: Goal[] = [], say = (g: Goal) => tell(`${f.mirrored ? 'm' : ' '}${g.s} ${JSON.stringify(f.said).replace(/[{}"]/g, '')}\n         ${f.told}`);
  /** tries it from several places and keeps the best */
  const best = (g: Goal, from: readonly (readonly number[])[], h: Omit<Try, 'from'>) => { const { s } = g, start = f.keep(s); let least = Infinity, kept = start; for (const x of from) { f.put(s, start); const c = f.fit(g, { ...h, from: x }); if (c < least) { least = c; kept = f.keep(s); } } f.put(s, kept); return least; };
  const each = (g: Goal, turns: number) => { for (let only = 0; only < 5; only++) best(g, only < 4 ? FINGER : THUMB, { turns, only }); };
  const done = (g: Goal) => { if (g.both) f.mirror(g.s); f.fit({ ...g, fingers: 0 }, { turns: 0 }); say(g); };
  /** first the arm with the hand as it was given, from several sides, then finger after finger, then all of it together */
  const work = (g: Goal, starts = STARTS) => {
    const from = f.keep(g.s), run = (first: Goal) => { best({ ...first, fingers: 0 }, starts, { turns: 9, rough: true }); each(g, 5); best(g, [[]], { turns: 10, rough: true }); each(g, 4); const c = best(g, [[]], { turns: 8 }); each(g, 4); return c; };
    if (g.palm && starts.length > 1) {
      // the open hand is put down first and closes around what is below it, or it comes with its fingers bent already: whatever turns out better
      const open = run({ ...g, pads: Object.fromEntries(Object.entries(g.pads).filter(([p]) => /^h|_1$/.test(p))) }), kept = f.keep(g.s);
      f.put(g.s, { ...from, fingers: [...g.base] }); if (run(g) > open) f.put(g.s, kept);
    } else run(g);
    done(g);
  };
  /** when both arms have found their place they get used to each other; at the end nothing gives way any more */
  const settle = (list: readonly Goal[]) => { for (const firm of list.length > 1 ? [1, 1, 5, 5] : [5]) for (const g of list) { best(g, [[]], { turns: 5, firm }); for (let only = 0; only < 5; only++) best(g, [[]], { turns: 4, only, firm }); done(g); } };
  /** Lays arms as they were the last time, and hangs them on the trunk again for the search. */
  const again = (list: readonly ('l' | 'r')[], before: string) => { const on = list.map((s) => f.lays[s]!.on); for (const s of list) f.put(s, openLay(known![before + s])); f.whole(); for (const [i, s] of list.entries()) f.put(s, f.hung(s, on[i])); };
  const go = (g: Goal, more: readonly (readonly number[])[] = []) => {
    const i = last.findIndex((x) => x.s === g.s); if (i >= 0) last.splice(i, 1); last.push(g);
    if (!known) work(g, [...STARTS, ...more]); else { again([g.s], ''); if (g.both) f.mirror(g.s); f.whole(); }
  };
  recipe(f, what, go);
  if (known) for (const g of last) work(g, [[]]);
  settle(last);
  /** how it has turned out, and the same with the other side in front; with both hands in the hips every hand stays where it is */
  const cost = (list: readonly Goal[]) => list.reduce((sum, g) => sum + f.fit(g, { turns: 0 }), 0), keep = () => Object.entries(f.lays) as ['l' | 'r', Lay][], over = (lays: ['l' | 'r', Lay][]) => { for (const [s, l] of lays) if (what === 'hips') f.take(s, l); else f.take(s === 'l' ? 'r' : 'l', flipLay(l)); };
  /** small changes only */
  const tune = (list: readonly Goal[]) => { if (list.length < 2) work(list[0], [[]]); settle(list); };
  const turned = what === 'hips' ? last : last.map(flipGoal), first = keep(), a = cost(last);
  f.begin(what, true); over(first);
  if (known?.[`m${first[0][0]}`]) again((['l', 'r'] as const).filter((s) => f.lays[s]), 'm');
  tune(turned);
  let second = keep(), b = cost(turned);
  // a jacket is not the same on both sides: here another way may be the better one. Twice, because one arm gives way to the other
  if (b > a * 1.15) { over(first); for (let n = 0; n < Math.min(2, last.length); n++) for (const g of turned) work(g, n ? [[]] : STARTS); settle(turned); const c = cost(turned); if (c < b) { second = keep(); b = c; } else for (const [s, l] of second) f.put(s, l); }
  f.round(); Object.assign(out, f.packed());
  f.begin(what);
  if (a > b * 1.15) { over(second); tune(last); if (cost(last) > a) for (const [s, l] of first) f.put(s, l); } else for (const [s, l] of first) f.take(s, l);
  f.round(); return Object.assign(out, f.packed());
}

function recipe(f: Fitter, what: TouchId, go: (g: Goal, more?: readonly (readonly number[])[]) => void): void {
  f.begin(what); f.skin.move('trunk', true);
  const front = (x: number, y: number, on: readonly number[]) => f.reach([x, y, 0], [0, 0, 1], on), behind = (x: number, y: number, on: readonly number[]) => f.reach([x, y, 0], [0, 0, -1], on);
  switch (what) {
    case 'fold': {
      // under the bust, or on top of the belly, wherever the front is flattest. The right wrist passes the middle of the body and its hand is tucked in behind the left arm, on the ribs; the left forearm passes in front of it at the same height, and its hand holds the right arm above the elbow
      const on = [0, 0, 0, 1], deep = (y: number) => Math.max(front(0, y, on), front(-0.08, y, on), front(0.08, y, on)), [high, sure] = f.woman ? [-0.28, 0.5] : [-0.23, 1.2], y = [-0.22, -0.235, -0.25, -0.265, -0.28, -0.295, -0.31].reduce((a, b) => (deep(b) + Math.abs(b - high) * sure < deep(a) + Math.abs(a - high) * sure ? b : a)), half = f.reach([0, y, 0.03], [1, 0, 0], on), x = Math.min(0.074, half - 0.088), z = front(x, y, on), edge = front(half * 0.95, y, on), fall = Math.min(1.4, Math.max(0.3, (front(half * 0.5, y, on) - edge) / (half * 0.45))), out = Math.min(0.175, f.seen(f.rig.arms.l.shoulder, on).x);
      f.start('r', on, { wrist: [x - 0.004, y + 0.004, z + 0.04], along: [1, 0.16, -fall], back: [fall, 0.05, 1], elbow: [-0.4, -0.8, 0.4], up: 1, ahead: 26, fingers: OPEN });
      const R: Goal = { s: 'r', touch: ['trunk'], avoid: [], pads: { ...FLAT, thumb_tip: [0.3, 0, 8], thumb_3: [0, 0, 9] }, spots: [{ what: 'elbow', at: [-out, y - 0.045, Math.max(0.15, edge + 0.08)], slack: 15, weight: 1.5 }, { what: 'wrist', at: [x, y + 0.004, z + 0.042], slack: 8, weight: 3, axes: [1, 1, 0] }], fore: ['trunk', 1, -4, 3], base: CURL, fingers: 1 };
      go(R);
      // where the other arm is now: the hand comes from the elbow, passes in front of it and closes around it
      const a = f.rig.arms.r, S = f.seen(a.shoulder, on), E = f.seen(a.elbow, on), axis = E.clone().sub(S).normalize(), n = S.clone().set(0.12, 0.15, 1); n.addScaledVector(axis, -n.dot(axis)).normalize();
      const p = S.clone().lerp(E, 0.74).addScaledVector(n, 0.078), at = S.clone().set(out, y - 0.002, Math.max(0.18, edge + 0.1)), along = p.clone().sub(at).normalize(), w = at.clone().addScaledVector(along, 0.255);
      w.z = Math.max(w.z, f.seen(a.wrist, on).z + 0.06); along.addScaledVector(n, -along.dot(n)).normalize();
      f.start('l', on, { wrist: w.toArray(), along: along.toArray(), back: n.toArray(), elbow: [0.4, -0.8, 0.4], up: 1, ahead: 28, fingers: OPEN });
      const L: Goal = { s: 'l', touch: ['arm_r'], avoid: ['trunk', 'hand_r'], pads: { ...FLAT, heel: [0.1, 0, 20] }, bone: { of: 'upperarm', pad: 'heads', from: 0.58, to: 0.9, side: [0.2, 0.15, 1], weight: 1.5 }, spots: [{ what: 'elbow', at: at.toArray(), slack: 12, weight: 2 }], fore: ['arm_r', 0.6, -4, 4], base: CURL, fingers: 1 };
      go(L);
      // now there is an arm in front of the tucked hand: it goes where there is room for it
      go({ ...R, avoid: ['arm_l', 'hand_l'], spots: [{ ...R.spots![0], slack: 35, weight: 0.7 }, { ...R.spots![1], slack: 20, weight: 1.5 }], stay: 0.5 }); go({ ...L });
      break;
    }
    case 'raute': {
      const on = f.hang([0, -0.4, front(0, -0.4, [0, 0.3, 0.4, 0.3])]), z = Math.max(front(0, -0.38, on), front(0.08, -0.38, on));
      f.start('l', on, { wrist: [0.115, -0.345, z + 0.07], along: [-0.62, -0.5, 0.5], back: [0.6, 0, 0.75], elbow: [0.7, -0.7, -0.2], fingers: OPEN }); f.mirror('l');
      const T = [1.5, -0.2, 0.3] as const;
      go({ s: 'l', touch: [], avoid: ['trunk'], middle: true, pads: { index_tip: T, middle_tip: T, ring_tip: T, pinky_tip: T, thumb_tip: T }, spots: [{ what: 'index_tip', at: [0, -0.425, z + 0.075], slack: 12, weight: 1 }, { what: 'thumb_tip', at: [0, -0.345, z + 0.06], slack: 14, weight: 1 }, { what: 'elbow', at: [0.255, -0.32, 0], slack: 22, weight: 1 }], hand: [0.5, 18, 60], base: OPEN, fingers: 1, both: true });
      break;
    }
    case 'clasp': {
      const on = f.hang([0, -0.46, front(0, -0.46, [0.1, 0.4, 0.3, 0.2])]), z = Math.max(front(0, -0.46, on), front(0.07, -0.46, on), front(-0.07, -0.46, on));
      f.start('l', on, { wrist: [0.095, -0.425, z + 0.045], along: [-0.86, -0.48, 0.1], back: [0.1, 0.05, 1], elbow: [0.8, -0.5, -0.2], fingers: CURL });
      const L: Goal = { s: 'l', touch: ['trunk'], avoid: [], pads: { index_tip: [0.3, 0, 6], ring_tip: [0.4, 0, 4], pinky_tip: [0.4, 0, 4] }, spots: [{ what: 'heads', at: [0.025, -0.455, z + 0.03], slack: 10, weight: 1 }, { what: 'elbow', at: [0.25, -0.31, Math.max(-0.01, z - 0.1)], slack: 30, weight: 1 }], hand: [1, 0, 4], base: CURL, fingers: 1 }; go(L);
      // the other hand lies down on the knuckles of the first
      const c = f.seen(f.knuckles('l'), on), n = f.outwards('l', on); f.skin.move('hand_l', true);
      const p = c.clone().addScaledVector(n, f.reach([c.x, c.y, c.z], [n.x, n.y, n.z], on, 'hand_l')), along = new Vector3(0.82, -0.55, -0.1).addScaledVector(n, -(0.82 * n.x - 0.55 * n.y - 0.1 * n.z)).normalize();
      f.start('r', on, { wrist: p.clone().addScaledVector(n, 0.021).addScaledVector(along, -0.074).toArray(), along: along.toArray(), back: n.toArray(), elbow: [-0.8, -0.5, -0.1], ahead: 10, fingers: OPEN });
      const R: Goal = { s: 'r', touch: ['hand_l'], avoid: ['trunk', 'arm_l'], pads: ARCH, spots: [{ what: 'heads', at: p.toArray(), slack: 14, weight: 1 }, { what: 'elbow', at: [-0.25, -0.31, Math.max(-0.01, z - 0.06)], slack: 30, weight: 1 }], base: WRAP, fingers: 1.4, palm: true };
      go(R); go({ ...L, touch: ['hand_r'], avoid: ['trunk', 'arm_r'], pads: { thumb_tip: [1, -0.3, 1], thumb_3: [0.5, -0.3, 2] }, hand: [1, 0, 5] }); go({ ...R });
      break;
    }
    case 'wrist': {
      const on = f.hang([0, -0.5, front(0, -0.5, [0.3, 0.3, 0.3, 0.1])]), z = Math.max(front(0.03, -0.5, on), front(0.07, -0.47, on), front(-0.05, -0.52, on));
      f.start('l', on, { wrist: [0.03, -0.495, z + 0.045], along: [-0.42, -0.9, 0.05], back: [0.15, -0.02, 1], elbow: [0.8, -0.3, -0.4], ahead: 8, fingers: CALM });
      go({ s: 'l', touch: ['trunk'], avoid: [], pads: {}, spots: [{ what: 'wrist', at: [0.03, -0.495, z + 0.04], slack: 12, weight: 2.5 }, { what: 'elbow', at: [0.245, -0.315, -0.01], slack: 40, weight: 0.4 }], hand: [1, 0, 5], base: CALM, fingers: 1 });
      // the other hand lies down across the end of the sleeve and closes around it
      const a = f.rig.arms.l, W = f.seen(a.wrist, on), E = f.seen(a.elbow, on), line = W.clone().sub(E), c = E.clone().addScaledVector(line, 0.9), n = new Vector3(0.1, 0.3, 1); line.normalize(); n.addScaledVector(line, -n.dot(line)).normalize(); f.skin.move('arm_l', true);
      const thick = f.reach([c.x, c.y, c.z], [n.x, n.y, n.z], on, 'arm_l'), along = n.clone().cross(line).addScaledVector(c.clone().sub(new Vector3(-0.21, -0.29, 0.08)).normalize(), 0.35).normalize(), w = c.clone().addScaledVector(n, thick + 0.022).addScaledVector(along, -0.075);
      f.start('r', on, { wrist: w.toArray(), along: along.toArray(), back: n.toArray(), elbow: [-0.7, -0.5, -0.1], up: 1, ahead: 18, fingers: OPEN });
      const R: Goal = { s: 'r', touch: ['arm_l', 'hand_l'], avoid: ['trunk'], pads: { ...ARCH, heads: [2.5, -0.5, 1.5], heel: [0, 0, 9] }, bone: { of: 'lowerarm', pad: 'heads', from: 0.76, to: 0.96, side: [0.05, 0.1, 1], weight: 3 }, spots: [{ what: 'elbow', at: [-0.21, -0.29, 0.08], slack: 45, weight: 0.4 }], base: WRAP, fingers: 1.4, palm: true };
      // further up the arm it lies on nothing but the sleeve
      const up = E.clone().sub(W).divideScalar(0.03);
      go(R, [0.06, 0.12].map((x) => up.clone().multiplyScalar(x).toArray())); go({ ...R });
      break;
    }
    case 'hips': case 'hip': {
      const w0 = f.reach([0, -0.44, 0.02], [1, 0, 0], [0.4, 0.4, 0.2, 0]), on = f.hang([w0, -0.44, 0.02]), side = (y: number, z: number) => f.reach([0, y, z], [1, 0, 0], on), w = side(-0.44, 0.02);
      // flat on the skin there, fingers forwards and a little down
      const n = new Vector3(1, (side(-0.49, 0.02) - side(-0.39, 0.02)) / 0.1, (side(-0.44, -0.03) - side(-0.44, 0.06)) / 0.09).normalize(), along = new Vector3(-0.1, -0.42, 0.9); along.addScaledVector(n, -along.dot(n)).normalize();
      f.start('l', on, { wrist: new Vector3(w, -0.44, 0.02).addScaledVector(n, 0.024).addScaledVector(along, -0.082).toArray(), along: along.toArray(), back: n.toArray(), elbow: [0.8, 0.1, -0.6], ahead: -2, fingers: LAID });
      const H: Goal = { s: 'l', touch: ['trunk'], avoid: [], pads: { ...FLAT, heel: [0.5, -0.5, 4] }, spots: [{ what: 'heads', at: [w, -0.44, 0.02], slack: 12, weight: 2.5 }], base: OPEN, fingers: 1, bend: [-60, 45], keep: 3 };
      go(H);
      // the other hand not quite like the first
      if (what === 'hips') { f.mirror('l'); go({ ...H, s: 'r', spots: [{ what: 'heads', at: [-w, -0.45, 0.03], slack: 12, weight: 2.5 }] }); }
      break;
    }
    case 'waist': {
      const on = f.hang([-0.03, -0.4, front(-0.03, -0.4, [0, 0.3, 0.4, 0.3])]), z = front(-0.03, -0.4, on), z2 = front(-0.1, -0.4, on);
      f.start('r', on, { wrist: [-0.125, -0.385, Math.max(z, z2) + 0.055], along: [0.93, -0.12, 0], back: [-0.1, 0.35, 0.93], elbow: [-0.8, -0.6, -0.1], fingers: CURL });
      go({ s: 'r', touch: ['trunk'], avoid: [], pads: { index_tip: [1.5, -0.3, 0.8], middle_tip: [1.5, -0.3, 0.8], ring_tip: [1.2, -0.3, 0.8], pinky_tip: [0.8, -0.3, 1.5], thumb_tip: [1.5, -0.3, 0.8], heel: [0.2, 0, 14] }, spots: [{ what: 'index_tip', at: [-0.02, -0.395, z], slack: 10, weight: 1.2 }, { what: 'elbow', at: [-0.265, -0.31, -0.02], slack: 25, weight: 1 }], fore: ['trunk', 0.5, -3, 8], base: CURL, fingers: 1 });
      break;
    }
    case 'back': {
      // the back of the left hand lies on the jacket, the fingers point down to the other side, and the right hand lies in it the same way
      const on = f.hang([0, -0.47, -behind(0, -0.47, [0.4, 0.4, 0.2, 0])]), z = Math.max(behind(0, -0.47, on), behind(0.05, -0.47, on), behind(-0.05, -0.47, on)), n = new Vector3(0, (behind(0, -0.42, on) - behind(0, -0.52, on)) / 0.2, 1).normalize();
      const easy = (t: number) => [...mix(CALM, LAID, t).slice(0, 16), ...CALM.slice(16)], hand = (o: number, deep: number) => { const along = new Vector3(-0.74 * o, -0.67, 0); along.addScaledVector(n, -along.dot(n)).normalize(); return { along: along.toArray(), back: n.toArray(), wrist: new Vector3(0.012 * o, -0.468, -z).addScaledVector(along, -0.062).addScaledVector(n, -deep).toArray(), elbow: [0.75 * o, -0.1, -0.65] as const, ahead: -8, fingers: easy(o > 0 ? 0.85 : 0.65) }; };
      f.start('l', on, hand(1, 0.017)); f.start('r', on, hand(-1, 0.05));
      const B: Goal = { s: 'l', touch: ['trunk'], avoid: [], pads: { back: [1, -0.5, 1.5] }, spots: [{ what: 'back', at: [0.012, -0.468, -z], slack: 14, weight: 1.5 }], hand: [1, -0.5, 2], base: easy(0.85), fingers: 0.8, bend: [-45, 45], roll: [-110, 95], keep: 25 };
      go(B); const R: Goal = { s: 'r', touch: ['hand_l'], avoid: ['trunk', 'arm_l'], pads: { back: [1.2, -0.5, 1.5] }, spots: [{ what: 'back', at: [-0.012, -0.468, -z - 0.035], slack: 16, weight: 1 }], base: easy(0.65), fingers: 0.8, bend: [-45, 45], roll: [-110, 95], keep: 25 };
      go(R); go({ ...B, touch: ['trunk'], avoid: ['hand_r', 'arm_r'] }); go({ ...R });
      break;
    }
    case 'cuff': {
      // both elbows hang; the left forearm lies across at the height of the button, a hand's breadth in front of it
      const on = f.hang([0, -0.42, front(0, -0.42, [0.1, 0.4, 0.4, 0.1])]), z = Math.max(front(0.04, -0.425, on), front(0.1, -0.425, on)), at = [0.04, -0.425, z + 0.06] as const, easy = mix(CALM, SHAPES.soft, 0.35), open = mix(SHAPES.pinch, CALM, 0.3);
      f.start('l', on, { wrist: at, along: [-0.8, -0.45, 0.3], back: [0.1, 0.6, 0.8], elbow: [0.6, -0.8, -0.2], ahead: 4, fingers: easy });
      go({ s: 'l', touch: ['trunk'], avoid: [], pads: {}, spots: [{ what: 'wrist', at, slack: 12, weight: 1 }, { what: 'elbow', at: [0.235, -0.335, 0.02], slack: 30, weight: 0.6 }], hand: [0.3, 14, 90], base: easy, fingers: 1, drop: 0.2 });
      // the other hand comes from the front and takes the end of the sleeve between thumb and fingers, far enough up the arm that a watch is not in the way
      const a = f.rig.arms.l, W = f.seen(a.wrist, on), E = f.seen(a.elbow, on), line = W.clone().sub(E).normalize(), n = new Vector3(-0.1, 0.35, 0.9), c = E.clone().lerp(W, 0.88), x = new Vector3(0.85, -0.4, -0.1).normalize(), y = new Vector3(0.25, 0.2, 0.95);
      n.addScaledVector(line, -n.dot(line)).normalize(); y.addScaledVector(x, -y.dot(x)).normalize(); f.skin.move('arm_l', true);
      f.start('r', on, { wrist: c.clone().addScaledVector(n, f.reach([c.x, c.y, c.z], [n.x, n.y, n.z], on, 'arm_l')).addScaledVector(x, -0.135).addScaledVector(y, 0.035).toArray(), along: x.toArray(), back: y.toArray(), elbow: [-0.6, -0.8, -0.1], ahead: 12, fingers: open });
      const R: Goal = { s: 'r', touch: ['arm_l'], avoid: ['trunk', 'hand_l'], pads: { index_tip: [1.5, -0.3, 0.8], thumb_tip: [1.5, -0.3, 0.8], middle_tip: [1.2, -0.3, 0.8], ring_tip: [0.3, 0, 8] }, bone: { of: 'lowerarm', pad: 'index_tip', from: 0.74, to: 0.93, side: [-0.1, 0.35, 0.9], weight: 0.8 }, spots: [{ what: 'elbow', at: [-0.24, -0.315, 0.03], slack: 35, weight: 1 }], base: open, fingers: 1.6, stay: 0.3, drop: 0.19 };
      go(R, [[0.2, 0.8, 0.4, 0, 0.8, 0.3, 0.8]]);
      break;
    }
  }
}
