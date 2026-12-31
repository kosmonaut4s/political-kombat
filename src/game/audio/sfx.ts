import { COMBAT, type CombatId } from './recipes/combat';
import { EFFECTS, type EffectId } from './recipes/effects';
import { INTERFACE, type InterfaceId } from './recipes/interface';
import type { Recipe } from './recipes/layers';
import { SCENE, type SceneId } from './recipes/scene';
import { render } from './synth';

export type SfxId = InterfaceId | CombatId | EffectId | SceneId;

/** All effects of the game. How they are made stands in `recipes/`; which slider they follow and how important they are, in `routing.ts`. */
export const SFX: Record<SfxId, Recipe> = { ...INTERFACE, ...COMBAT, ...EFFECTS, ...SCENE };
export const SFX_IDS = Object.keys(SFX) as SfxId[];

/** A number that belongs to a name, so that a new sound does not change the others. */
export const seedOf = (name: string): number => [...name].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 100003;

export function renderSfx(id: SfxId, variant: number): Promise<AudioBuffer> {
  const r = SFX[id];
  return render(r.seconds, (b) => r.build(b), { channels: r.mono ? 1 : 2, room: r.room, peak: r.level, press: r.press, seed: seedOf(id) + variant * 13 });
}
