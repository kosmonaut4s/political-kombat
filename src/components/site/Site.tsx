import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { Left } from '@/store/place';
import { ago, answer, setRound, type SiteItem, type SiteTarget, siteImage, type Spot, type Stage, STAGES, stageOf, useSite, type Verdict, VERDICTS, watchSite } from '@/store/site';
import { SiteSigns } from '@/world/view/site/SiteSigns';
import { SiteWorks, type Work } from '@/world/view/SiteWorks';
import type { WorldSession } from '@/world/WorldSession';

// Only for development and only in German: a published build does not contain this file, see router.tsx.

/** The board, asked for every two seconds, and a clock that goes on in between. */
function useBoard() {
  const all = useSite(), [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const end = watchSite(), n = setInterval(tick, 1000); return () => { end(); clearInterval(n); }; }, []);
  return all;
}
const STAGE_IDS = Object.keys(STAGES) as Stage[];
/** The line on top of each tile, in the color of the stage. */
const COLORS: Record<Stage, string> = { open: '#ff5b66', plan: '#a3a7b0', build: '#dba945', wait: '#4fb8ff', test: '#34d399', done: '#ebe4d3' };
const near = (a: { x: number; z: number }, b: { x: number; z: number }, by = 120) => Math.hypot(a.x - b.x, a.z - b.z) < by;
/** Those that can be tried in the game one after the other, what is wanted first before the others. */
const toTry = (items: SiteItem[]) => items.filter((i) => stageOf(i) === 'test' && i.place);

/** What the player says about it. From within Berlin the picture and the place go along, when one stands in front of what one speaks of. */
function Judge({ item, spot, onDone }: { item: SiteItem; spot: Spot | null; onDone?: () => void }) {
  const [words, setWords] = useState(''), [sent, setSent] = useState<'wait' | 'failed' | 'empty' | 'there' | null>(null), box = useRef<HTMLTextAreaElement>(null), stage = stageOf(item), judged = stage === 'test' || stage === 'done', along = spot?.place && item.place && !near(spot.place, item.place) ? null : spot;
  const send = async (v: Verdict | 'FIRST' | 'NOTE') => {
    const text = words.trim(); if (!text && v !== 'APPROVED' && v !== 'FIRST') { setSent('empty'); box.current?.focus(); return; }
    setSent('wait'); const ok = await answer([item.id], v, text, along); setSent(ok ? 'there' : 'failed'); if (ok) { setWords(''); onDone?.(); }
  };
  return (
    <div className="mt-3 border-t border-edge pt-3">
      <textarea ref={box} className="w-full bg-ink/70 p-2" rows={2} maxLength={5000} placeholder={judged ? 'Was soll anders sein?' : 'Kommentar dazu'} aria-label={judged ? 'Was soll anders sein?' : 'Kommentar dazu'} value={words} onChange={(e) => setWords(e.target.value)} />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <div className="seg">
          {judged ? (Object.entries(VERDICTS) as [Verdict, string][]).filter(([v]) => stage === 'test' || v === 'NEEDS FIX').map(([v, name]) => <button key={v} type="button" disabled={sent === 'wait'} data-verdict={v} className={v === 'APPROVED' ? 'bg-emerald-700! text-white!' : ''} onClick={() => void send(v)}>{stage === 'done' ? 'Doch nachbessern' : name}</button>)
            : <><button type="button" disabled={sent === 'wait'} data-verdict="NOTE" onClick={() => void send('NOTE')}>Kommentar senden</button>{!item.first && <button type="button" disabled={sent === 'wait'} data-verdict="FIRST" onClick={() => void send('FIRST')}>Das zuerst machen</button>}</>}
        </div>
        <span role="status" className={sent === 'failed' || sent === 'empty' ? 'text-signal' : 'text-mute'}>{sent === 'wait' ? 'Wird gesendet …' : sent === 'empty' ? 'Schreib oben kurz, was Du meinst, und drück dann noch einmal.' : sent === 'failed' ? 'Nicht angekommen. Bitte noch einmal drücken.' : sent === 'there' ? 'Ist angekommen.' : along ? 'Bild und Stelle gehen mit.' : ''}</span>
      </div>
    </div>
  );
}

/** What was said about it and what was done then, the oldest first. */
function Talk({ item, onGo }: { item: SiteItem; onGo(to: Left): void }) {
  const said = item.talk.filter((s) => s.words || s.reply || s.image || s.verdict === 'FIRST');
  return said.length ? (
    <ul className="mt-3 grid gap-2 border-l-2 border-edge pl-3" aria-label="Verlauf">
      {said.map((s) => <li key={s.at + s.reply}>
        <span className={s.reply ? 'text-emerald-400' : 'text-gold'}><b>{s.reply ? 'Claude' : 'Du'}</b> {ago(s.at)}:</span> {s.reply || s.words || (s.verdict === 'FIRST' ? 'Das zuerst machen.' : 'Ohne Text.')}
        {(s.image || s.place) && <span className="ml-2 inline-flex gap-3">{s.image && <a className="underline" href={siteImage(s.image)} target="_blank" rel="noreferrer">Bild</a>}{s.place && <button type="button" className="underline" onClick={() => onGo(s.place!)}>Zur Stelle</button>}</span>}
      </li>)}
    </ul>
  ) : null;
}

/** All there is to know about one thing, for the list and for the round. */
function About({ item: i, spot, onGo, onDone }: { item: SiteItem; spot: Spot | null; onGo(to: Left): void; onDone?: () => void }) {
  return (
    <>
      {i.test && <p className="mt-2"><b>So testest Du es:</b> {i.test}</p>}
      {i.what && i.what !== i.title && <p className="mt-2">{i.what}</p>}
      {i.images.length > 0 && <div className="scroll mt-3 flex gap-2 overflow-x-auto">{i.images.map((n) => <a key={n} href={siteImage(n)} target="_blank" rel="noreferrer" className="shrink-0"><img src={siteImage(n)} alt={`Bild aus dem Spiel: ${i.title}`} loading="lazy" className="h-44" /></a>)}</div>}
      {i.limits && <p className="mt-2 text-paper/75"><b>Gut zu wissen:</b> {i.limits}</p>}
      <Talk item={i} onGo={onGo} />
      <Judge item={i} spot={spot} onDone={onDone} />
    </>
  );
}

/** One line of the list; a click opens everything about it. */
function Row({ item: i, spot, place, mixed, onGo, onPath }: { item: SiteItem; spot: Spot | null; /** how many come before it in the queue */ place: number; /** several stages are in the list */ mixed: boolean; onGo(to: Left): void; onPath(path: string): void }) {
  const [open, setOpen] = useState(false), stage = stageOf(i), last = i.talk.findLast((s) => s.words)?.words;
  return (
    <section className="sheet mt-2 border-l-4 px-3 py-2 sm:px-4" style={{ borderLeftColor: COLORS[stage] }} data-site={i.id} data-stage={stage}>
      <div className="flex items-start gap-3">
        <button type="button" className="min-h-11 min-w-0 flex-1 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="label block text-[1.05rem] normal-case!">{open ? '▾' : '▸'} {i.title}</span>
          <span className="block text-[0.9rem] text-mute">{i.first && <b className="text-gold">Zuerst · </b>}{mixed && <b style={{ color: COLORS[stage] }}>{STAGES[stage].name} · </b>}{i.area} · {stage === 'wait' ? (place ? `Platz ${place + 1} in der Reihe` : 'Kommt als Nächstes') : ago(i.at)}{stage === 'open' && last && last !== i.title ? ` · „${last.slice(0, 90)}${last.length > 90 ? ' …' : ''}“` : ''}</span>
        </button>
        {(i.place || i.path) && stage !== 'wait' && <button type="button" className="btn shrink-0 px-[1em]! text-[0.95rem]" data-testid="site-go" aria-label={`Hingehen: ${i.title}`} onClick={() => { if (i.place) onGo(i.place); else onPath(i.path); }}>Hingehen</button>}
      </div>
      {open && <About item={i} spot={spot} onGo={onGo} />}
    </section>
  );
}

/** Something found, or an idea: it becomes an entry of its own. */
function Wish({ spot }: { spot: Spot | null }) {
  const [words, setWords] = useState(''), [sent, setSent] = useState<'wait' | 'there' | 'failed' | null>(null);
  const send = async () => { setSent('wait'); const ok = await answer([], 'WISH', words, spot); setSent(ok ? 'there' : 'failed'); if (ok) setWords(''); };
  return (
    <details className="sheet mt-3 px-4 py-3" open={!!spot} data-testid="site-wish">
      <summary className="label cursor-pointer text-[1.05rem]">Fehler gefunden oder neue Idee?</summary>
      <div className="mt-2 flex flex-wrap gap-3">
        {spot?.image && <img src={spot.image} alt="Dieses Bild geht mit" className="h-24" />}
        <textarea className="min-w-60 flex-1 bg-ink/70 p-2" rows={3} maxLength={5000} placeholder="Schreib einfach los." aria-label="Fehler oder Idee" value={words} onChange={(e) => setWords(e.target.value)} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-red" disabled={!words.trim() || sent === 'wait'} onClick={() => void send()}>Abschicken</button>
        <span role="status" className={sent === 'failed' ? 'text-signal' : 'text-mute'}>{sent === 'wait' ? 'Wird gesendet …' : sent === 'there' ? 'Ist angekommen und steht jetzt unter „Offen“.' : sent === 'failed' ? 'Nicht angekommen. Bitte noch einmal drücken.' : spot ? 'Bild, Stelle und Grafikstufe gehen mit.' : 'In Berlin mit J gehen Bild und Stelle von selbst mit.'}</span>
      </div>
    </details>
  );
}

/** Everything about the work on the game: what is open, planned, being built, waiting, to be tried and approved. `onGo` leads to a place in Berlin, `onPath` to a page; `here` when one looks at it from within Berlin. */
export function SiteBoard({ onGo, onPath, here = false }: { onGo(to: Left): void; onPath(path: string): void; here?: boolean }) {
  const { site, errors, round, spot: seen } = useBoard(), [picked, setPicked] = useState<Stage | null>(null), [area, setArea] = useState(''), [find, setFind] = useState(''), [all, setAll] = useState<'ask' | 'wait' | 'failed' | null>(null);
  if (!site) return <p className="text-mute" role="status">Noch kein Stand. Die Tafel sucht alle zwei Sekunden danach.</p>;
  const { now, items, build } = site, spot = here ? seen : null, of = (s: Stage) => items.filter((i) => stageOf(i) === s), stage = picked ?? (of('test').length ? 'test' : 'open'), q = find.trim().toLowerCase();
  const inStage = q ? items.filter((i) => `${i.title} ${i.what} ${i.area} ${i.id}`.toLowerCase().includes(q)) : of(stage), areas = [...new Set(inStage.map((i) => i.area))].sort((a, b) => a.localeCompare(b, 'de')), only = areas.includes(area) ? area : '';
  const shown = inStage.filter((i) => !only || i.area === only).sort((a, b) => Number(b.first) - Number(a.first) || a.turn - b.turn), turns = [...new Set(of('wait').map((i) => i.turn))].sort((a, b) => a - b);
  const left = here ? round.flatMap((id) => toTry(items).find((i) => i.id === id) ?? []) : [], current = left[0], start = toTry(shown);
  const next = () => { const rest = left.slice(1); setRound(rest.map((i) => i.id)); if (rest[0]) onGo(rest[0].place!); };
  const approve = async () => { setAll('wait'); setAll(await answer(shown.map((i) => i.id), 'APPROVED') ? null : 'failed'); };
  return (
    <div data-testid="site-board" className="leading-relaxed">
      {current && <section className="sheet mb-4 border-l-4 border-emerald-400 p-4" data-testid="site-round">
        <p className="label text-emerald-400">Testrunde · noch {left.length}</p>
        <h3 className="title text-2xl">{current.title}</h3>
        <About key={current.id} item={current} spot={spot} onGo={onGo} onDone={next} />
        <div className="mt-3 flex flex-wrap gap-4"><button type="button" className="label underline" data-testid="site-skip" onClick={next}>Überspringen</button><button type="button" className="label underline" onClick={() => setRound([])}>Runde beenden</button></div>
      </section>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" role="group" aria-label="Stand">
        {STAGE_IDS.map((s) => <button key={s} type="button" aria-pressed={!q && stage === s} data-tile={s} onClick={() => { setPicked(s); setFind(''); setArea(''); setAll(null); }} style={{ borderTopColor: COLORS[s] }} className={`border-t-4 px-3 py-2 text-left ${!q && stage === s ? 'bg-paper text-ink!' : 'bg-[#1b1e26]'}`}><span className="title block text-4xl tabular-nums">{of(s).length}</span><span className="label block text-[0.9rem]">{STAGES[s].name}</span></button>)}
      </div>
      {now && <section className="sheet mt-3 border-l-4 border-gold p-4">
        <p className="label text-gold">Hier wird gerade gebaut · {ago(now.at)}</p>
        <h2 className="title text-3xl">{now.title}</h2>
        <p className="mt-1" role="status">{now.step}</p>
        {(now.place || now.path) && <button type="button" className="btn btn-red mt-3" data-testid="site-watch" onClick={() => { if (now.place) onGo(now.place); else onPath(now.path); }}>Hingehen und zuschauen</button>}
        {now.steps.length > 0 && <ol className="mt-3 grid gap-x-6 sm:grid-cols-2">{now.steps.map((s, i) => <li key={s} className={i < now.done ? 'text-emerald-400' : i === now.done ? 'text-gold' : 'text-mute'}>{i < now.done ? '✓' : i === now.done ? '▶' : '○'} {s}</li>)}</ol>}
      </section>}
      <Wish spot={spot} />
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="min-w-60 flex-1">{q ? `${shown.length} gefunden, in allen Feldern gesucht.` : STAGES[stage].says}</p>
        <input type="search" className="min-h-11 w-full bg-ink/70 px-3 sm:w-56" placeholder="Suchen" aria-label="Suchen" value={find} onChange={(e) => setFind(e.target.value)} />
      </div>
      {areas.length > 1 && <div className="seg scroll mt-2 max-w-full overflow-x-auto *:shrink-0 max-sm:flex-nowrap! max-sm:touch-pan-x!" role="group" aria-label="Bereich">{['', ...areas].map((a) => <button key={a} type="button" aria-pressed={only === a} onClick={() => { setArea(a); setAll(null); }}>{a || 'Alle'} ({a ? inStage.filter((i) => i.area === a).length : inStage.length})</button>)}</div>}
      {!q && stage === 'test' && start.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-3"><button type="button" className="btn btn-red" data-testid="site-round-start" onClick={() => { setRound(start.map((i) => i.id)); onGo(start[0].place!); }}>Testrunde starten ({start.length})</button><span className="text-mute">Du springst von Ort zu Ort. J öffnet „Passt“ und „Nachbessern“.</span></div>}
      {shown.map((i) => <Row key={i.id} item={i} spot={spot} place={turns.indexOf(i.turn)} mixed={!!q} onGo={onGo} onPath={onPath} />)}
      {!shown.length && <p className="mt-3 text-mute">{q ? 'Nichts gefunden.' : 'Hier ist gerade nichts.'}</p>}
      {!q && stage === 'test' && shown.length > 1 && <p className="mt-3 flex flex-wrap items-center gap-3">{all === 'ask' ? <><span>Wirklich alle {shown.length} als „Passt“ abnehmen?</span><button type="button" className="label underline" data-testid="site-all-yes" onClick={() => void approve()}>Ja, alle {shown.length}</button><button type="button" className="label underline" onClick={() => setAll(null)}>Nein</button></> : <button type="button" className="label underline" data-testid="site-all" disabled={all === 'wait'} onClick={() => setAll('ask')}>Alle {shown.length} in dieser Liste passen</button>}{all === 'failed' && <span className="text-signal" role="status">Nicht angekommen. Bitte noch einmal drücken.</span>}</p>}
      <details className="sheet mt-4 px-4 py-3">
        <summary className="label cursor-pointer text-[1.05rem]">Technik <span className={errors.length || build.checks.some((c) => !c.ok) ? 'text-signal' : 'text-emerald-400'}>{errors.length ? `· ${errors.length} Fehler` : build.checks.some((c) => !c.ok) ? '· Prüfung rot' : '· alles in Ordnung'}</span></summary>
        <p className="mt-2 tabular-nums">Version {build.version} · Stand {build.commit} · {ago(build.at)}</p>
        {build.checks.map((c) => <p key={c.name}><span className={c.ok ? 'text-emerald-400' : 'text-signal'}>{c.ok ? '✓' : '✗'}</span> {c.name}: {c.result}</p>)}
        <p className={errors.length ? 'text-signal' : 'text-mute'}>{errors.length ? `Fehler seit dem Laden: ${errors.length}. ${errors[0]}` : 'Seit dem Laden dieser Seite kein Fehler.'}</p>
        <details className="mt-2"><summary>Letzte Sicherungspunkte ({build.points.length})</summary><ul className="mt-1">{build.points.map((p) => <li key={p.commit}><span className="text-gold tabular-nums">{p.commit}</span> {p.text} <span className="text-mute">({ago(p.at)})</span></li>)}</ul></details>
        <details className="mt-2"><summary>Zuletzt geänderte Dateien ({build.files.length})</summary><ul className="mt-1 wrap-anywhere">{build.files.map((f) => <li key={f}>{f}</li>)}</ul></details>
      </details>
    </div>
  );
}

/** What one sees right now, without the buttons over it, and where that is. The city has the largest canvas, and it lies behind the page. The city has just been drawn when this is called from within a new picture: a moment later its canvas is empty. */
function look(world: WorldSession): Spot {
  const { x, z, heading } = world.mover, { quality, fps } = world.stats(), [src] = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height), c = document.createElement('canvas'), street = document.querySelector('[data-testid=world-where]')?.textContent ?? '';
  if (src) { c.width = Math.min(1280, src.width); c.height = Math.round((src.height * c.width) / src.width); c.getContext('2d')?.drawImage(src, 0, 0, c.width, c.height); }
  return { place: { x, z, heading }, about: `${street ? `${street} · ` : ''}Grafik ${quality} · ${Math.round(fps)} Bilder/s · ${innerWidth}×${innerHeight} · Stand ${useSite.getState().site?.build.commit ?? '?'}`, image: src ? c.toDataURL('image/jpeg', 0.82) : '' };
}

/** In Berlin: what is to be tried in this round, or else what is being built right now. With J one stands in front of it or says what one thinks. The place stays when the page loads anew by itself. */
export function SiteChip({ world, onGo, onOpen }: { world: WorldSession; onGo(to: Left): void; onOpen(): void }) {
  const { site, errors, round } = useBoard(), now = site?.now, tries = site && round.length ? round.flatMap((id) => toTry(site.items).find((i) => i.id === id) ?? []) : [], test = tries[0], to = test ? test.place : now?.place;
  const open = useCallback(() => { requestAnimationFrame(() => { useSite.setState({ spot: look(world) }); onOpen(); }); }, [world, onOpen]), testing = !!test;
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code !== 'KeyJ' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || (e.target as Element).closest?.('input, select, textarea') || document.querySelector('[data-modal]')) return; e.preventDefault(); if (to && !testing && !e.shiftKey) onGo(to); else open(); };
    addEventListener('keydown', down); return () => removeEventListener('keydown', down);
  }, [to, testing, onGo, open]);
  if (!site) return null;
  const there = to && near(to, world.mover, 60);
  return (
    <div className={`pointer-events-auto max-w-[min(26rem,60vw)] border-l-4 bg-ink/80 px-3 py-2 text-[0.95rem] leading-snug ${test ? 'border-emerald-400' : 'border-gold'}`} data-testid="site-chip">
      {test ? <><p className="label text-emerald-400">Test · noch {tries.length} · {test.title}</p>{test.test && <p className="line-clamp-4 low:line-clamp-2">{test.test}</p>}</>
        : <p className="label text-gold">🏗️ {now ? now.title : 'Baustelle'}{now?.steps.length ? ` · ${Math.min(now.done + 1, now.steps.length)}/${now.steps.length}` : ''}</p>}
      {!test && now && <p role="status">{now.step} <span className="text-mute">{ago(now.at)}</span></p>}
      {errors.length > 0 && <p className="text-signal">Fehler: {errors.length}</p>}
      <div className="mt-1 flex flex-wrap gap-2">
        {to && !there && <button type="button" className="label underline" data-testid="site-chip-go" onClick={() => onGo(to)}>{!test && <kbd className="key">J</kbd>} Hingehen</button>}
        {there && !test && <span className="text-emerald-400">Du stehst davor.</span>}
        <button type="button" className="label underline" data-testid="site-chip-open" onClick={open}>{test ? <><kbd className="key">J</kbd> Bewerten</> : 'Alles ansehen'}</button>
        {test && <button type="button" className="label underline" onClick={() => { const rest = tries.slice(1); setRound(rest.map((i) => i.id)); if (rest[0]) onGo(rest[0].place!); }}>Überspringen</button>}
      </div>
    </div>
  );
}

/** The building sites in the city itself: one where something is being built right now, and one for everything else that is still in the making. */
export function SitePlaces({ world, hidden }: { world: WorldSession; hidden: boolean }) {
  const { site } = useBoard(), sites = useRef<SiteWorks[]>([]), signs = useRef<SiteSigns | null>(null), making = [...(site?.items ?? []).filter((i) => i.state === 'IN DEVELOPMENT' || i.state === 'NEEDS FIX'), ...(site?.now ? [site.now] : [])], kinds = [...new Set(making.flatMap((i) => i.target ?? []))].join(), all: { place: Left & { whole: boolean }; work: Work }[] = [];
  if (site?.now?.place) all.push({ place: { ...site.now.place, whole: !site.now.target }, work: { title: site.now.title, step: site.now.step, done: site.now.done, of: site.now.steps.length } });
  for (const { place, title, ...i } of making) if (place && 'what' in i && !all.some((o) => Math.hypot(o.place.x - place.x, o.place.z - place.z) < 25)) all.push({ place: { ...place, whole: !i.target }, work: { title, step: i.what, done: 0, of: 0 } });
  const where = JSON.stringify(all.map((o) => o.place)), says = JSON.stringify(all.map((o) => o.work));
  useEffect(() => {
    const made = sites.current = world.view.shared ? (JSON.parse(where) as (Left & { whole: boolean })[]).map((p) => new SiteWorks(world.ground, p, world.view.shared!)) : []; for (const s of made) { world.view.world.add(s.group); world.extras.push(s); }
    return () => { for (const s of made) { world.extras.splice(world.extras.indexOf(s), 1); s.dispose(); } sites.current = []; };
  }, [world, where]);
  useEffect(() => { (JSON.parse(says) as Work[]).forEach((w, i) => sites.current[i]?.tell(w)); }, [says, world, where]);
  useEffect(() => {
    const s = signs.current = new SiteSigns(world.view, world.ground); world.view.world.add(s.group); world.extras.push(s);
    return () => { world.extras.splice(world.extras.indexOf(s), 1); s.dispose(); signs.current = null; };
  }, [world]);
  useEffect(() => { if (signs.current) signs.current.want = kinds ? kinds.split(',') as SiteTarget[] : []; }, [kinds, world]);
  useEffect(() => { for (const s of [...sites.current, signs.current]) if (s) s.hidden = hidden; }, [hidden, where, world]);
  return null;
}
