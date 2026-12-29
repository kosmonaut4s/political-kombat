import { type CSSProperties, useEffect, useState } from 'react';
import { useT } from '@/hooks/useT';
import { assetUrl } from '@/services/assetUrl';
import './loading.css';

/** Stills of Berlin taken from the game, and what the narrator says to each. `at`: what stays in sight on every screen, in percent from the left and from the top of the picture. */
export const SHOTS = [
  { picture: 'tor', at: [50, 32], line: 'Berlin wird noch aufgebaut, wie immer.' },
  { picture: 'reichstag', at: [50, 34], line: 'Dem deutschen Volke, das solange draußen wartet.' },
  { picture: 'potsdamer', at: [50, 8], line: 'Achtzig Meter Bär, die Genehmigung wird nachgereicht.' },
] as const;
/** What has to be there before anybody can walk: the renderer with the list of the pieces of the city, then the first of them with the figure, up to the first picture. */
export const STEPS = ['Grafik und Bauplan', 'Stadt und Figur'] as const;
/** Milliseconds for which the film is shown at least, so that it does not just flash by, and for which one picture stays. */
export const LEAST = 2000, SHOT = 5600;
/** Milliseconds by which a change of pictures may come late before the page counts as having stood still. */
const LATE = 800;

/**
 * What every picture does `turn` pictures after the film has begun with the picture `first`: it is `on`, it waits as the `next` one, or it is `off`
 * and still there, so that the one after it can come in over it. Null for a picture that is not fetched yet.
 */
export const shotStates = (first: number, turn: number): ('on' | 'next' | 'off' | null)[] => SHOTS.map((_, i) => {
  const n = SHOTS.length, ahead = (i - first + n) % n;
  return ahead > turn + 1 ? null : ahead === turn % n ? 'on' : ahead === (turn + 1) % n ? 'next' : 'off';
});

/**
 * The wait in front of Berlin as a small film: a still between the bars of the films that follow, a line of the narrator to it, and how many of
 * STEPS are really `done`. Each visit begins with another picture. Nothing here is drawn by a script: the browser decodes, moves and fades the
 * pictures by itself, so the film takes nothing from the loading it waits for.
 */
export function LoadingFilm({ done }: { done: number }) {
  const t = useT(), [first] = useState(() => Math.floor(Math.random() * SHOTS.length)), [turn, setTurn] = useState(0), states = shotStates(first, turn), now = states.indexOf('on');
  // The film is only seen as long as something is missing, so the last step is never ticked: after it the film of the arrival is still prepared.
  const over = done >= STEPS.length, at = Math.min(done, STEPS.length - 1);
  // No new picture once all is there: it would be cut off at once. And where the page stood still over the loading, the picture nobody saw move begins its time anew.
  useEffect(() => {
    if (over) return;
    let n = 0;
    const wait = () => { const due = performance.now() + SHOT; n = window.setTimeout(() => { if (performance.now() - due > LATE) wait(); else setTurn(turn + 1); }, SHOT); };
    wait();
    return () => clearTimeout(n);
  }, [turn, over]);
  return (
    <div className="loadfilm" data-testid="loading-film" style={{ '--shot': `${SHOT}ms` } as CSSProperties}>
      <div className="loadfilm-band">
        {/* only the first picture is as urgent as the world, and every other one moves the other way */}
        {SHOTS.map(({ picture, at: [x, y] }, i) => states[i] && <img key={picture} src={assetUrl(`assets/ui/berlin_${picture}.webp`)} alt="" decoding="async" draggable={false} fetchPriority={i === first ? undefined : 'low'} data-state={states[i]}
          style={{ objectPosition: `${x}% ${y}%`, transformOrigin: `${x}% ${y}%`, animationDirection: i % 2 ? 'reverse' : undefined }} onLoad={(e) => { e.currentTarget.dataset.there = ''; }} />)}
        <div className="loadfilm-card">
          <p className="label text-gold">{t('Offene Welt')}</p>
          <h1 className="title metal">{t('Berlin-Mitte')}</h1>
          <div className="loadfilm-steps" role="progressbar" aria-label={t('Laden')} aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={at} aria-valuetext={t(STEPS[at])}>
            {STEPS.map((step, i) => <span key={step} className={`label ${i === at ? 'blink' : ''}`} data-state={i < at ? 'done' : i === at ? 'now' : undefined}>{t(step)}</span>)}
          </div>
        </div>
      </div>
      <p className="film-line" aria-live="polite"><span key={now}>{t(SHOTS[now].line)}</span></p>
    </div>
  );
}
