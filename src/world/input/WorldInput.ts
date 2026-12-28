import { gamepads } from '@/game/input/gamepads';

/** What is wanted at the moment: to the right, ahead (both -1 to 1), and how. */
export interface Intent { right: number; ahead: number; run: boolean; jump: boolean }
export type Command = 'jump' | 'use' | 'view' | 'leave';

const MOVES: Readonly<Record<string, readonly [right: number, ahead: number]>> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const COMMANDS: Readonly<Record<string, Command>> = { Space: 'jump', KeyE: 'use', KeyV: 'view', Escape: 'leave' };
const PAD: readonly (readonly [button: number, does: Command])[] = [[0, 'jump'], [2, 'use'], [3, 'view'], [9, 'leave']];
/** Radians for a pixel of the mouse and of a finger, and in a second with the stick; pixels a finger moves for full speed; share of a stick that is nothing. */
const MOUSE = 0.0023, FINGER = 0.0055, STICK = 2.8, SWAY = 56, DEAD = 0.16;

/**
 * Mouse, keyboard, controller and fingers in the open world. The fight has an input of its own, which knows buttons only; walking and looking
 * around need directions of any size.
 */
export class WorldInput {
  onCommand: ((c: Exclude<Command, 'jump'>) => void) | null = null;
  private held = new Set<string>();
  private jump = false;
  private yaw = 0;
  private pitch = 0;
  private drag = false;
  private walk: { id: number; x: number; y: number; right: number; ahead: number } | null = null;
  private look: { id: number; x: number; y: number } | null = null;
  private pressed = new Set<number>();
  private off = new AbortController();

  constructor(private readonly area: HTMLElement) {
    const { signal } = this.off, on = { signal };
    addEventListener('keydown', (e) => this.key(e, true), on); addEventListener('keyup', (e) => this.key(e, false), on); addEventListener('blur', () => this.release(), on);
    // while the menu of the browser is open nobody hears that a key is let go
    area.addEventListener('contextmenu', (e) => e.preventDefault(), on);
    area.addEventListener('pointerdown', (e) => this.down(e), on); addEventListener('pointermove', (e) => this.move(e), on);
    for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, (e) => this.up(e), on);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); }, on);
  }

  give(c: Command) { if (c === 'jump') this.jump = true; else this.onCommand?.(c); }
  release() { this.held.clear(); this.jump = this.drag = false; this.walk = this.look = null; }

  private key(e: KeyboardEvent, down: boolean) {
    // a key that is let go is let go, whatever else is held; and while Cmd is held a Mac does not tell about the others
    if (!down && e.key === 'Meta') this.held.clear();
    if (down && (e.ctrlKey || e.metaKey || e.altKey)) return;
    const c = COMMANDS[e.code], shift = e.code.startsWith('Shift');
    if (!c && !shift && !MOVES[e.code]) return;
    e.preventDefault(); // a button that has the focus is not meant
    if (!down) { this.held.delete(e.code); return; }
    if (c && !e.repeat) this.give(c); else if (!c) this.held.add(e.code);
  }
  private down(e: PointerEvent) {
    if (e.pointerType !== 'touch') {
      if (e.button) return;
      this.drag = true;
      // where the mouse cannot be caught it turns the view while it is held
      try { void Promise.resolve(this.area.requestPointerLock()).catch(() => undefined); } catch { /* not offered */ }
    } else if (e.clientX < innerWidth * 0.45 && !this.walk) this.walk = { id: e.pointerId, x: e.clientX, y: e.clientY, right: 0, ahead: 0 };
    else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  private move(e: PointerEvent) {
    const { walk, look } = this;
    if (e.pointerId === walk?.id) { walk.right = (e.clientX - walk.x) / SWAY; walk.ahead = (walk.y - e.clientY) / SWAY; } else if (e.pointerId === look?.id) {
      this.yaw -= (e.clientX - look.x) * FINGER; this.pitch -= (e.clientY - look.y) * FINGER; look.x = e.clientX; look.y = e.clientY;
    } else if (e.pointerType !== 'touch' && (this.drag || document.pointerLockElement === this.area)) {
      // some browsers report one huge leap when the mouse is caught
      const leap = (v: number) => (Math.abs(v) > 300 ? 0 : v);
      this.yaw -= leap(e.movementX) * MOUSE; this.pitch -= leap(e.movementY) * MOUSE;
    }
  }
  private up(e: PointerEvent) { if (e.pointerId === this.walk?.id) this.walk = null; else if (e.pointerId === this.look?.id) this.look = null; else if (e.pointerType !== 'touch') this.drag = false; }

  /** To be called once in every picture: controllers have no events. Returns how far the view has been turned since the last time. */
  poll(dt: number): { yaw: number; pitch: number } {
    this.stick.right = this.stick.ahead = 0; this.stick.run = false;
    const now = new Set<number>();
    for (const g of gamepads()) {
      // only a known device tells what its other axes are; elsewhere they can be pedals, which rest at -1
      const [x = 0, y = 0, right = 0, down = 0] = g.axes, [u, v] = g.mapping === 'standard' ? [right, down] : [0, 0], live = (a: number, b: number) => Math.max(0, Math.hypot(a, b) - DEAD) / (1 - DEAD) / (Math.hypot(a, b) || 1), k = live(x, y), l = live(u, v);
      this.stick.right += x * k; this.stick.ahead -= y * k; this.yaw -= u * l * STICK * dt; this.pitch -= v * l * STICK * 0.7 * dt;
      if (g.buttons[7]?.pressed || g.buttons[10]?.pressed) this.stick.run = true;
      for (const [b, c] of PAD) if (g.buttons[b]?.pressed) { now.add(b); if (!this.pressed.has(b)) this.give(c); }
    }
    this.pressed = now;
    const turned = { yaw: this.yaw, pitch: this.pitch };
    this.yaw = this.pitch = 0;
    return turned;
  }
  private readonly stick = { right: 0, ahead: 0, run: false };

  /** For the next step. A jump is only given once, and never lost between two steps. */
  intent(): Intent {
    let right = this.stick.right + (this.walk?.right ?? 0), ahead = this.stick.ahead + (this.walk?.ahead ?? 0);
    for (const k of this.held) { const m = MOVES[k]; if (m) { right += m[0]; ahead += m[1]; } }
    const jump = this.jump, far = this.walk ? Math.hypot(this.walk.right, this.walk.ahead) > 1.25 : false;
    this.jump = false;
    return { right, ahead, jump, run: this.stick.run || far || this.held.has('ShiftLeft') || this.held.has('ShiftRight') };
  }

  dispose() { this.off.abort(); this.release(); if (document.pointerLockElement === this.area) document.exitPointerLock(); }
}
