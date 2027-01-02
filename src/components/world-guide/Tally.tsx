import { useEffect, useState } from 'react';
import { audio } from '@/game/audio/AudioManager';
import { useT } from '@/hooks/useT';
import { useSettings } from '@/store/settings';
import { useTally, wonBy } from '@/store/tally';
import { calm } from '@/world/fight/passerby';
import { berlin, cast, COUNT_TEXTS, hourOf, QUARTERS, quarterAt, ranked, type Result, turned } from '@/world/guide/quarters';
import { STORIES } from '@/world/guide/headlines';
import type { Heard } from '@/world/guide/poll';
import type { Others } from '@/world/online/Others';
import { Projection } from '@/world/view/Projection';
import type { WorldSession } from '@/world/WorldSession';
import { ink, TallyBars } from './TallyBox';

/** Seconds between two votes of the player, a little more than the server wants, and how many they have in an hour: see server/src/tally.js. */
const GAP = 10.5, MOST = 30;
/** Seconds after the full hour until the result is told: the last votes are still on their way. And how long it and a vote are to be read. */
const SETTLES = 4, READ = { result: 9, vote: 4 } as const;
/** What the city itself reports is no deed of the player. */
const NOT: ReadonlySet<Heard> = new Set<Heard>(['sunday', 'loved', 'hated']);
export type Counted = { won: Result; last: readonly number[]; hour: number } | { vote: number; place: number };

/** The projection of the districts in a city: counts what the player does, hangs the picture around the tower, and gives back what is news. `held`: something else has its place right now. */
export function useCount(world: WorldSession | null, others: Others | null, held: boolean): Counted | null {
  const [news, setNews] = useState<Counted | null>(null);
  useEffect(() => {
    const press = world?.press, shared = world?.view.shared; if (!world || !press || !shared) return;
    const { getState: now, setState: set } = useTally, { mover } = world, show = new Projection(world.view.world, shared, useSettings.getState().graphics.quality !== 'LOW', () => ({ tally: now().tally, won: wonBy(now()) }), () => world.now);
    let at = -Infinity, n = 0, hour = hourOf(world.now), due = 0, first = true, was: number | null = null, { preview } = now();
    const tell = () => { const { tally } = now(), won = wonBy(now()); if (!tally) return; setNews({ won, last: tally.last, hour: tally.hour }); audio.play('gong', { gain: 0.6 });
      // the walls of lamps have it too; a second sign beside this one would say the same
      if (!world.under.on && !calm(mover.x, mover.z)) { const [head, more] = STORIES.count[tally.hour % STORIES.count.length]; press.show({ deed: 'count', head, more, place: 'Fernsehturm' }); } };
    const hear = (what: Heard) => {
      const time = world.now, { tally, online } = now(); if (NOT.has(what) || !tally || calm(mover.x, mover.z) || time - at < GAP || n >= MOST) return; at = time; n++;
      const i = quarterAt(mover.x, mover.z), next = cast(tally, i); if (online) others?.vote(); else set({ tally: next });
      // only the first vote for a district is told: whoever does a lot somewhere knows it by then
      if (i !== was) { was = i; setNews({ vote: i, place: ranked(next.votes).indexOf(i) + 1 }); }
    };
    const extra = { update: (dt: number, x: number, z: number) => {
      const s = now(), h = hourOf(world.now), t = turned(s.tally, h); if (t !== s.tally) set({ tally: t });
      // the clock of the server is only known after a moment: what is then another hour is no news
      if (t.hour !== hour) { if (!first) due = SETTLES; hour = t.hour; n = 0; was = null; set({ preview: undefined }); preview = undefined; }
      if (now().preview !== preview) { preview = now().preview; if (preview !== undefined) tell(); }
      if (due > 0 && (due -= dt) <= 0) tell(); first = false; show.update(dt, x, z);
    } };
    press.ears.add(hear); world.extras.push(extra); if (others) { others.onTally = (tally) => { first = true; set(tally ? { tally, online: true } : { online: false }); }; if (others.tally) others.onTally(others.tally); }
    return () => { press.ears.delete(hear); world.extras.splice(world.extras.indexOf(extra), 1); if (others) others.onTally = null; show.dispose(); set({ tally: null, online: false, preview: undefined }); setNews(null); };
  }, [world, others]);
  useEffect(() => { if (!news || held) return; const n = window.setTimeout(() => setNews(null), ('vote' in news ? READ.vote : READ.result) * 1000); return () => clearTimeout(n); }, [news, held]);
  return news;
}

/** The result at the full hour, or for whom the player has just voted. */
export function CountChip({ c }: { c: Counted }) {
  const t = useT(), box = 'poll label pointer-events-auto w-[17.5rem] low:w-[14rem] animate-[slide_0.35s_ease-out] bg-ink/85 px-3 py-2 low:py-1 text-left text-[0.98rem] low:text-[0.86rem]';
  if ('vote' in c) return <div className={box} role="status" data-testid="vote" data-quarter={c.vote}><span className="block" style={{ color: ink(c.vote) }}>{t(COUNT_TEXTS.vote, { name: t(QUARTERS[c.vote].name) })}</span><span className="text-[0.86em] normal-case">{t(COUNT_TEXTS.rank, { n: c.place, all: QUARTERS.length })}</span></div>;
  const { won, last } = c, n = berlin(c.hour);
  return <div className={box} role="status" data-testid="count" data-won={String(won)}><span className="block">{t(COUNT_TEXTS.title, { n })}</span>
    <b className="block text-[1.15rem] leading-tight low:text-[1rem]" style={{ color: typeof won === 'number' ? ink(won) : 'var(--color-gold)' }}>{typeof won === 'number' ? t(COUNT_TEXTS.won, { name: t(QUARTERS[won].name) }) : t(won ? COUNT_TEXTS.all : COUNT_TEXTS.none)}</b>
    {won !== null && last.some(Boolean) && <span className="block low:hidden"><TallyBars votes={last} won={won} most={3} /></span>}
    <span className="mt-1 block text-[0.9rem] leading-tight normal-case low:text-[0.8rem]">{typeof won === 'number' ? t(COUNT_TEXTS.glows, { hue: t(QUARTERS[won].hue) }) : won ? t(COUNT_TEXTS.allMore, { n }) : t(COUNT_TEXTS.plain)}</span></div>;
}
