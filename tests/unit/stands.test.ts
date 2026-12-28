import { writeFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SCENE_ANIMS } from '@/game/animation/clips';
import { GESTURES } from '@/game/animation/gestures';
import type { Side } from '@/game/animation/joints';
import { makePose, P } from '@/game/animation/pose';
import { stanceOf } from '@/game/animation/stances';
import { carries, RESTS, STAND, standOf } from '@/game/animation/stands';
import { buildFighterDef } from '@/game/characters/derive';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { MANNERS, restsOf } from '@/game/cinematic/manners';
import { Performer } from '@/game/cinematic/Performer';
import { Hem } from './hem';
import { Double, Puppet, readMotion } from './stage';

beforeAll(readMotion);
const DEG = 180 / Math.PI, STEP = 1 / 60, EACH = CHARACTER_IDS.map((id) => [id]);
const said: string[] = []; afterAll(() => writeFileSync(process.env.STANDS ?? '/dev/null', said.join('\n')));

const actor = (id: string) => { const p = new Puppet(id), def = buildFighterDef(getCharacter(id)); p.enter({ def: [def, def], rules: { roundsToWin: 1, time: 0, finishers: false } }, 0); return { p, who: new Performer(new Double(p, def).view, 0).place(0, 0) }; };
/** how far a joint is bent, 0 stretched */
const bend = (a: Vector3, b: Vector3, c: Vector3) => 180 - a.clone().sub(b).angleTo(c.clone().sub(b)) * DEG;
/** What somebody looks like who stands there, in degrees and metres. */
function look(p: Puppet) {
  const { rig } = p.figure, j = (n: string) => rig.joint(n).clone();
  const arm = (s: Side) => {
    const a = rig.arms[s], u = a.elbow.clone().sub(a.shoulder).normalize(), side = s === 'l' ? 1 : -1, thumb = rig.arms.fingers.axis(s, 'thumb').clone().applyQuaternion(a.hand);
    return { off: Math.acos(-u.y) * DEG, out: Math.atan2(u.x * side, -u.y) * DEG, ahead: Math.atan2(u.z, -u.y) * DEG, bend: bend(a.shoulder, a.elbow, a.wrist), wrist: a.wrist.clone(), thumb, tip: a.tip.clone() };
  };
  const knee = (s: Side) => bend(j(`thigh_${s}`), j(`calf_${s}`), j(`foot_${s}`));
  return { l: arm('l'), r: arm('r'), knee: { l: knee('l'), r: knee('r') }, neck: j('neck_01'), hips: j('pelvis'), tilt: Math.atan2(j('thigh_l').y - j('thigh_r').y, j('thigh_l').x - j('thigh_r').x) * DEG, feet: { l: j('ball_l'), r: j('ball_r') } };
}

describe('how the figures stand', () => {
  it('nobody stands like somebody else', () => {
    const keys = ['hipR', 'hipYaw', 'hipP', 'spP', 'chP', 'hdP', 'lfYaw', 'rfYaw', 'lRoll', 'rRoll', 'lWr', 'rWr'] as const, spots = ['hipX', 'lfX', 'lfZ', 'rfX', 'rfZ', 'lhX', 'lhY', 'lhZ', 'rhX', 'rhY', 'rhZ'] as const;
    const all = CHARACTER_IDS.map((id) => makePose(standOf(id)));
    for (const [i, a] of all.entries()) for (const [k, b] of all.entries()) {
      if (k <= i) continue;
      const turned = keys.reduce((n, c) => n + Math.abs(a[P[c]] - b[P[c]]), 0), moved = spots.reduce((n, c) => n + Math.abs(a[P[c]] - b[P[c]]), 0);
      expect(turned, `${CHARACTER_IDS[i]} und ${CHARACTER_IDS[k]}: Grad`).toBeGreaterThan(20); expect(moved, `${CHARACTER_IDS[i]} und ${CHARACTER_IDS[k]}: Meter`).toBeGreaterThan(0.08);
    }
  });

  it('the figure of the story has a stand of its own as well', () => {
    const own = standOf(stanceOf(getCharacter('storyhero'))), n = (['lhX', 'rhX', 'lRoll', 'rRoll', 'hipR', 'rfYaw'] as const).filter((k) => own[k] !== STAND[k]).length;
    expect(n).toBe(6);
  });

  it.each(EACH)('%s stands on one leg with arms that hang, and both sides differ', (id) => {
    const { p, who } = actor(id); who.settle('stand');
    let t = 0; for (; t < 1.5; t += STEP) who.update(STEP, t, [who]);
    const m = look(p), on = carries(id), off = on === 'l' ? 'r' : 'l';
    said.push([id, `Standbein ${on}`, `Oberarm ${m.l.off.toFixed(0)}/${m.r.off.toFixed(0)}`, `außen ${m.l.out.toFixed(0)}/${m.r.out.toFixed(0)}`, `Ellbogen ${m.l.bend.toFixed(0)}/${m.r.bend.toFixed(0)}`, `Knie ${m.knee.l.toFixed(0)}/${m.knee.r.toFixed(0)}`, `Becken ${m.tilt.toFixed(1)}`, `Daumen vor ${m.l.thumb.z.toFixed(2)}/${m.r.thumb.z.toFixed(2)}`].join(' · '));
    for (const s of ['l', 'r'] as const) {
      expect(m[s].out, `${s}: Oberarm vom Körper weg`).toBeGreaterThan(8); expect(m[s].out, `${s}: Oberarm vom Körper weg`).toBeLessThan(20);
      expect(m[s].ahead, `${s}: Oberarm nach hinten`).toBeGreaterThan(-10); expect(m[s].ahead, `${s}: Oberarm nach vorn`).toBeLessThan(20);
      expect(m[s].bend, `${s}: Ellbogen`).toBeGreaterThan(8); expect(m[s].bend, `${s}: Ellbogen`).toBeLessThan(28);
      expect(m[s].thumb.z, `${s}: Daumen zeigt nach vorn`).toBeGreaterThan(0.7);
    }
    expect(m.knee[on], 'Standbein').toBeLessThan(15); expect(m.knee[off], 'Spielbein').toBeLessThan(40); expect(m.knee[off] - m.knee[on]).toBeGreaterThan(1);
    expect(m.tilt * (on === 'l' ? 1 : -1), 'die Hüfte ist über dem Standbein höher').toBeGreaterThan(1);
    // a shop-window dummy is the same on both sides
    expect(Math.abs(m.l.wrist.z - m.r.wrist.z) + Math.abs(m.l.wrist.y - m.r.wrist.y) + Math.abs(m.feet.l.z - m.feet.r.z), 'Meter Unterschied zwischen links und rechts').toBeGreaterThan(0.04);
  });

  it.each(EACH)('%s never stands quite still, but never sways about or bends the knees with every breath either', (id) => {
    const { p, who } = actor(id); who.settle('stand');
    let t = 0; for (; t < 2; t += STEP) who.update(STEP, t, [who]);
    const first = look(p), low = { hips: 9, x: [9, -9], knee: 0 }, feet = { l: 0, r: 0 }, hand = { l: 0, r: 0 }, was = { l: first.l.wrist, r: first.r.wrist };
    const hem = { l: new Hem(p.figure, 'l'), r: new Hem(p.figure, 'r') }, through = new Set<string>(); let fast = 0, n = 0;
    for (; t < 40; t += STEP) {
      who.update(STEP, t, [who]);
      const m = look(p); if (n++ % 30 === 0) for (const s of ['l', 'r'] as const) for (const d of hem[s].through()) through.add(`${d} ${s}`);
      low.hips = Math.min(low.hips, m.hips.y - first.hips.y); low.x = [Math.min(low.x[0], m.hips.x), Math.max(low.x[1], m.hips.x)]; low.knee = Math.max(low.knee, Math.min(m.knee.l, m.knee.r));
      for (const s of ['l', 'r'] as const) { feet[s] = Math.max(feet[s], m.feet[s].distanceTo(first.feet[s])); hand[s] = Math.max(hand[s], m[s].wrist.distanceTo(first[s].wrist)); fast = Math.max(fast, m[s].wrist.distanceTo(was[s]) / STEP); was[s] = m[s].wrist; }
    }
    said.push(`${id} · 38 s: Hüfte senkt sich ${(-low.hips * 100).toFixed(1)} cm, wandert ${((low.x[1] - low.x[0]) * 100).toFixed(1)} cm, geraderes Knie höchstens ${low.knee.toFixed(0)}°, Füße ${(feet.l * 100).toFixed(1)}/${(feet.r * 100).toFixed(1)} cm, Hände ${(hand.l * 100).toFixed(1)}/${(hand.r * 100).toFixed(1)} cm, höchstens ${(fast * 100).toFixed(0)} cm/s`);
    expect(low.hips, 'Hüfte').toBeGreaterThan(-0.03); expect(low.knee, 'das geradere der beiden Knie').toBeLessThan(22);
    expect(low.x[1] - low.x[0], 'das Gewicht wandert').toBeGreaterThan(0.015); expect(low.x[1] - low.x[0]).toBeLessThan(0.16);
    for (const s of ['l', 'r'] as const) { expect(feet[s], `Fuß ${s} bleibt stehen`).toBeLessThan(0.012); expect(hand[s], `Hand ${s} lebt`).toBeGreaterThan(0.008); }
    expect(fast, 'Meter in der Sekunde').toBeLessThan(0.45); expect([...through], 'Finger, die durch Jacke oder Hose gehen').toEqual([]);
  });
});

describe('ways of standing about', () => {
  it('everybody has two or three of their own', () => {
    const lists = CHARACTER_IDS.map((id) => MANNERS[id].rest);
    for (const [i, l] of lists.entries()) {
      const id = CHARACTER_IDS[i]; expect(l.length, id).toBeGreaterThanOrEqual(2); expect(l.length, id).toBeLessThanOrEqual(3); expect(new Set(l).size, id).toBe(l.length);
      for (const r of l) expect(RESTS.has(r), `${id}: ${r}`).toBe(true);
      expect(restsOf(id).length, id).toBeGreaterThan(0);
    }
    // the first is what somebody is known for: no more than three share one
    for (const r of RESTS) expect(lists.filter((l) => l[0] === r).length, r).toBeLessThanOrEqual(3);
  });

  it.each(Object.keys(GESTURES).map((g) => [g]))('%s: hands talk in front of the belly, touch nothing and get no higher than the chest', (g) => {
    expect(SCENE_ANIMS).toContain(g);
    for (const id of CHARACTER_IDS.filter((c) => MANNERS[c].rest.includes(g))) {
      const { p, who } = actor(id); who.settle(g);
      let fast = 0, wide = 0, near = 9, high = -9, deep = 0; const was = new Vector3(), first = new Vector3(), out = new Vector3();
      for (let t = 0; t < 14; t += STEP) {
        who.update(STEP, t, [who]); if (t < 1.4) continue;
        const m = look(p), a = m.r.wrist;
        high = Math.max(high, m.l.wrist.y - m.neck.y, m.r.wrist.y - m.neck.y); near = Math.min(near, m.l.wrist.distanceTo(m.r.wrist), m.l.tip.distanceTo(m.r.tip));
        for (const s of ['l', 'r'] as const) deep = Math.max(deep, p.figure.rig.trunk!.clear(m[s].wrist, 0, out));
        if (t < 1.4 + STEP * 1.5) { first.copy(a); was.copy(a); }
        fast = Math.max(fast, a.distanceTo(was) / STEP); wide = Math.max(wide, a.distanceTo(first), m.l.wrist.distanceTo(first) * 0); was.copy(a);
      }
      said.push(`${id} ${g}: Hand höchstens ${(high * 100).toFixed(0)} cm zum Hals, Hände ${(near * 100).toFixed(0)} cm auseinander, ${(fast * 100).toFixed(0)} cm/s, ${(deep * 100).toFixed(1)} cm im Körper`);
      expect(high, id).toBeLessThan(-0.06); expect(near, id).toBeGreaterThan(0.1); expect(fast, id).toBeLessThan(1.6); expect(deep, id).toBeLessThan(0.01);
    }
  });
});
