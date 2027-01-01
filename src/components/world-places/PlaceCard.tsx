import { type CSSProperties, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { Card } from '@/components/world-fight/Card';
import { audio } from '@/game/audio/AudioManager';
import { useT } from '@/hooks/useT';
import { dropIdea, type IdeaStatus, MAX_IDEAS, type Mood, MOODS, type Opinion, type PlaceError, readPlace, sendIdea, votePlace } from '@/services/places';
import { useProfile } from '@/store/profile';
import type { Located } from '@/world/plan/locate';
import './places.css';

export const STATUS: Readonly<Record<IdeaStatus, string>> = { new: 'Neu', doing: 'In Arbeit', done: 'Erledigt' };
export const WRONG: Readonly<Record<PlaceError, string>> = { token: 'Anmeldung abgelaufen.', five: 'Du hast schon fünf offene Ideen. Lösche eine, oder warte, bis eine erledigt ist.', rate: 'Zu viel auf einmal. Versuch es später noch einmal.', away: 'Der Server antwortet nicht.' };

/** What somebody thinks of the place they are at, and what they would build there. `me` is where they stand themselves. */
export function PlaceCard({ at, me, onClose }: { at: Located; me: { x: number; z: number; heading: number }; onClose(): void }) {
  const t = useT(), go = useNavigate(), keys = useDevice((s) => s.device !== 'touch'), token = useProfile((s) => s.token);
  const [opinion, setOpinion] = useState<Opinion | null>(null), [text, setText] = useState(''), [said, setSaid] = useState(''), [busy, setBusy] = useState(false), [burst, setBurst] = useState<{ mood: Mood; n: number } | null>(null);
  const place = { place: at.key, name: at.title, x: at.x, z: at.z };
  useEffect(() => {
    let gone = false;
    if (token) void readPlace(token, at.key).then((r) => { if (gone) return; if (typeof r === 'string') setSaid(WRONG[r]); else setOpinion(r); });
    return () => { gone = true; };
  }, [token, at.key]);
  /** What the server answers is what is shown; one question at a time, so that no older answer comes last. */
  const send = async (what: Promise<Opinion | PlaceError>, good = ''): Promise<boolean> => {
    setBusy(true); const r = await what; setBusy(false);
    if (typeof r === 'string') { setSaid(WRONG[r]); return false; }
    setOpinion((o) => ({ ...o, ...r })); setSaid(good); return true;
  };
  const vote = (mood: Mood) => {
    if (!token || busy) return;
    const next = opinion?.mine === mood ? null : mood;
    if (next) { audio.play('combo'); setBurst((b) => ({ mood, n: (b?.n ?? 0) + 1 })); }
    // it floats where somebody stands who says it: the middle of a house is not to be seen
    void send(votePlace(token, { ...place, x: me.x, z: me.z }, next));
  };
  const tell = async () => { if (token && !busy && text.trim().length > 2 && await send(sendIdea(token, { ...place, ...me, text }), 'Danke! Deine Idee ist beim Entwickler angekommen.')) { setText(''); audio.play('buff'); } };
  const ideas = opinion?.ideas ?? [], open = ideas.filter((i) => i.status !== 'done').length, all = Object.values(opinion?.votes ?? {}).reduce((a, b) => a + b, 0);
  return (
    <Card id="place-card" title={at.title} onBack={onClose} actions={<>
      {!token && <button type="button" className="btn btn-red" data-testid="place-profile" onClick={() => void go('/profil')}>{t('Zum Profil')}</button>}
      <button type="button" className="btn" data-sound="back" data-testid="place-close" onClick={onClose}>{keys && <HintButton hint="back" />}{t('Weitergehen')}</button>
    </>} choice={token && <div className="grid gap-3">
      {!at.calm && <div className="moods">{MOODS.map(([mood, face, name], i) => (
        <button key={mood} type="button" aria-label={`${t(name)}: ${opinion?.votes?.[mood] ?? 0}`} title={t(name)} aria-pressed={opinion?.mine === mood} data-mood={mood} data-autofocus={i ? undefined : ''} disabled={!opinion} onClick={() => vote(mood)}>
          <span aria-hidden="true">{face}</span><small aria-hidden="true">{opinion?.votes?.[mood] ?? 0}</small>
          {burst?.mood === mood && <span key={burst.n} aria-hidden="true">{Array.from({ length: 9 }, (_, k) => <i key={k} style={{ '--late': `${k * 45}ms`, '--side': `${((k * 37) % 90) - 45}px`, '--turn': `${((k * 53) % 80) - 40}deg` } as CSSProperties}>{face}</i>)}</span>}
        </button>
      ))}</div>}
      <div>
        <label className="label" htmlFor="place-idea">{t('Was fehlt hier? Deine Idee')} <span className="text-mute">({open}/{MAX_IDEAS})</span></label>
        {/* the card keeps the focus where it is on every other click */}
        <textarea id="place-idea" data-testid="place-idea" className="mt-1 w-full bg-ink/70 p-3" rows={2} maxLength={500} value={text} disabled={!opinion || open >= MAX_IDEAS} placeholder={t(open >= MAX_IDEAS ? WRONG.five : 'Zum Beispiel: ein Dönerladen mit Drohnen-Lieferung')} onMouseDown={(e) => e.stopPropagation()} onChange={(e) => setText(e.target.value)} />
        <button type="button" className="btn btn-red mt-1" data-testid="place-send" disabled={!opinion || busy || text.trim().length < 3 || open >= MAX_IDEAS} onClick={() => void tell()}>{t('Idee hier hinterlassen')}</button>
      </div>
      {ideas.length > 0 && <ul className="grid gap-2" data-testid="place-ideas">{ideas.map((i) => (
        <li key={i.id} className="flex items-start gap-3 border-t border-edge pt-2 text-[0.95rem]"><div className="min-w-0 flex-1 wrap-anywhere">
          <p className="label text-[0.86rem] text-gold">{t(i.name)} · {t(STATUS[i.status])}</p><p className="whitespace-pre-wrap">{i.text}</p>{i.reply && <p className="mt-1 border-l-2 border-gold pl-2 whitespace-pre-wrap">{i.reply}</p>}
        </div><button type="button" className="btn" disabled={busy} aria-label={`${t('Löschen')}: ${i.text}`} onClick={() => void send(dropIdea(token, i.id))}>×</button></li>
      ))}</ul>}
    </div>}>
      <p className="mt-1 leading-snug" role="status" data-testid="place-said">{t(said || (!token ? 'Mit einem Profil kannst Du Orte bewerten und Ideen hinterlassen. Ein Nickname reicht.' : at.calm ? 'Hier ist ein Ort der Stille, darum gibt es keine Reaktionen. Eine Idee kannst Du trotzdem hinterlassen.' : 'Wie findest Du diesen Ort? Eine Reaktion je Ort, Du kannst sie jederzeit ändern.'))}</p>
      {all > 0 && !at.calm && <p className="mt-1 text-[0.92rem] text-gold">{t('Reaktionen bisher: {n}', { n: all })}</p>}
    </Card>
  );
}
