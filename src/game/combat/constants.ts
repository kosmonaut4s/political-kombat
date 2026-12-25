/** All speeds are metres per frame at a fixed 60 Hz. */
export const FPS = 60;
export const STAGE_HALF = 6.4;
export const MAX_SEPARATION = 5.4;
export const START_X = 1.35;
export const BODY_HALF = 0.4;
/** Metres from the middle of an opponent at which a body that flies has room for its legs. */
export const FLY_ROOM = 1.12;
/** the same between a counter and the one whose blow it has caught */
export const CATCH_ROOM = 1.02;
/** Share of its reach at which an attack that steps forward stops in front of the opponent. */
export const CLOSE_ENOUGH = 0.9;
export const GRAVITY = 0.0078;
export const JUMP_VY = 0.158;
export const JUMP_VX = 0.052;
export const JUMP_SQUAT = 4;
export const LAND_LAG = 4;
export const BUFFER = 9;
export const DODGE_FRAMES = 26;
export const DODGE_INVULN: [number, number] = [2, 17];
export const DODGE_VX = 0.082;
export const THROW_TECH = 9;
export const THROW_HIT = 44;
export const MAX_JUGGLE = 6;
export const ENERGY_MAX = 100;
export const ENERGY_START = 30;
export const ENERGY_REGEN = 0.022;
/** An ultimate costs the whole bar. It meets the opponent this many frames after everybody may move again, and combo scaling never makes it weaker than this. */
export const ULT_COST = 100;
export const ULT_AFTER = 12;
export const ULT_SCALE = 0.6;
export const BUFF_ATK = 1.25;
export const BUFF_DEF = 0.55;
/**
 * Boss rule. The fury starts at this share of the health, breaks a running combo, fills the energy and lasts five
 * seconds. Between two computers of equal skill it gives the boss about 85 % of the matches (`npm run balance -- 24 0.7 boss`).
 */
export const BOSS_HP = 1.15;
export const FURY_AT = 0.35;
export const FURY_FRAMES = 300;
export const FURY_ATK = 1.1;
/** The entrance before the first round: frames in which the arena, the way of each fighter and the look that each of them gives the other begin. */
export const INTRO = { place: 0, first: 88, second: 260, stare: 432, answer: 506, end: 596 } as const;
export const PHASE_FRAMES = { intro: INTRO.end, announce: 96, ko: 165, finish: 540, finisher: 330 } as const;
