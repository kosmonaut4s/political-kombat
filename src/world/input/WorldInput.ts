import { DEFAULT_KEYS, DEFAULT_PAD, type KeyMap, type PadMap } from '@/game/input/actions';
import { gamepads } from '@/game/input/gamepads';

/** What is wanted at the moment: to the right, ahead and, for whoever can fly, up (all -1 to 1), and how. */
export interface Intent { right: number; ahead: number; up: number; run: boolean; jump: boolean }
export type Command = 'jump' | 'use' | 'view' | 'map' | 'plan' | 'figure' | 'leave' | 'cheats' | 'strike' | Strike;
/** The four blows, on the same buttons as in every other fight. */
export type Strike = 'lp' | 'hp' | 'lk' | 'hk';
const STRIKES: readonly Strike[] = ['lp', 'hp', 'lk', 'hk'];

export const MOVES: Readonly<Record<string, readonly [right: number, ahead: number]>> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const COMMANDS: Readonly<Record<string, Command>> = { Space: 'jump', KeyE: 'use', KeyV: 'view', KeyM: 'map', KeyP: 'plan', KeyC: 'figure', Escape: 'leave', KeyF: 'strike' };
const PAD: readonly (readonly [button: number, does: Command])[] = [[0, 'jump'], [1, 'strike'], [2, 'use'], [3, 'view'], [4, 'cheats'], [5, 'figure'], [8, 'map'], [9, 'leave']];
/** while the map lies over the city, which has the other buttons */
const ABOVE: typeof PAD = [[4, 'use'], [5, 'plan'], [8, 'map'], [9, 'leave']];
/** Radians for a pixel of the mouse and of a finger, and in a second with the stick; pixels a finger moves for full speed; share of a stick that is nothing. */
const MOUSE = 0.0023, FINGER = 0.0055, STICK = 2.8, SWAY = 56, DEAD = 0.16;

/** A stick without the part in its middle that is nothing. */
export const stick = (x = 0, y = 0): [number, number] => { const r = Math.hypot(x, y), k = Math.max(0, r - DEAD) / (1 - DEAD) / (r || 1); return [x * k, y * k]; };
/** The buttons that are down at the moment, on whichever controller. */
export const heldButtons = (): Set<number> => new Set(gamepads().flatMap((g) => g.buttons.flatMap((b, i) => (b.pressed ? [i] : []))));

/**
 * Mouse, keyboard, controller and fingers in the open world. The fight has an input of its own, which knows buttons only; walking and looking
 * around need directions of any size.
 */
export class WorldInput {
  onCommand: ((c: Exclude<Command, 'jump'>) => void) | null = null;
  /** every press of whatever jumps or rises, and when it was: a key is heard late while a picture takes long */
  onTap: ((at: number) => void) | null = null;
  private held = new Set<string>();
  private jump = false;
  private yaw = 0;
  private pitch = 0;
  private drag = false;
  private walk: { id: number; x: number; y: number; right: number; ahead: number } | null = null;
  private look: { id: number; x: number; y: number } | null = null;
  private lift: { id: number; up: number } | null = null;
  private pressed = new Set<number>();
  private hurry = false;
  private deaf = false;
  private caught = false;
  /** the wheel has been pressed to get the pointer of the mouse: that is no wish for the menu */
  freed = false;
  /** the city is seen from above, and the mouse was caught before */
  private above = false; private had = false;
  /** a fight goes on in the street: then the buttons of a controller are those of the fight */
  fighting = false;
  private shield = { mouse: false, pad: false, finger: null as number | null };
  private off = new AbortController();

  constructor(private readonly area: HTMLElement, private readonly keys: KeyMap = DEFAULT_KEYS[0], private readonly pads: PadMap = DEFAULT_PAD) {
    const { signal } = this.off, on = { signal };
    addEventListener('keydown', (e) => this.key(e, true), on); addEventListener('keyup', (e) => this.key(e, false), on); addEventListener('blur', () => this.release(), on);
    // while the menu of the browser is open nobody hears that a key is let go
    area.addEventListener('contextmenu', (e) => e.preventDefault(), on);
    // pressing the wheel would begin to scroll
    area.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }, on);
    area.addEventListener('pointerdown', (e) => this.down(e), on); addEventListener('pointermove', (e) => this.move(e), on);
    for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, (e) => this.up(e), on);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); }, on);
    // the mouse is caught some time after it has been asked for: meanwhile something may have come to lie over the world
    document.addEventListener('pointerlockchange', () => { if (this.deaf && document.pointerLockElement === this.area) { this.caught = true; document.exitPointerLock(); } }, on);
  }

  give(c: Command, at = performance.now()) { if (c === 'jump') { this.jump = true; this.onTap?.(at); } else this.onCommand?.(c); }
  /** A finger on one of the buttons for flying, up (1) or down (-1), until it is lifted. */
  climb(up: number, id: number) { if (this.deaf) return; this.lift = { id, up }; if (up > 0) this.onTap?.(performance.now()); }
  /** A finger on the button of the guard, until it is lifted. */
  cover(id: number) { if (!this.deaf) this.shield.finger = id; }
  /** The guard is held up. */
  get guards(): boolean { const { mouse, pad, finger } = this.shield; return mouse || pad || finger !== null || this.keys.block.some((k) => this.held.has(k)); }
  /** Going back, which is ducking in a fight. */
  get low(): boolean { let a = this.stick.ahead + (this.walk?.ahead ?? 0); for (const k of this.held) a += MOVES[k]?.[1] ?? 0; return a < -0.5; }
  /** Running with a tap: it lasts until the thumb leaves the stick, or until the next tap. */
  toggleRun() { if (!this.deaf) this.hurry = !this.hurry; }
  /** The thumb that walks, where it was put down and how far it has been pulled, for the picture of the stick. */
  get thumb() { return { walk: this.walk, hurry: this.hurry }; }
  release() { this.held.clear(); this.jump = this.drag = this.hurry = false; this.walk = this.look = this.lift = null; this.shield = { mouse: false, pad: false, finger: null }; }

  /** While something lies over the world nothing here is meant for it. Whatever is held at that moment is let go, and a button that is still held afterwards has not been pressed again. */
  mute(on: boolean) {
    if (on === this.deaf) return;
    this.release(); this.deaf = on; this.yaw = this.pitch = this.stick.right = this.stick.ahead = this.stick.up = 0; this.stick.run = false; this.pressed = heldButtons();
    if (on) { this.caught = document.pointerLockElement === this.area; if (this.caught) document.exitPointerLock(); } else if (this.caught) this.catch();
  }

  /** From above the mouse, the arrow keys and most of a controller belong to the map that lies over the city, and Escape is a key like any other. Afterwards the mouse is caught again. */
  overlook(on: boolean) {
    if (on === this.above) return;
    this.above = on; this.drag = this.shield.mouse = false; for (const k of this.held) if (k.startsWith('Arrow')) this.held.delete(k);
    // the plan of the map lay over the world before, and has already let the mouse go
    if (on) { const locked = document.pointerLockElement === this.area; this.had = locked || (this.deaf && this.caught); this.caught = false; if (locked) document.exitPointerLock(); } else if (this.had && this.deaf) this.caught = true; else if (this.had) this.catch();
  }
  /** A thumb on the stick, wherever that is drawn; the first one that walks. */
  tread(e: { pointerId: number; clientX: number; clientY: number }) { if (!this.deaf && !this.walk) this.walk = { id: e.pointerId, x: e.clientX, y: e.clientY, right: 0, ahead: 0 }; }

  private key(e: KeyboardEvent, down: boolean) {
    // the Escape that has closed something over the world is used up
    if (this.deaf || (down && e.code === 'Escape' && e.defaultPrevented)) return;
    // whoever writes something does not walk
    if (down && e.code !== 'Escape' && (e.target as Element | null)?.closest?.('input, textarea, select')) return;
    // a key that is let go is let go, whatever else is held; and while Cmd is held a Mac does not tell about the others
    if (!down && e.key === 'Meta') this.held.clear();
    if (down && (e.ctrlKey || e.metaKey || e.altKey)) return;
    if (down && this.above && e.code.startsWith('Arrow')) return;
    // a key that walks or does something here keeps doing that, whatever it is in a fight
    const walks = !!MOVES[e.code] || e.code.startsWith('Shift'), c = COMMANDS[e.code] ?? (walks ? undefined : STRIKES.find((a) => this.keys[a].includes(e.code)));
    if (!c && !walks && !this.keys.block.includes(e.code)) return;
    // a button that has the focus is not meant, except in a panel that lies over the world; it is pressed when the key is let go
    const theirs = c === 'jump' && !!(e.target as Element | null)?.closest?.('[data-modal]');
    if (!theirs) e.preventDefault();
    if (!down) { this.held.delete(e.code); return; }
    if (theirs) return;
    this.held.add(e.code); if (c && !e.repeat) this.give(c, e.timeStamp);
  }
  /** Where the mouse cannot be caught it turns the view while it is held. */
  private catch() { this.freed = false; try { void Promise.resolve(this.area.requestPointerLock()).catch(() => undefined); } catch { /* not offered */ } }
  private down(e: PointerEvent) {
    if (this.deaf) return;
    if (e.pointerType !== 'touch') {
      if (this.above) return;
      if (e.button === 2) this.shield.mouse = true;
      // the wheel gives the pointer free and catches it again
      if (e.button === 1) { if (document.pointerLockElement === this.area) { this.freed = true; this.drag = false; document.exitPointerLock(); } else this.catch(); }
      if (e.button) return;
      // the first click catches the mouse, every other one is a blow
      if (document.pointerLockElement === this.area) this.give('strike');
      this.drag = true; this.catch();
    } else if (e.clientX < innerWidth * 0.45 && !this.walk) this.tread(e);
    else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  private move(e: PointerEvent) {
    if (this.deaf) return;
    const { walk, look } = this;
    if (e.pointerId === walk?.id) { walk.right = (e.clientX - walk.x) / SWAY; walk.ahead = (walk.y - e.clientY) / SWAY; } else if (e.pointerId === look?.id) {
      this.yaw -= (e.clientX - look.x) * FINGER; this.pitch -= (e.clientY - look.y) * FINGER; look.x = e.clientX; look.y = e.clientY;
    } else if (e.pointerType !== 'touch' && (this.drag || document.pointerLockElement === this.area)) {
      // some browsers report one huge leap when the mouse is caught
      const leap = (v: number) => (Math.abs(v) > 300 ? 0 : v);
      this.yaw -= leap(e.movementX) * MOUSE; this.pitch -= leap(e.movementY) * MOUSE;
    }
  }
  private up(e: PointerEvent) { if (e.pointerId === this.shield.finger) this.shield.finger = null; if (e.button === 2) this.shield.mouse = false; if (e.pointerId === this.walk?.id) { this.walk = null; this.hurry = false; } else if (e.pointerId === this.look?.id) this.look = null; else if (e.pointerId === this.lift?.id) this.lift = null; else if (e.pointerType !== 'touch') this.drag = false; }

  /** To be called once in every picture: controllers have no events. Returns how far the view has been turned since the last time. */
  poll(dt: number): { yaw: number; pitch: number } {
    this.stick.right = this.stick.ahead = this.stick.up = 0; this.stick.run = this.shield.pad = false;
    if (this.deaf) return { yaw: 0, pitch: 0 };
    const now = new Set<number>();
    for (const g of gamepads()) {
      // only a known device tells what its other axes are; elsewhere they can be pedals, which rest at -1
      const [x, y] = stick(g.axes[0], g.axes[1]), [u, v] = g.mapping === 'standard' ? stick(g.axes[2], g.axes[3]) : [0, 0];
      this.stick.right += x; this.stick.ahead -= y; this.yaw -= u * STICK * dt; this.pitch -= v * STICK * 0.7 * dt;
      if (!this.above) this.stick.up += Number(!!g.buttons[0]?.pressed) - Number(!!g.buttons[1]?.pressed);
      const blows = this.fighting ? STRIKES.flatMap((a) => this.pads[a].map((b) => [b, a] as const)) : [], cover = this.fighting ? this.pads.block : [], taken = new Set([...blows.map(([b]) => b), ...cover]);
      if (cover.some((b) => g.buttons[b]?.pressed)) this.shield.pad = true;
      if ((g.buttons[7]?.pressed && !taken.has(7) && !this.above) || (g.buttons[10]?.pressed && !taken.has(10))) this.stick.run = true;
      for (const [b, c] of [...blows, ...(this.above ? ABOVE : PAD).filter(([b]) => !taken.has(b))]) if (g.buttons[b]?.pressed) { now.add(b); if (!this.pressed.has(b)) this.give(c); }
    }
    this.pressed = now;
    const turned = { yaw: this.yaw, pitch: this.pitch };
    this.yaw = this.pitch = 0;
    return turned;
  }
  private readonly stick = { right: 0, ahead: 0, up: 0, run: false };

  /** For the next step. A jump is only given once, and never lost between two steps. */
  intent(): Intent {
    let right = this.stick.right + (this.walk?.right ?? 0), ahead = this.stick.ahead + (this.walk?.ahead ?? 0);
    for (const k of this.held) { const m = MOVES[k]; if (m) { right += m[0]; ahead += m[1]; } }
    const jump = this.jump, far = this.walk ? Math.hypot(this.walk.right, this.walk.ahead) > 1.25 : false;
    this.jump = false;
    const up = this.stick.up + (this.lift?.up ?? 0) + Number(this.held.has('Space')) - Number(this.held.has('KeyC'));
    return { right, ahead, up, jump, run: this.stick.run || far || (this.hurry && !!this.walk) || this.held.has('ShiftLeft') || this.held.has('ShiftRight') };
  }

  dispose() { this.off.abort(); this.release(); if (document.pointerLockElement === this.area) document.exitPointerLock(); }
}
