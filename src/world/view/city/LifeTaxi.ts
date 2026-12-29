import { BoxGeometry, Group, InstancedMesh, MathUtils, Matrix4, MeshBasicMaterial, Quaternion, Vector3, Euler } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import type { Taxi } from '../../guide/Taxi';

/** Parts that fly from the robot to the car, half the car, and where its eyes are. */
const PARTS = 54, W = 0.98, H = 1.3, L = 2.35, EYES = [0.42, 0.62, 2.44] as const;

/** Panels that fly out of the robot and close around the car, and then the two eyes of the robot on its front. */
export function makeTaxi(d: Disposer): { group: Group; show(t: Taxi, time: number): void } {
  const r = new Rng(815), group = new Group(), panel = canvasTexture(d, 128, 128, (c, w, h) => {
    c.fillStyle = '#0a1420'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6ff6ff'; c.lineWidth = 9; c.strokeRect(7, 7, w - 14, h - 14); c.strokeStyle = '#1d5f78'; c.lineWidth = 4; c.beginPath(); c.moveTo(24, 92); c.lineTo(60, 92); c.lineTo(92, 40); c.lineTo(104, 40); c.stroke();
  });
  const parts = new InstancedMesh(d.add(new BoxGeometry(1, 1, 1)), d.add(new MeshBasicMaterial({ map: panel })), PARTS), eyes = new InstancedMesh(d.add(new BoxGeometry(0.2, 0.26, 0.05)), d.add(new MeshBasicMaterial({ color: [0.35, 2.4, 3] as never })), 2);
  eyes.material.color.setRGB(0.35, 2.4, 3); for (const m of [parts, eyes]) { d.add(m); m.frustumCulled = false; group.add(m); }
  const all = Array.from({ length: PARTS }, (_, i) => {
    // roof, floor, both sides, front and back, as many as they are large
    const face = i % 9, u = r.range(-1, 1), v = r.range(-1, 1), side = i % 2 ? 1 : -1, to = face < 3 ? [u * W * 0.8, H, v * L * 0.6] : face < 7 ? [side * W, (u * 0.5 + 0.5) * H * 0.8 + 0.1, v * L] : [u * W * 0.8, (v * 0.5 + 0.5) * H * 0.6 + 0.1, side * L];
    return { from: new Vector3(r.range(-0.2, 0.2), r.range(0.1, 0.45), r.range(-0.3, 0.3)), to: new Vector3(...to), size: face < 3 ? [0.7, 0.05, 0.9] : face < 7 ? [0.05, 0.5, 0.9] : [0.7, 0.4, 0.05], late: r.next() * 0.4, swing: r.range(0.8, 2.2), turn: new Euler(r.range(-5, 5), r.range(-5, 5), r.range(-5, 5)) };
  });
  const whole = new Matrix4(), one = new Matrix4(), at = new Vector3(), q = new Quaternion(), size = new Vector3(), lie = new Euler(0, 0, 0, 'YXZ'), spin = new Euler();
  return {
    group,
    show(t, time) {
      group.visible = t.morph > 0; if (!group.visible) return;
      whole.compose(at.set(t.x, t.y, t.z), q.setFromEuler(lie.set(t.pitch, t.yaw, t.bank)), size.setScalar(1));
      parts.visible = t.solid < 1;
      if (parts.visible) {
        all.forEach((p, i) => {
          const k = MathUtils.clamp((t.morph - p.late) / 0.6, 0, 1), e = MathUtils.smoothstep(k, 0, 1), out = Math.sin(Math.PI * e), a = out * 1.4;
          at.lerpVectors(p.from, p.to, e); at.multiplyScalar(1 + out * p.swing * 0.7); at.set(at.x * Math.cos(a) + at.z * Math.sin(a), at.y + out * 0.5, at.z * Math.cos(a) - at.x * Math.sin(a));
          const s = Math.min(1, k * 6) * (0.25 + 0.75 * e) * (1 - t.solid); q.setFromEuler(spin.set(p.turn.x * out, p.turn.y * out, p.turn.z * out)); size.set(p.size[0] * s, p.size[1] * s, p.size[2] * s);
          parts.setMatrixAt(i, one.compose(at, q, size).premultiply(whole));
        });
        parts.instanceMatrix.needsUpdate = true;
      }
      // now and then it blinks, like all of them
      const blink = Math.abs(Math.sin(time * 0.63)) > 0.985 ? 0.1 : 1; q.identity(); eyes.visible = t.solid > 0.4;
      for (const i of [0, 1]) eyes.setMatrixAt(i, one.compose(at.set((i ? 1 : -1) * EYES[0], EYES[1], EYES[2]), q, size.set(1, blink * t.solid, 1)).premultiply(whole));
      eyes.instanceMatrix.needsUpdate = true;
    },
  };
}
