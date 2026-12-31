import { useT } from '@/hooks/useT';
import { claim } from '@/store/economy';
import { useGuide } from '@/store/guide';
import { CREDITS } from '@/store/wallet';
import { tr } from '@/i18n';
import { EGG_SETS, EGGS, type EggSet, prizeOf, SETS, whole } from '@/world/guide/eggs';
import { Bar, type Desk, SMALL } from './desk';

/** What somebody has found in the street, a riddle for everything else, and the reward for each district. It needs no server. */
export function EggsTab({ desk }: { desk: Desk }) {
  const t = useT(), found = useGuide((s) => s.found), n = EGGS.filter((e) => found.includes(e.id)).length;
  const take = async (set: EggSet) => {
    const { mark } = useGuide.getState(), id = prizeOf(set); mark({ found: [...useGuide.getState().found, id] });
    const { n: got, why, later } = await claim('set', true, id); if (later) mark({ found: useGuide.getState().found.filter((f) => f !== id) });
    desk.say(why ? tr(why) : tr('{set} ist komplett. +{n} Credits', { set: tr(SETS[set]), n: got }));
  };
  return (
    <div data-testid="eggs">
      <p className="max-w-2xl">{t('In der Stadt stehen Dinge, die mehr können, als sie sollten. Man hört und sieht sie. Ab 55 % Stadtfortschritt zeigt die Karte ungefähr, wo sie sind. Hier sind die Rätsel dazu.')}</p>
      <p className="label mt-2 text-gold" data-testid="eggs-count">{t('Gefunden: {n} von {all}', { n, all: EGGS.length })}</p><Bar share={n / EGGS.length} />
      {EGG_SETS.map((set) => { const all = EGGS.filter((e) => e.set === set), has = all.filter((e) => found.includes(e.id)).length, paid = found.includes(prizeOf(set)); return (
        <section key={set} className="mt-5" data-testid={`eggs-${set}`}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><h3 className="title text-xl">{t(SETS[set])}</h3><span className="label text-mute tabular-nums">{has}/{all.length}</span>
            {paid ? <span className="label text-gold">{t('Belohnung abgeholt')}</span> : whole(found, set) ? <button type="button" className={`${SMALL} btn-red`} data-testid={`eggs-take-${set}`} onClick={() => void take(set)}>{t('Belohnung abholen: {n} Credits', { n: CREDITS.set })}</button> : <span className="text-mute">{t('Alle finden bringt {n} Credits', { n: CREDITS.set })}</span>}</div>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">{all.map((e) => { const has = found.includes(e.id); return (
            <li key={e.id} className={`flex gap-3 border px-3 py-2 ${has ? 'border-gold/60 bg-gold/10' : 'border-edge bg-ink/50'}`} data-testid={`egg-${e.id}`} data-found={has}>
              <b className={`title grid size-10 shrink-0 place-items-center border text-xl ${has ? 'border-gold text-gold' : 'border-edge text-mute'}`} aria-hidden="true">{has ? '✓' : '?'}</b>
              <p className="leading-snug"><b className="label block">{has ? t(e.title) : t('Noch nicht gefunden')}</b>{t(has ? e.text : e.riddle)}</p>
            </li>); })}</ul>
        </section>); })}
    </div>
  );
}
