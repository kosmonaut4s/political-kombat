import { useEffect, useState } from 'react';
import { day, SMALL, useDesk } from '@/components/office/desk';
import { useT } from '@/hooks/useT';
import { buyArena, entryOf, extendArena, loadArenas, useArenas } from '@/store/arenas';
import { useEconomy } from '@/store/economy';

function useList() {
  const live = useEconomy((s) => s.live), nick = useEconomy((s) => s.nick), list = useArenas((s) => s.list);
  useEffect(() => { void loadArenas(); }, [live, nick]);
  return { live, list };
}

/** Whom an arena belongs to, what a fight there costs, and buying or extending it. Works alone: it only needs the id. */
export function ArenaOwner({ id, onBought }: { id: string; onBought?(): void }) {
  const t = useT(), { live, list } = useList(), level = useEconomy((s) => s.wallet?.level ?? 1), desk = useDesk(), [sure, setSure] = useState(false);
  const arena = list?.arenas.find((a) => a.id === id);
  if (!list || !arena) return <p className="text-[0.92rem] text-mute" data-testid="arena-owner">{t('Der Server sagt gerade nicht, wem die Arena gehört. Kämpfen geht trotzdem, umsonst.')}</p>;
  const mine = list.mine?.id === id ? list.mine : null, other = list.mine && !mine ? list.mine : null, fee = entryOf(list, id), offer = live && (mine ? mine.extend : arena.open);
  const no = !live ? 'Ohne Profil kämpfst Du hier umsonst. Zum Kaufen brauchst Du ein Profil und den Server.' : mine ? (mine.extend ? '' : 'Verlängern geht in den letzten zwei Tagen.') : !arena.open ? '' : level < list.level ? 'Eine Arena kaufen geht ab Stufe {level}.' : other && !list.arenas.find((a) => a.id === other.id)?.open ? 'Du hast schon eine Arena. Mehr als eine gibt es nicht.' : '';
  const go = async () => { setSure(false); if (mine) await desk.run(() => extendArena(id), 'Verlängert. Sieben Tage mehr.'); else if (await desk.run(() => buyArena(id), 'Gekauft. Der Schlüssel liegt unter der Matte.')) onBought?.(); };
  return (
    <div className="grid gap-1.5 text-[0.95rem]" data-testid="arena-owner">
      <p><b className="text-gold wrap-anywhere">{mine ? t('Diese Arena gehört Dir') : arena.owner ? t('Diese Arena gehört {name}', { name: arena.owner }) : t('Diese Arena gehört noch niemandem')}</b>
        {arena.until !== null && <span className="block text-[0.88rem] text-mute">{arena.open ? t('Die Woche ist um. Wer zahlt, bekommt sie.') : t('Sicher bis {until}', { until: day(arena.until) })}</span>}</p>
      {mine ? <p className="tabular-nums" data-testid="arena-income">{t('Heute {n} von höchstens {cap} Credits, insgesamt {all}.', { n: mine.today, cap: list.cap, all: mine.total })}<span className="block">{t('Besuche: heute {n}, insgesamt {all}.', { n: mine.visitsToday, all: mine.visits })}</span></p>
        : live && <p>{fee ? t('Eintritt: {n} Credits. Bis zu {share} davon bekommt {name}.', { n: fee, share: list.share, name: arena.owner ?? '' }) : t('Der Eintritt ist frei.')}</p>}
      {no && <p className="text-[0.88rem] text-mute">{t(no, { level: list.level })}</p>}
      {offer && !no && (sure ? <div className="grid gap-2 border-l-2 border-gold pl-3" data-testid="arena-sure">
        <p>{t(mine ? 'Für {n} Credits um sieben Tage verlängern?' : 'Für {n} Credits kaufen?', { n: list.price })} {!mine && t('Sieben Tage gehört sie sicher Dir, danach so lange, bis jemand anders zahlt.')} {other && t('Deine bisherige Arena gibst Du dabei ab.')}</p>
        <div className="flex flex-wrap gap-2"><button type="button" className={`${SMALL} btn-red`} data-testid="arena-yes" autoFocus onClick={() => void go()}>{t(mine ? 'Ja, verlängern' : 'Ja, kaufen')}</button><button type="button" className={SMALL} onClick={() => setSure(false)}>{t('Doch nicht')}</button></div>
      </div> : <p><button type="button" className={SMALL} data-testid="arena-buy" onClick={() => { desk.say(''); setSure(true); }}>{t(mine ? 'Verlängern' : 'Arena kaufen')} <b className="text-gold tabular-nums">{list.price} C</b></button></p>)}
      <p className="text-gold empty:hidden" role="status" data-testid="arena-said">{desk.busy ? t('Einen Moment, bitte …') : desk.said}</p>
    </div>
  );
}

/** The own arena, in the Bürgeramt. */
export function MyArena() {
  const t = useT(), { list } = useList(), mine = list?.mine;
  return (
    <section data-testid="my-arena"><h3 className="title text-xl">{t('Meine Arena')}</h3>
      {mine ? <><p className="label">{t(list.arenas.find((a) => a.id === mine.id)?.name ?? mine.id)}</p><ArenaOwner id={mine.id} /></> : <p className="text-mute">{t('Du hast keine. Kaufen kannst Du eine direkt an der Arena in Berlin.')}</p>}
    </section>
  );
}
