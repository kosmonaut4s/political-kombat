import { type ReactNode, useCallback } from 'react';
import { Icon } from '@/components/ui/Icons';
import { getArena } from '@/game/arenas';
import { STORY } from '@/game/modes/story';
import { useBack } from '@/hooks/useBack';
import { useCutscene } from '@/hooks/useCutscene';
import { arenaUrl } from '@/services/media';
import type { Pick } from '@/store/run';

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
  const c = STORY[chapter], arena = getArena(c.arena), { state, line, paused, next, skip, pause } = useCutscene(chapter, part, hero, onFail);
  useBack(useCallback(() => { if (state === 'playing') skip(); else onBack(); }, [state, skip, onBack]));
  return (
    <main className="film" data-testid="cutscene" data-state={state} data-paused={paused || undefined}>
      {state === 'loading' ? (
        <div className="film-wait">
          <img src={arenaUrl(c.arena)} alt="" className="drift" />
          <div><p className="label text-gold">Kapitel {chapter + 1} von {STORY.length}</p><h1 className="title metal">{c.title}</h1><p className="label text-mute blink" role="status">{arena.name} wird aufgebaut</p></div>
        </div>
      ) : (
        <>
          <div className="film-bars" aria-hidden="true" onClick={state === 'playing' ? next : undefined} />
          <p className="film-line" aria-live="polite">{line}</p>
          {state === 'playing' && (
            <div className="film-keys">
              <button type="button" className="icon-btn" aria-label={paused ? 'Fortsetzen' : 'Pause'} onClick={() => pause(!paused)} data-testid="scene-pause"><Icon name={paused ? 'play' : 'pause'} /></button>
              <button type="button" className="icon-btn" aria-label="Weiter" autoFocus onClick={next} data-testid="scene-next"><Icon name="next" /></button>
              <button type="button" className="icon-btn" aria-label="Szene überspringen" onClick={skip} data-testid="scene-skip"><Icon name="skip" /></button>
            </div>
          )}
          {paused && <p className="film-still title" role="status">Unterbrechung</p>}
          {state === 'over' && <div className="film-end rise">{children}</div>}
        </>
      )}
      <div className="film-head">
        <button type="button" className="icon-btn" data-sound="back" aria-label="Zurück zur Kapitelliste" onClick={onBack}><Icon name="back" /></button>
        {state !== 'loading' && <p className="label">Kapitel {chapter + 1} <span className="text-mute">{c.title}</span></p>}
      </div>
    </main>
  );
}
