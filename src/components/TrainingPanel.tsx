import { type RefObject, useEffect, useRef, useState } from 'react';
import type { DummyMode, FightSession } from '@/game/core/FightSession';
import { Btn, type SimEvent } from '@/game/combat/types';
import { moveLength } from '@/game/combat/baseMoves';
import { Choice } from '@/components/ui/fields';
import { useSettings } from '@/store/settings';

const DUMMY: readonly (readonly [DummyMode, string])[] = [['stand', 'Steht'], ['crouch', 'Duckt'], ['jump', 'Springt'], ['block', 'Blockt'], ['cpu', 'Kämpft']];
const ARROWS: Record<number, string> = { 0: '·', 1: '←', 2: '→', 4: '↑', 5: '↖', 6: '↗', 8: '↓', 9: '↙', 10: '↘' };
const NAMES: [number, string][] = [[Btn.LP, 'LP'], [Btn.HP, 'HP'], [Btn.LK, 'LK'], [Btn.HK, 'HK'], [Btn.BLOCK, 'BL'], [Btn.DODGE, 'AW'], [Btn.SPECIAL, 'SP'], [Btn.GRAB, 'GR']];

export type TrainingFeed = { onFrame(session: FightSession, events: SimEvent[]): void };

/** Dummy behaviour, collision boxes, frame data and input history. */
export function TrainingPanel({ session, feed }: { session: FightSession; feed: RefObject<TrainingFeed | null> }) {
  const [dummy, setDummy] = useState<DummyMode>('stand'), [boxes, setBoxes] = useState(false), [open, setOpen] = useState(true);
  const data = useRef<HTMLDivElement>(null), log = useRef<HTMLDivElement>(null), inputs = useSettings((s) => s.game.inputDisplay);
  useEffect(() => {
    let last = 0, lines: string[] = [], dmg = 0;
    feed.current = {
      onFrame(s, events) {
        for (const e of events) {
          if (e.t === 'move' && e.who === 0) {
            const m = s.env.def[0].moves[e.id];
            if (m && data.current) { dmg = 0; data.current.textContent = `${m.name}: ${m.startup} Anlauf · ${m.active} aktiv · ${m.recovery} Erholung · ${moveLength(m)} gesamt`; }
          }
          if (e.t === 'hit' && e.by === 0 && data.current) { dmg += e.dmg; const base = data.current.textContent?.split(' — ')[0] ?? ''; data.current.textContent = `${base} — ${Math.round(dmg)} Schaden`; }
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
  return (
    <>
      <div className="pointer-events-none absolute inset-x-16 top-[clamp(4.4rem,16vh,8.4rem)] z-10 flex flex-col items-center gap-1.5 *:pointer-events-auto" data-testid="training">
        {open ? (
          <div className="flex flex-wrap items-center justify-center gap-1.5 bg-ink/70 p-1.5">
            <Choice label="Verhalten des Gegners" value={dummy} options={DUMMY} onChange={(v) => { setDummy(v); session.dummy = v; }} />
            <div className="seg"><button type="button" aria-pressed={boxes} onClick={() => { session.view.showBoxes(!boxes); setBoxes(!boxes); }}>Trefferzonen</button><button type="button" onClick={() => session.reset()}>Zurücksetzen</button><button type="button" aria-label="Leiste einklappen" onClick={() => setOpen(false)}>×</button></div>
          </div>
        ) : <button type="button" className="label bg-ink/70 px-4 py-2 text-[0.95rem]" onClick={() => setOpen(true)}>Training einstellen</button>}
        <div ref={data} className="label bg-ink/70 px-3 py-1 text-[0.95rem] text-paper/90 empty:hidden" />
      </div>
      {inputs && <div ref={log} className="label pointer-events-none absolute top-[34%] left-[calc(var(--safe-l)+1.2rem)] text-[1.05rem] leading-[1.35] whitespace-pre text-paper/90 [text-shadow:0_1px_3px_#000]" />}
    </>
  );
}
