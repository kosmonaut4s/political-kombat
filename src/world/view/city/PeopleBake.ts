import { DataTexture, DataUtils, HalfFloatType, Matrix4, NearestFilter, Quaternion, RGBAFormat, type Skeleton, Vector3 } from 'three';
import { BONES, type Clip, CLIPS, MOVES, PARENT } from '../../people/cast';

type Sex = 'f' | 'm';
const FROM = new Vector3(), TO = new Vector3(), TURN = new Quaternion(), M = new Matrix4();
/** Bones; numbers of one moment in `moves_*.bin`, a turn for each bone and the place of the hips; moments next to each other in the table, which is as wide as every graphics chip can do. */
const N = BONES.length, MOMENT = N * 4 + 3;
export const SIDE = Math.floor(2048 / (N * 3)), WIDE = N * 3;
/** Numbers for each moment beside the table: where something is held, which way it looks and its long side; and where the middle of both feet is. */
export const HELD = 9, FEET = 6;

/** Clips in which the right arm may hold an umbrella instead of what it does otherwise. */
const WITH: readonly Clip[] = ['walk', 'stroll', 'hurry', 'idle', 'wait', 'look', 'talk', 'listen', 'laugh', 'cheer'], ARM = BONES.map((b) => /^R (Clavicle|UpperArm|Forearm|Hand|Finger)/.test(b));
/** The table begins with the moments of the file; behind them follow those with an umbrella, for each clip from this number on. */
const moments = (s: Sex) => { const u = MOVES[s].punch, under: Partial<Record<Clip, number>> = {}; let count = u.first + u.frames; for (const c of WITH) { under[c] = count; count += MOVES[s][c].frames; } return { under, count }; };
export const ROWS: Readonly<Record<Sex, { under: Partial<Record<Clip, number>>; count: number }>> = { f: moments('f'), m: moments('m') };
/** Whether somebody can hold an umbrella and do this. */
export const canHold = (clip: Clip): boolean => WITH.includes(clip);

/** The two moments of the table that a clip lies between at a time, and how far it is from the first to the second; written to `out` from `o` on. */
export function moment(sex: Sex, clip: Clip, at: number, umbrella: boolean, out: Float32Array, o: number) {
  const m = MOVES[sex][clip], last = m.frames - 1, turn = at / m.seconds, k = (turn - Math.floor(turn)) * last, i = Math.min(last - 1, Math.floor(k)), first = (umbrella ? ROWS[sex].under[clip] : undefined) ?? m.first;
  out[o] = first + i; out[o + 1] = first + i + 1; out[o + 2] = k - i;
}

/** What has to be known of a body: how far each bone is from the one it hangs on, the pose in which the skin was made, and how the thing that the hips hang in is turned. */
export interface Rig { readonly offset: Float32Array; readonly inverse: Float32Array; readonly base: Quaternion }
export function rigOf({ bones, boneInverses }: Skeleton): Rig {
  if (bones.length !== N) throw new Error(`${bones.length} Knochen statt ${N}`);
  return { offset: Float32Array.from(bones.flatMap((b) => b.position.toArray())), inverse: Float32Array.from(boneInverses.flatMap((m) => m.elements)), base: bones[0].parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion() };
}
/** Whoever has the same bones can use the same table. */
export const alike = (a: Rig, b: Rig): boolean => a.offset.every((v, i) => Math.abs(v - b.offset[i]) < 5e-4) && a.inverse.every((v, i) => Math.abs(v - b.inverse[i]) < 5e-4);

export interface Motion { readonly table: DataTexture; readonly held: Float32Array; readonly feet: Float32Array }

const at = Object.fromEntries(BONES.map((b, i) => [b, i * 12])) as Record<(typeof BONES)[number], number>;
/** Which hand has the telephone, for the clips in which there is one: both take a picture. */
const PLATES: readonly Clip[] = ['phone', 'text', 'photo'];

/**
 * Works out every pose of one body once and for all: for each moment and bone the three rows of the matrix that moves the skin, in numbers of sixteen
 * bits. After that the graphics chip only looks them up, however many people there are. It stops after every few moments, so that whoever calls can
 * spread the work over many pictures.
 */
export function* bake(sex: Sex, { offset, inverse, base }: Rig, file: Int16Array): Generator<void, Motion> {
  const moves = MOVES[sex], own = moves.umbrella.first + moves.umbrella.frames, { under, count } = ROWS[sex];
  if (file.length !== own * MOMENT) throw new Error(`Bewegungen: ${file.length} statt ${own * MOMENT} Zahlen`);
  const w = new Float32Array(N * 12), high = Math.ceil(count / SIDE), data = new Uint16Array(SIDE * WIDE * high * 4), held = new Float32Array(count * HELD), feet = new Float32Array(count * FEET), half = (v: number) => DataUtils.toHalfFloat(v);
  /** `w`: the bones in the space of the body, three rows of four numbers each. `other`: where the arm comes from. */
  const pose = (from: number, other = from) => {
    for (let b = 0; b < N; b++) {
      const q = (ARM[b] ? other : from) * MOMENT + b * 4, o = b * 12, p = PARENT[b] * 12;
      let x = file[q], y = file[q + 1], z = file[q + 2], s = file[q + 3]; const l = 1 / Math.hypot(x, y, z, s); x *= l; y *= l; z *= l; s *= l;
      if (p < 0) { const { x: a, y: c, z: d, w: e } = base, X = e * x + a * s + c * z - d * y, Y = e * y - a * z + c * s + d * x, Z = e * z + a * y - c * x + d * s; s = e * s - a * x - c * y - d * z; x = X; y = Y; z = Z; }
      const a0 = 1 - 2 * (y * y + z * z), a1 = 2 * (x * y - s * z), a2 = 2 * (x * z + s * y), b0 = 2 * (x * y + s * z), b1 = 1 - 2 * (x * x + z * z), b2 = 2 * (y * z - s * x), c0 = 2 * (x * z - s * y), c1 = 2 * (y * z + s * x), c2 = 1 - 2 * (x * x + y * y);
      if (p < 0) { const h = from * MOMENT + N * 4; w[o] = a0; w[o + 1] = a1; w[o + 2] = a2; w[o + 3] = file[h] / 1000; w[o + 4] = b0; w[o + 5] = b1; w[o + 6] = b2; w[o + 7] = file[h + 1] / 1000; w[o + 8] = c0; w[o + 9] = c1; w[o + 10] = c2; w[o + 11] = file[h + 2] / 1000; continue; }
      const u = offset[b * 3], v = offset[b * 3 + 1], t = offset[b * 3 + 2];
      for (let r = 0; r < 12; r += 4) { const i = w[p + r], j = w[p + r + 1], k = w[p + r + 2]; w[o + r] = i * a0 + j * b0 + k * c0; w[o + r + 1] = i * a1 + j * b1 + k * c1; w[o + r + 2] = i * a2 + j * b2 + k * c2; w[o + r + 3] = i * u + j * v + k * t + w[p + r + 3]; }
    }
  };
  /** The middle of a fist: between the thumb and the longest finger. */
  const fist = (side: 'L' | 'R', axis: number) => (w[at[`${side} Finger01`] + 3 + axis * 4] + w[at[`${side} Finger21`] + 3 + axis * 4]) / 2, place = (b: number, axis: number) => w[b + 3 + axis * 4];
  const face = (axis: number) => place(at.Head, axis) + (axis === 1 ? 0.1 : axis === 2 ? 0.05 : 0);
  const row = (k: number) => {
    let o = (Math.floor(k / SIDE) * SIDE * WIDE + (k % SIDE) * WIDE) * 4;
    for (let b = 0; b < N; b++) for (let r = b * 12, e = b * 16; r < b * 12 + 12; r += 4) {
      const i = w[r], j = w[r + 1], l = w[r + 2];
      for (let c = 0; c < 4; c++) data[o++] = half(i * inverse[e + c * 4] + j * inverse[e + c * 4 + 1] + l * inverse[e + c * 4 + 2] + (c === 3 ? w[r + 3] : 0));
    }
    // the ball of the foot is where the weight is
    for (let a = 0; a < 3; a++) { feet[k * FEET + a] = place(at['L Foot'], a) * 0.35 + place(at['L Toe0'], a) * 0.65; feet[k * FEET + 3 + a] = place(at['R Foot'], a) * 0.35 + place(at['R Toe0'], a) * 0.65; }
  };
  /** A telephone in the hand that is nearer to the face, or in both: it looks at the face, and its long side lies along the hand, across for a picture and upright at the ear. */
  const plate = (k: number, clip: Clip, side: 'L' | 'R') => {
    const h = k * HELD, two = clip === 'photo', hand = at[`${side} Hand`], knuckle = at[`${side} Finger2`]; let far = 0, along = 0, long = 0;
    for (let a = 0; a < 3; a++) {
      held[h + a] = two ? (fist('L', a) + fist('R', a)) / 2 : fist(side, a); held[h + 3 + a] = face(a) - held[h + a]; far += held[h + 3 + a] ** 2;
      held[h + 6 + a] = two ? fist('L', a) - fist('R', a) : clip === 'text' ? place(knuckle, a) - place(hand, a) : a === 1 ? 1 : 0;
    }
    far = Math.sqrt(far) || 1;
    for (let a = 0; a < 3; a++) { held[h + 3 + a] /= far; along += held[h + 3 + a] * held[h + 6 + a]; }
    for (let a = 0; a < 3; a++) { held[h + 6 + a] -= along * held[h + 3 + a]; long += held[h + 6 + a] ** 2; }
    long = Math.sqrt(long) || 1; for (let a = 0; a < 3; a++) held[h + 6 + a] /= long;
  };
  /** Turns a bone and all that hangs on it about its joint until it points where it should; `k`: how far of the way. */
  const point = (bone: (typeof BONES)[number], next: (typeof BONES)[number], x: number, y: number, z: number, k = 1) => {
    const o = at[bone], n = at[next], j = [w[o + 3], w[o + 7], w[o + 11]], a = [w[n + 3] - j[0], w[n + 7] - j[1], w[n + 11] - j[2]], l = Math.hypot(a[0], a[1], a[2]) || 1, e = Math.hypot(x, y, z), to = [a[0] / l + (x / e - a[0] / l) * k, a[1] / l + (y / e - a[1] / l) * k, a[2] / l + (z / e - a[2] / l) * k];
    TURN.setFromUnitVectors(FROM.set(a[0] / l, a[1] / l, a[2] / l), TO.set(to[0], to[1], to[2]).normalize()); M.makeRotationFromQuaternion(TURN); const m = M.elements;
    for (let b = o / 12; b < N; b++) {
      let p = b; while (p > o / 12) p = PARENT[p]; if (p !== o / 12) continue;
      const q = b * 12; for (let c = 0; c < 4; c++) { const off = c === 3 ? 1 : 0, u = w[q + c] - off * j[0], v = w[q + 4 + c] - off * j[1], t = w[q + 8 + c] - off * j[2]; for (let r = 0; r < 3; r++) w[q + r * 4 + c] = m[r] * u + m[4 + r] * v + m[8 + r] * t + off * j[r]; }
    }
  };
  const fists = (out: number) => { for (const [s, x] of [['L', 1], ['R', -1]] as const) { const k = s === 'R' ? out : 0; point(`${s} UpperArm`, `${s} Forearm`, x * (0.3 - 0.35 * k), -0.8 + 0.78 * k, 0.55 + 0.6 * k); point(`${s} Forearm`, `${s} Hand`, x * (-0.35 + 0.2 * k), 0.8 - 0.75 * k, 0.5 + 0.6 * k); } };
  for (const clip of CLIPS) {
    const { first, frames } = moves[clip], second = under[clip], arm = moves.umbrella, phone = PLATES.includes(clip); let near = 0;
    if (phone) for (let i = 0; i < 5; i++) { pose(first + Math.floor((i / 5) * frames)); const away = (side: 'L' | 'R') => Math.hypot(fist(side, 0) - face(0), fist(side, 1) - face(1), fist(side, 2) - face(2)); near += away('L') - away('R'); }
    for (let i = 0; i < frames; i++) {
      pose(first + i); row(first + i); if (phone) plate(first + i, clip, near < 0 ? 'L' : 'R');
      // the arm goes there and back again, so that it ends where it began however short the clip is
      if (second !== undefined) { pose(first + i, arm.first + (Math.min(i, frames - 1 - i) % (arm.frames - 1))); row(second + i); for (let a = 0; a < 3; a++) held[(second + i) * HELD + a] = fist('R', a); }
      if (i % 4 === 3) yield;
    }
  }
  for (const clip of ['guard', 'punch'] as const) {
    const { first, frames } = moves[clip];
    // both end as they begin; the fist is out a good quarter of a second after it has set off
    for (let i = 0; i < frames; i++) { const t = i / (frames - 1); pose(moves.idle.first + Math.min(i, frames - 1 - i)); fists(clip === 'guard' ? 0 : t < 0.5 ? (t / 0.5) ** 2 : ((1 - t) / 0.5) ** 1.5); row(first + i); }
    yield;
  }
  const table = new DataTexture(data, SIDE * WIDE, high, RGBAFormat, HalfFloatType); table.minFilter = table.magFilter = NearestFilter; table.needsUpdate = true;
  return { table, held, feet };
}
