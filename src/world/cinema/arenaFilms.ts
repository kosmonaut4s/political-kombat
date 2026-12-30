import { Color } from 'three';
import type { Air } from '@/game/cinematic/airs';
import type { Moment, Role, Shot, Standing, V3 } from '@/game/cinematic/Cutscene';
import { ARENAS } from '../city/arenas';
import { HUES } from '../view/city/ArenaShapes';
import type { CityScene } from './CityFilm';
import { act, air, cam, flash, glide, look, PLACE, rest, ride, shake, slow, sound, still, thing, turn, walk } from './shots';

/**
 * The films of the arenas: one before the first fight in each of them, one for whoever has beaten all of its opponents, and one for whoever buys it. All of
 * them are put together from the parts below. The hero is on the left and the camera stays in front of both, as in the fight.
 */

/** The hero on their way from the left, and at their place. */
const FROM: Standing = { at: [-5, 0.25], heading: 90 }, HERE: Standing = { at: [-PLACE, 0], heading: 90 };
const WAITS: Standing = { at: [PLACE, 0], heading: -90 }, COMES: Standing = { at: [5, 0.1], heading: -90 };
const come = (at: number, pace = 1.1): Moment => walk(at, 'hero', [[-PLACE, 0]], 90, { pace });
const arrive = (at: number, pace = 1.1): Moment => walk(at, 'rival', [[PLACE, 0]], -90, { pace });
const rule = (at: number, pf: number, to?: number, seconds?: number): Moment => ({ at, do: 'rule', pf, to, for: seconds });
/** Several bursts at once, for a thing that is bigger than a person. */
const pop = (at: number, a: Air, x: number, z: number, n = 1): Moment[] => Array.from({ length: n }, () => air(at, a, x, z));

/** Over somebody's shoulder at the other one, who is in focus. */
const over = (at: number, seconds: number, who: Role, near = 1, roll = 0): Moment => {
  const s = who === 'hero' ? 1 : -1, shot = (k: number, yaw: number, r: number): Shot => cam([s * (PLACE - 0.15), 1.42, 0], -s * yaw, 4, 4.1 * k, 1.72 * k, { fov: 25, roll: r, up: { wide: 1.5 * k, at: [s * (PLACE - 0.05), 1.4, 0] } });
  return glide(at, seconds, shot(near * 1.08, 80, roll), shot(near * 0.94, 77, -roll));
};
/** Nothing but a face. */
const face = (at: number, seconds: number, who: Role): Moment => { const s = who === 'hero' ? 1 : -1; return glide(at, seconds, cam([s * 0.06, 0, 0], s * 42, 1, 1.15, 0.66, { of: who, fov: 24 }), cam([s * 0.02, 0, 0], s * 36, 0, 0.98, 0.56, { of: who, fov: 24 })); };
/** What stands behind both comes nearer or moves away, while they stay as big as they are. */
const vertigo = (at: number, seconds: number, from: number, to: number, yaw = 0): Moment => ride(at, seconds, cam([0, 1.12, 0], yaw, 3, 4.9, 2.4, { fov: from }), cam([0, 1.12, 0], yaw * 0.3, 2, 4.5, 2.25, { fov: to }));
/** The last shot: both at their places, as the fight shows them. It comes from somewhere and gets closer. */
const duel = (at: number, seconds: number, from: Partial<Shot>): Moment => ride(at, seconds, { ...cam([0, 1.08, 0], 0, 3, 5.4, 2.6), ...from }, cam([0, 1.05, 0], 0, 3, 4.5, 2.25));

interface Opening { text: string; things?: CityScene['plan']['things']; hero?: Standing; rival?: Standing; cues: readonly (Moment | Moment[])[] }
const OPENINGS: Readonly<Record<string, Opening>> = {
  // down from the dome, and somebody who touches the wall of light
  plenum: {
    text: 'Das Plenum tagt heute im Freien. Wer die Lichtwand berührt, bekommt einen Ordnungsruf, und der sitzt.', hero: { at: [-3.55, 0], heading: 90 },
    cues: [
      rule(0, 0), glide(0, 3.8, cam([0, 9.5, -20], -13, 9, 44, 21, { fov: 50, up: { wide: 26 } }), cam([0, 3.6, -5], -4, 5, 19, 8, { fov: 50, up: { wide: 9 } })), sound(0.1, 'whoosh', 0.35), sound(0.6, 'gong', 0.3),
      turn(2.6, 'hero', -90), look(2.6, 'hero', [-4.4, 1.5, 0]), glide(3.3, 3.4, cam([-3.7, 1.2, 0], 52, 3, 3.6, 2.1), cam([-3.75, 1.25, 0], 30, 2, 3.0, 1.85)), act(3.5, 'hero', 'point', { seconds: 1.1 }),
      flash(4.5, 0.5, [1, 0.22, 0.4]), sound(4.5, 'hitShock', 0.8, -0.3), shake(4.5, 0.5), pop(4.5, 'sparks', -4.2, 0.2, 2), slow(4.55, 0.7), act(4.55, 'hero', 'flail', { seconds: 1.1 }), sound(4.8, 'ooh', 0.35),
      turn(5.7, 'hero', 90), look(5.7, 'hero', 'rival'), come(6.0, 1.2), over(6.4, 2.2, 'hero'), act(6.5, 'rival', 'shrug'), sound(6.4, 'whoosh', 0.2),
      duel(8.4, 2.4, { at: [0, 1.25, 0], yaw: -22, pitch: -4, fov: 48 }), act(8.7, 'rival', 'taunt'), sound(8.5, 'gong', 0.5),
    ],
  },
  // along the columns with whoever walks past them, and money from above
  kolonnade: {
    text: 'Sechs Säulen, eine davon noch in der Bewilligung. Wer hier trifft, bekommt seine Kosten erstattet.', hero: FROM,
    cues: [
      come(0.1, 0.95), glide(0, 3.9, cam([-6.4, 2.2, -5.5], 16, -4, 12, 5.6, { fov: 50, up: { wide: 6.5, at: [-5.6, 2.2, -5.5] } }), cam([0.4, 2.3, -5.5], 8, -4, 12, 5.6, { fov: 50, up: { wide: 6.5, at: [-0.6, 2.3, -5.5] } })), sound(0.2, 'whoosh', 0.25),
      glide(3.5, 2.9, cam([0, -0.2, 0], 48, 6, 2.6, 1.55, { of: 'hero' }), cam([0, -0.1, 0], 26, 0, 1.9, 1.15, { of: 'hero' })), look(3.4, 'hero', [-1.2, 5, 1]), [3.9, 4.3, 4.7].flatMap((t) => [...pop(t, 'coins', -PLACE, 0), sound(t, 'buff', 0.3, -0.3)]), air(3.8, 'glow', -PLACE, 0, 2.2, 1.6), sound(3.9, 'heal', 0.6), flash(3.9, 0.22, [0.3, 1, 0.55]), act(4.6, 'hero', 'fistup'),
      look(5.9, 'hero', 'rival'), vertigo(6.2, 2.4, 20, 56, -10), act(6.4, 'rival', 'arms'), sound(6.2, 'whoosh', 0.3),
      face(8.4, 0.9, 'hero'), sound(8.4, 'hitWind', 0.3), face(9.1, 0.9, 'rival'), sound(9.1, 'hitWind', 0.3), duel(9.8, 1.4, { pitch: 14, wide: 7, high: 3.4 }), sound(9.8, 'gong', 0.5),
    ],
  },
  // down with the curve of the budget, and the place gets smaller while one looks
  sparpaket: {
    text: 'Die Kurve kennt nur eine Richtung, und der Platz geht mit. Das Sparpaket ist alternativlos.', hero: HERE,
    cues: [
      rule(0, 0), ride(0, 2.3, cam([-2.7, 6.3, -6.2], -30, -6, 5, 2.8, { roll: -9, up: { wide: 3.4 } }), cam([2.9, 3.7, -6.2], -12, -3, 4.4, 2.6, { roll: -4, up: { wide: 3.4 } })), [0.4, 0.9, 1.3, 1.7, 2.1].map((t, i) => sound(t, 'tick', 0.4 + i * 0.08)), ride(2.3, 1.7, cam([2.9, 3.7, -6.2], -12, -3, 4.4, 2.6, { roll: -4, up: { wide: 3.4 } }), cam([0, 1.5, -0.6], -4, 6, 9.2, 4.2, { up: { wide: 5 } }), false), sound(2.4, 'fall', 0.4), sound(3.7, 'land', 0.5),
      rule(4.0, 0, 3300, 2.7), glide(4.0, 3.2, cam([0, 0.4, 0], -16, 52, 14, 6.6, { fov: 45, up: { wide: 8 } }), cam([0, 0.5, 0], 6, 36, 8.6, 4.4, { fov: 45, up: { wide: 5 } })), look(4.6, 'hero', [-5, 1.4, 0]), look(4.8, 'rival', [5, 1.4, 0]), air(4.0, 'dust', -3.4, -0.5, 2.6, 1.4), air(4.0, 'dust', 3.4, -0.5, 2.6, 1.4), [4.2, 4.8, 5.4, 6.0].map((t) => sound(t, 'stepStone', 0.7)),
      sound(6.7, 'hitMetal', 0.8), shake(6.7, 0.6), flash(6.7, 0.3, [1, 0.2, 0.15]), pop(6.7, 'sparks', 2.4, 0, 1), pop(6.7, 'sparks', -2.4, 0, 1), glide(6.7, 1.8, cam([1.9, 1.3, 0], -28, 2, 2.6, 1.7), cam([1.75, 1.35, 0], -40, 1, 2.2, 1.45)), look(7.2, 'rival', 'hero'), act(7.1, 'rival', 'shrug'), look(7.3, 'hero', 'rival'),
      duel(8.3, 2.3, { yaw: 16, pitch: -5, at: [0, 1.25, 0], fov: 46 }), act(8.7, 'hero', 'taunt'), sound(8.4, 'gong', 0.5),
    ],
  },
  // up a tower of paper, and then the post comes
  aktenregen: {
    text: 'In dieser Stadt kommt alles von oben, auch die Post. Der Kreis am Boden ist der Zustellbescheid.', hero: FROM,
    cues: [
      rule(0, 1200), come(0.6), glide(0, 3.7, cam([-6.6, 1.3, -4], 24, -5, 4.4, 2.7, { fov: 46, up: { wide: 2.6 } }), cam([-0.6, 3.5, -5], 6, -3, 14, 6.6, { fov: 46, up: { wide: 7 } })), air(0, 'papers', -5.4, -2.4, 3.4, 3), air(0.4, 'papers', 1, -2, 3.2, 3), sound(0.2, 'whoosh', 0.3),
      rule(3.4, 1390, 1499, 1.9), glide(3.4, 3.2, cam([0, 1.7, 0], -26, -7, 5.6, 3.5, { fov: 56 }), cam([0, 1.55, 0], -8, -7, 5.0, 3.2, { fov: 56 })), look(3.6, 'hero', [0, 6, 0]), look(3.8, 'rival', [0, 6, 0]), [3.5, 4.0, 4.4, 4.7, 4.9, 5.1].map((t) => sound(t, 'tick', 0.5)), sound(4.9, 'fall', 0.6),
      sound(5.3, 'hitHeavy', 0.9), shake(5.3, 0.8), flash(5.3, 0.25, [1, 0.75, 0.5]), pop(5.3, 'papers', 0, 0, 5), pop(5.3, 'dust', 0, 0, 3), slow(5.32, 0.9, 0.25), act(5.35, 'rival', 'brace', { seconds: 1.2 }), sound(5.6, 'ooh', 0.4),
      glide(6.5, 1.9, cam([0, -0.12, 0], 40, 1, 1.9, 1.15, { of: 'hero' }), cam([0, -0.05, 0], 28, 0, 1.6, 0.95, { of: 'hero' })), look(6.6, 'hero', 'camera'), air(6.4, 'papers', -1.2, 0.2, 2, 2.4), look(7.5, 'hero', 'rival'), sound(6.5, 'whoosh', 0.2),
      duel(8.2, 2.5, { pitch: 32, wide: 9, high: 4.6, yaw: 14 }), air(8.2, 'papers', 0, -1.6, 2.4, 2.4), act(8.9, 'rival', 'taunt'), sound(8.3, 'gong', 0.5),
    ],
  },
  // round the planet, then a chair that has no weight; the picture itself does not quite know where down is
  schwebezeit: {
    text: 'Hier hängt alles in der Schwebe: die Akten, die Stühle und das Verfahren, seit Jahren schon.', things: { chair: { is: 'chair', at: [0, 0, 0.1], turn: -60, shown: false } }, hero: HERE,
    cues: [
      glide(0, 4.1, cam([0, 3.1, -5.6], -52, -2, 9, 5.2, { fov: 50, roll: 5, up: { wide: 5.4 } }), cam([0, 3.3, -5.6], 24, -5, 10, 5.8, { fov: 50, roll: -3, up: { wide: 6 } })), sound(0.2, 'teleport', 0.35), sound(1.4, 'whoosh', 0.2), air(0, 'bubbles', 0, -4, 4, 1),
      thing(3.7, 'chair', { shown: true }), slow(3.8, 2.9, 0.4), glide(3.7, 3.4, cam([0, 0.75, 0], 22, 8, 4.6, 2.3, { roll: 3 }), cam([0, 1.75, 0], -2, -7, 5.0, 2.9, { roll: -3 })), thing(3.9, 'chair', { at: [0, 2.1, 0.1], tilt: [38, 24], turn: 90 }, 2.9), sound(3.9, 'buff', 0.4), look(3.8, 'hero', [0, 1.6, 0.1]), look(3.8, 'rival', [0, 1.6, 0.1]), look(5.2, 'hero', [0, 3, 0.1]), look(5.2, 'rival', [0, 3, 0.1]), air(3.8, 'stars', 0, 0, 3.2, 1.6),
      over(6.9, 2, 'hero', 1, 4), { at: 6.9, do: 'thing', id: 'chair', to: { shown: false } }, look(6.9, 'hero', 'rival'), look(6.9, 'rival', 'hero'), act(7.1, 'rival', 'limber'), sound(6.9, 'whoosh', 0.2),
      duel(8.7, 2.5, { pitch: -9, at: [0, 1.7, 0], roll: 6, yaw: 20, fov: 50 }), sound(8.8, 'gong', 0.5),
    ],
  },
  // from the lightning down to the shoes, and what comes out of the floor
  umspannwerk: {
    text: 'Das Umspannwerk hat Spannung für zwei. Wenn der Boden gelb blinkt, hilft nur noch springen.', hero: HERE,
    cues: [
      rule(0, 60), ride(0, 3.5, cam([-1.8, 4.1, -5], -20, -7, 6.4, 2.6, { fov: 46, roll: -5, up: { wide: 4 } }), cam([0, 2.4, -3], -6, 3, 13, 6.4, { fov: 46, up: { wide: 7 } })), flash(0.35, 0.45, [0.5, 0.75, 1]), sound(0.35, 'thunder', 0.5), flash(1.9, 0.3, [0.5, 0.75, 1]), sound(1.9, 'hitShock', 0.4),
      rule(3.5, 325, 419.5, 1.6), glide(3.5, 1.7, cam([-1.35, 0.42, 0], 34, 1, 2.8, 1.1), cam([-1.45, 0.4, 0], 20, 1, 2.3, 0.95)), look(3.5, 'hero', [-1, 0, 0.6]), [3.6, 3.95, 4.25, 4.5, 4.7, 4.85, 5.0].map((t) => sound(t, 'tick', 0.6)),
      glide(5.05, 2.2, cam([0, 1.1, 0], 24, 8, 5.4, 2.8, { fov: 50 }), cam([0, 1.15, 0], 6, 1, 4.8, 2.6, { fov: 50 })), sound(5.1, 'hitShock', 0.9), flash(5.1, 0.6, [0.45, 0.75, 1]), shake(5.1, 0.7), slow(5.1, 0.75, 0.25), pop(5.1, 'sparks', -PLACE, 0.2, 2), pop(5.1, 'sparks', PLACE, 0.2, 2), act(5.1, 'rival', 'flail', { seconds: 1.1 }), act(5.12, 'hero', 'flail', { seconds: 0.9 }), sound(5.5, 'ooh', 0.35),
      look(6.8, 'hero', 'rival'), face(7.1, 1, 'rival'), sound(7.1, 'hitWind', 0.3), face(7.9, 1, 'hero'), sound(7.9, 'hitWind', 0.3),
      vertigo(8.7, 2.3, 58, 26, 12), flash(8.7, 0.35, [0.5, 0.75, 1]), sound(8.7, 'thunder', 0.4), act(9.0, 'rival', 'taunt'), sound(10.2, 'gong', 0.5),
    ],
  },
  // from the clock to the whole platform, along the train, and then there is no time left
  'gleis-null': {
    text: 'Gleis null, Abfahrt in vierzig Sekunden. Es ist der einzige Zug der Stadt, der pünktlich ist.', hero: FROM, rival: COMES,
    cues: [
      rule(0, 0, 1300, 1.7), ride(0, 1.5, cam([6.9, 5.3, -3.1], -26, -7, 2.7, 1.9, { fov: 30 }), cam([6.9, 5.3, -3.1], -22, -6, 2.9, 2.1, { fov: 30 })), [0.2, 0.5, 0.8, 1.1, 1.4].map((t) => sound(t, 'tick', 0.8, 0.3)), ride(1.5, 2.4, cam([6.9, 5.3, -3.1], -22, -6, 2.9, 2.1, { fov: 30 }), cam([0.6, 2.4, -4], -12, 4, 16, 6.8, { fov: 50, up: { wide: 7.5, at: [2.4, 2.8, -4] } }), false), sound(1.6, 'whoosh', 0.4),
      come(2.6, 1), glide(3.7, 2.7, cam([-4.6, 1.15, -1.8], 38, 1, 5.4, 2.5, { fov: 44 }), cam([-1.6, 1.15, -1.8], 24, 1, 5.0, 2.4, { fov: 44 })), air(3.4, 'fog', -4.2, -3.2, 3, 2.4), air(3.4, 'fog', -1.4, -3.2, 3, 2.4), sound(3.8, 'hitWind', 0.4), sound(4.9, 'hitWind', 0.3),
      arrive(4.2, 1.25), over(6.1, 1.9, 'hero'), act(6.6, 'rival', 'wrist', { seconds: 1.8 }), sound(6.1, 'whoosh', 0.2),
      over(7.8, 1.5, 'rival', 0.92), act(7.9, 'hero', 'shrug'), duel(9.0, 2.2, { yaw: -18, pitch: -5, at: [0, 1.3, 0], fov: 50 }), act(9.3, 'hero', 'taunt'), air(9, 'fog', 0, -2.8, 2.2, 2.4), sound(9.1, 'gong', 0.6),
    ],
  },
  // the curtain, and a light that looks for somebody
  rampenlicht: {
    text: 'Vorhang auf. Wer im Licht steht, hat recht. Und das Licht wandert, wie immer, sobald es wärmer wird.', hero: HERE,
    cues: [
      rule(0, 673), { at: 0, do: 'fade', to: 1, for: 0 }, { at: 0.02, do: 'fade', to: 0, for: 0.9 }, ride(0, 3.4, cam([0, 2.6, -5.4], 0, 0, 4, 2.2, { fov: 40, up: { wide: 2.6 } }), cam([0, 2.6, -4.6], 0, 5, 16, 7.2, { fov: 40, up: { wide: 7 } })), sound(0.1, 'gong', 0.5), sound(1.8, 'cheer', 0.35),
      rule(3.4, 690, 832, 1.6), glide(3.4, 1.9, cam([-2.6, 0.7, 0], 26, 34, 5.0, 2.7), cam([-1.6, 0.9, 0], 18, 18, 3.8, 2.3)), act(4.6, 'hero', 'bow'), air(4.9, 'glow', -PLACE, 0, 1.2, 1.4), sound(4.9, 'ooh', 0.35),
      rule(5.1, 832, 963, 1.3), glide(5.2, 2.2, cam([-1.2, 1.1, 0], 14, 8, 3.6, 2.2), cam([1.55, 1.15, 0], -14, 4, 3.0, 2.0)), sound(5.3, 'whoosh', 0.35), look(6.2, 'rival', 'camera'), act(6.3, 'rival', 'taunt'), pop(6.5, 'flashes', 0, 0, 1), sound(6.5, 'cameraFlash', 0.5), sound(6.8, 'cameraFlash', 0.4), rule(6.6, 963),
      look(7.3, 'rival', 'hero'), face(7.3, 1.1, 'hero'), sound(7.3, 'hitWind', 0.3),
      duel(8.3, 2.5, { yaw: -34, pitch: 9, wide: 7, high: 3.4 }), sound(8.4, 'gong', 0.5), sound(9.2, 'cheer', 0.3),
    ],
  },
  // up to the turbines, and somebody who has to walk against what they make
  gegenwind: {
    text: 'Drei Windräder und kein Rückenwind. Hier kommt er immer von vorn, ganz gleich, wo man steht.', hero: HERE, rival: { at: [4.4, 0.05], heading: -90 },
    cues: [
      rule(0, 0), ride(0, 3.6, cam([-2.4, 1.1, -4.6], 30, -3, 6.4, 3, { fov: 52, roll: 5, up: { wide: 4 } }), cam([0.2, 4.6, -5.4], -10, -4, 17, 8.6, { fov: 52, roll: -2, up: { wide: 8.5 } })), sound(0.1, 'hitWind', 0.35), sound(1.6, 'whoosh', 0.3), sound(2.8, 'hitWind', 0.4),
      rule(3.5, 235), arrive(3.5, 0.62), glide(3.5, 3.2, cam([3.5, 1.05, 0], -38, 3, 3.4, 2.15, { roll: -3 }), cam([2.4, 1.1, 0], -20, 2, 3.2, 2.1, { roll: 3 })), [0, 1, 2].map((i) => air(3.9 + i * 0.1, 'leaves', 1 + i, 0.3, 4.6, 3)), air(4.2, 'papers', 1.8, 0.2, 3.4, 1.6), sound(4.2, 'hitWind', 0.8), shake(4.3, 0.35), shake(4.8, 0.3), shake(5.4, 0.3), sound(5.3, 'hitWind', 0.6),
      over(6.5, 1.9, 'rival', 1, 2), act(6.6, 'hero', 'brace', { seconds: 1.4 }), sound(6.5, 'whoosh', 0.3),
      slow(8.3, 1.3, 0.4), duel(8.2, 2.5, { yaw: 24, pitch: -6, at: [0, 1.4, 0], roll: -5, fov: 52 }), act(8.6, 'rival', 'dust'), sound(8.3, 'gong', 0.5),
    ],
  },
  // round the battery, and what is in it goes into both of them
  ladepark: {
    text: 'Der Ladepark ist eröffnet, nur das Kabel fehlt noch. Energie bekommen hier trotzdem alle beide.', hero: HERE,
    cues: [
      ride(0, 3.6, cam([0, 1.2, -5.5], -46, -3, 4.6, 2.8, { fov: 44, up: { wide: 3.4 } }), cam([0, 2.8, -5.2], 6, 2, 15, 6.6, { fov: 44, up: { wide: 7 } })), sound(0.2, 'expire', 0.3), sound(1.2, 'buff', 0.3), sound(2.4, 'buff', 0.4), air(0, 'sparks', 0, -4, 1.2, 0.8),
      glide(3.4, 2.1, cam([-1.45, 0.9, 0], 40, 2, 3.2, 2.05, { fov: 44 }), cam([-1.5, 1.15, 0], 22, -5, 2.7, 1.8, { fov: 44 })), act(3.4, 'hero', 'powerblast', { seconds: 2 }), air(3.5, 'glow', -PLACE, 0, 1.8, 3), pop(4.3, 'embers', -PLACE, 0, 1), sound(3.6, 'special', 0.5, -0.3), flash(4.3, 0.35, [0.3, 1, 0.3]), shake(4.3, 0.35),
      glide(5.3, 2.1, cam([1.5, 1.15, 0], -24, -5, 2.7, 1.8, { fov: 44 }), cam([1.45, 1.1, 0], -42, 2, 3.2, 2.05, { fov: 44 })), act(5.3, 'rival', 'powerblast', { seconds: 2 }), air(5.4, 'glow', PLACE, 0, 1.8, 3), pop(6.2, 'embers', PLACE, 0, 1), sound(5.5, 'special', 0.5, 0.3), flash(6.2, 0.35, [0.1, 0.6, 1]), shake(6.2, 0.35),
      vertigo(7.2, 2, 24, 56, 8), sound(7.2, 'whoosh', 0.3), act(7.4, 'hero', 'limber'), act(7.5, 'rival', 'limber'),
      // far away, and at once right in front of them
      ride(9.0, 0.7, cam([0, 1.8, 0], 0, 10, 13, 6, { up: { wide: 7 } }), cam([0, 1.05, 0], 0, 3, 4.5, 2.25)), sound(9.05, 'whoosh', 0.6), shake(9.7, 0.4), sound(9.7, 'gong', 0.6), still(9.75, cam([0, 1.05, 0], 0, 3, 4.5, 2.25)),
    ],
  },
};

/** The first time somebody wants to fight in an arena. */
export const arenaFilm = (id: string): CityScene => {
  const { text, things, hero = HERE, rival = WAITS, cues } = OPENINGS[id];
  // the last picture stays a moment
  return { text: [text], arena: id, deep: true, plan: { things, cast: { hero, rival }, beats: [{ say: 0.5, rest: 0.8, cues: cues.flat() }] } };
};

const WORDS: Readonly<Record<string, readonly [champion: string, owner: string]>> = {
  plenum: ['Alle fünf Ordnungsrufe überstanden. Das Protokoll verzeichnet stehenden Beifall.', 'Das Plenum gehört jetzt dir. Die Sitzordnung bestimmst du, die Unordnung kommt von allein.'],
  kolonnade: ['Fünf Siege, voll gefördert. Der Verwendungsnachweis hebt gerade den Arm.', 'Die Kolonnade ist gekauft, ganz ohne Zuschuss. Fertig wird sie trotzdem nicht.'],
  sparpaket: ['Fünfmal gekürzt und trotzdem noch da. Das hat der Haushalt nicht vorgesehen.', 'Das Sparpaket gehört jetzt dir. Der Kauf war nicht eingeplant, aber alternativlos.'],
  aktenregen: ['Fünf Vorgänge abgeschlossen. Das ist in diesem Haus der erste Abschluss überhaupt.', 'Der Aktenregen gehört jetzt dir. Die Akten auch, und zwar alle.'],
  schwebezeit: ['Fünf Verfahren, fünf Urteile. Damit schwebt hier nur noch das Konfetti.', 'Die Schwebezeit gehört jetzt dir. Der Kaufvertrag hängt irgendwo über dir.'],
  umspannwerk: ['Fünf Gegner unter Strom gesetzt. Jetzt leuchtet nur noch eine Person.', 'Das Umspannwerk gehört jetzt dir. Die Stromrechnung kommt mit dem nächsten Blitz.'],
  'gleis-null': ['Fünf Siege, alle pünktlich. Der Fahrplan nimmt jetzt Nachhilfe.', 'Gleis null gehört jetzt dir. Der Zug fährt weiterhin, wann er will.'],
  rampenlicht: ['Fünf Vorstellungen, fünfmal Applaus. Das Licht weiß jetzt, wo es hingehört.', 'Die Bühne gehört jetzt dir. Die Kritik schreibst du am besten gleich mit.'],
  gegenwind: ['Fünfmal gegen den Wind und nicht umgefallen. Das schafft sonst nur der Zaun.', 'Der Gegenwind gehört jetzt dir. Ab heute kommt er von deinen eigenen Leuten.'],
  ladepark: ['Fünf Gegner entladen, der Akku ist noch grün. So sieht eine Wende aus.', 'Der Ladepark gehört jetzt dir. Das Kabel ist bestellt.'],
};
/** How the camera goes round whoever has won: in a circle, up into the air, or from high above down to them. Each has a shot of the sign before that or after it. */
const TRIUMPHS: readonly ((low: V3) => Moment[])[] = [
  (low) => [glide(0, 2.5, cam(low, -24, -8, 4.4, 2.9, { fov: 52 }), cam(low, -10, -9, 4.0, 2.7, { fov: 52 })), ride(2.3, 4.6, cam([0, 1.1, 0], -44, 5, 3.6, 2.3), cam([0, 1.5, -0.6], 34, 9, 7.6, 3.8, { up: { wide: 4.4 } }))],
  (low) => [glide(0, 2.4, cam([0, -0.05, 0], 30, 2, 1.7, 1.05, { of: 'hero', fov: 26 }), cam([0, -0.12, 0], 12, 0, 2.1, 1.3, { of: 'hero', fov: 26 })), ride(2.2, 4.7, cam(low, 16, -7, 4.2, 2.8, { fov: 50 }), cam([0, 2.4, -2], -8, 20, 15, 7, { fov: 50, up: { wide: 7.5 } }))],
  () => [ride(0, 3.4, cam([0, 3.4, -3], 18, 16, 15, 7, { fov: 46, up: { wide: 7.5 } }), cam([0, 1.6, -0.4], 2, 1, 5.6, 3.3, { fov: 46, up: { wide: 3.6 } })), ride(3.4, 3.5, cam([0, 1.6, -0.4], 2, 1, 5.6, 3.3, { fov: 46, up: { wide: 3.6 } }), cam([0, 1.35, 0], -26, -4, 3.3, 2.2, { fov: 46 }), false)],
];
/** A short triumph: `champion` when the last opponent of an arena is beaten, `owner` when it has been bought. */
export function triumph(id: string, kind: 'champion' | 'owner'): CityScene {
  const i = ARENAS.findIndex((a) => a.id === id), [hue, second] = HUES[i], accent = (c: V3) => `#${new Color(...c).getHexString()}`, champion = kind === 'champion';
  return {
    text: [WORDS[id][champion ? 0 : 1]], arena: id, deep: true,
    plan: {
      // whoever has lost gives them their due
      cast: { hero: { at: [0, 0.3], heading: 0, rest: 'stand' }, ...(champion && { rival: { at: [2.5, -1.3], heading: -50 } }) },
      beats: [{ say: 0.4, rest: 0.8, cues: [
        ...TRIUMPHS[(i + (champion ? 0 : 1)) % TRIUMPHS.length]([0, 1.75, 0]), rule(0, 0), look(0, 'hero', 'camera'), ...(champion ? [look(0, 'rival', 'hero'), act(1.2, 'rival', 'bow'), rest(3, 'rival', 'clasp')] : []),
        act(0.5, 'hero', 'taunt'), act(3.6, 'hero', champion ? 'cheer' : 'arms', { seconds: 2.6 }),
        { at: 0.5, do: 'rain', x: 0, accent: accent(hue), for: 6, k: 1.5 }, { at: 0.8, do: 'rain', x: 0, accent: accent(second), for: 5.6, k: 1 },
        ...[0.5, 2.3, 4.2].flatMap((t, k) => [flash(t, 0.28, k % 2 ? second : hue), sound(t, k ? 'cameraFlash' : 'combo', 0.6)]), ...pop(0.5, 'show', 0, -0.4, 2), ...pop(2.3, 'flashes', 0, 0, 1), sound(0.7, 'cheer', 0.6), sound(3.6, 'cheer', 0.5), ...slow(2.4, 1.1, 0.4), { at: 4.4, do: 'glint', who: 'hero' },
      ] }],
    },
  };
}
