import { Color, CustomBlending, DirectionalLight, Group, MathUtils, Mesh, type Object3D, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, PlaneGeometry, PointLight, Scene, ShaderMaterial, Texture, Vector3, WebGLRenderTarget } from 'three';
import type { Sound } from '@/game/cinematic/Bout';
import { Cutscene, type ScenePlan } from '@/game/cinematic/Cutscene';
import type { Voice } from '@/game/cinematic/Dialogue';
import type { Theatre, TheatreHost } from '@/game/cinematic/Theatre';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { Pick } from '@/store/run';
import type { Ground } from '../core/Ground';
import type { Spot } from '../fight/spot';
import { own } from '../fight/StreetFight';
import type { View } from '../WorldSession';

/** `plan` counts from the middle of its place, +z towards the camera, with the ground at 0. `text` is what the narrator says, a paragraph for each beat. */
export interface CityScene { plan: ScenePlan; text: readonly string[]; /** plays in this arena, whose rule can be seen at work */ arena?: string; /** hears of every `rule` of the plan instead: which thousand its count has reached. The count itself goes on with the pictures. */ rule?(n: number): void; /** hears before every picture how many seconds of its paragraph have passed, and moves what the world itself shows of the story */ live?(seconds: number, /** which paragraph */ part: number, /** the camera of this picture, for a film that leads it itself */ lens: PerspectiveCamera): void; /** what is out of focus is soft, on devices that can do that */ deep?: boolean }
/**
 * `close` takes everything of the film out of the world. Once a picture of it has been drawn the world has to draw one of its own, in `without`: the material that
 * draws the shadows still knows the last texture, and if that were gone already it would be made again and stay for good.
 */
export interface CityFilm { readonly scene: Cutscene; close(without?: () => void): void }
/** What a film has to know of a WorldSession; `advance(0)` draws the picture of the world once more. */
interface World { view: View; ground: Ground; advance(dt: number): void }

/** Metres from a wall or the ground at which the camera stops; up to which it looks for a wall at all; and from the figures, from which on the city shows its details near the camera instead. */
const ROOM = 0.25, CLOSE = 14, AWAY = [15, 60] as const;
/** Metres around a film that passers-by leave free. */
const STAGE = 8;
/** How soft the picture gets where it is not in focus. */
const DEEP = 0.55;

/**
 * Prepares a scene that is played on the pavement. As with a fight, everything is calculated around an origin with the ground at 0, and only while a
 * picture is drawn does it hang in the world, turned to its place. The world may run on meanwhile and has to be paused before the film is drawn for
 * the first time. Light, weather and depth of field are those of the city, whatever the plan says; once `wanted` says no nothing is drawn any more,
 * but `close` still has to be called.
 */
export async function openCityFilm(gr: GameRenderer, world: World, spot: Spot, { plan, text, arena, rule, live, deep }: CityScene, cast: { hero: Pick; rival?: Pick }, o: { sound?: Sound; voice?: Voice | null; calm?: boolean; seed?: number }, time: number, wanted: () => boolean = () => true): Promise<CityFilm> {
  const { view, ground } = world, place = new Group(), lens = new PerspectiveCamera(), veil = curtain(), ahead = new Vector3(), from = new Vector3();
  let now = time, dt = 0, /** how much nearer a wall has moved the camera */ share = 1, playing: Cutscene | null = null, ruled = NaN;
  place.position.set(spot.x, spot.y, spot.z); place.rotation.set(0, spot.yaw, spot.tilt); place.updateMatrix(); place.add(veil.mesh);
  const hang = (scene: Object3D, f: () => void) => { place.add(scene); try { f(); } finally { place.remove(scene); scene.updateMatrixWorld(true); } };

  /** The camera of the film in the world. A wall nobody could know of when the scene was written moves it closer, with a wider angle. */
  const aim = ({ cam, focus }: Theatre['director']) => {
    const { position: p } = lens;
    lens.matrix.multiplyMatrices(place.matrix, cam.matrixWorld).decompose(p, lens.quaternion, lens.scale);
    lens.fov = cam.fov; lens.view = cam.view; lens.aspect = cam.aspect;
    // seen from far away, surfaces that lie close to each other would flicker with a near plane right before the eyes
    lens.near = MathUtils.clamp(focus * 0.02, cam.near, 0.6);
    share = 1;
    if (focus < CLOSE) {
      ahead.set(0, 0, -1).applyQuaternion(lens.quaternion); from.copy(p).addScaledVector(ahead, focus);
      const room = ground.sweep(from.x, from.y, from.z, -ahead.x, -ahead.y, -ahead.z, focus, ROOM);
      // what is looked at may itself be a wall
      if (room < focus && room > focus * 0.4) { share = room / focus; p.addScaledVector(ahead, focus - room); lens.fov = 2 * MathUtils.RAD2DEG * Math.atan((Math.tan((cam.fov * MathUtils.DEG2RAD) / 2) * focus) / room); }
    }
    p.y = Math.max(p.y, (ground.height(p.x, p.z) ?? -Infinity) + ROOM);
    lens.updateProjectionMatrix();
  };
  const host: TheatreHost = {
    arena: { root: new Group(), floor: [], environment: new Texture(), envIntensity: 1, background: null, fog: null, key: new DirectionalLight(), keyOffset: [-3, 6, 5], post: {}, camera: { height: 1.05, look: 0, minDist: 4.5, fov: 33 }, onSound: null, update: (u) => { dt = u.dt; now += dt; }, dispose: () => {} },
    draw: ({ scene, director, post, blur }) => hang(scene, () => {
      aim(director); veil.set(post.fade, post.flash);
      if (playing) live?.(playing.seconds, playing.beat, lens);
      const { x, z } = lens.position, far = MathUtils.smoothstep(Math.hypot(x - spot.x, z - spot.z), ...AWAY), atX = MathUtils.lerp(spot.x, x, far), atZ = MathUtils.lerp(spot.z, z, far), floor = (far ? ground.height(atX, atZ) : null) ?? spot.y;
      if (arena && playing) view.arenas?.fight(arena, playing.pf);
      if (rule && playing && Math.floor(playing.pf / 1000) !== ruled) rule(ruled = Math.floor(playing.pf / 1000));
      view.draw(lens, atX, floor, atZ, floor, now, dt, deep ? (look) => ({ ...look, blur: blur * DEEP, focus: director.focus * share }) : undefined);
    }),
  };

  // passers-by leave the place to those who play in it, and somebody alone may be far from its middle
  place.updateMatrixWorld();
  const alone = !plan.cast?.rival && plan.cast?.hero?.at, mid = place.localToWorld(new Vector3(alone ? alone[0] : 0, 0, alone ? alone[1] : 0));
  view.stage?.({ x: mid.x, z: mid.z, yaw: spot.yaw + Math.PI, r: STAGE, cheer: false });
  const scene = await Cutscene.open(gr, { ...o, still: o.calm, plan, text, arena: 'brandenburg', hero: cast.hero, rival: cast.rival ?? cast.hero, host }).catch((e: unknown) => { view.stage?.(null); throw e; });
  const film: CityFilm = { scene, close: (without) => { view.stage?.(null); if (arena) view.arenas?.fight(null, 0); place.removeFromParent(); without?.(); scene.dispose(); veil.dispose(); } }, stage = scene.theatre.scene; playing = scene;
  if (!wanted()) return film;
  try {
    // one more lamp and every shader of the city would have to be made again
    stage.traverse((l) => { if (l instanceof PointLight) l.visible = false; });
    stage.traverse(own(place));
    // the city gives a figure its light when it first draws it. That is a picture of the world as it is, and only then it is known what has to be compiled
    view.world.add(place); place.visible = false;
    hang(stage, () => world.advance(0));
    place.visible = true;
    await prepare(gr, place, lens, (f) => hang(stage, f));
    return film;
  } catch (e) { film.close(); throw e; }
}

/** Compiles as for the picture that is drawn into a buffer, not onto the screen. */
async function prepare(gr: GameRenderer, place: Object3D, lens: PerspectiveCamera, hang: (f: () => void) => void) {
  const buffer = new WebGLRenderTarget(1, 1);
  let top = place, ready: Promise<void> | undefined;
  while (top.parent) top = top.parent;
  gr.gl.setRenderTarget(buffer);
  try { hang(() => { ready = gr.prepare(place, lens, top instanceof Scene ? top : undefined); }); } finally { gr.gl.setRenderTarget(null); buffer.dispose(); }
  await ready;
}

/** Darkness and flashes over the whole picture: the city knows nothing of them, so they are the last thing that is drawn into it. */
function curtain() {
  const uniforms = { uFade: { value: 0 }, uFlash: { value: new Color() } }, geometry = new PlaneGeometry(2, 2);
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: 'uniform vec3 uFlash; uniform float uFade; void main() { gl_FragColor = vec4( uFlash, uFade ); }',
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.renderOrder = 1000; mesh.visible = false;
  return {
    mesh,
    /** the picture is not yet as bright as on the screen: there, half of the light still looks quite bright */
    set(fade: number, flash: Color) { uniforms.uFade.value = 1 - (1 - fade) ** 2.4; uniforms.uFlash.value.copy(flash).multiplyScalar(1 - fade); mesh.visible = fade + flash.r + flash.g + flash.b > 0.004; },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
