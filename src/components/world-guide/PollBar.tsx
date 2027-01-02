import { useT } from '@/hooks/useT';
import { useGuide } from '@/store/guide';
import { TIERS, tierOf } from '@/world/guide/poll';
import './poll.css';

/** The bar, where it was before, and what the institute calls the margin of error: all of it. */
export function PollBar({ n, from = n }: { n: number; from?: number }) {
  const t = useT();
  return <span className="poll-bar" role="img" aria-label={t('Umfrage: {n} %', { n })}><i className="poll-fill" style={{ width: `${n}%` }} />{from !== n && <i className="poll-step" data-up={n > from || undefined} style={{ left: `${Math.min(n, from)}%`, width: `${Math.abs(n - from)}%` }} />}<i className="poll-range" /><i className="poll-now" style={{ left: `${n}%` }} /></span>;
}
/** The same at the counter, with what it is good for. */
export function PollBox() {
  const t = useT(), n = useGuide((s) => s.poll), { name, says } = TIERS[tierOf(n)];
  return <section className="border border-edge bg-ink/40 p-3" data-testid="poll-box"><h3 className="title text-2xl">{t('Umfrage')} · <span className="text-gold tabular-nums">{n} %</span> · {t(name)}</h3><p>{t(says)}</p><div className="my-2"><PollBar n={n} /></div>
    <p className="text-[0.9rem] text-mute">{t('Fehlertoleranz: 100 %')}. {t('Wer hilft, steigt. Wer haut oder drängelt, fällt. Ab 60 % winken Dir die Leute zu, unter 40 % gehen sie Dir aus dem Weg. Und sonntags verlieren alle.')}</p></section>;
}
