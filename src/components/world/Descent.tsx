import { type RefObject, useEffect, useRef } from 'react';
import { useT } from '@/hooks/useT';
import { assetUrl } from '@/services/assetUrl';
import { loaded } from './LoadingMap';

/** Kilometres above the city where the air begins. */
const AIR = 120;
/** The same wait for somebody who comes down with the rocket: through the clouds, as far as loading really is. Only what the graphics chip moves by itself is in it, because the page is busy. */
export function Descent({ built, share, full, done, onGone }: { built: number; share: RefObject<number>; /** it grows bright for the film of the landing */ full: boolean; /** there is no film */ done: boolean; onGone(): void }) {
  const t = useT(), high = useRef<HTMLElement>(null), now = useRef({ built, onGone }), shown = useRef(AIR);
  useEffect(() => { now.current = { built, onGone }; });
  useEffect(() => {
    let raf = 0; const step = () => { raf = requestAnimationFrame(step); const to = AIR * (1 - loaded(now.current.built, share.current).whole) + 1; shown.current += (to - shown.current) * 0.06; if (high.current) high.current.textContent = `${Math.round(shown.current)} km`; }; raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [share]);
  // the last of it is as bright as the first picture of the landing
  useEffect(() => { if (!done) return; const wait = setTimeout(() => now.current.onGone(), 450); return () => clearTimeout(wait); }, [done]);
  return (
    <div className="descent" data-out={full || undefined} data-testid="descent" style={{ '--cloud': `url("${assetUrl('assets/rocket/clouds.webp')}")`, '--city': `url("${assetUrl('assets/ui/berlin/all.webp')}")` } as React.CSSProperties}>
      <em /><i /><i /><i /><i /><i /><b />
      <div className="descent-text" role="status"><p className="label">{t('Eintritt in die Atmosphäre')}</p><p className="title"><span className="sr-only">{t('Höhe')} </span><strong ref={high} className="tabular-nums">{AIR} km</strong></p><p>{t('Bitte bleiben Sie angeschnallt. Die Verwaltung rüttelt Sie nur wach.')}</p></div>
    </div>
  );
}
