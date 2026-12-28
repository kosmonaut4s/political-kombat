/**
 * Procedural 3D props for special attacks and finishers. No external models, logos or emblems are used.
 *
 * Conventions: the largest dimension is about 1, the object is centred on the origin and faces +z.
 * Held tools extend along +y; HELD describes how to mount them so that the grip sits at the hand.
 */
import { Color, type ColorRepresentation } from 'three';
import type { PropId } from '@/game/combat/types';
import { getLanguage } from '@/i18n';
import { barrier, club, goldbar, longtable, piano, puck, spotlight, stick } from './props/bosses';
import { raute, soundwave, speech, spiral, stars, wave } from './props/energy';
import { brake, chart, coin, crate, files, heatpump, passport, rock, trafficlight, zero } from './props/goods';
import { disposeKit, type Maker, type PropInstance, tick } from './props/kit';
import { hammer, mic, mug, pretzel, salt, shield, syringe, turbine } from './props/tools';

export type { PropInstance } from './props/kit';

const FACTORY: Record<PropId, () => Maker> = {
  raute, soundwave, spiral, hammer, pretzel, mug, stars, chart, passport, files, salt, crate, brake, zero, rock, trafficlight, turbine, heatpump, coin, mic, wave, shield, speech, syringe,
  barrier, club, goldbar, puck, stick, longtable, piano, spotlight,
};
/** by thing and language: some of them have words written on them */
const makers = new Map<string, Maker>();

/**
 * Geometry, textures and materials are built on first use and shared afterwards, so call this once per prop while
 * loading. Because materials are shared, let an instance vanish by scaling it, not by changing its opacity.
 */
export function createProp(id: PropId, accent: ColorRepresentation): PropInstance {
  const key = `${id}:${getLanguage()}`;
  let make = makers.get(key);
  if (!make) { make = FACTORY[id](); makers.set(key, make); }
  const p = make(new Color(accent));
  p.object.name = `prop:${id}`;
  // the shared clock drives pulsing light in the shaders, so every instance needs an update
  return { object: p.object, update: (t) => { tick(t); p.update?.(t); } };
}

/** Frees everything. Instances created before must not be rendered any more. */
export function disposeProps(): void { makers.clear(); disposeKit(); }

export { HELD, type HeldMount } from './props/held';
