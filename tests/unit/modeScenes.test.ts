import { Group, Scene, Vector3 } from 'three';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import { CameraDirector, type Framing } from '@/game/cinematic/CameraDirector';
import { Cutscene, type Role } from '@/game/cinematic/Cutscene';
import { CALM } from '@/game/cinematic/environment';
import { IdleController } from '@/game/cinematic/idle';
import { canPlay } from '@/game/cinematic/manners';
import { Performer } from '@/game/cinematic/Performer';
import { ARCADE_STAGES, arcadeStages } from '@/game/modes/arcade';
import { type ModeFilm, modeFilm } from '@/game/modes/modeScenes';
import { createTournament, type Tournament } from '@/game/modes/tournament';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { PROFILES } from '@/game/rendering/quality';
import { translate } from '@/i18n';
import type { Run } from '@/store/run';
import { Rng } from '@/utils/random';
import { Double, Puppet, readMotion } from './stage';

const silent = new Proxy(() => silent, { get: (_, k): unknown => (k === Symbol.toPrimitive ? () => 0 : silent), apply: (): unknown => silent, set: () => true }) as never;
/** A stage without a graphics card, as in story.test.ts. */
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

const name = (id: string) => getCharacter(id).shortName, film = (run: Run, me: string) => modeFilm(run, me, name);
const arcade = (me: string, stage: number, losses = 0, seed = 3): Run => ({ mode: 'arcade', seed, stages: arcadeStages(me, 0.5, seed), stage, losses });
const cup = (me: string, more: Partial<Tournament> = {}): Run => ({ mode: 'tournament', cup: { ...createTournament(me, 0.5, 3), ...more } });
const session = (won: number, over = true): Run => ({ mode: 'survival', seed: 3, won, health: 0, over });
const champion = (me: string) => cup(me, { round: 2, rounds: [[], [], [{ a: 'gysi', b: me, winner: me, score: [0, 2] }]] });

describe('films of the modes: when', () => {
  it('there is one for every event and none in between', () => {
    expect(Array.from({ length: ARCADE_STAGES + 1 }, (_, i) => film(arcade('merkel', i), 'merkel')?.title ?? null)).toEqual(['Auftakt', null, null, null, null, 'Schweres Gepäck', null, null, 'Wahlabend']);
    expect(film(arcade('merkel', 0, 1), 'merkel')).toBeNull(); // the first fight is lost: the beginning is over
    expect(film(cup('merkel'), 'merkel')?.title).toBe('Eröffnung'); expect(film(champion('merkel'), 'merkel')?.title).toBe('Auszählung');
    expect(film(cup('merkel', { out: true }), 'merkel')).toBeNull(); expect(film(cup('merkel', { round: 1 }), 'merkel')).toBeNull();
    expect(film(session(4), 'merkel')?.title).toBe('Nach der Sitzung'); expect(film(session(4, false), 'merkel')).toBeNull();
    for (const mode of ['versus', 'duel', 'training', 'online'] as const) expect(film({ mode }, 'merkel')).toBeNull();
  });
  it('a lost fight does not make a new event of the same station, a new run does', () => {
    expect(film(arcade('merkel', 5, 2), 'merkel')!.event).toBe(film(arcade('merkel', 5), 'merkel')!.event);
    expect(film(arcade('merkel', 5, 0, 4), 'merkel')!.event).not.toBe(film(arcade('merkel', 5), 'merkel')!.event);
  });
  it('announces the three who really come, also to somebody who is one of them', () => {
    for (const me of ['merkel', 'putin', 'trump', 'zelensky']) for (let seed = 1; seed < 12; seed++) {
      const run = arcade(me, 5, 0, seed), f = film(run, me)!, next = run.mode === 'arcade' ? run.stages.slice(5).map((s) => s.opponent) : [];
      expect(f.rival).toBe(next[0]); expect(next).not.toContain(me); expect(new Set(f.text.map(([l]) => l)).size, `${me} ${seed}`).toBe(6);
    }
  });
  it('counts whoever has been beaten', () => {
    expect(film(session(7), 'merkel')!.text[0]).toEqual(['{n} Gegner sind besiegt, alle übrigen sind nach Hause gegangen.', { n: 7 }]);
    expect(film(session(1), 'merkel')!.text[0][0]).toMatch(/^Ein Gegner ist/); expect(film(session(0), 'merkel')!.text[0][0]).toMatch(/^Besiegt ist niemand/);
  });
});

const FILMS: [string, string, Run][] = [
  ['Auftakt', 'merz', arcade('merz', 0)], ['Auftakt', 'merkel', arcade('merkel', 0)], ['Schweres Gepäck', 'gysi', arcade('gysi', 5)], ['Schweres Gepäck', 'trump', arcade('trump', 5)], ['Wahlabend', 'soeder', arcade('soeder', 8)], ['Wahlabend', 'merkel', arcade('merkel', 8)],
  ['Eröffnung', 'merz', cup('merz')], ['Eröffnung', 'merkel', cup('merkel')], ['Auszählung', 'merz', champion('merz')], ['Auszählung', 'merkel', champion('merkel')], ['Nach der Sitzung', 'merz', session(12)], ['Nach der Sitzung', 'merkel', session(1)],
];
const STEP = 1 / 30, open = (f: ModeFilm, me: string) => Cutscene.open({ quality: PROFILES.LOW, prepare: () => Promise.resolve() } as unknown as GameRenderer, { plan: f.plan, text: f.text.map(([l, v]) => translate(l, 'de', v)), arena: f.arena, hero: { id: me }, rival: { id: f.rival ?? me } });

describe('films of the modes: how', () => {
  it.each(FILMS)('%s with %s: everything is there, nobody is cut off, and it ends the same way when it is skipped', async (title, me, run) => {
    const f = film(run, me)!, { beats, things = {}, cast = {} } = f.plan;
    expect(beats).toHaveLength(f.text.length);
    for (const m of beats.flatMap((b) => b.cues)) {
      if ('who' in m) expect(cast[m.who], `${m.do} ${m.who}`).toBeDefined();
      if (m.do === 'thing') expect(things[m.id], m.id).toBeDefined();
      const pose = m.do === 'act' || m.do === 'rest' ? m.id : m.do === 'stand' ? m.rest : undefined;
      if (pose && !['present', 'taunt', 'beaten', 'own'].includes(pose)) expect(canPlay(pose), pose).toBe(true);
    }
    const flashes = beats.map((b) => b.cues.filter((m) => m.do === 'flash').map((m) => m.at).sort((a, b) => a - b));
    for (const l of flashes) for (let i = 1; i < l.length; i++) expect(l[i] - l[i - 1]).toBeGreaterThan(0.34);

    let want = {};
    for (const shape of [16 / 9, 9 / 19.5]) {
      Boards.shape = shape;
      const s = await open(f, me), head = new Vector3(); let t = 0, near = 9, half = 0, at = '';
      while (!s.done && t < 40) {
        s.update(STEP); t += STEP;
        const { cam } = s.theatre.director, seen = (['hero', 'rival'] as Role[]).filter((r) => s.who(r)?.visible).map((r) => { const far = s.who(r)!.head(head).distanceTo(cam.position); head.project(cam); near = Math.min(near, far); return [r, head.x, head.y + (0.16 / far) / Math.tan((cam.fov * Math.PI) / 360)] as const; });
        expect(cam.position.y).toBeGreaterThan(0.1);
        // whoever is in the picture has their head in it, between the bars
        for (const [r, x, y] of seen) if (Math.abs(x) < 0.86 && head.z < 1 && (y > 0.9 || y < -0.62)) { half++; at ||= `${r} ${t.toFixed(1)} s: ${x.toFixed(2)} ${y.toFixed(2)}`; }
      }
      expect(s.done).toBe(true); expect(t, `${title}: Dauer`).toBeGreaterThan(8); expect(t, `${title}: Dauer`).toBeLessThanOrEqual(20);
      expect(near, 'Kamera im Kopf').toBeGreaterThan(0.6); expect(half * STEP, `Kopf abgeschnitten ab ${at}`).toBeLessThan(0.5);
      if (shape > 1) want = s.state(); s.dispose();
    }
    Boards.shape = 16 / 9;
    const s = await open(f, me); for (let i = 0; i < 9; i++) s.update(STEP); s.skip();
    expect(s.done).toBe(true); const { cast: a, ...got } = s.state(), { cast: b, ...rest } = want as typeof got & { cast: typeof a };
    expect(got).toEqual(rest);
    for (const [r, x] of Object.entries(b)) { expect(a[r].visible).toBe(x.visible); expect(Math.hypot(a[r].x - x.x, a[r].z - x.z), `${r} steht woanders`).toBeLessThan(0.06); }
    s.dispose();
  }, 30_000);
});
