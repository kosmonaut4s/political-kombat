import { describe, expect, it } from 'vitest';
import { detectPadKind, noteDevice, noteGamepad, useDevice } from '@/app/device';
import { HINT_KEYS, HINT_LABEL, PAD_FACES } from '@/components/ui/HintBar';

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

describe('gamepad family detection', () => {
  it('recognises Xbox and PlayStation pads from their id', () => {
    expect(detectPadKind('Xbox 360 Controller (XInput STANDARD GAMEPAD Vendor: 045e Product: 028e)')).toBe('xbox');
    expect(detectPadKind('Xbox Wireless Controller')).toBe('xbox');
    expect(detectPadKind('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('playstation');
    expect(detectPadKind('Wireless Controller')).toBe('playstation');
    expect(detectPadKind('Pro Controller (Vendor: 057e)')).toBe('generic');
  });
  it('notes the pad family live when a pad is used', () => {
    noteGamepad('Xbox Wireless Controller');
    expect(useDevice.getState()).toMatchObject({ device: 'gamepad', pad: 'xbox' });
    noteGamepad('DualShock 4');
    expect(useDevice.getState().pad).toBe('playstation');
    noteDevice('keyboard'); expect(useDevice.getState().device).toBe('keyboard');
  });
  it('Xbox faces carry the real colours, PlayStation the symbols', () => {
    expect(PAD_FACES.xbox.confirm).toEqual({ text: 'A', color: '#52b043' });
    expect(PAD_FACES.xbox.back.color).toBe('#e81123');
    expect(PAD_FACES.xbox.x.color).toBe('#0078d7');
    expect(PAD_FACES.xbox.y.color).toBe('#ffb900');
    expect(PAD_FACES.playstation.confirm.text).toBe('✕');
    expect(PAD_FACES.playstation.back.text).toBe('○');
    expect(PAD_FACES.playstation.x.text).toBe('□');
    expect(PAD_FACES.playstation.y.text).toBe('△');
  });
});
