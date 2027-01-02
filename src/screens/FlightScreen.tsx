import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { cinematics } from '@/app/liveMenu';
import { enableMenuNav } from '@/app/menuNav';
import { getRenderer, showStage } from '@/app/stage';
import { audio } from '@/game/audio/AudioManager';
import { Reel, paceFor } from '@/game/rendering/Reel';
import { useBack } from '@/hooks/useBack';
import { useMedia } from '@/hooks/useMedia';
import { useMusic } from '@/hooks/useMusic';
import { useT } from '@/hooks/useT';
import { useRocket } from '@/store/rocket';
import { useSettings } from '@/store/settings';
import { COURSE, fly, GATES, permits, type Stick, takeOff } from '@/world/rocket/flight';
import { ENDS, endOf, pixelMine } from '@/world/rocket/links';
import { arrive } from '@/world/rocket/plan';
import { RocketSound } from '@/world/sound/RocketSound';
import { FlightView, realness } from '@/world/view/FlightView';

/** From which second on a line is read. On the way to Berlin the picture gets sharper, on the way back it does the opposite. */
const LINES = {
  berlin: [[0, 'Achtung, Sie verlassen die Pixelwelt. Bitte Ecken einklappen.'], [5, 'Die Auflösung steigt. Die Zahl der Formulare leider auch.'], [10.6, 'Berlin in Sicht. Was gebaut ist, leuchtet. Der Rest ist in Planung.'], [16, 'Bitte halten Sie Ihren Termin bereit.']],
  home: [[0, 'Berlin liegt unter uns. Von hier oben wirkt alles fertig.'], [8.6, 'Runde Kanten sind ab hier nicht mehr zulässig.'], [15, 'Willkommen in der Pixelwelt. Hier passt noch jeder Stein.']],
} as const;
const SOUNDS = { berlin: [[0.1, 'whoosh'], [0.6, 'thunder'], [5, 'teleport'], [7.4, 'hitEnergy'], [9.2, 'teleport'], [10.8, 'combo'], [15.4, 'whoosh'], [16.4, 'thunder'], [18.4, 'thunder']], home: [[0.1, 'whoosh'], [0.8, 'thunder'], [9, 'teleport'], [11.4, 'hitEnergy'], [14.8, 'combo'], [16.6, 'whoosh'], [18, 'thunder']] } as const;

type Lever = 'left' | 'right' | 'brake' | 'thrust';
const LEVERS: Record<Lever, readonly [name: string, sign: string]> = { left: ['Nach links', '◀'], right: ['Nach rechts', '▶'], brake: ['Bremsen', '▼'], thrust: ['Schub', '▲'] };
const KEYS: Partial<Record<string, Lever>> = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyS: 'brake', ArrowDown: 'brake', KeyW: 'thrust', ArrowUp: 'thrust' };
/** Kilometres between the worlds, for the instruments. */
const FAR = 384000;

/** Between the two games: `/flug/berlin?von=lobby` comes from PixelMine, `/flug/lobby` and `/flug/lt` lead there. Nothing that is won comes along, only the traveller. */
export function FlightScreen() {
  const way = useParams().way, to = endOf(way), [query] = useSearchParams(), from = endOf(query.get('von')) ?? 'lobby', home = !!to, go = useNavigate(), t = useT(), calm = useSettings((s) => s.graphics.reducedMotion);
  const [line, setLine] = useState<string | null>(null), [lost, setLost] = useState(false), bar = useRef<HTMLDivElement>(null), over = useRef(false), coarse = useMedia('(pointer: coarse)'), [got, setGot] = useState(0), [hint, setHint] = useState(true), /** until the first picture is there it stays as bright as the one before it was at the end */ [ready, setReady] = useState(false);
  const area = useRef<HTMLDivElement>(null), goal = useRef<HTMLDivElement>(null), dials = useRef<Record<string, HTMLElement | null>>({}), held = useRef(new Set<Lever>()), look = useRef<{ x: number; y: number; from: [number, number] | null }>({ x: 0, y: 0, from: null });
  useMusic(null, 'none');
  const land = useCallback(async () => {
    if (over.current) return; over.current = true;
    if (!to) { void go('/berlin', { replace: true, state: { landed: from } }); return; }
    const url = pixelMine(to);
    // another address answers without saying what: that it answers is enough
    try { await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(6000) }); const { mark } = useRocket.getState(); mark(arrive(useRocket.getState(), to)); location.assign(url); } catch { enableMenuNav(true); setLost(true); }
  }, [go, to, from]);
  useBack(useCallback(() => { if (lost) void go('/berlin', { replace: true, state: { landed: to, lost: true } }); else void land(); }, [go, land, lost, to]));
  useEffect(() => {
    if (!to && way !== 'berlin') { void go('/', { replace: true }); return; }
    // nobody gets there by typing the address: it takes a rocket that has taken off
    if (to && useRocket.getState().aloft !== to) { void go('/berlin', { replace: true }); return; }
    let gone = false, end = () => {}; over.current = false; cinematics.close(); enableMenuNav(false); const hands = held.current, hear = new RocketSound(), nobody = () => hands.clear();
    const key = (e: KeyboardEvent) => { const k = KEYS[e.code]; if (!k || e.ctrlKey || e.altKey || e.metaKey) return; e.preventDefault(); if (e.type === 'keydown') hands.add(k); else hands.delete(k); };
    addEventListener('keydown', key); addEventListener('keyup', key); addEventListener('blur', nobody);
    const stick = (): Stick => {
      const pad = navigator.getGamepads?.().find((g) => g?.connected), calm0 = (v = 0) => (Math.abs(v) > 0.16 ? v : 0), to1 = (v: number) => Math.max(-1, Math.min(1, v)), on = (k: Lever) => (hands.has(k) ? 1 : 0), b = (i: number) => pad?.buttons[i]?.value ?? 0; if (pad) { look.current.x = Math.max(-1.1, Math.min(1.1, look.current.x - calm0(pad.axes[2]) * 0.02)); look.current.y = Math.max(-0.35, Math.min(0.6, look.current.y + calm0(pad.axes[3]) * 0.015)); }
      return { side: to1(on('right') - on('left') + calm0(pad?.axes[0]) + b(15) - b(14)), push: to1(on('thrust') - on('brake') - calm0(pad?.axes[1]) + b(7) - b(6)) };
    };
    void (async () => {
      try {
        // the city is fetched on the way, at least what of it is code
        if (!home) void import('./WorldScreen').catch(() => {});
        const gr = await getRenderer(); if (gone) return; const view = await FlightView.open(gr, home, calm); if (gone) { view.dispose(); return; }
        let sounds = 0, clock = 0, told = -1; const f = takeOff(), plan = SOUNDS[home ? 'home' : 'berlin'], lines = LINES[home ? 'home' : 'berlin'], giveBack = gr.lend(), width = (k: string, v: number) => { const e = dials.current[k], n = dials.current[`${k}N`]; if (e) { e.style.width = `${v}%`; e.style.color = v < 15 ? '#ff5d73' : ''; } if (n) n.textContent = `${Math.round(v)} %`; };
        const reel = new Reel(gr, paceFor('flight', gr), { spare: () => false, giveUp: () => void land(), rest: () => 0, draw: () => view.draw(), update: (dt) => {
          clock += dt; const was = fly(f, dt, stick()), l = look.current; if (!l.from) { const k = Math.exp(-1.6 * dt); l.x *= k; l.y *= k; }
          view.update(f, dt, clock, l); hear.update(0.55 * f.pace + (f.at > 15.5 ? 0.25 : 0), 0.12 + 0.5 * Math.max(0, (f.at - 15.5) / 4.5));
          if (was) { if (was === 'through') hear.tell([660, 880, 1320]); else hear.tell([196, 165], 0.1); setGot(permits(f)); }
          while (sounds < plan.length && plan[sounds][0] <= f.at) audio.play(plan[sounds++][1], { gain: 0.8 });
          setLine(permits(f) === GATES.length && f.at > 15 ? 'Alle Genehmigungen gesammelt. Das hat vor Dir noch niemand geschafft.' : lines.filter(([x]) => x <= f.at).at(-1)![1]); setHint(f.at < 4.5); const way0 = f.at / COURSE.length;
          if (bar.current) { bar.current.style.width = `${way0 * 100}%`; bar.current.dataset.real = realness(f.at, home).toFixed(2); } if (area.current) area.current.dataset.pixel = String(realness(f.at, home) < 0.5);
          // figures that change sixty times a second cannot be read
          if (Math.floor(clock * 8) !== told) { told = Math.floor(clock * 8); width('fuel', f.fuel); width('air', f.air); width('power', f.power); const { speed, left } = dials.current; if (speed) speed.textContent = `${(f.pace * 11.2).toFixed(1).replace('.', ',')} km/s`; if (left) left.textContent = `${Math.round(((1 - way0) * FAR) / 100) * 100} km`.replace(/(\d)(?=(\d{3})+ )/g, '$1.'); }
          const g = goal.current, { x, y, size } = view.goal; if (g) { const seen = f.at > 1.5 && f.at < 15.5 && size < 0.5; g.style.display = seen ? 'block' : 'none'; if (seen) g.style.transform = `translate(${(50 + 50 * Math.max(-0.86, Math.min(0.78, x))).toFixed(2)}cqw, ${(50 - 50 * Math.max(-0.5, Math.min(0.72, y))).toFixed(2)}cqh)`; }
          // where the ship is between left and right, and where the next gate stands
          const next = GATES.findIndex((_, i) => f.gates[i] === null), { ship, gate } = dials.current, lane = (v: number) => `${50 + (v / COURSE.wide) * 44}%`; if (ship) ship.style.left = lane(f.side); if (gate) { gate.style.display = next < 0 ? 'none' : ''; if (next >= 0) { gate.style.left = lane(GATES[next][1]); gate.style.borderColor = Math.abs(f.side - GATES[next][1]) < COURSE.open ? '#3dff8f' : '#ffc14d'; gate.style.opacity = String(Math.max(0.35, 1 - (GATES[next][0] - f.at) * 0.3)); } }
          if (f.at >= COURSE.length) { reel.stop(); void land(); }
        } });
        gr.onQuality = null; gr.onResize = () => view.draw(); gr.onLost = (is) => { showStage(!is); if (is) void land(); };
        end = () => { reel.stop(); hear.dispose(); gr.onLost = gr.onResize = null; view.dispose(); giveBack(); }; gr.resize(true); view.draw(); showStage(true); reel.start(); setReady(true);
      } catch (e) { if (!gone) { console.warn('rocket flight', e); void land(); } }
    })();
    return () => { gone = true; removeEventListener('keydown', key); removeEventListener('keyup', key); removeEventListener('blur', nobody); nobody(); enableMenuNav(true); showStage(false); end(); };
  }, [go, home, calm, land, to, way]);
  const hold = (k: Lever): Record<string, unknown> => ({ type: 'button', 'aria-label': t(LEVERS[k][0]), onContextMenu: (e: Event) => e.preventDefault(), onPointerDown: (e: React.PointerEvent) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); held.current.add(k); }, ...Object.fromEntries(['onPointerUp', 'onPointerCancel', 'onLostPointerCapture'].map((n) => [n, () => held.current.delete(k)])) });
  const dial = (id: 'fuel' | 'air' | 'power', name: string) => <div className="grid grid-cols-[6.2em_1fr_3.2em] items-center gap-2 whitespace-nowrap"><span>{t(name)}</span><span className="h-1.5 bg-paper/15"><span ref={(e) => { dials.current[id] = e; }} className="block h-full bg-current" /></span><span ref={(e) => { dials.current[`${id}N`] = e; }} className="text-right tabular-nums" /></div>;
  return <div ref={area} className="group absolute inset-0 touch-none select-none overflow-hidden [container-type:size]" data-testid="flight" data-way={way} data-pixel={!home}
    onPointerDown={(e) => { look.current.from = [e.clientX, e.clientY]; }} onPointerMove={(e) => { const l = look.current; if (!l.from) return; l.x = Math.max(-1.1, Math.min(1.1, l.x - (e.clientX - l.from[0]) * 0.004)); l.y = Math.max(-0.35, Math.min(0.6, l.y + (e.clientY - l.from[1]) * 0.003)); l.from = [e.clientX, e.clientY]; }} onPointerUp={() => { look.current.from = null; }} onPointerCancel={() => { look.current.from = null; }} onPointerLeave={() => { look.current.from = null; }}>
    {/* in the pixel world the instruments are square and yellow, around Berlin they are glass and light */}
    <div className="pointer-events-none absolute left-[max(0.75rem,env(safe-area-inset-left))] top-[max(0.75rem,env(safe-area-inset-top))] w-[min(17rem,44vw)] border-l-4 border-[#17c9ff] bg-ink/70 p-2.5 text-[0.8rem] uppercase leading-tight text-[#8fe9ff] transition-colors duration-700 group-data-[pixel=true]:border-4 group-data-[pixel=true]:border-[#ffc14d] group-data-[pixel=true]:bg-[#1b1408]/85 group-data-[pixel=true]:font-mono group-data-[pixel=true]:text-[#ffd98a]" data-testid="flight-board">
      <p className="mb-1.5 flex justify-between gap-2 font-bold"><span>{t('Rakete')}</span><span ref={(e) => { dials.current.speed = e; }} className="tabular-nums" /></p>{dial('fuel', 'Treibstoff')}{dial('air', 'Sauerstoff')}{dial('power', 'Energie')}
      <p className="mt-1.5 flex justify-between gap-2"><span>{t('Genehmigungen')}</span><strong className="tabular-nums" data-testid="flight-permits">{got}/{GATES.length}</strong></p>
    </div>
    <div ref={goal} className="pointer-events-none absolute left-0 top-0 hidden whitespace-nowrap text-[0.85rem] font-bold uppercase text-[#8fe9ff] [text-shadow:0_0_3px_#000,0_1px_5px_#000]" aria-hidden="true"><span className="-ml-6 -mt-6 block h-12 w-12 border border-current [clip-path:polygon(0_0,30%_0,30%_6%,6%_6%,6%_30%,0_30%,0_70%,6%_70%,6%_94%,30%_94%,30%_100%,0_100%,70%_100%,70%_94%,94%_94%,94%_70%,100%_70%,100%_30%,94%_30%,94%_6%,70%_6%,70%_0,100%_0,100%_100%,0_100%)]" /><span className="-ml-6 block">{t(to ? ENDS[to] : 'Berlin')}</span><span ref={(e) => { dials.current.left = e; }} className="-ml-6 block tabular-nums opacity-80" /></div>
    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-[max(1rem,env(safe-area-inset-left))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-10 text-center">
      <p className="mx-auto max-w-[min(44rem,calc(100%-17rem))] text-[clamp(0.95rem,2.6vh,1.45rem)] leading-snug [text-shadow:0_1px_4px_#000]" role="status">{line && t(line)}</p>{!coarse && hint && <p className="mt-1 text-[0.85rem] text-paper/75">{t('A und D steuern, W gibt Schub, S bremst. Zum Umsehen mit der Maus ziehen.')}</p>}
      <div className="relative mx-auto mt-2 h-5 w-[min(20rem,calc(100%-19rem))] border-x-2 border-paper/50 bg-ink/45" aria-hidden="true"><span className="absolute inset-x-0 top-1/2 h-px bg-paper/35" /><span ref={(e) => { dials.current.gate = e; }} className="absolute inset-y-0 w-[36%] -translate-x-1/2 border-2" /><span ref={(e) => { dials.current.ship = e; }} className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-paper" /></div>
      <div className="mx-auto mt-2 flex max-w-[min(50rem,calc(100%-17rem))] items-center gap-3"><span className="label text-[0.85rem]">{t(home ? 'Berlin' : ENDS[from])}</span><div className="h-1.5 flex-1 bg-paper/20" aria-hidden="true"><div ref={bar} className="h-full w-0 bg-gradient-to-r from-[#17c9ff] to-[#ff3fa4]" data-testid="flight-bar" /></div><span className="label text-[0.85rem]">{t(to ? ENDS[to] : 'Berlin')}</span></div>
    </div>
    {coarse && !lost && ([['left', 'right'], ['brake', 'thrust']] as const).map((pair, i) => <div key={pair[0]} className={`absolute bottom-[max(1rem,env(safe-area-inset-bottom))] flex gap-2 ${i ? 'right-[max(0.75rem,env(safe-area-inset-right))]' : 'left-[max(0.75rem,env(safe-area-inset-left))]'}`}>{pair.map((k) => <button key={k} {...hold(k)} data-testid={`flight-${k}`} className="grid h-15 w-15 touch-none place-items-center rounded-full border-2 border-paper/60 bg-ink/55 text-2xl active:bg-[#17c9ff]/50"><span aria-hidden="true">{LEVERS[k][1]}</span></button>)}</div>)}
    {!ready && <div className={`absolute inset-0 ${calm ? 'bg-black' : 'bg-[#ccf2ff]'}`} data-testid="flight-veil" />}
    {!lost && <div className="absolute right-[max(1rem,env(safe-area-inset-right))] top-2"><button type="button" className="btn min-h-11" data-testid="flight-skip" onClick={() => void land()}>{t('Überspringen')}</button></div>}
    {lost && <div className="absolute inset-0 z-10 grid place-items-center bg-ink/80 p-4"><div className="sheet max-w-lg p-6" role="alertdialog" aria-label={t('Keine Landeerlaubnis')}><h1 className="title text-3xl">{t('Keine Landeerlaubnis')}</h1><p className="mt-3 leading-relaxed">{t('PixelMine antwortet gerade nicht. Du fliegst zurück nach Berlin, Deine Rakete bleibt heil.')}</p><button type="button" className="btn btn-red mt-4" autoFocus data-testid="flight-back" onClick={() => void go('/berlin', { replace: true, state: { landed: to, lost: true } })}>{t('Zurück nach Berlin')}</button></div></div>}
  </div>;
}
