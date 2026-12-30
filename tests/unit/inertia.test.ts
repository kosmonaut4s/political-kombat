import { expect, it } from 'vitest';
import { Inertia } from '@/game/animation/inertia';
import { POSE_SIZE } from '@/game/animation/pose';

it('a single picture that is no number does not stay in the body', () => {
  const i = new Inertia(), pose = (v: number) => new Float32Array(POSE_SIZE).fill(v);
  i.reset(pose(0.1)); i.start(pose(NaN), 14); i.step(pose(NaN), 1);
  i.start(pose(0.2), 14); i.step(pose(0.2), 1);
  for (let n = 0; n < 3; n++) expect(i.step(pose(0.2), 1).every(Number.isFinite)).toBe(true);
  i.start(pose(0.3), 14); i.step(pose(0.3), 1);
  expect(i.step(pose(0.3), 60).every((v) => Math.abs(v - 0.3) < 0.01)).toBe(true);
});
