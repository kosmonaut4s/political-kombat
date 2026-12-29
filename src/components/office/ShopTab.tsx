import { useState } from 'react';
import { useT } from '@/hooks/useT';
import type { Item, ItemKind } from '@/services/economy';
import { buy, useEconomy, wear } from '@/store/economy';
import { type Desk, KIND_NAMES, Look, SMALL } from './desk';

const KINDS = Object.keys(KIND_NAMES) as ItemKind[];
/** The kinds in one line of buttons, in the shop and in the market. */
export function KindFilter({ value, onChange, without }: { value: ItemKind | ''; onChange(v: ItemKind | ''): void; without?: readonly ItemKind[] }) {
  const t = useT();
  return <div className="seg" role="group" aria-label={t('Sortiment')}>{(['', ...KINDS.filter((k) => !without?.includes(k))] as const).map((k) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{t(k ? KIND_NAMES[k] : 'Alles')}</button>)}</div>;
}

export function ShopTab({ desk }: { desk: Desk }) {
  const t = useT(), { items, things, offered, wallet } = useEconomy(), [kind, setKind] = useState<ItemKind | ''>('');
  const act = (i: Item) => {
    const mine = things.find((o) => o.item === i.id);
    if (offered.includes(i.id)) return <span className="label text-mute">{t('Steht im Markt')}</span>;
    if (!mine) return (wallet?.level ?? 1) < i.level ? <span className="label text-mute">{t('Ab Stufe {level}', { level: i.level })}</span>
      : <button type="button" className={`${SMALL} btn-red`} data-testid={`buy-${i.id}`} onClick={() => void desk.run(() => buy(i.id), 'Gekauft. Der Beleg geht in dreifacher Ausfertigung verloren.')}>{t('Kaufen')} <b className="tabular-nums">{i.price} C</b></button>;
    if (i.kind === 'upgrade') return <span className="label text-gold">{t('Wirkt schon')}</span>;
    return <button type="button" className={SMALL} aria-pressed={mine.worn} data-testid={`wear-${i.id}`} onClick={() => void desk.run(() => wear(i.kind, mine.worn ? null : i.id), mine.worn ? 'Abgelegt.' : 'Steht Dir. Sagt jedenfalls der Spiegel im Amt.')}>{t(mine.worn ? 'Ablegen' : 'Anlegen')}</button>;
  };
  return (
    <div data-testid="office-shop">
      <KindFilter value={kind} onChange={setKind} />
      <p className="mt-2 text-[0.92rem] text-mute">{t('Nichts davon macht Dich im Kampf stärker. Was Du auch nur zum Teil mit Startgeld bezahlst, bleibt an Dich gebunden.')}</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.filter((i) => !kind || i.kind === kind).map((i) => { const mine = things.find((o) => o.item === i.id); return (
          <li key={i.id} className="flex items-start gap-3 border border-edge bg-ink/40 p-3" data-item={i.id} data-own={!!mine} data-worn={!!mine?.worn}>
            <Look item={i.id} />
            <div className="min-w-0 flex-1"><p className="leading-tight font-semibold wrap-anywhere">{t(i.name)}</p>
              <p className="label mb-2 text-[0.82rem] text-mute">{t(KIND_NAMES[i.kind])} · {i.price} C{i.level > 1 && ` · ${t('Stufe {level}', { level: i.level })}`}{(mine?.bound || !i.trade) && <span className="text-gold"> · 🔒 {t('gebunden')}</span>}</p>
              {i.effect && <p className="mb-2 text-[0.88rem]">{i.effect.energy ? t('Der Energiespeicher fasst {n} mehr.', { n: i.effect.energy }) : i.effect.taxi ? t('Das Taxi fliegt {n} % schneller.', { n: i.effect.taxi }) : t('Eine offene Idee mehr im Ideenkasten.')}</p>}
              {act(i)}</div>
          </li>
        ); })}
      </ul>
    </div>
  );
}
