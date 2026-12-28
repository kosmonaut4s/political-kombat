import { useEffect, useRef } from 'react';
import { Btn } from '@/game/combat/types';
import { ACTION_BIT, ACTION_SHORT } from '@/game/input/actions';
import { input } from '@/game/input/InputManager';
import { onLeft, spotAt, TOUCH_ACTION, TOUCH_IDS, TOUCH_SIZE, touchLength, touchScale, type TouchId } from '@/game/input/touchLayout';
import { useSettings } from '@/store/settings';
import { useT } from '@/hooks/useT';

type Button = Exclude<TouchId, 'pad'>;
const BUTTONS = TOUCH_IDS.filter((t): t is Button => t !== 'pad');
const KIND: Partial<Record<Button, string>> = { hp: 'heavy', hk: 'heavy', special: 'special', ultimate: 'ultimate' };

/**
 * On-screen controls. One pointer listener for the whole layer keeps track of every finger, so a thumb
 * can slide from one button to the next and any number of buttons can be held at once. While `cinema`
 * says so the buttons are hidden and a tap anywhere skips the scene.
 */
export function TouchControls({ edit = false, cinema }: { edit?: boolean; cinema?: () => boolean }) {
  const root = useRef<HTMLDivElement>(null), touch = useSettings((s) => s.touch), patch = useSettings((s) => s.patch), t = useT();

  useEffect(() => {
    const el = root.current!;
    const stick = el.querySelector<HTMLElement>('[data-stick]')!, pad = el.querySelector<HTMLElement>('[data-id="pad"]')!;
    const arrows = [...pad.querySelectorAll<HTMLElement>('i')], btns = new Map(BUTTONS.map((b) => [b, el.querySelector<HTMLElement>(`[data-id="${b}"]`)!]));
    const fingers = new Map<number, { x: number; y: number; pad: boolean; skip?: boolean; drag?: { id: TouchId; dx: number; dy: number } }>();
    let boxes = new Map<TouchId, { x: number; y: number; r: number }>();
    const measure = () => { boxes = new Map([['pad', pad] as const, ...btns].map(([id, e]) => { const r = e.getBoundingClientRect(); return [id, { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }]; })); };
    /** What lies nearest to a finger, and how far away it is, measured in its own radius: up to 1 the finger is on it. */
    const nearest = <T extends TouchId>(x: number, y: number, ids: readonly T[]) => ids.map((id) => { const b = boxes.get(id)!; return { id, d: Math.hypot(x - b.x, y - b.y) / b.r }; }).reduce((a, b) => (b.d < a.d ? b : a));

    const apply = () => {
      let mask = 0, sx = 0, sy = 0;
      const on = new Set<Button>();
      for (const f of fingers.values()) {
        if (f.skip) mask |= Btn.LP;
        else if (f.pad) {
          const p = boxes.get('pad')!, dx = (f.x - p.x) / p.r, dy = (f.y - p.y) / p.r, d = Math.hypot(dx, dy);
          sx = dx / Math.max(1, d); sy = dy / Math.max(1, d);
          if (d > 0.24) {
            const a = Math.atan2(-dy, dx) * (180 / Math.PI); // 0 = right, 90 = up
            if (a > -67 && a < 62) mask |= Btn.RIGHT; if (a > 118 || a < -113) mask |= Btn.LEFT;
            if (a > 33 && a < 147) mask |= Btn.UP; if (a < -28 && a > -152) mask |= Btn.DOWN;
          }
        } else {
          const b = nearest(f.x, f.y, BUTTONS);
          if (b.d < 1.32) { on.add(b.id); mask |= ACTION_BIT[TOUCH_ACTION[b.id]]; }
        }
      }
      stick.style.transform = `translate(${sx * 82}%, ${sy * 82}%)`;
      for (const [i, b] of [Btn.UP, Btn.DOWN, Btn.LEFT, Btn.RIGHT].entries()) arrows[i].dataset.on = String((mask & b) !== 0);
      for (const [id, e] of btns) e.dataset.on = String(on.has(id));
      input.setTouch(mask);
    };

    const down = (e: PointerEvent) => {
      e.preventDefault();
      measure();
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic events have no active pointer */ }
      if (edit) {
        const { id, d } = nearest(e.clientX, e.clientY, TOUCH_IDS), b = boxes.get(id)!;
        if (d < 1.15) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, pad: false, drag: { id, dx: b.x - e.clientX, dy: b.y - e.clientY } });
        return;
      }
      if (cinema?.()) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, pad: false, skip: true }); apply(); return; }
      // the cross may be missed by a little, but not at the expense of a button that is hit
      const pad = nearest(e.clientX, e.clientY, ['pad']).d, b = nearest(e.clientX, e.clientY, BUTTONS).d;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, pad: pad < 1.45 && (b > 1 || pad < b) });
      apply();
    };
    const move = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      e.preventDefault();
      f.x = e.clientX; f.y = e.clientY;
      if (f.drag) {
        const r = el.firstElementChild!.getBoundingClientRect(), { id, dx, dy } = f.drag, layout = { ...useSettings.getState().touch };
        // where the button lies decides how much room there is, and with it the size of all of them: a few steps until both fit together
        for (let i = 0; i < 5; i++) {
          const scale = touchScale(layout, innerWidth), half = (TOUCH_SIZE[id] / 2) * scale, within = (v: number, max: number) => Math.min(max - half, Math.max(half, v));
          layout.spots = { ...layout.spots, [id]: spotAt(within(f.x + dx - r.left, r.width), within(r.bottom - f.y - dy, r.height), r.width, scale) };
        }
        patch('touch', { spots: layout.spots });
      } else apply();
    };
    const up = (e: PointerEvent) => { if (fingers.delete(e.pointerId) && !edit) apply(); };
    const stop = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(t, up);
    el.addEventListener('contextmenu', stop); el.addEventListener('touchstart', stop, { passive: false });
    return () => {
      input.setTouch(0);
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move);
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.removeEventListener(t, up);
      el.removeEventListener('contextmenu', stop); el.removeEventListener('touchstart', stop);
    };
  }, [edit, patch, cinema]);

  const at = (id: TouchId): React.CSSProperties => {
    const p = touch.spots[id], left = onLeft(id, p), long = (px: number) => touchLength(px, touch), d = long(TOUCH_SIZE[id]), inside = (px: number) => `min(${long(px)}, 100% - ${d} / 2)`;
    return { width: d, height: d, bottom: inside(p.y), [left ? 'left' : 'right']: inside(p.x), transform: `translate(${left ? -50 : 50}%, 50%)`, opacity: edit ? 1 : touch.opacity, fontSize: long(TOUCH_SIZE[id] * (id === 'special' || id === 'ultimate' || id === 'block' || id === 'grab' || id === 'dodge' ? 0.25 : 0.36)) };
  };
  return (
    <div ref={root} className="touch" data-edit={edit} data-testid="touch-controls">
      <div className="touch-area">
        <div className="tpad" data-id="pad" style={at('pad')}><i /><i /><i /><i /><b data-stick /></div>
        {BUTTONS.map((b) => <div key={b} className="tbtn" data-id={b} data-kind={KIND[b]} style={at(b)}>{t(ACTION_SHORT[TOUCH_ACTION[b]])}</div>)}
      </div>
    </div>
  );
}
