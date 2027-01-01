import { longestWord, roomFor } from '@/app/letters';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { marked } from '@/app/menuNav';
import { BallotMark } from '@/components/ui/BallotMark';
import { Screen } from '@/components/ui/Screen';
import { audio } from '@/game/audio/AudioManager';
import { ARENAS, getArena } from '@/game/arenas';
import type { ArenaId } from '@/game/arenas/types';
import { useMusic } from '@/hooks/useMusic';
import { arenaUrl } from '@/services/media';
import { type ArenaChoice, useRun } from '@/store/run';
import { useT } from '@/hooks/useT';

/** Choice of the arena before a fight, or the gallery of the main menu with `browse`. */
export function ArenaSelect({ browse = false }: { browse?: boolean }) {
  const go = useNavigate(), run = useRun(), [cur, setCur] = useState<ArenaChoice>(run.arena), t = useT();
  const shown = cur === 'random' ? null : getArena(cur);
  useMusic('select');
  // every place has a height of its own
  const look = (id: ArenaChoice) => { if (id !== cur) audio.play('uiArena', { rate: 0.8 + 0.07 * (ARENAS.findIndex((a) => a.id === id) + 1) }); setCur(id); };
  const confirm = () => {
    audio.play('uiFight');
    run.setArena(cur);
    if (browse) { run.setMode('versus'); void go('/auswahl'); return; }
    useRun.getState().begin();
    void go('/live');
  };
  const back = useCallback(() => void go(browse ? '/menue' : '/auswahl'), [go, browse]);
  const card = (id: ArenaChoice, name: string, i: number) => (
    <button
      key={id} type="button" className="arena-card slide" data-sound="none" style={{ '--i': i, '--room': roomFor(longestWord(t(name)), '88cqw') } as React.CSSProperties} aria-pressed={cur === id} data-arena={id} data-autofocus={cur === id ? '' : undefined}
      onFocus={(e) => { if (marked(e.currentTarget)) look(id); }}
      onClick={(e) => { if (cur === id && (e.detail === 0 || e.detail > 1)) confirm(); else look(id); }}
    >
      {id === 'random' ? <span className="grid size-full place-items-center bg-panel"><BallotMark on className="size-1/2 text-paper" /></span> : <img src={arenaUrl(id as ArenaId)} alt="" draggable={false} />}
      <span className="title">{t(name)}</span>
    </button>
  );
  const name = t(shown?.name ?? 'Losverfahren');
  return (
    <Screen title={browse ? 'Arena Select' : 'Tagungsort'} sub={browse ? 'Sechs Orte, sechs Stimmungen' : 'Wo wird debattiert?'} onBack={back}>
      <div className="absolute inset-0 -z-10 overflow-hidden bg-ink" aria-hidden="true">
        {ARENAS.map((a) => <img key={a.id} src={arenaUrl(a.id)} alt="" className="absolute inset-0 size-full object-cover transition-opacity duration-300" style={{ opacity: shown?.id === a.id ? 1 : 0 }} />)}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(8_9_12/0.75)_0%,rgb(8_9_12/0.05)_30%,rgb(8_9_12/0.35)_52%,rgb(8_9_12/0.96)_100%)]" />
      </div>
      <div className="scroll flex min-h-0 flex-1 flex-col justify-end gap-3 px-4 pb-4 sm:px-8" data-testid="arena-select">
        <div className="mt-auto max-w-2xl">
          <h2 className="title text-white drop-shadow-[0_3px_12px_#000]" style={{ fontSize: `min(clamp(1.6rem, min(9vh, 9.4vw), 4.4rem), ${roomFor(longestWord(name), '100vw - 2rem')})` }}>{name}</h2>
          <p className="label text-[1rem]" style={{ color: shown?.accent ?? '#dba945' }}>{shown ? `${t(shown.place)} · ${t(shown.light)}` : t('Der Zufall entscheidet')}</p>
          <p className="max-w-xl leading-snug text-paper/90">{shown ? t(shown.description) : t('Einer der sechs Orte wird gezogen, sobald der Kampf beginnt.')}</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="arena-cards">{ARENAS.map((a, i) => card(a.id, a.name, i))}{card('random', 'Zufall', 6)}</div>
          <button type="button" className="btn btn-red" data-sound="none" onClick={confirm} data-testid="confirm-arena">{t(browse ? 'Hier kämpfen' : 'Kampf beginnen')}</button>
        </div>
      </div>
    </Screen>
  );
}
