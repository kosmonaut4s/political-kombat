import { describe, expect, it } from 'vitest';
import { noteDevice, useDevice } from '@/app/device';
import { HINT_KEYS, HINT_LABEL } from '@/components/ui/HintBar';

describe('device-aware button hints', () => {
  it('switches the active device live', () => {
    noteDevice('gamepad'); expect(useDevice.getState().device).toBe('gamepad');
    noteDevice('keyboard'); expect(useDevice.getState().device).toBe('keyboard');
    noteDevice('touch'); expect(useDevice.getState().device).toBe('touch');
  });
  it('names confirm/back per device as bound in menuNav', () => {
    expect(HINT_KEYS.confirm).toEqual({ touch: 'Tippen', keyboard: 'Enter', gamepad: 'A / ✕' });
    expect(HINT_KEYS.back.keyboard).toBe('Esc');
    expect(HINT_KEYS.back.gamepad).toBe('B / ○');
    expect(HINT_KEYS.pause.gamepad).toBe('Start');
  });
  it('every hint has a label and a key for every device', () => {
    for (const [hint, keys] of Object.entries(HINT_KEYS)) {
      expect(HINT_LABEL[hint as keyof typeof HINT_LABEL]).toBeTruthy();
      for (const d of ['touch', 'keyboard', 'gamepad'] as const) expect(keys[d]).toBeTruthy();
    }
  });
});
