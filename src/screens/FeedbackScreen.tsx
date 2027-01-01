import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Screen } from '@/components/ui/Screen';
import { useT } from '@/hooks/useT';
import { getLanguage, locale } from '@/i18n';
import { fetchConfig, myFeedback, sendFeedback, type FeedbackItem } from '@/services/feedback';

const CATS = [['add', 'Hinzufügen'], ['remove', 'Entfernen'], ['bug', 'Fehler'], ['like', 'Gefällt mir']] as const;

export function FeedbackScreen() {
  const nav = useNavigate(), t = useT();
  const [cat, setCat] = useState<string>('add'), [text, setText] = useState(''), [state, setState] = useState<'idle' | 'busy' | 'done' | 'error' | 'off'>('idle');
  const [mine, setMine] = useState<FeedbackItem[]>([]);
  useEffect(() => { void fetchConfig().then((c) => { if (c && !c.feedbackEnabled) setState('off'); }); void myFeedback().then(setMine); }, []);
  const submit = async () => {
    setState('busy');
    setState(await sendFeedback(cat, text, getLanguage()) ? 'done' : 'error');
  };
  return (
    <Screen title="Feedback" sub="Was soll dazu, was weg?" onBack={() => void nav('/menue')}>
      <div className="scroll mx-auto w-full max-w-2xl px-4 pb-6">
        <div className="sheet p-5">
          {state === 'off' ? <p>{t('Feedback ist gerade ausgeschaltet.')}</p>
            : state === 'done' ? <><p className="title text-2xl">{t('Danke!')}</p><p className="mt-2">{t('Deine Nachricht ist angekommen.')}</p></>
            : <>
              <div className="seg" role="tablist" aria-label={t('Kategorie')}>
                {CATS.map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={cat === id} aria-pressed={cat === id} onClick={() => setCat(id)}>{id === 'like' ? '❤️ ' : ''}{t(name)}</button>)}
              </div>
              <textarea className="mt-4 w-full bg-ink/70 p-3" rows={5} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Schreib kurz, was Du meinst …')} aria-label={t('Nachricht')} />
              <p className="mt-2 text-sm text-mute">{t('Ohne Konto und ohne Namen. Bitte keine persönlichen Daten.')} {t('Gespeichert werden Text, Kategorie, Sprache, Spielversion und Zeit, bis der Betreiber die Nachricht löscht.')}</p>
              {state === 'error' && <p className="mt-2 text-signal">{t('Senden fehlgeschlagen. Bitte später erneut versuchen.')}</p>}
              <button type="button" className="btn btn-red mt-4" disabled={state === 'busy' || (cat !== 'like' && text.trim().length < 3)} onClick={() => void submit()}>{t('Senden')}</button>
            </>}
        </div>
        {mine.length > 0 && (
          <div className="sheet mt-4 p-5">
            <h2 className="title text-2xl">{t('Deine Nachrichten')}</h2>
            {mine.map((i) => (
              <div key={i.id} className="mt-3 border-t border-edge pt-3">
                <p className="label text-gold">{new Date(i.at).toLocaleString(locale())} · {t(i.status === 'done' ? 'Erledigt' : i.status === 'doing' ? 'In Arbeit' : 'Neu')}</p>
                <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{i.text || '❤️'}</p>
                {i.reply && <p className="mt-2 border-l-2 border-gold pl-3 whitespace-pre-wrap wrap-anywhere"><b>{t('Antwort')}:</b> {i.reply}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </Screen>
  );
}
