import { useEffect, useReducer, useRef, useState } from 'react';
import { sendFeedback } from '@/services/feedback';
import type { Left } from '@/store/place';
import { ago, type SiteItem, type SiteTarget, siteImage, STATES, useSite, type Verdict, VERDICTS, watchSite } from '@/store/site';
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
const COLORS: Partial<Record<SiteItem['state'], string>> = { VERIFIED: 'text-emerald-400', TESTED: 'text-emerald-400', 'IN DEVELOPMENT': 'text-gold', 'NEEDS FIX': 'text-signal', BLOCKED: 'text-signal' };

/** What the player says about it. It goes to the mailbox of the admin like every other feedback, with the errors this page has seen. */
function Judge({ item, errors }: { item: SiteItem; errors: string[] }) {
  const [words, setWords] = useState(''), [sent, setSent] = useState<Verdict | 'wait' | 'failed' | 'empty' | null>(null), said = sent && sent !== 'wait' && sent !== 'failed' && sent !== 'empty' ? sent : item.verdict, box = useRef<HTMLTextAreaElement>(null);
  const send = async (v: Verdict) => {
    const text = words.trim(); if (!text && v !== 'APPROVED') { setSent('empty'); box.current?.focus(); return; }
    // the server keeps 1000 letters of each message, so a long one goes there in pieces
    setSent('wait'); const parts = text.match(/[\s\S]{1,850}/g) ?? ['']; let ok = true;
    for (const [i, p] of parts.entries()) ok &&= await sendFeedback(v === 'APPROVED' ? 'add' : 'bug', `[Baustelle ${item.id}] ${v}: ${parts.length > 1 ? `(${i + 1}/${parts.length}) ` : ''}${p}${errors.length && v !== 'APPROVED' && i === parts.length - 1 ? `\nFehler: ${errors.slice(0, 3).join(' | ')}` : ''}`, 'de');
    setSent(ok ? v : 'failed');
  };
  return (
    <div className="mt-3 border-t border-edge pt-3">
      <textarea ref={box} className="w-full bg-ink/70 p-2" rows={3} maxLength={5000} placeholder="Was soll anders sein?" aria-label="Was soll anders sein?" value={words} onChange={(e) => setWords(e.target.value)} />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <div className="seg">{(Object.entries(VERDICTS) as [Verdict, string][]).map(([v, name]) => <button key={v} type="button" aria-pressed={said === v} disabled={sent === 'wait'} data-verdict={v} onClick={() => void send(v)}>{name}</button>)}</div>
        <span role="status" className={sent === 'failed' || sent === 'empty' ? 'text-signal' : 'text-mute'}>{sent === 'wait' ? 'Wird gesendet …' : sent === 'empty' ? 'Schreib oben kurz, was anders sein soll, und drück dann noch einmal.' : sent === 'failed' ? 'Nicht angekommen. Läuft der Spiel-Server?' : sent ? 'Ist angekommen.' : item.words ? `Du hast geschrieben: ${item.words}` : ''}</span>
      </div>
    </div>
  );
}

/** Everything about the work on the game: what is being built, what was changed and how it can be tried. `onGo` leads to a place in Berlin, `onPath` to a page. */
export function SiteBoard({ onGo, onPath }: { onGo(to: Left): void; onPath(path: string): void }) {
  const { site, errors } = useBoard(), [only, setOnly] = useState<SiteItem['state'] | ''>('');
  if (!site) return <p className="text-mute" role="status">Noch kein Stand. Die Tafel sucht alle zwei Sekunden danach.</p>;
  const { now, items, build } = site, states = [...new Set(items.map((i) => i.state))];
  return (
    <div data-testid="site-board" className="leading-relaxed">
      {now && <section className="sheet border-l-4 border-gold p-5">
        <p className="label text-gold">Hier wird gerade gebaut · {ago(now.at)}</p>
        <h2 className="title text-3xl">{now.title}</h2>
        <p className="mt-1" role="status">{now.step}</p>
        {(now.place || now.path) && <button type="button" className="btn btn-red mt-3" data-testid="site-watch" onClick={() => { if (now.place) onGo(now.place); else onPath(now.path); }}>Hingehen und zuschauen</button>}
        {now.steps.length > 0 && <ol className="mt-3 grid gap-x-6 sm:grid-cols-2">{now.steps.map((s, i) => <li key={s} className={i < now.done ? 'text-emerald-400' : i === now.done ? 'text-gold' : 'text-mute'}>{i < now.done ? '✓' : i === now.done ? '▶' : '○'} {s}</li>)}</ol>}
      </section>}
      {states.length > 1 && <div className="seg mt-4" role="group" aria-label="Stand">{(['', ...states] as const).map((s) => <button key={s} type="button" aria-pressed={only === s} onClick={() => setOnly(s)}>{s ? STATES[s] : 'Alle'} ({s ? items.filter((i) => i.state === s).length : items.length})</button>)}</div>}
      {items.filter((i) => !only || i.state === only).map((i) => (
        <section key={i.id} className="sheet mt-4 p-5" data-site={i.id}>
          <p className={`label ${COLORS[i.state] ?? 'text-mute'}`}>{STATES[i.state]} · {ago(i.at)}</p>
          <h3 className="title text-2xl">{i.title}</h3>
          <p className="mt-1">{i.what}</p>
          {i.images.length > 0 && <div className="scroll mt-3 flex gap-2 overflow-x-auto">{i.images.map((n) => <a key={n} href={siteImage(n)} target="_blank" rel="noreferrer" className="shrink-0"><img src={siteImage(n)} alt={`Bild aus dem Spiel: ${i.title}`} loading="lazy" className="h-44" /></a>)}</div>}
          {i.test && <p className="mt-3"><b>So testest Du es:</b> {i.test}</p>}
          {i.limits && <p className="mt-1 text-paper/75"><b>Noch offen:</b> {i.limits}</p>}
          {(i.place || i.path) && <button type="button" className="btn btn-red mt-3" data-testid="site-go" onClick={() => { if (i.place) onGo(i.place); else onPath(i.path); }}>Im Spiel ansehen</button>}
          {i.state !== 'PLANNED' && <Judge item={i} errors={errors} />}
        </section>
      ))}
      <section className="sheet mt-4 p-5">
        <h3 className="title text-2xl">Technik</h3>
        <p className="mt-1 tabular-nums">Version {build.version} · Stand {build.commit} · {ago(build.at)}</p>
        {build.checks.map((c) => <p key={c.name}><span className={c.ok ? 'text-emerald-400' : 'text-signal'}>{c.ok ? '✓' : '✗'}</span> {c.name}: {c.result}</p>)}
        <p className={errors.length ? 'text-signal' : 'text-mute'}>{errors.length ? `Fehler seit dem Laden: ${errors.length}. ${errors[0]}` : 'Seit dem Laden dieser Seite kein Fehler.'}</p>
        <details className="mt-2"><summary>Letzte Sicherungspunkte ({build.points.length})</summary><ul className="mt-1">{build.points.map((p) => <li key={p.commit}><span className="text-gold tabular-nums">{p.commit}</span> {p.text} <span className="text-mute">({ago(p.at)})</span></li>)}</ul></details>
        <details className="mt-2"><summary>Zuletzt geänderte Dateien ({build.files.length})</summary><ul className="mt-1 wrap-anywhere">{build.files.map((f) => <li key={f}>{f}</li>)}</ul></details>
      </section>
    </div>
  );
}

/** In Berlin: what is being built right now, and with J or a click one stands in front of it. The place stays when the page loads anew by itself. */
export function SiteChip({ here, onGo, onOpen }: { here(): { x: number; z: number }; onGo(to: Left): void; onOpen(): void }) {
  const { site, errors } = useBoard(), now = site?.now, to = now?.place;
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code !== 'KeyJ' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || (e.target as Element).closest?.('input, select, textarea') || document.querySelector('[data-modal]')) return; e.preventDefault(); if (to && !e.shiftKey) onGo(to); else onOpen(); };
    addEventListener('keydown', down); return () => removeEventListener('keydown', down);
  }, [to, onGo, onOpen]);
  if (!site) return null;
  const at = here(), near = to && Math.hypot(to.x - at.x, to.z - at.z) < 60;
  return (
    <div className="pointer-events-auto max-w-[min(26rem,60vw)] border-l-4 border-gold bg-ink/80 px-3 py-2 text-[0.95rem] leading-snug" data-testid="site-chip">
      <p className="label text-gold">🏗️ {now ? now.title : 'Baustelle'}{now?.steps.length ? ` · ${Math.min(now.done + 1, now.steps.length)}/${now.steps.length}` : ''}</p>
      {now && <p role="status">{now.step} <span className="text-mute">{ago(now.at)}</span></p>}
      {errors.length > 0 && <p className="text-signal">Fehler: {errors.length}</p>}
      <div className="mt-1 flex flex-wrap gap-2">{to && !near && <button type="button" className="label underline" data-testid="site-chip-go" onClick={() => onGo(to)}><kbd className="key">J</kbd> Hingehen</button>}{near && <span className="text-emerald-400">Du stehst davor.</span>}<button type="button" className="label underline" data-testid="site-chip-open" onClick={onOpen}>Alles ansehen</button></div>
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
