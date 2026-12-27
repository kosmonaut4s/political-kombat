import { create } from 'zustand';
import type { Device } from '@/game/input/InputManager';

/** Which family the gamepad in use belongs to; decides the round button faces in the hints. */
export type PadKind = 'xbox' | 'playstation' | 'generic';
/** Xbox pads say so (or carry Microsoft's vendor id 045e), PlayStation pads are DualShock/DualSense (Sony 054c). */
export function detectPadKind(id: string): PadKind {
  const s = id.toLowerCase();
  if (/xbox|xinput|045e|microsoft/.test(s)) return 'xbox';
  if (/playstation|dualshock|dualsense|054c|sony|wireless controller/.test(s)) return 'playstation';
  return 'generic';
}

interface DeviceStore { device: Device; pad: PadKind; set: (d: Device) => void; setPad: (p: PadKind) => void }
/** Last input device used anywhere (menus and fight); button hints follow it live. */
export const useDevice = create<DeviceStore>((set) => ({
  device: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard',
  pad: 'generic',
  set: (device) => set((s) => (s.device === device ? s : { device })),
  setPad: (pad) => set((s) => (s.pad === pad && s.device === 'gamepad' ? s : { pad, device: 'gamepad' as Device })),
}));
export const noteDevice = (d: Device) => useDevice.getState().set(d);
/** A gamepad was used: note it and which family it is, from its id. */
export const noteGamepad = (id: string) => useDevice.getState().setPad(detectPadKind(id));

let stop: (() => void) | null = null;
/** Keyboard, touch and mouse use, wherever it happens. Gamepad use is noted by the menu/fight polling. */
export function startDeviceWatch() {
  if (stop) return;
  const key = () => noteDevice('keyboard');
  const pointer = (e: PointerEvent) => noteDevice(e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'keyboard');
  const pad = (e: GamepadEvent) => noteGamepad(e.gamepad.id);
  addEventListener('keydown', key, { capture: true, passive: true });
  addEventListener('pointerdown', pointer, { capture: true, passive: true });
  addEventListener('gamepadconnected', pad);
  stop = () => { removeEventListener('keydown', key, { capture: true }); removeEventListener('pointerdown', pointer, { capture: true }); removeEventListener('gamepadconnected', pad); stop = null; };
}
