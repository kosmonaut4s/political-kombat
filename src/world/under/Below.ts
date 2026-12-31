import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { Object3D, PerspectiveCamera } from 'three';
import { Ground } from '../core/Ground';
import type { Mover } from '../core/mover';
import type { UnderView } from '../view/UnderView';
import { doorNear, type End, wayAt, WAYS } from './doors';
import { UnderSound } from '../sound/UnderSound';
import { Folk } from './folk';
import { Rider } from './Rider';
import type { Train } from './trains';

/** Metres from an entrance at which everything below it is made ready, and seconds of the blink in which one passes from the one into the other. */
const EARLY = 70, OUT = 0.13, IN = 0.3;

/** The other half of the world: what lies below the city, once somebody has come near one of its stairs, and whether the player is down there. */
export class Below {
  readonly ground = new Ground();
  view: UnderView | null = null;
  on = false;
  readonly rider = new Rider();
  /** those who wait, ride and go up again */
  readonly folk = new Folk();
  /** the time of the city that the picture shows the trains at */
  when = 0;
  readonly sound = new UnderSound();
  /** a train hoots at the player, who stands on its rails */
  onHorn: (() => void) | null = null;
  /** the train of the player is on its way to another station */
  onNext: ((t: Train) => void) | null = null;
  /** how much of the picture is seen while somebody passes through: 1 all of it, 0 nothing */
  light = 1;
  private hops: { go: () => void; slow: number } | null = null;
  /** Goes to another place below the city once it is dark; it takes `slow` seconds until it is. */
  hop(go: () => void, slow: number) { this.hops ??= { go, slow }; }
  private way: { from: End; to: End } | null = null;
  private asked = false; private gone = false;
  constructor(private readonly gr: GameRenderer) { this.rider.onHorn = () => { this.sound.shot('horn', 0.8); this.onHorn?.(); }; this.rider.onNext = (t) => { this.sound.shot('station', 0.3); this.onNext?.(t); }; }
  /** Back up in the city. */
  leave() { this.hops = null; this.rider.leave(); this.sound.stop(); }

  /** Has all of it made; safe to ask for again and again. */
  async load(): Promise<void> {
    if (this.asked) return; this.asked = true;
    try {
      const [{ UnderView }, { allChunks }, { clubWalls }] = await Promise.all([import('../view/UnderView'), import('./area'), import('./club')]); if (this.gone) return;
      for (const c of allChunks(clubWalls())) this.ground.add(c);
      this.view = new UnderView(this.gr);
    } catch (e) { this.asked = false; throw e; }
  }

  /** One picture. Gives back the way somebody goes through at the darkest moment: whoever asks puts the player on its other side. */
  update(dt: number, { x, y, z }: Mover, free: boolean, lens: PerspectiveCamera, who: readonly Object3D[]): { from: End; to: End } | null {
    const near = this.on ? null : doorNear(x, z, EARLY); if (near) { void this.load().catch((e) => console.warn('Der Untergrund ließ sich nicht laden.', e)); this.view?.prepare(WAYS.find((w) => w.from === near)!.to, lens, who); }
    if (this.hops) { const { go, slow } = this.hops; this.light = Math.max(0, this.light - dt / slow); if (!this.light) { this.hops = null; go(); } return null; }
    this.way ??= free ? wayAt(x, y, z) : null;
    if (!this.way) { this.light = Math.min(1, this.light + dt / IN); return null; }
    this.light = Math.max(0, this.light - dt / OUT); if (this.light > 0 || !this.view) return null;
    const { way } = this; this.way = null; return way;
  }
  dispose() { this.gone = true; this.sound.dispose(); this.view?.dispose(); this.view = null; }
}
