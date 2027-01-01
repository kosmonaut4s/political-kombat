import { locale, metres } from '@/i18n';
import { useEffect, useState } from 'react';
import { useT } from '@/hooks/useT';
import { useLife, useMine } from '@/store/life';
import { DISTRICTS, districtAt, meanOf, STAGES, tally } from '@/world/city/life';
import { CHAIN, darkNext } from '@/world/view/LightRun';
import { GROWS } from '@/world/view/LightWalk';
import { percent } from './LifeBars';
import './life.css';

/** In a district that is being brought back to life: how far this player is with it, how long the chain still lasts, and what is dark next. It leads to the page about it. */
export function LifeChip({ at, onOpen }: { at(): { x: number; z: number }; onOpen(): void }) {
  const t = useT(), mine = useMine(), all = useLife((s) => s.all), shown = useLife((s) => s.shown), moment = useLife((s) => s.moment), wave = useLife((s) => s.wave), [here, setHere] = useState<{ id: string; x: number; z: number } | null>(null);
  useEffect(() => { const look = () => { const { x, z } = at(), id = districtAt(x, z)?.id; setHere(id ? { id, x, z } : null); }, n = window.setInterval(look, 700); look(); return () => clearInterval(n); }, [at]);
  const d = here && mine.find((e) => e.id === here.id), district = d && DISTRICTS.find((e) => e.id === d.id); if (!d || !district) return null;
  const { of, n, round } = moment?.all ? moment : tally(district, d.lit), next = moment?.all ? null : darkNext(district, d, moment?.next ?? here), city = all.find((e) => e.id === d.id);
  return <button type="button" className="life-chip label" data-testid="life-chip" data-stage={d.stage} data-n={n} data-round={round} data-chain={moment?.chain ?? 0} onClick={onOpen}>
    <span className="life-line"><span>{round > 1 ? `${t('Licht')} · ${t('Runde {n}', { n: round })}` : t('Dein Licht')}<small> · {shown ? t('Vorschau') : <span className="tabular-nums" data-testid="life-share" title={t('Erkundet')}>{Math.floor(wave.share * 100)} %</span>}</small></span><b className="tabular-nums">{n}/{of}</b></span>
    <span className="life-lamps" aria-hidden="true">{district.spots.map((s, i) => <i key={s.id} data-on={round > 1 || i < n || undefined} data-more={(round > 1 && i < n) || undefined} />)}</span>
    <span className="life-wave" data-testid="life-wave" data-level={wave.level} aria-hidden="true">{GROWS.map((m, i) => <i key={m} data-on={i < wave.level || undefined} />)}</span>
    {moment && moment.chain > 1 && <span className="life-chain" key={moment.key}>{t('Kette')} ×{moment.chain}</span>}
    {moment && next && <span className="life-time" key={-moment.key} aria-hidden="true"><i style={{ animationDuration: `${CHAIN}s` }} /></span>}
    {next ? <span className="life-line life-next"><span>{t(next.title)}</span><span className="tabular-nums">{metres(Math.hypot(next.x - here.x, next.z - here.z))}</span></span>
      : <span className="life-line life-next"><span>{t(STAGES[d.stage].name)}</span>{city && <span className="tabular-nums">{t('Ganz Berlin')} {percent(meanOf(city.levels)).toLocaleString(locale())} %</span>}</span>}
  </button>;
}
