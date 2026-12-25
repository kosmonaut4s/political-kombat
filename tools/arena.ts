/** Development tool: renders one arena with two fighters in it. Exposes window.arenaShot(). */
import { type Fog, type Mesh, type MeshStandardMaterial, Scene } from 'three';
import { sceneClip } from '@/game/animation/clips';
import { stanceOf } from '@/game/animation/stances';
import { POSE_SIZE, sampleClip } from '@/game/animation/pose';
import { loadArena } from '@/game/arenas';
import type { ArenaId, ArenaInstance } from '@/game/arenas/types';
import { FightCamera } from '@/game/camera/FightCamera';
import { CharacterModel } from '@/game/characters/CharacterModel';
import { getCharacter } from '@/game/characters/roster';
import { GameRenderer } from '@/game/rendering/GameRenderer';
import { markActor, PlanarReflection } from '@/game/rendering/PlanarReflection';
import { defaultPost } from '@/game/rendering/PostPipeline';
import type { QualityId } from '@/game/rendering/quality';
import { type InvalidPixels, invalidPixels } from './invalid';

interface Shot { arena: ArenaId; quality: QualityId; t?: number; excitement?: number; gap?: number; x?: number; ids?: [string, string]; clips?: [string, string]; f?: number; actors?: boolean; mirror?: boolean }
const gr = new GameRenderer(document.getElementById('c') as HTMLCanvasElement);
const scene = new Scene(), cam = new FightCamera(), pose = new Float32Array(POSE_SIZE);
let current = '', arena: ArenaInstance | null = null, refl: PlanarReflection | null = null;
const actors = new Map<string, CharacterModel>();

async function arenaShot(s: Shot) {
  const key = s.arena + s.quality;
  const t0 = performance.now();
  if (current !== key) {
    arena?.dispose(); refl?.dispose(); scene.clear();
    gr.setQuality(s.quality);
    refl = gr.quality.reflection ? new PlanarReflection(gr.quality.reflection, gr.quality.reflectWorld) : null;
    arena = await loadArena(s.arena, { renderer: gr.gl, q: gr.quality, reflection: refl });
    scene.add(arena.root);
    scene.environment = arena.environment; scene.environmentIntensity = arena.envIntensity; scene.fog = arena.fog as Fog | null; scene.background = arena.background;
    const k = arena.key; k.castShadow = gr.quality.shadow > 0;
    k.shadow.mapSize.setScalar(gr.quality.shadow || 512); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.018; k.shadow.radius = 2.5;
    Object.assign(k.shadow.camera, { left: -5.5, right: 5.5, top: 4, bottom: -3, near: 0.5, far: 22 }); k.shadow.camera.updateProjectionMatrix();
    cam.configure(arena.camera);
    current = key;
  }
  const loadMs = performance.now() - t0, a = arena!, gap = s.gap ?? 2, x = s.x ?? 0, ids = s.ids ?? ['merkel', 'merz'];
  const bodies = [];
  for (const m of actors.values()) m.root.visible = false;
  for (const i of [0, 1] as const) {
    if (s.actors === false) break;
    const k = `${i}${ids[i]}`;
    let m = actors.get(k);
    if (!m) { m = await CharacterModel.load(getCharacter(ids[i]), 0, gr.quality); actors.set(k, m); markActor(m.root); }
    sampleClip(pose, sceneClip(s.clips?.[i] ?? 'stand', stanceOf(m.config)), s.f ?? 0);
    m.setPose(pose, i === 1);
    m.root.visible = true;
    m.root.position.x = x + (i ? gap / 2 : -gap / 2); m.root.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
    scene.add(m.root);
    bodies.push({ x: m.root.position.x, y: 0, height: m.height });
  }
  const A = bodies[0] ?? { x: x - gap / 2, y: 0, height: 1.8 }, B = bodies[1] ?? { x: x + gap / 2, y: 0, height: 1.8 };
  a.key.position.set(x + a.keyOffset[0], a.keyOffset[1], a.keyOffset[2]); a.key.target.position.set(x, 0.8, 0); a.key.target.updateMatrixWorld();
  a.update({ t: s.t ?? 3, dt: 0.016, focusX: x, excitement: s.excitement ?? 0.2 });
  gr.resize();
  cam.update(A, B, gr.aspect, 0.016, true);
  const post = { ...defaultPost(), ...a.post };
  if (s.mirror) for (const o of a.floor) { const m = (o as Mesh).material as MeshStandardMaterial; m.roughness = 0; }
  gr.beginFrame();
  if (refl) refl.render(gr.gl, scene, cam.cam, a.floor);
  const t1 = performance.now();
  gr.render(scene, cam.cam, post, 1);
  return { loadMs: Math.round(loadMs), drawMs: Math.round(performance.now() - t1), ...gr.frameStats(), textures: gr.gl.info.memory.textures, geometries: gr.gl.info.memory.geometries };
}
declare global { interface Window { arenaShot: typeof arenaShot; invalidPixels: (blame?: boolean) => InvalidPixels; arenaReady: boolean } }
window.arenaShot = arenaShot;
window.invalidPixels = (blame) => invalidPixels(gr, blame ? scene : undefined, cam.cam);
window.arenaReady = true;
