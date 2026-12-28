import { gamepads } from '@/game/input/gamepads';
import { noteGamepad } from './device';

/** Arrow keys and gamepads move the focus between controls; Enter/A activates, Escape/B goes back. */
const SELECTOR = 'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]';
/** Fields in which the left and right arrow move the cursor. */
const TYPED = ['text', 'search', 'email', 'password', 'url', 'tel'];
/** Fields that need all four arrows themselves: up and down change the line or the value. */
const WHOLE = ['date', 'time', 'datetime-local', 'number'];
/** Does the arrow key belong to the field it is pressed in? */
export function keepsArrow(e: { tagName: string; type?: string }, sideways: boolean): boolean {
  if (e.tagName === 'TEXTAREA') return true;
  return e.tagName === 'INPUT' && (WHOLE.includes(e.type ?? '') || (sideways && (e.type === 'range' || TYPED.includes(e.type ?? 'text'))));
}
let back: (() => void) | null = null;
let enabled = true;
let stop: (() => void) | null = null;
/** Set by the visible screen. */
export function setBack(fn: (() => void) | null) { back = fn; }
/** Switched off while a fight owns the input. */
export function enableMenuNav(on: boolean) { enabled = on; }

const scope = (): ParentNode => [...document.querySelectorAll('[data-modal]')].at(-1) ?? document;
/** A controller is what the menus are used with at the moment. Browsers only mark a focus that a keyboard has set, so the style sheet does it for this one. */
const PAD = 'data-pad';
/** Is this element marked as the place where somebody with a keyboard or a controller is? */
export const marked = (e: Element): boolean => e.matches(`:focus-visible, [${PAD}] :focus`);
/** milliseconds for which a control that has got the focus by itself does not listen: the button that ended a fight must not start the next one */
const CALM = 350;
const visible = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };

const controls = () => [...scope().querySelectorAll<HTMLElement>(SELECTOR)].filter(visible);


/** Index of the next control in the same marked line, wrapping at the ends; -1 when the line holds nothing else. Left/right inside a line never leaves it. */
export function lineNext(count: number, index: number, dx: number): number {
  if (count < 2 || index < 0) return -1;
  return (index + (dx > 0 ? 1 : -1) + count) % count;
}

export function moveFocus(dx: number, dy: number): boolean {
  const all = controls(), cur = document.activeElement as HTMLElement | null;
  if (!all.length) return false;
  if (!cur || !all.includes(cur)) { (all.find((e) => e.dataset.autofocus !== undefined) ?? all[0]).focus(); return true; }
  // a marked line (the menu bar) is walked left/right on its own, wrapping at the ends;
  // the footer below it is reached by pressing down, never sideways
  const line = dx ? cur.dataset.navLine : undefined;
  if (line) {
    const peers = all.filter((e) => e.dataset.navLine === line);
    const next = lineNext(peers.length, peers.indexOf(cur), dx);
    if (next < 0) return false;
    peers[next].focus();
    peers[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best: HTMLElement | null = null, score = Infinity;
  for (const e of all) {
    if (e === cur) continue;
    const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const along = dx ? (bx - ax) * dx : (by - ay) * dy;
    if (along < 4) continue;
    // distance across the movement only counts where the two controls do not overlap
    const across = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) + Math.abs(by - ay) * 0.2 : Math.max(0, b.left - a.right, a.left - b.right) + Math.abs(bx - ax) * 0.2;
    const s = along + across * 3;
    if (s < score) { score = s; best = e; }
  }
  if (!best) return false;
  best.focus();
  best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}
const change = (e: HTMLInputElement, d: number) => { if (d > 0) e.stepUp(); else e.stepDown(); e.dispatchEvent(new Event('input', { bubbles: true })); };

export function startMenuNav() {
  if (stop) return;
  const onKey = (e: KeyboardEvent) => {
    if (!enabled || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement;
    if (t.dataset?.capture !== undefined) return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) { if (keepsArrow(t as HTMLInputElement, dir[0] !== 0)) return; if (moveFocus(dir[0], dir[1])) e.preventDefault(); return; }
    if (e.key === 'Escape' && back) { e.preventDefault(); back(); }
  };
  // whoever takes the mouse or the keyboard again gets their own marks back
  const root = document.documentElement, other = (e: Event) => { if (!(e instanceof PointerEvent) || e.type === 'pointerdown' || (e.pointerType === 'mouse' && (e.movementX || e.movementY))) root.removeAttribute(PAD); };
  const OTHERS = ['keydown', 'pointerdown', 'pointermove'] as const;
  for (const t of OTHERS) addEventListener(t, other, { capture: true, passive: true });
  addEventListener('keydown', onKey);
  let raf = 0, held = 0, since = 0, repeat = 0, deaf = 0;
  const poll = (now: number) => {
    raf = requestAnimationFrame(poll);
    let m = 0, padId = '';
    for (const g of gamepads()) {
      const b = (i: number) => g.buttons[i]?.pressed, [x = 0, y = 0] = g.axes;
      if (b(12) || y < -0.6) m |= 1; if (b(13) || y > 0.6) m |= 2; if (b(14) || x < -0.6) m |= 4; if (b(15) || x > 0.6) m |= 8; if (b(0)) m |= 16; if (b(1)) m |= 32; if (g.buttons.some((k) => k.pressed)) { m |= 64; padId = g.id; }
    }
    const fresh = m & ~held, dirs = m & 15;
    if (m !== held) { since = now; repeat = 0; }
    held = m;
    const known = root.hasAttribute(PAD);
    if (m) { if (padId) noteGamepad(padId); if (!known) root.setAttribute(PAD, ''); }
    // a field of the settings that waits for a button takes it for itself
    if (!enabled || (m && document.querySelector('[data-capture]'))) return;
    let el = document.activeElement as HTMLElement | null;
    if (el === document.body) el = null;
    if (!el && root.hasAttribute(PAD)) {
      const all = controls();
      // a title that only waits for somebody takes any button
      if (fresh & 64 && all.length === 1) { all[0].click(); return; }
      el = all.find((e) => e.dataset.autofocus !== undefined) ?? null;
      // a direction pressed in the very picture in which a screen appears counts; who has only just taken the controller is merely shown where they are
      if (el) { el.focus(); deaf = now + CALM; if (fresh & 32) back?.(); if (!known || !(fresh & 15) || fresh & 32) return; }
    }
    if (!m) return;
    // whoever moves on has seen where they are
    if (fresh & 15) deaf = 0;
    const again = dirs && now - since > 380 + repeat * 110;
    if (again) repeat++;
    const go = again ? dirs : fresh;
    const range = el instanceof HTMLInputElement && el.type === 'range' ? el : null;
    if (go & 1) moveFocus(0, -1); else if (go & 2) moveFocus(0, 1); else if (go & 4) { if (range) change(range, -1); else moveFocus(-1, 0); } else if (go & 8) { if (range) change(range, 1); else moveFocus(1, 0); }
    if (fresh & 16) { if (!el) moveFocus(0, 1); else if (now > deaf) el.click(); }
    if (fresh & 32) back?.();
  };
  raf = requestAnimationFrame(poll);
  stop = () => { for (const t of OTHERS) removeEventListener(t, other, { capture: true }); removeEventListener('keydown', onKey); cancelAnimationFrame(raf); stop = null; };
}
