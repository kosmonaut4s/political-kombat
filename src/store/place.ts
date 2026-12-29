import { asNumber, asObject, readJson, writeJson } from '@/services/storage';

/** Where somebody has last been in Berlin: they go on from there. */
export interface Left { x: number; z: number; heading: number }
const KEY = 'political-kombat/place/1';

export function sanitizePlace(raw: unknown): Left | null {
  const r = asObject(raw), x = asNumber(r.x, NaN, -5000, 5000), z = asNumber(r.z, NaN, -5000, 5000);
  return Number.isNaN(x) || Number.isNaN(z) ? null : { x, z, heading: asNumber(r.heading, 0, -7, 7) };
}
export const lastPlace = (): Left | null => sanitizePlace(readJson(KEY));
export const keepPlace = ({ x, z, heading }: Left): void => { writeJson(KEY, { x, z, heading }); };
