/** Development tool: renders characters, poses and arenas for visual checks and preview images. */
import { ACESFilmicToneMapping, AmbientLight, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SphereGeometry, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { attackClip, sceneClip, type Timing } from '@/game/animation/clips';
import { sampleAct } from '@/game/animation/life';
import { loadMotion, motion, sampleMotion } from '@/game/animation/motion';
import { POSE_SIZE, sampleClip } from '@/game/animation/pose';
import { STANCES, stanceOf } from '@/game/animation/stances';
import { CharacterModel, NEUTRAL_FACE, type Expression } from '@/game/characters/CharacterModel';
import { buildFighterDef } from '@/game/characters/derive';
import { HEROES } from '@/game/characters/heroes';
import { getCharacter } from '@/game/characters/roster';
import { avatarConfig, DEFAULT_AVATAR } from '@/game/characters/storyAvatar';
import type { CharacterLook, SculptLook } from '@/game/characters/types';
import { PROFILES, type QualityId } from '@/game/rendering/quality';

interface Item { id: string; model?: string; look?: Partial<CharacterLook> | SculptLook; outfit?: number; clip?: string; move?: string; f?: number; /** raw pose vector instead of a clip */ pose?: number[]; /** recorded clip, `f` counts seconds */ act?: string; /** arms exactly as drawn or recorded, without keeping them out of the body */ raw?: boolean; /** any attack animation with its frame data */ anim?: string; time?: [number, number, number]; x?: number; y?: number; z?: number; ry?: number; mirror?: boolean; face?: Partial<Expression>; /** where drawn eyes look to */ focus?: [number, number, number]; /** offset of a swinging hem: x, y, z, flare */ sway?: [number, number, number, number]; /** skeleton as measured elsewhere, for example by the movement tests: name, rotation and place of every bone */ bones?: [string, number, number, number, number, number, number, number][]; /** marked points in the figure's own space, for example where a measurement found a fault */ dots?: [number, number, number, string?][] }
interface Shot { w: number; h: number; items: Item[]; cam: [number, number, number]; at: [number, number, number]; fov?: number; bg?: string; floor?: boolean; quality?: QualityId }

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: true });
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
const scene = new Scene();
scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
const key = new DirectionalLight('#fff1e0', 2.6);
key.position.set(2.5, 4, 4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -2, near: 0.5, far: 14 });
const rim = new DirectionalLight('#6aa8ff', 2.2); rim.position.set(-3, 3, -4);
const rim2 = new DirectionalLight('#ff9a4a', 1.6); rim2.position.set(4, 2.5, -3);
scene.add(key, rim, rim2, new AmbientLight('#8090b0', 0.25));
const floor = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ color: '#2a2c33', roughness: 0.6 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
scene.add(floor);
const holder = new Group(); scene.add(holder);
const camera = new PerspectiveCamera(30, 1, 0.05, 60);
const cache = new Map<string, CharacterModel>();
const pose = new Float32Array(POSE_SIZE), dots: Mesh[] = [];

async function shot(s: Shot): Promise<string> {
  renderer.setPixelRatio(1);
  renderer.setSize(s.w, s.h);
  camera.aspect = s.w / s.h; camera.fov = s.fov ?? 30;
  camera.position.set(...s.cam); camera.lookAt(new Vector3(...s.at)); camera.updateProjectionMatrix();
  scene.background = s.bg === 'none' ? null : new Color(s.bg ?? '#15161a');
  floor.visible = s.floor !== false;
  holder.clear();
  for (const d of dots.splice(0)) d.removeFromParent();
  for (const [i, it] of s.items.entries()) {
    // a finished hero by its own name, whoever is saved as the own figure
    const base = HEROES.some((h) => h.id === it.id) ? avatarConfig({ ...DEFAULT_AVATAR, hero: it.id }) : getCharacter(it.id);
    const c = it.model || it.look ? { ...base, model: it.model ?? base.model, look: { ...base.look, ...it.look } as typeof base.look } : base;
    const k = `${it.id}#${i}#${it.model ?? ''}`;
    let m = cache.get(k);
    if (!m) { m = await CharacterModel.load(c, it.outfit ?? 0, PROFILES[s.quality ?? 'HIGH']); cache.set(k, m); }
    m.setOutfit(it.outfit ?? 0);
    if (it.pose) pose.set(it.pose);
    else if (it.clip === 'guard') pose.set(STANCES[stanceOf(c)]);
    else if (it.act) { const m = motion(it.act)!; (m.kind === 'act' ? sampleAct : sampleMotion)(pose, m, it.f ?? 0); }
    else if (it.anim) { const [st, a, r] = it.time ?? [10, 4, 16]; sampleClip(pose, attackClip(it.anim, stanceOf(c), { s: st, a, r, T: st + a + r }), it.f ?? st); }
    else if (it.move) {
      const mv = buildFighterDef(c).moves[it.move];
      const t: Timing = { s: mv.startup, a: mv.active, r: mv.recovery, T: mv.startup + mv.active + mv.recovery };
      sampleClip(pose, attackClip(mv.anim, stanceOf(c), t), it.f ?? mv.startup);
    } else sampleClip(pose, sceneClip(it.clip ?? 'stand', stanceOf(c)), it.f ?? 0);
    const { trunk } = m.rig;
    if (it.raw) { m.rig.trunk = null; m.rig.limits = false; }
    m.setPose(pose, !!it.mirror);
    m.rig.trunk = trunk;
    if (it.bones) for (const [name, x, y, z, w, px, py, pz] of it.bones) { const b = m.bone(name); b?.quaternion.set(x, y, z, w); b?.position.set(px, py, pz); }
    m.setFace({ ...NEUTRAL_FACE, ...it.face });
    m.root.position.set(it.x ?? 0, it.y ?? 0, it.z ?? 0);
    m.root.rotation.y = it.ry ?? 0;
    holder.add(m.root);
    // the skins as well: from them comes the sphere that decides whether a figure is in the picture at all
    m.root.updateMatrixWorld(true);
    m.updateMotion(new Vector3(...(it.focus ?? s.cam)), 0, 0, 0);
    if (it.sway) m.cloth.set(...it.sway);
    for (const [x, y, z, color] of it.dots ?? []) { const d = new Mesh(new SphereGeometry(0.007, 8, 6), new MeshBasicMaterial({ color: color ?? '#ff2040', depthTest: false })); d.position.set(x, y, z); d.renderOrder = 9; dots.push(d); m.root.add(d); }
  }
  renderer.render(scene, camera);
  return `${renderer.info.render.triangles} tris`;
}
declare global { interface Window { shot: typeof shot; studioReady: boolean } }
window.shot = shot;
window.studioReady = await loadMotion() || true;
