import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '@/hooks/useT';
import { seconds } from '@/i18n';
import { type Mission, type MissionType, type Reply, wrong } from '@/services/economy';
import { loadMissions, NEW_DRAFT, read, send, useEconomy } from '@/store/economy';
import { dutyOf, goalOf } from '@/world/guide/duties';
import { type City, day, type Desk, ReportForm, SMALL, Stars } from './desk';
import { MissionForm } from './MissionForm';
import { KINDS } from './missionKinds';

const STATES: Readonly<Record<string, string>> = { DRAFT: 'Entwurf', PUBLISHED: 'Offen', ACCEPTED: 'Angenommen', IN_PROGRESS: 'Unterwegs', COMPLETED: 'Erledigt', REWARDED: 'Bezahlt', CANCELLED: 'Abgebrochen', EXPIRED: 'Abgelaufen' };
/** Missions that have been rated since the page was opened: the server does not say so, only refuses the second time. */
const rated = new Set<string>();

function MissionCard({ m, city, desk, children }: { m: Mission; city?: City; desk: Desk; children?: ReactNode }) {
  const t = useT(), [report, setReport] = useState(false), here = city?.here(), goal = here && goalOf(dutyOf(m), here.x, here.z), { part } = m;
  return (
    <li className="border border-edge bg-ink/40 p-3" data-testid="mission" data-mission={m.id} data-state={part?.state ?? m.state}>
      <p className="label text-[0.82rem] text-mute"><span className="text-gold">{t(KINDS[m.type].name)}</span> · {t(STATES[part && !m.mine ? part.state : m.state] ?? m.state)}{!m.mine && <> · {t('von {name}', { name: m.by ?? '?' })} · <Stars of={m.reputation} /></>}</p>
      <p className="text-[1.08rem] leading-tight font-semibold wrap-anywhere">{m.title}</p>
      {m.text && <p className="mt-1 text-[0.95rem] whitespace-pre-wrap wrap-anywhere">{m.text}</p>}
      <p className="mt-1 text-[0.9rem]"><b className="text-gold">{t('{n} Credits', { n: m.reward })}</b> · {t('{n} von {all} Plätzen frei', { n: m.left, all: m.slots })} · {t('{n} Minuten Zeit', { n: m.minutes })}{m.seconds ? ` · ${t('Strecke in {n} s', { n: m.seconds })}` : ''}{m.wins ? ` · ${t('Siege: {n}', { n: m.wins })}` : ''}{m.winners ? ` · ${t('Bezahlte Plätze: {n}', { n: m.winners })}` : ''}{m.state === 'PUBLISHED' ? ` · ${t('bis {until}', { until: day(m.until) })}` : ''}{goal && here ? ` · ${t('{n} m entfernt', { n: Math.round(Math.hypot(goal.x - here.x, goal.z - here.z)) })}` : ''}</p>
      {part && !m.mine && <p className="mt-1 text-[0.9rem] text-gold" data-testid="mission-seen">{t('Orte: {n} von {all}', { n: part.seen.filter(Boolean).length, all: part.seen.length })}{part.time !== null && ` · ${seconds((part.time / 1000).toFixed(1))}`}{['ACCEPTED', 'IN_PROGRESS'].includes(part.state) && ` · ${t('bis {until}', { until: day(part.until) })}`}</p>}
      {m.note && <p className="mt-1 text-[0.9rem] text-signal">{t('Vom Admin entfernt. Die Credits sind zurück.')}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">{children}{!m.mine && m.state !== 'DRAFT' && <button type="button" className={SMALL} aria-label={`${t('Melden')}: ${m.title}`} onClick={() => setReport(!report)}>{t('Melden')}</button>}</div>
      {report && <div className="mt-2"><ReportForm what={{ what: 'mission', id: m.id }} desk={desk} onDone={() => setReport(false)} /></div>}
    </li>
  );
}
function Rate({ m, desk, onDone }: { m: Mission; desk: Desk; onDone(): void }) {
  const t = useT();
  const go = async (stars: number) => { await desk.run(async () => { const r = await send('/missions/rate', { id: m.id, stars }); if (r.ok || r.error === 'again') rated.add(m.id); return r; }, 'Danke für die Bewertung.'); onDone(); };
  return <span className="flex items-center gap-1" role="group" aria-label={t('Auftrag bewerten')}><span className="label text-[0.9rem]">{t('Wie war es?')}</span>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className="icon-btn text-gold" data-testid={`rate-${n}`} aria-label={t('{n} von 5 Sternen', { n })} onClick={() => void go(n)}>★</button>)}</span>;
}

export function MissionsTab({ desk, city }: { desk: Desk; city?: City }) {
  const t = useT(), { doing, made, draft } = useEconomy(), { say } = desk, [view, setView] = useState<'open' | 'doing' | 'made'>('open'), [type, setType] = useState<MissionType | ''>('');
  const [list, setList] = useState<Mission[] | null>(null), [next, setNext] = useState<number | null>(null), [, look] = useState(0), asked = useRef(0);
  const load = useCallback(async (page = 0) => {
    const n = ++asked.current, r = await read<{ missions: Mission[]; next: number | null }>(`/missions?${type ? `type=${type}&` : ''}page=${page}`);
    if (n !== asked.current) return;
    if (!r.ok) { say(wrong(r)); setList((l) => l ?? []); return; }
    setList((l) => (page && l ? [...l, ...r.value.missions.filter((e) => !l.some((x) => x.id === e.id))] : r.value.missions)); setNext(r.value.next);
  }, [type, say]);
  useEffect(() => { if (view === 'open') void load(); }, [load, view]);
  useEffect(() => { void loadMissions(); }, [view]);
  const act = async (path: string, body: Record<string, unknown>, good: string, then?: 'doing') => { const r = await desk.run(() => send(path, body) as Promise<Reply<object>>, good); await Promise.all([loadMissions(), load()]); if (r && then) setView(then); };
  if (draft) return <MissionForm draft={draft} desk={desk} city={city} onDone={() => { setView('made'); void loadMissions(); }} />;
  const on = (m: Mission) => ['ACCEPTED', 'IN_PROGRESS'].includes(m.part?.state ?? ''), grid = 'mt-3 grid gap-2 lg:grid-cols-2', none = (text: string) => <li className="py-3 text-mute">{t(text)}</li>;
  return (
    <div data-testid="office-missions">
      <div className="flex flex-wrap items-center gap-2">
        <div className="seg" role="tablist" aria-label={t('Aufträge')}>{([['open', 'Offene'], ['doing', 'Angenommene'], ['made', 'Von mir']] as const).map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={view === id} aria-pressed={view === id} data-testid={`missions-${id}`} onClick={() => setView(id)}>{t(name)}</button>)}</div>
        <button type="button" className={`${SMALL} btn-red`} data-testid="mission-new" onClick={() => { say(''); useEconomy.setState({ draft: NEW_DRAFT }); }}>{t('Neuer Auftrag')}</button>
      </div>
      {view === 'open' && <>
        <div className="seg mt-2" role="group" aria-label={t('Art')}>{(['', ...Object.keys(KINDS)] as (MissionType | '')[]).map((k) => <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)}>{t(k ? KINDS[k].name : 'Alle Arten')}</button>)}</div>
        <ul className={grid}>{list === null ? none('Wird geladen …') : !list.length && none('Keine offenen Aufträge. Schreib selbst einen aus.')}
          {list?.map((m) => <MissionCard key={m.id} m={m} city={city} desk={desk}>{!city ? <span className="text-[0.92rem] text-mute">{t('Annehmen kannst Du in Berlin.')}</span> : !on(m) && <button type="button" className={`${SMALL} btn-red`} data-testid="mission-accept" onClick={() => void act('/missions/accept', { id: m.id }, 'Angenommen. Die Lichtsäulen zeigen Dir den Weg.', 'doing')}>{t('Annehmen')}</button>}</MissionCard>)}</ul>
        {next !== null && <button type="button" className={`${SMALL} mt-2`} onClick={() => void load(next)}>{t('Mehr zeigen')}</button>}
      </>}
      {view === 'doing' && <ul className={grid}>{!doing.length && none('Du hast noch keinen Auftrag angenommen.')}
        {doing.map((m) => { const p = m.part!, over = p.state === 'REWARDED' || p.denied || (m.type === 'contest' && p.state === 'COMPLETED' && m.state !== 'PUBLISHED'); return (
          <MissionCard key={m.id} m={m} city={city} desk={desk}>
            {m.type === 'fight' && p.state === 'IN_PROGRESS' && !!p.seen[0] && <button type="button" className={`${SMALL} btn-red`} data-testid="mission-claim" onClick={() => void act('/missions/claim', { id: m.id }, 'Gemeldet. Der Auftraggeber hat einen Tag Zeit zum Widersprechen.')}>{t('Ich habe gewonnen')}</button>}
            {p.denied && <span className="text-signal">{t('Der Auftraggeber sagt: nicht gewonnen.')}</span>}
            {on(m) && <button type="button" className={SMALL} onClick={() => void act('/missions/leave', { id: m.id }, 'Aufgegeben. Rücktritte sind hier nichts Besonderes.')}>{t('Aufgeben')}</button>}
            {over && m.by && !rated.has(m.id) && <Rate m={m} desk={desk} onDone={() => look((n) => n + 1)} />}
          </MissionCard>
        ); })}</ul>}
      {view === 'made' && <ul className={grid}>{!made.length && none('Du hast noch keinen Auftrag ausgeschrieben.')}
        {made.map((m) => (
          <MissionCard key={m.id} m={m} city={city} desk={desk}>
            {m.state === 'DRAFT' && <><button type="button" className={`${SMALL} btn-red`} onClick={() => useEconomy.setState({ draft: { ...NEW_DRAFT, id: m.id, type: m.type, title: m.title, text: m.text, points: m.points ?? [], slots: m.slots, reward: m.reward, minutes: m.minutes, days: m.days, seconds: m.seconds ?? NEW_DRAFT.seconds, wins: m.wins ?? 1, winners: m.winners ?? 1 } })}>{t('Bearbeiten')}</button><button type="button" className={SMALL} onClick={() => void act('/missions/cancel', { id: m.id }, 'Verworfen.')}>{t('Verwerfen')}</button></>}
            {m.state === 'PUBLISHED' && <button type="button" className={SMALL} onClick={() => void act('/missions/cancel', { id: m.id }, 'Beendet. Was niemand mehr verdienen kann, ist zurück auf Deinem Konto.')}>{t('Beenden')}</button>}
            {!!m.people?.length && <ul className="w-full text-[0.92rem]">{m.people.map((p) => (
              <li key={p.nick} className="flex flex-wrap items-center gap-2 border-t border-edge py-1.5"><span className="min-w-0 flex-1 wrap-anywhere">{p.nick} · {t(STATES[p.state] ?? p.state)}{p.time !== null && ` · ${seconds((p.time / 1000).toFixed(1))}`}</span>
                {m.type === 'fight' && p.state === 'COMPLETED' && <><button type="button" className={`${SMALL} btn-red`} data-testid="decide-yes" onClick={() => void act('/missions/decide', { id: m.id, nick: p.nick, ok: true }, 'Anerkannt und bezahlt.')}>{t('Stimmt, bezahlen')}</button><button type="button" className={SMALL} onClick={() => void act('/missions/decide', { id: m.id, nick: p.nick, ok: false }, 'Abgelehnt.')}>{t('Stimmt nicht')}</button></>}</li>
            ))}</ul>}
          </MissionCard>
        ))}</ul>}
    </div>
  );
}
