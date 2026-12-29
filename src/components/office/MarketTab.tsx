import { useCallback, useEffect, useRef, useState } from 'react';
import { Range } from '@/components/ui/fields';
import { useT } from '@/hooks/useT';
import { type ItemKind, type Offer, wrong } from '@/services/economy';
import { loadShop, read, readMarket, send, useEconomy } from '@/store/economy';
import { day, type Desk, Look, nameOf, ReportForm, Row, SMALL } from './desk';
import { KindFilter } from './ShopTab';

/** What the market keeps of a price, as in server/src/catalog.js. */
export const feeOf = (price: number): number => Math.max(1, Math.floor(price / 20));

export function MarketTab({ desk }: { desk: Desk }) {
  const t = useT(), { items, things, wallet } = useEconomy(), { say } = desk;
  const [kind, setKind] = useState<ItemKind | ''>(''), [find, setFind] = useState(''), [sort, setSort] = useState<'new' | 'price'>('new');
  const [offers, setOffers] = useState<Offer[] | null>(null), [next, setNext] = useState<number | null>(null), [mine, setMine] = useState<Offer[]>([]), [sure, setSure] = useState(''), [report, setReport] = useState(''), [sell, setSell] = useState<{ item: string; price: number } | null>(null);
  const word = find.trim().toLowerCase(), hits = word ? items.filter((i) => i.trade && t(i.name).toLowerCase().includes(word)) : [], item = hits.length === 1 ? hits[0].id : '';
  const asked = useRef(0), load = useCallback(async (page = 0) => {
    const n = ++asked.current, [r, m] = await Promise.all([readMarket({ kind, item, sort, page }), read<{ offers: Offer[] }>('/market/mine')]);
    // the answer to an older question comes too late
    if (n !== asked.current) return;
    if (m.ok) setMine(m.value.offers);
    if (!r.ok) { say(wrong(r)); setOffers((o) => o ?? []); return; }
    setOffers((o) => (page && o ? [...o, ...r.value.offers.filter((e) => !o.some((x) => x.id === e.id))] : r.value.offers)); setNext(r.value.next);
  }, [kind, item, sort, say]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  const shown = (offers ?? []).filter((o) => !word || t(nameOf(items, o.item)).toLowerCase().includes(word)), free = things.filter((o) => !o.bound && items.find((i) => i.id === o.item)?.trade), what = items.find((i) => i.id === sell?.item);
  const again = async () => { await Promise.all([load(), loadShop()]); };
  const buy = async (o: Offer) => { setSure(''); const r = await desk.run(() => send('/market/buy', { id: o.id, price: o.price }), 'Gekauft. Gebraucht, aber mit Geschichte.'); if (r) await again(); else void load(); };
  const offer = async () => { if (sell && await desk.run(() => send('/market/offer', sell), 'Dein Angebot steht. Sieben Tage lang.')) { setSell(null); await again(); } };
  return (
    <div data-testid="office-market">
      <KindFilter value={kind} onChange={setKind} without={['title', 'upgrade']} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input type="search" className="min-h-[42px] min-w-0 flex-1 basis-48 bg-ink/70 px-3" data-testid="market-find" maxLength={40} value={find} aria-label={t('Im Markt suchen')} placeholder={t('Im Markt suchen')} onChange={(e) => setFind(e.target.value)} />
        <div className="seg" role="group" aria-label={t('Reihenfolge')}><button type="button" aria-pressed={sort === 'new'} onClick={() => setSort('new')}>{t('Neueste')}</button><button type="button" aria-pressed={sort === 'price'} onClick={() => setSort('price')}>{t('Billigste')}</button></div>
      </div>
      <ul className="mt-3">
        {offers === null ? <li className="text-mute">{t('Wird geladen …')}</li> : !shown.length && <li className="border-t border-edge py-3 text-mute" data-testid="market-empty">{t('Gerade bietet niemand etwas an. Marktwirtschaft in Reinform.')}</li>}
        {shown.map((o) => (
          <Row key={o.id} testid="offer">
            <Look item={o.item} /><span className="min-w-0 flex-1 basis-40"><b className="wrap-anywhere">{t(nameOf(items, o.item))}</b><span className="block text-[0.88rem] text-mute">{t('von {name}, bis {until}', { name: o.seller ?? '', until: day(o.until) })}</span></span>
            {sure === o.id ? <span className="flex flex-wrap items-center gap-2"><span>{t('Für {n} Credits kaufen?', { n: o.price })}</span><button type="button" className={`${SMALL} btn-red`} data-testid="market-yes" autoFocus onClick={() => void buy(o)}>{t('Ja, kaufen')}</button><button type="button" className={SMALL} onClick={() => setSure('')}>{t('Doch nicht')}</button></span>
              : <><button type="button" className={`${SMALL} btn-red`} data-testid="market-buy" onClick={() => setSure(o.id)}>{t('Kaufen')} <b className="tabular-nums">{o.price} C</b></button><button type="button" className={SMALL} aria-label={`${t('Melden')}: ${t(nameOf(items, o.item))}`} onClick={() => setReport(report === o.id ? '' : o.id)}>{t('Melden')}</button></>}
            {report === o.id && <ReportForm what={{ what: 'offer', id: o.id }} desk={desk} onDone={() => setReport('')} />}
          </Row>
        ))}
      </ul>
      {next !== null && <button type="button" className={`${SMALL} mt-2`} onClick={() => void load(next)}>{t('Mehr zeigen')}</button>}

      <h3 className="title mt-6 text-xl">{t('Verkaufen')}</h3>
      {(wallet?.level ?? 1) < 2 ? <p className="mt-1 text-mute">{t('Verkaufen geht ab Stufe {level}. Bis dahin: arbeiten.', { level: 2 })}</p>
        : !free.length ? <p className="mt-1 text-mute">{t('Du hast nichts, das Du verkaufen darfst. Gebundenes bleibt bei Dir.')}</p>
          : <div className="mt-2 flex flex-wrap gap-2">{free.map((o) => { const i = items.find((e) => e.id === o.item)!; return <button key={o.item} type="button" className={SMALL} aria-pressed={sell?.item === o.item} data-testid={`sell-${o.item}`} onClick={() => setSell({ item: o.item, price: i.price })}>{t(i.name)}</button>; })}</div>}
      {sell && what && <div className="mt-3 border-l-2 border-gold pl-3" data-testid="sell">
        <p className="font-semibold">{t(what.name)}</p>
        <Range label="Preis" min={what.least ?? 2} max={what.most ?? what.price * 2} step={1} value={sell.price} onChange={(price) => setSell({ ...sell, price })} format={(v) => `${v} C`} />
        <p className="my-2 text-[0.92rem]">{t('Der Markt behält {fee}, Du bekommst {n} Credits.', { fee: feeOf(sell.price), n: sell.price - feeOf(sell.price) })}</p>
        <div className="flex flex-wrap gap-2"><button type="button" className={`${SMALL} btn-red`} data-testid="sell-go" onClick={() => void offer()}>{t('Anbieten')}</button><button type="button" className={SMALL} onClick={() => setSell(null)}>{t('Doch nicht')}</button></div>
      </div>}

      {!!mine.length && <><h3 className="title mt-6 text-xl">{t('Deine Angebote')}</h3><ul className="mt-1">{mine.map((o) => (
        <Row key={o.id} testid="my-offer"><Look item={o.item} /><span className="min-w-0 flex-1"><b>{t(nameOf(items, o.item))}</b><span className="block text-[0.88rem] text-mute">{o.price} C · {t('bis {until}', { until: day(o.until) })}</span></span>
          <button type="button" className={SMALL} onClick={() => void desk.run(() => send('/market/withdraw', { id: o.id }), 'Zurückgezogen. Es liegt wieder in Deinem Schrank.').then((r) => r && again())}>{t('Zurückziehen')}</button></Row>
      ))}</ul></>}
    </div>
  );
}
