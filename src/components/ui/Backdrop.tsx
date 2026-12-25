import { useEffect, useLayoutEffect, useRef } from 'react';
import { cinematics, useLiveMenu } from '@/app/liveMenu';
import type { Mood } from '@/game/cinematic/MenuStage';
import { castUrl, keyArtUrl } from '@/services/media';

/** The part of the screen that the contents leave free, as fractions of the picture: beside them, or above them on upright screens. */
function freeRoom(main: HTMLElement) {
  const a = main.getBoundingClientRect(), e = main.querySelector('[data-edge]')?.getBoundingClientRect(), all = { x0: 0, y0: 0, x1: 1, y1: 1 };
  if (!e || !a.width || !a.height) return all;
  if (a.width > a.height * 1.1) { return { ...all, x0: Math.min(0.56, (e.right - a.left) / a.width + 0.012), x1: 0.985 }; }
  const y = (e.top - a.top) / a.height, head = main.querySelector('[data-head]')?.getBoundingClientRect(), top = head ? Math.min(0.16, (head.bottom - a.top) / a.height) : 0.03;
  return y > top + 0.22 ? { ...all, y0: top, y1: y } : { ...all, y1: 0.6 };
}

/**
 * Key art rendered from the game's own models and arena. With `figures` the three bosses and the candidates stand in front of it, in the
 * room that the contents of the screen leave free: it begins at `--free`. With a `mood` the living stage takes its place as soon as it is ready.
 */
export function Backdrop({ dim = false, figures = false, mood }: { dim?: boolean; figures?: boolean; mood?: Mood }) {
  const box = useRef<HTMLDivElement>(null), on = !!mood, live = useLiveMenu((s) => s.live) && on, opening = useLiveMenu((s) => s.opening);
  useLayoutEffect(() => {
    const main = box.current?.parentElement;
    if (!on || !main) return;
    const measure = () => cinematics.setRoom(dim ? { x0: 0, y0: 0, x1: 1, y1: 1 } : freeRoom(main)), o = new ResizeObserver(measure), edge = main.querySelector('[data-edge]');
    o.observe(main); if (edge) o.observe(edge);
    measure();
    return () => o.disconnect();
  }, [on, dim]);
  useEffect(() => (on ? cinematics.enter() : undefined), [on]);
  useEffect(() => { if (mood) cinematics.set(mood); }, [mood]);
  return (
    <>
      <div ref={box} className="still absolute inset-0 -z-10 overflow-hidden bg-ink" data-covered={live || undefined} aria-hidden="true">
        <img src={keyArtUrl()} alt="" draggable={false} className="drift size-full object-cover object-[70%_30%]" />
        <div className={`absolute inset-0 ${dim ? 'bg-ink/80' : 'shade'}`} />
        {figures && (
          <div className="cast">
            <img src={castUrl('bosses')} alt="" draggable={false} className="bosses" />
            <img src={castUrl('group')} alt="" draggable={false} className="group" />
          </div>
        )}
      </div>
      {live && <div className={`absolute inset-0 -z-1 ${dim ? 'veil bg-ink/75' : 'veil shade-live'}`} data-off={opening ? '' : undefined} aria-hidden="true" data-testid="live-stage" />}
    </>
  );
}
