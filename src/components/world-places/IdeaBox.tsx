import { locale } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { adminToken } from '@/app/admin';
import { useT } from '@/hooks/useT';
import { answerIdea, deleteIdea, type Idea, type IdeaStatus, type Inbox, MOODS, readInbox } from '@/services/places';
import { DISTRICTS, within } from '@/world/city/life';
import { STATUS, WRONG } from './PlaceCard';

/** Where the admin wants to go, and what they want to read there. */
export interface Visit { x: number; z: number; heading: number; title: string; text: string }
const visitOf = (i: Idea): Visit => ({ x: i.x, z: i.z, heading: i.heading, title: `${i.nick ?? ''} · ${i.name}`, text: i.text });

/** Whether something belongs to a part of the city: to a district that is being brought back to life, to the rest, or anywhere. */
const lies = (part: string, { x, z }: { x: number; z: number }) => { const at = DISTRICTS.find((d) => within(d, x, z) > 0)?.id ?? 'rest'; return part === 'all' || part === at; };
const PARTS = [['all', 'Ganz Berlin'], ...DISTRICTS.map((d) => [d.id, d.name]), ['rest', 'Übriges Berlin']] as const;
const bad = (p: Inbox['places'][number]) => (p.votes.dislike ?? 0) / Math.max(1, p.n);

/** The mailbox of the admin: what players have left in Berlin, and what they think of its places. */
export function IdeaBox({ onVisit }: { onVisit(to: Visit): void }) {
  const t = useT(), token = adminToken(), [box, setBox] = useState<Inbox | null>(null), [said, setSaid] = useState(''), [replies, setReplies] = useState<Record<string, string>>({}), [sure, setSure] = useState(''), [done, setDone] = useState(false), [part, setPart] = useState('all'), [worst, setWorst] = useState(false);
  const load = useCallback(async () => { if (!token) return; const r = await readInbox(token); if (typeof r === 'string') setSaid(WRONG[r]); else { setBox(r); setSaid(''); } }, [token]);
  useEffect(() => { void load(); }, [load]);
  const change = async (what: Promise<unknown>) => { const r = await what; await load(); if (typeof r === 'string') setSaid('Speichern fehlgeschlagen.'); };
  if (!token) return <p className="text-mute">{t('Melde Dich zuerst im Hauptmenü als Admin an.')}</p>;
  const fresh = box?.ideas.filter((i) => i.status === 'new').length ?? 0, shown = box?.ideas.filter((i) => (done || i.status !== 'done') && lies(part, i)) ?? [], rated = box?.places.filter((p) => lies(part, p)) ?? []; if (worst) rated.sort((a, b) => bad(b) - bad(a) || b.n - a.n);
  return (
    <div data-testid="idea-box">
      <div className="flex flex-wrap items-center gap-3">
        <p role="status">{said ? t(said) : box ? t('Neue Ideen: {n} · Insgesamt: {all}', { n: fresh, all: box.ideas.length }) : t('Wird geladen …')}</p>
        <div className="seg"><button type="button" onClick={() => void load()}>{t('Ideen neu laden')}</button><button type="button" aria-pressed={done} onClick={() => setDone(!done)}>{t('Auch erledigte')}</button></div>
      </div>
      {box && <div className="seg mt-2" data-testid="idea-parts">{PARTS.map(([id, name]) => <button key={id} type="button" aria-pressed={part === id} onClick={() => setPart(id)}>{t(name)} · {box.ideas.filter((i) => i.status !== 'done' && lies(id, i)).length} 💡 {box.places.filter((p) => lies(id, p)).reduce((n, p) => n + (p.votes.dislike ?? 0), 0)} 👎</button>)}</div>}
      {shown.map((i) => (
        <div key={i.id} className="mt-3 border-t border-edge pt-3" data-testid="idea">
          <p className="label text-gold">{i.nick} · {t(i.name)} · {new Date(i.at).toLocaleString(locale())}</p>
          <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{i.text}</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button type="button" className="btn btn-red" onClick={() => onVisit(visitOf(i))}>{t('Dorthin teleportieren')}</button>
            <div className="seg">{(Object.keys(STATUS) as IdeaStatus[]).map((s) => <button key={s} type="button" aria-pressed={i.status === s} onClick={() => void change(answerIdea(token, i.id, { status: s }))}>{t(STATUS[s])}</button>)}</div>
            <button type="button" className="btn" onClick={() => { if (sure !== i.id) { setSure(i.id); return; } setSure(''); void change(deleteIdea(token, i.id)); }}>{t(sure === i.id ? 'Wirklich löschen' : 'Löschen')}</button>
          </div>
          <textarea className="mt-2 w-full bg-ink/70 p-2" rows={2} maxLength={500} aria-label={t('Antwort an den Spieler …')} placeholder={t('Antwort an den Spieler …')} value={replies[i.id] ?? i.reply} onChange={(e) => setReplies({ ...replies, [i.id]: e.target.value })} />
          <button type="button" className="btn" onClick={() => void change(answerIdea(token, i.id, { reply: replies[i.id] ?? i.reply }))}>{t('Antwort speichern')}</button>
        </div>
      ))}
      {!!rated.length && <><h3 className="label mt-4">{t('Bewertete Orte')}</h3><div className="seg"><button type="button" aria-pressed={worst} onClick={() => setWorst(!worst)}>{t('Schlecht bewertete zuerst')}</button></div><ul className="mt-1 grid gap-2">{rated.map((p) => (
        <li key={p.place} className="flex flex-wrap items-center gap-3"><button type="button" className="btn" onClick={() => onVisit({ x: p.x, z: p.z, heading: 0, title: p.name, text: MOODS.flatMap(([m, face]) => (p.votes[m] ? [`${face} ${p.votes[m]}`] : [])).join('  ') })}>{t(p.name)}</button><span>{MOODS.map(([m, face]) => (p.votes[m] ? <span key={m} className="mr-3">{face} {p.votes[m]}</span> : null))}</span></li>
      ))}</ul></>}
    </div>
  );
}
