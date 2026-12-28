import type { Moment, Standing } from '@/game/cinematic/Cutscene';
import type { CityScene } from './CityFilm';
import { act, air, cam, GRAND, look, PLACE, rest, ride, shake, smile, sound, still, thing, turn, walk } from './shots';

/** The hero on their way from the left, and at their place looking to the right. */
const FROM: Standing = { at: [-4.6, 0.1], heading: 90 };
const come = (at = 0, pace = 1.1): Moment => walk(at, 'hero', [[-PLACE, 0]], 90, { pace });
/** An opponent who waits at their place, and one who still has to get there. */
const waits = (heading = -90, how?: string): Standing => ({ at: [PLACE, 0], heading, rest: how });
const comes = (x: number, z = 0): Standing => ({ at: [x, z], heading: -90 });
const arrive = (at: number, pace = 1): Moment => walk(at, 'rival', [[PLACE, 0]], -90, { pace });

/**
 * The first time somebody meets an opponent. Every one of them has an idea of their own, and at the end both stand where the fight
 * begins. The card that challenges to it comes right afterwards and says who they are, so that nothing of it is said here.
 */
export const MEETINGS: Readonly<Record<string, CityScene>> = {
  // from the thick of the fog up to a face, and nothing happens there either; an upright picture would show it above the fog from the start
  scholz: {
    text: ['Der Nebel lichtet sich. Dahinter steht jemand, der genauso wenig verrät.'],
    plan: { cast: { hero: FROM, rival: waits() }, beats: [{ cues: [
      ...[0.5, 1, 1.5].map((x) => air(0, 'fog', x, 0.9, 1.4, 4)), sound(0, 'whoosh', 0.2), ride(0, 3.7, cam([1.2, 0.4, 0], -28, 0, 2.2, 1, { up: { wide: 0.9, at: [1.25, 0.55, 0] } }), cam([1.45, 1.4, 0], -34, 3, 1.5, 1.0, { up: { wide: 1.08 } })), come(0.8),
      still(3.7, cam([0, 1.05, 0], 0, 3, 5.0, 2.4)), look(4, 'hero', 'camera'), look(4.6, 'hero', 'rival'), act(4.7, 'rival', 'shrug'),
    ] }] },
  },
  // a price list for the square, and somebody who points at it
  trump: {
    text: ['Wer über den Platz will, zahlt jetzt Eintritt. Das Tor ist nicht inbegriffen.'],
    plan: { things: { prices: { is: 'prices', at: [0.15, 0, -0.85], turn: 8 } }, cast: { hero: FROM, rival: comes(4.4) }, beats: [{ cues: [
      ride(0, 2.5, cam([0.15, 1.3, -0.85], 30, 2, 1.3, 0.95, { ...GRAND, fov: 38 }), cam([0.3, 1.2, -0.7], 14, 2, 2.5, 1.7, GRAND)), arrive(0.2), come(1.2), air(2.5, 'show', PLACE, 0), sound(2.5, 'cameraFlash', 0.5), sound(2.7, 'ooh', 0.3),
      ride(2.5, 2.4, cam([1.45, 1.15, 0], 0, -3, 2.7, 1.9, { ...GRAND, up: { wide: 2.3, at: [0.95, 1.2, -0.3] } }), cam([1.4, 1.25, 0], 6, -2, 2.3, 1.6, { ...GRAND, up: { wide: 2.2, at: [0.95, 1.25, -0.3] } })), act(2.7, 'rival', 'point', { seconds: 2.4 }),
      ride(4.9, 2.6, cam([0.1, 1.1, 0], 20, 4, 5.0, 2.5, GRAND), cam([0.1, 1.1, 0], 12, 3, 4.4, 2.3, GRAND)), look(4.9, 'hero', [0.15, 1.3, -0.85]), look(6.3, 'hero', 'rival'), act(6.3, 'hero', 'shrug'),
    ] }] },
  },
  // she is past already and has to come back
  baerbock: {
    text: ['Eigentlich war sie schon vorbei. Für einen kurzen Termin dreht sie noch einmal um.'],
    plan: { cast: { hero: { at: [-5.4, 0.1], heading: 90 }, rival: { at: [-1.5, -0.7], heading: 86 } }, beats: [{ cues: [
      walk(0, 'rival', [[2.9, -0.3]], 90, { pace: 1.15 }), look(0, 'rival', [9, 1.7, 1]), come(0.5), air(0.4, 'stars', 0.6, -0.4, 2, 0.8),
      ride(0, 2.7, cam([0.35, -0.55, 0], 38, 3, 3.2, 2.2, { of: 'rival' }), cam([0.1, -0.5, 0], 10, 3, 3.0, 2.1, { of: 'rival' })),
      still(2.7, cam([0.3, 1.1, 0], -8, 10, 5.6, 2.5, { up: { wide: 5.6 } })), look(2.7, 'hero', [6, 1.6, 0]), arrive(3.3, 1.1), look(3.3, 'rival', 'hero'), look(4.4, 'hero', 'rival'), { at: 3.6, do: 'camera', shot: cam([0.1, 1.0, 0], 14, 8, 4.5, 2.3), cut: false, firm: 1.1 },
      air(5.3, 'stars', PLACE, 0), sound(5.3, 'buff', 0.35), act(5.4, 'rival', 'wave'), smile(5.4, 'rival'),
    ] }] },
  },
  // the lectern is his own, and the speech has begun long ago
  gysi: {
    text: ['Das Rednerpult hat er selbst mitgebracht. Zuhörer sind nicht nötig, aber willkommen.'],
    plan: { things: { pult: { is: 'lectern', at: [0.8, 0, 0], turn: -90 } }, cast: { hero: { at: [-4.8, 0.1], heading: 90 }, rival: waits() }, beats: [{ cues: [
      act(0, 'rival', 'argue', { seconds: 4.9 }), look(0, 'rival', [-3, 1.5, 2]), come(0.6, 1), air(0, 'flashes', 1, 0.5, 5, 0.6), sound(0.6, 'cameraFlash', 0.35, 0.4), sound(2.1, 'cameraFlash', 0.3, -0.4),
      ride(0, 3.6, cam([1.15, 1.35, 0], -58, 5, 1.9, 1.3), cam([1.1, 1.3, 0], -40, 4, 2.5, 1.7)),
      ride(3.6, 3.6, cam([-0.1, 1.1, 0], -24, 5, 5.0, 2.4), cam([0, 1.1, 0], 6, 5, 4.6, 2.3)), look(4.2, 'rival', 'hero'), act(5.0, 'rival', 'laugh', { seconds: 2.4, from: 0.35 }),
    ] }] },
  },
  // one chair, one mat, and a bow of both before anything begins
  putin: {
    text: ['Für Gäste ist kein Stuhl vorgesehen. Dafür liegt schon eine Matte bereit.'],
    plan: { things: { chair: { is: 'chair', at: [2.86, 0, 0], turn: -90 }, mat: { is: 'mat', at: [0, 0, 0] } }, cast: { hero: { at: [-5, 0.1], heading: 90 }, rival: { at: [2.77, 0], heading: -90, rest: 'seat' } }, beats: [{ cues: [
      ride(0, 2.8, cam([2.6, 0.95, 0], -62, 2, 2.1, 1.7), cam([2.4, 0.9, 0], -36, 3, 2.7, 1.9)), air(0, 'smoke', 2.9, -0.5, 5, 0.35), come(0.6), sound(0.2, 'gong', 0.3),
      ride(2.8, 2.6, cam([0.2, 0.8, 0.2], 8, 24, 5.2, 2.5), cam([0.1, 0.8, 0], 2, 15, 4.8, 2.4)), rest(3.0, 'rival', 'stand'), arrive(3.3),
      { at: 5.4, do: 'camera', shot: cam([0, 1.0, 0], -6, 4, 4.4, 2.2), cut: false, firm: 1.5 }, act(5.6, 'rival', 'bow'), act(5.9, 'hero', 'bow'),
    ] }] },
  },
  // the same entrance twice, taken by the same camera
  merz: {
    text: ['Der Auftritt sitzt noch nicht. Also alles noch einmal, nur mit mehr Anlauf.'],
    plan: { cast: { hero: FROM, rival: comes(3.4) }, beats: [{ cues: [
      arrive(0, 1.0), ride(0, 1.9, cam([2.5, 0.35, 0], 26, 5, 2.7, 1.2), cam([1.7, 0.5, 0], 26, 4, 2.5, 1.3)), come(0.2), sound(0.3, 'stepStone', 0.6, 0.4), sound(0.9, 'stepStone', 0.6, 0.3), sound(1.5, 'stepStone', 0.6, 0.2),
      still(1.9, cam([0.3, 1.1, 0], 0, 4, 5.4, 2.5)), walk(2.3, 'rival', [[3.4, 0]], -90, { pace: 1.15 }), look(2.6, 'rival', [6, 1.6, 0]), look(3.5, 'hero', 'camera'), look(4.5, 'hero', 'rival'), arrive(4.5, 1.3), look(4.5, 'rival', 'hero'),
      ride(4.6, 1.6, cam([2.5, 0.35, 0], 26, 5, 2.7, 1.2), cam([1.7, 0.5, 0], 26, 4, 2.5, 1.3)), air(5.9, 'sparks', PLACE, 0), sound(5.9, 'hitMetal', 0.4), sound(5.9, 'land', 0.6),
      ride(6.2, 1.8, cam([0.2, 1.1, 0], 24, 3, 4.6, 2.3), cam([0.1, 1.1, 0], 16, 3, 4.3, 2.2)), act(6.3, 'rival', 'strong', { seconds: 2 }),
    ] }] },
  },
  // the barrier stands there all alone
  weidel: {
    text: ['Die Schranke hat sie mitgebracht. Links und rechts davon ist der ganze Platz frei.'],
    plan: { things: { gate: { is: 'tollGate', at: [0.35, 0, -1.15], turn: 90, k: 1 } }, cast: { hero: FROM, rival: waits(-90, 'fold') }, beats: [{ cues: [
      come(), thing(1.3, 'gate', { k: 0 }, 0.7, 'bounce'), sound(1.3, 'whiffHeavy', 0.5), sound(1.75, 'hitMetal', 0.5), shake(1.75, 0.25), air(0, 'frost', PLACE, 0, 6, 0.8),
      ride(0, 2.3, cam([-0.4, 1.1, 0.2], -44, 3, 3.6, 2.1), cam([-0.2, 1.1, 0.2], -36, 3, 3.4, 2.0)), look(2.4, 'hero', [0.4, 0.9, 2]), look(3.3, 'hero', [0.4, 0.9, -2]), look(4.4, 'hero', 'rival'),
      ride(2.3, 2.1, cam([1.3, 1.35, 0], -40, 2, 3.0, 2.0), cam([1.35, 1.4, 0], -32, 2, 2.7, 1.8)), act(2.6, 'rival', 'lookout'),
      ride(4.4, 3, cam([0, 0.95, 0], 12, 10, 4.4, 2.3), cam([0, 0.75, 0], 18, 27, 6.6, 3.2, { fov: 48 })), act(5.6, 'hero', 'shrug'),
    ] }] },
  },
  // a crate with a thermos flask on an empty square, then she comes along. Behind the last cut she is put at her place: a turn would leave her on her way there when the scene is skipped
  merkel: {
    text: ['Werkzeug und Thermoskanne stehen schon bereit. Falls mal wieder etwas wackelt.'],
    plan: { things: { crate: { is: 'tools', at: [2.45, 0, 0.5], turn: -14 } }, cast: { hero: FROM, rival: comes(4.9, -0.2) }, beats: [{ cues: [
      ride(0, 2.9, cam([2.45, 0.6, 0.5], 32, 14, 1.4, 0.85), cam([2.1, 0.95, 0.2], 14, 7, 3.4, 2.1)), walk(0, 'rival', [[2.6, -0.35], [PLACE, 0]], -38), look(0, 'rival', [2.45, 0.5, 0.5]), come(1.3),
      rest(3.0, 'rival', 'raute'), look(2.9, 'rival', 'camera'), ride(2.9, 2.4, cam([-0.05, -0.24, 0], -30, 2, 1.7, 1.2, { of: 'rival' }), cam([-0.05, -0.2, 0], -22, 2, 1.45, 1.05, { of: 'rival' })), air(3.3, 'raute', PLACE - 0.1, 0.25), sound(3.3, 'buff', 0.4),
      look(5.2, 'rival', 'hero'), { at: 5.3, do: 'stand', who: 'rival', on: [PLACE, 0], heading: -90 }, ride(5.3, 2.4, cam([0.3, 0.95, 0], -14, 6, 5.0, 2.4), cam([0.2, 1.0, 0], -8, 5, 4.6, 2.3)), act(5.8, 'hero', 'bow'),
    ] }] },
  },
  // a lecture for nobody that can be seen
  habeck: {
    text: ['Er redet schon eine ganze Weile. Unterbrochen hat ihn bisher nur der Wind.'],
    plan: { cast: { hero: FROM, rival: waits(168) }, beats: [{ cues: [
      act(0, 'rival', 'explain', { seconds: 4 }), look(0, 'rival', [3, 3.4, -8]), air(0, 'leaves', PLACE - 0.6, -0.6, 5.5, 1), sound(0, 'whoosh', 0.25), come(0.3, 1), look(0, 'hero', [2.6, 3, -8]),
      ride(0, 3.4, cam([1.6, 1.5, -0.6], -18, 6, 3.4, 2.4), cam([1.0, 1.35, -0.4], -4, 5, 4.4, 2.5)), look(2.6, 'hero', 'camera'), look(3.6, 'hero', 'rival'),
      turn(3.7, 'rival', -90), look(3.7, 'rival', 'hero'), ride(3.4, 2.4, cam([1.3, 1.35, 0], 24, 3, 2.5, 1.7), cam([0.1, 1.1, 0], 14, 4, 4.7, 2.3)), act(4.3, 'rival', 'talk', { seconds: 2.4, from: 0.5 }),
    ] }] },
  },
  // fifteen kilos of paper before the first word
  lauterbach: {
    text: ['Die Lage ist ernst, und der Stapel ist hoch. Dabei ist das erst die Zusammenfassung.'],
    plan: { things: { studies: { is: 'studies', at: [0, 0.03, -0.03], turn: 12, hold: { who: 'rival', hand: 'both' } } }, cast: { hero: FROM, rival: { at: [4.0, -0.1], heading: -90, rest: 'carry' } }, beats: [{ cues: [
      walk(0, 'rival', [[PLACE, 0]], -90, { arms: 'carry', pace: 0.95 }), look(0, 'rival', [0, 1, 0.6]), come(0.4), ride(0, 3.1, cam([-0.1, -0.35, 0], -50, 3, 3, 2.6, { of: 'rival' }), cam([-0.2, -0.3, 0], -34, 3, 2.8, 2.5, { of: 'rival' })),
      still(3.1, cam([0.4, 0.95, 0.1], 24, 4, 3.4, 2.1)), thing(3.1, 'studies', { hold: null, at: [0.62, 0.42, 0.12], turn: 8 }), rest(3.1, 'rival', 'stand'), thing(3.25, 'studies', { at: [0.62, 0, 0.12] }, 0.24, 'fall'),
      sound(3.49, 'hitHeavy', 0.6), shake(3.49, 0.6), air(3.49, 'dust', 0.62, 0.2), air(3.55, 'papers', 0.62, 0.1),
      ride(4.7, 2.8, cam([0.1, 1.05, 0], 12, 5, 4.9, 2.4), cam([0.1, 1.05, 0], 2, 5, 4.5, 2.3)), look(3.6, 'hero', [0.62, 0.6, 0.12]), look(5.0, 'hero', 'rival'), look(4.6, 'rival', 'hero'), act(4.8, 'rival', 'explain', { seconds: 2.7 }),
    ] }] },
  },
  // he takes his time over the pretzel
  soeder: {
    text: ['Fass und Breze hat er vorsichtshalber selbst mitgebracht. Berlin darf dabei zuschauen.'],
    plan: { things: { pretzel: { is: 'pretzel', at: [2.45, 0, -0.35], turn: -12 } }, cast: { hero: FROM, rival: { at: [PLACE + 0.1, -0.05], heading: 74, rest: 'inspect' } }, beats: [{ cues: [
      ride(0, 2.9, cam([2.15, 1.32, -0.2], 40, 3, 2.0, 1.4), cam([2.0, 1.25, -0.2], 24, 3, 2.9, 2.0)), look(0, 'rival', [2.45, 1.1, -0.35]), air(0, 'bubbles', 2.4, -0.2, 5.5, 0.8), come(0.7),
      walk(2.7, 'rival', [[PLACE, 0]], -90), rest(2.7, 'rival', 'hips'), look(2.9, 'rival', 'hero'), ride(2.9, 2.6, cam([1.35, 1.05, 0], -30, -5, 2.6, 2.0), cam([1.35, 1.25, 0], -22, -4, 2.4, 1.8)), act(3.7, 'rival', 'laugh', { seconds: 3.4, from: 0.35 }), sound(3.7, 'land', 0.5),
      ride(5.5, 2.4, cam([0.35, 1.05, 0], 10, 4, 5.1, 2.5), cam([0.3, 1.1, 0], 4, 4, 4.8, 2.4)), look(5.5, 'hero', [2.45, 1.1, -0.35]), look(6.6, 'hero', 'rival'),
    ] }] },
  },
  // two microphones, and everybody who wants to speak is there
  wagenknecht: {
    text: ['Zwei Mikrofone stehen bereit. Für beide hat sich dieselbe Rednerin angemeldet.'],
    plan: { things: { table: { is: 'clothTable', at: [2.4, 0, 0.3], size: 0.7 } }, cast: { hero: { at: [-5, 0.1], heading: 90 }, rival: { at: [2.4, -0.4], heading: 0, rest: 'fold' } }, beats: [{ cues: [
      look(0, 'rival', 'camera'), air(0, 'embers', PLACE, -0.5, 6.5, 0.8), ride(0, 3.4, cam([2.4, 1.42, 0], 14, 4, 1.4, 0.95), cam([1.9, 1.1, 0], 6, 14, 3.6, 2.1)), come(1.0),
      look(3.0, 'rival', 'hero'), arrive(3.4, 0.9), ride(3.6, 3.8, cam([0.1, 1.15, 0], -34, 5, 4.6, 2.3), cam([0.1, 1.15, 0], -16, 5, 4.6, 2.3)), look(3.6, 'hero', [0.6, 1.2, 3]), look(4.6, 'hero', 'rival'), act(4.9, 'rival', 'shrug'), act(6.0, 'hero', 'shrug'),
    ] }] },
  },
  // three posters, one decision
  lindner: {
    text: ['Drei Fotos, drei Posen. Ausgewählt wird, sobald er sich mit sich selbst einig ist.'],
    plan: { cast: { hero: FROM, rival: waits(-12, 'fold') }, beats: [{ cues: [
      look(0, 'rival', 'camera'), come(1.6), still(0, cam([0.05, -0.12, 0], -16, 2, 1.3, 0.9, { of: 'rival' })), still(1.3, cam([-0.05, -0.3, 0], 20, 0, 1.9, 1.3, { of: 'rival', roll: 3 })), still(2.6, cam([0, -0.06, 0], 3, 2, 0.95, 0.66, { of: 'rival' })),
      act(1.2, 'rival', 'adjust'), rest(1.2, 'rival', 'stand'), smile(2.4, 'rival'), { at: 3.0, do: 'glint', who: 'rival' }, ...[0.1, 1.4, 2.7].flatMap((t, i): Moment[] => [{ at: t, do: 'flash', power: 0.3 }, sound(t, 'cameraFlash', 0.6, i - 1)]),
      look(4.0, 'rival', 'hero'), turn(4.0, 'rival', -90), ride(4.0, 3.2, cam([0, 1.05, 0], -20, 9, 5.2, 2.5), cam([0, 1.1, 0], -12, 4, 4.4, 2.2)), air(5.1, 'coins', PLACE, 0), sound(5.1, 'uiConfirm', 0.5), act(5.0, 'rival', 'chest', { seconds: 2.4, from: 1.6 }),
    ] }] },
  },
  // a mark on the ground, and the light goes on when a shoe is on it
  zelensky: {
    text: ['Die Markierung sitzt, das Licht auch. Dabei hat hier noch nie jemand geprobt.'],
    plan: { things: { mark: { is: 'cross', at: [PLACE, 0, 0], turn: 12 }, lamp: { is: 'spot', at: [PLACE, 0, 0], k: 0 } }, cast: { hero: FROM, rival: comes(4.4) }, beats: [{ cues: [
      arrive(0), ride(0, 2.5, cam([PLACE, 0.12, 0], -20, 20, 1.7, 0.95), cam([PLACE, 0.25, 0], 4, 12, 1.5, 0.95)), come(1.2), look(0, 'rival', [0, 1.2, 1]),
      thing(2.5, 'lamp', { k: 1 }, 0.25), sound(2.5, 'tick', 1), air(2.6, 'glow', PLACE, 0), look(2.6, 'rival', 'camera'), ride(2.5, 2.5, cam([1.45, 0.75, 0], 10, 4, 2.4, 1.9), cam([1.45, 1.2, 0], -14, 1, 2.2, 1.5)), act(2.9, 'rival', 'sleeves'), sound(3.2, 'cheer', 0.25),
      look(4.9, 'rival', 'hero'), ride(5.0, 2.6, cam([0.1, 1.1, 0], 26, 5, 4.8, 2.4), cam([0.1, 1.1, 0], 18, 4, 4.4, 2.3)), rest(5.0, 'rival', 'fold'),
    ] }] },
  },
  // ready for duty, says the salute, and later, says the binder
  pistorius: {
    text: ['Strammgestanden wird sofort. Für alles andere gibt es einen Ordner.'],
    plan: { things: { binder: { is: 'binder', at: [0.7, 0, 0.55], turn: 14, k: 0 } }, cast: { hero: FROM, rival: comes(5.0) }, beats: [{ cues: [
      arrive(0, 1.2), ride(0, 2.6, cam([-0.5, -0.6, 0], -58, 2, 2.4, 2.0, { of: 'rival' }), cam([-0.3, -0.55, 0], -42, 2, 2.5, 2.0, { of: 'rival' })), come(0.5), ...[0.4, 0.9, 1.4, 1.9].map((t) => sound(t, 'stepStone', 0.6, 0.3)), air(2.3, 'dust', PLACE, 0), sound(2.4, 'land', 0.5),
      act(2.6, 'rival', 'salute', { seconds: 2.4 }), ride(2.6, 1.9, cam([1.4, 1.3, 0], -62, 1, 1.9, 1.3), cam([1.4, 1.35, 0], -54, 1, 1.7, 1.2)),
      ride(4.5, 1.7, cam([0.7, 0.2, 0.55], 26, 12, 1.0, 0.62), cam([0.7, 0.2, 0.55], 18, 9, 0.75, 0.5)), sound(4.6, 'tick', 0.6), look(4.5, 'hero', [0.7, 0.2, 0.55]), look(6.2, 'hero', 'rival'),
      ride(6.2, 1.8, cam([0.1, 1.0, 0], -8, 6, 4.8, 2.4), cam([0.1, 1.05, 0], -4, 5, 4.4, 2.3)),
    ] }] },
  },
};
