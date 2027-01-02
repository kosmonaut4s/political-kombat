import { Object3D } from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import { DEFAULT_AVATAR } from '@/game/characters/storyAvatar';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { Ground } from '@/world/core/Ground';
import type { Mover } from '@/world/core/mover';
import { Others } from '@/world/online/Others';

afterEach(() => { vi.unstubAllGlobals(); });

test('what the server says before the city is there is kept until somebody listens, and gone with the server', () => {
  let line!: { onmessage(e: { data: string }): void; onclose(): void };
  vi.stubGlobal('WebSocket', class { static OPEN = 1; constructor() { line = this as unknown as typeof line; } close() {} }); vi.stubGlobal('window', { setTimeout: () => 0 });
  const o = new Others('ws://x', DEFAULT_AVATAR, {} as GameRenderer, new Object3D(), {} as Ground, {} as Mover), say = (m: object) => line.onmessage({ data: JSON.stringify(m) }), votes = Array<number>(10).fill(1);
  o.connect(true); say({ t: 'tally', hour: 5, votes, last: votes }); say({ t: 'daily', day: 7, n: { bear: 2 } });
  expect(o.tally).toEqual({ hour: 5, votes, last: votes }); expect(o.daily).toEqual({ day: 7, n: { bear: 2 } });
  line.onclose(); expect([o.tally, o.daily]).toEqual([null, null]);
});
