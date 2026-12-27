import { create } from 'zustand';
import type { Device } from '@/game/input/InputManager';

interface DeviceStore { device: Device; set: (d: Device) => void }
/** Last input device used anywhere (menus and fight); button hints follow it live. */
export const useDevice = create<DeviceStore>((set) => ({
  device: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard',
  set: (device) => set((s) => (s.device === device ? s : { device })),
}));
export const noteDevice = (d: Device) => useDevice.getState().set(d);

let stop: (() => void) | null = null;
/** Keyboard, touch and mouse use, wherever it happens. Gamepad use is noted by the menu/fight polling. */
export function startDeviceWatch() {
  if (stop) return;
  const key = () => noteDevice('keyboard');
  const pointer = (e: PointerEvent) => noteDevice(e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'keyboard');
  const pad = () => noteDevice('gamepad');
  addEventListener('keydown', key, { capture: true, passive: true });
  addEventListener('pointerdown', pointer, { capture: true, passive: true });
  addEventListener('gamepadconnected', pad);
  stop = () => { removeEventListener('keydown', key, { capture: true }); removeEventListener('pointerdown', pointer, { capture: true }); removeEventListener('gamepadconnected', pad); stop = null; };
}
