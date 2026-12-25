import { Btn } from '@/game/combat/types';

export const ACTIONS = ['left', 'right', 'up', 'down', 'lp', 'hp', 'lk', 'hk', 'block', 'dodge', 'special', 'ultimate', 'grab', 'pause'] as const;
export type Action = (typeof ACTIONS)[number];

export const ACTION_BIT: Record<Exclude<Action, 'pause'>, number> = {
  left: Btn.LEFT, right: Btn.RIGHT, up: Btn.UP, down: Btn.DOWN, lp: Btn.LP, hp: Btn.HP, lk: Btn.LK, hk: Btn.HK, block: Btn.BLOCK, dodge: Btn.DODGE, special: Btn.SPECIAL, grab: Btn.GRAB,
  // a button of its own for what block and special do together
  ultimate: Btn.BLOCK | Btn.SPECIAL,
};

export const ACTION_LABEL: Record<Action, string> = {
  left: 'Links', right: 'Rechts', up: 'Sprung', down: 'Ducken', lp: 'Leichter Schlag', hp: 'Schwerer Schlag', lk: 'Leichter Tritt', hk: 'Schwerer Tritt',
  block: 'Blocken', dodge: 'Ausweichen', special: 'Spezialangriff', ultimate: 'Ultimate', grab: 'Griff', pause: 'Pause',
};
/** Short labels for touch buttons and move lists. */
export const ACTION_SHORT: Record<Action, string> = { left: '←', right: '→', up: '↑', down: '↓', lp: 'LP', hp: 'HP', lk: 'LK', hk: 'HK', block: 'BLOCK', dodge: 'DASH', special: 'SPEZIAL', ultimate: 'ULTI', grab: 'GRIFF', pause: 'II' };

/** Physical keys (KeyboardEvent.code), so the layout works on QWERTZ and QWERTY alike. */
export type KeyMap = Record<Action, string[]>;
export const DEFAULT_KEYS: [KeyMap, KeyMap] = [
  { left: ['KeyA'], right: ['KeyD'], up: ['KeyW', 'Space'], down: ['KeyS'], lp: ['KeyJ'], hp: ['KeyK'], lk: ['KeyU'], hk: ['KeyI'], block: ['KeyL'], dodge: ['ShiftLeft'], special: ['KeyO'], ultimate: ['KeyE'], grab: ['KeyP'], pause: ['Escape'] },
  { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], lp: ['Numpad4'], hp: ['Numpad5'], lk: ['Numpad1'], hk: ['Numpad2'], block: ['Numpad6'], dodge: ['Numpad0'], special: ['Numpad3'], ultimate: ['Numpad9'], grab: ['NumpadAdd'], pause: [] },
];

/** Standard-mapping gamepad button indices. */
export type PadMap = Record<Action, number[]>;
export const DEFAULT_PAD: PadMap = {
  left: [14], right: [15], up: [12], down: [13], lp: [2], hp: [3], lk: [0], hk: [1], block: [7], dodge: [4], special: [5], ultimate: [11], grab: [6], pause: [9],
};

const NAMES: Record<string, string> = {
  Space: 'Leertaste', ShiftLeft: 'Shift links', ShiftRight: 'Shift rechts', ControlLeft: 'Strg links', ControlRight: 'Strg rechts', AltLeft: 'Alt', AltRight: 'AltGr', Enter: 'Enter', Escape: 'Esc', Tab: 'Tab', Backspace: 'Rücktaste',
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadMultiply: 'Num ×', NumpadDivide: 'Num ÷', NumpadEnter: 'Num Enter', NumpadDecimal: 'Num ,',
};
let layout: Map<string, string> | null = null;
/** Resolves the printed key label for the user's keyboard where the browser supports it. */
export async function loadKeyboardLayout(): Promise<void> {
  const kb = (navigator as Navigator & { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard;
  try { layout = (await kb?.getLayoutMap()) ?? null; } catch { layout = null; }
}
export function keyName(code: string): string {
  if (NAMES[code]) return NAMES[code];
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return (layout?.get(code) ?? code.replace(/^(Key|Digit)/, '')).toUpperCase();
}
const PAD_NAMES = ['A / ✕', 'B / ○', 'X / □', 'Y / △', 'LB / L1', 'RB / R1', 'LT / L2', 'RT / R2', 'Back', 'Start', 'L3', 'R3', '↑', '↓', '←', '→'];
export const padName = (b: number): string => PAD_NAMES[b] ?? `Taste ${b}`;
