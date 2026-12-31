import { gamepads } from '@/game/input/gamepads';
import { heldButtons, MOVES, stick } from '../input/WorldInput';
import type { LargeMap } from './LargeMap';

/** Pixels in a second with a key or the stick, and how much closer in a second with a trigger and with one press. */
const FAST = 950, TRIGGER = 2.2, STEP = 1.55;
/** Pixels a finger moves before it is no tap any more. */
const TAP = 7;
/** Something that lies on the map and scrolls by itself. */
const apart = (e: Event) => !!(e.target as Element).closest('[data-apart]');
const CLOSER = new Set(['+', '=', '*']), FURTHER = new Set(['-', '_']);
export interface MapDoes { close(): void; /** the city from above instead of its plan, or the other way round */ turn(): void; /** the way back to oneself */ home(): void; /** what lies in the middle, for a controller */ pick(): void; /** a tap beside everything */ tap(x: number, y: number): void; /** the way to what has been chosen, or the end of it */ route(): void; /** what is to be seen */ filter(): void }

/**
 * Mouse, keyboard, controller and fingers on the large map. Over its plan the input of the world is deaf. Over the city itself, where life goes on, that one keeps the keys that
 * walk, the left stick and whatever leads out of the map; everything else is for the map, here as there.
 */
export class MapInput {
  private held = new Set<string>();
  private fingers = new Map<number, { x: number; y: number }>();
  private moved = false;
  private from = { x: 0, y: 0 };
  /** what opened the map is still held and must not close it again */
  private pressed = heldButtons();
  private off = new AbortController();
  /** not there while the plan is still on its way; the map can be closed all the same */
  map: Pick<LargeMap, 'zoom' | 'drag' | 'pinch'> | null = null;
  /** the city itself is seen, and not its plan */
  live = false;
  /** the panel of the filter is open: a controller and the arrow keys are for that */
  busy = false;

  constructor(private readonly area: HTMLElement, private readonly does: MapDoes) {
    const on = { signal: this.off.signal };
    addEventListener('keydown', (e) => this.key(e), on); addEventListener('keyup', (e) => { this.held.delete(e.code); if (e.key === 'Meta') this.held.clear(); }, on); addEventListener('blur', () => this.held.clear(), on);
    area.addEventListener('contextmenu', (e) => e.preventDefault(), on);
    area.addEventListener('pointerdown', (e) => this.down(e), on); area.addEventListener('pointermove', (e) => this.move(e), on);
    for (const t of ['pointerup', 'pointercancel'] as const) area.addEventListener(t, (e) => { if (this.fingers.delete(e.pointerId) && !this.moved && t === 'pointerup' && !(e.target as Element).closest('button')) { const p = this.at(e); does.tap(p.x, p.y); } }, on);
    area.addEventListener('wheel', (e) => {
      if (apart(e)) return;
      e.preventDefault();
      // a wheel counts in lines or in pixels, and two fingers on a pad in very small steps
      const { x, y } = this.at(e), d = e.deltaMode ? e.deltaY * 33 : e.deltaY;
      this.map?.zoom(Math.exp(-Math.max(-240, Math.min(240, d)) * (e.ctrlKey ? 0.01 : 0.0022)), x, y);
    }, { ...on, passive: false });
  }

  private at(e: MouseEvent) { const b = this.area.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // over the living city a blow has the same key, and nobody strikes from up there
    if (e.code === 'KeyF') { e.preventDefault(); if (!e.repeat) this.does.filter(); return; }
    // the P that has brought the plan has been heard by the world already
    if (e.defaultPrevented) return;
    const out = e.code === 'KeyP' || e.code === 'KeyM' || e.key === 'Escape'; if (this.live && (out || (MOVES[e.code] && !e.code.startsWith('Arrow')))) return;
    if (out) { e.preventDefault(); if (e.repeat) return; if (e.code === 'KeyM') this.does.turn(); else this.does.close(); } else if (CLOSER.has(e.key)) this.map?.zoom(STEP); else if (FURTHER.has(e.key)) this.map?.zoom(1 / STEP); else if (MOVES[e.code]) { e.preventDefault(); this.held.add(e.code); }
  }
  private down(e: PointerEvent) {
    if (e.button || apart(e)) return;
    const p = this.at(e);
    if (!this.fingers.size) { this.moved = false; this.from = p; }
    this.fingers.set(e.pointerId, p);
  }
  private move(e: PointerEvent) {
    const p = this.at(e), old = this.fingers.get(e.pointerId), other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
    if (!old || !this.map) return;
    if (!this.moved) {
      if (!other && Math.hypot(p.x - this.from.x, p.y - this.from.y) < TAP) return;
      // from here on it is a movement of the map, even if it began on a button of it
      this.moved = true; this.area.setPointerCapture(e.pointerId);
    }
    this.fingers.set(e.pointerId, p);
    if (!other) { this.map.drag(p.x - old.x, p.y - old.y); return; }
    this.map.drag((p.x - old.x) / 2, (p.y - old.y) / 2);
    this.map.pinch(Math.hypot(p.x - other.x, p.y - other.y) / Math.max(1, Math.hypot(old.x - other.x, old.y - other.y)), (p.x + other.x) / 2, (p.y + other.y) / 2);
  }

  /** Once for every picture: held keys and controllers have no events. */
  poll(dt: number) {
    let right = 0, ahead = 0, closer = 0;
    for (const k of this.held) { right += MOVES[k][0]; ahead += MOVES[k][1]; }
    const now = heldButtons(), fresh = (b: number) => now.has(b) && !this.pressed.has(b);
    if (fresh(11)) this.does.filter(); if (this.busy) { this.pressed = now; return; }
    for (const g of gamepads()) { const [x, y] = this.live ? stick(g.axes[2], g.axes[3]) : stick(g.axes[0], g.axes[1]); right += x; ahead -= y; closer += (g.buttons[7]?.value ?? 0) - (g.buttons[6]?.value ?? 0); }
    if (now.has(12)) ahead++; if (now.has(13)) ahead--; if (now.has(14)) right--; if (now.has(15)) right++;
    if (right || ahead) this.map?.drag(-right * FAST * dt, ahead * FAST * dt);
    if (Math.abs(closer) > 0.05) this.map?.pinch(TRIGGER ** (closer * dt));
    if (fresh(0)) this.does.pick(); if (fresh(3)) this.does.home(); if (fresh(2)) this.does.route(); if (fresh(1) || (fresh(8) && !this.live)) this.does.close(); if (fresh(5) && !this.live) this.does.turn();
    this.pressed = now;
  }
  dispose() { this.off.abort(); }
}
