import { SCENE_ANIMS, sceneClip } from '@/game/animation/clips';
import { motion, motionLength } from '@/game/animation/motion';

/** Scenes of somebody who sits up after a defeat, see BEATEN in clips.ts. */
export type Beaten = 'sulk' | 'pound' | 'despair' | 'unfair' | 'dust';
/** Recorded ways of walking, see tools/motion/clips.json: everybody has one of their own. */
export type Gait = 'amble' | 'level' | 'stride' | 'easy' | 'broad' | 'cool' | 'lively' | 'smart' | 'brisk' | 'poised' | 'stroll' | 'musing' | 'driven' | 'calm' | 'swagger';

/**
 * How a figure behaves when nobody is fighting: in the menu, on the way to the opponent and in story scenes. All of it is invented
 * body language of a caricature, none of it stands for anything a real person has done.
 */
export interface Manner {
  gait: Gait;
  /** pace of the gait, 1 as recorded; steps get longer and more frequent with it */
  pace: number;
  /** what they do while they stand around, for many seconds */
  rest: readonly string[];
  /** what they do in between, once */
  fidget: readonly string[];
  /** what they show when all eyes are on them */
  present: readonly string[];
  /** at the opponent, before the first bell */
  taunt: string;
  /** what they make of it when they have lost */
  beaten: Beaten;
  /** face while standing around */
  face: { angry: number; smile: number };
}

export const MANNERS: Readonly<Record<string, Manner>> = {
  storyhero: { gait: 'level', pace: 1, rest: ['stand', 'fold'], fidget: ['lookout', 'adjust'], present: ['fistup', 'fold'], taunt: 'fistup', beaten: 'dust', face: { angry: 0.06, smile: 0.14 } },
  streetfoe: { gait: 'level', pace: 1, rest: ['stand', 'fold'], fidget: ['lookout', 'adjust'], present: ['fistup', 'fold'], taunt: 'fistup', beaten: 'dust', face: { angry: 0.06, smile: 0.14 } },
  merkel: { gait: 'amble', pace: 1, rest: ['raute', 'stand'], fidget: ['adjust', 'lookout'], present: ['raute'], taunt: 'adjust', beaten: 'dust', face: { angry: 0.1, smile: 0.12 } },
  scholz: { gait: 'level', pace: 1, rest: ['stand', 'raute'], fidget: ['shrug', 'adjust'], present: ['robot'], taunt: 'shrug', beaten: 'sulk', face: { angry: 0.05, smile: 0.22 } },
  merz: { gait: 'stride', pace: 1, rest: ['hips', 'stand'], fidget: ['limber', 'adjust'], present: ['strong', 'point'], taunt: 'argue', beaten: 'pound', face: { angry: 0.32, smile: 0 } },
  habeck: { gait: 'easy', pace: 1, rest: ['wait', 'stand'], fidget: ['sleeves', 'shrug'], present: ['sleeves', 'talk'], taunt: 'talk', beaten: 'despair', face: { angry: 0.14, smile: 0.1 } },
  soeder: { gait: 'broad', pace: 1.25, rest: ['hips', 'fold'], fidget: ['lookout', 'limber'], present: ['strong', 'chicken'], taunt: 'laugh', beaten: 'pound', face: { angry: 0.24, smile: 0.2 } },
  weidel: { gait: 'cool', pace: 0.95, rest: ['fold', 'hips'], fidget: ['lookout', 'adjust'], present: ['hips'], taunt: 'yawn', beaten: 'sulk', face: { angry: 0.34, smile: 0 } },
  baerbock: { gait: 'lively', pace: 0.95, rest: ['hips', 'stand'], fidget: ['wave', 'talk'], present: ['cheer', 'wave'], taunt: 'wave', beaten: 'unfair', face: { angry: 0.06, smile: 0.34 } },
  lindner: { gait: 'smart', pace: 0.9, rest: ['fold', 'stand'], fidget: ['adjust', 'lookout'], present: ['chest', 'adjust'], taunt: 'chest', beaten: 'despair', face: { angry: 0.16, smile: 0.2 } },
  pistorius: { gait: 'brisk', pace: 0.9, rest: ['stand', 'fold'], fidget: ['limber', 'lookout'], present: ['salute', 'fistup'], taunt: 'limber', beaten: 'dust', face: { angry: 0.26, smile: 0.04 } },
  wagenknecht: { gait: 'poised', pace: 1, rest: ['fold', 'stand'], fidget: ['shrug', 'lookout'], present: ['fold', 'point'], taunt: 'point', beaten: 'sulk', face: { angry: 0.2, smile: 0 } },
  gysi: { gait: 'stroll', pace: 1, rest: ['wait', 'hips'], fidget: ['yawn', 'shrug'], present: ['laugh', 'argue'], taunt: 'laugh', beaten: 'unfair', face: { angry: 0, smile: 0.4 } },
  lauterbach: { gait: 'musing', pace: 1, rest: ['wait', 'stand'], fidget: ['yawn', 'adjust'], present: ['explain', 'talk'], taunt: 'explain', beaten: 'despair', face: { angry: 0.12, smile: 0.06 } },
  zelensky: { gait: 'driven', pace: 0.85, rest: ['fold', 'stand'], fidget: ['limber', 'sleeves'], present: ['fistup', 'salsa'], taunt: 'sleeves', beaten: 'pound', face: { angry: 0.32, smile: 0 } },
  putin: { gait: 'calm', pace: 1.05, rest: ['fold', 'stand'], fidget: ['adjust', 'lookout'], present: ['bow', 'fold'], taunt: 'fold', beaten: 'dust', face: { angry: 0.26, smile: 0 } },
  trump: { gait: 'swagger', pace: 1, rest: ['stand', 'hips'], fidget: ['adjust', 'shrug'], present: ['point', 'twist'], taunt: 'point', beaten: 'unfair', face: { angry: 0.3, smile: 0.08 } },
};

/** Drawn scenes whose last pose is one to stay in. */
const HOLD: Readonly<Record<string, number>> = { raute: 5, fold: 6, stand: 5, point: 0.9, arms: 0.7, fistup: 0.7, salute: 0.8 };

/** Recordings that take their time: seconds to skip when there is only one look long to see them. */
export const LATE: Readonly<Record<string, number>> = { argue: 0.45, yawn: 0.9, limber: 1.5, laugh: 0.35, talk: 0.5, chest: 1.6 };
/** Seconds a gesture takes. Recorded ones that go round and round are left after `rounds` of them. */
export function gestureLength(id: string, stance: string, rounds = 1): number {
  const m = motion(id);
  if (m?.kind === 'act') { const l = motionLength(m) / (m.speed ?? 1); return m.loop === undefined ? l : l + (rounds - 1) * (l - m.loop); }
  if (!SCENE_ANIMS.includes(id)) return 3;
  const k = sceneClip(id, stance);
  return k[k.length - 1].f / 60 + (HOLD[id] ?? 0.2);
}
/** Is there something to play under this name, with or without the library of recordings? */
export const canPlay = (id: string): boolean => motion(id)?.kind === 'act' || SCENE_ANIMS.includes(id);
/** What somebody shows when they have been chosen: something else than on the way in. */
export const flourish = (id: string, intro: string): string => [...MANNERS[id].present, MANNERS[id].taunt].find((c) => c !== intro) ?? MANNERS[id].taunt;
