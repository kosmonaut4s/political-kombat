/**
 * Procedural 3D props for special attacks and finishers. No external models, logos or emblems are used.
 *
 * Conventions: the largest dimension is about 1, the object is centred on the origin and faces +z.
 * Held tools extend along +y; HELD describes how to mount them so that the grip sits at the hand.
 */
import { Color, type ColorRepresentation } from 'three';
import type { PropId } from '@/game/combat/types';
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
const makers = new Map<PropId, Maker>();

/**
 * Geometry, textures and materials are built on first use and shared afterwards, so call this once per prop while
 * loading. Because materials are shared, let an instance vanish by scaling it, not by changing its opacity.
 */
export function createProp(id: PropId, accent: ColorRepresentation): PropInstance {
  let make = makers.get(id);
  if (!make) { make = FACTORY[id](); makers.set(id, make); }
  const p = make(new Color(accent));
  p.object.name = `prop:${id}`;
  // the shared clock drives pulsing light in the shaders, so every instance needs an update
  return { object: p.object, update: (t) => { tick(t); p.update?.(t); } };
}

/** Frees everything. Instances created before must not be rendered any more. */
export function disposeProps(): void { makers.clear(); disposeKit(); }

export interface HeldMount { scale: number; position: [number, number, number]; rotation: [number, number, number] }
/** Mount for the right hand: `position` is already in metres, apply scale, rotation, then position. */
export const HELD: Partial<Record<PropId, HeldMount>> = {
  hammer: { scale: 1.3, position: [0, 0.47, 0], rotation: [0, 0, 0] },
  mug: { scale: 0.4, position: [0, 0.02, 0.168], rotation: [0, Math.PI / 2, 0] },
  pretzel: { scale: 0.85, position: [0, 0.34, 0], rotation: [0, 0, 0] },
  chart: { scale: 0.7, position: [0, 0.33, 0], rotation: [0, 0, 0] },
  turbine: { scale: 1.0, position: [0, 0.4, 0.1], rotation: [0, 0, 0] },
  shield: { scale: 0.85, position: [0, -0.04, 0.03], rotation: [0, 0, 0] },
  syringe: { scale: 0.7, position: [0, 0.03, 0], rotation: [0, 0, 0] },
  mic: { scale: 0.34, position: [0, 0.09, 0], rotation: [0, 0, 0] },
  files: { scale: 0.42, position: [0, 0.18, 0], rotation: [0, 0, 0] },
  barrier: { scale: 1.75, position: [0, 0.74, 0], rotation: [0, 0, 0] },
  club: { scale: 1.0, position: [0, 0.36, 0], rotation: [0, 0, 0] },
  stick: { scale: 1.35, position: [0, 0.4, 0], rotation: [0, 0, 0] },
  salt: { scale: 0.34, position: [0, 0.03, 0], rotation: [0, 0, 0] },
};
