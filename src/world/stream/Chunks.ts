import { CHUNK, type Chunk, chunkOf, keyOf } from '../core/chunk';

/** Fetches a piece of the world; null where there is none. */
export type Source = (cx: number, cz: number) => Promise<Chunk | null>;
/** Somebody who wants to know what is loaded: the ground, the picture. */
export interface Keeper { add(c: Chunk): void; remove(key: string): void }

/** How many are fetched at once, milliseconds until one that failed is tried again, metres somebody has to go back before one is forgotten, and metres around the player that stay while something else is looked at. */
const AT_ONCE = 2, AGAIN = 3000, SPARE = 60, HOME = 60;

/** Keeps what lies around what is looked at loaded, and the ground under the player, and forgets the rest, never more than one new piece in a picture. */
export class Chunks {
  /** pieces that are here (or known to be missing), and those that are on their way or wait for another try */
  private readonly here = new Map<string, { cx: number; cz: number; full: boolean }>();
  private readonly waits = new Map<string, number>();
  private readonly came: { cx: number; cz: number; chunk: Chunk | null }[] = [];
  private busy = 0;
  private gone = false;

  constructor(private readonly source: Source, private readonly keepers: readonly Keeper[], /** metres around somebody that are to be loaded */ public reach: number) {}

  get count(): number { let n = 0; for (const c of this.here.values()) if (c.full) n++; return n; }

  /** How many pieces lie within reach of a place, and how many of them are here. */
  near(x: number, z: number): { here: number; all: number } {
    let here = 0, all = 0;
    for (let cx = chunkOf(x - this.reach); cx <= chunkOf(x + this.reach); cx++) for (let cz = chunkOf(z - this.reach); cz <= chunkOf(z + this.reach); cz++) if (away(cx, cz, x, z) <= this.reach) { all++; if (this.here.has(keyOf(cx, cz))) here++; }
    return { here, all };
  }

  /** Loads the piece somebody is going to stand on, before anything else. Fails when that is not possible. */
  async first(x: number, z: number): Promise<void> {
    const cx = chunkOf(x), cz = chunkOf(z), chunk = await this.source(cx, cz);
    if (!chunk) throw new Error('Dieser Teil der Welt fehlt.');
    if (!this.gone && !this.here.has(keyOf(cx, cz))) this.enter(cx, cz, chunk);
  }

  /** `x`, `z` is what is looked at, and `px`, `pz` where the player is. */
  update(x: number, z: number, now: number, px = x, pz = z): void {
    if (this.gone) return;
    const kept = (cx: number, cz: number) => away(cx, cz, x, z) <= this.reach + SPARE || away(cx, cz, px, pz) <= HOME + SPARE;
    for (const [key, c] of this.here) if (!kept(c.cx, c.cz)) { this.here.delete(key); if (c.full) for (const k of this.keepers) k.remove(key); }
    const next = this.came.shift();
    if (next && !this.here.has(keyOf(next.cx, next.cz)) && kept(next.cx, next.cz)) this.enter(next.cx, next.cz, next.chunk);
    while (this.busy < AT_ONCE) {
      // nobody falls through the ground because they look elsewhere
      const next = this.lacks(px, pz, HOME, now) ?? this.lacks(x, z, this.reach, now); if (!next) return;
      this.fetch(next.cx, next.cz, now);
    }
  }
  /** The nearest piece within `reach` that is not there and may be fetched. */
  private lacks(x: number, z: number, reach: number, now: number): { cx: number; cz: number } | null {
    let best = Infinity, at: { cx: number; cz: number } | null = null;
    for (let cx = chunkOf(x - reach); cx <= chunkOf(x + reach); cx++) for (let cz = chunkOf(z - reach); cz <= chunkOf(z + reach); cz++) {
      const key = keyOf(cx, cz), d = away(cx, cz, x, z);
      if (d <= reach && d < best && !this.here.has(key) && !((this.waits.get(key) ?? 0) > now) && !this.came.some((c) => c.cx === cx && c.cz === cz)) { best = d; at = { cx, cz }; }
    }
    return at;
  }

  private enter(cx: number, cz: number, chunk: Chunk | null) {
    this.here.set(keyOf(cx, cz), { cx, cz, full: !!chunk });
    if (chunk) for (const k of this.keepers) k.add(chunk);
  }
  private fetch(cx: number, cz: number, now: number) {
    const key = keyOf(cx, cz);
    this.busy++; this.waits.set(key, Infinity);
    this.source(cx, cz).then((chunk) => { this.waits.delete(key); this.came.push({ cx, cz, chunk }); }, (e: unknown) => {
      this.waits.set(key, now + AGAIN);
      console.warn(`Ein Teil der Welt (${key}) ließ sich nicht laden, der nächste Versuch folgt.`, e);
    }).finally(() => { this.busy--; });
  }

  dispose(): void {
    this.gone = true; this.came.length = 0;
    for (const [key, c] of this.here) if (c.full) for (const k of this.keepers) k.remove(key);
    this.here.clear();
  }
}
/** Metres to the nearest edge of a piece, 0 within it. */
const away = (cx: number, cz: number, x: number, z: number): number => Math.hypot(Math.max(0, cx * CHUNK - x, x - (cx + 1) * CHUNK), Math.max(0, cz * CHUNK - z, z - (cz + 1) * CHUNK));
