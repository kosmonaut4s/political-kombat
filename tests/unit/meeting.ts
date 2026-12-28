import { mirrorPose, type Pose } from '@/game/animation/pose';
import { sceneClip } from '@/game/animation/clips';
import { type Arms, openLay, type TouchId } from '@/game/animation/touch';
import { getCharacter } from '@/game/characters/roster';
import type { ScenePlan } from '@/game/cinematic/Cutscene';
import { MANNERS, restsOf } from '@/game/cinematic/manners';
import { SCENES } from '@/game/modes/scenes';
import { STORY } from '@/game/modes/story';
import type { Pad, Part, Skin } from './contact';
import type { Figure } from './figure';
import type { Side } from './flesh';

const TIPS: Pad[] = ['index_tip', 'middle_tip', 'ring_tip', 'pinky_tip', 'thumb_tip'], FLAT: Pad[] = [...TIPS.slice(0, 4), 'index_2', 'middle_2', 'ring_2'];
/** Which places of which hand lie on what, as somebody has it who looks to the right. */
export const MEETS: Record<TouchId, { s: Side; pads: Pad[]; on: Part[] }[]> = {
  fold: [{ s: 'l', pads: [...FLAT, 'thumb_tip'], on: ['arm_r'] }, { s: 'r', pads: FLAT, on: ['trunk'] }],
  raute: [{ s: 'l', pads: TIPS, on: ['hand_r'] }],
  // fingers over a hand or around a wrist form an arch: only its ends touch
  clasp: [{ s: 'r', pads: [...TIPS, 'heads'], on: ['hand_l'] }, { s: 'l', pads: ['thumb_tip'], on: ['hand_r'] }],
  wrist: [{ s: 'r', pads: [...TIPS, 'heads'], on: ['arm_l', 'hand_l'] }],
  hips: [{ s: 'l', pads: [...FLAT, 'thumb_tip'], on: ['trunk'] }, { s: 'r', pads: [...FLAT, 'thumb_tip'], on: ['trunk'] }],
  hip: [{ s: 'l', pads: [...FLAT, 'thumb_tip'], on: ['trunk'] }],
  waist: [{ s: 'r', pads: ['index_tip', 'middle_tip', 'ring_tip', 'thumb_tip'], on: ['trunk'] }],
  back: [{ s: 'l', pads: ['back'], on: ['trunk'] }, { s: 'l', pads: ['heads'], on: ['hand_r'] }, { s: 'r', pads: ['back'], on: ['hand_l'] }],
  cuff: [{ s: 'r', pads: ['index_tip', 'middle_tip', 'thumb_tip'], on: ['arm_l'] }],
};
export const POSES = Object.keys(MEETS) as TouchId[];
/** Which of them somebody is ever seen in: standing about, being presented, on the way in, after a won match, or in the story, where everybody can be the hero. */
export function shownBy(id: string): TouchId[] {
  const { intro, victory } = getCharacter(id), { present, fidget, taunt } = MANNERS[id], all = new Set<string | undefined>([...restsOf(id), ...present, ...fidget, taunt, intro, victory]);
  for (const [i, { opponent }] of STORY.entries()) for (const who of opponent === id ? (['hero', 'rival'] as const) : (['hero'] as const)) for (const { cast, beats } of Object.values(SCENES[i]) as ScenePlan[]) {
    all.add(cast?.[who]?.rest);
    for (const m of beats.flatMap((b) => b.cues)) if ('who' in m && m.who === who) all.add(m.do === 'stand' ? m.rest : m.do === 'rest' || m.do === 'act' ? m.id : undefined);
  }
  return POSES.filter((p) => all.has(p));
}

type Stance = Parameters<typeof sceneClip>[1];
const other = (s: Side): Side => (s === 'l' ? 'r' : 'l'), turned = (p: Part): Part => (p === 'trunk' ? p : `${p.slice(0, -1)}${other(p.slice(-1) as Side)}` as Part);
export interface Met { /** widest gap at a place that should touch */ wide: { mm: number; at: string }; /** mean of all of them */ mean: number; /** deepest corner of a hand inside of something */ deep: { mm: number; at: string } }

/** Looks how well the hands of a figure lie, on its skin, in millimetres. */
export class Meeting {
  private figure: Figure;
  private skin: Skin;
  private stance: Stance;
  constructor(figure: Figure, skin: Skin, stance: Stance) { this.figure = figure; this.skin = skin; this.stance = stance; }

  /** Puts the figure into the posture a clip ends in, `m`: looking to the left. `arms`: as in the file, otherwise what the rig has got already. `more`: what else the body does. */
  pose(what: TouchId, m: boolean, arms?: Record<string, number[]>, more?: (p: Pose) => void): Pose {
    const { rig } = this.figure, c = sceneClip(what, this.stance), last = c[c.length - 1].pose, p = m ? mirrorPose(new Float32Array(last.length), last) : last.slice();
    if (arms) { const pick = (b: string): Arms => Object.fromEntries((['l', 'r'] as const).filter((s) => arms[b + s]).map((s) => [s, openLay(arms[b + s])])); rig.arms.touch.lays = { [what]: { ...pick(''), m: pick('m') } }; }
    more?.(p); rig.settle(); rig.apply(p, 0);
    return p;
  }
  look(what: TouchId, m: boolean, arms?: Record<string, number[]>, more?: (p: Pose) => void): Met { this.pose(what, m, arms, more); return this.now(what, m); }
  /** The same for the posture the figure is in. */
  now(what: TouchId, m: boolean): Met {
    const { skin, figure } = this, wide = { mm: 0, at: '' }, deep = { mm: 0, at: '' }; let sum = 0, n = 0;
    figure.root.updateMatrixWorld(true); skin.read(); for (const part of Object.keys(skin.parts) as Part[]) skin.move(part, true);
    const far = (parts: Part[], o: Float32Array, i: number) => Math.min(...parts.map((q) => skin.parts[q].distance(o[i * 3], o[i * 3 + 1], o[i * 3 + 2])));
    for (const { s: s0, pads, on: on0 } of MEETS[what]) {
      const s = m ? other(s0) : s0, on = m ? on0.map(turned) : on0, { out } = skin.parts[`hand_${s}`];
      for (const pad of pads) { let d = 1; for (const i of skin.pads[s][pad]!) d = Math.min(d, far(on, out, i)); d *= 1000; sum += Math.max(0, d); n++; if (d > wide.mm) { wide.mm = d; wide.at = `${pad} ${s}`; } }
    }
    // a hand that just hangs beside it is somebody else's business, see limits.ts
    const { lays } = figure.rig.arms.touch;
    for (const s of ['l', 'r'] as const) {
      if (!(m ? lays[what]?.m : lays[what])?.[s]) continue;
      const hand = skin.parts[`hand_${s}`];
      for (let i = 0; i < hand.n; i += 7) for (const q of ['trunk', `arm_${other(s)}`, `hand_${other(s)}`] as Part[]) { const d = -skin.parts[q].distance(hand.out[i * 3], hand.out[i * 3 + 1], hand.out[i * 3 + 2]) * 1000; if (d > deep.mm) { deep.mm = d; deep.at = `${hand.bone[i]} in ${q}`; } }
    }
    return { wide, mean: sum / Math.max(1, n), deep };
  }
}
