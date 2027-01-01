import { DOORS, type Door, type Kind, LOOK, RECIPES } from './BuildingsRecipe';
import { ALL, chance, type Extra, gridOf, HANGS, type House, lots, MATTER, type Parts, QUIET, shopsOf, traits, type Wall, windowOf } from './BuildingsShape';

/**
 * WHAT IS FIXED TO THE HOUSES, as models: doors, lamps, bells, numbers, letter boxes, machines, flowers, and all that stands on the roofs. Here are the rules for where they are; which ones a
 * look has stands in BuildingsRecipe, BuildingsFittings draws them around the player. What is seen from afar has a plain box in its place, which is left out where the model is there.
 */

/** The ones that stand on roofs and are seen from further away. */
export const ON_ROOF: ReadonlySet<Kind> = new Set<Kind>(['stack', 'dish', 'mast', 'solar', 'core', 'rack', 'vent']);
/** The colours that wood and metal are painted in. The first seven are for doors, see `leafOf`. */
export const PAINTS = ['#20242b', '#1d3b2a', '#5a1f1c', '#1e2f4d', '#6b4226', '#3a2418', '#24606a', '#d8d2c2', '#8b949c', '#2b2f36'] as const;
/** Numbers for each of them: kind; x, y, z of its foot in the piece; where it looks, x and z; its size along the wall and upwards; foot and number of the house; bits; paint; one of its own. */
export const FIT = 13;

const NAMES = Object.keys(LOOK) as (keyof typeof LOOK)[];
/** The door of a house: one of the three of its look, as the shader picks it with vRnd.w. */
export const doorOf = ({ look, seed }: Readonly<House>): Door | null => { const { doors } = RECIPES[NAMES[look]]; return doors ? doors[Math.floor(lots(seed).own[3] * 2.999)] : null; };
/** The paint of a door, as the shader picks it with vRnd.z. */
export const leafOf = ({ seed }: Readonly<House>) => Math.floor(lots(seed).own[2] * 6.999);
/** Where the house door of a front has its middle, and half its width; null where it has none. The shader cuts its hole by the same rule (wlShop and `door` in BuildingsShader). */
export function entryOf(h: Readonly<House>, wide: number, eaves: number, low: number): { x: number; half: number; door: Door; shops: boolean } | null {
  const door = doorOf(h), { ground, n, bay } = gridOf(h, wide, eaves); if (!door || low >= 1.5 || wide <= 7 || ground >= eaves) return null;
  const half = DOORS[door].wide / 2; if (h.look >= LOOK.state) return { x: (Math.floor(n / 2) + 0.5) * bay, half: Math.min(half, bay * 0.47), door, shops: false };
  return { x: shopsOf(wide, half).entry, half, door, shops: true };
}
/** Half the width of the door of a shop that is so wide: none, a door of two leaves, or one that slides. */
export const shopDoor = ({ seed }: Readonly<House>, wide: number) => (wide < 3 ? 0 : wide > 4.6 && (lots(seed).own[1] * 3) % 1 < 0.5 ? 1.2 : 0.775);

/** What a door stands on, down to the pavement where that lies lower than the house; it reaches a little further out than the model. */
const stoop = (out: Parts, { p, h }: Wall, x: number, half: number, deep: number) => out.box(p, h, MATTER.trim, ALL, x - half, x + half, h.foot - 0.7, h.foot + (deep > 0.4 ? 0.07 : 0.03), 0, deep);

/** The door of a front and what belongs to it: a step, a lamp, a bell, the number of the house, letter boxes, a camera, the head of a lion. */
function entrance(out: Parts, w: Wall) {
  const { p, h, wide, from: a, to: b, eaves, low, fine, hides } = w;
  const e = entryOf(h, wide, eaves, low); if (!e || e.x - e.half < a || e.x + e.half > b) return;
  const { look, foot, seed } = h, { model, high } = DOORS[e.door], quiet = (h.bits & QUIET) > 0, { lamp, cyber } = RECIPES[NAMES[look]], { x, half } = e, any = (k: number) => chance(seed, k);
  out.fit(p, h, e.door, x, foot, 0, (half * 2) / model, model > 2.6 ? 0.92 : 1, leafOf(h)); stoop(out, w, x, half + 0.12, 0.62);
  // to the right of it is the pier that the shops leave free, or the wall
  const side = x + half + (e.shops ? 0.17 : e.door === 'portal' || look < LOOK.baroque && look !== LOOK.state ? 0.3 : 0.66); if (side + 0.2 > b) return;
  out.fit(p, h, 'plate', side, foot + 1.78, 0, 0.8, 0.8, 0, any(420));
  if (fine) out.fit(p, h, 'bell', side, foot + 1.22, 0, 1, 1);
  if (lamp) for (const at of e.shops ? [side] : [side, 2 * x - side]) if (at > a + 0.3 && !hides(false, at - 0.2, at + 0.2, foot + 2.1, foot + 3.1)) out.fit(p, h, lamp, at, foot + (lamp === 'lantern' ? 2.08 : 2.3), 0, 1, 1);
  if (!fine) return;
  // a narrow door leaves room for the letter boxes of everybody in the house
  if (e.shops && half < 1 && look > LOOK.old) out.fit(p, h, 'post', x + half + 0.72, foot + 0.92, 0, 0.8, 0.8);
  const left = x - half - 0.16 > a + 0.1, at = left ? x - half - 0.16 : side, y = foot + (left ? 2.55 : 3.1); if (!quiet && cyber[1] > 0 && (look >= LOOK.glass ? any(421) < 0.8 : any(421) < 0.25) && !hides(false, at - 0.3, at + 0.3, y - 0.1, y + 0.5)) out.fit(p, h, 'eye', at, y, 0, 1, 1);
  if (!e.shops && (look === LOOK.baroque || look === LOOK.museum) && any(317) >= 0.6 && any(407) >= 0.6) out.fit(p, h, 'lion', x, foot + high + 0.42, 0, 1, 1);
}

export const fitExtra: Extra = {
  dress(out, w) {
    const { p, h, wide, a, b, from, to, eaves, low, blind, front, main, id, fine, hides } = w, { look, foot, seed } = h, recipe = RECIPES[NAMES[look]], any = (k: number) => chance(seed ^ (id << 7), k); if (look === LOOK.memorial || look === LOOK.canopy || look === LOOK.palace) return;
    const { ground, storey, n, bay, floors } = gridOf(h, wide, eaves);
    if (low < 1.5 && !blind) {
      if (look === LOOK.plain) {
        // a shed has a gate that rolls up, a small one where there is no room for more
        if (wide > 3.4 && eaves > 2.6 && (main || any(1) < (front ? 0.9 : 0.35))) { const s = Math.min(1, (eaves - 0.25) / 3), x = Math.min(wide - 1.6, Math.max(1.6, wide * (0.3 + 0.4 * any(2)))); if (x - 1.35 * s > from && x + 1.35 * s < to && !out.doorBy(p, h, x, 8)) { out.fit(p, h, 'shutter', x, foot, 0, s, s, 8); out.stand(p, h, MATTER.metal, HANGS, x - 1.3 * s, x + 1.3 * s, foot, foot + 2.9 * s, 0, 0.1, x, 0); stoop(out, w, x, 1.35 * s, 0.3); if (!(h.bits & QUIET)) out.fit(p, h, 'lamp', x, foot + 3 * s + 0.02, 0, 1, 1); } }
        else if (wide > 2 && eaves > 2.3 && (main || any(3) < (front ? 0.8 : 0.3))) { const x = wide * 0.5, s = Math.min(1, (eaves - 0.2) / 2.8); if (x - 0.8 > from && x + 0.8 < to && !out.doorBy(p, h, x, 14)) { out.fit(p, h, 'shutter', x, foot, 0, 0.5, s * 0.8, 8); stoop(out, w, x, 0.68, 0.3); } }
      } else if (front && ground < eaves && wide > (look < LOOK.state ? 4 : 7)) {
        entrance(out, w);
        // a door in the front of every shop
        if (look < LOOK.state) for (const { x0, x1 } of shopsOf(wide, DOORS[doorOf(h)!].wide / 2).shops) { const half = shopDoor(h, x1 - x0), x = (x0 + x1) / 2; if (half && x - half > from && x + half < to) { out.fit(p, h, half > 1 ? 'slide' : 'glass', x, foot, 0, half > 1 ? 0.97 : 1, 1, half > 1 || lots(seed).own[2] < 0.5 ? 8 : 9); stoop(out, w, x, half + 0.03, 0.3); } }
      } else if (wide > 2 && eaves > (wide > 16 || look === LOOK.state ? 4 : 2.3) /* a low wall of stone, or a long one, holds up a terrace */ && (front || main || (wide > 5 && any(4) < 0.62))) {
        // the way into the yard, or into a house that is too small for more: a door, or the gate of a garage
        const narrow = wide < 5 || ground >= eaves, garage = !narrow && look !== LOOK.baroque && look < LOOK.palace && any(6) < 0.35 && wide > 7, half = garage ? 1.35 : 0.75, x = narrow ? wide / 2 : (Math.floor(n * (0.2 + 0.6 * any(5))) + 0.5) * bay, s = Math.min(1, (eaves - 0.1) / 2.84);
        if (x - half > from + 0.1 && x + half < to - 0.1 && !out.doorBy(p, h, x, 14) && !hides(false, x - half, x + half, foot, foot + 3)) {
          // it takes the place of a window, which is closed with stone around it
          const broad = Math.max(half + 0.16, narrow ? 0 : windowOf(h, bay, storey).half + 0.14), head = Math.max(garage ? 3.5 : 3.3, Math.min(ground - 0.25, 4.2)), deep = 0.07; out.box(p, h, MATTER.trim, ALL, Math.max(from, x - broad), Math.min(to, x + broad), foot - 0.7, foot + Math.min(head, eaves), 0, deep);
          out.fit(p, h, garage ? 'shutter' : 'front', x, foot, deep, 1, s, garage ? 8 : leafOf(h)); if (fine) { if (eaves > 3.4) out.fit(p, h, 'lamp', x, foot + (garage ? 3.02 : 2.84), deep, 1, 1); } stoop(out, w, x, half, 0.5);
        }
      }
    }
    // geraniums on the sills of the lower floors, where somebody lives
    const { flowers } = recipe; if (!fine || blind || !flowers || wide < 3 || h.bits & QUIET && look >= LOOK.state) return;
    const { half, sill } = windowOf(h, bay, storey), first = Math.max(0, Math.ceil((low - ground) / storey)); if (sill < 0.5 || half > 1.1) return;
    // the small windows of the stairs, in one of these bays, are at another height, see wnShape
    const every = look === LOOK.slab ? 2 : 3, stairs = look <= LOOK.slab ? (Math.floor(traits(seed)[0] * every) + 1) % every : -1;
    for (let l = first, k = 50; l < Math.min(floors, 4); l++) for (let c = 0; c < n; c++, k++) { const x = (c + 0.5) * bay, y = foot + ground + l * storey + sill; if (any(k) < flowers && c % every !== stairs && x - half > a && x + half < b && !hides(false, x - half, x + half, y - 0.3, y + 0.6) && !hides(true, x - half, x + half, y - 0.3, y + 0.6)) out.fit(p, h, 'flowers', x, y - 0.12, 0.02, Math.min(1.35, half * 1.8), 0.85); }
  },
  deck(out, p, h, y, corners, box, room, seed, fine) {
    const { look, high } = h, { roof } = RECIPES[NAMES[look]], any = (k: number) => chance(seed, k), quiet = (h.bits & QUIET) > 0, south = p.nz >= 0 ? 1 : -1; if (!roof) return;
    const [chimneys, dishes, sun, machines] = roof;
    for (const [i, [cu, cd]] of corners.entries()) {
      /** As far towards this corner as something may be that needs so much room around it; null if it would stand in what is in the middle. */
      const spot = (r: number): readonly [number, number] | null => { const t = Math.min(0.66, 1 - r / room); return t * Math.hypot(cu, cd) > box + r ? [cu * t, cd * t] : null; };
      const r = any(60 + i), k = 70 + i * 5; let s: readonly [number, number] | null;
      if (r < chimneys) { if ((s = spot(0.75))) { const [u, d] = s; out.fit(p, h, 'stack', u, y - 0.1, d, 1, 0.8 + 0.25 * any(k)); out.stand(p, h, MATTER.trim, ALL, u - 0.36, u + 0.36, y - 0.1, y + 1.9, d - 0.36, d + 0.36, u, d, 1); continue; } }
      else if (r < chimneys + sun) { if ((s = spot(2.2))) { const [u, d] = s; for (let j = -1; j < 2; j++) { const x = u + j * 1.4; out.fit(p, h, 'solar', x, y - 0.05, d, 1, 1, 0, south); out.stand(p, h, MATTER.metal, ALL, x - 0.55, x + 0.55, y, y + 1.2, d - 0.3, d + 0.3, x, d, 1); } continue; } }
      else if (r < chimneys + sun + machines && !quiet) {
        if ((s = spot(1.3))) {
          const [u, d] = s, core = any(k + 1) < 0.4, size = core ? 0.8 : 0.42; out.stand(p, h, MATTER.metal, ALL, u - size, u + size, y, y + 1.7, d - size, d + size, u, d, 1);
          if (core) out.fit(p, h, 'core', u, y - 0.05, d, 1, 1); else for (const x of [u - 0.5, u + 0.5]) out.fit(p, h, 'rack', x, y - 0.05, d, 1, 1);
          continue;
        }
      } else if (r < chimneys + sun + machines + dishes && (s = spot(0.8))) { out.fit(p, h, 'dish', s[0], y - 0.03, s[1], 1, 1, 0, south); continue; }
      if (fine && any(k + 2) < 0.7 && (s = spot(1))) { out.fit(p, h, 'vent', s[0], y - 0.05, s[1], 1, 1); if (any(k + 3) < 0.5) out.fit(p, h, 'vent', s[0] + 0.5, y - 0.05, s[1] + 0.6, 0.7, 0.75); }
    }
    if (high > 24 && !quiet && room > box + 1.4 && any(6) < 0.2) { const u = box + 1.2; out.fit(p, h, 'mast', u, y - 0.1, 0, 1.1, 1.1 + 0.6 * any(7)); }
  },
};
