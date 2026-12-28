import type { ShaderMaterial, Vector4 } from 'three';
import { afterEach, expect, it } from 'vitest';
import { Disposer } from '@/game/arenas/kit';
import { uStill } from '@/world/view/city/shared';
import { dome } from '@/world/view/city/SkyDome';

afterEach(() => { uStill.value = 0; });

it('has thunderstorms, and none at all for whoever asks for little motion', () => {
  const sky = dome(new Disposer(), { uTime: { value: 0 }, uCalm: { value: 0 } }), bolt = (sky.mesh.material as ShaderMaterial).uniforms.uBolt.value as Vector4;
  const brightest = () => { let most = 0; for (let t = 0; t < 120; t += 0.05) { sky.update(t); most = Math.max(most, bolt.w); } return most; };
  expect(brightest()).toBeGreaterThan(0.5);
  uStill.value = 1; expect(brightest()).toBe(0);
});
