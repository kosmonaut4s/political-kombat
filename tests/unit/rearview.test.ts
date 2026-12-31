import { Matrix4, Mesh, PlaneGeometry, Scene, Texture, Vector3, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { PROFILES } from '@/game/rendering/quality';
import { CABINS, frameOf, postOf } from '@/world/play/cabin';
import { CARS } from '@/world/play/seat';
import { hangs, RearView } from '@/world/view/city/RearView';

describe('the mirror under the roof of a car', () => {
  it('hangs before the eyes of whoever drives, inside, and shows them the way back', () => {
    for (const [i, kind] of CARS.entries()) {
      const { hip } = postOf(kind)!, roof = CABINS[i][3], { at, turn, stem } = hangs(roof, hip), eye = new Vector3(hip[0], hip[1] + 0.68, hip[2] + 0.1), spot = new Vector3(...at);
      const ray = spot.clone().sub(eye), up = Math.asin(ray.y / ray.length()) * 57.3; expect(Math.abs(up), kind).toBeLessThan(25); expect(at[1] + stem, kind).toBeCloseTo(roof, 6); expect(at[2], kind).toBeLessThan(CABINS[i][0] + 0.45);
      // what the eye sees in it lies behind the car, not at its side
      const back = ray.setY(0).normalize().reflect(new Vector3(Math.sin(turn), 0, Math.cos(turn))); expect(back.z, kind).toBeLessThan(-0.95);
    }
  });
  it('looks back from behind the tail, only while somebody looks into it, and not in every picture', () => {
    expect(RearView.of(PROFILES.LOW)).toBeNull();
    const rear = RearView.of(PROFILES.HIGH)!, scene = new Scene(), inside = new Mesh(new PlaneGeometry()), seen: { at: Vector3; way: Vector3; inside: boolean }[] = [];
    const gl = { shadowMap: { autoUpdate: true }, getRenderTarget: () => null, setRenderTarget: () => {}, clear: () => {}, render: (_s: Scene, lens: import('three').PerspectiveCamera) => { seen.push({ at: lens.position.clone(), way: lens.getWorldDirection(new Vector3()), inside: inside.visible }); } } as unknown as WebGLRenderer;
    rear.render(gl, scene, 5, [inside]); expect(seen).toHaveLength(0); expect(rear.on).toBe(false);
    // a car that drives to +x, on ground that is 5 metres high
    const frame = frameOf({ x: 100, y: 5, z: 20, yaw: Math.PI / 2, pitch: 0, bank: 0 }, new Matrix4()); for (let i = 0; i < 4; i++) { rear.aim(frame, 2, 1.2); rear.render(gl, scene, 5, [inside]); }
    expect(seen).toHaveLength(2); const [{ at, way }] = seen; expect(at.x).toBeCloseTo(97.9, 5); expect(at.y).toBeCloseTo(1.2, 5); expect(at.z).toBeCloseTo(20, 5); expect(way.x).toBeCloseTo(-1, 5);
    expect(seen[0].inside).toBe(false); expect(inside.visible).toBe(true); expect(gl.shadowMap.autoUpdate).toBe(true); expect(rear.on).toBe(true);
    expect((rear.look.map as Texture).repeat.x).toBe(-1); rear.render(gl, scene, 5, [inside]); expect(rear.on).toBe(false); rear.dispose();
  });
});
