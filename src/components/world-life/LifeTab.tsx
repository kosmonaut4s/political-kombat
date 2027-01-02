import { useEffect } from 'react';
import { useT } from '@/hooks/useT';
import { useGuide } from '@/store/guide';
import { useLife, useMine } from '@/store/life';
import { useReach } from '@/store/reach';
import { CAT_NAMES, DISTRICTS, explored, readWalk, STAGES, tally } from '@/world/city/life';
import { PARTS } from '@/world/guide/ladder';
import { LAYER_NAMES, MARKS } from '@/world/plan/marks';
import { PollBox } from '../world-guide/PollBar';
import { TallyBox } from '../world-guide/TallyBox';
import { LifeBars, LifeStage } from './LifeBars';

const COUNTS = [['Etwas reparieren', '+4'], ['Geheimnis finden', '+5'], ['Auftrag am Ort abschließen', '+4'], ['Job am Ort erledigen', '+2'], ['Arenasieg', '+2'], ['Ort bewerten', '+1'], ['Idee, die umgesetzt wird', '+10']] as const;
const BOX = 'border border-edge bg-ink/40 p-3', LIST = 'mt-1 grid gap-x-5 sm:grid-cols-2', LINE = 'border-t border-edge py-1';

/** What one player has explored and brought back to light. */
function Own() {
  const t = useT(), mine = useMine(), walked = useGuide((s) => s.walked), { done, percent } = useReach();
  return <section className="grid gap-4" data-testid="life-own">
    <h2 className="title text-3xl text-gold">{t('Dein Berlin')} · <span className="tabular-nums">{percent} %</span></h2>
    <PollBox />
    <TallyBox />
    {mine.map((d) => {
      const district = DISTRICTS.find((e) => e.id === d.id)!, { name, why, spots } = district, n = Object.keys(d.lit).length, now = tally(district, d.lit), share = Math.floor(explored(readWalk(d.id, walked[d.id])) * 100);
      return <div key={d.id} data-district={d.id} className="grid items-start gap-5 lg:grid-cols-2">
        <div className={BOX}><h3 className="title text-2xl">{t(name)} · <span className="text-gold tabular-nums" data-testid="life-count">{n}/{spots.length}</span></h3>{now.round > 1 && <p className="text-gold" data-testid="life-round">{t('Runde {n}', { n: now.round })} · <span className="tabular-nums">{now.n}/{now.of}</span> · {t('{n} Mal Licht gemacht', { n: now.all })}</p>}<p className="text-[0.95rem] text-mute">{t(why)}</p>
          <p className="mt-2 text-gold"><span className="tabular-nums" data-testid="life-walked">{t('{n} % erkundet', { n: share })}</span><progress className="life-share" max={100} value={share} aria-label={t('Erkundet')} /></p><p className="text-[0.9rem] text-mute">{t('Wo Du läufst, fährst oder tief fliegst, wird es hell und bleibt es. Je länger am Stück, desto größer wird die Welle.')}</p>
          <div className="mt-2"><LifeStage d={d} /></div><LifeBars d={d} />
          <ol className="mt-3 grid grid-cols-4 gap-1" aria-label={t('Stufen')}>{STAGES.map((s, i) => <li key={s.name} aria-current={i === d.stage ? 'step' : undefined} className={`border-t-4 pt-1 text-[0.82rem] leading-tight ${i <= d.stage ? 'border-gold text-gold' : 'border-paper/20 text-mute'}`}>{t(s.name)}</li>)}</ol></div>
        <div><h3 className="title text-xl">{t('Was Du ins Licht bringst')}</h3><p className="text-[0.9rem] text-mute">{t('Auf der Karte und vor Ort golden markiert. Was Du reparierst, bleibt für Dich hell. Wer schnell zur nächsten Stelle läuft, baut eine Kette.')} {t('Ist alles hell, beginnt die nächste Runde, so oft Du willst. Jede macht den Platz heller. Das kostet nie Credits oder Energie.')}</p>
          <ul className={LIST}>{spots.map((s) => { const on = !!d.lit[s.id]; return <li key={s.id} data-spot={s.id} data-done={on || undefined} className={`${LINE} ${on ? 'text-gold' : 'text-mute'}`}><span aria-hidden="true">{on ? '● ' : '○ '}</span>{t(s.title)} <span className="text-[0.82rem]">{on ? `${t('leuchtet')}${d.lit[s.id] > 1 ? ` ×${d.lit[s.id]}` : ''}` : t(CAT_NAMES[s.cat])}</span></li>; })}</ul></div>
      </div>;
    })}
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className={BOX}><h3 className="title text-xl">{t('Was Du schon geschafft hast')}</h3><ul className={LIST}>{PARTS.map((p) => <li key={p.layer} className={`flex justify-between gap-3 ${LINE}`}><span>{t(LAYER_NAMES[p.layer])}</span><b className="text-gold tabular-nums">{p.n(done)}/{p.all}</b></li>)}</ul></div>
      <div><h3 className="title text-xl">{t('Orte, an denen Du warst')}</h3><ul className={LIST} data-testid="life-seen">{MARKS.filter((m) => !m.calm).map((m) => { const on = done.seen.includes(m.id); return <li key={m.id} data-done={on || undefined} className={`${LINE} ${on ? 'text-gold' : 'text-mute'}`}><span aria-hidden="true">{on ? '● ' : '○ '}</span>{t(m.title)}{on && <span className="sr-only"> {t('Entdeckt')}</span>}</li>; })}</ul></div>
    </div>
  </section>;
}

/** The own Berlin first, then what all players have made of a district together. */
export function LifeTab() {
  const t = useT(), all = useLife((s) => s.all), load = useLife((s) => s.load);
  useEffect(() => { void load(); }, [load]);
  return <div className="grid gap-8" data-testid="office-life"><Own />
    <section className="grid gap-4" data-testid="life-all"><h2 className="title text-3xl">{t('Ganz Berlin zusammen')}</h2>
      {!all.length && <p className="text-mute">{t('Ohne Verbindung zum Server siehst Du nur Dein eigenes Berlin.')}</p>}
      {all.map((d) => { const { mine, today, day, board } = d; return <div key={d.id} data-district={d.id} className="grid items-start gap-5 lg:grid-cols-2">
        <div className={BOX}><h3 className="title text-2xl">{t(DISTRICTS.find((e) => e.id === d.id)!.name)}</h3><div className="mt-2"><LifeStage d={d} /></div><LifeBars d={d} />
          {mine !== undefined && <p className="mt-3" data-testid="life-mine">{t('Dein Beitrag: {n} Punkte. Heute {today} von {day}.', { n: mine, today: today ?? 0, day: day ?? 0 })}</p>}</div>
        {!!board?.length && <div><h3 className="title text-xl">{t('Wer hier aufgebaut hat')}</h3><ol className="mt-1">{board.map((b, i) => <li key={b.nick} className={`flex gap-3 ${LINE} ${b.you ? 'text-gold' : ''}`}><b className="w-6 tabular-nums">{i + 1}</b><span className="grow">{b.nick}</span><span className="tabular-nums">{b.n}</span></li>)}</ol></div>}
      </div>; })}
      {!!all.length && <div><h3 className="title text-xl">{t('Was zählt')}</h3><p className="text-[0.9rem] text-mute">{t('Jede Stelle zählt je Spieler einmal in der Woche für alle.')}</p><ul className={LIST}>{COUNTS.map(([what, n]) => <li key={what} className={`flex justify-between gap-3 ${LINE}`}><span>{t(what)}</span><b className="text-gold tabular-nums">{n}</b></li>)}</ul></div>}
    </section>
  </div>;
}
