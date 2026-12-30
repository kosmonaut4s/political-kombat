import { useEffect } from 'react';
import { useT } from '@/hooks/useT';
import { useLife } from '@/store/life';
import { CAT_NAMES, DISTRICTS, STAGES } from '@/world/city/life';
import { LifeBars, LifeStage } from './LifeBars';

const COUNTS = [['Etwas reparieren', '+4'], ['Geheimnis finden', '+5'], ['Auftrag am Ort abschließen', '+4'], ['Job am Ort erledigen', '+2'], ['Arenasieg', '+2'], ['Ort bewerten', '+1'], ['Idee, die umgesetzt wird', '+10']] as const;

/** What all players have made of a district together, and what there is still to do. */
export function LifeTab() {
  const t = useT(), all = useLife((s) => s.all), load = useLife((s) => s.load);
  useEffect(() => { void load(); }, [load]);
  if (!all.length) return <p className="text-mute" data-testid="office-life">{t('Ohne Verbindung zum Server ist in Berlin nichts kaputt. Mit Verbindung schon.')}</p>;
  return <div className="grid gap-6" data-testid="office-life">{all.map((d) => {
    const { name, why, spots } = DISTRICTS.find((e) => e.id === d.id)!, { done, mine, today, day, board } = d;
    return <section key={d.id} className="grid items-start gap-5 lg:grid-cols-2">
      <div className="border border-edge bg-ink/40 p-3">
        <h3 className="title text-2xl">{t(name)}</h3><p className="text-[0.95rem] text-mute">{t(why)}</p>
        <div className="mt-2"><LifeStage d={d} /></div><LifeBars d={d} />
        <ol className="mt-3 grid grid-cols-4 gap-1" aria-label={t('Stufen')}>{STAGES.map((s, i) => <li key={s.name} aria-current={i === d.stage ? 'step' : undefined} className={`border-t-4 pt-1 text-[0.82rem] leading-tight ${i <= d.stage ? 'border-gold text-gold' : 'border-paper/20 text-mute'}`}>{t(s.name)}</li>)}</ol>
        {mine !== undefined && <p className="mt-3" data-testid="life-mine">{t('Dein Beitrag: {n} Punkte. Heute {today} von {day}.', { n: mine, today: today ?? 0, day: day ?? 0 })}</p>}
      </div>
      <div className="grid gap-4">
        <div><h3 className="title text-xl">{t('Zu reparieren')}</h3><p className="text-[0.9rem] text-mute">{t('Auf der Karte und vor Ort golden markiert. Jede Stelle zählt je Spieler einmal in der Woche.')}</p>
          <ul className="mt-1 grid gap-x-5 sm:grid-cols-2">{spots.map((s) => { const off = done?.includes(s.id) || d.levels[s.cat] >= 1; return <li key={s.id} data-spot={s.id} data-done={off || undefined} className={`border-t border-edge py-1 ${off ? 'text-mute line-through' : ''}`}>{t(s.title)} <span className="text-[0.82rem] text-mute">{t(CAT_NAMES[s.cat])}</span></li>; })}</ul></div>
        <div><h3 className="title text-xl">{t('Was zählt')}</h3><ul className="mt-1 grid gap-x-5 sm:grid-cols-2">{COUNTS.map(([what, n]) => <li key={what} className="flex justify-between gap-3 border-t border-edge py-1"><span>{t(what)}</span><b className="text-gold tabular-nums">{n}</b></li>)}</ul></div>
        {!!board?.length && <div><h3 className="title text-xl">{t('Wer hier aufgebaut hat')}</h3><ol className="mt-1">{board.map((b, i) => <li key={b.nick} className={`flex gap-3 border-t border-edge py-1 ${b.you ? 'text-gold' : ''}`}><b className="w-6 tabular-nums">{i + 1}</b><span className="grow">{b.nick}</span><span className="tabular-nums">{b.n}</span></li>)}</ol></div>}
      </div>
    </section>;
  })}</div>;
}
