import { type RefObject, useEffect, useState } from 'react';
import { audio } from '@/game/audio/AudioManager';
import { useT } from '@/hooks/useT';
import { useGuide } from '@/store/guide';
import { useSettings } from '@/store/settings';
import { calm } from '@/world/fight/passerby';
import { type Change, type Heard, Institute, regardOf, TIERS, tierOf } from '@/world/guide/poll';
import { Ballots } from '@/world/view/Ballots';
import type { WorldSession } from '@/world/WorldSession';
import { PollBar } from './PollBar';

/** Seconds a result is to be read. */
const READ = 5.5;
/** What Berlin thinks of the player: what they do goes to the institute, what it finds out goes into the save, and to everybody in the street. Gives back the newest result for as long as it is news. */
export function usePoll(world: WorldSession | null, covered: RefObject<boolean>): Change | null {
  const [news, setNews] = useState<Change | null>(null);
  useEffect(() => {
    const press = world?.press, crowd = world?.view.people?.crowd; if (!world || !press || !crowd) return;
    const institute = new Institute(), { mover } = world, votes = new Ballots(world.view.world, useSettings.getState().graphics.quality !== 'LOW', () => mover, world.camera.lens); crowd.regard = regardOf(useGuide.getState().poll);
    const tell = (c: Change & { day?: number }) => {
      useGuide.getState().mark({ poll: c.to, ...(c.day && { sunday: c.day }) }); crowd.regard = regardOf(c.to); setNews(c); const was = tierOf(c.from), is = tierOf(c.to); if (is !== was) audio.play(is > was ? 'combo' : 'ooh', { gain: 0.7 });
      if (c.sunday) press.report('sunday'); else if (is > was && is === TIERS.length - 1) press.report('loved'); else if (is < was && !is) press.report('hated');
    };
    const hear = (what: Heard) => { if (what === 'wave') crowd.greet(); if (calm(mover.x, mover.z)) return; const c = institute.hear(what, useGuide.getState().poll); if (c) tell(c); };
    press.ears.add(hear); crowd.onUpset = hear; crowd.onShow = (who, likes) => votes.cast(who, likes);
    const extra = { update: (dt: number, x: number, z: number) => { votes.update(dt); if (covered.current || calm(x, z)) return; const { poll, sunday } = useGuide.getState(), c = institute.update(dt, poll, new Date(), sunday); if (c) tell(c); } }; world.extras.push(extra);
    return () => { press.ears.delete(hear); crowd.onUpset = crowd.onShow = null; crowd.regard = 0; world.extras.splice(world.extras.indexOf(extra), 1); votes.dispose(); setNews(null); };
  }, [world, covered]);
  useEffect(() => { if (!news) return; const n = window.setTimeout(() => setNews(null), READ * 1000); return () => clearTimeout(n); }, [news]);
  return news;
}

/** The newest result. */
export function PollChip({ c }: { c: Change }) {
  const t = useT(), by = c.to - c.from;
  return <div className="poll label pointer-events-auto w-[17.5rem] low:w-[14rem] animate-[slide_0.35s_ease-out] bg-ink/85 px-3 py-2 low:py-1 text-left text-[0.98rem] low:text-[0.86rem]" role="status" data-testid="poll" data-n={c.to}>
    <span className="flex items-baseline gap-2"><span>{t('Umfrage')}</span><b className="ml-auto whitespace-nowrap text-[1.25rem] low:text-[1.05rem] text-gold tabular-nums">{c.to} %</b>{by !== 0 && <b className={`whitespace-nowrap tabular-nums ${by > 0 ? 'text-[#5ef0a0]' : 'text-[#ff5a6a]'}`}>{by > 0 ? '▲' : '▼'} {Math.abs(by)}</b>}</span>
    <PollBar n={c.to} from={c.from} />
    <span className="flex flex-wrap justify-between gap-x-3 pt-0.5 text-[0.82rem] leading-tight"><span className="text-gold">{t(TIERS[tierOf(c.to)].name)}</span><span className="text-paper/60 low:hidden">{t('Fehlertoleranz: 100 %')}</span></span><span className="mt-1 low:mt-0 block text-[0.9rem] low:text-[0.8rem] leading-tight normal-case">{t(c.why)}</span>
  </div>;
}
