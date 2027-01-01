import { Texture } from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Shared } from '../../src/world/view/city/shared';

const asked = vi.hoisted(() => [] as { url: string; size: number; come(t: Texture): void; fail(): void }[]);
vi.mock('../../src/game/engine/assets', () => ({ readSheet: (url: string, _: boolean, size: number) => new Promise<Texture>((come, no) => { asked.push({ url, size, come, fail: () => no(new Error('offline')) }); }) }));
vi.mock('../../src/services/assetUrl', () => ({ assetUrl: (path: string) => path }));
const { shSharpen, shUniforms } = await import('../../src/world/view/city/BuildingsShops');

const city = (id: string) => ({ q: { id }, gr: { upload: () => Promise.resolve() } }) as unknown as Shared, settle = () => new Promise((r) => { setTimeout(r); });
beforeEach(() => { asked.length = 0; vi.spyOn(console, 'warn').mockImplementation(() => undefined); });

it('the shops become sharp when somebody chooses a higher level, and stay so on a lower one', async () => {
  const s = city('LOW'), u = shUniforms(s), small = new Texture(), large = new Texture(), let_go = vi.spyOn(small, 'dispose');
  expect(asked.map((a) => a.size)).toEqual([0.5, 0.5]); asked[0].come(small); await settle(); expect(u.uShopBack.value).toBe(small);
  s.q = { id: 'HIGH' } as Shared['q']; shSharpen(s, u); expect(asked.slice(2).map((a) => a.size)).toEqual([1, 1]);
  expect(u.uShopBack.value).toBe(small); asked[2].come(large); await settle(); expect(u.uShopBack.value).toBe(large); expect(let_go).toHaveBeenCalledOnce();
  s.q = { id: 'LOW' } as Shared['q']; shSharpen(s, u); s.q = { id: 'ULTRA' } as Shared['q']; shSharpen(s, u); expect(asked).toHaveLength(4);
});

it('the sharp picture wins, whichever comes first, and nothing comes into houses that are gone', async () => {
  const s = city('LOW'), u = shUniforms(s), [small, large, late, other] = [0, 1, 2, 3].map(() => new Texture()), gone = vi.spyOn(small, 'dispose');
  s.q = { id: 'HIGH' } as Shared['q']; shSharpen(s, u);
  asked[0].come(small); await settle(); expect(u.uShopBack.value).not.toBe(small); expect(gone).toHaveBeenCalledOnce(); asked[2].come(large); await settle(); expect(u.uShopBack.value).toBe(large);
  asked[3].come(late); await settle(); asked[1].come(other); await settle(); expect(u.uShopFront.value).toBe(late);
  const v = shUniforms(s), black = v.uShopBack.value, lost = new Texture(), away = vi.spyOn(lost, 'dispose'); (black as Texture).dispose(); asked[4].come(lost); await settle(); expect(v.uShopBack.value).toBe(black); expect(away).toHaveBeenCalledOnce();
});

it('a picture that does not arrive is asked for again with the next level', async () => {
  const s = city('HIGH'), u = shUniforms(s); asked[0].fail(); await settle(); shSharpen(s, u); expect(asked).toHaveLength(3); expect(asked[2].url).toContain('back');
});
