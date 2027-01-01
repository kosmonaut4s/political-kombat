import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { addBack, enableMenuNav } from '@/app/menuNav';
import { getCharacter } from '@/game/characters/roster';
import { useT } from '@/hooks/useT';
import { portraitUrl } from '@/services/media';

/** milliseconds for which a card that has just come does not go away again: Escape or B that was meant for the film before it, a moment late or pressed twice, must not walk on before anybody has seen the card */
const CALM = 350;
interface Props { id: string; /** whose portrait it shows, or something else in its place */ fighter?: string; face?: ReactNode; /** without colour */ grey?: boolean; title: string; /** Escape, or B on a controller */ onBack(): void; children: ReactNode; /** what can be chosen, above the buttons */ choice?: ReactNode; actions: ReactNode; /** on a wide screen it stands on the right, and leaves the picture to what it is about */ side?: boolean }

/** A card with a portrait over the world, at the bottom, so that the two it is about can be seen above it. While it is there keyboard and controller are for its buttons, so whatever runs behind it has to be muted. The button with `data-autofocus` is the first one. */
export function Card({ id, fighter, face, grey, title, onBack, children, choice, actions, side }: Props) {
  const box = useRef<HTMLElement>(null), back = useRef(onBack), t = useT(), long = Math.max(...t(title).split(/[\s-]/).map((w) => w.length));
  useEffect(() => { back.current = onBack; });
  useLayoutEffect(() => {
    const old = document.activeElement as HTMLElement | null, since = performance.now(), leave = () => { if (performance.now() - since > CALM) back.current(); }, key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // the world would hear the same key after the card is gone, and leave
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) leave();
    }, stop = addBack({ fn: leave });
    enableMenuNav(true); addEventListener('keydown', key, true);
    // with a controller the menus choose the first button, and do not listen to it for a moment: it may still be pressed from the fight
    if (document.documentElement.hasAttribute('data-pad')) old?.blur(); else box.current!.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    return () => { enableMenuNav(false); stop(); removeEventListener('keydown', key, true); };
  }, []);
  return (
    <div className={`absolute inset-0 z-40 grid items-end justify-items-center p-3 pb-[calc(var(--safe-b)+0.8rem)] ${side ? 'pr-[calc(var(--safe-r)+0.8rem)] landscape:justify-items-end' : 'bg-[linear-gradient(180deg,transparent,rgb(8_9_12/0.8)_75%)]'}`} data-modal="" data-testid={id} role="dialog" aria-modal="true" aria-label={t(title)}>
      {/* a click beside a button does not take the focus away, so Enter keeps its meaning */}
      <section ref={box} className={`sheet rise scroll flex max-h-full w-full max-w-2xl flex-col gap-3 p-4 sm:p-5 ${side ? 'landscape:max-w-[min(29rem,54vw)]' : ''}`} onMouseDown={(e) => e.preventDefault()}>
        <div className="flex gap-4 sm:gap-6">
          {face}{fighter && <img src={portraitUrl(fighter)} alt="" draggable={false} className="h-[clamp(5.5rem,30vh,11rem)] w-[clamp(4.5rem,min(24vh,26vw),8.8rem)] shrink-0 object-cover object-top" style={{ background: `linear-gradient(165deg, ${getCharacter(fighter).accent}, #14161b 80%)`, filter: grey ? 'grayscale(0.85) brightness(0.7)' : undefined }} />}
          <div className="min-w-0 flex-1">
            {/* the longest word fits into one line, on a narrow phone too */}
            <h2 className="title metal hyphens-auto wrap-anywhere" style={{ fontSize: `clamp(1rem, min(8vh, 7vw, ${(75 / long).toFixed(2)}vw${side ? `, ${(22 / long).toFixed(2)}rem` : ''}), 2.9rem)` }}>{t(title)}</h2>
            {children}
          </div>
        </div>
        {choice}
        <div className="sticky -bottom-4 z-1 -mb-4 flex pt-1 pb-4 sm:-bottom-5 sm:-mb-5 sm:pb-5 flex-wrap gap-3 bg-[#0c0e13] text-[clamp(0.95rem,4vw,1.28rem)] *:flex-1 *:[font-size:inherit] *:whitespace-nowrap">{actions}</div>
      </section>
    </div>
  );
}
