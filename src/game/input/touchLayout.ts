import type { Action } from './actions';

export const TOUCH_IDS = ['pad', 'lp', 'hp', 'lk', 'hk', 'block', 'special', 'ultimate', 'grab', 'dodge', 'up'] as const;
export type TouchId = (typeof TOUCH_IDS)[number];
/** Distance of the centre from a lower corner, in CSS pixels at scale 1: the pad counts from the left one and the buttons from the right one, until the player moves them to the other half of the screen. */
export interface TouchSpot { x: number; y: number; left?: boolean }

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
/** Whether something keeps its distance from the left corner. */
export const onLeft = (id: TouchId, spot: TouchSpot): boolean => spot.left ?? id === 'pad';
/** The spot for a centre `px` from the left and `py` from the lower edge of a screen of this width: it belongs to the corner that is nearer, so it is still there when the phone is turned. */
export const spotAt = (px: number, py: number, width: number, scale: number): TouchSpot => ({ x: Math.round(Math.min(px, width - px) / scale), y: Math.round(py / scale), left: px < width / 2 });
/** The same for a spot from before version 0.8.2, which counts from the usual corner although the player has moved it to the other half of a screen whose long side is `wide`. */
export const toCorner = (id: TouchId, spot: TouchSpot, scale: number, wide: number): TouchSpot => (spot.left === undefined && spot.x !== DEFAULT_TOUCH[id].x && spot.x * scale > wide / 2 && spot.x * scale < wide ? { x: Math.round(wide / scale - spot.x), y: spot.y, left: id !== 'pad' } : spot);
/** What the controls leave free at the lower edge of the screen: how far they reach in from the left and from the right, up to `height` pixels above the edge (at scale 1). */
export function touchGap(spots: Record<TouchId, TouchSpot>, height: number): { left: number; right: number } {
  const gap = { left: 0, right: 0 };
  for (const id of TOUCH_IDS) {
    const r = TOUCH_SIZE[id] / 2, side = onLeft(id, spots[id]) ? 'left' : 'right';
    if (spots[id].y - r < height) gap[side] = Math.max(gap[side], spots[id].x + r);
  }
  return gap;
}
/** The upper corner of a low screen that the controls leave freer: they reach up to it there, and what shall not be hit by mistake goes to the other one. `width` is how far it reaches in from the edge (at scale 1). */
export function freeCorner(spots: Record<TouchId, TouchSpot>, width: number): 'left' | 'right' {
  const high = { left: 0, right: 0 };
  for (const id of TOUCH_IDS) {
    const r = TOUCH_SIZE[id] / 2, side = onLeft(id, spots[id]) ? 'left' : 'right';
    if (spots[id].x - r < width) high[side] = Math.max(high[side], spots[id].y + r);
  }
  return high.left < high.right ? 'left' : 'right';
}
/** Width that what belongs to the left corner and what belongs to the right one take up side by side at the same height, with a little air between them, in CSS pixels at scale 1. */
export function touchWidth(spots: Record<TouchId, TouchSpot>): number {
  const side = (left: boolean) => TOUCH_IDS.filter((id) => onLeft(id, spots[id]) === left).map((id) => ({ ...spots[id], r: TOUCH_SIZE[id] / 2 })), right = side(false);
  return Math.max(1, ...side(true).flatMap((a) => right.filter((b) => Math.abs(a.y - b.y) < a.r + b.r).map((b) => a.x + a.r + 8 + b.x + b.r)));
}
interface TouchLayout { scale: number; spots: Record<TouchId, TouchSpot> }
/** Smaller than this no button can be hit well. */
const LEAST = 2 / 3;
/** The scale on a screen of this width: on a narrow phone held upright the buttons become smaller before they lie on the cross. */
export const touchScale = ({ scale, spots }: TouchLayout, width: number): number => Math.min(scale, Math.max(LEAST, width / touchWidth(spots)));
/** The same for a length at scale 1, as CSS. */
export const touchLength = (px: number, { scale, spots }: TouchLayout): string => `min(${px * scale}px, max(${(px * LEAST).toFixed(3)}px, ${((px / touchWidth(spots)) * 100).toFixed(3)}vw))`;
export const TOUCH_ACTION: Record<Exclude<TouchId, 'pad'>, Exclude<Action, 'pause'>> = { lp: 'lp', hp: 'hp', lk: 'lk', hk: 'hk', block: 'block', special: 'special', ultimate: 'ultimate', grab: 'grab', dodge: 'dodge', up: 'up' };
