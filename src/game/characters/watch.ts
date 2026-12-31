import { type Bone, BufferAttribute, BufferGeometry, Color, Matrix4, MeshStandardMaterial, type Object3D, Quaternion, Ray, Skeleton, SkinnedMesh, Triangle, Vector3 } from 'three';
import type { HandRest } from '@/game/animation/fingers';
import { setLevels } from './detail';

/**
 * A wristwatch for whoever has `look.watch`, on the left wrist. Every part of it is made here, and it bears no name. It is fitted to the wrist that
 * wears it: strap and case lie on the skin of `m_hands` as it is measured, and the case sits where the sleeve ends, so that the cuff covers a part of it.
 * Every corner of the strap moves like the skin below it, the case in one piece like the skin under its middle: nothing sinks in or comes off when the hand bends.
 */

/** Millimetres. The middle of the case is this far in front of the hem, but always within `back` and `front` of the wrist joint, and a little on the side of the little finger, where the cuff has more room for it. */
const PLACE = { hem: 4, back: -18, front: -8, side: 3 };
/** half the width at the case and at the buckle, thickness, and how deep the edge lies in the skin so that no light comes through */
const STRAP = { wide: 9, slim: 8, thick: 1.9, sunk: 0.4, parts: 24 };
/** Outline of the case from its back over side and bezel down to the dial: radius and height over the skin. */
const CASE: readonly (readonly [number, number])[] = [[16.2, 0], [17.5, 1.3], [17.5, 3.6], [16.4, 5], [14.9, 4.5]], ROUND = 20;
/** ten past ten, so that both hands are seen; degrees */
const TIME = { hour: 305, minute: 60 };
/** how far the levels of detail are off, in metres: without marks, hands and buckle; only a band and a disc; nothing at all, when it is as small as two or three pixels */
const OFF = [0, 0.0014, 0.003, 0.0085];

/** colour, and how much of it is metal */
type Tint = readonly [string, number];
const STEEL: Tint = ['#62676e', 1], DIAL: Tint = ['#262a31', 0.4], MARK: Tint = ['#cfd3d8', 0.1];
/** how much a corner follows forearm, wrist and hand */
type Share = readonly number[];

/** Puts the watch on an unposed figure that has its hands (`wearHands`). Does nothing to one that wears it already. */
export function wearWatch(root: Object3D, strap: string): SkinnedMesh | null {
  const bones = new Map<string, Bone>(), meshes: SkinnedMesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => { if ((o as Bone).isBone) bones.set(o.name, o as Bone); if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh); });
  const hands = meshes.find((m) => m.name === 'm_hands');
  if (!hands || meshes.some((m) => m.name === 'm_watch')) return null;
  const on = ['fore_h_l', 'wrist_h_l', 'hand_l'].map((n) => bones.get(n)!), wrist = new Vector3().setFromMatrixPosition(on[2].matrixWorld);
  // millimetres from the wrist: along the forearm, out of the back of the hand, towards the thumb
  const X = wrist.clone().sub(new Vector3().setFromMatrixPosition(bones.get('lowerarm_l')!.matrixWorld)).normalize(), Z = new Vector3(0, 0, 1).applyQuaternion(new Quaternion().fromArray((on[2].userData.rest as HandRest).frame));
  Z.addScaledVector(X, -Z.dot(X)).normalize();
  const space = new Matrix4().makeBasis(X, new Vector3().crossVectors(Z, X), Z).setPosition(wrist).scale(new Vector3(0.001, 0.001, 0.001)), into = space.clone().invert();

  const { index, drawRange, attributes: { position, skinIndex, skinWeight } } = hands.geometry, faces: { t: Triangle; i: number[]; from: number; to: number }[] = [], v = new Vector3();
  const at = (i: number) => new Vector3().fromBufferAttribute(position, i).applyMatrix4(into);
  // the left hand comes first in the list; only what is around the wrist is looked at
  for (let f = 0; f < drawRange.count / 2; f += 3) if (Math.abs(v.fromBufferAttribute(position, index!.getX(f)).applyMatrix4(into).x + 9) < 24) {
    const i = [0, 1, 2].map((k) => index!.getX(f + k)), [a, b, c] = i.map(at);
    faces.push({ t: new Triangle(a, b, c), i, from: Math.min(a.x, b.x, c.x), to: Math.max(a.x, b.x, c.x) });
  }
  const ray = new Ray(), hit = new Vector3(), part = new Vector3();
  /** The skin at `x`, in the direction `a` around the arm (0 = thumb, a quarter of a turn = back of the hand): how far it is from the middle, and what it follows. */
  const skin = (x: number, a: number): { r: number; w: Share } => {
    let r = 0, w = [1, 0, 0];
    ray.origin.set(x, 0, 0); ray.direction.set(0, Math.sin(a), Math.cos(a));
    for (const { t, i, from, to } of faces) {
      if (x < from || x > to || !ray.intersectTriangle(t.a, t.b, t.c, false, hit) || hit.distanceTo(ray.origin) <= r) continue;
      r = hit.distanceTo(ray.origin); w = [0, 0, 0]; t.getBarycoord(hit, part);
      for (const [k, c] of i.entries()) for (let j = 0; j < 4; j++) { const b = on.indexOf(hands.skeleton.bones[skinIndex.getComponent(c, j)]); w[b < 0 ? 2 : b] += skinWeight.getComponent(c, j) * part.getComponent(k); }
    }
    return { r, w };
  };

  // where the sleeve ends on the back of the hand
  let hem = -Infinity;
  for (const m of meshes) if (m !== hands) {
    const { position: p, skinIndex: si, skinWeight: sw } = m.geometry.attributes, arm = m.skeleton.bones.map((b) => /^lowerarm(_t)?_l$/.test(b.name));
    for (let i = 0; i < p.count; i++) {
      let share = 0; for (let j = 0; j < 4; j++) if (arm[si.getComponent(i, j)]) share += sw.getComponent(i, j);
      if (share > 0.5 && m.applyBoneTransform(i, v.fromBufferAttribute(p, i)).applyMatrix4(into).y > Math.abs(v.z) && v.x < 30) hem = Math.max(hem, v.x);
    }
  }
  const x = Math.min(PLACE.front, Math.max(PLACE.back, hem + PLACE.hem)), UP = Math.PI / 2, z = (skin(x, 0).r - skin(x, Math.PI).r) / 2 - PLACE.side, { w: whole } = skin(x, UP);
  const base = Math.max(...[-10, 0, 10].flatMap((d) => [-0.5, -0.25, 0, 0.25, 0.5].map((a) => skin(x + d, UP + a).r * Math.cos(a)))) - STRAP.sunk;

  const pos: number[] = [], nor: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], levels: number[][] = [[], [], [], []], [full, middle, far] = levels;
  const corner = (p: Vector3, n: Vector3, [c, metal]: Tint, w: Share) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(...new Color(c).toArray(), metal); si.push(0, 1, 2, 0); sw.push(w[0], w[1], w[2], 0); return pos.length / 3 - 1; };
  const get = (a: number[], i: number) => new Vector3().fromArray(a, i * 3);
  /** a flat piece between corners that go around it; they know which side is out */
  const plate = (list: number[], ...c: number[]) => { for (let i = 2; i < c.length; i++) { const [a, b, d] = [c[0], c[i - 1], c[i]], p = get(pos, a), out = get(pos, b).sub(p).cross(get(pos, d).sub(p)).dot(get(nor, a).add(get(nor, b)).add(get(nor, d))); list.push(a, ...(out < 0 ? [d, b] : [b, d])); } };

  const leather: Tint = [strap, 0], ring: number[][] = [], N = STRAP.parts;
  for (let i = 0; i < N; i++) {
    const turn = (i + 0.5) / N, a = UP + 2 * Math.PI * turn, sin = Math.sin(a), cos = Math.cos(a), away = Math.min(turn, 1 - turn) * 360, half = (STRAP.wide + STRAP.slim + (STRAP.wide - STRAP.slim) * sin) / 2;
    // next to the case it is padded up to its edge and held by it, further round it belongs to the skin
    const free = Math.min(1, Math.max(0, (away - 40) / 35)), pad = away < 40 ? (base + 0.6) / sin : 0;
    // across: the edge in the skin, up over the strap and down again. The skin bulges when the hand bends, so the strap has a row in the middle that goes along
    ring.push(([[-half, 0], [0.7 - half, 1], [0, 1], [half - 0.7, 1], [half, 0]] as const).map(([d, over]) => {
      const { r, w } = skin(x + d, a), e = d / half, h = over ? Math.max(pad, r + STRAP.thick) : r - STRAP.sunk, side = over ? 0.45 * e : 3.3 * e;
      return corner(new Vector3(x + d, sin * h, cos * h), new Vector3(side, sin, cos).normalize(), leather, w.map((s, k) => whole[k] + (s - whole[k]) * free));
    }));
  }
  // from afar it saves rows, but no corners around the wrist: a straight piece between two of them would lie in the skin
  for (const [list, rows] of [[full, [0, 1, 2, 3, 4]], [middle, [0, 1, 3, 4]], [far, [1, 3]]] as const) for (let i = 0; i < N; i++) for (let k = 1; k < rows.length; k++) { const p = ring[i], q = ring[(i + 1) % N], [a, b] = [rows[k - 1], rows[k]]; plate(list, p[a], q[a], q[b], p[b]); }

  /** on the face of the watch, `deg` clockwise from twelve, which is on the side of the little finger; three is towards the hand */
  const spot = (deg: number, r: number, h: number, side = 0) => { const s = Math.sin(deg * Math.PI / 180), c = Math.cos(deg * Math.PI / 180); return new Vector3(x + s * r + c * side, base + h, z - c * r + s * side); }, up = new Vector3(0, 1, 0);
  const circle = (r: number, h: number, n: (deg: number) => Vector3, tint: Tint) => Array.from({ length: ROUND }, (_, i) => corner(spot(i * 360 / ROUND, r, h), n(i * 360 / ROUND), tint, whole)), hoops: number[][] = [];
  for (let i = 1; i < CASE.length; i++) {
    const [r0, h0] = CASE[i - 1], [r1, h1] = CASE[i], n = (deg: number) => spot(deg, h1 - h0, r0 - r1).sub(spot(0, 0, 0)).normalize(), low = circle(r0, h0, n, STEEL), high = circle(r1, h1, n, STEEL);
    hoops.push(low, high);
    for (const [list, step] of [[full, 1], [middle, 2]] as const) if (list === full || i > 1) for (let k = 0; k < ROUND; k += step) { const l = (k + step) % ROUND; plate(list, low[k], low[l], high[l], high[k]); }
  }
  const dial = circle(CASE[CASE.length - 1][0], CASE[CASE.length - 1][1], () => up, DIAL), even = (c: number[]) => c.filter((_, i) => i % 2 === 0), side = even(hoops[2]), rim = even(hoops[5]);
  plate(full, ...dial); plate(middle, ...even(dial)); plate(far, ...even(dial)); side.forEach((c, i) => { const j = (i + 1) % side.length; plate(far, c, side[j], rim[j], rim[i]); });
  const stroke = (deg: number, from: number, to: number, h: number, a: number, b = a) => plate(full, ...([[from, -a], [from, a], [to, b], [to, -b]] as const).map(([r, s]) => corner(spot(deg, r, h, s), up, MARK, whole)));
  for (let i = 0; i < 12; i++) stroke(i * 30, i % 3 ? 11.6 : 10.4, 13.9, 4.65, i ? 0.45 : 0.9);
  stroke(TIME.hour, -2.2, 8.2, 4.8, 0.8, 0.45); stroke(TIME.minute, -2.6, 12.4, 4.95, 0.6, 0.3);

  /** a block between eight corners, counted along, across and upwards; its underside is never seen */
  const block = (c: readonly { p: Vector3; w: Share }[]) => {
    const middle = c.reduce((s, { p }) => s.add(p), new Vector3()).divideScalar(8);
    for (const f of [[4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) {
      const [a, b, d] = f.map((i) => c[i].p), n = b.clone().sub(a).cross(d.clone().sub(a)).normalize(); if (n.dot(a.clone().sub(middle)) < 0) n.negate();
      plate(full, ...f.map((i) => corner(c[i].p, n, STEEL, c[i].w)));
    }
  };
  const eight = <T>(make: (i: number, j: number, k: number) => T) => Array.from({ length: 8 }, (_, n) => make(n & 1, (n >> 1) & 1, n >> 2));
  // four lugs that reach down to the strap, and the crown
  for (const e of [-1, 1]) for (const s of [-1, 1]) block(eight((i, j, k) => ({ p: new Vector3(x + e * (9.3 + 2.1 * i), base + (k ? [3.4, -0.2] : [0.8, -3])[j], z + s * (13 + 6.6 * j)), w: whole })));
  block(eight((i, j, k) => ({ p: new Vector3(x + 17 + 2.3 * i, base + 1.2 + 3 * k, z - 1.6 + 3.2 * j), w: whole })));
  // the buckle on the inside of the wrist: a frame of four bars that lie on the strap
  const bar = (x0: number, x1: number, a0: number, a1: number) => block(eight((i, j, k) => { const d = i ? x1 : x0, a = -UP + (j ? a1 : a0), { r, w } = skin(x + d, a), h = r + STRAP.thick + (k ? 1 : -0.6); return { p: new Vector3(x + d, Math.sin(a) * h, Math.cos(a) * h), w }; }));
  for (const s of [-1, 1]) { bar(-9.4, 9.4, s * 0.3 - 0.035, s * 0.3 + 0.035); bar(s * 8.6 - 0.8, s * 8.6 + 0.8, -0.27, 0.27); }

  const g = new BufferGeometry(), mesh = new SkinnedMesh(g);
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 4));
  g.setAttribute('skinIndex', new BufferAttribute(new Float32Array(si), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(sw), 4));
  g.applyMatrix4(space); setLevels(g, levels.map((list, i) => ({ list, off: OFF[i] })));
  mesh.name = 'm_watch'; hands.parent!.add(mesh);
  mesh.bind(new Skeleton(on, on.map((b) => hands.skeleton.boneInverses[hands.skeleton.bones.indexOf(b)].clone())), new Matrix4());
  return mesh;
}

/** Leather, steel and paint in one: the fourth number of a corner's colour says how much of it is metal. */
export function watchMaterial(): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.6, 0.3, vColor.a );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.7 * vColor.a;');
  };
  mat.customProgramCacheKey = () => 'pk-watch';
  return mat;
}
