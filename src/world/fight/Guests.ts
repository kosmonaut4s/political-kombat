import type { Object3D } from 'three';
import { buildFighterDef } from '@/game/characters/derive';
import { heroConfig, HEROES } from '@/game/characters/heroes';
import { pruneModels } from '@/game/engine/assets';
import { FighterView } from '@/game/rendering/FighterView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { QualityId } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { Walker } from '../actor/Walker';
import type { Crowd, Person } from '../people/crowd';
import type { Extra } from '../WorldSession';
import { playOf } from './moves';
import { warm } from './Rivals';

/** How many of the fantastic figures walk through the streets at once: each has a body like a fighter. */
const MOST: Record<QualityId, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, ULTRA: 3 };
/** Seconds until the first one, between two looks, and until a figure that did not arrive is asked for again. */
const FIRST = 0.3, LOOK = 0.5, AGAIN = 30;

interface Slot { hero: number; walker: Walker; awake: boolean; who: Person | null; own: number }

/** Dragon, bear, cyborg and the rest of HEROES as passers-by: they go where somebody of the crowd goes. */
export class Guests implements Extra {
  private readonly slots: Slot[] = [];
  private time = 0; private look = FIRST; private busy = false; private gone = false; private children = 0; private last = -1;
  private readonly rng: Rng;
  /** `mine`: the hero the player is, who does not meet themselves */
  constructor(private readonly gr: GameRenderer, private readonly root: Object3D, private readonly crowd: Crowd, private readonly mine: () => string | undefined, seed = 1) { this.rng = new Rng(seed); }

  update(dt: number) {
    this.time += dt;
    for (const s of this.slots) {
      const p = s.who, lift = s.walker.view.group.parent!;
      if (p && (p.own !== s.own || p.guest !== s.hero || !p.there)) s.who = null;
      lift.visible = !!s.who && s.awake && s.who.there > 0.5; if (!s.who || !lift.visible) continue;
      const { x: px, y, z: pz, heading, speed, clip, at } = s.who;
      s.walker.update(dt, this.time, { x: px, y, z: pz, floor: y, heading, speed, rise: 0, grounded: true }, true, playOf(clip, at));
    }
    // the city looks for new figures to light when their number is another: never two changes in one picture
    const { length } = this.root.children, still = length === this.children; this.children = length;
    if ((this.look -= dt) > 0 || !still) return;
    this.look = LOOK;
    const most = MOST[this.gr.quality.id], idle = this.slots.find((s) => !s.who && s.awake);
    if (this.slots.length > most) { this.drop(this.slots.find((s) => !s.who) ?? this.slots[0]); return; }
    // the guests of the other players come first: they see them already
    const asks = most ? this.crowd.people.find((p) => p.guise >= 0 && p.guise < HEROES.length && p.guest < 0 && p.there > 0.9 && HEROES[p.guise].id !== this.mine() && !this.slots.some((s) => s.who && s.hero === p.guise)) : undefined;
    if (asks) {
      const s = this.slots.find((s) => s.hero === asks.guise);
      if (s) { if (s.awake) { s.who = asks; s.own = asks.own; asks.guest = s.hero; } return; }
      if (this.slots.length < most) { if (!this.busy) void this.fetch(asks.guise); return; }
      if (idle) { this.drop(idle); return; }
    }
    if (idle) {
      // whoever has gone out of sight makes room for somebody else now and then
      if (idle.own >= 0 && this.rng.chance(0.4)) { this.drop(idle); return; }
      const p = this.crowd.host(idle.hero); if (p) { idle.who = p; idle.own = p.own; }
    } else if (this.slots.length < most && !this.busy) void this.fetch();
  }

  /** Whether somebody is still on the way; whoever did not arrive is not waited for. */
  get waits(): boolean { return this.busy || (this.look <= LOOK && this.slots.length < MOST[this.gr.quality.id]); }

  private async fetch(wanted?: number) {
    const { gr, root } = this, open = HEROES.map((_, i) => i).filter((i) => i !== this.last && HEROES[i].id !== this.mine() && !this.slots.some((s) => s.hero === i)), hero = wanted ?? this.rng.pick(open);
    this.busy = true; this.last = hero;
    try {
      const c = heroConfig(HEROES[hero]), v = await FighterView.load(c, buildFighterDef(c), 0, 1, gr.quality);
      if (!this.gone) await gr.upload(v.model.textures);
      if (this.gone) { v.dispose(); return; }
      const s: Slot = { hero, walker: new Walker(v).addTo(root), awake: false, who: null, own: -1 }, lift = v.group.parent!; lift.visible = false; this.slots.push(s);
      // the city puts its light on a figure with the next picture, and only then it is known what the graphics chip has to get ready
      await new Promise((yes) => requestAnimationFrame(() => requestAnimationFrame(yes)));
      if (this.slots.includes(s)) await warm(gr, lift);
      s.awake = true;
    } catch (e) { console.warn('Eine Figur ließ sich nicht laden.', e); this.look = AGAIN; } finally { this.busy = false; }
  }
  private drop(s: Slot) { this.slots.splice(this.slots.indexOf(s), 1); if (s.who && s.who.guest === s.hero) s.who.guest = -1; s.walker.dispose(); pruneModels([]); }

  /** Out of the picture while a film or a fight is played in it. Whoever they were goes on as an ordinary passer-by. */
  away() { for (const s of this.slots) { if (s.who && s.who.guest === s.hero) s.who.guest = -1; s.who = null; s.walker.view.group.parent!.visible = false; } }
  dispose() { if (this.gone) return; this.gone = true; for (const s of [...this.slots]) this.drop(s); }
}
