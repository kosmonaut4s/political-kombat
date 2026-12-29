import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DummyMode, FightSession } from '@/game/core/FightSession';
import { Btn, type SimEvent } from '@/game/combat/types';
import { moveLength } from '@/game/combat/baseMoves';
import { Choice } from '@/components/ui/fields';
import { useSettings } from '@/store/settings';
import { useT } from '@/hooks/useT';
import { tr } from '@/i18n';

export const DUMMY: readonly (readonly [DummyMode, string])[] = [['stand', 'Steht'], ['crouch', 'Duckt'], ['jump', 'Springt'], ['block', 'Blockt'], ['cpu', 'Kämpft']];
const ARROWS: Record<number, string> = { 0: '·', 1: '←', 2: '→', 4: '↑', 5: '↖', 6: '↗', 8: '↓', 9: '↙', 10: '↘' };
const NAMES: [number, string][] = [[Btn.LP, 'LP'], [Btn.HP, 'HP'], [Btn.LK, 'LK'], [Btn.HK, 'HK'], [Btn.BLOCK, 'BL'], [Btn.DODGE, 'AW'], [Btn.SPECIAL, 'SP'], [Btn.GRAB, 'GR']];

/** What the lines of the debug views mean. */
const BOX_KEY: readonly (readonly [string, string])[] = [['#59a6ff', 'Körper'], ['#ff2b2b', 'Treffer'], ['#ffa61a', 'Geschoss']];
const RIG_KEY: readonly (readonly [string, string])[] = [['#f2f2e6', 'Knochen'], ['#ffcc1f', 'Gelenk'], ['#4f7fa6', 'Körpervolumen'], ['#ff660d', 'IK-Ziel'], ['#26ff59', 'erreicht'], ['#1ad9ff', 'Beugerichtung'], ['#a673ff', 'Standfuß'], ['#ff26d9', 'Schlagziel']];

const FORCE_KEY: readonly (readonly [string, string])[] = [['#4dffbf', 'Geschwindigkeit'], ['#f2bfff', 'zurückgelegter Weg'], ['#fff259', 'Schwerpunkt'], ['#ff800d', 'außer Gleichgewicht'], ['#33ff4d', 'Bodenkontakt'], ['#ff4026', 'Stoß']];

export type TrainingFeed = { onFrame(session: FightSession, events: SimEvent[]): void };

/** Moves a button aside, no further than it has to, until it lies clear of the touch buttons and of the pause: the player may have put those anywhere, and on the smallest phones they reach under it. */
function stepAside(e: HTMLElement) {
  e.style.translate = '';
  const own = e.getBoundingClientRect(), air = 4, others = [...document.querySelectorAll('.touch [data-id], [data-testid=pause]')].map((x) => x.getBoundingClientRect());
  const free = (dx: number, dy: number) => own.left + dx >= air && own.right + dx <= innerWidth - air && own.top + dy >= air && own.bottom + dy <= innerHeight - air && !others.some((o) => own.left + dx < o.right + air && own.right + dx > o.left - air && own.top + dy < o.bottom + air && own.bottom + dy > o.top - air);
  // to the side first: above lie the names and the bars of energy, below the heads of the fighters
  for (const dy of [0, 8, 16, 24, 32, 40, 48, 56, 64, -8, -16, -24, -32, -40, -48, -56]) for (let d = 0; d < innerWidth; d += 2) for (const dx of [d, -d]) if (free(dx, dy)) { if (dx || dy) e.style.translate = `${dx}px ${dy}px`; return; }
}

/** Dummy behaviour, collision boxes, skeleton, the way to the skill lab, frame data and input history. */
export function TrainingPanel({ session, feed, onLab, busy, folded, reach }: { session: FightSession; feed: RefObject<TrainingFeed | null>; onLab: () => void; /** the lab is being loaded */ busy: boolean; /** a phone: the bar takes the room of the fight, so it only opens when asked for */ folded: boolean; /** how high the touch buttons reach up from the lower edge, as CSS */ reach: string }) {
  const [dummy, setDummy] = useState<DummyMode>(session.dummy), [boxes, setBoxes] = useState(session.view.overlays.boxes), [bones, setBones] = useState(session.view.overlays.bones), [forces, setForces] = useState(session.view.overlays.forces), [open, setOpen] = useState(!folded);
  const button = useRef<HTMLButtonElement>(null), data = useRef<HTMLDivElement>(null), log = useRef<HTMLDivElement>(null), inputs = useSettings((s) => s.game.inputDisplay), t = useT();
  useEffect(() => {
    let last = 0, lines: string[] = [], dmg = 0;
    feed.current = {
      onFrame(s, events) {
        for (const e of events) {
          if (e.t === 'move' && e.who === 0) {
            const m = s.env.def[0].moves[e.id];
            if (m && data.current) { dmg = 0; data.current.textContent = tr('{name}: {startup} Anlauf · {active} aktiv · {recovery} Erholung · {total} gesamt', { name: tr(m.name), startup: m.startup, active: m.active, recovery: m.recovery, total: moveLength(m) }); }
          }
          if (e.t === 'hit' && e.by === 0 && data.current) { dmg += e.dmg; const base = data.current.textContent?.split(' — ')[0] ?? ''; data.current.textContent = tr('{base} — {n} Schaden', { base, n: Math.round(dmg) }); }
        }
        const m = s.inputs[0];
        if (m !== last && log.current) {
          last = m;
          const pressed = NAMES.filter(([b]) => m & b).map(([, n]) => n).join('+');
          if (m & 15 || pressed) { lines = [`${ARROWS[m & 15] ?? '·'}${pressed ? ` ${pressed}` : ''}`, ...lines].slice(0, 9); log.current.textContent = lines.join('\n'); }
        }
      },
    };
    return () => { feed.current = null; };
  }, [feed]);
  useLayoutEffect(() => {
    if (open) return;
    const place = () => { if (button.current) stepAside(button.current); };
    place();
    // the touch buttons find their places in the same picture, and the letters of the game may arrive later
    const seen = new ResizeObserver(place); seen.observe(document.documentElement); seen.observe(button.current!);
    return () => seen.disconnect();
  }, [open, reach]);
  return (
    <>
      <div className="training pointer-events-none absolute z-10 flex flex-col items-center gap-1.5" data-testid="training" data-open={open} style={{ '--reach': reach } as React.CSSProperties}>
        {open ? (
          <div className="@container flex w-full justify-center"><div className="tuning pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 bg-ink/70 p-1.5">
            <Choice label="Verhalten des Gegners" value={dummy} options={DUMMY} onChange={(v) => { setDummy(v); session.dummy = v; }} />
            <div className="seg"><button type="button" aria-pressed={boxes} onClick={() => { session.view.showBoxes(!boxes); setBoxes(!boxes); }}>{t('Trefferzonen')}</button><button type="button" aria-pressed={bones} onClick={() => { session.view.showBones(!bones); setBones(!bones); }}>{t('Skelett')}</button><button type="button" aria-pressed={forces} onClick={() => { session.view.showForces(!forces); setForces(!forces); }}>{t('Kräfte')}</button><button type="button" onClick={onLab} disabled={busy} data-testid="open-lab">{t(busy ? 'Lädt …' : 'Skill-Labor')}</button><button type="button" onClick={() => session.reset()}>{t('Zurücksetzen')}</button><button type="button" aria-label={t('Leiste einklappen')} onClick={() => setOpen(false)}><span className="text-[1.5em] leading-none">×</span></button></div>
          </div></div>
        ) : <button ref={button} type="button" className="label pointer-events-auto bg-ink/70 px-4 py-2 text-[0.95rem]" onClick={() => setOpen(true)}>{t('Training einstellen')}</button>}
        {(boxes || bones || forces) && (
          <ul className="label flex max-w-3xl flex-wrap justify-center gap-x-3 bg-ink/70 px-3 py-1 text-[0.8rem] text-paper/90 low:fixed low:bottom-[calc(var(--safe-b)+0.25rem)] low:left-1/2 low:w-[41vw] low:-translate-x-1/2 low:gap-x-2 low:px-1 low:text-[0.66rem]" data-testid="debug-key">
            {[...(boxes ? BOX_KEY : []), ...(bones ? RIG_KEY : []), ...(forces ? FORCE_KEY : [])].map(([c, n]) => <li key={n} className="flex items-center gap-1.5"><span className="h-0.5 w-3.5" style={{ background: c }} />{t(n)}</li>)}
          </ul>
        )}
        <div ref={data} className="label bg-ink/70 px-3 py-1 text-[0.95rem] text-paper/90 empty:hidden low:px-2 low:py-0.5 low:text-[0.74rem]" />
      </div>
      {inputs && <div ref={log} className="training-inputs label pointer-events-none absolute left-[calc(var(--safe-l)+1.2rem)] text-[1.05rem] leading-[1.35] whitespace-pre text-paper/90 [text-shadow:0_1px_3px_#000]" />}
    </>
  );
}
