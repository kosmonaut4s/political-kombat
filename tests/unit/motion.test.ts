import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attackClip, SCENE_ANIMS, sceneClip, STANCES } from '@/game/animation/clips';
import { DANCES, guardLife, STAND_IN } from '@/game/animation/life';
import { type Motion, motion, motionLength, sampleMotion, setMotion } from '@/game/animation/motion';
import { P, POSE_SIZE, sampleClip } from '@/game/animation/pose';
import { recordedStrike, STRIKES } from '@/game/animation/strikes';
import { ROSTER } from '@/game/characters/roster';

const file = (n: string) => readFileSync(new URL(`../../public/assets/motion/${n}`, import.meta.url));
const index = JSON.parse(file('motion.json').toString()) as { scale: { length: number; angle: number }; clips: Record<string, Motion> };
const raw = file('motion.bin'), samples = new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
const empty = { scale: { length: 1, angle: 1 }, clips: {} };
const clips = Object.entries(index.clips);

beforeAll(() => setMotion(index, samples));
afterAll(() => setMotion(empty, new Int16Array()));

describe('recorded movements', () => {
  it('the index fits the data', () => {
    let end = 0;
    for (const [id, m] of clips) { expect(m.at, id).toBe(end); end += m.n * m.ch.length; expect(Math.max(...m.ch), id).toBeLessThan(POSE_SIZE); }
    expect(end).toBe(samples.length);
  });
  it.each(clips)('%s stays finite and moves without jumps', (_id, m) => {
    const last = new Float32Array(POSE_SIZE), now = new Float32Array(POSE_SIZE), step = 1 / 60, repeats = m.kind === 'cycle' || m.kind === 'sway' || m.kind === 'bounce' || m.loop !== undefined;
    sampleMotion(last, m, 0);
    for (let t = step; t < motionLength(m) * (repeats ? 2 : 1); t += step) {
      sampleMotion(now, m, t);
      for (let i = 0; i < POSE_SIZE; i++) if (!Number.isFinite(now[i])) throw new Error(`channel ${i} at ${t}`);
      // hips and hands: nobody covers more than 25 centimetres in a sixtieth of a second
      for (const c of [P.hipX, P.lhX, P.rhX, P.lfX, P.rfX]) expect(Math.hypot(now[c] - last[c], now[c + 1] - last[c + 1], now[c + 2] - last[c + 2]), `${c} at ${t.toFixed(2)}`).toBeLessThan(0.25);
      last.set(now);
    }
  });
  it.each(clips.filter(([, m]) => m.kind === 'cycle' || m.kind === 'sway' || m.kind === 'bounce' || m.loop !== undefined))('%s runs on at its seam as if it had none', (_id, m) => {
    const start = m.kind === 'act' ? Math.round((m.loop ?? 0) * m.fps) : 0, at = (i: number) => sampleMotion(new Float32Array(POSE_SIZE), m, i / m.fps);
    const step = (a: Float32Array, b: Float32Array) => Math.max(...[P.hipX, P.lhX, P.rhX, P.lfX, P.rfX].map((c) => Math.hypot(a[c] - b[c], a[c + 1] - b[c + 1], a[c + 2] - b[c + 2])));
    let usual = 0;
    for (let i = start; i + 1 < m.n; i++) usual = Math.max(usual, step(at(i), at(i + 1)));
    expect(step(at(m.n - 1), at(start))).toBeLessThanOrEqual(usual * 1.05 + 0.002);
  });
  it('every recording is used and every fighter has an entrance and a victory', () => {
    const known = (id: string) => !!motion(id) || SCENE_ANIMS.includes(id) || id in DANCES;
    for (const c of ROSTER) for (const id of [c.intro, c.victory, c.defeat]) expect(known(id), `${c.id}: ${id}`).toBe(true);
    for (const u of Object.values(STRIKES)) expect(motion(u.clip)?.kind, u.clip).toBe('strike');
  });
  it('drawn scenes stand in when the recordings are missing', () => {
    setMotion(empty, new Int16Array());
    try {
      for (const c of ROSTER) for (const id of [c.intro, c.victory, c.defeat]) if (!(id in DANCES)) expect(SCENE_ANIMS, `${c.id}: ${id}`).toContain(STAND_IN[id] ?? id);
      expect(recordedStrike('jab', attackClip('jab', 'guard', { s: 7, a: 3, r: 10, T: 20 }), { s: 7, a: 3, r: 10, T: 20 })).toBeNull();
      const p = STANCES.guard.slice();
      guardLife(p, 'steady', 1.3);
      expect([...p].every(Number.isFinite)).toBe(true);
    } finally { setMotion(index, samples); }
  });
  it('a recorded blow still lands where the hit box is', () => {
    for (const [id, use] of Object.entries(STRIKES)) {
      if (!use.limb || (use.fix ?? 1) < 1) continue;
      const t = { s: 10, a: 4, r: 18, T: 32 }, drawn = attackClip(id, 'guard', t), real = recordedStrike(id, drawn, t);
      expect(real, id).not.toBeNull();
      const a = sampleClip(new Float32Array(POSE_SIZE), drawn, t.s), b = sampleClip(new Float32Array(POSE_SIZE), real!, t.s), c = { lh: P.lhX, rh: P.rhX, lf: P.lfX, rf: P.rfX }[use.limb];
      expect(Math.hypot(a[c] - b[c], a[c + 1] - b[c + 1], a[c + 2] - b[c + 2]), id).toBeLessThan(0.05);
    }
  });
  it('every drawn scene can be played in every stance', () => {
    for (const id of SCENE_ANIMS) for (const s of Object.keys(STANCES) as (keyof typeof STANCES)[]) expect([...sampleClip(new Float32Array(POSE_SIZE), sceneClip(id, s), 30)].every(Number.isFinite), id).toBe(true);
  });
});
