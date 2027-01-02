import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { cinematics } from '@/app/liveMenu';
import { getRenderer, showStage } from '@/app/stage';
import { audio } from '@/game/audio/AudioManager';
import { Reel, paceFor } from '@/game/rendering/Reel';
import { useBack } from '@/hooks/useBack';
import { useMusic } from '@/hooks/useMusic';
import { useT } from '@/hooks/useT';
import { useRocket } from '@/store/rocket';
import { useSettings } from '@/store/settings';
import { ENDS, endOf, pixelMine } from '@/world/rocket/links';
import { arrive } from '@/world/rocket/plan';
import { FLIGHT, FlightView, realness } from '@/world/view/FlightView';

/** From which second on a line is read. On the way to Berlin the picture gets sharper, on the way back it does the opposite. */
const LINES = {
  berlin: [[0, 'Achtung, Sie verlassen die Pixelwelt. Bitte Ecken einklappen.'], [5, 'Die Auflösung steigt. Die Zahl der Formulare leider auch.'], [10.6, 'Berlin in Sicht. Was gebaut ist, leuchtet. Der Rest ist in Planung.'], [16, 'Bitte halten Sie Ihren Termin bereit.']],
  home: [[0, 'Berlin liegt unter uns. Von hier oben wirkt alles fertig.'], [8.6, 'Runde Kanten sind ab hier nicht mehr zulässig.'], [15, 'Willkommen in der Pixelwelt. Hier passt noch jeder Stein.']],
} as const;
const SOUNDS = { berlin: [[0.1, 'whoosh'], [0.6, 'thunder'], [5, 'teleport'], [7.4, 'hitEnergy'], [9.2, 'teleport'], [10.8, 'combo'], [15.4, 'whoosh'], [16.4, 'thunder'], [18.4, 'thunder']], home: [[0.1, 'whoosh'], [0.8, 'thunder'], [9, 'teleport'], [11.4, 'hitEnergy'], [14.8, 'combo'], [16.6, 'whoosh'], [18, 'thunder']] } as const;

/** Between the two games: `/flug/berlin?von=lobby` comes from PixelMine, `/flug/lobby` and `/flug/lt` lead there. Nothing that is won comes along, only the traveller. */
export function FlightScreen() {
  const way = useParams().way, to = endOf(way), [query] = useSearchParams(), from = endOf(query.get('von')) ?? 'lobby', home = !!to, go = useNavigate(), t = useT(), calm = useSettings((s) => s.graphics.reducedMotion);
  const [line, setLine] = useState<string | null>(null), [lost, setLost] = useState(false), bar = useRef<HTMLDivElement>(null), over = useRef(false);
  useMusic(null, 'none');
  const land = useCallback(async () => {
    if (over.current) return; over.current = true;
    if (!to) { void go('/berlin', { replace: true, state: { landed: from } }); return; }
    const url = pixelMine(to);
    // another address answers without saying what: that it answers is enough
    try { await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(6000) }); const { mark } = useRocket.getState(); mark(arrive(useRocket.getState(), to)); location.assign(url); } catch { setLost(true); }
  }, [go, to, from]);
  useBack(useCallback(() => { if (lost) void go('/berlin', { replace: true, state: { landed: to, lost: true } }); else void land(); }, [go, land, lost, to]));
  useEffect(() => {
    if (!to && way !== 'berlin') { void go('/', { replace: true }); return; }
    // nobody gets there by typing the address: it takes a rocket that has taken off
    if (to && useRocket.getState().aloft !== to) { void go('/berlin', { replace: true }); return; }
    let gone = false, end = () => {}; over.current = false; cinematics.close();
    void (async () => {
      try {
        const gr = await getRenderer(); if (gone) return; const view = await FlightView.open(gr, home, calm); if (gone) { view.dispose(); return; }
        let at = 0, sounds = 0; const plan = SOUNDS[home ? 'home' : 'berlin'], lines = LINES[home ? 'home' : 'berlin'], giveBack = gr.lend();
        const reel = new Reel(gr, paceFor('flight', gr), { spare: () => false, giveUp: () => void land(), rest: () => 0, draw: () => view.draw(), update: (dt) => {
          at = Math.min(FLIGHT.length, at + dt); view.update(at); while (sounds < plan.length && plan[sounds][0] <= at) audio.play(plan[sounds++][1], { gain: 0.8 });
          setLine(lines.filter(([s]) => s <= at).at(-1)![1]); if (bar.current) { bar.current.style.width = `${(at / FLIGHT.length) * 100}%`; bar.current.dataset.real = realness(at, home).toFixed(2); }
          if (at >= FLIGHT.length) { reel.stop(); void land(); }
        } });
        gr.onQuality = null; gr.onResize = () => view.draw(); gr.onLost = (is) => { showStage(!is); if (is) void land(); };
        end = () => { reel.stop(); gr.onLost = gr.onResize = null; view.dispose(); giveBack(); }; gr.resize(true); view.draw(); showStage(true); reel.start();
      } catch (e) { if (!gone) { console.warn('rocket flight', e); void land(); } }
    })();
    return () => { gone = true; showStage(false); end(); };
  }, [go, home, calm, land, to, way]);
  return <div className="absolute inset-0 select-none" data-testid="flight" data-way={way}>
    <div className="absolute inset-x-0 top-0 h-[7.5%] bg-black" /><div className="absolute inset-x-0 bottom-0 grid h-[17%] place-items-center bg-black px-6 text-center"><p className="text-[clamp(1rem,2.6vh,1.5rem)] leading-snug" role="status">{line && t(line)}</p></div>
    <div className="absolute inset-x-0 bottom-[17%] flex items-center gap-3 px-[8%] pb-4"><span className="label text-[0.9rem]">{t(home ? 'Berlin' : ENDS[from])}</span><div className="h-1.5 flex-1 bg-paper/20" aria-hidden="true"><div ref={bar} className="h-full w-0 bg-gradient-to-r from-[#17c9ff] to-[#ff3fa4]" data-testid="flight-bar" /></div><span className="label text-[0.9rem]">{t(to ? ENDS[to] : 'Berlin')}</span></div>
    {!lost && <div className="absolute right-[max(1rem,env(safe-area-inset-right))] top-2"><button type="button" className="btn min-h-11" data-testid="flight-skip" onClick={() => void land()}>{t('Überspringen')}</button></div>}
    {lost && <div className="absolute inset-0 z-10 grid place-items-center bg-ink/80 p-4"><div className="sheet max-w-lg p-6" role="alertdialog" aria-label={t('Keine Landeerlaubnis')}><h1 className="title text-3xl">{t('Keine Landeerlaubnis')}</h1><p className="mt-3 leading-relaxed">{t('PixelMine antwortet gerade nicht. Du fliegst zurück nach Berlin, Deine Rakete bleibt heil.')}</p><button type="button" className="btn btn-red mt-4" autoFocus data-testid="flight-back" onClick={() => void go('/berlin', { replace: true, state: { landed: to, lost: true } })}>{t('Zurück nach Berlin')}</button></div></div>}
  </div>;
}
