import type { Air } from '@/game/cinematic/airs';
import type { Moment, Placing, Role, ScenePlan, Shot, V3 } from '@/game/cinematic/Cutscene';
import type { Weather } from '@/game/cinematic/environment';

/**
 * What is to be seen while the narrator tells the story, chapter by chapter. The text stands in story.ts, and there is a beat for each
 * of its paragraphs. The hero comes from the left and the rival has the right half, as in the fight that follows. Nobody but the
 * narrator says anything: the figures walk, point, dance and look at each other.
 */
export interface ChapterScenes { before: ScenePlan; after: ScenePlan }

/** Middle, degrees to the right and upwards, metres that have to fit in. */
const cam = (at: V3, yaw: number, pitch: number, wide: number, high: number, more: Partial<Shot> = {}): Shot => ({ at, yaw, pitch, wide, high, fov: 30, ...more });
/** Shows a shot, or rides from one to another. */
const still = (at: number, shot: Shot): Moment => ({ at, do: 'camera', shot });
const ride = (at: number, seconds: number, shot: Shot, to: Shot): Moment => ({ at, do: 'camera', shot, to, for: seconds });
const thing = (at: number, id: string, to: Placing, seconds?: number, how?: 'soft' | 'even' | 'fall' | 'bounce' | 'out'): Moment => ({ at, do: 'thing', id, to, for: seconds, how });
const walk = (at: number, who: Role, path: (readonly [number, number])[], heading: number, more: { arms?: string; pace?: number } = {}): Moment => ({ at, do: 'walk', who, path, heading, ...more });
const act = (at: number, who: Role, id: string, more: { seconds?: number; rounds?: number; from?: number } = {}): Moment => ({ at, do: 'act', who, id, ...more });
const rest = (at: number, who: Role, id: string): Moment => ({ at, do: 'rest', who, id });
const look = (at: number, who: Role, to: Role | 'camera' | V3 | null): Moment => ({ at, do: 'look', who, to });
const smile = (at: number, who: Role, k = 1): Moment => ({ at, do: 'face', who, mood: { smile: k, angry: 0 } });
const show = (at: number, who: Role): Moment => ({ at, do: 'stand', who });
const sound = (at: number, id: Extract<Moment, { do: 'sound' }>['id'], gain = 1, pan = 0): Moment => ({ at, do: 'sound', id, gain, pan });
const light = (at: number, weather: Partial<Weather>, snap = false): Moment => ({ at, do: 'light', weather, snap });
const air = (at: number, a: Air, x: number, z: number, seconds?: number, k = 1): Moment => ({ at, do: 'air', air: a, x, z, for: seconds, k });
const shake = (at: number, power: number): Moment => ({ at, do: 'shake', power });

// ------------------------------------------------------------------ 1: the lectern is gone
const PLACE = -6.35;
const missing: ScenePlan = {
  without: ['lectern', 'papers'], light: { light: 0.13, tint: '#7d9cff', colour: 0.5 }, shade: { x: 0, z: -4, half: 6.2 },
  things: {
    torch: { is: 'torch', at: [-3.4, 0, -4.2], k: 1 }, screws: { is: 'screws', at: [0.13, 0, PLACE + 0.1] }, receipt: { is: 'receipt', at: [-0.2, 0, PLACE + 0.12], turn: 14 }, markers: { is: 'markers', at: [0, 0, PLACE], shown: false },
    cone: { is: 'spotBlue', at: [0, 0, PLACE], k: 0 }, ghost: { is: 'ghost', at: [0, 0, PLACE], k: 0, shown: false }, one: { is: 'oneScrew', at: [0.049, 0.08, 0.0095], hold: { who: 'rival', hand: 'r' }, shown: false },
  },
  cast: { hero: { at: [-5.4, -2.6], heading: 90, hidden: true }, rival: { at: [0.62, PLACE + 0.35], heading: -14, rest: 'inspect', hidden: true } },
  beats: [
    { cues: [
      ride(0, 7.6, cam([0, 1.2, -5.5], -24, 26, 13, 6, { fov: 38 }), cam([0, 0.8, -5.5], -12, 14, 9, 4.4, { fov: 38 })),
      thing(0.4, 'torch', { at: [2.8, 0, -5.2] }, 3.1), thing(3.8, 'torch', { at: [-1.5, 0, -6.5] }, 1.7), thing(5.7, 'torch', { at: [0, 0, PLACE] }, 0.9, 'out'), sound(6.7, 'ooh', 0.25),
      ride(7.8, 3.2, cam([0, 0.35, PLACE], 14, 24, 3.4, 1.7), cam([0, 0.2, PLACE], 8, 26, 2.6, 1.3)),
      ride(11, 5.6, cam([0.02, 0.01, PLACE + 0.1], 22, 32, 0.95, 0.5), cam([-0.12, 0.01, PLACE + 0.12], 10, 46, 0.52, 0.3)),
    ] },
    { cues: [
      thing(0, 'torch', { k: 0 }, 0.5), thing(0.1, 'cone', { k: 1 }, 0.9), thing(0.5, 'ghost', { k: 1, shown: true }, 1.5), sound(0.5, 'teleport', 0.4),
      ride(0, 6.6, cam([0, 0.75, PLACE], -34, 10, 3.4, 2.1), cam([0, 0.75, PLACE], 24, 9, 2.8, 1.8)),
      ride(6.6, 5.4, cam([0, 0.7, PLACE], 24, 9, 2.8, 1.8), cam([0, 0.45, PLACE], 0, 16, 3.8, 1.9)),
      thing(7, 'ghost', { k: 0 }, 2.6), sound(7, 'expire', 0.5),
    ] },
    { rest: 2.6, cues: [
      light(0, { light: 0.85, colour: 0.15 }), sound(0, 'tick', 0.6), thing(0, 'cone', { k: 0.2 }, 1.2), thing(0, 'markers', { shown: true }), thing(0, 'screws', { shown: false }), thing(0, 'one', { shown: true }),
      show(0, 'rival'), look(0, 'rival', [0.35, 1.5, PLACE + 1.1]), rest(2.5, 'rival', 'hips'), rest(5.5, 'rival', 'inspect'),
      ride(0, 3.1, cam([0.25, 0.95, PLACE], 22, 8, 3.4, 2.1), cam([0.42, 1.2, PLACE], 14, 6, 2.2, 1.5)),
      ride(3.1, 3.1, cam([0, -0.04, 0], 6, 3, 0.95, 0.66, { of: 'rival' }), cam([0, -0.02, 0], 2, 3, 0.8, 0.56, { of: 'rival' })), look(3.1, 'rival', 'camera'), smile(3.1, 'rival'), { at: 4.1, do: 'glint', who: 'rival' },
      ride(6.2, 2.2, cam([-0.12, -0.16, 0.34], 30, 4, 0.52, 0.36, { of: 'rival' }), cam([-0.12, -0.16, 0.34], 16, 4, 0.46, 0.3, { of: 'rival' })), look(6.2, 'rival', [0.35, 1.5, PLACE + 1.1]),
      walk(6.4, 'hero', [[-1.15, -4.5]], 62), look(8.6, 'rival', 'hero'), smile(8.6, 'rival', 0.5),
      ride(8.4, 4.8, cam([-0.35, 1.0, -5.1], -26, 6, 5.0, 2.4), cam([-0.3, 1.1, -5.2], -12, 5, 3.6, 2.0)), rest(9.4, 'rival', 'fold'), { at: 9.6, do: 'turn', who: 'rival', heading: -52 },
    ] },
  ],
};
const screwsFound: ScenePlan = {
  without: ['lectern', 'papers'], light: { light: 0.62, tint: '#9db4ff', colour: 0.3 }, shade: { x: 0, z: -3, half: 6.2 },
  things: { one: { is: 'oneScrew', at: [0.049, 0.08, 0.0095], hold: { who: 'hero', hand: 'r' } }, gold: { is: 'goldScrew', at: [0, 0, -1.7], turn: 24, shown: false } },
  cast: { hero: { at: [-0.75, -3.1], heading: 24, rest: 'inspect' }, rival: { at: [1.0, -3.7], heading: -50, rest: 'beaten' } },
  beats: [{ rest: 1.4, cues: [
    look(0, 'hero', [-0.4, 1.5, -2.2]), look(0, 'rival', 'hero'),
    ride(0, 3.8, cam([0.1, 0.95, -3.2], -16, 7, 4.2, 2.2), cam([-0.2, 1.05, -3.2], -6, 6, 3.2, 1.9)),
    thing(3.8, 'gold', { shown: true }), sound(4, 'buff', 0.5), ride(3.8, 6, cam([0, 0.05, -1.7], -30, 12, 0.74, 0.42), cam([0.02, 0.05, -1.7], 6, 16, 0.5, 0.3)),
  ] }],
};

// ------------------------------------------------------------------ 2: a talk show that has been running for nine hours
const DESK: V3 = [0, 1.04, -6.52], TABLE = -2.4;
const onAir: ScenePlan = {
  light: { light: 0.8, crowd: 0.5 }, shade: { x: 0, z: -2, half: 6.2 },
  things: { card: { is: 'homeCard', at: DESK, turn: 6 }, table: { is: 'clothTable', at: [0.7, 0, TABLE], turn: -8, shown: false }, spot: { is: 'spot', at: [0.75, 0, TABLE - 0.2], k: 0 } },
  cast: { hero: { at: [-4.6, -0.7], heading: 90, hidden: true }, rival: { at: [0.76, TABLE - 0.62], heading: -8, rest: 'fold', hidden: true } },
  beats: [
    { rest: 1.2, cues: [
      sound(0.2, 'cheer', 0.4), { at: 0.2, do: 'crowd', k: 1 }, ride(0, 6.3, cam([0, 1.6, -4.5], -40, 17, 15, 6.5, { fov: 40 }), cam([0, 1.5, -5], -10, 9, 8.6, 4.2, { fov: 40 })),
      ride(6.3, 5.8, cam([DESK[0], 1.16, DESK[2]], 24, 9, 2.4, 1.3), cam([DESK[0], 1.15, DESK[2]], 7, 8, 0.66, 0.42)), sound(9.4, 'cheer', 0.5), { at: 9.4, do: 'crowd', k: 1 },
    ] },
    { rest: 2.4, cues: [
      light(0, { light: 0.42 }), thing(0, 'table', { shown: true }), thing(0, 'card', { shown: false }), thing(0.2, 'spot', { k: 1 }, 0.7), sound(0.2, 'tick', 0.7),
      ride(0, 6.2, cam([0.7, 0.75, TABLE], -30, 8, 3.8, 2.2), cam([0.7, 0.85, TABLE], 16, 6, 2.6, 1.7)),
      show(6.2, 'rival'), look(6.2, 'rival', 'camera'), sound(6.2, 'ooh', 0.35), ride(6.2, 3, cam([0.72, 1.36, TABLE - 0.3], 10, 3, 1.7, 1.0), cam([0.74, 1.42, TABLE - 0.4], 4, 3, 1.35, 0.85)),
      walk(6.6, 'hero', [[-1.3, TABLE + 0.6]], 66), look(9.2, 'rival', 'hero'), ride(9.2, 4.6, cam([-0.3, 1.05, TABLE], -20, 6, 5.0, 2.4), cam([-0.25, 1.12, TABLE - 0.1], -8, 5, 3.8, 2.1)),
      act(10.2, 'rival', 'point', { seconds: 1.8 }),
    ] },
  ],
};
const drawer: ScenePlan = {
  light: { light: 0.75, crowd: 0.4 }, shade: { x: 0, z: -2, half: 6.2 },
  things: { table: { is: 'drawerTable', at: [0.3, 0, TABLE], turn: -6, k: 0 }, spot: { is: 'spot', at: [0.3, 0, TABLE + 0.1], k: 0.7 } },
  cast: { hero: { at: [-0.85, TABLE + 0.1], heading: 46, rest: 'stand' }, rival: { at: [1.75, TABLE + 0.1], heading: -70, rest: 'beaten' } },
  beats: [{ rest: 1.6, cues: [
    look(0, 'hero', [0.3, 0.9, TABLE + 0.3]), ride(0, 3.3, cam([0.35, 0.85, TABLE], -18, 8, 4.0, 2.1), cam([0.3, 0.85, TABLE], -6, 8, 3.0, 1.8)),
    ride(3.3, 7.6, cam([0.3, 0.92, TABLE + 0.35], -20, 16, 1.6, 0.95), cam([0.29, 1.05, TABLE + 0.42], -5, 12, 0.64, 0.43)), thing(3.9, 'table', { k: 1 }, 1.6), sound(3.9, 'whiffLight', 0.6), sound(5, 'uiConfirm', 0.6),
  ] }],
};

// ------------------------------------------------------------------ 3: forty cameras and nobody who speaks
const flashes = (from: number, to: number, x: number, z: number): Moment[] => [air(from, 'flashes', x, z, to - from, 1), ...Array.from({ length: Math.floor((to - from) / 1.3) }, (_, i): Moment[] => [{ at: from + 0.5 + i * 1.3 + (i % 3) * 0.2, do: 'flash', power: 0.22 + (i % 2) * 0.14 }, sound(from + 0.5 + i * 1.3 + (i % 3) * 0.2, 'cameraFlash', 0.45, i % 2 ? 0.5 : -0.5)]).flat()];
const PILE: V3 = [1.35, 0, -2.3];
const noQuestions: ScenePlan = {
  light: { light: 0.56 }, shade: { x: 0, z: -2, half: 6.2 },
  things: { door: { is: 'door', at: [5.4, 0, -2.9], k: 0 }, studies: { is: 'studies', at: [0, 0.03, -0.03], turn: 64, hold: { who: 'rival', hand: 'both' }, shown: false } },
  cast: { hero: { at: [-5, -1.4], heading: 90, hidden: true }, rival: { at: [5.6, -2.9], heading: -90, rest: 'carry', hidden: true } },
  beats: [
    { rest: 0.9, cues: [
      ride(0, 3.3, cam([5.6, 1.5, -5], -34, 3, 7.4, 3.4), cam([4.2, 1.5, -5.8], -20, 3, 7.0, 3.2)), ...flashes(0.2, 3.2, 5.6, -1), light(3.3, { light: 0.7 }, true),
      ride(3.3, 3.0, cam([0, 1.3, -8.4], -14, 5, 8.6, 3.6), cam([0, 1.25, -8.5], 0, 4, 4.2, 2.2)),
      light(6.3, { light: 0.52 }, true), ride(6.3, 6.4, cam([-6.4, 1.5, -5.4], 40, 3, 8, 3.6), cam([-5.0, 1.5, -5.8], 22, 3, 6.8, 3.1)), ...flashes(6.6, 12, -5.6, -1.4),
    ] },
    { rest: 3, cues: [
      light(0, { light: 0.4 }), thing(0.5, 'door', { k: 1 }, 1.0), sound(0.5, 'whoosh', 0.5), ride(0, 3.3, cam([2.6, 0.7, -2.9], -20, 12, 7.4, 3.4), cam([3.0, 0.9, -2.9], -12, 9, 6.2, 3.0)),
      show(1.5, 'rival'), thing(1.5, 'studies', { shown: true }), walk(1.5, 'rival', [[1.75, -2.55]], -78, { arms: 'carry', pace: 0.9 }), look(1.5, 'rival', [0, 1.2, -2]),
      ride(3.3, 3.2, cam([0, -0.35, 0], -34, 3, 2.6, 2.7, { of: 'rival' }), cam([0, -0.25, 0], -20, 3, 2.3, 2.5, { of: 'rival' })),
      light(6.5, { light: 0.75 }), still(6.5, cam([PILE[0], 0.5, PILE[2]], -16, 9, 2.6, 1.5)), thing(6.5, 'studies', { hold: null, at: [PILE[0], 0.5, PILE[2]], turn: -12 }), rest(6.5, 'rival', 'stand'), thing(6.62, 'studies', { at: PILE }, 0.24, 'fall'),
      sound(6.84, 'hitHeavy', 0.7), shake(6.84, 0.7), air(6.84, 'dust', PILE[0], PILE[2] + 0.2), air(6.9, 'papers', PILE[0], PILE[2]),
      rest(7.4, 'rival', 'fold'), look(7.4, 'rival', 'hero'), walk(6.8, 'hero', [[-1.15, -1.7]], 70), thing(8.4, 'door', { k: 0.25 }, 1.2),
      ride(8.2, 4.4, cam([0.2, 1.05, -2.1], -18, 6, 5.0, 2.4), cam([0.25, 1.1, -2.1], -6, 5, 3.9, 2.1)),
    ] },
  ],
};
const deliveryNote: ScenePlan = {
  light: { light: 0.8 }, shade: { x: 0, z: -2, half: 6.2 },
  things: { studies: { is: 'studies', at: [0.35, 0, -2.2], turn: -10, k: 0 } },
  cast: { hero: { at: [-0.75, -2.2], heading: 46 }, rival: { at: [1.7, -2.6], heading: -56, rest: 'beaten' } },
  beats: [{ rest: 1.6, cues: [
    look(0, 'hero', [0.35, 0.7, -2.1]), ride(0, 2.4, cam([0.4, 0.95, -2.3], -20, 7, 4.2, 2.2), cam([0.35, 0.9, -2.3], -12, 7, 3.0, 1.9)),
    ride(2.4, 6.8, cam([0.35, 0.68, -2.1], -30, 6, 0.95, 0.62), cam([0.36, 0.6, -2.05], -13, 5, 0.42, 0.3)), thing(3.0, 'studies', { k: 1 }, 1.7), sound(3.0, 'whiffLight', 0.5),
  ] }],
};

// ------------------------------------------------------------------ 4: something from the south
const LORRY: V3 = [-1.4, 0, -6.4];
const delivery: ScenePlan = {
  light: { light: 1 }, shade: { x: 0, z: -4, half: 7 },
  things: { lorry: { is: 'lorry', at: LORRY, turn: -8, k: 0 }, pretzel: { is: 'pretzel', at: [-1.9, 0, -3.3], turn: 8 } },
  cast: { hero: { at: [-4.8, -0.6], heading: 90, hidden: true }, rival: { at: [4.6, -6.4], heading: -40, hidden: true } },
  beats: [
    { rest: 0.9, cues: [
      ride(0, 5.4, cam([-4.4, 1.3, -5.2], 34, 2, 6.2, 3.4, { fov: 38 }), cam([0.4, 1.6, -5.2], 10, 3, 9.2, 4.4, { fov: 38 })),
      ride(5.4, 4.6, cam([-1.9, 0.98, -3.3], -26, 8, 2.2, 1.3), cam([-1.9, 1.06, -3.3], 8, 6, 1.1, 0.7)),
    ] },
    { rest: 2.8, cues: [
      show(0, 'rival'), walk(0, 'rival', [[3.4, -4.4], [1.35, -2.7]], -46), look(0, 'rival', 'camera'), ride(0, 4.9, cam([2.6, 1.1, -4.4], -8, 4, 4.8, 2.6), cam([1.7, 1.15, -3.4], 6, 4, 3.4, 2.2)),
      ride(4.9, 2.8, cam([0, -0.06, 0], 10, 2, 1.25, 0.85, { of: 'rival' }), cam([0, -0.04, 0], 2, 2, 1.0, 0.7, { of: 'rival' })), smile(4.9, 'rival', 0.8), act(5.3, 'rival', 'laugh', { seconds: 2.6 }),
      walk(5.6, 'hero', [[-1.05, -2.1]], 70), look(7.8, 'rival', 'hero'), ride(7.7, 4.6, cam([0.1, 1.1, -2.6], -18, 5, 5.2, 2.6), cam([0.1, 1.15, -2.6], -6, 4, 4.0, 2.3)), act(8.9, 'rival', 'strong', { seconds: 2.4 }),
    ] },
  ],
};
const benches: ScenePlan = {
  light: { light: 1 }, shade: { x: 0, z: -4, half: 7 },
  things: { lorry: { is: 'lorry', at: LORRY, turn: 0, k: 0 }, bench: { is: 'scratchedBench', at: [-0.1, 0, -2.6], turn: 7, shown: false } },
  cast: { hero: { at: [-1.6, -3.0], heading: 160 }, rival: { at: [1.9, -3.2], heading: -40, rest: 'beaten' } },
  beats: [{ rest: 1.6, cues: [
    look(0, 'hero', [-1.4, 1.8, -6]), ride(0, 4.7, cam([0, 1.25, -4.4], -12, 4, 7.4, 3.3, { fov: 36 }), cam([-0.8, 1.5, -5], 0, 4, 5.4, 2.8, { fov: 36 })), thing(0.5, 'lorry', { k: 1 }, 2.4), sound(0.5, 'whoosh', 0.7), sound(2.8, 'hitMetal', 0.35),
    thing(4.7, 'bench', { shown: true }), ride(4.7, 6, cam([-0.1, 0.45, -2.6], -30, 22, 2.4, 1.3), cam([-0.1, 0.47, -2.6], 4, 38, 0.72, 0.42)),
  ] }],
};

// ------------------------------------------------------------------ 5: a party at the gate
const PODIUM: V3 = [0.9, 0, -3.6];
const party: ScenePlan = {
  light: { light: 1, crowd: 1 }, shade: { x: 0, z: -2, half: 6.4 },
  things: { dummy: { is: 'dummy', at: PODIUM, turn: -6, k: 0, shown: false }, floods: { is: 'floods', at: PODIUM, turn: -6, k: 0, shown: false } },
  cast: { hero: { at: [-4.8, -0.4], heading: 90, hidden: true }, rival: { at: [1.25, -1.75], heading: -16, rest: 'fold', hidden: true } },
  beats: [
    { rest: 0.9, cues: [
      { at: 0, do: 'crowd', k: 1 }, sound(0.2, 'cheer', 0.7), ride(0, 6, cam([-4, 1.2, -8], 30, 6, 8, 3.4, { fov: 40 }), cam([0, 5.2, -14], 6, -3, 17, 9, { fov: 44 })), air(0.3, 'show', -2, -5, 5.5),
      ride(6, 4, cam([3.4, 1.35, -7.4], -26, 5, 5.2, 2.6), cam([1.6, 1.35, -7.4], -12, 4, 4.6, 2.3)), { at: 5.6, do: 'crowd', k: 1 }, sound(5.8, 'cheer', 0.6), air(6, 'stars', 2.4, -5.6),
    ] },
    { rest: 2.8, cues: [
      light(0, { light: 0.55 }), thing(0, 'dummy', { shown: true }), thing(0.3, 'floods', { k: 1, shown: true }, 0.5), sound(0.3, 'tick', 0.8), ride(0, 6.9, cam([PODIUM[0], 0.85, PODIUM[2]], -34, 7, 5.4, 2.7), cam([PODIUM[0], 0.85, PODIUM[2]], 14, 7, 4.2, 2.3)),
      show(6.9, 'rival'), look(6.9, 'rival', 'camera'), ride(6.9, 2.8, cam([1.2, 1.2, -1.9], 16, 3, 2.6, 1.7), cam([1.2, 1.3, -1.9], 6, 3, 2.0, 1.3)), walk(6.4, 'hero', [[-1.15, -1.2]], 66),
      look(9.7, 'rival', 'hero'), ride(9.7, 4, cam([0.1, 1.05, -1.9], -18, 6, 5.0, 2.5), cam([0.1, 1.1, -1.9], -7, 5, 3.9, 2.2)), act(10.4, 'rival', 'taunt', { seconds: 2.6 }),
    ] },
  ],
};
const cardboard: ScenePlan = {
  light: { light: 0.9, crowd: 0.5 }, shade: { x: 0, z: -2, half: 6.4 },
  things: { dummy: { is: 'dummy', at: [0.5, 0, -3.9], k: 0 }, floods: { is: 'floods', at: [0.5, 0, -3.9], k: 0.5 } },
  cast: { hero: { at: [-1.75, -2.6], heading: 40 }, rival: { at: [2.4, -1.7], heading: -60, rest: 'beaten' } },
  beats: [{ rest: 1.8, cues: [
    look(0, 'hero', [0.5, 0.8, -3]), ride(0, 3.1, cam([0.4, 0.9, -3], -14, 7, 5.4, 2.6), cam([0.4, 0.75, -2.8], -6, 9, 4.2, 2.2)),
    thing(0.9, 'dummy', { k: 1 }, 0.62, 'fall'), sound(1.5, 'hitHeavy', 0.55), shake(1.5, 0.6), air(1.5, 'dust', 0.5, -2.4), sound(1.7, 'ooh', 0.5),
    ride(3.1, 7.6, cam([0.5, 0.1, -2.35], -12, 52, 2.0, 1.3), cam([0.5, 0.05, -2.32], 0, 66, 1.0, 0.66)),
  ] }],
};

// ------------------------------------------------------------------ 6: responsibilities in the wind
const thunder = (at: number, power = 0.7): Moment[] => [{ at, do: 'flash', power }, { at: at + 0.16, do: 'flash', power: power * 0.6 }, sound(at + 0.25, 'thunder', 0.8), shake(at + 0.3, 0.35)];
const headwind: ScenePlan = {
  light: { light: 0.7, tint: '#8fa6d8', colour: 0.55, smoke: 0.9 }, shade: { x: 0, z: -2, half: 6.4 },
  things: { storm: { is: 'storm', at: [0, 0, 0], k: 1 }, rod: { is: 'rod', at: [1.95, 0, -2.7], k: 0.35, shown: false } },
  cast: { hero: { at: [-4.8, -0.6], heading: 90, hidden: true }, rival: { at: [1.2, -2.5], heading: -10, rest: 'hips', hidden: true } },
  beats: [
    { rest: 0.9, cues: [
      ...thunder(0.7, 0.9), ride(0, 3, cam([0, 3.4, -12], -10, -2, 17, 8, { fov: 44 }), cam([0, 2.6, -9], -4, 0, 13, 6.4, { fov: 44 })), ride(3, 6.8, cam([-1.4, 1.9, -3.2], 16, 3, 7.4, 3.6, { fov: 36 }), cam([1.2, 1.9, -3.2], -8, 2, 6.2, 3.1, { fov: 36 })),
      air(0, 'papers', -4, -2, 9.5, 1), sound(3.2, 'whoosh', 0.5, -0.4), ...thunder(6.4, 0.6), sound(7.6, 'whoosh', 0.5, 0.4),
    ] },
    { rest: 2.8, cues: [
      thing(0, 'rod', { shown: true }), show(0, 'rival'), look(0, 'rival', 'camera'), ride(0, 4.4, cam([1.5, 1.15, -2.6], -26, 4, 4.4, 2.6), cam([1.6, 1.2, -2.6], -8, 4, 3.2, 2.5)), air(0, 'papers', -4, -2.6, 12, 0.5),
      look(4.4, 'rival', [2.2, 2.2, -2.6]), ride(4.4, 3, cam([1.95, 1.55, -2.7], 16, 0, 2.2, 1.7, { up: { wide: 1.75 } }), cam([2.05, 1.95, -2.7], 4, 0, 1.5, 1.0, { up: { at: [2.32, 1.9, -2.7], wide: 1.32 } })), thing(4.9, 'rod', { k: 1 }, 1.5, 'out'), sound(6.3, 'uiConfirm', 0.7), ...thunder(6.9, 0.5),
      walk(4.6, 'hero', [[-1.1, -1.9]], 70), look(7.6, 'rival', 'hero'), ride(7.4, 4.6, cam([0.4, 1.15, -2.5], -20, 5, 5.0, 2.6), cam([0.35, 1.2, -2.5], -7, 4, 4.0, 2.4)), act(8.8, 'rival', 'strong', { seconds: 2.4 }),
    ] },
  ],
};
const lamp: ScenePlan = {
  light: { light: 0.5, tint: '#7f93d8', colour: 0.6, smoke: 0.6, beams: 0 }, shade: { x: 0, z: -2, half: 6.4 },
  things: { attic: { is: 'attic', at: [3.4, 32.4, -114], k: 0 } },
  cast: { hero: { at: [-0.7, -2.2], heading: 150 }, rival: { at: [1.6, -2.6], heading: -60, rest: 'beaten' } },
  beats: [{ rest: 2.4, cues: [
    look(0, 'hero', [0, 20, -40]), ride(0, 2.8, cam([0.2, 1.0, -2.4], -16, 5, 4.6, 2.3), cam([0, 1.3, -2.6], -6, 0, 4.2, 2.4)),
    { at: 2.8, do: 'camera', shot: cam([0, 32, -118], -6, 2, 34, 20, { fov: 38 }), cut: false, firm: 1.25 }, thing(3.4, 'attic', { k: 1 }, 1.4), sound(3.4, 'tick', 0.6), ...thunder(1.2, 0.4),
  ] }],
};

// ------------------------------------------------------------------ 7: there it stands
const repaired: ScenePlan = {
  without: ['lectern', 'papers'], light: { light: 0.12, tint: '#9db4ff', colour: 0.4 }, shade: { x: 0, z: -4.6, half: 6.2 },
  things: { oak: { is: 'lectern', at: [0, 0, PLACE] }, bolts: { is: 'bolts4', at: [0, 0, PLACE] }, cone: { is: 'spot', at: [0, 0, PLACE], k: 0 }, tools: { is: 'tools', at: [1.15, 0, PLACE + 0.55], turn: -16, k: 0 } },
  cast: { hero: { at: [-5, -2.8], heading: 90, hidden: true }, rival: { at: [1.0, -4.6], heading: -14, rest: 'raute', hidden: true } },
  beats: [
    { rest: 0.9, cues: [
      thing(0.3, 'cone', { k: 1 }, 1.2), sound(0.3, 'buff', 0.5), ride(0, 5, cam([0, 0.75, PLACE], -40, 12, 4.4, 2.4), cam([0, 0.72, PLACE], -6, 9, 2.9, 1.8)),
      ride(5, 4.4, cam([0, 0.1, PLACE + 0.4], -34, 18, 1.4, 0.6), cam([0.1, 0.08, PLACE + 0.4], 20, 16, 1.1, 0.5)),
    ] },
    { rest: 0.9, cues: [
      ride(0, 5, cam([1.0, 0.6, PLACE + 0.5], -34, 12, 3.0, 1.7), cam([1.15, 0.6, PLACE + 0.55], -10, 18, 1.4, 0.9)), thing(0, 'cone', { at: [0.7, 0, PLACE + 0.4] }, 2.4),
      ride(5, 9.6, cam([1.28, 0.58, PLACE + 0.6], -26, 40, 0.74, 0.5), cam([1.29, 0.55, PLACE + 0.6], -17, 55, 0.4, 0.32)), thing(11.2, 'tools', { k: 1 }, 0.5), sound(11.2, 'uiConfirm', 0.6),
    ] },
    { rest: 2.8, cues: [
      light(0, { light: 0.95, colour: 0.1 }), sound(0, 'tick', 0.6), thing(0, 'cone', { k: 0 }, 1), show(0, 'rival'), look(0, 'rival', 'camera'), ride(0, 4.2, cam([0.6, 1.05, -5.0], 16, 5, 4.0, 2.2), cam([0.8, 1.15, -4.8], 6, 4, 2.6, 1.7)),
      walk(2.0, 'hero', [[-1.05, -4.1]], 66), look(4.2, 'rival', 'hero'), ride(4.2, 6, cam([0, 1.05, -4.9], -20, 6, 5.4, 2.6), cam([0, 1.1, -4.8], -4, 5, 3.9, 2.1)), act(5.2, 'rival', 'shrug'), act(8, 'hero', 'taunt', { seconds: 2.6 }),
    ] },
  ],
};
const session: ScenePlan = {
  without: ['lectern', 'papers'], light: { light: 1.1, tint: '#ffc07a', colour: 0.75 }, shade: { x: 0, z: -3.4, half: 7 },
  things: { oak: { is: 'lectern', at: [0, 0, PLACE] }, bolts: { is: 'bolts4', at: [0, 0, PLACE] }, benches: { is: 'beerBenches', at: [0, 0, -1.2], shown: false } },
  cast: { hero: { at: [-1.15, PLACE + 0.75], heading: 34 }, rival: { at: [1.2, PLACE + 0.75], heading: -30, rest: 'raute' } },
  beats: [
    { rest: 0.8, cues: [look(0, 'hero', [0, 1.1, PLACE]), look(0, 'rival', [0, 1.1, PLACE]), ride(0, 7, cam([0, 0.95, PLACE + 0.3], -22, 7, 5.0, 2.4), cam([0, 0.95, PLACE + 0.3], 8, 6, 3.6, 2.0)), act(4.4, 'rival', 'shrug'), smile(4.4, 'rival', 0.7), look(3.6, 'hero', 'rival')] },
    { rest: 2, cues: [
      sound(0.3, 'gong', 0.5), ride(0, 3.5, cam([0, 1.05, PLACE + 0.4], 8, 5, 3.4, 1.9), cam([0, 1.0, PLACE + 0.6], 0, 6, 3.8, 2.1)), look(0, 'hero', 'camera'), look(0, 'rival', 'camera'),
      thing(3.5, 'benches', { shown: true }), ride(3.5, 7.4, cam([0, 0.8, -3], -14, 9, 5.0, 2.4, { fov: 38 }), cam([0, 1.0, -3.4], 0, 21, 11, 5.4, { fov: 42 })), sound(4, 'ooh', 0.5),
    ] },
  ],
};

// ------------------------------------------------------------------ 8: the rehearsal
const rehearsal: ScenePlan = {
  light: { light: 0.8, crowd: 0.4 }, shade: { x: 0, z: -2, half: 6.2 },
  things: {
    binder: { is: 'binder', at: [0.1, DESK[1], DESK[2] - 0.1], turn: 10, k: 0 }, pult: { is: 'lectern', at: [0, 0, -1.7], shown: false }, cross: { is: 'cross', at: [0.95, 0, -2.2], turn: 20, shown: false },
    one: { is: 'spotBlue', at: [-2.0, 0, -2.9], k: 0 }, two: { is: 'spotRed', at: [0, 0, -3.5], k: 0 }, three: { is: 'spot', at: [2.0, 0, -2.9], k: 0 },
  },
  cast: { hero: { at: [-4.8, -0.8], heading: 90, hidden: true }, rival: { at: [0.95, -2.2], heading: -6, hidden: true } },
  beats: [
    { rest: 1.2, cues: [
      { at: 0, do: 'crowd', k: 0.7 }, ride(0, 6.2, cam([0, 1.9, -5], 34, 14, 14, 6.2, { fov: 40 }), cam([0, 1.5, -5], 10, 8, 8, 4, { fov: 40 })),
      ride(6.2, 7, cam([0.1, 1.24, DESK[2] - 0.1], 34, 8, 1.7, 0.95), cam([0.1, 1.28, DESK[2] - 0.1], 12, 5, 0.72, 0.5)), thing(8.4, 'binder', { k: 1 }, 1.8), sound(8.4, 'whiffLight', 0.5),
    ] },
    { rest: 0.9, cues: [
      light(0, { light: 0.2 }), thing(0, 'pult', { shown: true }), thing(0, 'binder', { shown: false }), ride(0, 7.6, cam([0, 1.0, -2.2], -12, 9, 6.6, 3.0), cam([0, 0.95, -2.0], 6, 7, 5.0, 2.4)),
      ...(['one', 'two', 'three'] as const).flatMap((id, i) => [thing(0.7 + i * 0.75, id, { k: 1 }, 0.25), sound(0.7 + i * 0.75, 'tick', 0.9, i - 1)]),
    ] },
    { rest: 2.8, cues: [
      light(0, { light: 0.75, crowd: 0.8 }), thing(0, 'pult', { shown: false }), thing(0, 'one', { k: 0 }), thing(0, 'three', { k: 0 }), thing(0, 'two', { at: [0.95, 0, -2.2], k: 0.8 }), thing(0, 'cross', { shown: true }),
      show(0, 'rival'), act(0, 'rival', 'salsa', { seconds: 11.4 }), smile(0, 'rival', 0.7), ride(0, 3.7, cam([0.9, 0.95, -2.2], -26, 6, 4.4, 2.4), cam([0.95, 0.95, -2.2], -8, 5, 3.2, 2.1)),
      ride(3.7, 3.4, cam([0.95, 0.2, -2.1], 28, 9, 1.9, 0.9), cam([0.95, 0.2, -2.1], 6, 10, 1.6, 0.8)), ride(7.1, 2.8, cam([0.95, 1.1, -2.2], -14, 3, 2.7, 1.7), cam([0.95, 1.15, -2.2], 4, 3, 2.3, 1.5)), { at: 7, do: 'crowd', k: 1 }, sound(7, 'cheer', 0.5),
      walk(7.4, 'hero', [[-1.15, -1.8]], 68), look(9.8, 'rival', 'hero'), ride(9.9, 7, cam([0, 1.05, -2.1], -20, 6, 5.0, 2.4), cam([0, 1.1, -2.1], -5, 5, 3.9, 2.1)), rest(11, 'rival', 'fold'), act(11.8, 'hero', 'robot', { seconds: 2.6 }),
    ] },
  ],
};
const furniture: ScenePlan = {
  light: { light: 0.9, crowd: 0.8 }, shade: { x: 0, z: -2, half: 6.2 },
  things: { table: { is: 'longTable', at: [13, 0, 0.1], turn: 90, k: 0, shown: false }, spot: { is: 'spot', at: [-0.5, 0, -2.3], k: 0.7 } },
  cast: { hero: { at: [-0.5, -2.2], heading: 8 }, rival: { at: [1.7, -2.7], heading: -50, rest: 'beaten' } },
  beats: [{ rest: 1.6, cues: [
    { at: 0, do: 'crowd', k: 1 }, sound(0.2, 'cheer', 0.7), act(0.3, 'hero', 'bow'), look(0, 'hero', 'camera'), ride(0, 4.3, cam([0.3, 1.0, -2.4], -22, 6, 4.8, 2.4), cam([0.1, 1.0, -2.4], -4, 5, 3.6, 2.1)), air(0.3, 'stars', -0.5, -2.2),
    look(4.3, 'hero', [0, 0.9, 0.1]), thing(4.3, 'table', { at: [9.5, 0, 0.1], shown: true }), thing(4.3, 'table', { at: [-6.5, 0, 0.1] }, 8.2, 'even'), sound(4.5, 'whoosh', 0.5, 0.6), ride(4.3, 8.4, cam([0.2, 1.15, -1.2], -10, 13, 6.4, 3.0, { fov: 36 }), cam([0.1, 1.1, -1.2], 6, 12, 5.4, 2.7, { fov: 36 })),
    act(6.4, 'hero', 'shrug'), sound(9, 'hitHeavy', 0.35, -0.7), shake(9, 0.3), sound(11.4, 'hitHeavy', 0.45, -0.7), shake(11.4, 0.4),
  ] }],
};

// ------------------------------------------------------------------ 9: a very long table
const distance: ScenePlan = {
  light: { light: 1 }, shade: { x: 0, z: -9, half: 7 },
  things: {
    table: { is: 'longTable', at: [0, 0, -6.4], k: 0 }, sign: { is: 'dialling', at: [0, 0.77, -8.6], turn: 4 }, chair: { is: 'chair', at: [0, 0, -13.95] }, mat: { is: 'mat', at: [2.5, 0, -12.6], turn: 6 },
    bicycle: { is: 'bicycle', at: [-1.75, 0, -4.4], turn: 14, shown: false }, bell: { is: 'interpreters', at: [-0.35, 0.77, -4.2], turn: 10, shown: false },
  },
  cast: { hero: { at: [-1.55, 1.2], heading: 180, hidden: true }, rival: { at: [0, -13.86], heading: 0, rest: 'seat' } },
  beats: [
    { rest: 1.2, cues: [ride(0, 8, cam([0, 0.95, -1.2], 12, 9, 2.8, 1.5, { fov: 40 }), cam([0, 0.98, -8.6], 5, 4, 1.4, 0.8, { fov: 34 })), look(0, 'rival', 'camera')] },
    { rest: 1, cues: [
      thing(0, 'sign', { shown: false }), ride(0, 6.5, cam([0.5, 1.0, -12.9], 14, 5, 4.4, 2.0), cam([0.3, 1.05, -13.2], 8, 5, 3.0, 1.6)),
      thing(6.5, 'bicycle', { shown: true }), thing(6.5, 'bell', { shown: true }), sound(6.9, 'uiConfirm', 0.5), ride(6.5, 4.6, cam([-1.2, 0.7, -4.4], -24, 7, 3.4, 1.7), cam([-0.95, 0.75, -4.3], 4, 7, 2.5, 1.4)),
    ] },
    { rest: 2.8, cues: [
      thing(0, 'bicycle', { shown: false }), thing(0, 'bell', { shown: false }), show(0, 'hero'), walk(0, 'hero', [[-1.5, -11.6]], 120, { pace: 1.25 }), look(0, 'hero', 'rival'), look(0, 'rival', 'hero'), ride(0, 7.4, cam([0.4, -0.55, -0.6], -46, 6, 5.0, 2.3, { of: 'hero' }), cam([0.6, -0.5, -0.8], -20, 5, 4.4, 2.2, { of: 'hero' })),
      ride(7.4, 3.2, cam([0, -0.36, 0], 10, 3, 1.3, 0.86, { of: 'rival' }), cam([0, -0.36, 0], 3, 3, 1.0, 0.7, { of: 'rival' })), ride(10.6, 3, cam([-0.6, 1.0, -12.6], 18, 6, 4.4, 2.2), cam([-0.6, 1.0, -12.6], 10, 6, 3.8, 2.0)),
    ] },
  ],
};
const twoRooms: ScenePlan = {
  light: { light: 1 }, shade: { x: 0, z: -4, half: 7 },
  things: {
    table: { is: 'longTable', at: [0, 0, -6.4], k: 0 }, saw: { is: 'saw', at: [0, 0, -6.4] }, one: { is: 'roomOne', at: [-1.5, 0, -4.2], turn: 12, shown: false }, two: { is: 'roomTwo', at: [1.5, 0, -9.4], turn: -8, shown: false },
    letters: { is: 'letters', at: [0, 0, -4.4], k: 0, shown: false },
  },
  cast: { hero: { at: [-1.9, -6.2], heading: 70 }, rival: { at: [2.1, -5.4], heading: -50, rest: 'beaten' } },
  beats: [{ rest: 1.6, cues: [
    look(0, 'hero', [0, 0.9, -6.4]), ride(0, 6.2, cam([0, 0.95, -6.2], -30, 13, 5.6, 2.7), cam([0, 0.95, -6.2], -14, 16, 7.4, 3.4)), air(0, 'dust', 0, -6.2, 2, 0.6), sound(0.6, 'hitMetal', 0.3), sound(1.2, 'hitMetal', 0.3), sound(1.8, 'hitHeavy', 0.6), shake(1.8, 0.4),
    thing(1.8, 'table', { k: 2.6 }, 2.2, 'out'), thing(3.4, 'one', { shown: true }), thing(3.4, 'two', { shown: true }), sound(3.4, 'uiConfirm', 0.5),
    ...['table', 'saw', 'one', 'two'].map((id) => thing(6.2, id, { shown: false })), { at: 6.2, do: 'leave', who: 'rival' } as Moment, { at: 6.2, do: 'leave', who: 'hero' } as Moment, thing(6.2, 'letters', { shown: true }),
    ride(6.2, 9.6, cam([-2.2, 1.6, -4.4], 26, -2, 4.8, 2.6), cam([0, 1.5, -4.4], -8, 2, 8.0, 3.4)), thing(6.6, 'letters', { k: 8 }, 6, 'even'), ...Array.from({ length: 8 }, (_, i): Moment[] => [sound(7.3 + i * 0.75, 'hitMetal', 0.5, (i - 3.5) / 5), shake(7.3 + i * 0.75, 0.28)]).flat(),
  ] }],
};

// ------------------------------------------------------------------ 10: the greatest lectern of the world
const GIANT: V3 = [1.0, 0, -5.0];
const greatest: ScenePlan = {
  light: { light: 1, crowd: 0.6 }, shade: { x: 0, z: -3, half: 7.5 },
  things: {
    giant: { is: 'giant', at: GIANT, turn: -4 }, cart: { is: 'golfCart', at: [2.5, 0, -1.9], turn: -32, shown: false }, gate: { is: 'tollGate', at: [1.0, 0, -1.6], turn: 6, k: 0, shown: false }, prices: { is: 'prices', at: [-3.2, 0, -1.9], turn: 14, shown: false },
    oak: { is: 'lectern', at: [-2.4, 0, -2.9], turn: 12, shown: false },
  },
  cast: { hero: { at: [-5, -0.9], heading: 90, hidden: true }, rival: { at: [0.4, -2.5], heading: -8, hidden: true } },
  beats: [
    { rest: 1.4, cues: [
      ride(0, 4, cam([1.0, 0.7, -3.4], -24, 3, 5.4, 2.0, { fov: 40 }), cam([1.0, 3.2, -4], -10, -6, 6.8, 3.6, { fov: 40 })), { at: 0, do: 'crowd', k: 0.8 }, sound(0.4, 'ooh', 0.6), air(1.5, 'glow', 1, -3, 7),
      ride(4, 6.4, cam([-1.2, 2.0, -5.2], -44, 6, 7.6, 4.2, { fov: 38 }), cam([0.2, 2.1, -5], -14, 5, 9.6, 5.0, { fov: 38 })),
    ] },
    { rest: 1.2, cues: [
      thing(0, 'cart', { shown: true }), thing(0, 'gate', { shown: true }), thing(0, 'prices', { shown: true }), show(0, 'rival'), look(0, 'rival', 'camera'), ride(0, 5.2, cam([1.8, 0.95, -2.1], 22, 6, 4.6, 2.4), cam([1.2, 1.0, -2.2], 4, 5, 4.6, 2.4)), act(1.2, 'rival', 'point', { seconds: 2.4 }),
      ride(5.2, 2.2, cam([-0.6, 0.7, -1.6], -20, 7, 4.8, 2.2), cam([-0.8, 0.7, -1.6], -10, 7, 4.4, 2.0)), thing(5.6, 'gate', { k: 1 }, 1.1), sound(5.6, 'whiffLight', 0.5), ride(7.4, 4.2, cam([-3.2, 1.0, -1.9], 28, 4, 2.4, 1.6), cam([-3.2, 1.15, -1.9], 14, 3, 1.4, 1.0)),
    ] },
    { rest: 3, cues: [
      ...['cart', 'gate', 'prices'].map((id) => thing(0, id, { shown: false })), thing(0, 'oak', { shown: true }), ride(0, 7.2, cam([-2.3, 0.8, -2.9], -20, 5, 2.8, 1.8), cam([-0.4, 1.9, -4], -8, 3, 8.4, 4.4, { fov: 36 })),
      walk(3.6, 'hero', [[-1.35, -1.9]], 66), look(7.2, 'rival', 'hero'), ride(7.2, 6, cam([-0.4, 1.05, -2.2], -20, 5, 4.8, 2.4), cam([-0.4, 1.1, -2.2], -4, 4, 3.6, 2.0)), act(7.6, 'rival', 'argue', { seconds: 2.8 }), act(10.2, 'hero', 'taunt', { seconds: 2.6 }),
    ] },
  ],
};
const dovecote: ScenePlan = {
  light: { light: 1, crowd: 0.5 }, shade: { x: 0, z: -3, half: 7.5 },
  things: { giant: { is: 'giant', at: GIANT, turn: -4 }, birds: { is: 'pigeons', at: GIANT, turn: -4, k: 0 }, oak: { is: 'lectern', at: [0, 0, -2.4], shown: false }, hall: { is: 'plenum', at: [0, 0, -2.4], shown: false }, bolts: { is: 'bolts5', at: [0, 0, -2.4], shown: false }, cone: { is: 'spot', at: [0, 0, -2.4], k: 0 } },
  cast: { hero: { at: [-2.1, -2.2], heading: 120 }, rival: { at: [2.3, -1.9], heading: -40, rest: 'beaten' } },
  beats: [
    { rest: 1, cues: [
      look(0, 'hero', [1, 4, -4]), look(0, 'rival', [1, 4, -4]), ride(0, 4.8, cam([0.6, 2.1, -3.6], -18, 3, 8.4, 4.6, { fov: 38 }), cam([0.8, 2.3, -3.8], -6, 3, 7.0, 4.2, { fov: 38 })), thing(0.2, 'birds', { k: 1 }, 5.4, 'even'), sound(1, 'whiffLight', 0.3), sound(1.9, 'whiffLight', 0.3), sound(2.8, 'whiffLight', 0.3),
      ride(4.8, 5.4, cam([1.0, 4.15, -3.8], -26, 10, 3.4, 1.5), cam([1.1, 4.15, -3.8], -4, 9, 2.6, 1.2)), sound(5, 'cheer', 0.4),
    ] },
    { rest: 3, cues: [
      light(0, { light: 0.1, tint: '#7d9cff', colour: 0.6, crowd: 0 }, true), { at: 0, do: 'leave', who: 'hero' }, { at: 0, do: 'leave', who: 'rival' }, thing(0, 'giant', { shown: false }), thing(0, 'birds', { shown: false }), thing(0, 'oak', { shown: true }), thing(0, 'hall', { shown: true }), thing(0, 'bolts', { shown: true }),
      thing(0.2, 'cone', { k: 1 }, 1), sound(0.2, 'gong', 0.5), ride(0, 6.2, cam([0, 0.75, -2.4], 34, 22, 3.6, 2.0), cam([0, 0.7, -2.4], 6, 24, 2.8, 1.7)),
      ride(6.2, 4.2, cam([0, 0.06, -2.0], -24, 24, 1.3, 0.6), cam([0, 0.05, -2.0], 4, 28, 1.0, 0.46)), ride(10.4, 5, cam([0, 0.6, -2.4], 6, 20, 2.8, 1.7), cam([0, 0.8, -2.4], 0, 20, 5.4, 3.0)), { at: 12.6, do: 'fade', to: 0.55, for: 2.6 },
    ] },
  ],
};

export const SCENES: readonly ChapterScenes[] = [
  { before: missing, after: screwsFound }, { before: onAir, after: drawer }, { before: noQuestions, after: deliveryNote }, { before: delivery, after: benches }, { before: party, after: cardboard },
  { before: headwind, after: lamp }, { before: repaired, after: session }, { before: rehearsal, after: furniture }, { before: distance, after: twoRooms }, { before: greatest, after: dovecote },
];
