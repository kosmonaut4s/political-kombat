/** localStorage that never throws: private windows and sandboxed frames may deny access. */
export function readJson(key: string): unknown {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
}
export function writeJson(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

// Stored data is input like any other: every field is checked before it is used.
type Obj = Record<string, unknown>;
export const asObject = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
export const asNumber = (v: unknown, fallback: number, min: number, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
export const asBool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
export const asOneOf = <T>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
export const asStrings = (v: unknown, fallback: string[], max = 4): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length < 24).slice(0, max) : fallback);
