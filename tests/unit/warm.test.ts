import { BoxGeometry, Group, Mesh, MeshDepthMaterial, MeshStandardMaterial, type PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CityView } from '@/world/view/city/CityView';

/** Only what `warm` needs of the city, with a device that has every shader ready at once and notes what it was asked for. */
function city() {
  const prepare = vi.fn(async () => {}), world = new Group(), proto = CityView.prototype as unknown as { warm(lens: PerspectiveCamera, rush?: boolean): Promise<void>; dim: unknown };
  const fake = { shared: { q: { id: 'HIGH' } }, gr: { gl: { getRenderTarget: () => null, setRenderTarget: () => {} }, prepare }, world, scene: { children: [world], fog: null }, moon: { castShadow: true }, shade: new MeshDepthMaterial(), known: new WeakMap(), busy: new Map(), keep: (CityView.prototype as unknown as { keep: unknown }).keep, free: (CityView.prototype as unknown as { free: unknown }).free, seen: new WeakMap(), held: new Map(), warming: 0, dim: proto.dim };
  return { world, prepare, fake, warm: (rush = true) => proto.warm.call(fake as never, null as never, rush) };
}

describe('the shaders of the city', () => {
  it('are made once for one look, and nothing that has this look is drawn before: the hover car is of many pieces, and one of them would be enough to stop the picture', async () => {
    const { world, prepare, warm, fake } = city(), look = new MeshStandardMaterial(), a = new Mesh(new BoxGeometry(), look), b = new Mesh(new BoxGeometry(), look); world.add(a, b);
    const wait = warm(); expect(a.layers.mask).toBe(0); expect(b.layers.mask).toBe(0); await wait;
    expect(a.layers.mask).toBe(1); expect(b.layers.mask).toBe(1); expect(fake.held.size).toBe(0); expect(prepare).toHaveBeenCalledTimes(1); expect(fake.warming).toBe(0); await warm(); expect(prepare).toHaveBeenCalledTimes(1);
  });
  it('are not made anew for a look that is only marked as changed: three.js does that in every picture with glass seen from both sides, and the loading screen would never end', async () => {
    const { world, prepare, warm } = city(), look = new MeshStandardMaterial(); world.add(new Mesh(new BoxGeometry(), look)); await warm();
    for (let i = 0; i < 5; i++) { look.needsUpdate = true; await warm(); } expect(prepare).toHaveBeenCalledTimes(1);
    look.defines = { ...look.defines, DETAIL: 1 }; look.needsUpdate = true; await warm(); expect(prepare).toHaveBeenCalledTimes(2);
  });
  it('are ready before something that has left the city meanwhile is thrown away: the picture would stand still until then', async () => {
    const { world, warm, fake } = city(), look = new MeshStandardMaterial(), a = new Mesh(new BoxGeometry(), look), gone = vi.fn(); look.addEventListener('dispose', gone); world.add(a);
    const wait = warm(); world.remove(a); look.dispose(); expect(gone).not.toHaveBeenCalled(); await wait; expect(gone).toHaveBeenCalledTimes(1); expect(fake.busy.size).toBe(0); look.dispose(); expect(gone).toHaveBeenCalledTimes(2);
  });
  it('are waited for by the look that was there at first, when something gets another one meanwhile, as after a change of the graphics level: otherwise all that comes later would stay hidden', async () => {
    const { world, warm, fake } = city(), all = [0, 1, 2].map(() => new Mesh(new BoxGeometry(), new MeshStandardMaterial())); world.add(...all);
    const wait = warm(false); all[1].material = new MeshStandardMaterial(); await wait; expect(all.map((m) => m.layers.mask)).toEqual([1, 1, 1]); expect(fake.held.size).toBe(0); expect(fake.busy.size).toBe(0);
  });
  it('are made anew for the lowest level, which has fewer lights, and are still there on the way back', async () => {
    const { world, prepare, warm, fake } = city(), again = () => { world.clear(); world.add(new Mesh(new BoxGeometry(), look)); return warm(); }, look = new MeshStandardMaterial(); await again();
    fake.shared.q.id = 'LOW'; await again(); expect(prepare).toHaveBeenCalledTimes(2); fake.shared.q.id = 'HIGH'; await again(); expect(prepare).toHaveBeenCalledTimes(2);
  });
  it('begin with the first house that comes, once, and not only when the whole city stands: the graphics driver needs longer for that of the houses than for all pictures', () => {
    const warm = vi.fn(async () => {}), build = vi.fn(), fake = { layers: [{ add: () => {} }], due: [], eye: { x: NaN, z: NaN }, build, warm, begun: false }, add = (cx: number) => CityView.prototype.add.call(fake as never, { cx, cz: 0 } as never);
    add(0); expect(build).toHaveBeenCalledTimes(1); expect(warm).toHaveBeenCalledTimes(1); expect(build.mock.invocationCallOrder[0]).toBeLessThan(warm.mock.invocationCallOrder[0]); add(1); expect(warm).toHaveBeenCalledTimes(1);
  });
  it('are made for the shadow as well, and the mesh keeps its own look', async () => {
    const { world, prepare, warm } = city(), look = new MeshStandardMaterial(), a = new Mesh(new BoxGeometry(), look); a.castShadow = true; world.add(a); await warm();
    expect(prepare).toHaveBeenCalledTimes(2); expect(a.material).toBe(look); expect(a.layers.mask).toBe(1);
  });
});
