import type { ReactNode } from 'react';
import { FilmFrame, FilmWait } from '@/components/FilmFrame';
import { STORY } from '@/game/modes/story';
import { useCutscene } from '@/hooks/useCutscene';
import { useT } from '@/hooks/useT';
import { tr } from '@/i18n';
import { fightFor, type Pick } from '@/store/run';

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

/** A scene of the story: the picture on the stage behind, the frame of the film in front of it. */
export function CutsceneView({ chapter, part, hero, onBack, onFail, children }: Props) {
  const c = STORY[chapter], t = useT();
  const film = useCutscene(async () => ({
    plan: (await import('@/game/modes/scenes')).SCENES[chapter][part], text: c[part].map((line) => tr(line)), arena: c.arena, hero, seed: 5 + chapter,
    // the rival wears what they will wear in the fight
    rival: fightFor({ mode: 'story', chapter, won: false }, hero, hero, c.arena).players[1],
  }), onFail);
  return (
    <FilmFrame
      film={film} onBack={onBack} backLabel="Zurück zur Kapitelliste"
      head={film.state !== 'loading' && <p className="label">{t('Kapitel {n}', { n: chapter + 1 })} <span className="text-mute">{t(c.title)}</span></p>}
      wait={<FilmWait arena={c.arena} label={t('Kapitel {n} von {total}', { n: chapter + 1, total: STORY.length })} title={c.title} />}
    >{children}</FilmFrame>
  );
}
