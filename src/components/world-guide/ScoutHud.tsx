import { useEffect, useRef, useState } from 'react';
import { useT } from '@/hooks/useT';
import { metres, seconds } from '@/i18n';
import { ROOF_NOTES, SCOUT_TEXTS } from '@/world/guide/droneTexts';
import { PORTS } from '@/world/guide/drones';
import { SCOUT, type Scout } from '@/world/guide/Scout';

/** What somebody sees who steers the drone with the camera: battery, signal, the way to the roof, and what was written on it. `count`: how many roofs have been read. */
export function ScoutHud({ scout, count, touch, still }: { scout: Scout; count: number; touch: boolean; still: boolean }) {
  const t = useT(), box = useRef<HTMLDivElement>(null), fill = useRef<HTMLElement>(null), ring = useRef<SVGCircleElement>(null), arrow = useRef<HTMLElement>(null), facts = useRef<HTMLSpanElement>(null), [news, setNews] = useState(false), [weak, setWeak] = useState(false), [read, setRead] = useState(scout.read), [flies, setFlies] = useState(false);
  useEffect(() => {
    let raf = 0, was = scout.read, until = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw); const { left, reads, roof, m, signal, high } = scout, now = performance.now(); if (!fill.current) return;
      fill.current.style.transform = `scaleX(${Math.max(0, left / SCOUT.long)})`; fill.current.dataset.low = String(left < 12); ring.current!.style.strokeDashoffset = String(1 - reads); box.current!.dataset.aims = String(reads > 0); setWeak(signal < 0.6); setFlies(scout.phase === 'flies');
      facts.current!.textContent = `${seconds(Math.ceil(Math.max(0, left)))}  ·  ${metres(Math.max(0, high))}`;
      if (roof && arrow.current) { const a = Math.atan2(roof.x - m.x, roof.z - m.z) - scout.looks, far = Math.hypot(roof.x - m.x, roof.z - m.z); arrow.current.style.transform = `rotate(${-a}rad)`; arrow.current.nextElementSibling!.textContent = metres(far); }
      if (scout.read && !was) { was = true; until = now + 9000; setRead(true); setNews(true); } if (until && now > until) { until = 0; setNews(false); }
    };
    draw(); return () => cancelAnimationFrame(raf);
  }, [scout]);
  const note = ROOF_NOTES[PORTS[scout.port].id];
  return (
    <div ref={box} className="scout" data-testid="scout" data-weak={weak || undefined} data-touch={touch || undefined} data-still={still || undefined}>
      <i className="scout-noise" aria-hidden="true" /><b className="scout-frame" aria-hidden="true" />
      <svg className="scout-aim" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="34" /><circle ref={ring} className="scout-read" cx="50" cy="50" r="34" pathLength={1} /><path d="M50 4v14M50 82v14M4 50h14M82 50h14" /></svg>
      <div className="scout-top" data-covers="self"><span className="scout-rec label">REC</span><span className="label">{t('Kameradrohne')}</span><span className="scout-cell" aria-hidden="true"><i ref={fill} /></span><span ref={facts} className="tabular-nums" /></div>
      <div className="scout-task" role="status" data-covers>
        {news ? <div className="sheet scout-note" data-testid="scout-note"><p className="label text-[#7fe4ff]">{t('Dachnotiz {n} von {all}', { n: count, all: PORTS.length })}</p><h2 className="title text-2xl">{note.lines.map((l) => t(l)).join(' ')}</h2><p className="mt-1 leading-snug">{t(note.text)}</p></div>
          : weak ? <p className="label bg-ink/80 px-3 py-1 text-gold">{t(SCOUT_TEXTS.weak)}</p>
          : read ? <p className="label bg-ink/70 px-3 py-1">{t(SCOUT_TEXTS.free)}</p>
          : <p className="label flex items-center gap-3 bg-ink/70 px-3 py-1"><i ref={arrow} className="scout-arrow" aria-hidden="true" /><span className="tabular-nums" />{t(flies ? SCOUT_TEXTS.find : SCOUT_TEXTS.rises)}</p>}
      </div>
    </div>
  );
}
