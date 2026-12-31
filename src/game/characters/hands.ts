import { Bone, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, type Mesh, MeshStandardMaterial, type Object3D, Quaternion, Skeleton, SkinnedMesh, type Texture, Vector2, Vector3 } from 'three';
import { type Digit, DIGITS, type HandRest } from '@/game/animation/fingers';
import { type Side, SIDES } from '@/game/animation/joints';
import { loadModel, loadTexture } from '@/game/engine/assets';
import type { QualityProfile } from '@/game/rendering/quality';
import { setLevels } from './detail';
import { BLEED } from './materials';
import type { HandLook } from './types';

/**
 * The hands of all figures. One finely modelled left hand (tools/characters/hands) in two builds is mixed, scaled and mirrored for every figure and
 * hangs on the bones of the skeleton it already has. The places of the finger joints come with it, so that every finger bends where its knuckles are.
 */
interface HandInfo {
  bones: string[];
  /** from the wrist to the tip of the middle finger, in millimetres */
  length: number;
  /** what the largest whole number of the positions stands for, in metres */
  range: number;
  /** axes of the hand in the unposed skeletons of men and women, row by row: along the hand, out of its back, towards the thumb */
  frame: Record<Build, number[]>;
  joints: Record<Build, Record<string, [number, number, number]>>;
  /** how the bones of every finger lie in the modelled hand */
  turn: Record<Digit, number[][]>;
  cup: { at: [number, number, number]; axis: [number, number, number] };
  /** how far every level of detail is off, in metres */
  off: number[];
}
type Build = 'm' | 'f';
/** The hand as it is stored: its levels of detail are lists of triangles over the same corners. */
export interface HandSource { geometry: BufferGeometry; levels: ArrayLike<number>[]; info: HandInfo }

const FILE = 'assets/characters/hands.glb';
/** Where the middle of a closed fist and of something round that is held lie, and half the thickness of fist and flat palm, in millimetres. */
const BULK = { fist: [76, -20, -6], hold: [90, -31, 0], r: 41, flat: 19 } as const;
/** the picture holds the share of the mean tone, darkened so that lighter spots fit in */
const TONE = 0.6;

let source: Promise<HandSource> | null = null;
/** Reads the hand once; everybody gets theirs from it. */
export function loadHands(): Promise<HandSource> {
  source ??= loadModel(FILE).then((g) => {
    const parts: Mesh[] = [];
    let info: HandInfo | null = null;
    g.scene.traverse((o) => { if ((o as Mesh).isMesh) parts.push(o as Mesh); if (o.userData.bones) info = o.userData as HandInfo; });
    return { geometry: parts[0].geometry, levels: parts.map((m) => m.geometry.index!.array), info: info! };
  });
  source.catch(() => { source = null; });
  return source;
}

const quat = (rows: readonly number[]): Quaternion => new Quaternion().setFromRotationMatrix(new Matrix4().set(rows[0], rows[1], rows[2], 0, rows[3], rows[4], rows[5], 0, rows[6], rows[7], rows[8], 0, 0, 0, 0, 1));

/**
 * Gives an unposed figure its hands: moves the finger bones to the knuckles, adds the bones that keep bent joints full, and one mesh for both hands.
 * Does nothing to a figure that already has them.
 */
export function wearHands(root: Object3D, { geometry: g, levels, info }: HandSource, look: HandLook): SkinnedMesh | null {
  const bones = new Map<string, Bone>();
  let host: Object3D | null = null, worn = false;
  root.traverse((o) => { if ((o as Bone).isBone) bones.set(o.name, o as Bone); if ((o as SkinnedMesh).isSkinnedMesh) { host ??= o.parent; worn ||= o.name === 'm_hands'; } });
  if (worn || !host || !bones.has('hand_l')) return null;
  const rest = new Map<string, Vector3>(), place = (b: Object3D): Vector3 => { const p = b.position.clone(); for (let o = b.parent; o && (o as Bone).isBone; o = o.parent) p.add(o.position); return p; };
  const k = look.length / info.length, sex: Build = look.build < 0.5 ? 'f' : 'm', frame = quat(info.frame[sex]), wrist = new Vector3(...info.joints.m.hand);
  /** a point of the modelled hand in the unposed figure, as seen from the wrist */
  const put = (x: number, y: number, z: number, s: Side): Vector3 => { const p = new Vector3(x, y, z).sub(wrist).multiplyScalar(k).applyQuaternion(frame); if (s === 'r') p.x = -p.x; return p; };
  const joint = (n: string): [number, number, number] => { const a = info.joints.m[n], b = info.joints.f[n]; return [0, 1, 2].map((i) => b[i] + (a[i] - b[i]) * look.build) as [number, number, number]; };
  const list: Bone[] = [];
  for (const s of SIDES) {
    const hand = bones.get(`hand_${s}`)!, fore = bones.get(`lowerarm_${s}`)!, base = place(hand);
    const add = (name: string, parent: Bone, at: Vector3) => { const b = new Bone(); b.name = name; b.position.copy(at).sub(place(parent)); parent.add(b); bones.set(name, b); rest.set(name, at); };
    rest.set(`hand_${s}`, base);
    for (const f of DIGITS) {
      const at = [1, 2, 3].map((i) => put(...joint(`${f}_0${i}`), s).add(base)), chain = [1, 2, 3].map((i) => bones.get(`${f}_0${i}_${s}`)!);
      for (const [i, b] of chain.entries()) { b.position.copy(at[i]).sub(i ? at[i - 1] : base); rest.set(b.name, at[i]); }
      if (f === 'thumb') { add(`thumb_h2_${s}`, chain[0], at[1]); add(`thumb_h3_${s}`, chain[1], at[2]); } else { add(`${f}_h1_${s}`, hand, at[0]); add(`${f}_h2_${s}`, chain[0], at[1]); }
    }
    add(`fore_h_${s}`, fore, base.clone()); add(`wrist_h_${s}`, fore, base.clone()); add(`palm_h_${s}`, hand, put(...info.cup.at, s).add(base));
    const at = (p: readonly [number, number, number]) => put(...p, s).toArray(), each = <T>(v: (f: Digit) => T) => Object.fromEntries(DIGITS.map((f) => [f, v(f)])) as Record<Digit, T>;
    hand.userData.rest = {
      frame: frame.toArray(), turn: each((f) => { const [x, y, z] = info.turn[f].map((m) => quat(m).toArray()); return [x, y, z]; }), cup: { at: at(info.cup.at), axis: info.cup.axis },
      fist: { c: at(BULK.fist), r: BULK.r * k }, hold: at(BULK.hold), flat: BULK.flat * k, size: k, tip: each((f) => put(...joint(`${f}_tip`), s).add(base).distanceTo(rest.get(`${f}_03_${s}`)!)),
    } satisfies HandRest;
    for (const n of info.bones) list.push(bones.get(`${n}_${s}`)!);
  }

  const { position: P, normal: N, uv, skinIndex, skinWeight } = g.attributes, slim = (g.attributes._slim ?? g.attributes._SLIM) as BufferAttribute, slimN = (g.attributes._slimnormal ?? g.attributes._SLIMNORMAL) as BufferAttribute, n = P.count, per = info.bones.length;
  const pos = new Float32Array(n * 6), nor = new Int8Array(n * 8), map = new Float32Array(n * 4), si = new Float32Array(n * 8), sw = new Uint8Array(n * 8), v = new Vector3(), w = new Vector3(), mm = info.range * 1000;
  for (let i = 0; i < n; i++) {
    const mix = (a: BufferAttribute, b: BufferAttribute, out: Vector3) => out.set(b.getX(i) + (a.getX(i) - b.getX(i)) * look.build, b.getY(i) + (a.getY(i) - b.getY(i)) * look.build, b.getZ(i) + (a.getZ(i) - b.getZ(i)) * look.build);
    mix(P as BufferAttribute, slim, v).multiplyScalar(mm); mix(N as BufferAttribute, slimN, w).normalize().applyQuaternion(frame);
    for (const [h, s] of SIDES.entries()) {
      const p = put(v.x, v.y, v.z, s).add(rest.get(`hand_${s}`)!), o = i + h * n;
      pos.set([p.x, p.y, p.z], o * 3); nor.set([w.x * (h ? -1 : 1), w.y, w.z].map((x) => Math.round(x * 127)), o * 4); map.set([uv.getX(i), uv.getY(i)], o * 2);
      for (let j = 0; j < 4; j++) { si[o * 4 + j] = skinIndex.getComponent(i, j) + h * per; sw[o * 4 + j] = Math.round(skinWeight.getComponent(i, j) * 255); }
    }
  }
  const own = new BufferGeometry();
  own.setAttribute('position', new BufferAttribute(pos, 3)); own.setAttribute('normal', new BufferAttribute(nor, 4, true)); own.setAttribute('uv', new BufferAttribute(map, 2));
  own.setAttribute('skinIndex', new BufferAttribute(si, 4)); own.setAttribute('skinWeight', new BufferAttribute(sw, 4, true));
  // the mirrored hand turns its faces the other way round
  setLevels(own, levels.map((index, i) => {
    const count = index.length, list = new Uint16Array(count * 2);
    for (let t = 0; t < count; t += 3) { const a = index[t], b = index[t + 1], c = index[t + 2]; list.set([a, b, c], t); list.set([a + n, c + n, b + n], count + t); }
    return { list, off: info.off[i] };
  }));
  const mesh = new SkinnedMesh(own);
  mesh.name = 'm_hands';
  (host as Object3D).add(mesh);
  mesh.bind(new Skeleton(list, list.map((b) => new Matrix4().makeTranslation(rest.get(b.name)!.clone().negate()))), new Matrix4());
  return mesh;
}

/** What has to be loaded for the hands of everybody. */
export const handFiles = (q: QualityProfile): string[] => [FILE, ...(q.id === 'LOW' ? ['c', 'm'] : ['c', 'm', 'n']).map((k) => `assets/textures/hands_${k}.webp`)];

/** Skin of the hands: one set of pictures for everybody, dyed in the tone of the figure. */
export async function handMaterial(look: HandLook, q: QualityProfile): Promise<{ material: MeshStandardMaterial; textures: Texture[] }> {
  const get = (key: string, srgb: boolean) => loadTexture(`hands_${key}`, { srgb, min: 512, max: q.id === 'LOW' ? 512 : 1024 });
  const [map, rough, normal] = await Promise.all([get('c', true), get('m', false), q.id === 'LOW' ? null : get('n', false)]);
  // both sides cast shadows, like the clothes: with the far side alone the shadow of a finger on the hand has a bright hole where the two are close
  const mat = new MeshStandardMaterial({ shadowSide: DoubleSide, map, roughnessMap: rough, normalMap: normal, normalScale: new Vector2(look.wear, look.wear), roughness: 1, metalness: 0, color: new Color(...look.tone).multiplyScalar(1 / TONE) });
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${BLEED('1.0')}`); };
  mat.customProgramCacheKey = () => `pk-hand-${!!normal}`;
  return { material: mat, textures: normal ? [map, rough, normal] : [map, rough] };
}
