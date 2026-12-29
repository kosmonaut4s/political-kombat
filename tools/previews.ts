/** Build tool: renders the pictures of the menus from the game's own models. Driven by tools/render-previews.mjs. */
import { ACESFilmicToneMapping, AmbientLight, Color, DirectionalLight, type Fog, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { sceneClip, STANCES } from '@/game/animation/clips';
import { stanceOf } from '@/game/animation/stances';
import { sampleAct } from '@/game/animation/life';
import { loadMotion, motion, sampleMotion } from '@/game/animation/motion';
import { patch, POSE_SIZE, type PosePatch, sampleClip } from '@/game/animation/pose';
import { laysOf } from '@/game/animation/touch';
import { loadArena } from '@/game/arenas';
import type { ArenaId, ArenaInstance } from '@/game/arenas/types';
import { CharacterModel, type Expression, NEUTRAL_FACE } from '@/game/characters/CharacterModel';
import { HEROES, heroConfig } from '@/game/characters/heroes';
import { getCharacter } from '@/game/characters/roster';
import { DEFAULT_AVATAR, type StoryAvatar } from '@/game/characters/storyAvatar';
import { GameRenderer } from '@/game/rendering/GameRenderer';
import { markActor, PlanarReflection } from '@/game/rendering/PlanarReflection';
import { defaultPost } from '@/game/rendering/PostPipeline';
import { PROFILES } from '@/game/rendering/quality';
import { useStoryAvatar } from '@/store/storyAvatar';

/** `clip` is a drawn scene, `act` a recording (f in seconds) */
interface Actor { id: string; outfit?: number; size?: number; clip?: string; act?: string; f?: number; x?: number; z?: number; ry?: number; mirror?: boolean; face?: Partial<Expression>; pose?: PosePatch }
interface Light { color: string; power: number; from: [number, number, number] }
interface Picture { arena: ArenaId; w: number; h: number; scale?: number; t?: number; quality?: 'HIGH' | 'ULTRA'; cam: [number, number, number]; at: [number, number, number]; fov: number; focus?: number; actors?: Actor[]; /** share of the width by which the scene is moved to the right */ shift?: number; exposure?: number; q?: number; lights?: Light[] }
/** Huge figure in the clouds behind the buildings, `size` metres high. */
interface Portrait { id: string; /** what the figure of the story looks like */ avatar?: Partial<StoryAvatar>; w: number; h: number; scale?: number; clip?: string; act?: string; f?: number; ry?: number; span?: number; top?: number; x?: number; face?: Partial<Expression>; q?: number; pose?: PosePatch }

/** Several figures on a transparent ground, to be put together with a background on the page. `fade` lets them end in smoke, `glow` is how much of the fire around them they take on. */
interface Cast { w: number; h: number; scale?: number; cam: [number, number, number]; at: [number, number, number]; fov: number; actors: Actor[]; lights: Light[]; ambient?: number; exposure?: number; fade?: [from: number, to: number]; glow?: number; q?: number }

const pose = new Float32Array(POSE_SIZE);
function apply(m: CharacterModel, a: Pick<Actor, 'clip' | 'act' | 'f' | 'mirror' | 'face' | 'pose'>) {
  const act = a.act ? motion(a.act) : null;
  if (act) (act.kind === 'act' ? sampleAct : sampleMotion)(pose, act, a.f ?? 0);
  else if (a.clip === 'guard') pose.set(STANCES[stanceOf(m.config)]);
  else sampleClip(pose, sceneClip(a.clip ?? 'stand', stanceOf(m.config)), a.f ?? 0);
  if (a.pose) pose.set(patch(pose, a.pose));
  // in the game the body does this
  m.rig.arms.touch.lays = laysOf(m.config.id);
  m.setPose(pose, !!a.mirror);
  m.setFace({ ...NEUTRAL_FACE, ...a.face });
}
/** Scales a finished frame down and encodes it. */
function encode(src: HTMLCanvasElement, w: number, h: number, q: number): string {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = w; c.height = h;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h);
  return c.toDataURL('image/webp', q);
}

// ---------------------------------------------------------------- portraits with transparent ground
let studio: { gl: WebGLRenderer; scene: Scene; cam: PerspectiveCamera } | null = null;
function openStudio() {
  if (studio) return studio;
  const gl = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.06;
  gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  scene.environment = new PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;
  const key = new DirectionalLight('#fff0dc', 2.35), cold = new DirectionalLight('#7fb0ff', 4.2), warm = new DirectionalLight('#ff9d55', 3.6);
  key.position.set(1.7, 3.1, 3.4); key.target.position.set(0, 1.4, 0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.003;
  Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 0.9, bottom: -0.9, near: 0.5, far: 9 });
  cold.position.set(-2.8, 2.6, -3); warm.position.set(3, 2.2, -2.6);
  scene.add(key, key.target, cold, warm, new AmbientLight('#7f8cab', 0.28));
  studio = { gl, scene, cam: new PerspectiveCamera(18, 1, 0.05, 40) };
  return studio;
}
async function portrait(p: Portrait): Promise<string> {
  if (p.avatar) useStoryAvatar.setState({ avatar: { ...DEFAULT_AVATAR, ...p.avatar } });
  const { gl, scene, cam } = openStudio(), k = p.scale ?? 2, hero = HEROES.find((h) => h.id === p.id), m = await CharacterModel.load(hero ? heroConfig(hero) : getCharacter(p.id), 0, PROFILES.ULTRA);
  apply(m, p);
  m.root.rotation.y = p.ry ?? 0.42;
  scene.add(m.root);
  m.root.updateWorldMatrix(true, true);
  gl.setPixelRatio(1); gl.setSize(p.w * k, p.h * k);
  const span = p.span ?? 1, mid = m.height + (p.top ?? 0.05) - span / 2;
  cam.aspect = p.w / p.h; cam.updateProjectionMatrix();
  cam.position.set(p.x ?? 0, mid + 0.04, span / 2 / Math.tan((cam.fov * Math.PI) / 360)); cam.lookAt(p.x ?? 0, mid, 0);
  m.updateMotion(cam.position, 0, 0, 0);
  gl.setClearColor(0, 0);
  gl.render(scene, cam);
  const url = encode(gl.domElement, p.w, p.h, p.q ?? 0.86);
  m.root.removeFromParent(); m.dispose();
  return url;
}

/** Smooth noise, 0..1. */
function noise(x: number, y: number): number {
  const at = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); }, i = Math.floor(x), j = Math.floor(y), u = (x - i) ** 2 * (3 - 2 * (x - i)), v = (y - j) ** 2 * (3 - 2 * (y - j));
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}
async function cast(p: Cast): Promise<string> {
  const { gl } = openStudio(), k = p.scale ?? 2, scene = new Scene(), cam = new PerspectiveCamera(p.fov, p.w / p.h, 0.1, 60), models: CharacterModel[] = [];
  scene.environment = studio!.scene.environment; scene.environmentIntensity = p.ambient ?? 0.3;
  for (const [i, l] of p.lights.entries()) {
    const d = new DirectionalLight(l.color, l.power);
    d.position.set(...l.from); d.target.position.set(0, 1.3, 0);
    if (!i) { d.castShadow = true; d.shadow.mapSize.set(4096, 4096); d.shadow.bias = -0.0004; d.shadow.normalBias = 0.003; Object.assign(d.shadow.camera, { left: -2.2, right: 2.2, top: 1.6, bottom: -1.6, near: 0.5, far: 14 }); }
    scene.add(d, d.target);
  }
  for (const a of p.actors) {
    const m = await CharacterModel.load(getCharacter(a.id), a.outfit ?? 0, PROFILES.ULTRA);
    apply(m, a);
    m.root.position.set(a.x ?? 0, 0, a.z ?? 0); m.root.rotation.y = a.ry ?? 0; m.root.scale.multiplyScalar(a.size ?? 1);
    scene.add(m.root); models.push(m);
  }
  cam.position.set(...p.cam); cam.lookAt(new Vector3(...p.at)); cam.updateMatrixWorld();
  for (const m of models) { m.root.updateWorldMatrix(true, true); m.updateMotion(cam.position, 0, 0, 0); }
  gl.setPixelRatio(1); gl.setSize(p.w * k, p.h * k); gl.setClearColor(0, 0);
  const was = gl.toneMappingExposure; gl.toneMappingExposure = p.exposure ?? was;
  gl.render(scene, cam);
  gl.toneMappingExposure = was;
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = p.w; c.height = p.h; g.imageSmoothingQuality = 'high'; g.drawImage(gl.domElement, 0, 0, p.w, p.h);
  if (p.fade || p.glow) {
    const d = g.getImageData(0, 0, p.w, p.h), px = d.data, heat = p.glow ?? 0, [from, to] = p.fade ?? [2, 3];
    for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue;
      const x = (i / 4) % p.w, y = Math.floor(i / 4 / p.w), l = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
      // light of the fire: shadows sink into deep red, lights turn to gold
      px[i] += (Math.min(1, 0.05 + l * 1.28) * 255 - px[i]) * heat; px[i + 1] += ((l ** 1.35) * 0.86 * 255 - px[i + 1]) * heat; px[i + 2] += ((l ** 2.1) * 0.62 * 255 - px[i + 2]) * heat;
      const smoke = noise(x / 90, y / 60) * 0.55 + noise(x / 38, y / 28) * 0.3 + noise(x / 15, y / 12) * 0.15, t = Math.min(1, Math.max(0, (y / p.h + (smoke - 0.5) * 0.24 - from) / (to - from)));
      px[i + 3] *= 1 - t * t * (3 - 2 * t);
    }
    g.putImageData(d, 0, 0);
  }
  for (const m of models) { m.root.removeFromParent(); m.dispose(); }
  scene.environment = null; scene.clear();
  return c.toDataURL('image/webp', p.q ?? 0.84);
}

// ---------------------------------------------------------------- pictures inside an arena
const canvas = document.getElementById('c') as HTMLCanvasElement;
let gr: GameRenderer | null = null;
async function picture(p: Picture): Promise<string> {
  const k = p.scale ?? 1.5;
  canvas.style.width = `${Math.round(p.w * k)}px`; canvas.style.height = `${Math.round(p.h * k)}px`;
  gr ??= new GameRenderer(canvas);
  gr.setQuality(p.quality ?? 'HIGH');
  gr.quality = { ...gr.quality, maxPixels: 1e8, pixelRatio: 1 };
  gr.resize(true);
  const scene = new Scene(), cam = new PerspectiveCamera(p.fov, p.w / p.h, 0.1, 400);
  const refl = gr.quality.reflection ? new PlanarReflection(gr.quality.reflection, gr.quality.reflectWorld) : null;
  const arena: ArenaInstance = await loadArena(p.arena, { renderer: gr.gl, q: gr.quality, reflection: refl });
  scene.add(arena.root);
  scene.environment = arena.environment; scene.environmentIntensity = arena.envIntensity; scene.fog = arena.fog as Fog | null; scene.background = arena.background;
  const x = p.focus ?? 0, key = arena.key;
  key.castShadow = true;
  key.shadow.mapSize.setScalar(4096); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.014; key.shadow.radius = 2;
  Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4, bottom: -3, near: 0.5, far: 22 }); key.shadow.camera.updateProjectionMatrix();
  key.position.set(x + arena.keyOffset[0], arena.keyOffset[1], arena.keyOffset[2]); key.target.position.set(x, 0.8, 0); key.target.updateMatrixWorld();
  for (const s of p.lights ?? []) { const l = new DirectionalLight(new Color(s.color), s.power); l.position.set(x + s.from[0], s.from[1], s.from[2]); l.target.position.set(x, 1.3, 0); scene.add(l, l.target); }
  const models: CharacterModel[] = [];
  for (const a of p.actors ?? []) {
    const m = await CharacterModel.load(getCharacter(a.id), a.outfit ?? 0, gr.quality);
    apply(m, a);
    m.root.position.set(a.x ?? 0, 0, a.z ?? 0); m.root.rotation.y = a.ry ?? 0;
    markActor(m.root); scene.add(m.root); models.push(m);
  }
  // a few steps so that flags, sparks and flames have left their starting state
  for (let i = 0; i < 12; i++) arena.update({ t: (p.t ?? 3) - (11 - i) * 0.05, dt: 0.05, focusX: x, excitement: 0.35 });
  cam.position.set(...p.cam); cam.lookAt(new Vector3(...p.at)); cam.updateMatrixWorld();
  if (p.shift) cam.setViewOffset(p.w, p.h, -p.shift * p.w, 0, p.w, p.h);
  for (const m of models) { m.root.updateWorldMatrix(true, true); m.updateMotion(cam.position, 0, 0, 0); }
  gr.beginFrame();
  refl?.render(gr.gl, scene, cam, arena.floor);
  gr.render(scene, cam, { ...defaultPost(), ...arena.post, vignette: 0.25, exposure: (arena.post.exposure ?? 1) * (p.exposure ?? 1) }, p.t ?? 3);
  const url = encode(canvas, p.w, p.h, p.q ?? 0.8);
  for (const m of models) { m.root.removeFromParent(); m.dispose(); }
  arena.dispose(); refl?.dispose(); key.dispose(); scene.clear();
  return url;
}

declare global { interface Window { portrait: typeof portrait; picture: typeof picture; cast: typeof cast; previewsReady: boolean } }
window.portrait = portrait; window.picture = picture; window.cast = cast;
window.previewsReady = await loadMotion() || true;
