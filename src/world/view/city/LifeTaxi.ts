import { BoxGeometry, Euler, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { Cab } from '../../play/seat';

/** Where the eyes of the robot are on the front of the car. */
const EYES = [0.42, 1.5, 1.88] as const;
/** So many can be there at once, the own one and those of the others. */
export const CABS = 6;
/** The two upright eyes of the robot, which it keeps as a car: they open once all of it is in its place. How it gets there is in CarsFold. */
export function makeTaxi(d: Disposer): { group: Group; show(cabs: readonly Cab[], time: number): void } {
  const group = new Group(), look = d.add(new MeshBasicMaterial()), eyes = d.add(new InstancedMesh(d.add(new BoxGeometry(0.11, 0.42, 0.05)), look, 2 * CABS)); look.color.setRGB(0.35, 2.4, 3); eyes.frustumCulled = false; group.add(eyes);
  const whole = new Matrix4(), one = new Matrix4(), at = new Vector3(), q = new Quaternion(), size = new Vector3(), lie = new Euler(0, 0, 0, 'YXZ');
  return {
    group,
    show(cabs, time) {
      let e = 0;
      for (const t of cabs) {
        if (t.morph < 1 || t.solid <= 0.4 || e + 2 > CABS * 2) continue;
        // now and then it blinks, like all of them
        whole.compose(at.set(t.x, t.y, t.z), q.setFromEuler(lie.set(t.pitch, t.yaw, t.bank)), size.setScalar(1)); const blink = Math.abs(Math.sin(time * 0.63)) > 0.985 ? 0.1 : 1; q.identity();
        for (const i of [0, 1]) eyes.setMatrixAt(e++, one.compose(at.set((i ? 1 : -1) * EYES[0], EYES[1], EYES[2]), q, size.set(1, blink * t.solid, 1)).premultiply(whole));
      }
      eyes.count = e; eyes.visible = e > 0; if (e) eyes.instanceMatrix.needsUpdate = true;
    },
  };
}
