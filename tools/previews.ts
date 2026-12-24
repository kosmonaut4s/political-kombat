/** Build tool: renders the pictures of the menus from the game's own models. Driven by tools/render-previews.mjs. */
import { ACESFilmicToneMapping, AdditiveBlending, AmbientLight, CanvasTexture, Color, DirectionalLight, type Fog, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { sceneClip, STANCES } from '@/game/animation/clips';
import { sampleAct } from '@/game/animation/life';
import { loadMotion, motion, sampleMotion } from '@/game/animation/motion';
import { patch, POSE_SIZE, type PosePatch, sampleClip } from '@/game/animation/pose';
import { loadArena } from '@/game/arenas';
import type { ArenaId, ArenaInstance } from '@/game/arenas/types';
import { CharacterModel, type Expression, NEUTRAL_FACE } from '@/game/characters/CharacterModel';
import { getCharacter } from '@/game/characters/roster';
import { GameRenderer } from '@/game/rendering/GameRenderer';
import { markActor, PlanarReflection } from '@/game/rendering/PlanarReflection';
import { defaultPost } from '@/game/rendering/PostPipeline';
import { PROFILES } from '@/game/rendering/quality';

/** `clip` is a drawn scene, `act` a recording (f in seconds) */
interface Actor { id: string; outfit?: number; clip?: string; act?: string; f?: number; x?: number; z?: number; ry?: number; mirror?: boolean; face?: Partial<Expression>; pose?: PosePatch }
interface Light { color: string; power: number; from: [number, number, number] }
interface Picture { arena: ArenaId; w: number; h: number; scale?: number; t?: number; quality?: 'HIGH' | 'ULTRA'; cam: [number, number, number]; at: [number, number, number]; fov: number; focus?: number; actors?: Actor[]; giants?: Giant[]; exposure?: number; q?: number; lights?: Light[] }
/** Huge figure in the clouds behind the buildings, `size` metres high. */
interface Giant { id: string; at: [number, number, number]; size: number; opacity: number; portrait?: Partial<Portrait> }
interface Portrait { id: string; w: number; h: number; scale?: number; clip?: string; act?: string; f?: number; ry?: number; span?: number; top?: number; x?: number; face?: Partial<Expression>; q?: number; pose?: PosePatch }

const pose = new Float32Array(POSE_SIZE);
function apply(m: CharacterModel, a: Pick<Actor, 'clip' | 'act' | 'f' | 'mirror' | 'face' | 'pose'>) {
  const act = a.act ? motion(a.act) : null;
  if (act) (act.kind === 'act' ? sampleAct : sampleMotion)(pose, act, a.f ?? 0);
  else if (a.clip === 'guard') pose.set(STANCES[m.config.stance]);
  else sampleClip(pose, sceneClip(a.clip ?? 'stand', m.config.stance), a.f ?? 0);
  if (a.pose) pose.set(patch(pose, a.pose));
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
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 0.9, bottom: -0.9, near: 0.5, far: 9 });
  cold.position.set(-2.8, 2.6, -3); warm.position.set(3, 2.2, -2.6);
  scene.add(key, key.target, cold, warm, new AmbientLight('#7f8cab', 0.28));
  studio = { gl, scene, cam: new PerspectiveCamera(18, 1, 0.05, 40) };
  return studio;
}
async function portrait(p: Portrait): Promise<string> {
  const { gl, scene, cam } = openStudio(), k = p.scale ?? 2, cfg = getCharacter(p.id), m = await CharacterModel.load(cfg, 0, PROFILES.ULTRA);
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

/** The portrait of a figure as glowing embers. It only adds light, so the clouds show through and dark cloth vanishes. */
async function giant(g: Giant): Promise<Mesh> {
  const img = await createImageBitmap(await (await fetch(await portrait({ id: g.id, w: 1024, h: 1024, scale: 1, q: 1, ...g.portrait }))).blob());
  const c = document.createElement('canvas'), x = c.getContext('2d')!, ramp = ['#000000', '#5a0d06', '#d8401a', '#ffa35a', '#ffe2b8'].map((v) => new Color(v).convertLinearToSRGB());
  c.width = c.height = 1024;
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, 1024, 1024), p = d.data, mix = new Color();
  for (let i = 0; i < p.length; i += 4) {
    const y = i / 4096 / 1024, light = ((p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / 255) ** 2 * (1 - Math.min(1, Math.max(0, (y - 0.62) / 0.36))), t = Math.min(3.999, light * 4), n = Math.floor(t);
    mix.lerpColors(ramp[n], ramp[n + 1], t - n);
    p[i] = mix.r * 255; p[i + 1] = mix.g * 255; p[i + 2] = mix.b * 255;
  }
  x.putImageData(d, 0, 0);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace;
  const m = new Mesh(new PlaneGeometry(g.size, g.size), new MeshBasicMaterial({ map, transparent: true, opacity: g.opacity, blending: AdditiveBlending, depthWrite: false, fog: false }));
  m.position.set(...g.at);
  return m;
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
  for (const g of p.giants ?? []) scene.add(await giant(g));
  // a few steps so that flags, sparks and flames have left their starting state
  for (let i = 0; i < 12; i++) arena.update({ t: (p.t ?? 3) - (11 - i) * 0.05, dt: 0.05, focusX: x, excitement: 0.35 });
  cam.position.set(...p.cam); cam.lookAt(new Vector3(...p.at)); cam.updateMatrixWorld();
  for (const m of models) { m.root.updateWorldMatrix(true, true); m.updateMotion(cam.position, 0, 0, 0); }
  gr.beginFrame();
  refl?.render(gr.gl, scene, cam, arena.floor);
  gr.render(scene, cam, { ...defaultPost(), ...arena.post, vignette: 0.25, exposure: (arena.post.exposure ?? 1) * (p.exposure ?? 1) }, p.t ?? 3);
  const url = encode(canvas, p.w, p.h, p.q ?? 0.8);
  for (const m of models) { m.root.removeFromParent(); m.dispose(); }
  arena.dispose(); refl?.dispose(); key.dispose(); scene.clear();
  return url;
}

declare global { interface Window { portrait: typeof portrait; picture: typeof picture; previewsReady: boolean } }
window.portrait = portrait; window.picture = picture;
window.previewsReady = await loadMotion() || true;
