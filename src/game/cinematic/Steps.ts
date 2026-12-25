import type { SfxId } from '@/game/audio/AudioManager';
import type { FighterView } from '@/game/rendering/FighterView';
import type { Sound } from './Bout';

/** A foot that is put down more softly than this was only put right, and what arrives more quietly than that is lost in the noise of the place. */
const SOFT = 0.16, LOST = 0.05;
/** body and shoe that sound as they were made: mean cross-section in square metres times height, and height of the heel in metres */
const BODY = 0.18, HEEL = 0.1;

interface Shoe { gain: number; rate: number }

/** Makes the feet heard that the bodies put down. A heavy body is louder and lower, a high heel brighter. */
export class Steps {
  private id: SfxId;
  private sound: Sound;
  private shoes = new WeakMap<FighterView, Shoe>();
  constructor(id: SfxId, sound: Sound) { this.id = id; this.sound = sound; }

  /** To be asked once in every picture, after the body has moved. `near`: 1 right in front, less for whoever is further away. */
  hear(v: FighterView, near = 1, pan = 0): void {
    const k = v.body.feet.footfall();
    if (k < SOFT) return;
    let s = this.shoes.get(v);
    if (!s) this.shoes.set(v, s = Steps.shoe(v));
    const gain = Math.sqrt(k) * s.gain * near;
    if (gain > LOST) this.sound(this.id, gain, Math.max(-0.6, Math.min(0.6, pan)), s.rate);
  }

  static shoe(v: FighterView): Shoe {
    const { rig } = v.model, rest = rig.joints.rest, heel = rest.get('foot_l')!.y - rest.get('ball_l')!.y, heavy = Math.max(0.6, Math.min(1.7, ((rig.trunk?.girth ?? BODY / v.height) * v.height) / BODY));
    return { gain: Math.sqrt(heavy), rate: Math.max(0.8, Math.min(1.25, heavy ** -0.28 + (heel - HEEL) * 3)) };
  }
}
