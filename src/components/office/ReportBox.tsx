import { useCallback, useEffect, useState } from 'react';
import { useT } from '@/hooks/useT';
import { answerReport, checkLedger, readAccount, readReports, type Entry, type Refusal, type Report, type ReportStatus, takeDown, wrong } from '@/services/economy';
import { Ledger } from './AccountTab';
import { REASONS } from './desk';

const STATUS: readonly (readonly [ReportStatus, string])[] = [['new', 'Neu'], ['doing', 'In Arbeit'], ['done', 'Erledigt']];
const WHAT: Readonly<Record<Report['what'], string>> = { player: 'Spieler', mission: 'Auftrag', offer: 'Angebot' };
interface Account { nick: string; account: { balance: number; gift: number; xp: number } | null; list: Entry[]; next: number | null }

/** For the admin: what players have reported, the account of one of them, and whether the books are right. */
export function ReportBox({ token }: { token: string }) {
  const t = useT(), [all, setAll] = useState<Report[] | null>(null), [msg, setMsg] = useState(''), [sure, setSure] = useState(''), [notes, setNotes] = useState<Record<string, string>>({}), [nick, setNick] = useState(''), [account, setAccount] = useState<Account | null>(null);
  const load = useCallback(async () => { const r = await readReports(token); if (r.ok) setAll(r.value.reports); else setMsg(wrong(r)); }, [token]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  const done = async (r: { ok: true } | Refusal, text: string) => { setMsg(r.ok ? t(text) : wrong(r)); await load(); };
  const look = async (name: string, before?: number) => {
    const r = await readAccount(token, name, before); if (!r.ok) { setMsg(wrong(r)); return; }
    setNick(r.value.nick); setAccount((a) => (before && a ? { ...r.value, list: [...a.list, ...r.value.list] } : r.value));
  };
  return (
    <div data-testid="reports">
      <p role="status" className="text-gold">{msg}</p>
      {all?.length === 0 && <p className="mt-2 text-mute">{t('Keine Meldungen. Entweder alles gut, oder alle zu höflich.')}</p>}
      {all?.map((r) => (
        <div key={r.id} className="mt-3 border-t border-edge pt-3" data-testid="report-item">
          <p className="label text-gold">{t(WHAT[r.what])} · {t(REASONS[r.reason])} · {new Date(r.at).toLocaleString()}{r.same > 1 && ` · ${t('{n} Meldungen dazu', { n: r.same })}`}</p>
          <p className="mt-1 wrap-anywhere">{t('Betrifft {name}, gemeldet von {who}', { name: r.about, who: r.reporter ?? '?' })}</p>
          {r.content && <p className="scroll mt-1 max-h-40 border-l-2 border-edge pl-3 whitespace-pre-wrap wrap-anywhere">{r.content}</p>}
          {r.text && <p className="scroll mt-1 max-h-40 whitespace-pre-wrap wrap-anywhere">„{r.text}“</p>}
          <div className="seg mt-2" role="group" aria-label={t('Status')}>{STATUS.map(([s, name]) => <button key={s} type="button" aria-pressed={r.status === s} onClick={() => void answerReport(token, r.id, { status: s }).then((a) => done(a, 'Gespeichert.'))}>{t(name)}</button>)}</div>
          <textarea className="mt-2 w-full bg-ink/70 p-3" rows={2} maxLength={500} aria-label={t('Notiz, nur für Admins')} placeholder={t('Notiz, nur für Admins')} value={notes[r.id] ?? r.note} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
          <div className="mt-2 flex flex-wrap gap-3">
            <button type="button" className="btn" onClick={() => void answerReport(token, r.id, { note: notes[r.id] ?? r.note }).then((a) => done(a, 'Gespeichert.'))}>{t('Notiz speichern')}</button>
            {r.what !== 'player' && <button type="button" className="btn" data-testid="take-down" onClick={() => { if (sure !== r.id) { setSure(r.id); return; } setSure(''); void takeDown(token, r.what as 'mission' | 'offer', r.target).then((a) => done(a, 'Entfernt. Die Credits sind zurück.')); }}>{t(sure === r.id ? 'Wirklich entfernen' : 'Entfernen')}</button>}
            {r.about && <button type="button" className="btn" onClick={() => void look(r.about)}>{t('Konto ansehen')}</button>}
          </div>
        </div>
      ))}
      <h3 className="title mt-6 text-xl">{t('Konten')}</h3>
      <form className="mt-2 flex flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); if (nick.trim()) void look(nick.trim()); }}>
        <input type="text" className="min-w-0 flex-1 basis-48 bg-ink/70 p-3" maxLength={16} value={nick} aria-label="Nickname" placeholder="Nickname" onChange={(e) => setNick(e.target.value)} /><button type="submit" className="btn">{t('Konto ansehen')}</button>
        <button type="button" className="btn" data-testid="check-ledger" onClick={() => void checkLedger(token).then((r) => setMsg(!r.ok ? wrong(r) : r.value.wrong.length ? t('{n} Konten stimmen nicht mit dem Kassenbuch überein!', { n: r.value.wrong.length }) : t('Das Kassenbuch stimmt.')))}>{t('Kassenbuch prüfen')}</button>
      </form>
      {account && <div className="mt-3" data-testid="admin-account">
        <p><b>{account.nick}</b>: {account.account ? t('{n} Credits, davon {gift} Startgeld, {xp} XP', { n: account.account.balance, gift: account.account.gift, xp: account.account.xp }) : t('Noch kein Konto.')}</p>
        <Ledger list={account.list} />{account.next !== null && <button type="button" className="btn mt-2" onClick={() => void look(account.nick, account.next!)}>{t('Mehr zeigen')}</button>}
      </div>}
    </div>
  );
}
