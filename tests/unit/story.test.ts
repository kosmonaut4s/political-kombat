import { Group, Scene, Vector3 } from 'three';
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import { CameraDirector, type Framing } from '@/game/cinematic/CameraDirector';
import { Cutscene, type Role } from '@/game/cinematic/Cutscene';
import { DialogueController, schedule, subtitles, type Voice } from '@/game/cinematic/Dialogue';
import { CALM } from '@/game/cinematic/environment';
import { IdleController } from '@/game/cinematic/idle';
import { canPlay } from '@/game/cinematic/manners';
import { Performer } from '@/game/cinematic/Performer';
import { SCENES } from '@/game/modes/scenes';
import { STORY } from '@/game/modes/story';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { PROFILES } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { Double, Puppet, readMotion } from './stage';

/** Takes every call and does nothing: particles, pictures and lights. */
const silent = new Proxy(() => silent, { get: (_, k): unknown => (k === Symbol.toPrimitive ? () => 0 : silent), apply: (): unknown => silent, set: () => true }) as never;

/** A stage without a graphics card. Bodies, camera and everything that decides what happens are the real ones. */
class Boards {
  static shape = 16 / 9;
  readonly scene = new Scene(); readonly arena = { root: new Group(), floor: 0 }; readonly fx = silent; readonly env = { weather: { ...CALM }, light: 1, snap() { /* no light to change */ } };
  readonly director: CameraDirector; readonly rng: Rng; readonly idle: IdleController; readonly cast: Performer[] = []; readonly blocks = []; readonly booked = new Set<Performer>();
  fade = 0; blur = 1; time = 0; excitement = 0; gone = false;
  constructor(first: Framing, seed: number) { this.director = new CameraDirector(first); this.rng = new Rng(seed); this.idle = new IdleController(this.rng); }
  static open(_: unknown, o: { first: Framing; seed: number }) { return Promise.resolve(new Boards(o.first, o.seed)); }
  hire(id: string, side: 0 | 1) { const p = new Puppet(id), def = buildFighterDef(getCharacter(id)); p.enter({ def: [def, def], rules: { roundsToWin: 1, time: 0, finishers: false } }, side); return Promise.resolve(new Performer(new Double(p, def).view, side)); }
  enter(p: Performer) { this.cast.push(p); return p; }
  flash() { /* nobody is dazzled */ }
  update(dt: number) {
    this.time += dt; this.idle.audience.copy(this.director.cam.position); this.idle.update(this.cast, this.time, this.booked);
    for (const p of this.cast) p.update(dt, this.time, this.cast, this.blocks);
    this.director.update(Boards.shape, dt);
  }
  draw() { /* nobody looks */ }
  dispose() { this.gone = true; }
}
vi.mock('@/game/cinematic/Theatre', () => ({ Theatre: class { static open = (gr: unknown, o: never) => Boards.open(gr, o); } }));
vi.mock('@/game/cinematic/things', () => ({
  Workshop: class { static open = () => Promise.resolve({ dispose() { /* nothing made */ } }); },
  THINGS: new Proxy({}, { get: () => () => ({ object: new Group(), set() { /* nothing moves about it */ } }) }),
}));
vi.mock('@/game/animation/motion', async (original) => ({ ...(await original<object>()), loadMotion: () => Promise.resolve(true) }));

beforeAll(readMotion);
beforeEach(() => { Boards.shape = 16 / 9; });
const notes: string[] = []; afterAll(() => { if (process.env.STORY_NOTES) writeFileSync(process.env.STORY_NOTES, notes.join('\n')); });

const HERO = 'pistorius', PARTS = ['before', 'after'] as const, ALL = STORY.flatMap((c, n) => PARTS.map((part) => [`Kapitel ${n + 1} ${part === 'before' ? 'vorher' : 'nachher'}`, n, part, c.opponent] as const));
const open = (n: number, part: (typeof PARTS)[number], hero = HERO, voice: Voice | null = null) => Cutscene.open({ quality: PROFILES.LOW, prepare: () => Promise.resolve() } as unknown as GameRenderer, {
  plan: SCENES[n][part], text: STORY[n][part], arena: STORY[n].arena, hero: { id: hero }, rival: { id: STORY[n].opponent }, voice,
});
const STEP = 1 / 30;

describe('narrator', () => {
  it('says every word of the story, in lines that fit under the picture', () => {
    for (const c of STORY) for (const p of [...c.before, ...c.after]) {
      const l = subtitles(p);
      expect(l.join(' ').replace(/\s+/g, ' '), p).toBe(p.replace(/\s+/g, ' ').trim()); for (const x of l) expect(x.length, x).toBeLessThanOrEqual(96);
      const s = schedule(p, 0.5); for (const [i, x] of s.entries()) { expect(x.for, x.text).toBeGreaterThan(0.9); if (i) expect(x.at).toBeGreaterThanOrEqual(s[i - 1].at + s[i - 1].for - 1e-6); }
    }
  });
  it('waits for a voice that needs longer, but not for ever', () => {
    const said: string[] = [], voice = { busy: true, say(t: string) { said.push(t); }, stop() { this.busy = false; } }, d = new DialogueController('Erst ein Satz, der ein wenig dauert. Dann kommt noch einer, der genauso lang ist.', 0.2, voice);
    let t = 0, held = 0; while (t < d.length && held < 60) { if (d.update(t, STEP)) t += STEP; else held += STEP; }
    expect(held).toBeGreaterThan(0.5); expect(held).toBeLessThan(20); expect(said.length).toBe(d.lines.length);
  });
  it('is quiet while the picture stands still and says the line again afterwards', async () => {
    const said: string[] = []; let stopped = 0;
    const s = await open(0, 'before', HERO, { busy: false, say: (t) => said.push(t), stop: () => { stopped++; } });
    for (let i = 0; i < 60; i++) s.update(STEP);
    const line = s.line, before = said.length, at = JSON.stringify(s.state()), quiet = stopped;
    expect(line).toBeTruthy(); s.pause(true); expect(stopped).toBeGreaterThan(quiet);
    for (let i = 0; i < 200; i++) s.update(STEP);
    expect(JSON.stringify(s.state())).toBe(at); expect(s.line).toBe(line); expect(said.length).toBe(before);
    s.pause(false); expect(said.slice(before)).toEqual([line]); s.dispose();
  });
});

describe('scenes of the story', () => {
  it('there is one for every paragraph, and everything they ask for exists', () => {
    expect(SCENES).toHaveLength(STORY.length);
    for (const [name, n, part] of ALL) {
      const { beats, things = {}, cast = {} } = SCENES[n][part];
      expect(beats, name).toHaveLength(STORY[n][part].length);
      for (const m of beats.flatMap((b) => b.cues)) {
        if ('who' in m) expect(cast[m.who], `${name}: ${m.do} ${m.who}`).toBeDefined();
        if (m.do === 'thing') expect(things[m.id], `${name}: ${m.id}`).toBeDefined();
        const pose = m.do === 'act' || m.do === 'rest' ? m.id : m.do === 'stand' ? m.rest : m.do === 'walk' ? m.arms : undefined;
        if (pose && !['present', 'taunt', 'beaten', 'own'].includes(pose)) expect(canPlay(pose), `${name}: ${pose}`).toBe(true);
      }
    }
  });
  /** Where the heads are in a picture: -1..1, and metres from the camera. */
  type Heads = Partial<Record<Role, readonly [x: number, y: number, far: number]>>;
  const eye = new Vector3(), heads = (s: Cutscene): Heads => Object.fromEntries((['hero', 'rival'] as const).flatMap((r) => {
    const p = s.who(r), { cam } = s.theatre.director; if (!p?.visible) return [];
    const far = p.head(eye).distanceTo(cam.position); eye.project(cam); return eye.z < 1 ? [[r, [eye.x, eye.y, far]]] : [];
  }));
  /** Plays a scene to its end and calls for every picture. */
  const watch = (s: Cutscene, seen: (t: number) => void) => { let t = 0; while (!s.done && t < 90) { s.update(STEP); t += STEP; seen(t); } return t; };

  it.each(ALL)('%s: ends the same way, whether it is watched, skipped or leafed through', async (name, n, part) => {
    const watched = await open(n, part), lines = new Set<string>(), wide: Heads[] = [], free = (s: Cutscene, r: Role) => !s.theatre.booked.has(s.who(r)!);
    let near = 9, close = 9;
    const t = watch(watched, (t) => {
      if (watched.line) lines.add(watched.line);
      expect(watched.theatre.director.cam.position.y, `${name} ${t.toFixed(1)} s: Kamera im Boden`).toBeGreaterThan(0.1);
      const h = heads(watched), a = watched.who('hero'), b = watched.who('rival'); wide.push(h);
      for (const x of Object.values(h)) close = Math.min(close, x[2]);
      if (a?.visible && b?.visible) near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z));
    });
    expect(watched.done, `${name} dauert zu lange`).toBe(true);
    expect([...lines].join(' '), name).toBe(STORY[n][part].flatMap((p) => subtitles(p)).join(' '));
    expect(near, `${name}: Abstand der Figuren`).toBeGreaterThan(0.6); expect(close, `${name}: Kamera im Kopf`).toBeGreaterThan(0.45);
    const { cast: there, ...want } = watched.state();
    for (const how of ['übersprungen', 'geblättert']) {
      const s = await open(n, part);
      for (let i = 0; i < 15; i++) s.update(STEP);
      if (how === 'übersprungen') s.skip(); else while (!s.done) { s.next(); for (let i = 0; i < 40 && !s.done; i++) s.update(STEP); }
      const { cast: here, ...got } = s.state();
      expect(s.done).toBe(true); expect(got, `${name} ${how}`).toEqual(want);
      for (const r of ['hero', 'rival'] as Role[]) {
        const x = there[r], y = here[r]; expect(!!y, `${name} ${how}: ${r}`).toBe(!!x); if (!x) continue;
        expect(y.visible, `${name} ${how}: ${r}`).toBe(x.visible); if (!x.visible) continue;
        // whoever is free again picks a pose of their own to wait in
        expect(free(s, r)).toBe(free(watched, r)); if (!free(s, r)) expect(y.rest, `${name} ${how}: ${r}`).toBe(x.rest);
        expect(Math.hypot(x.x - y.x, x.z - y.z), `${name} ${how}: ${r} steht woanders`).toBeLessThan(0.06); expect(Math.abs(Math.atan2(Math.sin(x.heading - y.heading), Math.cos(x.heading - y.heading))), `${name} ${how}: ${r} schaut woandershin`).toBeLessThan(0.12);
      }
      s.dispose();
    }
    watched.dispose();
    // the same on an upright phone: whoever is well inside of the picture on a wide screen is in it there too, and nobody has to look for them through a telescope
    Boards.shape = 9 / 19.5;
    const tall = await open(n, part), well = (h?: readonly number[]) => !!h && Math.abs(h[0]) < 0.72 && h[1] < 0.8 && h[1] > -0.6;
    let i = 0, lost = 0, worst = 0, from = '';
    watch(tall, (t) => {
      const w = wide[i++], h = heads(tall); if (!w) return;
      for (const r of ['hero', 'rival'] as Role[]) if (well(w[r]) && h[r]) { const x = Math.abs(h[r]![0]); if (x > worst) worst = x; if (x > 0.93) { lost++; from ||= `${r} ${t.toFixed(1)} s`; } }
    });
    tall.dispose();
    // a ride that ends at a sign may leave somebody behind for a moment, but no longer than two seconds
    expect(lost * STEP, `${name}: hochkant aus dem Bild ab ${from}`).toBeLessThan(2);
    notes.push(`${name}: ${t.toFixed(1)} s, Figuren ${near.toFixed(2)} m, Kamera ${close.toFixed(2)} m; hoch: ${worst.toFixed(2)}, ${lost} Bilder ${from}`);
  });
});
