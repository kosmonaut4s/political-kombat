import { BoxGeometry, Group, InstancedMesh, MathUtils, Matrix4, MeshBasicMaterial, Quaternion, Vector3, Euler } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import type { Cab } from '../../play/seat';

/** Parts that fly from the robot to the car, half the car, and where its eyes are. */
const PARTS = 54, W = 1.1, H = 2.5, L = 1.85, EYES = [0.42, 1.5, 1.88] as const;

/** So many can be there at once, the own one and those of the others. */
export const CABS = 6;
/** Panels that fly out of the robot and close around the car, and then the two upright eyes of the robot on its front. */
export function makeTaxi(d: Disposer): { group: Group; show(cabs: readonly Cab[], time: number): void } {
  const r = new Rng(815), group = new Group(), panel = canvasTexture(d, 128, 128, (c, w, h) => {
    // a plate like those of the robot: white, the orange stripe, and light along its edge
    c.fillStyle = '#8f919b'; c.fillRect(0, 0, w, h); c.fillStyle = '#c2480c'; c.fillRect(0, 78, w, 26); c.strokeStyle = '#1a1c22'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 40); c.lineTo(52, 40); c.lineTo(66, 26); c.lineTo(w, 26); c.stroke(); c.strokeStyle = '#6ff6ff'; c.lineWidth = 7; c.strokeRect(4, 4, w - 8, h - 8);
  });
  const parts = new InstancedMesh(d.add(new BoxGeometry(1, 1, 1)), d.add(new MeshBasicMaterial({ map: panel })), PARTS * CABS), eyes = new InstancedMesh(d.add(new BoxGeometry(0.11, 0.42, 0.05)), d.add(new MeshBasicMaterial({ color: [0.35, 2.4, 3] as never })), 2 * CABS);
  eyes.material.color.setRGB(0.35, 2.4, 3); for (const m of [parts, eyes]) { d.add(m); m.frustumCulled = false; group.add(m); }
  const all = Array.from({ length: PARTS }, (_, i) => {
    // roof, floor, both sides, front and back, as many as they are large
    const face = i % 9, u = r.range(-1, 1), v = r.range(-1, 1), side = i % 2 ? 1 : -1, to = face < 3 ? [u * W * 0.8, H, v * L * 0.6] : face < 7 ? [side * W, (u * 0.5 + 0.5) * H * 0.8 + 0.1, v * L] : [u * W * 0.8, (v * 0.5 + 0.5) * H * 0.6 + 0.1, side * L];
    return { from: new Vector3(r.range(-0.2, 0.2), r.range(0.1, 0.45), r.range(-0.3, 0.3)), to: new Vector3(...to), size: face < 3 ? [0.7, 0.05, 0.9] : face < 7 ? [0.05, 0.5, 0.9] : [0.7, 0.4, 0.05], late: r.next() * 0.4, swing: r.range(0.8, 2.2), turn: new Euler(r.range(-5, 5), r.range(-5, 5), r.range(-5, 5)) };
  });
  const whole = new Matrix4(), one = new Matrix4(), at = new Vector3(), q = new Quaternion(), size = new Vector3(), lie = new Euler(0, 0, 0, 'YXZ'), spin = new Euler();
  return {
    group,
    show(cabs, time) {
      let n = 0, e = 0;
      for (const t of cabs) {
        if (t.morph <= 0 || e + 2 > CABS * 2) continue;
        whole.compose(at.set(t.x, t.y, t.z), q.setFromEuler(lie.set(t.pitch, t.yaw, t.bank)), size.setScalar(1));
        if (t.solid < 1) for (const p of all) {
          const k = MathUtils.clamp((t.morph - p.late) / 0.6, 0, 1), e = MathUtils.smoothstep(k, 0, 1), out = Math.sin(Math.PI * e), a = out * 1.4;
          at.lerpVectors(p.from, p.to, e); at.multiplyScalar(1 + out * p.swing * 0.7); at.set(at.x * Math.cos(a) + at.z * Math.sin(a), at.y + out * 0.5, at.z * Math.cos(a) - at.x * Math.sin(a));
          const s = Math.min(1, k * 6) * (0.25 + 0.75 * e) * (1 - t.solid); q.setFromEuler(spin.set(p.turn.x * out, p.turn.y * out, p.turn.z * out)); size.set(p.size[0] * s, p.size[1] * s, p.size[2] * s);
          parts.setMatrixAt(n++, one.compose(at, q, size).premultiply(whole));
        }
        // now and then it blinks, like all of them
        if (t.solid <= 0.4) continue;
        const blink = Math.abs(Math.sin(time * 0.63)) > 0.985 ? 0.1 : 1; q.identity();
        for (const i of [0, 1]) eyes.setMatrixAt(e++, one.compose(at.set((i ? 1 : -1) * EYES[0], EYES[1], EYES[2]), q, size.set(1, blink * t.solid, 1)).premultiply(whole));
      }
      for (const [m, count] of [[parts, n], [eyes, e]] as const) { m.count = count; m.visible = count > 0; if (count) m.instanceMatrix.needsUpdate = true; }
    },
  };
}
