import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Screen } from '@/components/ui/Screen';
import { useT } from '@/hooks/useT';
import { toLocal, toUtc } from '@/services/localTime';
import {
  adminConfig, adminDelete, adminExport, adminFeedback, adminFullConfig, adminLogin, adminStats, adminStatus,
  adminUpdateFeedback, DEFAULT_CONFIG, type AdminStatus, type FeedbackItem, type FeedbackStatus, type GameConfig, type GameStats,
} from '@/services/feedback';

const STATUS: [FeedbackStatus, string][] = [['new', 'Neu'], ['doing', 'In Arbeit'], ['done', 'Erledigt']];
/** What is in the form: the times as this machine's clock shows them. They are stored in UTC, because the server has no idea where its operator lives. */
const shown = (c: GameConfig): GameConfig => ({ ...c, announcementFrom: toLocal(c.announcementFrom), announcementUntil: toLocal(c.announcementUntil) });
const stored = (c: GameConfig): GameConfig => ({ ...c, announcementFrom: toUtc(c.announcementFrom), announcementUntil: toUtc(c.announcementUntil) });

export function AdminScreen() {
  const nav = useNavigate(), t = useT();
  const [password, setPassword] = useState(''), [token, setToken] = useState(() => sessionStorage.getItem('pk-admin') ?? '');
  const [items, setItems] = useState<FeedbackItem[]>([]), [config, setConfig] = useState<GameConfig>(DEFAULT_CONFIG);
  const [stats, setStats] = useState<GameStats | null>(null), [status, setStatus] = useState<AdminStatus | null>(null);
  const [replies, setReplies] = useState<Record<string, string>>({}), [msg, setMsg] = useState(''), [sure, setSure] = useState('');
  /** `form`: the settings too. After something was done with a message they stay as they are, somebody may be in the middle of changing them. */
  const load = async (tok: string, form = true) => {
    const list = await adminFeedback(tok);
    if (list === null) { setToken(''); sessionStorage.removeItem('pk-admin'); setMsg(t('Anmeldung abgelaufen.')); return; }
    setItems(list);
    const [c, st, su] = await Promise.all([form ? adminFullConfig(tok) : null, adminStats(tok), adminStatus(tok)]);
    if (c) setConfig(shown(c));
    setStats(st); setStatus(su);
  };
  useEffect(() => { if (token) void load(token); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const login = async () => {
    const tok = await adminLogin(password);
    if (!tok) { setMsg(t('Falsches Passwort oder Admin nicht eingerichtet.')); return; }
    sessionStorage.setItem('pk-admin', tok); setToken(tok); setMsg(''); await load(tok);
  };
  const patchItem = async (id: string, patch: { status?: FeedbackStatus; reply?: string }) => {
    if (await adminUpdateFeedback(token, id, patch)) { setMsg(t('Gespeichert.')); await load(token, false); }
    else setMsg(t('Speichern fehlgeschlagen.'));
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
                  <p className="mt-2">{t('Eindeutige Besucher')}: {t('Heute')} <b>{stats.uniqueToday ?? 0}</b> · {t('7 Tage')} <b>{stats.unique7d ?? 0}</b> · {t('Insgesamt')} <b>{stats.uniqueVisitors ?? 0}</b></p>
                  <p className="mt-2">{t('Kämpfe')}: <b>{stats.fights}</b> · {t('Online-Räume')}: <b>{stats.onlineRooms}</b> · {t('Gefällt mir')}: <b>{stats.likes ?? 0}</b></p>
                  {topFighters.length > 0 && <p className="mt-2">{t('Beliebteste Figuren')}: {topFighters.map(([id, n]) => `${id} (${n})`).join(', ')}</p>}
                  {days.length > 0 && <p className="mt-2 text-sm text-mute">{days.map(([d, v]) => `${d}: ${v.visits} (${v.uniqueVisitors ?? 0} ${t('Eindeutige Besucher')})/${v.fights}/${v.onlineRooms}`).join(' · ')}</p>}
                </>
              ) : <p className="mt-2 text-mute">{t('Noch keine Statistik.')}</p>}
              {status && <p className="mt-3 text-sm text-mute">{t('Spielversion')} {__APP_VERSION__} · Server {status.serverVersion} · {t('Online-Räume')}: {status.rooms} · Feedback: {status.feedback} ({status.feedbackNew} {t('Neu')}) · Uptime {Math.floor(status.uptimeSeconds / 60)} min</p>}
              <button type="button" className="btn mt-4" onClick={() => void adminExport(token).then((ok) => setMsg(ok ? t('Gespeichert.') : t('Speichern fehlgeschlagen.')))}>{t('Backup herunterladen')}</button>
              <button type="button" className="btn ml-3 mt-4" onClick={() => void load(token)}>{t('Aktualisieren')}</button>
            </div>
            <div className="sheet mt-4 p-5">
              <h2 className="title text-2xl">{t('Spieleinstellungen')}</h2>
              <label className="label mt-4 block">{t('Ankündigung im Hauptmenü')}</label>
              <input className="mt-1 w-full bg-ink/70 p-3" maxLength={280} value={config.announcement} onChange={(e) => setConfig({ ...config, announcement: e.target.value })} />
              <div className="mt-2 flex flex-wrap gap-3">
                <label className="label">{t('Ankündigung ab')}<input type="datetime-local" className="mt-1 block bg-ink/70 p-2" value={config.announcementFrom} onChange={(e) => setConfig({ ...config, announcementFrom: e.target.value })} /></label>
                <label className="label">{t('Ankündigung bis')}<input type="datetime-local" className="mt-1 block bg-ink/70 p-2" value={config.announcementUntil} onChange={(e) => setConfig({ ...config, announcementUntil: e.target.value })} /></label>
              </div>
              <label className="label mt-4 block">{t('Wartungshinweis')}</label>
              <input className="mt-1 w-full bg-ink/70 p-3" maxLength={280} value={config.maintenance} onChange={(e) => setConfig({ ...config, maintenance: e.target.value })} />
              {([['feedbackEnabled', 'Feedback eingeschaltet'], ['onlineEnabled', 'Online eingeschaltet'], ['statsEnabled', 'Statistik eingeschaltet']] as const).map(([key, label]) => (
                <label key={key} className="mt-3 flex items-center gap-3"><input type="checkbox" checked={config[key]} onChange={(e) => setConfig({ ...config, [key]: e.target.checked })} />{t(label)}</label>
              ))}
              <button type="button" className="btn btn-red mt-4" onClick={() => void adminConfig(token, stored(config)).then((ok) => setMsg(ok ? t('Gespeichert.') : t('Speichern fehlgeschlagen.')))}>{t('Speichern')}</button>
              <button type="button" className="btn ml-3 mt-4" onClick={() => { sessionStorage.removeItem('pk-admin'); setToken(''); }}>{t('Abmelden')}</button>
              {msg && <p className="mt-2">{msg}</p>}
            </div>
            <div className="sheet mt-4 p-5">
              <h2 className="title text-2xl">Feedback ({items.length})</h2>
              {items.length === 0 && <p className="mt-2 text-mute">{t('Noch kein Feedback.')}</p>}
              {items.map((i) => (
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
                  <button type="button" className="btn ml-3 mt-2" onClick={() => { if (sure !== i.id) { setSure(i.id); return; } setSure(''); void adminDelete(token, i.id).then(() => load(token, false)); }}>{t(sure === i.id ? 'Wirklich löschen' : 'Löschen')}</button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Screen>
  );
}
