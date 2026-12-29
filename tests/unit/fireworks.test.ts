import { DataTexture, type DirectionalLight, Group, type Mesh, PerspectiveCamera } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { PROFILES, type QualityId } from '@/game/rendering/quality';
import { WAR_MEMORIAL } from '@/world/city/places';
import { toMemorial } from '@/world/view/city/BuildingsShape';
import { allowed, Fireworks, PLACES, SHOW, WON } from '@/world/view/city/Fireworks';
import { FLIGHT, SHELL, SHELLS, SLOT, STARS, uBurst } from '@/world/view/city/FireworksLook';
import { type Shared, uStill } from '@/world/view/city/shared';

const STEP = 1 / 30;
/** Fireworks without a graphics chip, and somebody who stands there and looks to the west. */
function sky(quality: QualityId = 'HIGH', x = -22, z = 296) {
  const world = new Group(), uCalm = { value: 0 }, lens = new PerspectiveCamera(60, 16 / 9), s = { world, q: PROFILES[quality], uniforms: { uTime: { value: 0 }, uGlow: { value: new DataTexture() }, uCalm, uHaze: { value: null } } } as unknown as Shared;
  const f = new Fireworks(s), [stars, smoke, light] = world.children[0].children as [Mesh, Mesh, DirectionalLight], bursts: { at: number; metres: number; size: number }[] = [];
  let at = 0; f.onBurst = (metres, size) => bursts.push({ at, metres, size });
  lens.position.set(x, 1.6, z); lens.lookAt(x - 1, 1.6, z); lens.updateMatrixWorld();
  const shells = (stars.material as unknown as { uniforms: { uShell: { value: Float32Array } } }).uniforms.uShell.value;
  /** The shells that are in the air, by the numbers the shader gets. */
  const alive = () => Array.from({ length: SHELLS }, (_, i) => shells.subarray(i * SLOT, (i + 1) * SLOT)).filter((v) => v[3] < v[19]);
  const run = (seconds: number, each?: () => void) => { for (let n = Math.round(seconds / STEP); n > 0; n--) { at += STEP; f.update({ time: at, dt: STEP, x, y: 0, z, floor: 0, lens }); each?.(); } };
  const join = (time: number) => { at = time; };
  return { join, f, world, uCalm, stars, smoke, light, bursts, alive, run };
}
afterEach(() => { uStill.value = 0; });

describe('fireworks', () => {
  it('keep away from both memorials, wherever somebody has won', () => {
    for (const [, at, , , size] of SHOW) expect(allowed(PLACES[at][0], PLACES[at][1], size), `${PLACES[at]}: ${size}`).toBe(true);
    let seen = 0;
    for (const [x, z] of [[-22, 296], [-198, 1040], [-330, 40], [120, 300], [-420, 250], [-65, 700]]) {
      const s = sky('HIGH', x, z); s.f.celebrate(x, z);
      // where they burst, with all their stars, and where they come from
      const war = (x: number, z: number) => Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z);
      s.run(60, () => { for (const v of s.alive()) { seen++; expect(toMemorial(v[0], v[2])).toBeGreaterThan(249.9); expect(toMemorial(v[0] + v[4], v[2] + v[6])).toBeGreaterThan(249.9); expect(war(v[0], v[2])).toBeGreaterThan(69.9 + v[15]); expect(war(v[0] + v[4], v[2] + v[6])).toBeGreaterThan(70); } });
    }
    expect(seen).toBeGreaterThan(1000);
  });
  it('come after twenty seconds and then every two minutes, and cost nothing in between', () => {
    const s = sky(); s.run(19.5); expect(s.stars.visible || s.smoke.visible).toBe(false); expect(s.light.intensity).toBe(0);
    s.run(12); expect(s.stars.visible && s.smoke.visible).toBe(true); expect(s.bursts.length).toBeGreaterThan(5);
    let most = 0; s.run(18, () => { most = Math.max(most, s.alive().length); }); expect(most).toBeLessThanOrEqual(SHELLS);
    const crowns = SHOW.filter(([, , kind]) => kind === 'crown').length, shown = s.bursts.length; expect(shown).toBe(SHOW.length + crowns);
    s.run(25); expect(s.stars.visible || s.smoke.visible).toBe(false); expect(s.light.intensity).toBe(0); expect(s.bursts).toHaveLength(shown);
    s.run(95); expect(s.bursts.length).toBeGreaterThan(shown);
  });
  it('are the same for everybody, also for somebody who comes in the middle of a show', () => {
    const a = sky(), b = sky(); a.run(26); b.f.update({ time: 26, dt: STEP, x: -22, y: 0, z: 296, floor: 0, lens: new PerspectiveCamera() }); expect(b.alive()).toHaveLength(0);
    a.run(2); b.join(26); b.run(2); const row = (v: Float32Array) => [v[0], v[1], v[2], v[4], v[6]].map((n) => n.toFixed(3)).join(), seen = new Set(a.alive().map(row)); expect(b.alive().length).toBeGreaterThan(0); for (const v of b.alive()) expect(seen.has(row(v))).toBe(true);
  });
  it('celebrate at once, for six seconds, before whoever looks', () => {
    // Potsdamer Platz is far enough from everything; on Unter den Linden they have to move away from the memorial, but stay in the picture
    for (const [x, z, most] of [[-198, 1040, 170], [120, 300, 360]]) {
      const s = sky('HIGH', x, z); s.f.celebrate(x, z); s.run(STEP); expect(s.stars.visible).toBe(true);
      s.run(7, () => { for (const v of s.alive()) expect(Math.abs(Math.atan2(v[2] - z, x - v[0]))).toBeLessThan(0.76); });
      expect(s.bursts).toHaveLength(WON.length + 1); expect(s.bursts[0].at).toBeLessThan(1); expect(s.bursts.at(-1)!.at).toBeLessThan(6);
      for (const { metres } of s.bursts) expect(metres).toBeLessThan(most);
    }
  });
  it('light up what stands below, but never in a row that hurts the eyes', () => {
    const s = sky(); let most = 0; s.run(48, () => { most = Math.max(most, s.light.intensity); }); expect(most).toBeGreaterThan(0.8);
    // three flashes in a second are the limit for people with photosensitive epilepsy
    const at = s.bursts.filter((b) => b.size > 20).map((b) => b.at); for (let i = 3; i < at.length; i++) expect(at[i] - at[i - 3]).toBeGreaterThan(1);
  });
  it('fall silent at the memorial', () => {
    const s = sky(); s.run(27); expect(s.stars.visible).toBe(true);
    s.uCalm.value = 0.3; s.run(STEP); expect(s.stars.visible || s.smoke.visible).toBe(false); expect(uBurst.value.every((v) => v.w === 0)).toBe(true);
    const n = s.bursts.length; s.f.celebrate(-22, 296); s.run(200); expect(s.bursts).toHaveLength(n);
  });
  it('are slow and golden for whoever asks for little motion, without any flash', () => {
    uStill.value = 1; const s = sky('HIGH', 120, 300); s.f.celebrate(120, 300);
    s.run(60, () => { expect(s.light.intensity).toBe(0); for (const v of s.alive()) expect(v[11]).toBe(SHELL.willow); }); expect(s.bursts.length).toBeGreaterThan(3);
  });
  it('are smaller for weak devices, and give everything back', () => {
    const s = sky('LOW'); s.run(28); expect(s.smoke.visible).toBe(false); expect(s.light.visible).toBe(false); expect(STARS.LOW * 3).toBeLessThanOrEqual(STARS.HIGH);
    expect((s.stars.geometry as unknown as { instanceCount: number }).instanceCount % STARS.LOW).toBe(0);
    s.f.dispose(); expect(s.world.children).toHaveLength(0);
  });
  it('sink for as long as they can be seen', () => { for (const [brake, sink, trail, life] of Object.values(FLIGHT)) { expect(brake * sink).toBeGreaterThan(0); expect(trail).toBeLessThan(life); } });
});
