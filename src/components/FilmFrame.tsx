import { type ReactNode, useCallback } from 'react';
import { Icon } from '@/components/ui/Icons';
import { getArena } from '@/game/arenas';
import type { ArenaId } from '@/game/arenas/types';
import { useBack } from '@/hooks/useBack';
import type { Film, FilmControls } from '@/hooks/useCutscene';
import { useT } from '@/hooks/useT';
import { arenaUrl } from '@/services/media';

interface Props {
  film: Film & FilmControls;
  /** which film this is, beside the button that leads back */
  head?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  /** what is shown while the scene is being built */
  wait?: ReactNode;
  /** what comes next, shown when the scene is over */
  children?: ReactNode;
}

/**
 * What stands in front of a film: bars, subtitles and keys. A tap, Enter or A goes on to the next paragraph, Escape or B to the end; before and
 * after the film they lead back.
 */
export function FilmFrame({ film: { state, line, paused, next, skip, pause }, head, onBack, backLabel = 'Zurück', wait, children }: Props) {
  const t = useT();
  useBack(useCallback(() => { if (state === 'playing') skip(); else onBack?.(); }, [state, skip, onBack]));
  return (
    <main className="film" data-testid="cutscene" data-state={state} data-paused={paused || undefined}>
      {state === 'loading' ? wait : (
        <>
          <div className="film-bars" aria-hidden="true" onClick={state === 'playing' ? next : undefined} />
          <p className="film-line" aria-live="polite">{line}</p>
          {state === 'playing' && (
            <div className="film-keys">
              <button type="button" className="icon-btn" aria-label={t(paused ? 'Fortsetzen' : 'Pause')} onClick={() => pause(!paused)} data-testid="scene-pause"><Icon name={paused ? 'play' : 'pause'} /></button>
              <button type="button" className="icon-btn" aria-label={t('Weiter')} autoFocus onClick={next} data-testid="scene-next"><Icon name="next" /></button>
              <button type="button" className="icon-btn" aria-label={t('Szene überspringen')} onClick={skip} data-testid="scene-skip"><Icon name="skip" /></button>
            </div>
          )}
          {paused && <p className="film-still title" role="status">{t('Unterbrechung')}</p>}
          {state === 'over' && children && <div className="film-end rise">{children}</div>}
        </>
      )}
      <div className="film-head">
        {onBack && <button type="button" className="icon-btn" data-sound="back" aria-label={t(backLabel)} onClick={onBack}><Icon name="back" /></button>}
        {head}
      </div>
    </main>
  );
}

/** What is shown while an arena is being built for a film. */
export function FilmWait({ arena, label, title }: { arena: ArenaId; label: string; title: string }) {
  const t = useT();
  return (
    <div className="film-wait">
      <img src={arenaUrl(arena)} alt="" className="drift" />
      <div><p className="label text-gold">{label}</p><h1 className="title metal">{t(title)}</h1><p className="label text-mute blink" role="status">{t('{arena} wird aufgebaut', { arena: t(getArena(arena).name) })}</p></div>
    </div>
  );
}
