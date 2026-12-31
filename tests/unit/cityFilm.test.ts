import { Group, Mesh, type PerspectiveCamera, PointLight, Scene, ShaderMaterial, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScenePlan, Shot } from '@/game/cinematic/Cutscene';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { PROFILES } from '@/game/rendering/quality';
import { openCityFilm } from '@/world/cinema/CityFilm';
import { CELLS, CHUNK, type Solid } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import type { Spot } from '@/world/fight/spot';
import type { View } from '@/world/WorldSession';

// everything but the effects, which draw on a canvas, and the things, which load pictures
vi.mock('@/game/effects/Fx', () => ({ Fx: class {
  group = new Group(); lamp = new PointLight(); sprites = new Mesh(undefined, new ShaderMaterial({ vertexShader: 'void main() { gl_Position = viewMatrix * vec4( position, 1.0 ); }' }));
  constructor() { this.group.add(this.lamp, this.sprites); }
  update() { /* nothing flies */ } flush() { /* no lamp is lit */ } dispose() { /* nothing to free */ }
} }));
vi.mock('@/game/cinematic/things', () => ({ THINGS: {}, Workshop: class { static open = () => Promise.resolve({ dispose() { /* nothing made */ } }); } }));
vi.mock('@/game/animation/motion', async (original) => ({ ...(await original<object>()), loadMotion: () => Promise.resolve(true) }));

const SPOT: Spot = { x: 60, y: 2, z: 80, yaw: 0.7, tilt: 0.04 }, HERO = { hero: { id: 'merkel', outfit: 0 } };
const shot = (more: Partial<Shot> = {}): Shot => ({ at: [0, 1.2, 0], yaw: 20, pitch: 6, wide: 5, high: 2.4, fov: 32, ...more });
const plan = (s: Shot, more: ScenePlan['beats'][number]['cues'] = []): ScenePlan => ({ beats: [{ cues: [{ at: 0, do: 'camera', shot: s }, ...more] }] });

interface Seen { eye: Vector3; fov: number; near: number; x: number; z: number; floor: number; time: number; mark: Vector3; dark: number }
let world: { view: View; ground: Ground; advance(dt: number): void }, root: Group, seen: Seen[], own: number, mark: Mesh;

function city(solids: Solid[] = [], height: (x: number, z: number) => number = () => 2) {
  const n = CELLS + 1, side = CHUNK / CELLS, ground = new Ground();
  ground.add({ cx: 0, cz: 0, solids, things: [], heights: Float32Array.from({ length: n * n }, (_, i) => height((i % n) * side, Math.floor(i / n) * side)) });
  const sky = new Scene(); root = new Group(); sky.add(root); seen = []; own = 0; mark = new Mesh(); mark.position.set(2, 0, 1);
  const view = { world: root, draw(lens: PerspectiveCamera, x: number, _y: number, z: number, floor: number, time: number) {
    sky.updateMatrixWorld();
    const veil = root.getObjectsByProperty('renderOrder', 1000)[0] as Mesh<never, ShaderMaterial>;
    seen.push({ eye: lens.position.clone(), fov: lens.fov, near: lens.near, x, z, floor, time, mark: mark.getWorldPosition(new Vector3()), dark: veil.visible ? veil.material.uniforms.uFade.value as number : 0 });
  } } as unknown as View;
  world = { view, ground, advance() { own++; } };
}
const gr = { quality: PROFILES.HIGH, aspect: 16 / 9, gl: { setRenderTarget() { /* no buffers */ } }, prepare: () => Promise.resolve() } as unknown as GameRenderer;
const HEARS = (p: ScenePlan, live: (s: number) => void) => openCityFilm(gr, world, SPOT, { plan: p, text: ['Berlin sieht zu.'], live }, HERO, { calm: true }, 100);
const open = (p: ScenePlan, wanted?: () => boolean, spot = SPOT) => openCityFilm(gr, world, spot, { plan: p, text: ['Berlin sieht zu.'] }, HERO, { calm: true }, 100, wanted);
/** A point of the scene in the world. */
const at = (u: number, y: number, v: number, s = SPOT) => new Vector3(s.x + Math.cos(s.yaw) * (Math.cos(s.tilt) * u - Math.sin(s.tilt) * y) + Math.sin(s.yaw) * v, s.y + Math.sin(s.tilt) * u + Math.cos(s.tilt) * y, s.z - Math.sin(s.yaw) * (Math.cos(s.tilt) * u - Math.sin(s.tilt) * y) + Math.cos(s.yaw) * v);

describe('a film in the city', () => {
  beforeEach(() => city());

  it('hangs in the world only while a picture is drawn, and leaves nothing behind', async () => {
    const { scene, close } = await open(plan(shot())), { theatre } = scene;
    expect(own).toBe(1); expect(seen).toHaveLength(0);
    theatre.scene.add(mark); scene.update(0.5); scene.draw();
    const { position: cam } = theatre.director.cam;
    expect(seen[0].mark.distanceTo(at(2, 0, 1))).toBeLessThan(1e-6);
    expect(seen[0].eye.distanceTo(at(cam.x, cam.y, cam.z))).toBeLessThan(1e-6);
    expect(seen[0].time).toBeCloseTo(100.5);
    // where bodies, cloth and effects are calculated the ground is at 0 again
    expect(theatre.scene.parent).toBeNull(); expect(mark.getWorldPosition(new Vector3()).toArray()).toEqual([2, 0, 1]);
    close(); expect(root.children).toHaveLength(0);
  });

  it('frees what it has made only when the world has drawn without it', async () => {
    const { scene, close } = await open(plan(shot())), freed = vi.spyOn(scene, 'dispose'); let left = -1;
    close(() => { left = root.children.length; expect(freed).not.toHaveBeenCalled(); });
    expect(left).toBe(0); expect(freed).toHaveBeenCalledOnce();
  });

  it('brings no lamp along, because every shader of the city would have to be made again', async () => {
    const { scene } = await open(plan(shot())), lamps: PointLight[] = [];
    scene.theatre.scene.traverse((o) => { if (o instanceof PointLight) lamps.push(o); });
    expect(lamps.map((l) => l.visible)).toEqual([false]);
  });

  it('tells the world before every picture how far its paragraph is, so that what the city shows of it keeps step', async () => {
    const heard: number[] = [], { scene, close } = await HEARS(plan(shot()), (s) => heard.push(s)); scene.update(0.5); scene.draw(); scene.update(0.25); scene.update(0.25); scene.draw();
    expect(heard).toHaveLength(2); expect(heard[0]).toBeCloseTo(0.5); expect(heard[1]).toBeCloseTo(1); close();
  });

  it('draws nothing once nobody wants it any more', async () => {
    const { close } = await open(plan(shot()), () => false);
    expect(own + seen.length + root.children.length).toBe(0); close();
  });

  it('comes closer with a wider angle where a house stands in the way', async () => {
    const flat = { ...SPOT, yaw: 0, tilt: 0 }, wall: Solid = { ring: [50, 84, 70, 84, 70, 88, 50, 88], base: 0, top: 20 };
    const free = await open(plan(shot({ yaw: 0 })), undefined, flat); free.scene.update(0.1); free.scene.draw(); expect(seen[0].eye.z).toBeGreaterThan(85);
    city([wall]);
    const { scene } = await open(plan(shot({ yaw: 0 })), undefined, flat); scene.update(0.1); scene.draw();
    const [{ eye, fov }] = seen, wide = (deg: number, d: number) => Math.tan((deg * Math.PI) / 360) * d, { cam, focus } = scene.theatre.director;
    expect(eye.z).toBeLessThan(83.8); expect(eye.z).toBeGreaterThan(83); expect(fov).toBeGreaterThan(cam.fov);
    // and shows just as much of what it looks at
    expect(wide(fov, eye.distanceTo(new Vector3(60, 3.2, 80)))).toBeCloseTo(wide(cam.fov, focus), 1);
  });

  it('stays above the ground, and tells the city where it is when it is far away', async () => {
    city([], (x, z) => (Math.hypot(x - 60, z - 80) > 30 ? 9 : 2));
    const { scene } = await open(plan(shot({ at: [0, 1, 0], yaw: 200, pitch: 2, wide: 60, high: 20 }))); scene.update(0.1); scene.draw();
    const [{ eye, x, z, floor, near }] = seen;
    expect(eye.y).toBeGreaterThanOrEqual(world.ground.height(eye.x, eye.z)! + 0.24);
    expect(Math.hypot(x - eye.x, z - eye.z)).toBeLessThan(1); expect(floor).toBeCloseTo(9); expect(near).toBeGreaterThan(0.3);
  });

  it('goes dark when the plan says so', async () => {
    const { scene } = await open(plan(shot(), [{ at: 0.2, do: 'fade', to: 1, for: 0.2 }]));
    scene.update(0.1); scene.draw(); for (let i = 0; i < 10; i++) scene.update(0.05); scene.draw();
    expect(seen.map((s) => s.dark)).toEqual([0, 1]);
  });
});
