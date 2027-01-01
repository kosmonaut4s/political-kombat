import { locale } from '@/i18n';
import { useT } from '@/hooks/useT';
import { CAT_NAMES, CATS, meanOf, STAGES, type Told } from '@/world/city/life';

/** The first steps are small, and nobody should have done something for 0 %. */
export const percent = (n: number): number => (n < 0.1 ? Math.floor(n * 1000 + 1e-6) / 10 : Math.floor(n * 100 + 1e-6));

/** The seven parts of a district, each with how far it is. */
export function LifeBars({ d }: { d: Told }) {
  const t = useT();
  return <ul className="mt-2 grid gap-x-5 gap-y-1.5 sm:grid-cols-2" data-testid="life-bars">{CATS.map((c) => (
    <li key={c} data-cat={c} data-percent={percent(d.levels[c])}><span className="flex justify-between gap-3 text-[0.95rem]"><span>{t(CAT_NAMES[c])}</span><b className="whitespace-nowrap text-gold tabular-nums">{percent(d.levels[c]).toLocaleString(locale())} %</b></span>
      <span className="mt-0.5 block h-1.5 bg-paper/15" aria-hidden="true"><i className="block h-full bg-gradient-to-r from-[#ff3ea5] to-[#ffd76a]" style={{ width: `${d.levels[c] * 100}%` }} /></span></li>
  ))}</ul>;
}
/** How far it is as a whole, and what comes next. */
export function LifeStage({ d }: { d: Told }) {
  const t = useT(), next = STAGES[d.stage + 1];
  return <p><b className="text-gold">{t('Stufe {n}: {name}', { n: d.stage + 1, name: t(STAGES[d.stage].name) })}</b> · <span className="tabular-nums">{percent(meanOf(d.levels)).toLocaleString(locale())} %</span>{next && <span className="text-mute"> · {t('„{name}“ ab {n} %', { name: t(next.name), n: Math.round(next.least * 100) })}</span>}</p>;
}
