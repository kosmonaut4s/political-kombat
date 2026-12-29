import { beforeEach, describe, expect, it } from 'vitest';
import { sanitizeTips, TIPS } from '@/components/world/ControlTips';
import { CREDITS, useWallet } from '@/store/wallet';

describe('tips for the controls', () => {
  it('keep what has been learned, whatever lies in the browser', () => {
    expect(sanitizeTips({ learned: ['run', 'walk', 'fly', 3] })).toEqual(['walk', 'run']);
    for (const bad of [null, 'x', [], { learned: 'walk' }]) expect(sanitizeTips(bad)).toEqual([]);
    for (const { keys } of TIPS) expect(Object.values(keys).every(Boolean)).toBe(true);
  });
});
describe('credits for a win', () => {
  beforeEach(() => useWallet.getState().reset());
  it('are added, and never more than fit', () => {
    expect(useWallet.getState().earn('boss')).toBe(30); expect(useWallet.getState().credits).toBe(CREDITS.start + 30);
    useWallet.setState({ credits: CREDITS.most - 4 }); expect(useWallet.getState().earn('fight')).toBe(4);
  });
});
