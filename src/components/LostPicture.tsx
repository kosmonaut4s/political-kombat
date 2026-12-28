import { useRef } from 'react';
import { reviveStage, useStage } from '@/app/stage';
import { useFocus } from '@/hooks/useFocus';
import { useT } from '@/hooks/useT';

/**
 * Says that the graphics chip has taken the picture away, as phones do when another app comes to the front, and offers a way out when it does not come
 * back by itself. `note`: what happens meanwhile. `modal`: the way out lies above everything else, because without a picture there is nothing else to do.
 * `leave`: where to go when even a new canvas is refused, otherwise nobody would get out of there.
 */
export function LostPicture({ note, modal = false, className = '', leave }: { note: string; modal?: boolean; className?: string; leave?: () => void }) {
  const { lost, late, refused } = useStage(), t = useT();
  if (!lost) return null;
  const sheet = (
    <div className={`grid gap-2 border-l-4 border-signal bg-ink/90 py-3 ${modal ? 'w-[min(26rem,92vw)] px-4 text-center' : 'px-2 low:gap-1 low:py-1.5 low:text-[0.75rem]'} ${modal && late ? '' : className}`} data-testid="lost-picture">
      <p role="status" className="leading-snug">{t(late ? 'Das Bild kommt nicht von selbst zurück.' : 'Die Grafik wurde unterbrochen, das Bild kommt gleich zurück.')} {t(note)}</p>
      {refused && <p role="alert" className="leading-snug text-paper/80">{t('Der Browser gibt die Grafik noch nicht frei. Versuche es gleich noch einmal oder schließe andere Programme.')}</p>}
      {late && (modal ? <Focused leave={refused ? leave : undefined} /> : <Again slim />)}
    </div>
  );
  return modal && late ? <div className="absolute inset-0 z-50 grid place-items-center bg-ink/80 p-3" data-modal="">{sheet}</div> : sheet;
}
function Again({ slim = false }) { const t = useT(); return <button type="button" className={`btn btn-red ${slim ? 'px-2! low:text-[0.8rem]!' : ''}`} data-autofocus="" onClick={reviveStage}>{t('Bild neu aufbauen')}</button>; }
function Focused({ leave }: { leave?: () => void }) { const box = useRef<HTMLDivElement>(null), t = useT(); useFocus(box); return <div ref={box} className="grid gap-2"><Again />{leave && <button type="button" className="btn" onClick={leave}>{t('Kampf verlassen')}</button>}</div>; }
