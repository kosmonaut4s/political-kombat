import type { Extra } from '../WorldSession';
import { pointAt, type Route, spotOn } from '../plan/route';
import type { Navi } from './Navi';
import { uFoe, uRide, uWay, WAY, WAY_GAP } from './city/StreetsLine';

interface Spot { x: number; z: number }
export interface Wants {
  navi: Pick<Navi, 'route' | 'at' | 'walk'>;
  /** the light that somebody has gathered by running on the line */ light(): number;
  /** where somebody has to go, if they have something to do */ goal(x: number, z: number): Spot | null;
  /** places that still wait for light */ dark(): readonly Spot[];
  /** who has not been beaten yet, and would fight */ foes(): readonly Spot[];
  /** the first time that somebody has gathered all of it */ onFull(): void;
}
/** Seconds between two looks, metres within which a dark place calls somebody who has nothing else to do, metres from a goal from which on nobody needs a line, metres beside a way after which there is another one, and metres from which an opponent is felt. */
const LOOK = 0.4, CALLS = 320, THERE = 14, OFF = 32, NEAR = 34;

/** What the line of light in the kerb says: it runs to where somebody wants to go, or to the next place without light; it beats in red near an opponent; and it flares around whoever runs on it. */
export class KerbLine implements Extra {
  private look = 0; private sure = 0; private fear = 0; private full = false;
  private own: { route: Route; to: Spot; at: number } | null = null;
  constructor(private readonly wants: Wants) { }

  update(dt: number, x: number, z: number): void {
    const { wants: w } = this, way = uWay.value, light = w.light(), to = (is: number, wants: number, pace: number) => is + Math.max(-dt * pace, Math.min(dt * pace, wants - is));
    uRide.value = light; if (light === 1 && !this.full) { this.full = true; w.onFull(); }
    if ((this.look -= dt) <= 0) {
      this.look = LOOK; const r = this.way(x, z); this.sure = r ? 1 : 0; if (r) this.lay(r.route, r.at);
      const foe = this.nearest(w.foes(), x, z, NEAR); this.fear = foe ? 1 : 0; if (foe) { uFoe.value.x = foe.x; uFoe.value.y = foe.z; }
    }
    way[0].w = to(way[0].w, this.sure, 1.6); uFoe.value.z = to(uFoe.value.z, this.fear, 1.2);
  }

  /** The way that is shown, and how much of it lies behind: the one of the navigation, or one of its own that nobody had to ask for. */
  private way(x: number, z: number): { route: Route; at: number } | null {
    const { navi, goal, dark } = this.wants; if (navi.route) { this.own = null; return { route: navi.route, at: navi.at }; }
    const to = goal(x, z) ?? this.nearest(dark(), x, z, CALLS); if (!to || Math.hypot(to.x - x, to.z - z) < THERE) return this.own = null;
    const was = this.own; if (was && Math.hypot(was.to.x - to.x, was.to.z - to.z) < 4) { const s = spotOn(was.route, x, z, was.at); if (s.off < OFF) { was.at = s.at; return was; } }
    const route = navi.walk(x, z, to); this.own = route && { route, to: { x: to.x, z: to.z }, at: 0 }; return this.own;
  }
  /** Points of the way that stay where they are while somebody goes along it. */
  private lay(r: Route, at: number) { const first = Math.max(0, Math.floor(at / WAY_GAP) - 1); for (let i = 0; i < WAY; i++) { const m = Math.min(r.length, (first + i) * WAY_GAP), [x, z] = pointAt(r, m), p = uWay.value[i]; p.x = x; p.y = z; p.z = m; } }
  private nearest(all: readonly Spot[], x: number, z: number, within: number): Spot | null { let best: Spot | null = null, least = within; for (const s of all) { const d = Math.hypot(s.x - x, s.z - z); if (d < least) { least = d; best = s; } } return best; }

  dispose() { uWay.value[0].w = uFoe.value.z = uRide.value = 0; }
}
