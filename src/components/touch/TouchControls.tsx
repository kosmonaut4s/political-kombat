import { useEffect, useRef } from 'react';
import { Btn } from '@/game/combat/types';
import { ACTION_BIT, ACTION_SHORT } from '@/game/input/actions';
import { input } from '@/game/input/InputManager';
import { TOUCH_ACTION, TOUCH_IDS, TOUCH_SIZE, type TouchId } from '@/game/input/touchLayout';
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
          let best: Button | null = null, bd = 1.32;
          for (const b of BUTTONS) { const q = boxes.get(b)!, d = Math.hypot(f.x - q.x, f.y - q.y) / q.r; if (d < bd) { bd = d; best = b; } }
          if (best) { on.add(best); mask |= ACTION_BIT[TOUCH_ACTION[best]]; }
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
        for (const [id, b] of boxes) if (Math.hypot(e.clientX - b.x, e.clientY - b.y) < b.r * 1.15) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, pad: false, drag: { id, dx: b.x - e.clientX, dy: b.y - e.clientY } }); return; }
        return;
      }
      if (cinema?.()) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, pad: false, skip: true }); apply(); return; }
      const p = boxes.get('pad')!;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, pad: Math.hypot(e.clientX - p.x, e.clientY - p.y) < p.r * 1.45 });
      apply();
    };
    const move = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      e.preventDefault();
      f.x = e.clientX; f.y = e.clientY;
      if (f.drag) {
        const r = el.getBoundingClientRect(), { scale, spots } = useSettings.getState().touch, { id } = f.drag, half = (TOUCH_SIZE[id] / 2) * scale;
        const px = Math.min(r.width - half, Math.max(half, f.x + f.drag.dx - r.left)), py = Math.min(r.height - half, Math.max(half, f.y + f.drag.dy - r.top));
        patch('touch', { spots: { ...spots, [id]: { x: Math.round((id === 'pad' ? px : r.width - px) / scale), y: Math.round((r.height - py) / scale) } } });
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
    const p = touch.spots[id], d = TOUCH_SIZE[id] * touch.scale, y = `calc(${p.y * touch.scale}px + var(--safe-b))`;
    return { width: d, height: d, bottom: y, opacity: edit ? 1 : touch.opacity, fontSize: d * (id === 'special' || id === 'ultimate' || id === 'block' || id === 'grab' || id === 'dodge' ? 0.25 : 0.36), ...(id === 'pad' ? { left: `calc(${p.x * touch.scale}px + var(--safe-l))` } : { right: `calc(${p.x * touch.scale}px + var(--safe-r))` }) };
  };
  return (
    <div ref={root} className="touch" data-edit={edit} data-testid="touch-controls">
      <div className="tpad" data-id="pad" style={at('pad')}><i /><i /><i /><i /><b data-stick /></div>
      {BUTTONS.map((b) => <div key={b} className="tbtn" data-id={b} data-kind={KIND[b]} style={at(b)}>{t(ACTION_SHORT[TOUCH_ACTION[b]])}</div>)}
    </div>
  );
}
