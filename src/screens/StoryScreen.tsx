import { useCallback, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { cinematics } from '@/app/liveMenu';
import { longestWord, roomFor } from '@/app/letters';
import { CutsceneView } from '@/components/CutsceneView';
import { BallotMark } from '@/components/ui/BallotMark';
import { Icon } from '@/components/ui/Icons';
import { Screen } from '@/components/ui/Screen';
import { getArena } from '@/game/arenas';
import { STORY_HERO, avatarName } from '@/game/characters/storyAvatar';
import { storyDone } from '@/game/modes/berlinGate';
import { isBoss } from '@/game/modes/opponents';
import { STORY, STORY_TITLE } from '@/game/modes/story';
import { useMusic } from '@/hooks/useMusic';
import { arenaUrl, portraitUrl } from '@/services/media';
import { useProgress } from '@/store/progress';
import { STORY_PICK, useRun } from '@/store/run';
import { useStoryAvatar } from '@/store/storyAvatar';
import { useSettings } from '@/store/settings';
import { useT } from '@/hooks/useT';

const rule = (c: (typeof STORY)[number]): string | undefined => c.twist?.label ?? (isBoss(c.opponent) ? 'Bosskampf: mehr Gesundheit und eine Wutphase pro Runde' : undefined);

/**
 * Chapter list and narrator. The text belongs to the narrator alone, no character is quoted. Where the device has a stage for it, the chapters
 * are told in scenes; otherwise, and with calm display, the same text is there to be read.
 */
export function StoryScreen() {
  // whoever was sent here from Berlin still reads why after the figure is made
  const entered = useStoryAvatar((s) => s.entered), { search } = useLocation();
  return entered ? <StoryChapters /> : <Navigate to={{ pathname: '/story/figur', search }} replace />;
}

function StoryChapters() {
  const go = useNavigate(), run = useRun(), done = useProgress((s) => s.story), solved = storyDone(done), avatar = useStoryAvatar((s) => s.avatar), t = useT();
  /** Somebody wanted to go to Berlin and was sent here instead. */
  const sentBack = useSearchParams()[0].has('berlin') && !solved;
  const after = run.run?.mode === 'story' && run.run.won ? run.run.chapter : null;
  const [cur, setCur] = useState(after ?? Math.min(done, STORY.length - 1)), [part, setPart] = useState<'list' | 'before' | 'after'>(after === null ? 'list' : 'after');
  const c = STORY[cur], last = cur === STORY.length - 1;
  const calm = useSettings((s) => s.graphics.reducedMotion), [film, setFilm] = useState(() => cinematics.allowed), noFilm = useCallback(() => setFilm(false), []), filmed = film && !calm && part !== 'list';
  useMusic('story');
  const back = useCallback(() => { if (part === 'list') void go('/menue'); else { useRun.setState({ run: null }); setPart('list'); } }, [go, part]);
  const fight = () => { run.setMode('story'); useRun.getState().begin(cur, filmed); void go('/live'); };
  /** With the last chapter Berlin opens, and the way leads on into it. A win that did not count has opened nothing. */
  const arrives = part === 'after' && last && solved, berlin = () => { useRun.setState({ run: null }); void go('/berlin'); };
  const paragraphs = part === 'after' ? c.after : c.before, ruled = rule(c);
  const note = part === 'before' ? ruled && t(ruled) : arrives && t('Mit dem gelösten Fall ist Berlin freigegeben: nachts und auf eigene Gefahr.');
  const onward = part === 'before' ? <button type="button" className="btn btn-red" data-autofocus="" autoFocus={filmed} data-sound="start" onClick={fight} data-testid="story-fight">{t('Zum Kampf')}</button>
    : arrives ? <button type="button" className="btn btn-red" data-autofocus="" autoFocus={filmed} onClick={berlin}>{t('Nach Berlin')}</button>
      : last ? <button type="button" className="btn btn-red" data-autofocus="" autoFocus={filmed} onClick={back}>{t('Sitzung schließen')}</button>
        : <button type="button" className="btn btn-red" data-autofocus="" autoFocus={filmed} onClick={() => { useRun.setState({ run: null }); setCur(cur + 1); setPart('before'); }}>{t('Nächstes Kapitel')}</button>;
  if (filmed) return <CutsceneView key={`${cur}-${part}`} chapter={cur} part={part} hero={STORY_PICK} onBack={back} onFail={noFilm}>{note && <p className="label rule">{note}</p>}{onward}</CutsceneView>;
  return (
    <Screen title={part === 'list' ? STORY_TITLE : c.title} sub={part === 'list' ? 'Ein Fall in zehn Kapiteln' : part === 'after' ? t('Kapitel {n} · abgeschlossen', { n: cur + 1 }) : t('Kapitel {n} von {total} · {arena}', { n: cur + 1, total: STORY.length, arena: t(getArena(c.arena).name) })} onBack={back}>
      <div className="absolute inset-0 -z-10 overflow-hidden bg-ink" aria-hidden="true"><img key={c.arena} src={arenaUrl(c.arena)} alt="" className="drift size-full object-cover" /><div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(8_9_12/0.95),rgb(8_9_12/0.72)_55%,rgb(8_9_12/0.35))]" /></div>
      {part === 'list' ? (
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-4 sm:px-14" data-testid="story">
          {sentBack && <p className="label mb-2 max-w-2xl border-l-4 border-gold pl-3 text-[1.05rem] text-gold" role="status">{t('Berlin ist noch gesperrt. Laut Geschäftsordnung erst alle zehn Kapitel, dann die Stadt.')}</p>}
          <ol className="scroll agenda min-h-0 max-w-2xl flex-1 content-start">
            {STORY.map((s, i) => {
              const open = i <= done, name = t(open ? s.title : 'Noch verschlossen');
              return (
                <li key={s.title}>
                  <button type="button" disabled={!open} className="agenda-row slide w-full disabled:opacity-45" style={{ '--i': i } as React.CSSProperties} data-autofocus={i === cur ? '' : undefined} onClick={() => { setCur(i); setPart('before'); }}>
                    <span className="label text-right text-[0.9rem] text-mute">{t('Kap. {n}', { n: i + 1 })}</span>
                    <span className="@container min-w-0"><span className="title block" style={{ fontSize: `min(clamp(1.2rem, min(4vh, 6.4vw), 2rem), ${roomFor(longestWord(name))})` }}>{name}</span>{open && <span className="label block text-[0.88rem] leading-tight text-mute">{t(getArena(s.arena).name)}{rule(s) ? ` · ${t(rule(s)!)}` : ''}</span>}</span>
                    {open ? <BallotMark on={i < done} className="mr-1 size-8" /> : <Icon name="lock" className="mr-2 size-6 text-mute" />}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <img src={portraitUrl(STORY_HERO)} alt="" className="size-14 border border-edge object-cover object-top" />
            <div><div className="label text-[0.88rem] text-mute">{t('Du ermittelst als')}</div><div className="title break-all text-2xl" data-testid="story-hero-name">{avatarName(avatar)}</div></div>
            <button type="button" className="btn low:px-4! low:text-[1.05rem]!" onClick={() => void go('/story/figur')}>{t('Figur bearbeiten')}</button>
            {solved && <button type="button" className="btn btn-red low:px-4! low:text-[1.05rem]!" onClick={berlin}>{t('Nach Berlin')}</button>}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col justify-end px-4 pb-5 sm:px-14">
          <div className="scroll max-w-2xl">
            {paragraphs.map((p, i) => <p key={i} className="slide mb-3 text-[clamp(1rem,2.9vh,1.3rem)] leading-relaxed text-paper" style={{ '--i': i * 6 } as React.CSSProperties}>{t(p)}</p>)}
            {note && <p className="label mb-3 border-l-4 border-gold pl-3 text-[1.05rem] text-gold">{note}</p>}
          </div>
          <div className="mt-2 flex flex-wrap gap-3">{onward}</div>
        </div>
      )}
    </Screen>
  );
}
