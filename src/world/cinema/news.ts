import { MathUtils } from 'three';
import type { Shot, V3 } from '@/game/cinematic/Cutscene';
import type { Ground } from '../core/Ground';
import { nearMemorial, type Spot } from '../fight/spot';
import type { CityScene } from './CityFilm';
import { act, flash, glide, look, shake, smile, sound } from './shots';

/** A wall of lamps: its middle, the way it faces, and its size. */
export interface Front { x: number; y: number; z: number; nx: number; nz: number; w: number; h: number }
/** Where somebody stands before a wall, turned so that +z leads away from it, and how high and how far away its middle is from there. */
export interface Stand { spot: Spot; up: number; ahead: number; high: number }

/** Metres from the player in which a wall is looked for; from the wall, the best first; and to the side. */
const NEAR = 75, AHEAD = [24, 27, 21, 31, 35, 18, 40], ASIDE = [0, 4, -4, 8, -8], EYE = 1.6, /** how much nearer to the middle the camera is on an upright phone */ SLIM = 0.3;
/** Where the camera of the film is, as side, up and ahead, see below. */
const EYES: readonly V3[] = [[0.9, 1.15, 3.7], [0.6, 1.1, 3], [1, 1.75, 2.6], [-0.5, 1.5, -2.2], [0.3, 1.55, -1.9], [-1.2, 1.5, 3.4], [-1.7, 2.5, 5]];
const rise = (up: number, far: number) => Math.atan2(up, far) * MathUtils.RAD2DEG;
/** Degrees a camera looks up at most, see CameraDirector. To see a wall as a whole it goes up as on a crane instead, to this place. */
const STEEP = 10.5, crane = (up: number, ahead: number): V3 => [0.5, Math.max(2.8, up - Math.tan(0.15) * (ahead - 3.5)), -3.5];

/** The nearest place from which somebody sees the whole of a wall, with room for them and for the camera; null if there is none here. */
export function standBefore(g: Pick<Ground, 'height' | 'clear' | 'sweep'>, fronts: readonly Front[], x: number, z: number): Stand | null {
  const near = fronts.map((f) => ({ f, far: Math.hypot(f.x - x, f.z - z) })).filter((e) => e.far < NEAR).sort((a, b) => a.far - b.far);
  for (const { f } of near) for (const ahead of AHEAD) for (const side of ASIDE) {
    const sx = f.x + f.nx * ahead + f.nz * side, sz = f.z + f.nz * ahead - f.nx * side, y = g.height(sx, sz); if (y === null || nearMemorial(sx, sz, 20)) continue;
    const far = Math.hypot(ahead, side), up = f.y - y, top = rise(up + f.h / 2 - 1.1, far + 3); if (top > 38 || rise(up - f.h / 2 - EYE, far) < 3) continue;
    const yaw = Math.atan2(sx - f.x, sz - f.z), c = Math.cos(yaw), s = Math.sin(yaw), at = ([u, h, v]: V3) => [sx + c * u + s * v, y + h, sz - s * u + c * v] as const;
    if (!EYES.every((e) => g.clear(...at(e), 0.35) && g.clear(...at([e[0] * SLIM, e[1], e[2]]), 0.35)) || ![0, 1, 2, 3, 4, 5].every((i) => { const p = at([Math.sin(i) * 0.9, 1, Math.cos(i) * 0.9]), h = g.height(p[0], p[2]); return h !== null && Math.abs(h - y) < 0.12 && g.clear(...p, 0.3); })) continue;
    // to its middle and to all its corners, seen from over the head
    const eye = at([0, 2.3, 3]), free = [[0, 0], [-0.46, -0.46], [0.46, -0.46], [-0.46, 0.46], [0.46, 0.46]].every(([u, v]) => {
      const dx = f.x + f.nz * u * f.w + f.nx * 1.2 - eye[0], dy = f.y + v * f.h - eye[1], dz = f.z - f.nx * u * f.w + f.nz * 1.2 - eye[2], way = Math.hypot(dx, dy, dz); return g.sweep(...eye, dx / way, dy / way, dz / way, way, 0.2) >= way - 0.1;
    });
    const over = at(EYES[2]), high = at(crane(up, far)), way = Math.hypot(...[0, 1, 2].map((i) => high[i] - over[i])); if (!free || g.sweep(...over, (high[0] - over[0]) / way, (high[1] - over[1]) / way, (high[2] - over[2]) / way, way, 0.3) < way - 0.1) continue;
    return { spot: { x: sx, y, z: sz, yaw, tilt: 0 }, up, ahead: far, high: f.h };
  }
  return null;
}

/** When the wall breaks off what it shows, in seconds of the film. */
export const BREAKS = 4.4;
/** What the news are about, told once, before whichever wall is near when the player gets into them for the first time. What is on the wall is what it really shows then: the player of the film, seen by the camera of the press. */
export function newsFilm({ up, ahead, high }: Omit<Stand, 'spot'>): CityScene {
  /** From `eye` in the direction of `to`; what is `focus` metres away is sharp. On an upright phone it is the same place and a narrower picture. */
  const from = (eye: V3, to: V3, fov: number, focus: number): Shot => {
    const d = [0, 1, 2].map((i) => to[i] - eye[i]), l = Math.hypot(...d), at = [0, 1, 2].map((i) => eye[i] + (d[i] / l) * focus) as [number, number, number], tall = 2 * focus * Math.tan((fov * MathUtils.DEG2RAD) / 2);
    // looking back it turns through 180 degrees, and not once around
    const yaw = Math.atan2(-d[0], -d[2]) * MathUtils.RAD2DEG;
    return { at, yaw: yaw < -90 ? yaw + 360 : yaw, pitch: -Math.asin(d[1] / l) * MathUtils.RAD2DEG, wide: tall, high: tall, fov, up: { wide: tall * 0.46 } };
  };
  /** On an upright phone the camera is nearer to the middle, or whoever stands in front would be beside the picture. */
  const slim = ({ up: narrow, ...shot }: Shot): Shot['up'] => ({ ...shot, ...narrow });
  /** Somebody in front, and the whole wall behind them above their head. */
  const both = ([side, ...eye]: V3, focus: number): Shot => ({ ...pair([side, ...eye], focus), up: slim(pair([side * SLIM, ...eye], focus)) });
  const pair = (eye: V3, focus: number): Shot => { const top = rise(up + high / 2 - eye[1], ahead + eye[2]) + 3, a = Math.min(STEEP, top - 24), fov = 2 * (top - a); return from(eye, [eye[0] * 0.3, eye[1] + Math.tan(a * MathUtils.DEG2RAD) * (ahead + eye[2]), -ahead], fov, focus); };
  const wall: V3 = [0, up, -ahead], [a, b, c, e, f, h, i] = EYES, d = crane(up, ahead);
  /** The wall alone; upright it is further away from its sides than from its edges. */
  const close = ((): Shot => { const far = ahead - 3.5, shot = from(d, wall, MathUtils.clamp(2 * rise(high * 0.62, far), 24, 60), far); return { ...shot, up: slim(shot) }; })();
  return {
    text: ['Früher musste man etwas leisten, um in die Nachrichten zu kommen. Heute reicht es, dass Du da bist. Ab jetzt ist alles, was Du in Berlin tust, eine Staatsaffäre. Die Wände berichten live. Mein Rat: lächeln.'],
    plan: { cast: { hero: { at: [0, 0], heading: 12, rest: 'stand' } }, beats: [{ say: 0.7, rest: 1, cues: [
      glide(0, BREAKS, both(a, 3.6), both(b, 3)), look(0, 'hero', 'camera'),
      flash(2.3, 0.35, [0.9, 0.95, 1]), sound(2.3, 'cameraFlash', 1), look(2.6, 'hero', [-4, 1.8, 3]), flash(3.1, 0.3, [0.9, 0.95, 1]), sound(3.1, 'cameraFlash', 0.8), look(3.4, 'hero', [4, 1.8, 2]),
      { at: BREAKS, do: 'stand', who: 'hero', on: [0, 0], heading: 180, rest: 'stand' }, look(BREAKS, 'hero', wall), sound(BREAKS, 'gong', 0.9), sound(BREAKS + 0.05, 'whoosh', 0.8), shake(BREAKS + 0.05, 0.3), sound(BREAKS + 1.4, 'hitEnergy', 0.4),
      glide(BREAKS, 5.2, both(c, 2.7), close),
      glide(9.6, 3.6, from(e, [0, EYE - 0.06, 0], 34, 2.2), from(f, [0, EYE - 0.03, 0], 34, 1.9)), sound(9.9, 'ooh', 0.35), smile(10.6, 'hero'), act(11.3, 'hero', 'wave'),
      glide(13.2, 5.6, both(h, 3.6), both(i, 5.3)), act(14.8, 'hero', 'wave'), sound(15, 'cheer', 0.35),
    ] }] },
  };
}
