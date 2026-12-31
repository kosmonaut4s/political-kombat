import { type BufferGeometry, Color, DataTexture, Group, type Material, Mesh, Vector4 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { CLUB, PARTY, PLAN, STAGE } from '../under/club';
import { HALL, inRoom, PLATFORM, RAILS } from '../under/area';
import { copies } from './city/LifeShape';
import { deckShape, lightShape, LEVELS, partyLooks } from './city/RoofParties';
import { ceiling, vault } from './UnderHall';
import { underLook } from './UnderLook';
import { posterAt, posters } from './UnderPosters';
import { PART, Shape } from './UnderShape';
import { signs } from './UnderSigns';

/** The two colours of the club, as places on the circle of colours for the lights and as they fall on whoever is there. */
const HUES = [0.9, 0.52] as const, PINK = new Color('#ff3fb4'), BLUE = new Color('#35c8ff');
/** What the lights do to everybody at this moment. */
export const clubTint = (to: Color, time: number): Color => to.copy(PINK).lerp(BLUE, 0.5 + 0.5 * Math.sin(time * 0.52));

/** The hall itself: a platform from one wall to the other, with a pit for the old train. */
function shape(): BufferGeometry {
  const { x, z, dx, dz, floor, long: L, wide: W } = CLUB, s = new Shape({ x, y: floor, z, dx, dz }), [p0, p1, edge, back] = PLAN.PIT, H = PLATFORM.high;
  for (const k of [-1, 1]) { s.along(-L, L, k * W, 0, vault(W) + 0.02, -k, PART.wall); s.across(k * L, -W, W, 0, HALL.high, -k, PART.wall); }
  ceiling(s, CLUB, vault, L, 14, PART.vault);
  for (const [a0, a1, c1] of [[-L, p0, W], [p0, p1, edge]] as const) s.flat(a0, a1, -W, c1, H, PART.top); s.flat(p0, p1, back, W, H, PART.top);
  s.along(p0, p1, edge, 0, H, 1, PART.side); s.along(p0, p1, back, 0, H, -1, PART.side); s.across(p0, edge, back, 0, H, 1, PART.side); s.flat(p0, p1, edge, back, 0, PART.bed);
  for (const g of [-0.72, 0.72]) { const c = RAILS + g; s.flat(p0, p1, c - 0.045, c + 0.045, 0.14, PART.rail); s.along(p0, p1, c - 0.045, 0, 0.14, -1, PART.rail); s.along(p0, p1, c + 0.045, 0, 0.14, 1, PART.rail); }
  // threads of light up the walls and along under the ceiling
  for (const k of [-1, 1]) { const at = (d: number) => [Math.min(k * (W - d), k * (W - d - 0.05)), Math.max(k * (W - d), k * (W - d - 0.05))] as const; for (let a = -14.25; a < 15; a += 4.75) s.box(a - 0.025, a + 0.025, ...at(0.02), H, vault(W), PART.neon); s.box(-L, L, ...at(0.02), vault(W) - 0.12, vault(W) - 0.07, PART.neon); }
  for (let c = -6.6; c < edge; c += 2.2) s.box(L - 0.05, L - 0.02, c - 0.025, c + 0.025, H, vault(c), PART.neon);
  // old posters above the benches, between the threads
  [2.375, 7.125, 11.875, 16.625].forEach((a, i) => { s.poster(posterAt((i * 5 + 2) % 12), a - 1.2, a + 1.2, -W + 0.015, 1.95, 3.55, 1); });
  return s.geometry();
}

/** The hidden club, made when somebody comes close and shown only to those who are inside. */
export class UnderClub {
  readonly group = new Group();
  private readonly d = new Disposer(); private readonly hall: Mesh; private seated = false;
  constructor(time: { value: number }, q: QualityId) {
    const { d, group } = this, { beams, fans, text } = LEVELS[q], glow = d.add(new DataTexture(new Uint8Array([120, 52, 150, 255]), 1, 1)); glow.needsUpdate = true; group.visible = false; group.userData.layer = true;
    const look = d.add(underLook({ tile: '#352a4d', glow: '#ff3fb4', sky: 2 }, false, time, signs(), posters(), undefined, { hall: { value: new Vector4(CLUB.x, CLUB.z, CLUB.dx, CLUB.dz) }, foot: { value: CLUB.floor + PLATFORM.high }, step: { value: 0 } }));
    this.hall = new Mesh(d.add(shape()), look); this.hall.receiveShadow = true; group.add(this.hall);
    const { solid, light } = partyLooks(d, { uTime: time, uGlow: { value: glow }, uHaze: { value: new Color(0.05, 0.02, 0.08) }, uCalm: { value: 0 } }, [PARTY], text);
    for (const [shape, m, order] of [[deckShape(q !== 'LOW', true), solid, 0], [lightShape(beams, fans, true), light, 13]] as const) { const c = copies(d.add(shape), m, 1); d.add(c.mesh.geometry); c.data.set([PARTY.x, STAGE, PARTY.z, PARTY.turn, 0, 0, ...HUES]); c.show(1); c.mesh.renderOrder = order; group.add(c.mesh); }
  }
  /** Puts the benches there once they have been loaded. */
  seat(benches: BufferGeometry | null) {
    if (this.seated || !benches) return; this.seated = true; const m = new Mesh(benches, this.hall.material as Material), [x, z] = inRoom(CLUB, 0, PLAN.SEATS.c); m.castShadow = m.receiveShadow = true; m.position.set(x, CLUB.floor + PLATFORM.high, z); m.rotation.y = PARTY.turn; this.group.add(m);
  }
  dispose() { this.group.removeFromParent(); this.d.dispose(); }
}
