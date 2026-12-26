import { type ReactNode, useCallback } from 'react';
import { Icon } from '@/components/ui/Icons';
import { getArena } from '@/game/arenas';
import { STORY } from '@/game/modes/story';
import { useBack } from '@/hooks/useBack';
import { useCutscene } from '@/hooks/useCutscene';
import { arenaUrl } from '@/services/media';
import type { Pick } from '@/store/run';
import { useT } from '@/hooks/useT';

interface Props {
  chapter: number;
  part: 'before' | 'after';
  hero: Pick;
  onBack: () => void;
  /** there is no stage for it on this device */
  onFail: () => void;
  /** what comes next, shown when the scene is over */
  children: ReactNode;
}

/**
 * A scene of the story: the picture on the stage behind, bars and subtitles in front of it. A tap, Enter or A goes on to the next paragraph,
 * Escape or B to the end.
 */
export function CutsceneView({ chapter, part, hero, onBack, onFail, children }: Props) {
  const c = STORY[chapter], arena = getArena(c.arena), { state, line, paused, next, skip, pause } = useCutscene(chapter, part, hero, onFail), t = useT();
  useBack(useCallback(() => { if (state === 'playing') skip(); else onBack(); }, [state, skip, onBack]));
  return (
    <main className="film" data-testid="cutscene" data-state={state} data-paused={paused || undefined}>
      {state === 'loading' ? (
        <div className="film-wait">
          <img src={arenaUrl(c.arena)} alt="" className="drift" />
          <div><p className="label text-gold">{t('Kapitel {n} von {total}', { n: chapter + 1, total: STORY.length })}</p><h1 className="title metal">{t(c.title)}</h1><p className="label text-mute blink" role="status">{t('{arena} wird aufgebaut', { arena: t(arena.name) })}</p></div>
        </div>
      ) : (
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
          {state === 'over' && <div className="film-end rise">{children}</div>}
        </>
      )}
      <div className="film-head">
        <button type="button" className="icon-btn" data-sound="back" aria-label={t('Zurück zur Kapitelliste')} onClick={onBack}><Icon name="back" /></button>
        {state !== 'loading' && <p className="label">{t('Kapitel {n}', { n: chapter + 1 })} <span className="text-mute">{t(c.title)}</span></p>}
      </div>
    </main>
  );
}
