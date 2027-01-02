import { Object3D } from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import { DEFAULT_AVATAR } from '@/game/characters/storyAvatar';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { Ground } from '@/world/core/Ground';
import type { Mover } from '@/world/core/mover';
import { Others } from '@/world/online/Others';
import { TRAM_DOOR } from '@/world/play/cabin';
import { BESIDE_TRAM } from '@/world/play/climb';

afterEach(() => { vi.unstubAllGlobals(); });

test('what the server says before the city is there is kept until somebody listens, and gone with the server', () => {
  let line!: { onmessage(e: { data: string }): void; onclose(): void };
  vi.stubGlobal('WebSocket', class { static OPEN = 1; constructor() { line = this as unknown as typeof line; } close() {} }); vi.stubGlobal('window', { setTimeout: () => 0 });
  const o = new Others('ws://x', DEFAULT_AVATAR, {} as GameRenderer, new Object3D(), {} as Ground, {} as Mover), say = (m: object) => line.onmessage({ data: JSON.stringify(m) }), votes = Array<number>(10).fill(1);
  o.connect(true); say({ t: 'tally', hour: 5, votes, last: votes }); say({ t: 'daily', day: 7, n: { bear: 2 } });
  expect(o.tally).toEqual({ hour: 5, votes, last: votes }); expect(o.daily).toEqual({ day: 7, n: { bear: 2 } });
  line.onclose(); expect([o.tally, o.daily]).toEqual([null, null]);
});

test('a ride is offered at the door of a tram, but not beside a church, where nobody gets in', () => {
  const offer = (x: number, z: number, [dx, dz]: [number, number] = [BESIDE_TRAM, TRAM_DOOR.z]) => {
    const me = { x: x + dx, y: 0, z: z + dz } as Mover, o = new Others('ws://x', DEFAULT_AVATAR, {} as GameRenderer, new Object3D(), {} as Ground, me);
    Object.assign(o, { mated: true, pillion: true }); (o as unknown as { all: Map<number, object> }).all.set(2, { id: 2, name: 'Boris', post: { kind: 'tram' }, track: { last: { ride: 'tram', x, y: 0, z, heading: 0, speed: 0, grounded: true } } }); return o.lift()?.name;
  };
  expect(offer(1705, -405)).toBe('Boris'); expect(offer(1705, -405, [20, 0])).toBeUndefined();
  // St. Mary's: on both sides of its edge the one who waits or the tram is too near
  expect(offer(1907, -177)).toBeUndefined(); expect(offer(1931, -130)).toBeUndefined();
});
