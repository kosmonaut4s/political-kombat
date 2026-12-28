import type { Beat, Moment, Placing, Role, ScenePlan, Shot, V3 } from '@/game/cinematic/Cutscene';
import type { ArenaId } from '@/game/arenas/types';
import type { ThingId } from '@/game/cinematic/things';
import type { Run } from '@/store/run';
import { ARCADE_STAGES } from './arcade';
import { isChampion, opponentOf } from './tournament';

/**
 * Short films of the longer modes: how they begin, who is waiting at the end of an election campaign, and how they end. The hero is whoever the
 * player has chosen, so the gestures are those of the figure. As in the story only the narrator says anything.
 */
export type Line = readonly [text: string, values?: Record<string, string | number>];
export interface ModeFilm {
  /** which moment of which run it is: every one is shown once */
  event: string;
  title: string;
  arena: ArenaId;
  plan: ScenePlan;
  /** the narrator, a paragraph for each beat; the last beat only closes the curtain */
  text: readonly Line[];
  rival?: string;
}

const cam = (at: V3, yaw: number, pitch: number, wide: number, high: number, more: Partial<Shot> = {}): Shot => ({ at, yaw, pitch, wide, high, fov: 30, ...more });
const ride = (at: number, seconds: number, shot: Shot, to: Shot): Moment => ({ at, do: 'camera', shot, to, for: seconds });
const thing = (at: number, id: string, to: Placing, seconds?: number, how?: 'out'): Moment => ({ at, do: 'thing', id, to, for: seconds, how });
const walk = (at: number, who: Role, to: readonly [number, number], heading: number): Moment => ({ at, do: 'walk', who, path: [to], heading });
const act = (at: number, who: Role, id: string, seconds?: number): Moment => ({ at, do: 'act', who, id, seconds });
const look = (at: number, who: Role, to: Role | 'camera' | V3): Moment => ({ at, do: 'look', who, to });
const smile = (at: number, who: Role, k: number): Moment => ({ at, do: 'face', who, mood: { smile: k, angry: 0 } });
const sound = (at: number, id: Extract<Moment, { do: 'sound' }>['id'], gain = 1, pan = 0): Moment => ({ at, do: 'sound', id, gain, pan });
const CURTAIN: Beat = { say: 0, rest: 0, cues: [{ at: 0, do: 'fade', to: 1, for: 0.5 }] };

// ------------------------------------------------------------------ election campaign: the applause comes from a tape
const START: V3 = [0, 0, -5];
const campaign: ScenePlan = {
  shade: { x: 0, z: -4, half: 6.4 },
  things: { benches: { is: 'beerBenches', at: [0, 0, -1], shown: false } },
  cast: { hero: { at: [START[0], START[2]], heading: 0 } },
  beats: [
    { rest: 0.4, cues: [
      ride(0, 6, cam([0, -0.42, 0], 24, -1, 2.6, 1.8, { of: 'hero' }), cam([0, -0.24, 0], 6, 2, 1.9, 1.3, { of: 'hero' })), look(0, 'hero', 'camera'), smile(0, 'hero', 0.6),
      act(0.5, 'hero', 'present', 4.6), sound(0.3, 'cheer', 0.8), sound(3.2, 'cheer', 0.7), { at: 0.9, do: 'air', air: 'stars', x: START[0], z: START[2] },
    ] },
    { rest: 1.4, cues: [
      thing(0, 'benches', { shown: true }), ride(0, 7, cam([0, 0.8, -3.2], -18, 9, 6.6, 3.2, { fov: 36, up: { wide: 3.8 } }), cam([0, 0.9, -2.8], -5, 14, 9.6, 4.4, { fov: 40, up: { wide: 4.8 } })),
      sound(1.4, 'tick', 0.9), look(1.6, 'hero', [0.6, 0.5, -1.4]), smile(1.6, 'hero', 0), act(3.4, 'hero', 'shrug'),
    ] },
  ],
};

// ------------------------------------------------------------------ election campaign: three heavyweights have sent their luggage ahead
interface Luggage { say: string; things: Readonly<Record<string, Placing & { is: ThingId; at: V3 }>>; /** from the middle of its light */ from: Shot; to: Shot }
const LUGGAGE: Readonly<Record<string, Luggage>> = {
  zelensky: { say: 'Eine Bühnenmarke mit eigenem Licht.', things: { cross: { is: 'cross', at: [0, 0, 0.2], turn: 14 }, floods: { is: 'floods', at: [0, 0, 0.1], size: 0.42, k: 1 } }, from: cam([0, 0.2, 0.1], -26, 22, 3, 1.5), to: cam([0, 0.12, 0.1], -10, 32, 2.2, 1.2) },
  putin: { say: 'Ein Stuhl mit eigener Vorwahl.', things: { mat: { is: 'mat', at: [0, 0, 0] }, chair: { is: 'chair', at: [0, 0.04, -0.2], turn: 8 }, sign: { is: 'dialling', at: [-0.62, 0.04, 0.55], turn: 10 } }, from: cam([0, 0.76, 0], 24, 6, 3.2, 2), to: cam([-0.14, 0.76, 0.1], 6, 6, 2.5, 1.7) },
  trump: { say: 'Ein Golfwagen auf zwei Parkplätzen.', things: { cart: { is: 'golfCart', at: [0, 0, 0], turn: -28 } }, from: cam([0, 0.95, 0], -30, 5, 4.8, 2.7), to: cam([0.1, 0.98, 0], -8, 6, 4, 2.35) },
  merkel: { say: 'Eine Thermoskanne und viel Geduld.', things: { tools: { is: 'tools', at: [0, 0, 0], turn: -10, k: 1 } }, from: cam([0, 0.45, 0], 26, 14, 2.4, 1.3), to: cam([-0.1, 0.6, 0], 4, 16, 1.3, 0.8) },
  merz: { say: 'Ein Zollstock für die große Linie.', things: { rod: { is: 'rod', at: [-0.15, 0, 0], k: 1 } }, from: cam([0.05, 0.8, 0], 20, 2, 2.6, 1.9), to: cam([0.2, 1.75, 0], 4, 2, 1.8, 1.4) },
  scholz: { say: 'Ein Ordner, beschriftet mit „Später“.', things: { chair: { is: 'chair', at: [0, 0, -0.1], turn: -8 }, binder: { is: 'binder', at: [0, 0.47, 0], turn: 2, k: 0 } }, from: cam([0, 0.7, 0], -24, 8, 2.6, 1.7), to: cam([0, 0.66, 0], -4, 10, 1.1, 0.75) },
  soeder: { say: 'Eine Brezel mit Regierungsanspruch.', things: { pretzel: { is: 'pretzel', at: [0, 0, 0], turn: 6 } }, from: cam([0, 0.75, 0], 26, 7, 2.6, 1.7), to: cam([0, 1.02, 0], 6, 5, 1.3, 0.85) },
};
const PLACES = [-2.75, 0, 2.75] as const, BACK = -4.2, CONES = ['spotBlue', 'spot', 'spotRed'] as const;
const beside = (s: Shot, x: number): Shot => ({ ...s, at: [s.at[0] + x, s.at[1], s.at[2] + BACK] });
const summit = (bosses: readonly string[]): ScenePlan => ({
  light: { light: 0.42, crowd: 0.3 }, shade: { x: 0, z: -3, half: 6.4 },
  things: Object.fromEntries(bosses.flatMap((id, i) => [
    [`cone${i}`, { is: CONES[i], at: [PLACES[i], 0, BACK], k: 0 }],
    ...Object.entries(LUGGAGE[id].things).map(([n, t]) => [`${n}${i}`, { ...t, at: [t.at[0] + PLACES[i], t.at[1], t.at[2] + BACK] }]),
  ])),
  cast: { hero: { at: [-4.2, -0.9], heading: 90, hidden: true }, rival: { at: [1.1, -1.5], heading: -14, hidden: true } },
  beats: [
    { say: 0.4, rest: 0.2, cues: [
      ride(0, 4.6, cam([0, 1.3, BACK], -20, 8, 10.5, 4.4, { fov: 38 }), cam([0, 1.1, BACK], -4, 9, 8, 3.4, { fov: 38 })),
      ...bosses.flatMap((_, i) => [thing(0.5 + i * 0.8, `cone${i}`, { k: 1 }, 0.25), sound(0.5 + i * 0.8, 'tick', 0.9, i - 1)]),
    ] },
    ...bosses.map((id, i): Beat => ({ say: 0.1, rest: 0.15, cues: [ride(0, 3.4, beside(LUGGAGE[id].from, PLACES[i]), beside(LUGGAGE[id].to, PLACES[i])), sound(0, 'whiffLight', 0.4, i - 1)] })),
    { say: 0.2, rest: 0.8, cues: [
      { at: 0, do: 'light', weather: { light: 0.9, crowd: 0.9 } }, { at: 0, do: 'crowd', k: 1 }, sound(0.1, 'cheer', 0.6), { at: 0, do: 'stand', who: 'rival' }, look(0, 'rival', 'camera'), walk(0, 'hero', [-1.15, -1.5], 74),
      ride(0, 1.7, cam([0, -0.1, 0], 12, 2, 1.7, 1.15, { of: 'rival' }), cam([0, -0.06, 0], 5, 2, 1.4, 0.95, { of: 'rival' })), look(1.6, 'rival', 'hero'), { at: 1.6, do: 'turn', who: 'rival', heading: -60 },
      ride(1.7, 2.6, cam([0, 1.02, -1.7], -18, 6, 5.2, 2.5), cam([0, 1.08, -1.7], -6, 5, 4, 2.2)), act(2.1, 'rival', 'taunt', 2.4),
    ] },
  ],
});

// ------------------------------------------------------------------ election campaign: election night, and the morning after
const LIST: V3 = [0.7, 0, -4.35];
const elected: ScenePlan = {
  shade: { x: 0, z: -4, half: 6.4 },
  things: { benches: { is: 'beerBenches', at: [0, 0, -1] }, list: { is: 'tools', at: LIST, turn: -16, k: 0, shown: false } },
  cast: { hero: { at: [START[0], START[2]], heading: 0 } },
  beats: [
    { rest: 0.6, cues: [
      ride(0, 3, cam([0, 1, -3.4], 16, 10, 7.4, 3.6, { fov: 36, up: { wide: 4.2 } }), cam([0, 1.1, -4.2], 6, 7, 5, 2.6, { fov: 34, up: { wide: 3 } })), look(0, 'hero', 'camera'), smile(0, 'hero', 0.8), act(0.4, 'hero', 'present', 4.8),
      sound(0.1, 'gong', 0.6), sound(0.4, 'cheer', 1), sound(3, 'cheer', 0.8), ...[-1.1, 1.1].map((x): Moment => ({ at: 0.2, do: 'air', air: 'show', x, z: -4.3, for: 5.4, k: 2.4 })), { at: 0.4, do: 'air', air: 'stars', x: 0, z: -4.8 }, { at: 3, do: 'air', air: 'coins', x: 0, z: -4.8 },
      ride(3, 3, cam([0, -0.36, 0], -16, -1, 2.3, 1.6, { of: 'hero' }), cam([0, -0.2, 0], -4, 1, 1.8, 1.25, { of: 'hero' })), { at: 6, do: 'fade', to: 1, for: 0.4 },
    ] },
    { rest: 1.1, cues: [
      { at: 0, do: 'fade', to: 0, for: 0.7 },
      { at: 0, do: 'light', weather: { light: 0.5, tint: '#8fabff', colour: 1 }, snap: true }, thing(0, 'benches', { shown: false }), thing(0, 'list', { shown: true }),
      { at: 0, do: 'stand', who: 'hero', on: [-0.2, -4.75], heading: 52, rest: 'inspect' }, look(0, 'hero', [0.85, 0.6, -4.3]), smile(0, 'hero', 0),
      ride(0, 3.2, cam([0.2, 0.95, -4.5], -24, 8, 3.8, 2.2), cam([0.25, 0.95, -4.5], -12, 9, 3, 1.95)),
      ride(3.2, 3.6, cam([LIST[0] + 0.13, 0.58, LIST[2] + 0.05], -26, 40, 0.78, 0.52), cam([LIST[0] + 0.14, 0.55, LIST[2] + 0.05], -17, 55, 0.44, 0.34)),
      { at: 6.8, do: 'rest', who: 'hero', id: 'own' }, look(6.8, 'hero', 'camera'), ride(6.8, 3.2, cam([0.25, 0.98, -4.6], 14, 5, 3.2, 1.95), cam([0.15, 1.05, -4.6], 6, 4, 2.6, 1.75)), act(7.3, 'hero', 'shrug'),
    ] },
  ],
};

// ------------------------------------------------------------------ party convention
const DESK: V3 = [0, 0, -2.9];
/** The press takes pictures, twice in three seconds at most. */
const press = (...at: number[]): Moment[] => at.flatMap((t, i) => [{ at: t, do: 'flash', power: 0.26 }, sound(t, 'cameraFlash', 0.45, i % 2 ? 0.5 : -0.5)]);
const convention: ScenePlan = {
  light: { light: 0.4 }, shade: { x: 0, z: -2, half: 6.2 },
  things: { desk: { is: 'lectern', at: DESK }, cone: { is: 'spot', at: DESK, k: 0 } },
  cast: { hero: { at: [-4.6, -1.6], heading: 90, hidden: true }, rival: { at: [4.6, -1.6], heading: -90, hidden: true } },
  beats: [
    { rest: 0.3, cues: [
      thing(0.4, 'cone', { k: 1 }, 0.6), sound(0.4, 'tick', 0.8), ride(0, 4.2, cam([0, 0.95, DESK[2]], -38, 6, 4.4, 2.5), cam([0, 0.85, DESK[2]], -6, 5, 2.8, 1.8)),
      { at: 4.2, do: 'light', weather: { light: 0.8 } }, walk(3.4, 'hero', [-1.25, -2.3], 62), walk(3.4, 'rival', [1.25, -2.3], -62), ride(4.2, 3.4, cam([0, 1, -2.4], 14, 8, 7, 3.2), cam([0, 1.02, -2.5], 4, 6, 5, 2.5)), ...press(5, 6.6),
    ] },
    { say: 0.4, rest: 1.2, cues: [
      ride(0, 1.9, cam([0, -0.1, 0], -12, 2, 1.7, 1.15, { of: 'rival' }), cam([0, -0.06, 0], -4, 2, 1.4, 0.95, { of: 'rival' })), look(0, 'rival', 'camera'), look(1.7, 'rival', 'hero'),
      ride(1.9, 2.9, cam([0, 1.05, -2.5], -16, 5, 4.6, 2.3), cam([0, 1.08, -2.5], -5, 4, 3.8, 2.1)), act(2, 'hero', 'taunt', 2.6), { at: 2, do: 'rest', who: 'rival', id: 'fold' }, ...press(2.4),
    ] },
  ],
};
const acclaimed: ScenePlan = {
  light: { light: 0.9 }, shade: { x: 0, z: -2, half: 6.2 },
  things: { desk: { is: 'lectern', at: DESK }, cone: { is: 'spot', at: [-0.95, 0, -2.2], k: 0.8 } },
  cast: { hero: { at: [-0.95, -2.1], heading: 6 }, rival: { at: [1.7, -2.6], heading: -24, rest: 'fold' } },
  beats: [
    { rest: 0.7, cues: [
      ride(0, 5, cam([-0.3, 1.05, -2.4], 22, 3, 5.2, 2.6), cam([-0.8, 1.15, -2.3], 8, 3, 3, 1.9)), look(0, 'hero', 'camera'), smile(0, 'hero', 0.8), act(0.5, 'hero', 'present', 4.2),
      sound(0.1, 'gong', 0.6), sound(0.5, 'cheer', 0.9), { at: 0.5, do: 'air', air: 'papers', x: -0.9, z: -2.1 }, { at: 0.6, do: 'air', air: 'papers', x: -0.6, z: -2, for: 4.4 }, ...press(1, 2.6),
    ] },
    { say: 0.4, rest: 1.5, cues: [
      ride(0, 4, cam([0.3, 1.05, -2.4], -18, 5, 4.8, 2.4), cam([0.3, 1.08, -2.4], -8, 5, 4.2, 2.2)), look(0, 'hero', 'rival'), look(0, 'rival', [0.4, 0.2, -1.4]), { at: 0, do: 'air', air: 'papers', x: 0, z: -1.9, for: 7, k: 1 },
      ride(4, 3.6, cam([0.3, 1.08, -2.4], -8, 5, 4.2, 2.2), cam([0, 1.4, -3.2], 0, 6, 7.6, 3.6)), sound(4.1, 'gong', 0.7), sound(4.4, 'cheer', 1), look(4, 'hero', 'camera'), act(4.2, 'hero', 'cheer', 3), look(4, 'rival', 'camera'), act(4.7, 'rival', 'shrug'),
      { at: 4.1, do: 'air', air: 'papers', x: -0.9, z: -2 }, { at: 4.1, do: 'air', air: 'papers', x: 0.6, z: -2 }, ...press(4.6, 6),
    ] },
  ],
};

// ------------------------------------------------------------------ marathon session: whoever is left turns off the light
const lightsOut: ScenePlan = {
  light: { light: 0.6, tint: '#9db4ff', colour: 0.4, crowd: 0 }, shade: { x: 0, z: -3, half: 6.2 },
  things: { torch: { is: 'torch', at: [4.6, 0, -5.4], k: 0 } },
  cast: { hero: { at: [0, -3.3], heading: 8, rest: 'beaten' } },
  beats: [
    { say: 0.8, rest: 0.6, cues: [
      look(0, 'hero', [0.4, 0.2, -1.8]), ride(0, 6.4, cam([0, 1.7, -5], -26, 15, 13, 6, { fov: 40 }), cam([0, 0.8, -3.6], -8, 8, 5.4, 2.7, { fov: 34 })),
      ...[0.44, 0.3].flatMap((k, i): Moment[] => [{ at: 2 + i * 1.9, do: 'light', weather: { light: k } }, sound(2 + i * 1.9, 'tick', 0.9, i ? 0.6 : -0.6)]),
    ] },
    { rest: 1.4, cues: [
      { at: 0, do: 'light', weather: { light: 0.14 } }, sound(0, 'tick', 0.9), ride(0, 7, cam([0, 0.62, -3.2], 20, 6, 3.2, 1.8), cam([0, 0.62, -3.2], 6, 6, 2.5, 1.5)),
      thing(0.2, 'torch', { at: [0.1, 0, -3.1], k: 1 }, 1.8, 'out'), look(1.8, 'hero', 'camera'), sound(4.4, 'tick', 0.9), thing(4.4, 'torch', { k: 0 }, 0.3), look(4.6, 'hero', [0.4, 0.2, -1.8]),
    ] },
  ],
};

/** Is there a film for what has just happened in this run? `name` says what a figure is called. */
export function modeFilm(run: Run, me: string, name: (id: string) => string): ModeFilm | null {
  const film = (event: string | number, title: string, arena: ArenaId, plan: ScenePlan, text: readonly Line[], rival?: string): ModeFilm => ({ event: `${run.mode} ${run.mode === 'tournament' ? run.cup.seed : 'seed' in run ? run.seed : ''} ${event}`, title, arena, plan: { ...plan, beats: [...plan.beats, CURTAIN] }, text: [...text, ['']], rival });
  if (run.mode === 'arcade') {
    const bosses = run.stages.slice(-3).map((s) => s.opponent);
    // whoever starts again without coming by here has heard the beginning already
    if (!run.stage && !run.losses) return film(0, 'Auftakt', 'kanzleramt', campaign, [['Der Wahlkampf beginnt vor dem Kanzleramt. Näher kommt man am ersten Tag nicht heran.'], ['Der Applaus ist vom Band. Die Bänke sind echt.']]);
    if (run.stage === ARCADE_STAGES - 3) return film(run.stage, 'Schweres Gepäck', 'brandenburg', summit(bosses), [['Noch drei Gegner. Ihr Gepäck ist schon da.'], ...bosses.map((id): Line => [LUGGAGE[id].say]), ['Den Anfang macht {name}.', { name: name(bosses[0]) }]], bosses[0]);
    if (run.stage >= ARCADE_STAGES) return film(run.stage, 'Wahlabend', 'kanzleramt', elected, [['18 Uhr: acht Gegner, acht Siege, absolute Mehrheit für {name}.', { name: name(me) }], ['Erster Tag im Amt. Auf der Liste stehen Flurlicht, Drucker und eine Reform. Angefangen wird mit dem Drucker.']]);
  }
  if (run.mode === 'tournament') {
    if (isChampion(run.cup)) { const { a, b } = run.cup.rounds[2][0]; return film('won', 'Auszählung', 'presse', acclaimed, [['Das Ergebnis steht: 103 Prozent für {name}.', { name: name(me) }], ['Die Zählkommission zählt zur Sicherheit noch einmal nach. Jetzt sind es 104.']], a === me ? b : a); }
    if (!run.cup.round && !run.cup.out) { const foe = opponentOf(run.cup); return film(0, 'Eröffnung', 'presse', convention, [['Acht Bewerbungen, ein Rednerpult. Die Reden liegen schon vor und sind weitgehend identisch.'], ['Im Viertelfinale wartet {name}.', { name: name(foe) }]], foe); }
  }
  if (run.mode === 'survival' && run.over) return film('over', 'Nach der Sitzung', 'bundestag', lightsOut, [
    run.won ? [run.won === 1 ? 'Ein Gegner ist besiegt, alle übrigen sind nach Hause gegangen.' : '{n} Gegner sind besiegt, alle übrigen sind nach Hause gegangen.', { n: run.won }] : ['Besiegt ist niemand, aber alle übrigen sind nach Hause gegangen.'],
    ['Das Licht geht aus. Im Protokoll steht: Die Sitzung wird fortgesetzt.'],
  ]);
  return null;
}
