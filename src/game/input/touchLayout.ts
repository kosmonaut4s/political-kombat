import type { Action } from './actions';

export const TOUCH_IDS = ['pad', 'lp', 'hp', 'lk', 'hk', 'block', 'special', 'ultimate', 'grab', 'dodge', 'up'] as const;
export type TouchId = (typeof TOUCH_IDS)[number];
/** Distance of the button centre from the lower left (pad) or lower right corner, in CSS pixels at scale 1. */
export interface TouchSpot { x: number; y: number }

export const DEFAULT_TOUCH: Record<TouchId, TouchSpot> = {
  pad: { x: 92, y: 96 },
  lp: { x: 154, y: 118 }, hp: { x: 92, y: 142 },
  lk: { x: 130, y: 52 }, hk: { x: 64, y: 74 },
  block: { x: 214, y: 78 }, special: { x: 42, y: 206 }, ultimate: { x: 174, y: 192 }, grab: { x: 218, y: 144 }, dodge: { x: 192, y: 24 }, up: { x: 108, y: 206 },
};
/** Diameter in CSS pixels at scale 1. */
export const TOUCH_SIZE: Record<TouchId, number> = { pad: 148, lp: 58, hp: 62, lk: 58, hk: 62, block: 60, special: 64, ultimate: 60, grab: 52, dodge: 50, up: 52 };
/** Height that all buttons take up together, in CSS pixels at scale 1. */
export const touchHeight = (spots: Record<TouchId, TouchSpot>): number => Math.max(...TOUCH_IDS.map((id) => spots[id].y + TOUCH_SIZE[id] / 2));
/** What the controls leave free at the lower edge of the screen: how far they reach in from the left and from the right, up to `height` pixels above the edge (at scale 1). */
export function touchGap(spots: Record<TouchId, TouchSpot>, height: number): { left: number; right: number } {
  const gap = { left: 0, right: 0 };
  for (const id of TOUCH_IDS) {
    const r = TOUCH_SIZE[id] / 2, side = id === 'pad' ? 'left' : 'right';
    if (spots[id].y - r < height) gap[side] = Math.max(gap[side], spots[id].x + r);
  }
  return gap;
}
export const TOUCH_ACTION: Record<Exclude<TouchId, 'pad'>, Exclude<Action, 'pause'>> = { lp: 'lp', hp: 'hp', lk: 'lk', hk: 'hk', block: 'block', special: 'special', ultimate: 'ultimate', grab: 'grab', dodge: 'dodge', up: 'up' };
