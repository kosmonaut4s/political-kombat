import { audio } from '@/game/audio/AudioManager';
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
/** What Escape and B do on everything that is open: a screen, above it a window, above that perhaps another one. The last one is asked, and whoever closes gives the key back to the one below. */
const backs: { fn: () => void }[] = [];
let extra: ((button: 'x' | 'y') => void) | null = null;
let enabled = true;
let stop: (() => void) | null = null;
export function addBack(entry: { fn: () => void }): () => void { backs.push(entry); return () => { const i = backs.indexOf(entry); if (i >= 0) backs.splice(i, 1); }; }
const back = () => { const top = backs.at(-1); if (top) { audio.play('uiBack'); top.fn(); } };
/** What X and Y of a controller do on the visible screen. */
export function setExtra(fn: ((button: 'x' | 'y') => void) | null) { extra = fn; }
/** Switched off while a fight owns the input. */
export function enableMenuNav(on: boolean) { enabled = on; }

const scope = (): ParentNode => [...document.querySelectorAll('[data-modal]')].at(-1) ?? document;
/**
 * What the menus are used with at the moment: a controller (empty) or arrow keys (KEYS). Browsers only mark a focus that a keyboard has set,
 * and Safari not even that when a script moves it after a click with the mouse, so the style sheet does it for these two.
 */
const PAD = 'data-pad', KEYS = 'keys';
/** Is this element marked as the place where somebody with a keyboard or a controller is? */
export const marked = (e: Element): boolean => e.matches(`:focus-visible, [${PAD}] :focus`);
/** milliseconds for which a control that has got the focus by itself does not listen: the button that ended a fight must not start the next one */
const CALM = 350;
const visible = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };

const controls = () => [...scope().querySelectorAll<HTMLElement>(SELECTOR)].filter(visible);

/** What a list still has to show in this direction, in pixels. */
const rest = (l: Element, dy: number) => (dy > 0 ? l.scrollHeight - l.clientHeight - l.scrollTop : l.scrollTop);
const onScreen = (l: Element) => { const r = l.getBoundingClientRect(); return r.bottom > 8 && r.top < innerHeight - 8; };
/** Moves the list on by a few lines: the one around the control, or else the first one there is to be seen. A list of moves or a legal text holds nothing that could take the focus, and could not be read to its end. */
function scrollOn(cur: Element, dy: number): boolean {
  const lists = [...scope().querySelectorAll<HTMLElement>('.scroll')].filter((l) => visible(l) && onScreen(l) && rest(l, dy) > 1), list = lists.find((l) => l.contains(cur)) ?? lists[0];
  if (!list) return false;
  list.scrollTop += dy * 60;
  return true;
}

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
    // sideways nobody slips out of a list to something that only lies diagonally below or above it
    const slips = dx && (b.top >= a.bottom || b.bottom <= a.top) && e.closest('.scroll') !== cur.closest('.scroll');
    const s = along + across * 3 + (slips ? innerWidth : 0);
    if (s < score) { score = s; best = e; }
  }
  if (!best) return dy !== 0 && scrollOn(cur, dy);
  // text that lies between here and the next control is shown before it is skipped
  const around = dy ? cur.closest('.scroll') : null, list = dy ? best.closest('.scroll') : null, b = best.getBoundingClientRect(), v = list?.getBoundingClientRect();
  // the way out of a list leads past its end: below the last control there may be something to read only
  if (around && around !== list && rest(around, dy) > 1) return scrollOn(cur, dy);
  if (v && (dy > 0 ? b.top - v.bottom : v.top - b.bottom) > v.height * 0.3) return scrollOn(best, dy);
  best.focus();
  best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}
/** Tab stays inside an open dialog: behind it, it would even choose another figure. Between the controls of the dialog the browser goes on by itself. */
function keepTab(e: KeyboardEvent) {
  const box = [...document.querySelectorAll('[data-modal]')].at(-1), all = box ? controls().filter((c) => c.tabIndex >= 0) : [], cur = document.activeElement;
  if (!box || !all.length) return;
  const end = e.shiftKey ? all[0] : all[all.length - 1], before = e.shiftKey ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING;
  if (cur && cur !== end && box.contains(cur) && end.compareDocumentPosition(cur) & before) return;
  e.preventDefault(); document.documentElement.setAttribute(PAD, KEYS);
  all[e.shiftKey ? all.length - 1 : 0].focus();
}
const change = (e: HTMLInputElement, d: number) => { if (d > 0) e.stepUp(); else e.stepDown(); e.dispatchEvent(new Event('input', { bubbles: true })); };

export function startMenuNav() {
  if (stop) return;
  const onKey = (e: KeyboardEvent) => {
    if (!enabled || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement;
    if (t.dataset?.capture !== undefined) return;
    // a key that is held down takes one step: otherwise Escape would run through every level up to the title, and Enter from the first menu into a fight
    if (e.repeat && (e.key === 'Escape' || (e.key === 'Enter' && t.tagName !== 'TEXTAREA'))) { e.preventDefault(); return; }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    // up and down belong to a text as long as they move its cursor; from its first and its last line they lead on, otherwise nobody would get out of an empty field
    if (dir?.[1] && t.tagName === 'TEXTAREA' && !e.repeat && !e.shiftKey) {
      const f = t as HTMLTextAreaElement, from = f.selectionStart, to = f.selectionEnd;
      setTimeout(() => { if (document.activeElement === f && f.selectionStart === from && f.selectionEnd === to) { root.setAttribute(PAD, KEYS); moveFocus(0, dir[1]); } }, 40);
      return;
    }
    if (dir) { if (keepsArrow(t as HTMLInputElement, dir[0] !== 0)) return; root.setAttribute(PAD, KEYS); if (moveFocus(dir[0], dir[1])) e.preventDefault(); return; }
    if (e.key === 'Tab') { keepTab(e); return; }
    if (e.key === 'Escape' && backs.length) { e.preventDefault(); back(); }
  };
  // whoever takes the mouse or the keyboard again gets their own marks back
  const root = document.documentElement, byPad = () => root.getAttribute(PAD) === '', other = (e: Event) => { if (e instanceof PointerEvent ? e.type === 'pointerdown' || (e.pointerType === 'mouse' && (e.movementX || e.movementY)) : byPad()) root.removeAttribute(PAD); };
  const OTHERS = ['keydown', 'pointerdown', 'pointermove'] as const;
  for (const t of OTHERS) addEventListener(t, other, { capture: true, passive: true });
  addEventListener('keydown', onKey);
  let raf = 0, held = 0, since = 0, repeat = 0, deaf = 0;
  const poll = (now: number) => {
    raf = requestAnimationFrame(poll);
    let m = 0, padId = '';
    for (const g of gamepads()) {
      const b = (i: number) => g.buttons[i]?.pressed, [x = 0, y = 0] = g.axes;
      if (b(12) || y < -0.6) m |= 1; if (b(13) || y > 0.6) m |= 2; if (b(14) || x < -0.6) m |= 4; if (b(15) || x > 0.6) m |= 8; if (b(0)) m |= 16; if (b(1)) m |= 32; if (b(2)) m |= 128; if (b(3)) m |= 256; if (g.buttons.some((k) => k.pressed)) { m |= 64; padId = g.id; }
    }
    const fresh = m & ~held, dirs = m & 15;
    if (m !== held) { since = now; repeat = 0; }
    held = m;
    const known = byPad();
    if (m) { if (padId) noteGamepad(padId); if (!known) root.setAttribute(PAD, ''); }
    // a field of the settings that waits for a button takes it for itself. A field for text does not: it only keeps the arrow keys, and nobody types with a controller
    if (!enabled || (m && document.querySelector('button[data-capture]'))) return;
    let el = document.activeElement as HTMLElement | null;
    if (el === document.body) el = null;
    if (!el && byPad()) {
      const all = controls();
      // a title that only waits for somebody takes any button
      // a wait that only offers the way back is not left by any button, only by the one for back
      if (all.length === 1 && all[0].dataset.sound === 'back') { if (fresh & 32) back?.(); return; }
      if (fresh & 64 && all.length === 1) { all[0].click(); return; }
      el = all.find((e) => e.dataset.autofocus !== undefined) ?? null;
      // a direction pressed in the very picture in which a screen appears counts; who has only just taken the controller is merely shown where they are
      if (el) { el.focus(); deaf = now + CALM; if (fresh & 32) back(); if (!known || !(fresh & 15) || fresh & 32) return; }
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
    if (fresh & 32) back();
    if (fresh & 384 && now > deaf) extra?.(fresh & 128 ? 'x' : 'y');
  };
  raf = requestAnimationFrame(poll);
  stop = () => { for (const t of OTHERS) removeEventListener(t, other, { capture: true }); removeEventListener('keydown', onKey); cancelAnimationFrame(raf); stop = null; };
}
