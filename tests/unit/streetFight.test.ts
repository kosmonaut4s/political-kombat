import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STAGE_HALF } from '@/game/combat/constants';
import type { FightConfig, FightSession } from '@/game/core/FightSession';
import { input } from '@/game/input/InputManager';
import { FightView } from '@/game/rendering/FightView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { defaultPost, type PostParams } from '@/game/rendering/PostPipeline';
import { PROFILES } from '@/game/rendering/quality';
import { readCity } from '@/world/city/City';
import { MEMORIAL } from '@/world/city/format';
import { CITY_START, placesIn } from '@/world/city/places';
import { CELLS, CHUNK, type Chunk, type Solid } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { depth, findSpot, nearMemorial, type Spot } from '@/world/fight/spot';
import { openStreetFight } from '@/world/fight/StreetFight';
import type { View } from '@/world/WorldSession';
import { RULES } from './helpers';

const box = (x: number, z: number, w: number, d: number, top: number, more: Partial<Solid> = {}): Solid => ({ ring: [x - w / 2, z - d / 2, x + w / 2, z - d / 2, x + w / 2, z + d / 2, x - w / 2, z + d / 2], base: -2, top, ...more });
function place(solids: Solid[] = [], height: (x: number, z: number) => number = () => 0, low: number[] = []): Ground {
  const n = CELLS + 1, side = CHUNK / CELLS, g = new Ground(), chunk: Chunk = { cx: 0, cz: 0, solids, low, things: [], heights: Float32Array.from({ length: n * n }, (_, i) => height((i % n) * side, Math.floor(i / n) * side)) };
  g.add(chunk); return g;
}
/** A point of the fight in the world. */
const at = (s: Spot, u: number, v: number) => ({ x: s.x + Math.cos(s.yaw) * u + Math.sin(s.yaw) * v, y: s.y + Math.tan(s.tilt) * u, z: s.z - Math.sin(s.yaw) * u + Math.cos(s.yaw) * v });
/** What is wrong with a place, looked at much more closely than when it was chosen. */
function wrong(g: Ground, s: Spot): string[] {
  const bad: string[] = [];
  for (let u = -STAGE_HALF; u <= STAGE_HALF; u += 0.2) {
    for (let v = -1.2; v <= 1.2; v += 0.3) { const p = at(s, u, v); g.near(p.x, p.z, 0.05, (o) => { if (o.top > p.y + 0.12 && o.base < p.y + 2) bad.push(`stage ${u.toFixed(1)} ${v.toFixed(1)}`); }); }
    const p = at(s, u, 0), h = g.height(p.x, p.z)!; if (h > p.y + 0.01 || h < p.y - 0.12) bad.push(`ground ${u.toFixed(1)}: ${(h - p.y).toFixed(3)}`);
  }
  for (let u = -5; u <= 5; u += 0.5) for (let v = 1.5; v <= 8; v += 0.3) { const p = at(s, u, v); if (!g.clear(p.x, p.y + 1.5, p.z, 0.05)) bad.push(`camera ${u} ${v.toFixed(1)}`); }
  return bad;
}

describe('a place for a fight on the street', () => {
  it('is right here on an empty square, and looks the way that is preferred', () => {
    const s = findSpot(place(), 120, 120, 0.7)!;
    expect(s).toMatchObject({ x: 120, z: 120, tilt: 0 }); expect(s.y).toBeCloseTo(0); expect(s.yaw).toBeCloseTo(0.7);
  });
  it('lies on a slope as the ground does', () => {
    const s = findSpot(place([], (x) => x * 0.04), 120, 120, 0)!;
    expect(s.tilt).toBeCloseTo(Math.atan(0.04), 4); expect(at(s, 5, 0).y).toBeCloseTo(125 * 0.04, 2);
    expect(findSpot(place([], (x, z) => (x + z) * 0.4), 120, 120)).toBeNull();
  });
  it('turns away from walls, fits into a street and is not there in a narrow alley', () => {
    const wall = place([box(120, 124, 60, 1, 8)]), s = findSpot(wall, 120, 121, 0)!; expect(wrong(wall, s)).toEqual([]);
    const street = place([box(120, 114, 90, 1, 8), box(120, 126, 90, 1, 8)]), t = findSpot(street, 120, 120)!; expect(wrong(street, t)).toEqual([]); expect(Math.abs(Math.sin(t.yaw))).toBeLessThan(0.4);
    expect(findSpot(place([box(120, 117, 90, 1, 8), box(120, 123, 90, 1, 8)]), 120, 120)).toBeNull();
  });
  it('has no post in it and none before the camera, wherever on the square it stands', () => {
    for (let x = 114; x <= 126; x += 0.7) for (let z = 120.5; z <= 128; z += 0.7) {
      const g = place([box(x, z, 0.2, 0.2, 4, { thin: true })]), s = findSpot(g, 120, 120, 0)!, dx = x - s.x, dz = z - s.z, u = Math.cos(s.yaw) * dx - Math.sin(s.yaw) * dz, v = Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz;
      expect(wrong(g, s)).toEqual([]); expect(Math.abs(u) < 5.5 && v > 0 && v < 7.5, `${x} ${z}`).toBe(false);
    }
  });
  it('keeps benches out of the middle and from before the feet, but does not give up because of them', () => {
    for (let x = 114; x <= 126; x += 1.5) for (let z = 117.5; z <= 127; z += 1.5) {
      const s = findSpot(place([], undefined, [x, z]), 120, 120, 0)!, dx = x - s.x, dz = z - s.z, u = Math.cos(s.yaw) * dx - Math.sin(s.yaw) * dz, v = Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz;
      expect(Math.abs(u) < STAGE_HALF && v > -1.5 && v < 7.5, `${x} ${z}`).toBe(false);
    }
    expect(findSpot(place([], undefined, Array.from({ length: 1800 }, (_, i) => (i % 2 ? 105 + ((i - 1) / 2 % 30) : 105 + Math.floor(i / 60)))), 120, 120)).not.toBeNull();
  });
  it('knows how far back a camera can go: up to the first post, tree or wall', () => {
    const s: Spot = { x: 120, y: 0, z: 120, yaw: 0, tilt: 0 }, at = (o: Solid) => depth(place([o]), s);
    expect(depth(place(), s)).toBe(21);
    for (const [x, d] of [[118, 12], [121.3, 15.5], [125, 9.4]]) { const v = at(box(x, 120 + d, 0.2, 0.2, 5, { thin: true })); expect(v).toBeLessThan(d - 0.2); expect(v).toBeGreaterThan(d - 1.5); }
    expect(at(box(120, 131, 60, 1, 9))).toBeLessThan(10.3); expect(at(box(120, 131, 60, 1, 0.4))).toBe(21);
  });
  it('does not reach beyond the end of the world', () => { expect(findSpot(place(), 1, 120, 0)!.x).toBeGreaterThan(1); expect(findSpot(place(), 900, 900)).toBeNull(); });
  it('is never near the memorial', () => {
    expect(nearMemorial(MEMORIAL.x1 + 59, 560)).toBe(true); expect(nearMemorial(MEMORIAL.x1 + 61, 560)).toBe(false);
    const g = new Ground(); for (const cx of [-1, 0, 1]) for (const cz of [1, 2]) g.add({ cx, cz, solids: [], things: [], heights: new Float32Array((CELLS + 1) ** 2) });
    expect(findSpot(g, MEMORIAL.x1 + 55, 560)).toBeNull();
    for (const a of [0, 1, 2, 3]) { const s = findSpot(g, MEMORIAL.x1 + 61, 560, a)!; for (const u of [-STAGE_HALF, STAGE_HALF]) { const p = at(s, u, 0); expect(nearMemorial(p.x, p.z)).toBe(false); } }
  });
  it('is found all round the start in the real city', () => {
    const dir = 'public/assets/world/', g = new Ground();
    for (const f of readdirSync(dir)) if (/^-?[01]_[01]\./.test(f)) g.add(readCity(new Uint8Array(gunzipSync(readFileSync(dir + f))).buffer, placesIn));
    let found = 0, tried = 0;
    for (let x = -40; x <= 40; x += 10) for (let z = -20; z <= 20; z += 10) { tried++; const s = findSpot(g, CITY_START.x + x, CITY_START.z + z); if (s) { found++; expect(wrong(g, s), `${x} ${z}`).toEqual([]); } }
    expect(findSpot(g, CITY_START.x, CITY_START.z)).not.toBeNull(); expect(found / tried).toBeGreaterThan(0.5);
  });
});

describe('a fight on the street', () => {
  const OWN: PostParams = { ...defaultPost(), exposure: 1.2, saturation: 1.1, contrast: 1.1, vignette: 0.3 }, SIDES = [-2.5, 2.5];
  const player = (id: string) => ({ id, outfit: 0, control: 'dummy' as const, skill: 0 }), config: FightConfig = { arena: 'brandenburg', seed: 1, rules: RULES, players: [player('merkel'), player('scholz')] };
  let gr: { onResize: (() => void) | null }, seen: { eye: Vector3; places: number[]; look: PostParams }[], steps: number[];
  /** All of it but the figures, which need a browser. The camera of the fight looks at the middle of the stage from `far` metres away. */
  async function open(ground: Ground, far = 6) {
    for (const f of ['addEventListener', 'removeEventListener', 'cancelAnimationFrame']) vi.stubGlobal(f, () => undefined);
    const cam = new PerspectiveCamera(50, 0.5); cam.position.set(0, 1.5, far); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
    gr = Object.assign({ onResize: null }, { gl: { setRenderTarget() { /* no buffers */ } }, prepare: () => Promise.resolve(), tick() { /* no clock */ } }); seen = []; steps = [];
    vi.spyOn(FightView, 'create').mockImplementation((_, o) => {
      const view = { scene: new Scene(), camera: { cam }, post: { ...defaultPost(), ...o.host!.arena.post }, fighters: [], meta: o.host!.meta, onEvents() { /* nothing to see */ }, dispose() { /* nothing there */ }, draw() { o.host!.draw(view as unknown as FightView); }, render(...a: number[]) { steps.push(a[4]); } };
      return Promise.resolve(view as unknown as FightView);
    });
    const view = { world: new Group(), draw(lens: PerspectiveCamera, _x: number, _y: number, _z: number, _floor: number, _time: number, _dt: number, post: (own: PostParams) => PostParams) {
      lens.updateMatrixWorld(); seen.push({ eye: lens.position.clone(), places: SIDES.map((u) => new Vector3(120 + u, 1, 120).project(lens).x), look: post(OWN) });
    } } as unknown as View;
    const { session } = await openStreetFight(gr as unknown as GameRenderer, { view, ground }, { x: 120, y: 0, z: 120, yaw: 0, tilt: 0 }, config, { feel: { shake: 1, punch: 1, distance: 1 }, reducedMotion: false }, 0);
    return { session, cam };
  }
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('is filmed from before a wall or a tree, so wide that both are as large as without it', async () => {
    const { cam } = await open(place(), 16), places = SIDES.map((u) => new Vector3(u, 1, 0).project(cam).x);
    expect(seen[0].eye.z).toBeCloseTo(136); expect(seen[0].places[1]).toBeCloseTo(places[1]);
    // the tree is not in the way of the camera itself, but would stand in the picture
    for (const [solid, z] of [[box(120, 131, 60, 1, 9), 130.5], [box(121, 131, 0.3, 0.3, 6, { thin: true }), 130.85]] as const) {
      await open(place([solid]), 16);
      expect(seen[0].eye.z).toBeLessThan(z - 0.2); expect(seen[0].eye.z).toBeGreaterThan(z - 1.5);
      seen[0].places.forEach((x, i) => expect(x).toBeCloseTo(places[i], 2));
    }
  });
  it('lays its effects over the look of the city and leaves that alone otherwise', async () => {
    const { session } = await open(place());
    expect(seen[0].look).toEqual(OWN);
    Object.assign(session.view.post, { exposure: 0.5, saturation: 0.4, contrast: 0.08, vignette: 0.3, radial: 0.05, aberration: 0.01, blur: 0.6, focus: 4 }); session.view.post.flash.setRGB(1, 1, 1); session.view.draw();
    const { look } = seen[1]; expect(look).toMatchObject({ bloom: OWN.bloom, radial: 0.05, aberration: 0.01, blur: 0.6, focus: 4 }); expect(look.flash.r).toBe(1);
    expect([look.exposure, look.saturation, look.contrast, look.vignette].map((v) => +v.toFixed(3))).toEqual([0.6, 0.44, 1.18, 0.6]);
  });

  it('builds no arena into the city when another quality level is chosen', async () => {
    const view = Object.assign(Object.create(FightView.prototype) as object, { gr: { quality: PROFILES.LOW }, quality: PROFILES.HIGH, o: { host: {} } }) as unknown as FightView;
    await view.change(); expect(view.quality).toBe(PROFILES.HIGH);
  });

  /** Starts it with a clock that is turned by hand; gives what draws the next picture. */
  const begin = (session: FightSession, now: { ms: number }) => {
    let next: FrameRequestCallback = () => undefined;
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { next = f; return 1; }); vi.spyOn(performance, 'now').mockImplementation(() => now.ms);
    session.start(); return (at: number) => next(at);
  };
  it('never goes back in time: a picture can be older than the end of the pause before it', async () => {
    const { session } = await open(place()), now = { ms: 1000 }, picture = begin(session, now);
    picture(1016); session.setPaused(true); picture(1033); now.ms = 1050; session.setPaused(false); picture(1042); picture(1066);
    expect(steps).toHaveLength(3); expect(steps[1]).toBe(0); expect(steps[2]).toBeCloseTo(0.024);
    session.dispose();
  });
  it('takes nothing away from the next fight when it is given up before it has begun', async () => {
    const { session } = await open(place()), end = vi.spyOn(input, 'end'), mine = () => undefined;
    gr.onResize = mine; session.dispose(); expect(end).not.toHaveBeenCalled(); expect(gr.onResize).toBe(mine);
    const { session: begun } = await open(place()); begin(begun, { ms: 0 }); expect(gr.onResize).not.toBeNull(); end.mockClear();
    begun.dispose(); expect(end).toHaveBeenCalled(); expect(gr.onResize).toBeNull();
  });
});
