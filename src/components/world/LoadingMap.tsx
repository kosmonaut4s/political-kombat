import { type RefObject, useEffect, useRef, useState } from 'react';
import { useT } from '@/hooks/useT';
import { useDevice } from '@/app/device';
import { BOARDS } from '@/world/city/places';
import { MapInput } from '@/world/plan/MapInput';
import { Overflight, type Sign } from '@/world/plan/Overflight';
import './loading.css';

/** What has to be there before anybody walks: the renderer with the plan of the city, the first ground with the figure, every street within sight, and all of it drawn once, so that nothing halts afterwards. */
export const STEPS = ['Grafik und Bauplan', 'Stadt und Figur', 'Straßen und Häuser', 'Licht und Glas'] as const;
/** Milliseconds for which the city is shown from above at least, so that it does not just flash by. */
export const LEAST = 2000;
/** How much of the whole each of the first steps is; the streets and the light share the rest. */
const AFTER = [0.02, 0.12, 0.3] as const;
/** Known from far away. */
const BIG = new Set(['gate', 'reichstag', 'kanzleramt', 'potsdamer', 'gendarmenmarkt', 'museumsinsel', 'fernsehturm', 'alexanderplatz', 'checkpoint', 'hallesches-tor', 'hauptbahnhof', 'siegessaeule']);

/** How far loading is, from 0 to 1, and which of STEPS that is. `built`: the first two that are done; `share`: of the rest. */
export function loaded(built: number, share: number): { whole: number; step: number } {
  if (built < 2) return { whole: AFTER[built], step: built };
  return { whole: AFTER[2] + (1 - AFTER[2]) * share, step: share < 0.5 ? 2 : 3 };
}

/**
 * The wait in front of Berlin: the city as it is seen from high above, in a picture taken from the game itself. It lies in the dark and lights up around the place where one is going to stand, as far
 * as loading really is. Meanwhile one can move it, come closer, read what is there and light it up with a touch. Once all is there it goes down to that place and gives way to the world: `onGone`.
 */
export function LoadingMap({ built, share, at, streets, calm, done, onGone }: {
  built: number; share: RefObject<number>; at: { x: number; z: number }; streets?: Readonly<Record<string, readonly number[][]>>; /** nothing moves by itself */ calm: boolean; done: boolean; onGone(): void;
}) {
  const t = useT(), touch = useDevice((s) => s.device) === 'touch', box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), number = useRef<HTMLElement>(null), bar = useRef<HTMLDivElement>(null);
  const flight = useRef<Overflight | null>(null), [step, setStep] = useState(0), [sign, setSign] = useState<Sign | null>(null), [lands, setLands] = useState(false), now = useRef({ built, onGone, t });
  useEffect(() => { now.current = { built, onGone, t }; });
  const board = sign && BOARDS.find((b) => b.id === sign.id);
  const [from] = useState(at);
  useEffect(() => {
    const el = box.current!, f = flight.current = new Overflight(canvas.current!, from, BOARDS.map((b) => ({ id: b.id, x: b.x, z: b.z, title: now.current.t(b.title), big: BIG.has(b.id), calm: b.calm })), calm);
    const input = new MapInput(el, { close: () => {}, turn: () => {}, route: () => {}, filter: () => {}, home: () => f.fly(from.x, from.z), pick: () => f.tap(f.size.w / 2, f.size.h / 2), tap: (x, y) => f.tap(x, y) });
    // what leads out of here is for the page
    input.map = f; input.live = true; let raf = 0, last = performance.now(), shown = -1;
    f.onSign = setSign; f.onGone = () => now.current.onGone();
    f.onFrame = () => {
      const { whole, step: s } = loaded(now.current.built, share.current); f.share = Math.max(f.share, whole); setStep(s);
      const n = Math.round(f.shown * 100); if (n !== shown && number.current) { shown = n; number.current.textContent = String(n); bar.current!.style.transform = `scaleX(${f.shown})`; }
    };
    const sized = new ResizeObserver(() => f.resize(el.clientWidth, el.clientHeight)); sized.observe(el); f.resize(el.clientWidth, el.clientHeight);
    const loop = (time: number) => { raf = requestAnimationFrame(loop); input.poll(Math.min(0.05, (time - last) / 1000)); last = time; f.frame(time); }; raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); sized.disconnect(); input.dispose(); f.dispose(); flight.current = null; };
  }, [from, calm, share]);
  useEffect(() => { if (streets) flight.current?.drive(streets); }, [streets, calm]);
  useEffect(() => { if (!done) return; if (calm) { now.current.onGone(); return; } flight.current?.land(); setLands(true); }, [done, calm]);
  const closer = (k: number) => () => flight.current?.zoom(k);
  return (
    <div ref={box} className="loadmap" data-testid="loading-map" data-lands={lands || undefined}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="loadmap-veil" />
      <div className="loadmap-head"><p className="label text-gold">{t('Offene Welt')}</p><h1 className="title metal">{t('Berlin')}</h1></div>
      {board && <aside key={board.id} className="loadmap-card" aria-live="polite"><h2 className="label">{t(board.title)}</h2><p>{t(board.text)}</p></aside>}
      <div className="loadmap-zoom" data-apart><button type="button" className="icon-btn" aria-label={t('Vergrößern')} onClick={closer(1.7)}>+</button><button type="button" className="icon-btn" aria-label={t('Verkleinern')} onClick={closer(1 / 1.7)}>−</button></div>
      <div className="loadmap-foot">
        <p className="loadmap-far"><b ref={number} className="title">0</b><span className="title">%</span></p>
        <div className="loadmap-work" role="progressbar" aria-label={t('Laden')} aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={step} aria-valuetext={t(STEPS[step])}>
          <p className="label">{t(STEPS[step])}</p><div className="loadmap-bar"><div ref={bar} /></div>
          <p className="loadmap-tip">{t(touch ? 'Wisch über die Stadt, zieh sie größer, und tippe: Wo Du sie berührst, geht das Licht an.' : 'Zieh an der Stadt, komm mit dem Mausrad näher, und klick: Wo Du sie berührst, geht das Licht an.')}</p>
        </div>
      </div>
    </div>
  );
}
