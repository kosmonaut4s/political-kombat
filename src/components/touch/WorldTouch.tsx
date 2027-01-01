import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from 'react';
import { useRiding } from '@/components/world/Dials';
import { useT } from '@/hooks/useT';
import { useSettings } from '@/store/settings';
import type { WorldSession } from '@/world/WorldSession';
import { Glyph, type GlyphId } from './Glyph';

/** Centre from the lower right corner and diameter, in pixels at scale 1. */
const PLACE = { act: [128, 114, 76], jump: [48, 46, 64], run: [120, 40, 56], view: [46, 114, 48], strike: [186, 78, 56], lp: [128, 114, 72], hp: [190, 82, 64], lk: [48, 46, 64], hk: [120, 40, 60], block: [46, 118, 60] } as const;
/** What can be done here, if there is something. */
interface Act { says: string; fight: boolean; onClick: () => void; onPointerDown: (e: PointerEvent) => void }

/** The controls of the city on a touch screen: a stick that comes to the thumb, and as many buttons as there are things to do. */
export function WorldTouch({ world, flies, act, above = false }: { world: WorldSession; flies: boolean; act: Act | null; /** the map lies over the city: only the stick is there, and it stays where it is */ above?: boolean }) {
  const t = useT(), { scale, opacity } = useSettings((s) => s.touch), base = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null), run = useRef<HTMLButtonElement>(null);
  const [fights, setFights] = useState(false), drives = useRiding(world);
  useEffect(() => {
    let raf = 0, was = '';
    const draw = () => {
      raf = requestAnimationFrame(draw); setFights(!!world.brawl?.active);
      const { walk, hurry } = world.thumb, now = walk ? `${walk.x} ${walk.y} ${walk.right} ${walk.ahead} ${hurry}` : `${hurry}`, el = base.current!;
      if (now === was) return;
      was = now; run.current!.setAttribute('aria-pressed', String(hurry)); el.dataset.on = String(!!walk);
      if (!walk) { el.style.left = el.style.top = knob.current!.style.transform = ''; return; }
      const k = 1 / Math.max(1, Math.hypot(walk.right, walk.ahead));
      el.style.left = `${walk.x}px`; el.style.top = `${walk.y}px`; knob.current!.style.transform = `translate(${walk.right * k * 75}%, ${-walk.ahead * k * 75}%)`;
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [world]);
  const at = ([x, y, d]: readonly [number, number, number]) => ({ '--x': x, '--y': y, '--d': d }) as CSSProperties;
  const button = (id: GlyphId, says: string, place: keyof typeof PLACE, press: (e: PointerEvent) => void) => <button key={id} type="button" className="tact" data-glyph={id} style={at(PLACE[place])} aria-label={t(says)} onPointerDown={press}><Glyph id={id} /></button>;
  return (
    <div className="world-touch" style={{ '--size': scale, '--see': opacity } as CSSProperties} data-above={above || undefined} data-covers data-testid="world-touch">
      <div ref={base} className="world-stick" data-testid="world-stick" aria-hidden="true" onPointerDown={above ? (e) => world.tread(e) : undefined}><b ref={knob} /></div>
      {fights && !flies && <>{button('lp', 'Leichter Schlag', 'lp', () => world.give('lp'))}{button('hp', 'Schwerer Schlag', 'hp', () => world.give('hp'))}{button('lk', 'Leichter Tritt', 'lk', () => world.give('lk'))}{button('hk', 'Schwerer Tritt', 'hk', () => world.give('hk'))}{button('block', 'Blocken', 'block', (e) => world.cover(e.pointerId))}</>}
      {(!fights || flies) && button('view', 'Perspektive', 'view', () => world.give('view'))}
      {flies ? <>{button('sink', 'Sinken', 'run', (e) => world.climb(-1, e.pointerId))}{button('up', 'Steigen', 'jump', (e) => world.climb(1, e.pointerId))}</> : drives ? button('jump', 'Handbremse, Drift', 'jump', (e) => world.climb(1, e.pointerId)) : !fights && button('jump', 'Springen', 'jump', () => world.give('jump'))}
      {!flies && !fights && !drives && world.brawl && button('strike', 'Schlagen', 'strike', () => world.give('strike'))}
      <button ref={run} type="button" className="tact" hidden={(flies && !drives) || fights} data-glyph="run" style={at(PLACE[flies && drives ? 'strike' : 'run'])} aria-label={t(drives ? 'Turbo' : 'Rennen')} aria-pressed="false" onPointerDown={() => world.hurry()}><Glyph id="run" /></button>
      <div className="contents" aria-live="polite" data-covers>
        {act && !fights && <button type="button" className="tact" data-glyph="act" style={at(PLACE.act)} data-testid="world-use" onClick={act.onClick} onPointerDown={act.onPointerDown}><Glyph id={act.fight ? 'hp' : 'view'} /><span className="tact-says label">{act.says}</span></button>}
      </div>
    </div>
  );
}
