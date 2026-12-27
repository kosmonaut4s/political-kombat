import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Screen } from '@/components/ui/Screen';
import { useT } from '@/hooks/useT';
import { adminConfig, adminDelete, adminFeedback, adminLogin, fetchConfig, type FeedbackItem, type GameConfig } from '@/services/feedback';

export function AdminScreen() {
  const nav = useNavigate(), t = useT();
  const [password, setPassword] = useState(''), [token, setToken] = useState(() => sessionStorage.getItem('pk-admin') ?? '');
  const [items, setItems] = useState<FeedbackItem[]>([]), [config, setConfig] = useState<GameConfig>({ announcement: '', feedbackEnabled: true, maintenance: '' });
  const [msg, setMsg] = useState('');
  const load = async (tok: string) => {
    const list = await adminFeedback(tok);
    if (list === null) { setToken(''); sessionStorage.removeItem('pk-admin'); setMsg(t('Anmeldung abgelaufen.')); return; }
    setItems(list);
    const c = await fetchConfig(); if (c) setConfig(c);
  };
  useEffect(() => { if (token) void load(token); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const login = async () => {
    const tok = await adminLogin(password);
    if (!tok) { setMsg(t('Falsches Passwort oder Admin nicht eingerichtet.')); return; }
    sessionStorage.setItem('pk-admin', tok); setToken(tok); setMsg(''); await load(tok);
  };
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
              <h2 className="title text-2xl">{t('Spieleinstellungen')}</h2>
              <label className="label mt-4 block">{t('Ankündigung im Hauptmenü')}</label>
              <input className="mt-1 w-full bg-ink/70 p-3" maxLength={280} value={config.announcement} onChange={(e) => setConfig({ ...config, announcement: e.target.value })} />
              <label className="label mt-4 block">{t('Wartungshinweis')}</label>
              <input className="mt-1 w-full bg-ink/70 p-3" maxLength={280} value={config.maintenance} onChange={(e) => setConfig({ ...config, maintenance: e.target.value })} />
              <label className="mt-4 flex items-center gap-3"><input type="checkbox" checked={config.feedbackEnabled} onChange={(e) => setConfig({ ...config, feedbackEnabled: e.target.checked })} />{t('Feedback eingeschaltet')}</label>
              <button type="button" className="btn btn-red mt-4" onClick={() => void adminConfig(token, config).then((ok) => setMsg(ok ? t('Gespeichert.') : t('Speichern fehlgeschlagen.')))}>{t('Speichern')}</button>
              <button type="button" className="btn ml-3 mt-4" onClick={() => { sessionStorage.removeItem('pk-admin'); setToken(''); }}>{t('Abmelden')}</button>
              {msg && <p className="mt-2">{msg}</p>}
            </div>
            <div className="sheet mt-4 p-5">
              <h2 className="title text-2xl">Feedback ({items.length})</h2>
              {items.length === 0 && <p className="mt-2 text-mute">{t('Noch kein Feedback.')}</p>}
              {items.map((i) => (
                <div key={i.id} className="mt-3 border-t border-edge pt-3">
                  <p className="label text-gold">{i.category} · {new Date(i.at).toLocaleString()} · v{i.version}</p>
                  <p className="mt-1 whitespace-pre-wrap">{i.text || '❤️'}</p>
                  <button type="button" className="btn mt-2" onClick={() => void adminDelete(token, i.id).then(() => load(token))}>{t('Löschen')}</button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Screen>
  );
}
