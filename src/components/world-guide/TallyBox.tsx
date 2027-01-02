import { useT } from '@/hooks/useT';
import { useTally, wonBy } from '@/store/tally';
import { berlin, COUNT_TEXTS, QUARTERS, ranked, type Result, shares } from '@/world/guide/quarters';
import { useNow } from './EnergyChip';
import './tally.css';

export const ink = (i: number): string => `rgb(${QUARTERS[i].rgb.map((v) => Math.round((0.25 + 0.75 * v) * 255)).join(' ')})`;
/** The bars of the districts, best first. On election night all of them are full. */
export function TallyBars({ votes, won, most }: { votes: readonly number[]; won?: Result; /** only so many, with their short names */ most?: number }) {
  const t = useT(), part = shares(votes), top = Math.max(1, ...part);
  return <ol className="tally-bars" data-short={most && true}>{ranked(votes).slice(0, most).map((i) => { const n = won === 'all' ? 100 : part[i]; return <li key={i} style={{ color: ink(i) }}><span>{t(most ? QUARTERS[i].short : QUARTERS[i].name)}</span><i aria-hidden="true"><b style={{ width: `${won === 'all' ? 100 : (n / top) * 100}%` }} /></i><span className="tabular-nums">{n} %</span></li>; })}</ol>;
}
/** How the districts stand, at the counter. */
export function TallyBox() {
  const t = useT(), state = useTally(), { tally } = state, won = wonBy(state), left = 60 - (Math.floor(useNow() / 60_000) % 60);
  return <section className="border border-edge bg-ink/40 p-3" data-testid="tally-box"><h3 className="title text-2xl">{t('Hochrechnung der Viertel')}</h3>
    <p>{t('Alles, was Du tust, zählt als Stimme für das Viertel, in dem Du stehst. Zur vollen Stunde leuchtet ganz Berlin in der Farbe des Siegers. Um 18 Uhr haben alle gewonnen.')}</p>
    {tally ? <><p className="my-2 text-gold">{t(COUNT_TEXTS.title, { n: berlin(tally.hour) })}: {won === null ? t(COUNT_TEXTS.none) : won === 'all' ? t(COUNT_TEXTS.all) : <><span style={{ color: ink(won) }}>{t(COUNT_TEXTS.won, { name: t(QUARTERS[won].name) })}</span> {t(COUNT_TEXTS.glows, { hue: t(QUARTERS[won].hue) })}</>}</p>
      <h4 className="label">{t(COUNT_TEXTS.now)} · {t(COUNT_TEXTS.next, { n: left })}</h4><TallyBars votes={tally.votes} /></> : <p className="mt-2 text-mute">{t('Den Stand siehst Du in der Stadt, am Fernsehturm.')}</p>}</section>;
}
