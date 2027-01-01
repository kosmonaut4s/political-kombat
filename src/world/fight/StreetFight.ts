import { DirectionalLight, Group, type Material, MathUtils, Matrix4, type Mesh, type Object3D, PerspectiveCamera, ShaderMaterial, Texture, Vector3, WebGLRenderTarget } from 'three';
import { getArena } from '@/game/arenas';
import { type FightConfig, FightSession, type SessionOptions } from '@/game/core/FightSession';
import type { FightHost, FightView } from '@/game/rendering/FightView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { Ground } from '../core/Ground';
import type { View } from '../WorldSession';
import { depth, type Spot } from './spot';

interface After { x: number; z: number; heading: number }
/** `close` ends the fight and gives back all that belonged to it; it says where both are standing now. */
export interface StreetFight { session: FightSession; close(): [After, After] }

/** Metres the camera keeps from walls, and the share of its way that it goes back from the two whatever is there. */
const ROOM = 0.25, LEAST = 0.3;
/** Metres around the middle of the fight that passers-by leave free. */
const AUDIENCE = 5.5;

/**
 * Prepares a normal fight that takes place on the pavement; sounds and wet shoes are those of the arena in `config`. The fight knows nothing of
 * the city: bones, cloth and effects are calculated around an origin with the ground at 0, and only while a picture is drawn does its scene hang in the
 * world, turned to its place. The world may run on while the figures are loaded; it has to be paused when `onProgress` says 1, because then the empty
 * place is drawn and the shaders are made. Once `wanted` says no nothing is drawn any more; `close` still has to be called.
 */
export async function openStreetFight(gr: GameRenderer, world: { view: View; ground: Ground }, spot: Spot, config: FightConfig, o: SessionOptions, time: number, wanted: () => boolean = () => true): Promise<StreetFight> {
  const place = new Group(), lens = new PerspectiveCamera(), at = new Vector3(), ahead = new Vector3(), from = new Vector3(), eyes = own(place), { ground } = world, deep = depth(ground, spot);
  let now = time, dt = 0, mid = 0, share = 1;
  // whoever is in the way goes, and whoever is curious comes: the sooner they know the better
  world.view.stage?.({ x: spot.x, z: spot.z, yaw: spot.yaw + Math.PI, r: AUDIENCE, cheer: true, fight: true });
  place.position.set(spot.x, spot.y, spot.z); place.rotation.set(0, spot.yaw, spot.tilt); place.updateMatrix();
  const hang = (view: FightView, f: () => void) => { place.add(view.scene); try { f(); } finally { place.remove(view.scene); view.scene.updateMatrixWorld(true); } };
  /**
   * Puts the camera of the fight into the world. For a picture that is higher than wide it goes back up to twenty metres, and so much room is not
   * everywhere: before a wall or a tree it comes nearer and sees wider, so that the two stay as large as they were.
   */
  const aim = (cam: PerspectiveCamera) => {
    const { position: eye } = lens;
    lens.matrix.multiplyMatrices(place.matrix, cam.matrixWorld).decompose(eye, lens.quaternion, lens.scale);
    at.set(mid, 0, 0).applyMatrix4(place.matrix); ahead.set(0, 0, -1).applyQuaternion(lens.quaternion);
    const far = Math.max(1, from.copy(at).sub(eye).dot(ahead));
    from.copy(eye).addScaledVector(ahead, far); from.y = Math.max(from.y, at.y + 0.6);
    const way = from.distanceTo(eye), free = Math.max(LEAST, ground.sweep(from.x, from.y, from.z, (eye.x - from.x) / way, (eye.y - from.y) / way, (eye.z - from.z) / way, Math.min(way, deep), ROOM) / way);
    // a wall is met at once, but the camera does not leave it with a jerk
    share = Math.min(free, share + (free - share) * (1 - Math.exp(-dt * 4)));
    eye.addScaledVector(ahead, far * (1 - share));
    lens.fov = 2 * MathUtils.RAD2DEG * Math.atan(Math.tan((cam.fov * MathUtils.DEG2RAD) / 2) / share);
    lens.near = cam.near; lens.view = cam.view; lens.aspect = cam.aspect; lens.updateProjectionMatrix();
  };
  const host: FightHost = {
    meta: { ...getArena(config.arena), music: 'street' },
    // light, air and mirror are those of the city: the lamp of the arena is not even in the scene. `post` is neutral, so that only the effects of the fight are left in it
    arena: { root: new Group(), floor: [], environment: new Texture(), envIntensity: 1, background: null, fog: null, key: new DirectionalLight(), keyOffset: [-3, 6, 5], post: { exposure: 1, saturation: 1, contrast: 0, vignette: 0 }, camera: { height: 1.05, look: 0, minDist: 4.5, fov: 33 }, onSound: null, update: (u) => { dt = u.dt; now += dt; mid = u.focusX; }, dispose: () => {} },
    draw: (view) => hang(view, () => {
      const fx = view.post;
      aim(view.camera.cam);
      world.view.draw(lens, at.x, at.y, at.z, at.y, now, dt, (look) => ({
        ...look, exposure: look.exposure * fx.exposure, saturation: look.saturation * fx.saturation, contrast: look.contrast + fx.contrast, vignette: look.vignette + fx.vignette,
        aberration: fx.aberration, radial: fx.radial, flash: fx.flash, blur: fx.blur, focus: fx.focus * share,
      }));
    }),
  };
  const session = new FightSession(gr, config);
  const close = (): [After, After] => {
    session.dispose(); place.removeFromParent(); world.view.stage?.(null);
    return session.view.fighters.map((f) => { at.set(f.x, 0, f.at.floor.z).applyMatrix4(place.matrix); return { x: at.x, z: at.z, heading: spot.yaw + (f.direction * Math.PI) / 2 }; }) as [After, After];
  };
  try {
    await session.load({ ...o, host });
    if (!wanted()) return { session, close };
    const { view } = session;
    view.scene.traverse(eyes);
    // the city gives a figure its light when it first draws it; the lamps of the effects are left out until everything is ready for them
    world.view.world.add(place); place.visible = false; view.draw(); place.visible = true;
    await prepare(gr, world.view.world, lens, view, hang);
    return { session, close };
  } catch (e) { session.dispose(); place.removeFromParent(); world.view.stage?.(null); throw e; }
}

/** The lamps of the effects change every shader of the city. They are compiled as for the picture that is drawn into a buffer, not onto the screen. */
async function prepare(gr: GameRenderer, world: Object3D, lens: PerspectiveCamera, view: FightView, hang: (v: FightView, f: () => void) => void) {
  const buffer = new WebGLRenderTarget(1, 1);
  let root = world, ready: Promise<void> | undefined;
  while (root.parent) root = root.parent;
  gr.gl.setRenderTarget(buffer);
  try { hang(view, () => { ready = gr.prepare(root, lens); }); } finally { gr.gl.setRenderTarget(null); buffer.dispose(); }
  await ready;
}

/**
 * Particles, light effects and the drawn eyes put places or directions of the fight straight through the view matrix, past that of their object. They
 * get one in which the fight stands at its place.
 */
export function own(place: Object3D): (o: Object3D) => void {
  const was = new Matrix4(), from = new Matrix4(), back = new Matrix4();
  return (o) => {
    const mesh = o as Mesh, m = mesh.material as Material | undefined, raw = m instanceof ShaderMaterial && /\bviewMatrix\b/.test(m.vertexShader);
    if (!m || !(raw || /^m_face/.test(o.name))) return;
    m.onBeforeRender = (_r, _s, camera) => {
      was.copy(camera.matrixWorldInverse); from.copy(camera.matrixWorld);
      camera.matrixWorldInverse.multiply(place.matrixWorld); camera.matrixWorld.premultiply(back.copy(place.matrixWorld).invert());
    };
    o.onAfterRender = (_r, _s, camera) => { camera.matrixWorldInverse.copy(was); camera.matrixWorld.copy(from); };
    // the doubles made of light are bent around the matrix they had when their pose was recorded
    if (raw) o.matrixWorldAutoUpdate = false;
  };
}
