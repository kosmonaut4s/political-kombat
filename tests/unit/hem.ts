import { Ray, type SkinnedMesh, Vector3 } from 'three';
import { type Digit, DIGITS } from '@/game/animation/fingers';
import type { Figure } from './figure';
import type { Side } from './flesh';

/** What moves with an arm: its own sleeve may be where the hand is. */
const ARM = /^(clavicle|shoulder_h|upperarm|elbow_h|lowerarm|fore_h|hand|index|middle|ring|pinky|thumb|palm_h|wrist_h)/;

/**
 * Jacket and trousers beside a hand that hangs. flesh.ts looks for what is inside of a closed body, but the tail of a jacket encloses
 * nothing: here the bones of the fingers are followed from the wrist to the tips, and none of them may go through the cloth.
 */
export class Hem {
  private readonly body: SkinnedMesh;
  private readonly root: Figure['root'];
  /** corners in question, where they are now, and three of them for every triangle */
  private readonly corners: number[];
  private readonly at: Vector3[];
  private readonly faces: Vector3[] = [];
  constructor(f: Figure, readonly side: Side) {
    this.root = f.root; this.body = f.meshes.find((m) => m.name === 'm_body')!;
    const { position, skinIndex, skinWeight } = this.body.geometry.attributes, index = this.body.geometry.index!, names = this.body.skeleton.bones.map((b) => b.name), out = side === 'l' ? 1 : -1;
    const beside = (v: number) => { let arm = 0; for (let k = 0; k < 4; k++) if (ARM.test(names[skinIndex.getComponent(v, k)])) arm += skinWeight.getComponent(v, k); return arm < 0.02 && position.getY(v) > 0.55 && position.getY(v) < 1.2 && position.getX(v) * out > -0.02; };
    const near = Array.from({ length: position.count }, (_, v) => beside(v)), place = new Map<number, Vector3>();
    for (let i = 0; i < index.count; i += 3) { const t = [0, 1, 2].map((k) => index.getX(i + k)); if (t.every((v) => near[v])) for (const v of t) { if (!place.has(v)) place.set(v, new Vector3()); this.faces.push(place.get(v)!); } }
    this.corners = [...place.keys()]; this.at = [...place.values()];
  }
  /** the fingers that go through it now */
  through(): Digit[] {
    const { body, root, side, corners, at, faces } = this, j = (n: string) => root.getObjectByName(`${n}_${side}`)!.getWorldPosition(new Vector3());
    root.updateWorldMatrix(true, true); for (const [i, v] of corners.entries()) body.getVertexPosition(v, at[i]).applyMatrix4(body.matrixWorld);
    const wrist = j('hand'), palm = j('middle_01'), close: number[] = [], ray = new Ray(), hit = new Vector3(), way = new Vector3(); for (let i = 0; i < faces.length; i += 3) if (faces[i].distanceToSquared(palm) < 0.04) close.push(i);
    return DIGITS.filter((d) => {
      const [a, b, c] = [1, 2, 3].map((k) => j(`${d}_0${k}`)), bones = [wrist, a, b, c, c.clone().multiplyScalar(1.8).addScaledVector(b, -0.8)];
      return bones.some((end, i) => {
        if (!i) return false; const from = bones[i - 1], long = way.subVectors(end, from).length(); ray.set(from, way.divideScalar(long));
        return close.some((k) => { const h = ray.intersectTriangle(faces[k], faces[k + 1], faces[k + 2], false, hit); return h !== null && h.distanceTo(from) <= long; });
      });
    });
  }
}
