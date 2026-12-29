import { useCallback, useEffect, useState } from 'react';
import { useT } from '@/hooks/useT';
import { type Week, wrong } from '@/services/economy';
import { read, send } from '@/store/economy';
import { Bar, day, type Desk, SMALL } from './desk';

function Challenge({ w, desk, onDone }: { w: Week; desk: Desk; onDone(): void }) {
  const t = useT(), ready = w.done >= w.goal && w.mine >= w.least;
  return (
    <section className="border border-edge bg-ink/40 p-3" data-testid="week">
      <h3 className="title text-xl">{t(w.name)}</h3>
      <p className="text-[0.9rem] text-mute">{t('Alle zusammen, bis {until}. Jobs und Aufträge in Berlin zählen.', { until: day(w.until) })}</p>
      <p className="mt-2">{t('Geschafft: {n} von {all}', { n: w.done, all: w.goal })}</p><Bar share={w.done / w.goal} />
      <p className="mt-2">{t('Dein Anteil: {n} von {all}', { n: w.mine, all: w.least })}</p><Bar share={w.mine / w.least} />
      <div className="mt-3">{w.taken ? <p className="label text-gold">{t('Belohnung abgeholt')}</p> : ready ? <button type="button" className={`${SMALL} btn-red`} data-testid="week-claim" onClick={() => void desk.run(() => send('/events/claim', { week: w.week }), 'Belohnung abgeholt. Bitte nicht dem Rechnungshof sagen.').then(onDone)}>{t('{n} Credits abholen', { n: w.pay })}</button> : <p className="text-[0.92rem] text-mute">{t('Belohnung: {n} Credits für alle, die mitgemacht haben.', { n: w.pay })}</p>}</div>
    </section>
  );
}
export function WeekTab({ desk }: { desk: Desk }) {
  const t = useT(), { say } = desk, [all, setAll] = useState<{ now: Week; last: Week } | null>(null);
  const load = useCallback(async () => { const r = await read<{ now: Week; last: Week }>('/events'); if (r.ok) setAll(r.value); else say(wrong(r)); }, [say]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  if (!all) return <p className="text-mute" data-testid="office-week">{t('Wird geladen …')}</p>;
  const { now, last } = all, open = !last.taken && last.done >= last.goal && last.mine >= last.least;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2" data-testid="office-week">
      <div className="grid gap-4"><Challenge w={now} desk={desk} onDone={() => void load()} />{open && <div><p className="label mb-1 text-gold">{t('Letzte Woche')}</p><Challenge w={last} desk={desk} onDone={() => void load()} /></div>}</div>
      <section><h3 className="title text-xl">{t('Die Fleißigsten')}</h3><p className="text-[0.9rem] text-mute">{t('Ein Job zählt 1, ein Auftrag 3. Zu gewinnen gibt es Ruhm, mehr nicht.')}</p>
        <ol className="mt-1">{!now.board.length && <li className="text-mute">{t('Noch hat niemand etwas getan. Vorbildlich.')}</li>}{now.board.map((b, i) => <li key={b.nick} className={`flex gap-3 border-t border-edge py-1.5 ${b.you ? 'text-gold' : ''}`}><b className="w-7 tabular-nums">{i + 1}.</b><span className="min-w-0 flex-1 wrap-anywhere">{b.nick}</span><span className="tabular-nums">{b.points}</span></li>)}</ol></section>
    </div>
  );
}
