import { useCallback, useEffect, useState } from 'react';
import { MyArena } from '@/components/world-guide/ArenaOwner';
import { useT } from '@/hooks/useT';
import { type Entry, wrong } from '@/services/economy';
import { read, send, useEconomy } from '@/store/economy';
import { Bar, type City, day, type Desk, hide, ReportForm, Row, SMALL, Stars } from './desk';

/** What a line of the account is about, by the word before its colon. */
export const KINDS: Readonly<Record<string, string>> = {
  takeover: 'Aus Deinem Spielstand übernommen', start: 'Startgeld', admin: 'Vom Admin', win: 'Gewonnen', loss: 'Verloren', pay: 'Bezahlt', job: 'Job in der Stadt', shop: 'Amtsladen', market: 'Markt', fee: 'Gebühr des Markts', escrow: 'Belohnung zurückgelegt',
  mission: 'Auftrag erledigt', refund: 'Belohnung zurück', takedown: 'Vom Admin zurückgegeben', event: 'Woche', lease: 'Arena gekauft oder verlängert', arena: 'Anteil am Eintritt einer Arena', entry: 'Eintritt in eine Arena', closed: 'Geschlossen',
};
export const ABOUT: Readonly<Record<string, string>> = {
  fight: 'Kampf', boss: 'Boss', rival: 'Gegner in Berlin', player: 'Kampf gegen Spieler', provoked: 'Provokation', offered: 'Herausforderung', attacked: 'Überfall', masked: 'Maske', street: 'Straße', tough: 'Harter Brocken', file: 'Geheimakte', fest: 'Sparschwein-Jagd',
  tip: 'Tipp geben', tour: 'Stadt zeigen', energy: 'Energie', taxi: 'Taxi', vending: 'Automat', stall: 'Imbiss',
};
export function Ledger({ list }: { list: readonly Entry[] }) {
  const t = useT(), items = useEconomy((s) => s.items);
  return <ul data-testid="history">{list.map((e) => { const [kind, about] = e.kind.split(':'), thing = items.find((i) => i.id === e.ref.split(' ')[0]); return (
    <li key={e.id} className="flex gap-3 border-t border-edge py-1.5 text-[0.95rem]"><span className="min-w-0 flex-1">{t(KINDS[kind] ?? kind)}{about && `: ${t(ABOUT[about] ?? about)}`}{thing && `: ${t(thing.name)}`}<span className="block text-[0.82rem] text-mute">{day(e.at)}{e.xp > 0 && ` · +${e.xp} XP`}</span></span><b className={`tabular-nums ${e.amount < 0 ? 'text-signal' : 'text-gold'}`}>{e.amount > 0 && '+'}{e.amount}</b></li>
  ); })}</ul>;
}

export function AccountTab({ desk, city }: { desk: Desk; city?: City }) {
  const t = useT(), { wallet: w } = useEconomy(), { say } = desk, [list, setList] = useState<Entry[]>([]), [next, setNext] = useState<number | null>(null), [hidden, setHidden] = useState<{ nick: string }[]>([]), [friend, setFriend] = useState(''), [report, setReport] = useState(0), [near, setNear] = useState(() => city?.near() ?? []);
  const load = useCallback(async (before?: number) => { const r = await read<{ list: Entry[]; next: number | null }>(`/wallet/history${before ? `?before=${before}` : ''}`); if (!r.ok) { say(wrong(r)); return; } setList((l) => (before ? [...l, ...r.value.list] : r.value.list)); setNext(r.value.next); }, [say]);
  const look = useCallback(async () => { const r = await read<{ hidden: { nick: string }[] }>('/community/hidden'); if (r.ok) setHidden(r.value.hidden); }, []);
  useEffect(() => { void load(); void look(); }, [load, look]);
  if (!w) return null;
  const base = 100 * (w.level - 1) ** 2;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2" data-testid="office-account">
      <div className="grid gap-5">
        <section>
          <p className="title text-4xl text-gold tabular-nums" data-testid="account-credits">{t('{n} Credits', { n: w.credits })}</p>
          <p className="mt-1 text-[0.95rem]">{t('Davon Startgeld: {n}. Das gilt im Laden und bei Robotern, aber nicht unter Spielern. Es wird dort zuerst verbraucht.', { n: w.gift })}</p>
          {w.today && <p className="mt-1 text-[0.95rem] text-mute">{t('Heute mit Kämpfen verdient: {n} von höchstens {all}.', { n: w.today.earned, all: w.today.cap })}</p>}
          <p className="mt-3 label">{t('Stufe {level}', { level: w.level })} · {w.xp} / {w.next} XP</p><Bar share={(w.xp - base) / Math.max(1, w.next - base)} />
          <p className="mt-3">{t('Dein Ruf als Auftraggeber')}: <Stars of={w.reputation} /></p>
        </section>
        <MyArena />
        {city && <section>
          <h3 className="title text-xl">{city.shard ? t('Du bist in Berlin {shard}, {n} da', { shard: city.shard, n: city.count ?? 1 }) : t('Berlin allein')}</h3>
          <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const nick = friend.trim(); if (nick) say(city.follow(nick) ? t('Du suchst {name} …', { name: nick }) : t('Dafür musst Du online in Berlin unterwegs sein.')); }}>
            <input type="text" className="min-h-[42px] min-w-0 flex-1 basis-40 bg-ink/70 px-3" data-testid="friend" maxLength={16} value={friend} aria-label={t('Nickname eines Freundes')} placeholder={t('Nickname eines Freundes')} onChange={(e) => setFriend(e.target.value)} /><button type="submit" className={SMALL}>{t('Zu Freund gehen')}</button></form>
          <div className="mt-3 flex items-center gap-3"><p className="label">{t('In Deiner Nähe')}</p><button type="button" className={SMALL} onClick={() => setNear(city.near())}>{t('Aktualisieren')}</button></div>
          <ul>{!near.length && <li className="text-mute">{t('Niemand in der Nähe.')}</li>}{near.map((p) => <Row key={p.id} testid="near"><span className="min-w-0 flex-1 wrap-anywhere">{p.name}</span><button type="button" className={SMALL} onClick={() => void hide(desk, city, p.id).then((ok) => { if (ok) { setNear((l) => l.filter((e) => e.id !== p.id)); void look(); } })}>{t('Ausblenden')}</button><button type="button" className={SMALL} onClick={() => setReport(report === p.id ? 0 : p.id)}>{t('Melden')}</button>{report === p.id && <ReportForm what={{ what: 'player', city: p.id }} desk={desk} onDone={() => setReport(0)} />}</Row>)}</ul>
        </section>}
        <section><h3 className="title text-xl">{t('Ausgeblendete Spieler')}</h3>
          <ul data-testid="hidden">{!hidden.length && <li className="text-mute">{t('Niemand. Du hast ein dickes Fell.')}</li>}{hidden.map((p) => <Row key={p.nick}><span className="min-w-0 flex-1 wrap-anywhere">{p.nick}</span><button type="button" className={SMALL} onClick={() => void desk.run(() => send('/community/unhide', { nick: p.nick }), 'Wieder da.').then(look)}>{t('Wieder zeigen')}</button></Row>)}</ul></section>
      </div>
      <section><h3 className="title text-xl">{t('Kontoauszug')}</h3><Ledger list={list} />{next !== null && <button type="button" className={`${SMALL} mt-2`} onClick={() => void load(next)}>{t('Mehr zeigen')}</button>}</section>
    </div>
  );
}
