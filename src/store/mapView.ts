import { create } from 'zustand';
import { asObject, readJson, writeJson } from '@/services/storage';
import { type Layer, LAYERS } from '@/world/plan/marks';

/** What somebody does not want to see on the maps. It belongs to the device, like the settings. */
const KEY = 'political-kombat/map/1';
export const sanitizeView = (raw: unknown): { off: Layer[] } => { const { off } = asObject(raw); return { off: Array.isArray(off) ? LAYERS.filter((l) => off.includes(l)) : [] }; };
export const useMapView = create<{ off: readonly Layer[]; show(layers: readonly Layer[], on: boolean): void }>()((set) => ({
  ...sanitizeView(readJson(KEY)), show: (layers, on) => set(({ off }) => sanitizeView({ off: on ? off.filter((l) => !layers.includes(l)) : [...off, ...layers] })),
}));
useMapView.subscribe(({ off }) => writeJson(KEY, { off }));
