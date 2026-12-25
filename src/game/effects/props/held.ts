import type { MoveDef, PropId } from '@/game/combat/types';

export interface HeldMount {
  scale: number; position: [number, number, number]; rotation: [number, number, number];
  /** A head across the shaft, in the units of the model: its middle above that of the model, half its length and its radius. */
  head?: readonly [at: number, half: number, radius: number];
  /** Held in one hand: where it points, seen by somebody who holds it in the right hand (x to their left, y up, z ahead), and by how many radians it tips over towards the mouth of somebody who lays the head right back. */
  way?: readonly [number, number, number]; tips?: number;
}
/** Mount for the right hand: `position` is already in metres, apply scale, rotation, then position. */
export const HELD: Partial<Record<PropId, HeldMount>> = {
  hammer: { scale: 1.15, position: [0, 0.415, 0], rotation: [0, 0, 0], head: [0.297, 0.392, 0.212] },
  mug: { scale: 0.4, position: [0, 0.02, 0.168], rotation: [0, Math.PI / 2, 0], way: [0.05, 1, 0.12], tips: 1.45 },
  pretzel: { scale: 0.85, position: [0, 0.34, 0.058], rotation: [0, 0, 0] },
  chart: { scale: 0.7, position: [0, 0.33, 0], rotation: [0, 0, 0] },
  turbine: { scale: 1.0, position: [0, 0.4, 0.1], rotation: [0, 0, 0], way: [0, 0.8, 0.6] },
  shield: { scale: 0.85, position: [0, -0.04, 0.03], rotation: [0, 0, 0] },
  syringe: { scale: 0.7, position: [0, 0.03, 0], rotation: [0, 0, 0] },
  mic: { scale: 0.34, position: [0, 0.09, 0], rotation: [0, 0, 0] },
  files: { scale: 0.42, position: [0, 0.18, 0], rotation: [0, 0, 0] },
  barrier: { scale: 1.75, position: [0, 0.74, 0], rotation: [0, 0, 0] },
  club: { scale: 1.25, position: [0, 0.45, 0], rotation: [0, 0, 0] },
  stick: { scale: 1.35, position: [0, 0.4, 0], rotation: [0, 0, 0] },
  salt: { scale: 0.34, position: [0, 0.03, 0], rotation: [0, 0, 0] },
};
/** From the grip to the far end, in metres. */
export const heldLength = (id: PropId): number => { const h = HELD[id]; return h ? h.position[1] + h.scale * 0.45 : 0; };
/** A thing that hangs in the air beside whoever has called for it, not in their hand. */
export const floats = (m: MoveDef): boolean => m.anim === 'powerup' || m.anim === 'shoulder';
/** Frame at which what is held in an attack is put away. */
export const putAway = (m: MoveDef): number => m.startup + m.active + m.recovery * 0.65;
