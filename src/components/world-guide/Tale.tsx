import { type RefObject, useEffect, useRef, useState } from 'react';
import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { Card } from '@/components/world-fight/Card';
import { audio } from '@/game/audio/AudioManager';
import { useT } from '@/hooks/useT';
import { tr } from '@/i18n';
import { claim } from '@/store/economy';
import { useGuide } from '@/store/guide';
import { useSettings } from '@/store/settings';
import type { CityScene } from '@/world/cinema/CityFilm';
import { BURST_SPOT, BURSTS, LIGHT, LIGHT_SPOT, MEET, MEET_SPOT } from '@/world/cinema/tale';
import type { Spot } from '@/world/fight/spot';
import { CHAPTERS, CLUES, END, LAST, type Line, SMALL_TALK, TALE, TALKERS, type Who } from '@/world/guide/tale';
import { Tale } from '@/world/view/Tale';
import type { WorldSession } from '@/world/WorldSession';
import { useNow } from './EnergyChip';

/** What the card shows: a talk line by line, or one sheet of paper with a title. `ends`: the buttons under the last line, otherwise there is one that goes on. */
export interface Told { lines: readonly Line[]; title?: string; ends?: readonly { id: string; name: string; use(): void }[]; then?(): void }
interface Host { play(scene: CityScene, spot: Spot, then: (seen: boolean) => void, rival?: string, calm?: boolean): void; tell(told: Told | null): void; note(text: string | null): void; covered: RefObject<boolean> }
/** Metres a second with which she throws somebody, and up. */
const THROWN = 7, UP = 4.5;

/** The story of the light in a city that has one: it goes on from where this player is. What can be done at a place comes from `near` of what this gives back. */
export function useTale(world: WorldSession | null, host: Host): { tale: Tale | null; use(id: NonNullable<ReturnType<Tale['near']>>['id']): void; to(n: number): void } {
  const [tale, setTale] = useState<Tale | null>(null), does = useRef(host), talked = useRef(0); useEffect(() => { does.current = host; });
  const { tell } = host;
  /** Another chapter: from here on it counts as begun, whatever happens to the page. */
  const to = (n: number, now = tale) => { useGuide.getState().mark({ tale: n }); now?.go(n); if (CHAPTERS[n]?.tip) does.current.note(CHAPTERS[n].tip); };
  const film = (name: 'meet' | 'burst' | 'light', scene: CityScene, spot: Spot, then: () => void) => {
    let on = false; const stage = (at: Spot | null) => { const p = world?.view.people; if (p) p.stage = at; }; does.current.covered.current = true; does.current.note(null);
    does.current.play({ ...scene, live: (s) => { if (!on) { on = true; tale?.stage(name, spot); stage(spot); } tale?.act(s); } }, spot, () => { tale?.stage(null); stage(null); then(); }, undefined, true);
  };
  const talk = (n: number, now = tale) => { does.current.covered.current = true; does.current.note(null); tell({ lines: CHAPTERS[n].talk, then: () => to(n, now) }); };
  const end = () => {
    to(LAST); audio.play('combo');
    void claim('tale', true, 'licht').then(({ n, why }) => does.current.note(`${tr('Berlin läuft allein. Und Du warst dabei.')} ${why ? tr(why) : tr('+{n} Credits', { n })}`));
  };
  const walk = (on: boolean) => { tale?.walk(on); tell(null); };
  const use: ReturnType<typeof useTale>['use'] = (id) => {
    if (!tale) return;
    if (id === 'start') film('meet', MEET, MEET_SPOT, () => talk(1));
    else if (id === 'cabinet') film('burst', BURSTS, BURST_SPOT, () => to(2));
    else if (id === 'switch') film('light', LIGHT, LIGHT_SPOT, () => tell({ lines: END, ends: [{ id: 'along', name: 'Komm mit!', use: () => { end(); walk(true); } }, { id: 'home', name: 'Geh ruhig nach Hause', use: () => { end(); walk(false); } }] }));
    else if (id === 'talk') tell({ lines: [{ who: 'lantern', text: SMALL_TALK[talked.current++ % SMALL_TALK.length] }], ...(tale.chapter === LAST && { ends: tale.along ? [{ id: 'stay', name: 'Weitergehen', use: () => tell(null) }, { id: 'home', name: 'Geh ruhig nach Hause', use: () => walk(false) }] : [{ id: 'along', name: 'Komm mit!', use: () => walk(true) }, { id: 'stay', name: 'Bis später', use: () => tell(null) }] }) });
    else { const c = CLUES.find((e) => e.id === id)!; audio.play('uiConfirm'); tell({ title: c.title, lines: [{ who: 'fuse', text: c.text }] }); }
  };
  useEffect(() => {
    const shared = world?.view.shared; if (!world || !shared) return;
    const t: Tale = new Tale(world.view.world, shared, world.ground, useGuide.getState().tale, {
      me: () => { const { x, y, z, heading } = world.mover; return { x, y, z, heading, foot: !world.seated && !world.aboard && !world.coming && !world.cheats.fly }; },
      held: () => does.current.covered.current || !!world.brawl?.active,
      throws: (dx, dz) => { Object.assign(world.mover, { vx: dx * THROWN, vz: dz * THROWN, vy: UP, grounded: false }); audio.play('ooh'); if (useSettings.getState().controls.vibration) navigator.vibrate?.(120); },
      clear: (x, z, r) => world.view.people?.crowd.panic(x, z, r), note: (text) => does.current.note(text),
    });
    t.onWon = () => talk(t.chapter + 1, t); world.extras.push(t); setTale(t);
    return () => { const i = world.extras.indexOf(t); if (i >= 0) world.extras.splice(i, 1); t.dispose(); setTale(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one for each city; everything else is asked for through refs
  }, [world]);
  return { tale, use, to };
}

const EYES = '#241a10';
/** The two of the story, drawn for a card. */
function Face({ who }: { who: Who }) {
  return <svg viewBox="0 0 100 110" className="h-[clamp(5rem,26vh,9rem)] w-[clamp(4.4rem,min(23vh,24vw),8.4rem)] shrink-0" aria-hidden="true">
    <defs><radialGradient id="tale-glow"><stop offset="0" stopColor={who === 'lantern' ? '#ffb347' : '#ff8a3c'} stopOpacity=".75" /><stop offset="1" stopColor="#ffb347" stopOpacity="0" /></radialGradient><linearGradient id="tale-glass" x2="0" y2="1"><stop stopColor="#fff1c4" /><stop offset="1" stopColor="#ffb13d" /></linearGradient><linearGradient id="tale-clay" x2="1"><stop stopColor="#fffaf0" /><stop offset="1" stopColor="#cfc3ab" /></linearGradient></defs>
    <rect width="100" height="110" fill="#11141b" /><circle cx="50" cy="56" r="52" fill="url(#tale-glow)" />
    {who === 'lantern' ? <><path d="M46 88h8v22h-8z" fill="#2f4a3f" /><path d="M28 34h44l-8 52H36z" fill="url(#tale-glass)" stroke="#2f4a3f" strokeWidth="4" strokeLinejoin="round" /><path d="M20 36 50 10l30 26z" fill="#2f4a3f" /><circle cx="50" cy="9" r="5" fill="#2f4a3f" /><path d="M30 92q20 9 40 0l3 9q-23 9-46 0z" fill="#c8202f" /></>
      : <><path d="M28 40h44v44q0 14-22 14T28 84z" fill="url(#tale-clay)" /><path d="M32 96h36v5H32zm3 8h30v5H35z" fill="#c9743a" /><path d="M24 42q0-26 26-26t26 26z" fill="#f2b632" /><path d="M18 40h64v6H18z" fill="#d99a1e" /><path d="M46 16h8v24h-8z" fill="#ffd76a" /></>}
    {[39, 61].map((x) => <g key={x}><ellipse cx={x} cy="59" rx="7" ry="8" fill="#fff" /><circle className="tale-eye" cx={x + 1} cy="60" r="3.6" fill={EYES} /></g>)}
    <path d={who === 'lantern' ? 'M40 74q10 8 20 0' : 'M41 78q9-5 18 0'} fill="none" stroke={EYES} strokeWidth="3" strokeLinecap="round" />
  </svg>;
}
/** A sheet of paper that she has lost. */
const Paper = () => <div className="grid h-[clamp(5rem,26vh,9rem)] w-[clamp(4rem,min(20vh,22vw),7rem)] shrink-0 -rotate-3 content-start gap-[7%] bg-[#f6f1e4] p-[0.6rem] shadow-[0_0_30px_#ffb35a88]" aria-hidden="true">{[80, 100, 92, 100, 60].map((w, i) => <i key={i} className="block h-1.5 bg-[#1d2a4a]/60" style={{ width: `${w}%` }} />)}<b className="label mt-1 w-max -rotate-6 border-2 border-[#c4142b] px-1 text-[0.7rem] text-[#c4142b]">1885</b></div>;

/** What the two say, one line after the other. Escape or B goes to its end. */
export function TaleCard({ told: { lines, title, ends, then }, onClose }: { told: Told; onClose(): void }) {
  const t = useT(), keys = useDevice((s) => s.device !== 'touch'), [i, setI] = useState(0), { who, text } = lines[i], last = i === lines.length - 1;
  const done = () => { onClose(); then?.(); }, choose = last && ends;
  return (
    <Card id="tale-card" face={title ? <Paper /> : <Face who={who} />} title={title ?? TALKERS[who]} onBack={ends ? (last ? ends.find((e) => e.id === 'stay' || e.id === 'home')!.use : () => setI(lines.length - 1)) : done} actions={choose
      ? ends.map((e, n) => <button key={e.id} type="button" className={n ? 'btn' : 'btn btn-red'} ref={n ? undefined : focus} data-testid={`tale-${e.id}`} onClick={e.use}>{!n && keys && <HintButton hint="confirm" />}{t(e.name)}</button>)
      : <>{!last && <button type="button" className="btn" data-sound="back" data-testid="tale-skip" onClick={() => (ends ? setI(lines.length - 1) : done())}>{keys && <HintButton hint="back" />}{t('Überspringen')}</button>}<button type="button" className="btn btn-red" data-autofocus="" data-testid="tale-next" onClick={() => (last ? done() : setI(i + 1))}>{keys && <HintButton hint="confirm" />}{t(last ? (then ? 'Los geht’s' : 'Weitergehen') : 'Weiter')}</button></>}>
      <p className="mt-1 min-h-[4.2em] text-[clamp(1.05rem,2.7vh,1.4rem)] leading-snug" role="status" data-testid="tale-text">{t(text)}</p>
      {lines.length > 1 && <p className="mt-2 flex gap-1.5" aria-hidden="true">{lines.map((_, n) => <i key={n} className={`h-1.5 w-5 ${n <= i ? 'bg-gold' : 'bg-paper/20'}`} />)}</p>}
    </Card>
  );
}
/** The buttons of the last line come later than the card, so the first of them has to be chosen by itself. */
const focus = (b: HTMLButtonElement | null) => { if (b && !document.documentElement.hasAttribute('data-pad')) b.focus({ preventScroll: true }); };

/** Metres up to which nobody needs to be led there any more. */
const THERE = 25;
/** The chapter somebody is in: what to do, how far it is, and how much is still missing. A click leads there. */
export function TaleChip({ tale, world, onGo }: { tale: Tale; world: WorldSession; onGo?(to: { x: number; z: number; name: string }): void }) {
  const t = useT(), n = useGuide((s) => s.tale); useNow(250);
  const c = n < LAST ? CHAPTERS[n] : null; if (!c) return null;
  const { goal, count } = tale, { mover } = world, far = goal ? Math.hypot(goal.x - mover.x, goal.z - mover.z) : 0, away = far > THERE, name = c.place;
  return <button type="button" className="label pointer-events-auto w-max min-w-60 max-w-[min(30rem,80vw)] low:min-w-0 low:max-w-[min(18rem,34vw)] border-l-4 border-[#ffb35a] bg-ink/80 px-3 py-2 text-left text-[0.98rem]" data-testid="tale" data-chapter={n} data-done={count?.done} aria-label={`${t(TALE)} ${t(c.goal)}`} title={t(TALE)} disabled={!goal || !away || !onGo} onClick={() => goal && onGo?.({ x: goal.x, z: goal.z, name })}>
    <span className="flex items-center gap-2.5"><svg viewBox="0 0 24 24" className="size-7 shrink-0 fill-[#ffb35a]" aria-hidden="true"><path fillRule="evenodd" d="M12 1l7 6H5zM6.500 8h11l-2 10h-7zM10 19h4v4h-4zM9 9.500 10 16.500h4l1-7z" /></svg>
      <span className="min-w-0"><span className="block" role="status">{t(c.goal)}</span><span className="flex gap-2 text-[0.86rem] text-paper/80"><span className="min-w-0 truncate">{t(n ? c.place : 'Wer hat das Licht ausgemacht?')}</span>{goal && away && <span className="shrink-0 tabular-nums">{far < 1000 ? `${Math.round(far / 10) * 10} m` : `${(far / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} km`}</span>}</span></span>
      <b className="ml-auto shrink-0 pl-2 text-[#ffb35a] tabular-nums">{count && n !== 1 ? `${count.done}/${count.all}` : `${n + 1}/${LAST}`}</b></span>
    {count && n === 1 && <span className="mt-1.5 block h-1.5 bg-paper/15" role="progressbar" aria-label={t(c.goal)} aria-valuemin={0} aria-valuemax={count.all} aria-valuenow={count.done}><i className="block h-full bg-gradient-to-r from-[#3aa9ff] to-[#ffb35a] transition-[width] duration-300" style={{ width: `${(count.done / count.all) * 100}%` }} /></span>}
  </button>;
}
