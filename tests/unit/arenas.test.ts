import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Color, Group, type Material, type Mesh, Texture } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMatch, step } from '@/game/combat/sim';
import type { MatchState } from '@/game/combat/types';
import { tr, translate } from '@/i18n';
import { arenaEnds, opponentOf } from '@/store/arenaWins';
import { LEVELS, sanitizeGuide, today, useGuide } from '@/store/guide';
import { type ArenaPlace, ARENAS, type RuleId } from '@/world/city/arenas';
import { readCity } from '@/world/city/City';
import { SURF } from '@/world/city/format';
import { BOARDS, placesIn } from '@/world/city/places';
import { STALLS } from '@/world/city/stalls';
import { CHUNK, type Chunk, chunkOf, keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { applyRule, DEPARTURE, signal } from '@/world/fight/arenaRules';
import { arenaAt, arenaSpot } from '@/world/fight/arenaSpot';
import { calm } from '@/world/fight/passerby';
import { RIVALS } from '@/world/fight/rivalList';
import { NOTICES } from '@/world/view/city/ArenaArt';
import { shapesOf } from '@/world/view/city/ArenaShapes';
import { Arenas } from '@/world/view/city/Arenas';
import { Entrances } from '@/world/view/city/Entrances';
import type { Shared } from '@/world/view/city/shared';
import { envOf, fight } from './helpers';

describe('where the arenas are', () => {
  const DIR = 'public/assets/world/', { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }, ground = new Ground(), city = new Map<string, Chunk>();
  const wanted = new Set(ARENAS.flatMap(({ x, z }) => [-22, 0, 22].flatMap((a) => [-22, 0, 22].map((b) => keyOf(chunkOf(x + a), chunkOf(z + b))))));
  for (const k of wanted) if (chunks[k]) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + chunks[k]))).buffer, placesIn); city.set(k, c); ground.add(c); }
  const surf = (layer: number, x: number, z: number) => { const c = city.get(keyOf(chunkOf(x), chunkOf(z)))!; return c.city!.a.surf[layer * SURF * SURF + Math.round((z - c.cz * CHUNK) * 2) * SURF + Math.round((x - c.cx * CHUNK) * 2)]; };
  it.each(ARENAS.map((a) => [a.id, a] as const))('%s has room, is quiet for nobody, and lies on no road and in no water', (_, a) => {
    expect(a.id).toMatch(/^[a-z0-9-]{2,32}$/); expect(arenaAt(a.x, a.z)).toBe(a);
    expect(arenaSpot(ground, a), 'room for the stage and the camera').not.toBeNull();
    for (let u = -9; u <= 9; u += 1.5) for (let v = -7; v <= 7; v += 1.5) { const x = a.x + Math.cos(a.yaw) * u + Math.sin(a.yaw) * v, z = a.z - Math.sin(a.yaw) * u + Math.cos(a.yaw) * v; expect(calm(x, z)).toBe(false); expect(surf(0, x, z), 'road').toBeLessThan(128); expect(surf(2, x, z), 'water').toBeLessThan(128); }
    for (const o of [...RIVALS, ...STALLS, ...BOARDS]) expect(Math.hypot(o.x - a.x, o.z - a.z)).toBeGreaterThan(11);
  });
  it('there is one in every district, and each has a rule, a look and a name of its own, in English too', () => {
    const own = (f: (a: ArenaPlace) => string) => new Set(ARENAS.map(f)).size;
    expect(ARENAS).toHaveLength(10); for (const f of [(a: ArenaPlace) => a.id, (a: ArenaPlace) => a.district, (a: ArenaPlace) => a.rule, (a: ArenaPlace) => a.title]) expect(own(f)).toBe(10);
    for (const a of ARENAS) { for (const s of [a.title, a.ruleText, NOTICES[a.id]]) expect(translate(s, 'en'), s).not.toBe(s); expect(tr(a.title)).toBe(a.title); }
    for (let i = 0; i < 10; i++) { const { solid, light } = shapesOf(i); expect(solid.attributes.position.count).toBeLessThan(40_000); for (const g of [solid, light]) for (const v of g.attributes.position.array) if (!Number.isFinite(v)) throw new Error(ARENAS[i].id); }
  });
});

describe('what the rules do', () => {
  /** Runs a fight in which nobody presses anything, unless `keys` say so. */
  const run = (rule: RuleId, frames: number, set?: (s: MatchState) => void, each?: (s: MatchState) => void) => { const env = envOf('merkel', 'scholz', { roundsToWin: 1, time: rule === 'clock' ? DEPARTURE : 0, finishers: false }), s = fight(env, 2); set?.(s); for (let i = 0; i < frames; i++) { step(s, [0, 0], env); applyRule(rule, s); each?.(s); } return s; };
  const lost = (s: MatchState, i: 0 | 1) => s.f[i].maxHp - s.f[i].hp;
  it('walls throw back and hurt', () => { const s = run('wall', 40, (m) => { m.f[1].x = 4.6; }); expect(lost(s, 1)).toBe(25); expect(s.f[1].x).toBeLessThan(4); expect(lost(s, 0)).toBe(0); });
  it('a hit heals whoever strikes', () => { const s = fight(envOf()); s.f[0].hp = 100; s.events = [{ t: 'hit', by: 0, dmg: 100, heavy: true } as never]; applyRule('drain', s); expect(s.f[0].hp).toBe(135); expect(s.events).toContainEqual({ t: 'heal', who: 0 }); });
  it('the stage shrinks', () => { const s = run('shrink', 3400, (m) => { m.f[0].x = -6; m.f[1].x = 6; }); expect(s.f.map((f) => f.x)).toEqual([-2.3, 2.3]); });
  it('files hit whoever stands below them, after a warning', () => { const { x } = signal('files', 299), s = run('files', 340, (m) => { m.f[0].x = x; m.f[1].x = x > 0 ? x - 3 : x + 3; }); expect(lost(s, 0)).toBe(60); expect(lost(s, 1)).toBe(0); expect(signal('files', 230).k).toBeGreaterThan(0); });
  it('a jump lasts longer, and ends', () => { const air = (rule: RuleId) => { let n = 0; const s = run(rule, 200, (m) => { m.f[0].y = 0.01; m.f[0].vy = 0.158; m.f[0].state = 'JUMPING'; }, (m) => { if (m.f[0].y > 0) n++; }); expect(s.f[0].y).toBe(0); return n; }; expect(air('light')).toBeGreaterThan(air('charge') * 1.4); });
  it('the floor strikes in its rhythm, only whoever stands on it', () => { const s = run('shock', 418, undefined, (m) => { m.f[1].y = Math.max(m.f[1].y, 0.5); m.f[1].vy = 0; }); expect([lost(s, 0), lost(s, 1)]).toEqual([0, 0]); const t = run('shock', 421, undefined, (m) => { m.f[1].y = Math.max(m.f[1].y, 0.5); m.f[1].vy = 0; }); expect([lost(t, 0), lost(t, 1)]).toEqual([50, 0]); });
  it('the train leaves after forty seconds: more health wins', () => { const s = run('clock', DEPARTURE * 60 + 30, (m) => { m.f[1].hp -= 10; }); expect(s.phase).not.toBe('fight'); expect(s.roundWinner).toBe(0); });
  it('light makes strong, wind pushes who does not hold on, and energy comes by itself', () => {
    const l = run('spot', 5, (m) => { m.f[0].x = 0; m.f[1].x = 4; }); expect([l.f[0].buffAtk > 0, l.f[1].buffAtk > 0]).toEqual([true, false]);
    const w = run('wind', 420, (m) => { m.f[1].x = 6; }); expect(w.f[0].x).toBeGreaterThan(1); expect(w.f[1].x).toBeLessThanOrEqual(6.4);
    expect(run('charge', 300).f[0].energy).toBeGreaterThan(40);
  });
  it('no rule ends a fight by itself, breaks a state or differs the second time', () => {
    const env = envOf('merkel', 'scholz', { roundsToWin: 1, time: 0, finishers: false }), play = (rule: RuleId) => { const s = createMatch(env, 'fight'); let n = 7; for (let i = 0; i < 4000 && s.phase === 'fight'; i++) { n = (n * 1103515245 + 12345) >>> 0; const a = i % 5 ? 0 : (n >>> 8) & 1023; step(s, [a, (n >>> 4) & 1023], env); applyRule(rule, s); for (const f of s.f) { if (![f.x, f.y, f.hp, f.energy].every(Number.isFinite) || Math.abs(f.x) > 6.5) throw new Error(rule); } } return JSON.stringify(s.f); };
    for (const { rule } of ARENAS) expect(play(rule), rule).toBe(play(rule));
    const s = run('shock', 6000, (m) => { m.f[0].hp = 5; }); expect(s.phase).toBe('fight'); expect(s.f[0].hp).toBe(1);
  });
});

describe('what a win brings', () => {
  beforeEach(() => useGuide.getState().reset());
  it('pays once a day in each arena, and every win brings somebody stronger, up to a limit', () => {
    const [a, b] = ARENAS; let last = 0;
    for (let i = 1; i <= LEVELS; i++) { const o = opponentOf(a); expect(o.bout).toMatchObject({ level: i, pays: i === 1 }); expect(o.skill).toBeGreaterThan(last); last = o.skill; arenaEnds(o.bout, false); expect(opponentOf(a).bout.level).toBe(i); arenaEnds(o.bout, true); }
    expect(opponentOf(a).bout).toMatchObject({ level: LEVELS, pays: false }); expect(opponentOf(b).bout).toMatchObject({ level: 1, pays: true });
    useGuide.getState().mark({ arenas: { [a.id]: { wins: 5, day: today() - 1 } } }); expect(opponentOf(a).bout.pays).toBe(true);
  });
  it('nothing strange gets into a save', () => { expect(sanitizeGuide({ arenas: { plenum: { wins: 99, day: -4 }, nirgendwo: { wins: 3 }, sparpaket: 'x' } }).arenas).toEqual({ plenum: { wins: 5, day: 0 } }); });
});

it('the shaders of arenas and entrances are there to be made while the city loads, for the same kind of shape as later, and stay when a piece of the city comes or goes', () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ fillRect() { }, fillText() { } }) }) });
  const world = new Group(), s = { world, q: { id: 'HIGH' }, uniforms: { uTime: { value: 0 }, uGlow: { value: new Texture() }, uHaze: { value: new Color() } } } as unknown as Shared;
  for (const Kind of [Arenas, Entrances]) {
    const layer = new Kind(s), first = world.children.find((o) => (o as Mesh).isMesh) as Mesh, looks = first.material as Material[]; let gone = 0; for (const m of looks) m.addEventListener('dispose', () => { gone++; });
    expect(first.visible).toBe(false); expect(looks).toHaveLength(3); expect(Object.keys(first.geometry.attributes)).toEqual(expect.arrayContaining(['position', 'normal']));
    layer.add({ cx: 90, cz: 90, city: null, solids: [], heights: new Float32Array(51 * 51) } as unknown as Chunk, '90_90'); layer.remove('90_90'); expect(gone).toBe(0); layer.dispose(); expect(gone).toBe(3); expect(world.children.some((o) => (o as Mesh).isMesh)).toBe(false);
  }
  vi.unstubAllGlobals();
});
