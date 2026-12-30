import type { SfxId } from './sfx';

/** What has a slider of its own. */
export const CHANNELS = ['music', 'ui', 'combat', 'special', 'ambience', 'voice'] as const;
export type Channel = (typeof CHANNELS)[number];
/** `scene`: follows the slider of the ambience, but does not give way when the music does; the audience shouts loudest when somebody goes down. */
export type Way = Exclude<Channel, 'music'> | 'scene';
/** Who keeps a voice when there are too many: 0 a step, 1 movement, 2 a blow, 3 what decides something. */
export type Rank = 0 | 1 | 2 | 3;

/** The way of every effect into the mixer, and how important it is. */
export const ROUTE: Record<SfxId, readonly [Way, Rank]> = {
  uiMove: ['ui', 1], uiConfirm: ['ui', 2], uiBack: ['ui', 2], uiError: ['ui', 2], uiStart: ['ui', 3], tick: ['ui', 2], whoosh: ['ui', 1],
  hitLight: ['combat', 2], hitHeavy: ['combat', 2], block: ['combat', 2], armor: ['combat', 2], parry: ['combat', 3], tech: ['combat', 2], grab: ['combat', 2], fall: ['combat', 2],
  whiffLight: ['combat', 1], whiffHeavy: ['combat', 1], jump: ['combat', 1], land: ['combat', 1], dodge: ['combat', 1], ko: ['combat', 3], gong: ['combat', 3], combo: ['combat', 2], noEnergy: ['combat', 1],
  hitEnergy: ['special', 2], hitFire: ['special', 2], hitWind: ['special', 2], hitShock: ['special', 2], hitMetal: ['special', 2], special: ['special', 2], ultimate: ['special', 3], spawn: ['special', 1], expire: ['special', 1],
  teleport: ['special', 2], heal: ['special', 2], buff: ['special', 2], finisherStart: ['special', 3], finisherHit: ['special', 3],
  thunder: ['scene', 1], cheer: ['scene', 1], ooh: ['scene', 1], cameraFlash: ['scene', 0], stepStone: ['scene', 0], stepWet: ['scene', 0], stepHall: ['scene', 0],
};
