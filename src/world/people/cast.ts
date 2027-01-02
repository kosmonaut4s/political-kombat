import { BLOW_RATE, type BlowClip, BLOWS } from './blows';

/** The people of the city, made by `tools/people` from the free Microsoft Rocketbox library. Knows nothing of pictures. */
export interface Avatar { id: string; sex: 'f' | 'm'; /** metres; everybody of one sex has the same bones and so the same height, hair and hats come on top */ height: number; /** how often somebody like that is met, next to the others */ share: number }
/** The order counts: low levels only take the first ones. */
export const CAST: readonly Avatar[] = [
  { id: 'm1', sex: 'm', height: 1.82, share: 1 }, { id: 'f1', sex: 'f', height: 1.74, share: 1 }, { id: 'm2', sex: 'm', height: 1.82, share: 1 }, { id: 'f2', sex: 'f', height: 1.74, share: 1 },
  { id: 'm3', sex: 'm', height: 1.82, share: 1 }, { id: 'f3', sex: 'f', height: 1.74, share: 1 }, { id: 'm4', sex: 'm', height: 1.82, share: 1 }, { id: 'f4', sex: 'f', height: 1.74, share: 1 },
  { id: 'm5', sex: 'm', height: 1.82, share: 1 }, { id: 'f5', sex: 'f', height: 1.74, share: 1 }, { id: 'm6', sex: 'm', height: 1.82, share: 1 }, { id: 'f6', sex: 'f', height: 1.74, share: 1 },
  { id: 'm8', sex: 'm', height: 1.82, share: 1 }, { id: 'f7', sex: 'f', height: 1.74, share: 1 }, { id: 'm9', sex: 'm', height: 1.82, share: 1 }, { id: 'f8', sex: 'f', height: 1.74, share: 1 },
  { id: 'm10', sex: 'm', height: 1.82, share: 1 }, { id: 'f9', sex: 'f', height: 1.74, share: 1 }, { id: 'm11', sex: 'm', height: 1.82, share: 1 }, { id: 'f10', sex: 'f', height: 1.74, share: 1 },
  { id: 'm12', sex: 'm', height: 1.82, share: 1 }, { id: 'm13', sex: 'm', height: 1.82, share: 1 },
  { id: 'm7', sex: 'm', height: 1.82, share: 0.3 },
];
export const CLIPS = ['walk', 'stroll', 'hurry', 'run', 'idle', 'wait', 'look', 'talk', 'listen', 'laugh', 'phone', 'text', 'photo', 'cheer', 'clap', 'dance', 'drink', 'umbrella', 'wave', 'deny', 'scold'] as const;
/** Whoever sits: the legs are bent by PeopleBake.ts, and all above them does the same as in another clip. */
export const SITS = { sit: 'idle', sittext: 'text', sittalk: 'talk', sitclap: 'clap' } as const satisfies Record<string, (typeof CLIPS)[number]>;
export type SitClip = keyof typeof SITS;
/** Those of a fight have a file of their own, see blows.ts. */
export type Clip = (typeof CLIPS)[number] | BlowClip | SitClip;

/** The bones in the order of the skin, the same for everybody; in the files `Bip01 ` stands before the names. PARENT: the place of the one it hangs on in this list, always further ahead. The hips hang on nothing. */
export const BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L Clavicle', 'L UpperArm', 'L Forearm', 'L Hand', 'L Finger0', 'L Finger01', 'L Finger1', 'L Finger11', 'L Finger2', 'L Finger21', 'R Clavicle', 'R UpperArm', 'R Forearm', 'R Hand', 'R Finger0', 'R Finger01', 'R Finger1', 'R Finger11', 'R Finger2', 'R Finger21', 'L Thigh', 'L Calf', 'L Foot', 'L Toe0', 'R Thigh', 'R Calf', 'R Foot', 'R Toe0'] as const;
export const PARENT: readonly number[] = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 9, 12, 9, 14, 3, 16, 17, 18, 19, 20, 19, 22, 19, 24, 0, 26, 27, 28, 0, 30, 31, 32];
/** Moments a second in `moves_*.bin`. */
export const RATE = 20;
/** Height of those whom the hips in `moves_*.bin` belong to. That of everybody in CAST: the places fit them as they are. */
export const TALL: Readonly<Record<'f' | 'm', number>> = { f: 1.74, m: 1.82 };

/** Seconds of a clip until it starts again, and for those that go somewhere the metres it covers in that time (0 for the others). In `moves_*.bin` it has `frames` moments from number `first` on; the last one is the first again. */
export interface Move { seconds: number; metres: number; first: number; frames: number }
export const MOVES: Record<'f' | 'm', Record<Clip, Move>> = {
  f: moves([[1.2, 1.457], [1.4, 1.297], [1.05, 1.582], [0.75, 2.12], [12, 0], [7.35, 0], [4.1, 0], [12.6, 0], [9.95, 0], [7.7, 0], [9.5, 0], [5.85, 0], [7.7, 0], [7.4, 0], [6.4, 0], [7.85, 0], [6.7, 0], [7.15, 0], [5.2, 0], [2.9, 0], [5.6, 0]]),
  m: moves([[1.2, 1.214], [1.55, 1.086], [1.05, 1.595], [0.75, 2.112], [11.4, 0], [6.85, 0], [4.4, 0], [11.85, 0], [8, 0], [6.4, 0], [9.5, 0], [4.8, 0], [8.25, 0], [6.8, 0], [5.65, 0], [8, 0], [6.9, 0], [7.95, 0], [2.45, 0], [2.55, 0], [6.25, 0]]),
};
/** in the order of CLIPS */
function moves(list: readonly (readonly [seconds: number, metres: number])[]): Record<Clip, Move> {
  let first = 0;
  const out = Object.fromEntries(CLIPS.map((c, i) => { const [seconds, metres] = list[i], frames = Math.round(seconds * RATE) + 1, m = { seconds, metres, first, frames }; first += frames; return [c, m]; })) as Record<Clip, Move>;
  for (const c of Object.keys(BLOWS) as BlowClip[]) { const frames = BLOWS[c]; out[c] = { seconds: (frames - 1) / BLOW_RATE, metres: 0, first, frames }; first += frames; }
  for (const c of Object.keys(SITS) as SitClip[]) { const { seconds, frames } = out[SITS[c]]; out[c] = { seconds, metres: 0, first, frames }; first += frames; }
  return out;
}
