import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Screen } from '@/components/ui/Screen';
import { IdeaBox } from '@/components/world-places/IdeaBox';
import { ArenaBox } from '@/components/office/ArenaBox';
import { ReportBox } from '@/components/office/ReportBox';
import { useT } from '@/hooks/useT';
import { toLocal, toUtc } from '@/services/localTime';
import {
  adminConfig, adminDelete, adminExport, adminFeedback, adminFullConfig, adminLogin, adminStats, adminStatus,
  adminUpdateFeedback, type AdminStatus, type FeedbackItem, type FeedbackStatus, type GameConfig, type GameStats,
} from '@/services/feedback';

const STATUS: [FeedbackStatus, string][] = [['new', 'Neu'], ['doing', 'In Arbeit'], ['done', 'Erledigt']];
/** What is in the form: the times as this machine's clock shows them. They are stored in UTC, because the server has no idea where its operator lives. */
const shown = (c: GameConfig): GameConfig => ({ ...c, announcementFrom: toLocal(c.announcementFrom), announcementUntil: toLocal(c.announcementUntil) });
const stored = (c: Partial<GameConfig>): Partial<GameConfig> => ({ ...c, ...(c.announcementFrom !== undefined && { announcementFrom: toUtc(c.announcementFrom) }), ...(c.announcementUntil !== undefined && { announcementUntil: toUtc(c.announcementUntil) }) });
/** What is left of a change without the fields that already have this value in `from`. */
const without = (change: Partial<GameConfig>, from: Partial<GameConfig> | null) => Object.fromEntries(Object.entries(change).filter(([k, v]) => v !== from?.[k as keyof GameConfig])) as Partial<GameConfig>;

export function AdminScreen() {
  const nav = useNavigate(), t = useT();
  const [password, setPassword] = useState(''), [token, setToken] = useState(() => sessionStorage.getItem('pk-admin') ?? '');
  // what has not arrived yet is not shown as empty: saving such a form would put it in the place of the real settings
  const [items, setItems] = useState<FeedbackItem[] | null>(null), [config, setConfig] = useState<GameConfig | null>(null);
  const [stats, setStats] = useState<GameStats | null>(null), [status, setStatus] = useState<AdminStatus | null>(null);
  const [replies, setReplies] = useState<Record<string, string>>({}), [msg, setMsg] = useState(''), [sure, setSure] = useState('');
  /** What somebody has changed in the form and not saved yet. It lies on top of what the server has, and only this is sent: what was changed on another device meanwhile stays as it is. */
  const [draft, setDraft] = useState<Partial<GameConfig>>({}), form = config && { ...config, ...draft };
  const edit = (patch: Partial<GameConfig>) => setDraft((d) => without({ ...d, ...patch }, config));
  /** The questions for the settings are counted: an answer that was asked for before the last one or before the last save is out of date. */
  const asked = useRef(0), known = useRef(0);
  /** `all`: the settings too. What cannot be fetched stays as it was; only a login that has ended leads back to the password. */
  const load = async (tok: string, all = true) => {
    // at once and not with the answer: that would wipe away what has been said about something else meanwhile
    if (all) setMsg('');
    const list = await adminFeedback(tok);
    if (list === null) { setToken(''); sessionStorage.removeItem('pk-admin'); setMsg(t('Anmeldung abgelaufen.')); return; }
    if (list) setItems(list); else if (all) setMsg(t('Der Server antwortet nicht.'));
    const turn = ++asked.current, [c, st, su] = await Promise.all([all ? adminFullConfig(tok) : null, adminStats(tok), adminStatus(tok)]);
    if (c && turn > known.current) { known.current = turn; setConfig(shown(c)); }
    if (st) setStats(st);
    if (su) setStatus(su);
  };
  /** The server takes a change over even when it cannot write it down. That must not read like "saved". */
  const lost = (s: AdminStatus | null) => s?.storage === 'failed' || s?.storage === 'memory';
  const done = async (text = 'Gespeichert.') => { const s = await adminStatus(token) ?? status; setStatus(s); setMsg(t(lost(s) ? 'Übernommen, aber nur bis zum nächsten Neustart des Servers.' : text)); };
  useEffect(() => { if (token) void load(token); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const login = async () => {
    const tok = await adminLogin(password);
    if (!tok) { setMsg(t('Falsches Passwort oder Admin nicht eingerichtet.')); return; }
    sessionStorage.setItem('pk-admin', tok); setToken(tok); setPassword(''); await load(tok);
  };
  const patchItem = async (id: string, patch: { status?: FeedbackStatus; reply?: string }) => {
    if (await adminUpdateFeedback(token, id, patch)) await done(); else setMsg(t('Speichern fehlgeschlagen.'));
    await load(token, false);
  };
  const remove = async (id: string) => {
    if (await adminDelete(token, id)) await done('Gelöscht.'); else setMsg(t('Löschen fehlgeschlagen.'));
    await load(token, false);
  };
  const save = async () => {
    const sent = draft;
    if (!await adminConfig(token, stored(sent))) { setMsg(t('Speichern fehlgeschlagen.')); await load(token, false); return; }
    known.current = ++asked.current;
    // what was typed while this was on its way is not saved yet
    setConfig((c) => c && { ...c, ...sent }); setDraft((d) => without(d, sent));
    await done();
  };
  /** Berlin opens and closes with the click itself: a tick that waits for "save" looks as if it did nothing. */
  const openBerlin = async (berlinFree: boolean) => {
    const show = (on: boolean) => { known.current = ++asked.current; setConfig((c) => c && { ...c, berlinFree: on }); };
    show(berlinFree);
    if (await adminConfig(token, { berlinFree })) { show(berlinFree); await done(); } else { show(!berlinFree); setMsg(t('Speichern fehlgeschlagen.')); }
  };
  const topFighters = stats ? Object.entries(stats.fighters).sort((a, b) => b[1] - a[1]).slice(0, 8) : [];
  const days = stats ? Object.entries(stats.days).sort().slice(-7) : [];
  return (
    <Screen title="Admin" sub="Nur für den Spielbetreiber" onBack={() => void nav('/menue')}>
      <div className="scroll mx-auto w-full max-w-3xl px-4 pb-6">
        {!token ? (
          <div className="sheet p-5">
            <label className="label" htmlFor="admin-pw">{t('Passwort')}</label>
            <input id="admin-pw" type="password" autoComplete="current-password" className="mt-2 w-full bg-ink/70 p-3" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void login(); }} />
            {msg && <p className="mt-2 text-signal">{msg}</p>}
            <button type="button" className="btn btn-red mt-4" onClick={() => void login()}>{t('Anmelden')}</button>
          </div>
        ) : (
          <>
            <div className="sheet p-5">
              <h2 className="title text-2xl">{t('Statistik')}</h2>
              {stats ? (
                <>
                  <p className="mt-2">{t('Besuche')}: {t('Heute')} <b>{stats.visitsToday ?? 0}</b> · {t('7 Tage')} <b>{stats.visits7d ?? 0}</b> · {t('Insgesamt')} <b>{stats.visits}</b></p>
                  <p className="mt-2">{t('Besucher (je Tag einmal gezählt)')}: {t('Heute')} <b>{stats.uniqueToday ?? 0}</b> · {t('7 Tage')} <b>{stats.unique7d ?? 0}</b> · {t('Insgesamt')} <b>{stats.uniqueVisitors ?? 0}</b></p>
                  <p className="mt-2">{t('Kämpfe')}: <b>{stats.fights}</b> · {t('Online-Räume')}: <b>{stats.onlineRooms}</b> · {t('Gefällt mir')}: <b>{stats.likes ?? 0}</b></p>
                  {topFighters.length > 0 && <p className="mt-2">{t('Beliebteste Figuren')}: {topFighters.map(([id, n]) => `${id} (${n})`).join(', ')}</p>}
                  {days.length > 0 && <p className="mt-2 text-sm text-mute">{days.map(([d, v]) => `${d}: ${v.visits} (${v.uniqueVisitors ?? 0} ${t('Besucher')})/${v.fights}/${v.onlineRooms}`).join(' · ')}</p>}
                </>
              ) : <p className="mt-2 text-mute">{t('Noch keine Statistik.')}</p>}
              {status && <p className="mt-3 text-sm text-mute">{t('Spielversion')} {__APP_VERSION__} · Server {status.serverVersion} · {t('Online-Räume')}: {status.rooms} · Feedback: {status.feedback} ({status.feedbackNew} {t('Neu')}) · Uptime {Math.floor(status.uptimeSeconds / 60)} min</p>}
              {lost(status) && <p className="mt-3 border-l-2 border-signal pl-3 text-signal" role="alert">{t(status?.storage === 'failed' ? 'Der Datenträger des Servers ist voll oder nicht beschreibbar. Was seitdem geändert wurde, geht beim nächsten Neustart verloren.' : 'Der Server hat keinen Speicherordner (DATA_DIR). Nachrichten, Antworten und Einstellungen gehen beim nächsten Neustart verloren.')}</p>}
              <button type="button" className="btn mt-4" onClick={() => void adminExport(token).then((ok) => setMsg(ok ? t('Gespeichert.') : t('Speichern fehlgeschlagen.')))}>{t('Backup herunterladen')}</button>
              <button type="button" className="btn ml-3 mt-4" onClick={() => void load(token)}>{t('Aktualisieren')}</button>
            </div>
            <div className="sheet mt-4 p-5">
              <h2 className="title text-2xl">{t('Spieleinstellungen')}</h2>
              {form ? <>
              <label className="label mt-4 block">{t('Ankündigung im Hauptmenü')}</label>
              <input className="mt-1 w-full bg-ink/70 p-3" maxLength={280} value={form.announcement} onChange={(e) => edit({ announcement: e.target.value })} />
              <div className="mt-2 flex flex-wrap gap-3">
                <label className="label">{t('Ankündigung ab')}<input type="datetime-local" className="mt-1 block bg-ink/70 p-2" value={form.announcementFrom} onChange={(e) => edit({ announcementFrom: e.target.value })} /></label>
                <label className="label">{t('Ankündigung bis')}<input type="datetime-local" className="mt-1 block bg-ink/70 p-2" value={form.announcementUntil} onChange={(e) => edit({ announcementUntil: e.target.value })} /></label>
              </div>
              <label className="label mt-4 block">{t('Wartungshinweis')}</label>
              <input className="mt-1 w-full bg-ink/70 p-3" maxLength={280} value={form.maintenance} onChange={(e) => edit({ maintenance: e.target.value })} />
              {([['feedbackEnabled', 'Feedback eingeschaltet'], ['onlineEnabled', 'Online eingeschaltet'], ['statsEnabled', 'Statistik eingeschaltet'], ['berlinFree', 'Berlin für alle offen, ohne die zehn Story-Kämpfe']] as const).map(([key, label]) => (
                <label key={key} className="mt-3 flex items-center gap-3"><input type="checkbox" checked={form[key]} onChange={(e) => { if (key === 'berlinFree') void openBerlin(e.target.checked); else edit({ [key]: e.target.checked }); }} />{t(label)}</label>
              ))}
              <button type="button" className="btn btn-red mt-4 mr-3" onClick={() => void save()}>{t('Speichern')}</button>
              </> : <p className="mt-2 text-mute">{t('Noch nicht geladen. „Aktualisieren“ holt sie noch einmal.')}</p>}
              <button type="button" className="btn mt-4" onClick={() => { sessionStorage.removeItem('pk-admin'); setToken(''); setMsg(''); setDraft({}); setReplies({}); }}>{t('Abmelden')}</button>
              {msg && <p className="mt-2">{msg}</p>}
            </div>
            <div className="sheet mt-4 p-5">
              <h2 className="title mb-2 text-2xl">{t('Postfach: Ideen der Spieler')}</h2>
              <IdeaBox onVisit={(visit) => void nav('/berlin', { state: { visit } })} />
            </div>
            <div className="sheet mt-4 p-5">
              <h2 className="title mb-2 text-2xl">{t('Meldungen und Konten')}</h2>
              <ReportBox token={token} />
            </div>
            <div className="sheet mt-4 p-5">
              <h2 className="title mb-2 text-2xl">{t('Arenen mit Besitzer')}</h2>
              <ArenaBox token={token} />
            </div>
            <div className="sheet mt-4 p-5">
              <h2 className="title text-2xl">Feedback{items && ` (${items.length})`}</h2>
              {items?.length === 0 && <p className="mt-2 text-mute">{t('Noch kein Feedback.')}</p>}
              {items?.map((i) => (
                <div key={i.id} className="mt-3 border-t border-edge pt-3">
                  <p className="label text-gold">{i.category} · {new Date(i.at).toLocaleString()} · v{i.version} · {t(STATUS.find(([s]) => s === (i.status ?? 'new'))?.[1] ?? 'Neu')}</p>
                  <p className="scroll mt-1 max-h-60 whitespace-pre-wrap wrap-anywhere">{i.text || '❤️'}</p>
                  {i.reply && <p className="mt-2 border-l-2 border-gold pl-3 whitespace-pre-wrap wrap-anywhere">{i.reply}</p>}
                  <div className="seg mt-2" role="tablist" aria-label={t('Status')}>
                    {STATUS.map(([s, label]) => (
                      <button key={s} type="button" role="tab" aria-selected={(i.status ?? 'new') === s} aria-pressed={(i.status ?? 'new') === s} onClick={() => void patchItem(i.id, { status: s })}>{t(label)}</button>
                    ))}
                  </div>
                  <textarea className="mt-2 w-full bg-ink/70 p-3" rows={2} maxLength={1000} placeholder={t('Antwort an den Spieler …')} value={replies[i.id] ?? i.reply ?? ''} onChange={(e) => setReplies({ ...replies, [i.id]: e.target.value })} />
                  <button type="button" className="btn btn-red mt-2" onClick={() => void patchItem(i.id, { reply: replies[i.id] ?? i.reply ?? '' })}>{t('Antwort speichern')}</button>
                  <button type="button" className="btn ml-3 mt-2" onClick={() => { if (sure !== i.id) { setSure(i.id); return; } setSure(''); void remove(i.id); }}>{t(sure === i.id ? 'Wirklich löschen' : 'Löschen')}</button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Screen>
  );
}
