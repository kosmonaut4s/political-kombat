import { BufferAttribute, Group, PerspectiveCamera, SkinnedMesh, SphereGeometry, Vector3, Vector4 } from 'three';
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildFighterDef } from '@/game/characters/derive';
import { Detail, readLevels, setLevels } from '@/game/characters/detail';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { Bout, type BoutOptions } from '@/game/cinematic/Bout';
import { ENTRIES } from '@/game/cinematic/Entrance';
import { canPlay, MANNERS, restsOf } from '@/game/cinematic/manners';
import { type Block, Performer, round } from '@/game/cinematic/Performer';
import { Presentation } from '@/game/cinematic/Presentation';
import { Timeline } from '@/game/cinematic/Timeline';
import { motion } from '@/game/animation/motion';
import { INTRO } from '@/game/combat/constants';
import { SCENE_ANIMS } from '@/game/animation/clips';
import { Btn } from '@/game/combat/types';
import type { Fx } from '@/game/effects/Fx';
import { Double, Puppet, readMotion, Stage } from './stage';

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
const actor = (id: string, side: 0 | 1 = 0) => { const p = new Puppet(id), def = buildFighterDef(getCharacter(id)); p.enter({ def: [def, def], rules: { roundsToWin: 1, time: 0, finishers: false } }, side); return new Performer(new Double(p, def).view, side); };

const slides: string[] = []; afterAll(() => { if (process.env.SLIDES) writeFileSync(process.env.SLIDES, slides.join('\n')); });
describe('entrance', () => {
  const inPicture = new Vector3(), cam = new PerspectiveCamera(31, 16 / 9, 0.05, 100);
  it('everybody has one, and what they tell the opponent is not what they have just shown the audience', () => {
    for (const id of CHARACTER_IDS) { expect(ENTRIES[id], id).toBeDefined(); expect(canPlay(MANNERS[id].taunt), id).toBe(true); expect(MANNERS[id].taunt, id).not.toBe(getCharacter(id).intro); }
  });
  it.each(CHARACTER_IDS.map((id, i) => [id, CHARACTER_IDS[(i + 4) % CHARACTER_IDS.length]]))('%s against %s: both arrive, show themselves in the picture and stand where the fight begins', (a, b) => {
    const st = new Stage(new Puppet(a), new Puppet(b), 2.7, undefined, 'intro'), run = st.entrance!, last = [new Vector3(), new Vector3()], now = new Vector3();
    const posed = [0, 0];
    for (let f = 1; f < INTRO.end; f++) {
      st.tick(0, 0);
      for (const i of [0, 1] as const) {
        const p = run.pair[i], begin = i ? INTRO.second : INTRO.first, end = i ? INTRO.stare : INTRO.second;
        if (!posed[i] && p.playing === p.cfg.intro) posed[i] = f;
        if (f < begin) expect(p.visible, `${p.id} vor dem Auftritt`).toBe(false);
        // from the pose on the face is in the picture, and so is everything it looks at in the face-off
        const portrait = f > posed[i] + 6 && posed[i] && f < end, stared = i ? f >= INTRO.answer : f >= INTRO.stare && f < INTRO.answer;
        if (f % 4 || !(portrait || stared)) continue;
        cam.fov = run.shot.fov; cam.position.copy(run.shot.position); cam.lookAt(run.shot.target); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        p.head(inPicture).project(cam);
        expect(Math.abs(inPicture.x), `${p.id} Bild ${f} seitlich`).toBeLessThan(0.8); expect(inPicture.y, `${p.id} Bild ${f} oben`).toBeLessThan(0.86); expect(inPicture.y, `${p.id} Bild ${f} unten`).toBeGreaterThan(-0.4);
      }
    }
    expect(INTRO.second - posed[0], `${a}: Zeit für die Pose`).toBeGreaterThan(45); expect(INTRO.stare - posed[1], `${b}: Zeit für die Pose`).toBeGreaterThan(45);
    expect(run.over).toBe(true);
    for (const i of [0, 1] as const) {
      const p = run.pair[i], way = i ? -1 : 1;
      expect(Math.abs(p.x - st.s.f[i].x), `${p.id} Ort`).toBeLessThan(0.035); expect(Math.abs(p.z), `${p.id} Tiefe`).toBeLessThan(0.035); expect(Math.abs(round(p.heading - (way * Math.PI) / 2)), `${p.id} Blick`).toBeLessThan(0.02);
      expect(p.guard && p.visible && !p.playing && !p.walking).toBe(true);
      st.p[i].joint('head', last[i]);
    }
    st.tick(0, 0); expect(st.s.phase).toBe('announce');
    for (const i of [0, 1] as const) expect(st.p[i].joint('head', now).distanceTo(last[i]), 'Übergabe an den Kampf').toBeLessThan(0.05);
  });
  it('whoever has met already only gives the other a look', () => {
    const st = new Stage(new Puppet('merkel'), new Puppet('trump'), 2.7, undefined, 'intro'), run = st.entrance!, last = [new Vector3(), new Vector3()], now = new Vector3();
    st.s.pf = INTRO.stare - 1;
    for (let f = INTRO.stare; f < INTRO.end; f++) {
      st.tick(0, 0);
      for (const i of [0, 1] as const) {
        const p = run.pair[i]; expect(p.visible && !p.walking, `${p.id} Bild ${f}`).toBe(true); expect(Math.abs(p.x - st.s.f[i].x), `${p.id} Ort`).toBeLessThan(0.035);
        if (f % 4 || f < INTRO.stare + 8 || (i ? f < INTRO.answer : f >= INTRO.answer)) continue;
        cam.fov = run.shot.fov; cam.position.copy(run.shot.position); cam.lookAt(run.shot.target); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); p.head(inPicture).project(cam);
        expect(Math.abs(inPicture.x), `${p.id} Bild ${f} seitlich`).toBeLessThan(0.8); expect(Math.abs(inPicture.y), `${p.id} Bild ${f} hoch`).toBeLessThan(0.86);
      }
    }
    for (const i of [0, 1] as const) { expect(run.pair[i].guard && !run.pair[i].playing).toBe(true); st.p[i].joint('head', last[i]); }
    st.tick(0, 0); expect(st.s.phase).toBe('announce');
    for (const i of [0, 1] as const) expect(st.p[i].joint('head', now).distanceTo(last[i]), 'Übergabe an den Kampf').toBeLessThan(0.05);
  });
});

describe('presentation', () => {
  const NONE = { flash() {}, lamp() {}, particles: { density: 0, count: () => 0, emit() {}, burst() {} } } as never;
  const open = (id: string, side: 0 | 1, home: number, calm = false) => {
    const show = new Presentation(actor(id, side), home, { fx: NONE, sound: () => {}, calm }), { who } = show;
    let time = 0; const lens = new Vector3(0, 1.4, 6), head = new Vector3(), last = new Vector3();
    /** Plays on and returns the longest way the head has moved within one picture. */
    const run = (seconds: number, seen: () => void = () => {}) => { let far = 0; for (let t = 0; t < seconds; t += 1 / 60) { who.head(last); show.update(1 / 60, time += 1 / 60, [show.who], lens); if (time > 0.05) far = Math.max(far, who.head(head).distanceTo(last)); seen(); } return far; };
    run(0.02); return { show, run, who };
  };
  it.each(CHARACTER_IDS.map((id, i) => [id, (i % 2) as 0 | 1] as const))('%s comes in, strikes a pose, and shows something else when chosen', (id, side) => {
    const home = side ? 1.5 : -1.5, { show, run, who } = open(id, side, home), seen = new Set<string>(); let near = 0, came = -1, t = 0;
    show.enter(); expect(Math.hypot(who.x - home, who.z)).toBeGreaterThan(0.4); expect(who.z).toBeLessThan(0);
    const jump = run(6, () => { t += 1 / 60; if (who.playing) seen.add(who.playing); if (came < 0 && show.part === 'pose') came = t; near = Math.max(near, show.near); });
    expect(came, `${id} braucht ${came.toFixed(1)} s`).toBeGreaterThan(0.4); expect(came).toBeLessThan(2.4); expect(jump).toBeLessThan(0.06);
    expect(Math.hypot(who.x - home, who.z)).toBeLessThan(0.05); expect(seen).toContain(who.cfg.intro);
    expect(near).toBeGreaterThan(0.45); expect(near).toBeLessThan(0.7); expect(show.near).toBeLessThan(0.02);
    seen.clear(); show.choose(); expect(show.busy).toBe(true);
    run(1.3, () => { if (who.playing) seen.add(who.playing); near = Math.max(near, show.near); });
    expect([...seen]).toHaveLength(1); expect(seen).not.toContain(who.cfg.intro); expect(near).toBeGreaterThan(0.95);
    expect(run(4)).toBeLessThan(0.06); expect(show.busy).toBe(false); expect(who.guard).toBe(true); expect(show.near).toBeLessThan(0.02);
  });
  it('makes room on foot, but only after it has shown what it had to show', () => {
    const { show, run, who } = open('merz', 0, 0); show.enter(); run(4); show.choose(); show.move(-1.1, true);
    run(1); expect(Math.abs(who.x)).toBeLessThan(0.05); expect(who.playing).not.toBeNull();
    expect(run(4)).toBeLessThan(0.06); expect(who.x).toBeCloseTo(-1.1, 1); expect(show.home).toBe(-1.1);
  });
  it('stands there at once and leaves the camera alone with reduced motion', () => {
    const { show, run, who } = open('gysi', 1, 1.2, true); show.enter(); run(0.5, () => expect(show.near).toBe(0));
    expect(who.x).toBeCloseTo(1.2, 3); expect(who.walking).toBe(false); show.choose(); run(1, () => expect(show.near).toBe(0));
  });
});

describe('finale', () => {
  const cam = new PerspectiveCamera(33, 16 / 9, 0.05, 100), seen = new Vector3();
  /** Where a joint is in the picture, -1..1 in both directions. */
  const inShot = (st: Stage, i: 0 | 1, joint = 'head') => {
    const { shot } = st.finale!; cam.fov = shot.fov; cam.position.copy(shot.position); cam.lookAt(shot.target); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    return st.p[i].joint(joint, seen).project(cam);
  };
  const finish = (a: string, b: string, finisher = -1) => {
    const st = new Stage(new Puppet(a), new Puppet(b), 0.9, undefined, finisher < 0 ? 'ko' : 'finisher'), how = Btn.SPECIAL | [0, Btn.RIGHT, Btn.DOWN][Math.max(0, finisher)];
    for (let f = 0; st.s.phase !== 'over' && f < 900; f++) st.tick(f < 2 ? Btn.HP : finisher >= 0 && f % 40 < 3 && f > 60 ? how : 0, 0);
    expect(st.s.phase).toBe('over'); expect(st.s.roundWinner).toBe(0);
    return st;
  };
  it('everybody has something to say after a defeat', () => { for (const id of CHARACTER_IDS) expect(SCENE_ANIMS, id).toContain(MANNERS[id].beaten); });
  it.each(CHARACTER_IDS.map((id, i) => [id, CHARACTER_IDS[(i + 4) % CHARACTER_IDS.length]]))('%s wins against %s: first the winner is in the picture, then the loser, who sits up, then both', (a, b) => {
    const st = finish(a, b), parts = new Set<string>(); let part = '', height = 0;
    for (let f = 0; f < 330; f++) {
      st.tick(0, 0); const e = st.finale!, now = st.s.pf;
      if (e.cut) part = part ? 'both' : 'loser'; if (!part) parts.add('winner'); else parts.add(part);
      if (e.over || f % 5) continue;
      if (!part && now > 20) { const p = inShot(st, 0); expect(Math.abs(p.x), `${a} Bild ${now}`).toBeLessThan(0.7); expect(Math.abs(p.y), `${a} Bild ${now}`).toBeLessThan(0.83); }
      if (part === 'loser') { const p = inShot(st, 1); expect(Math.abs(p.x), `${b} Bild ${now}`).toBeLessThan(0.75); expect(Math.abs(p.y), `${b} Bild ${now}`).toBeLessThan(0.83); height = Math.max(height, st.p[1].joint('head', seen).y); }
      if (part === 'both') for (const i of [0, 1] as const) { const p = inShot(st, i); expect(Math.abs(p.x), `Bild ${now}`).toBeLessThan(1); expect(Math.abs(p.y), `Bild ${now}`).toBeLessThan(0.8); }
    }
    expect([...parts]).toEqual(['winner', 'loser', 'both']); expect(height, `${b} sitzt`).toBeGreaterThan(0.6); expect(st.finale!.over).toBe(true);
  });
  it('is over at once when somebody has seen enough, and the bodies go on as if nothing had happened', () => {
    const st = finish('merkel', 'trump'), last = [new Vector3(), new Vector3()], now = new Vector3();
    for (let f = 0; f < 125; f++) st.tick(0, 0);
    expect(st.finale!.over).toBe(false); st.finale!.skip(); expect(st.finale!.over).toBe(true);
    for (const i of [0, 1] as const) st.p[i].joint('head', last[i]);
    st.tick(0, 0); for (const i of [0, 1] as const) expect(st.p[i].joint('head', now).distanceTo(last[i])).toBeLessThan(0.05);
  });
  it('behind the result the winner stops cheering, stands about in a way of their own and shows it once more later', () => {
    const st = finish('soeder', 'lindner'), shown: string[] = [], hand = new Vector3(), was = new Vector3(); let fast = 0;
    for (let f = 0; f < 300; f++) st.tick(0, 0);
    st.finale!.skip();
    for (let f = 0; f < 1500; f++) {
      st.tick(0, 0); const c = st.finale!.scene[0]?.clip ?? 'cheers'; if (shown[shown.length - 1] !== c) shown.push(c);
      st.p[0].joint('hand_l', hand); if (f) fast = Math.max(fast, hand.distanceTo(was)); was.copy(hand);
    }
    const [first, second] = restsOf('soeder'); expect(shown).toEqual(['cheers', first, 'cheers', second]); expect(fast, 'Meter von Bild zu Bild').toBeLessThan(0.12);
  });
  it.each([['wagenknecht'], ['merkel']])('behind the result %s, who has won in the way they stand about in, just keeps standing like that', (id) => {
    const st = finish(id, 'habeck'), hands = [new Vector3(), new Vector3()], chest = new Vector3(), from = [new Vector3(), new Vector3()], shown = new Set<string>(); let moved = 0;
    expect(restsOf(id)[0]).toBe(getCharacter(id).victory);
    for (let f = 0; f < 420; f++) st.tick(0, 0);
    st.finale!.skip();
    for (let f = 0; f < 700; f++) {
      st.tick(0, 0); shown.add(st.finale!.scene[0]?.clip ?? '');
      st.p[0].joint('spine_03', chest);
      for (const [i, s] of (['l', 'r'] as const).entries()) { st.p[0].joint(`hand_${s}`, hands[i]).sub(chest); if (!f) from[i].copy(hands[i]); moved = Math.max(moved, hands[i].distanceTo(from[i])); }
    }
    expect([...shown]).toEqual(['']); expect(moved, 'metres between hands and chest').toBeLessThan(0.05);
  });
  it.each(['blast', 'smash', 'drop', 'launch', 'whirl', 'trapdoor'])('the film of a closing word (%s) that somebody cuts short leaves both where it would have left them anyway', (kind) => {
    const id = CHARACTER_IDS.find((c) => getCharacter(c).finishers.some((f) => f.kind === kind))!, index = getCharacter(id).finishers.findIndex((f) => f.kind === kind), pair = [new Puppet(id), new Puppet(id === 'merz' ? 'scholz' : 'merz')] as const;
    const end = (cut: number, on = 50) => {
      const st = new Stage(pair[0], pair[1], 0.9, undefined, 'finisher'), how = Btn.SPECIAL | [0, Btn.RIGHT, Btn.DOWN][index]; let f = 0;
      for (; st.s.phase !== 'finisher' && f < 400; f++) st.tick(f < 2 ? Btn.HP : f % 40 < 3 && f > 60 ? how : 0, 0);
      while (st.s.phase === 'finisher') st.tick(st.s.pf === cut ? Btn.SKIP : 0, 0);
      expect(st.s.phase).toBe('over');
      let shown = st.tick(0, 0); for (f = 0; f < on; f++) shown = st.tick(0, 0);
      const hands = (['l', 'r'] as const).flatMap((s) => st.p[0].joint(`hand_${s}`, new Vector3()).sub(st.p[0].joint('spine_03', new Vector3())).toArray());
      const at = (i: 0 | 1) => { const { x, y, sx, sy, visible } = shown.xf[i], p = st.p[i].joint('pelvis', new Vector3()); return { clip: shown.scene[i]?.clip, visible, hands, place: visible ? [x, y, sx, sy, p.y] : [] }; };
      return [at(0), at(1)];
    };
    const whole = end(-1); expect(whole[0].clip).toBe(getCharacter(id).victory);
    for (const cut of [46, 70, 98, 125, 155, 180, 215, 250, 281]) for (const [i, a] of end(cut).entries()) {
      const b = whole[i], what = `${i ? 'verliert' : 'gewinnt'}, gekürzt bei Bild ${cut}`;
      expect({ clip: a.clip, visible: a.visible }, what).toEqual({ clip: b.clip, visible: b.visible });
      // where they are and how tall; the hips breathe
      for (const [k, v] of a.place.entries()) expect(Math.abs(v - b.place[k]), `${what}, Maß ${k}`).toBeLessThan(k === 4 ? 0.06 : 0.01);
    }
    // and behind the result the winner stands about in a way of their own, not in the last pose of the film
    const late = end(-1, 720)[0], soon = end(50, 720)[0];
    expect(soon.clip).toBe(late.clip);
    for (const [k, v] of soon.hands.entries()) expect(Math.abs(v - late.hands[k]), `Hände hinter dem Ergebnis, Maß ${k}`).toBeLessThan(0.05);
  });
  it('does not look for somebody who has fallen through the floor', () => {
    const trap = getCharacter('gysi').finishers.findIndex((f) => f.kind === 'trapdoor'); expect(trap).toBeGreaterThanOrEqual(0);
    for (const [index, cuts] of [[trap, 0], [trap ? 0 : 1, 2]]) {
      const st = finish('gysi', 'merz', index); let n = 0, f = 0;
      for (; !st.finale?.over && f < 400; f++) { st.tick(0, 0); if (st.finale!.cut) n++; }
      expect(n).toBe(cuts); expect(f).toBeLessThan(300);
    }
  });
});

describe('performers', () => {
  it('everybody has gestures that exist', () => {
    for (const id of CHARACTER_IDS) { const m = MANNERS[id]; expect(m, id).toBeDefined(); for (const a of [...restsOf(id), ...m.fidget, ...m.present, m.taunt]) expect(canPlay(a), `${id}: ${a}`).toBe(true); expect(restsOf(id).length, id).toBeGreaterThan(0); expect(motion(m.gait)?.dist, `${id}: ${m.gait}`).toBeGreaterThan(0); }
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

  it('takes up another way of standing at leisure, but comes round after a defeat at the speed of the scene', () => {
    for (const [id, how, speed] of [['soeder', 'fold', 0.7], ['soeder', MANNERS.soeder.beaten, 1], ['habeck', MANNERS.habeck.beaten, 1]] as const) {
      const a = actor(id).place(0, 0); for (let i = 0; i < 30; i++) a.update(1 / 60, i / 60, [a]);
      a.settle(how); const body = a.view as unknown as Double;
      for (let i = 30; i < 80; i++) a.update(1 / 60, i / 60, [a]);
      expect((body.told!.scene as { clip: string }).clip).toBe(how);
      expect((body.told!.scene as { frame: number }).frame / 50, `${id}: ${how}`).toBeCloseTo(speed, 1);
    }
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
  /** every second and every fourth triangle, and so on */
  const thin = (m: SkinnedMesh, by: number) => { const all = [...m.geometry.index!.array]; return all.filter((_, i) => Math.floor(i / 3) % by === 0); };
  it('puts the coarser lists of a model behind the full one', async () => {
    const m = ball(), all = [...m.geometry.index!.array], lists = [2, 4, 8].map((by) => thin(m, by)), scene = new Group(); scene.add(m);
    // as the loader hands them over: named in the extras of the mesh, to be asked for one by one
    m.geometry.userData.levels = lists.map((_, i) => ({ indices: 10 + i, off: (i + 1) / 1000 }));
    const parser = { getDependency: (_kind: string, i: number) => Promise.resolve(new BufferAttribute(Uint16Array.from(lists[i - 10]), 1)) } as unknown as Parameters<typeof readLevels>[0]['parser'];
    await readLevels({ scene, parser });
    const l = m.geometry.userData.detail as { start: number; count: number; off: number }[], index = [...m.geometry.index!.array];
    expect(l.map((x) => x.off)).toEqual([0, 0.001, 0.002, 0.003]);
    expect(l.map((x) => index.slice(x.start, x.start + x.count))).toEqual([all, ...lists]);
    expect(m.geometry.drawRange, 'nothing but the full one is shown at first').toEqual({ start: 0, count: all.length });
    await readLevels({ scene, parser }); expect(m.geometry.index!.count, 'a second time changes nothing').toBe(index.length);
  });
  it('shows everything close up, less from afar and never anything in between two lists', () => {
    const m = ball(), pelvis = new Group(); setLevels(m.geometry, [1, 2, 4, 8].map((by, i) => ({ list: thin(m, by), off: [0, 0.0013, 0.0035, 0.009][i] })));
    const d = new Detail([m]); d.follow(pelvis);
    const l = m.geometry.userData.detail as { start: number; count: number }[], cam = new PerspectiveCamera(35, 16 / 9, 0.1, 400), gl = { getCurrentViewport: (v: Vector4) => v.set(0, 0, 1920, 1080) };
    const at = (z: number) => { cam.position.set(0, 0, z); cam.updateMatrixWorld(); (m.onBeforeRender as unknown as (...a: unknown[]) => void)(gl, null, cam); const r = m.geometry.drawRange; expect(l.some((x) => x.start === r.start && x.count === r.count)).toBe(true); return r.count; };
    const seen = [1.2, 3, 6, 12, 30, 80].map(at);
    expect(seen[0]).toBe(l[0].count); expect(seen[5]).toBe(l[l.length - 1].count);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1]);
    expect(m.frustumCulled).toBe(true);
  });
});
