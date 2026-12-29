import type { Action } from './actions';

export const TOUCH_IDS = ['pad', 'lp', 'hp', 'lk', 'hk', 'block', 'special', 'ultimate', 'grab', 'dodge', 'up'] as const;
export type TouchId = (typeof TOUCH_IDS)[number];
/** Distance of the centre from a lower corner, in CSS pixels at scale 1: the pad counts from the left one and the buttons from the right one, until the player moves them to the other half of the screen. */
export interface TouchSpot { x: number; y: number; left?: boolean }

/** Punches and kicks lie in a diamond below the thumb, the strong ones outside; what is needed less often lies around it. */
export const DEFAULT_TOUCH: Record<TouchId, TouchSpot> = {
  pad: { x: 92, y: 96 },
  hp: { x: 94, y: 146 }, hk: { x: 46, y: 98 }, lp: { x: 140, y: 98 }, lk: { x: 94, y: 52 },
  block: { x: 206, y: 84 }, dodge: { x: 152, y: 38 }, grab: { x: 156, y: 158 }, special: { x: 34, y: 168 }, ultimate: { x: 98, y: 212 }, up: { x: 160, y: 212 },
};
/** Where everything lay up to version 0.9.3: whoever has never moved a button gets the new places, whoever has keeps their own. */
const BEFORE: Record<TouchId, readonly [x: number, y: number]> = { pad: [92, 96], lp: [154, 118], hp: [92, 142], lk: [130, 52], hk: [64, 74], block: [214, 78], special: [42, 206], ultimate: [174, 192], grab: [218, 144], dodge: [192, 24], up: [108, 206] };
export const untouched = (spots: Partial<Record<TouchId, Partial<TouchSpot> | undefined>>): boolean => TOUCH_IDS.every((id) => { const s = spots[id]; return s?.x === BEFORE[id][0] && s.y === BEFORE[id][1] && (s.left ?? id === 'pad') === (id === 'pad'); });
/** Diameter in CSS pixels at scale 1. */
export const TOUCH_SIZE: Record<TouchId, number> = { pad: 148, lp: 56, hp: 66, lk: 56, hk: 66, block: 66, special: 56, ultimate: 62, grab: 48, dodge: 48, up: 48 };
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
