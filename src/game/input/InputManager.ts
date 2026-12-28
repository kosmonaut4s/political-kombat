import { Btn } from '@/game/combat/types';
import { type Action, ACTION_BIT, ACTIONS, DEFAULT_KEYS, DEFAULT_PAD, type KeyMap, type PadMap } from './actions';
import { gamepads } from './gamepads';

export type Device = 'keyboard' | 'gamepad' | 'touch';
const HORIZONTAL = Btn.LEFT | Btn.RIGHT;
const isDown = (g: Gamepad, b: number): boolean => !!g.buttons[b] && (g.buttons[b].pressed || g.buttons[b].value > 0.5);

/**
 * Collects keyboard, gamepads and touch into one button mask per player. Presses are latched, so a tap
 * shorter than one simulation frame still reaches the fight.
 */
export class InputManager {
  keys: [KeyMap, KeyMap] = [structuredClone(DEFAULT_KEYS[0]), structuredClone(DEFAULT_KEYS[1])];
  pad: PadMap = structuredClone(DEFAULT_PAD);
  /** which player the first connected gamepad controls */
  firstPad: 0 | 1 = 0;
  deadZone = 0.42;
  vibration = true;
  /** last device a human used; decides which hints the UI shows */
  device: Device = 'keyboard';
  /** false while a menu lies over the fight: keys then belong to the menu */
  get listening() { return this.hears; }
  set listening(on: boolean) {
    // the button that has closed the menu is still down when the fight goes on, and counts for it only after it has been let go. Menus know no others than these four; a direction or the block that is held goes on
    if (on && !this.hears) this.spent = gamepads().slice(0, 4).map((g) => new Set([0, 1, 2, 3].filter((b) => isDown(g, b))));
    this.hears = on;
  }
  onPause: (() => void) | null = null;
  onDevice: ((d: Device) => void) | null = null;
  /** id of the gamepad last used, so the hints can show its button faces */
  onPad: ((id: string) => void) | null = null;

  private hears = true;
  private spent: Set<number>[] = [];
  private lookup = new Map<string, { player: 0 | 1; action: Action }[]>();
  private held = new Set<string>();
  private down: [number, number] = [0, 0];
  private latched: [number, number] = [0, 0];
  private padDown: number[] = [0, 0, 0, 0];
  private padPause: boolean[] = [false, false, false, false];
  private touch = 0;
  private active = false;
  private soloPads = true;
  private stop: (() => void) | null = null;

  /** @param solo with a single human player every gamepad controls player one */
  start(solo: boolean) {
    this.end();
    this.soloPads = solo;
    this.rebuild();
    this.active = true;
    this.listening = true;
    const kd = (e: KeyboardEvent) => this.key(e, true), ku = (e: KeyboardEvent) => this.key(e, false), clear = () => this.release();
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', clear);
    this.stop = () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', clear); };
  }
  end() { this.stop?.(); this.stop = null; this.active = false; this.release(); }

  rebuild() {
    this.lookup.clear();
    for (const p of [0, 1] as const) for (const a of ACTIONS) for (const c of this.keys[p][a]) { const l = this.lookup.get(c); if (l) l.push({ player: p, action: a }); else this.lookup.set(c, [{ player: p, action: a }]); }
  }
  release() { this.held.clear(); this.down = [0, 0]; this.latched = [0, 0]; this.touch = 0; this.padDown = [0, 0, 0, 0]; }

  private use(d: Device) { if (this.device !== d) { this.device = d; this.onDevice?.(d); } }

  private key(e: KeyboardEvent, on: boolean) {
    // a key press the menu has already used (Escape closing the pause) must not count a second time
    if (!this.listening || e.defaultPrevented) return;
    const hit = this.lookup.get(e.code);
    if (!hit || e.ctrlKey && e.code !== 'ControlLeft' && e.code !== 'ControlRight' || e.metaKey) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    e.preventDefault();
    if (on === this.held.has(e.code)) return;
    if (on) this.held.add(e.code); else this.held.delete(e.code);
    if (on) this.use('keyboard');
    for (const h of hit) {
      // held down it neither opens the pause again that it has just closed nor the other way round
      if (h.action === 'pause') { if (on && !e.repeat) this.onPause?.(); continue; }
      if (on) this.latched[h.player] |= ACTION_BIT[h.action];
      // some actions share a button of the simulation, so a key that is let go must not take away what another one still holds
      this.down[h.player] = this.holding(h.player);
    }
  }
  private holding(player: 0 | 1): number {
    let m = 0;
    for (const a of ACTIONS) if (a !== 'pause' && this.keys[player][a].some((c) => this.held.has(c))) m |= ACTION_BIT[a];
    return m;
  }

  /** Bits currently held on the touch overlay. */
  setTouch(mask: number) {
    this.latched[0] |= mask & ~this.touch;
    this.touch = mask;
    if (mask) this.use('touch');
  }

  private pads() {
    for (const [slot, g] of gamepads().slice(0, 4).entries()) {
      const player = this.soloPads ? 0 : ((slot + this.firstPad) % 2) as 0 | 1;
      let m = 0;
      const spent = this.spent[slot]; if (spent) for (const b of spent) if (!isDown(g, b)) spent.delete(b);
      for (const a of ACTIONS) if (a !== 'pause' && this.presses(g, a, spent)) m |= ACTION_BIT[a];
      const [x = 0, y = 0] = g.axes;
      if (x < -this.deadZone) m |= Btn.LEFT; else if (x > this.deadZone) m |= Btn.RIGHT;
      if (y < -0.6) m |= Btn.UP; else if (y > 0.5) m |= Btn.DOWN;
      this.askPause(slot, g);
      const fresh = m & ~this.padDown[slot];
      if (fresh) { this.latched[player] |= fresh; this.use('gamepad'); this.onPad?.(g.id); }
      this.padDown[slot] = m;
      this.combined[player] |= m;
    }
  }
  private combined: [number, number] = [0, 0];
  private presses(g: Gamepad, a: Action, spent?: Set<number>): boolean { return this.pad[a].some((b) => isDown(g, b) && !spent?.has(b)); }
  private askPause(slot: number, g: Gamepad) { const on = this.presses(g, 'pause'); if (on && !this.padPause[slot]) this.onPause?.(); this.padPause[slot] = on; }

  /**
   * For the time a fight stands still and waits for the other side. The keyboard reports by itself, a controller has to be asked: for the pause,
   * and for everything else, which is kept until the fight goes on. A tap that is over by then counts as well, as it does on the keyboard.
   */
  wait() { if (this.active && this.listening) this.pads(); }

  /** One mask per player for the next simulation frame. */
  poll(): [number, number] {
    if (!this.active || !this.listening) return [0, 0];
    this.combined[0] = this.down[0] | this.touch;
    this.combined[1] = this.down[1];
    this.pads();
    const out: [number, number] = [this.combined[0] | this.latched[0], this.combined[1] | this.latched[1]];
    this.latched = [0, 0];
    // opposite directions cancel out, like on an arcade stick
    for (const i of [0, 1] as const) if ((out[i] & HORIZONTAL) === HORIZONTAL) out[i] &= ~HORIZONTAL;
    return out;
  }

  rumble(player: 0 | 1, strength: number, ms: number) {
    if (!this.vibration) return;
    if (this.device === 'touch' && player === 0) { navigator.vibrate?.(Math.round(ms * 0.5)); return; }
    if (this.device !== 'gamepad') return;
    let n = 0;
    for (const g of gamepads()) {
      const p = this.soloPads ? 0 : (n + this.firstPad) % 2;
      n++;
      if (p === player) void g.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 }).catch(() => undefined);
    }
  }
}

export const input = new InputManager();
