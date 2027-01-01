import { metres } from '@/i18n';
import { useEffect, useState } from 'react';
import { useT } from '@/hooks/useT';
import type { Mission } from '@/services/economy';
import { dutyOf, goalOf } from '@/world/guide/duties';
import type { Others } from '@/world/online/Others';

const useTick = (ms: number) => { const [, set] = useState(0); useEffect(() => { const n = window.setInterval(() => set((v) => v + 1), ms); return () => clearInterval(n); }, [ms]); };
/** The missions somebody is on: how many places are done and how far the next one is. The title was written by a player and is not translated. */
export function MissionChip({ all, at }: { all: readonly Mission[]; at(): { x: number; z: number } }) {
  const t = useT(); useTick(400);
  const { x, z } = at();
  return all.map((m) => {
    const seen = m.part!.seen, goal = goalOf(dutyOf(m), x, z), d = goal ? Math.hypot(goal.x - x, goal.z - z) : 0;
    return <p key={m.id} className="label max-w-[min(20rem,60vw)] border-l-4 border-[#ff5fd2] bg-ink/80 px-3 py-1.5 text-[0.98rem]" data-testid="duty" role="status"><span className="block truncate">{m.title}</span>
      <span className="block text-[0.86rem] text-paper/80 tabular-nums">{seen.length > 1 && `${seen.filter(Boolean).length}/${seen.length} · `}{!goal ? t(m.type === 'fight' ? 'Gewinnen und im Bürgeramt melden' : 'Geschafft') : goal.r && d < goal.r ? t('Hier irgendwo. Such!') : metres(goal.r ? d - goal.r : d)}</span></p>;
  });
}
/** Metres within which another player gets a card. */
export const NEAR = 8;
/** Who stands here: from this one gets to hide and to report. */
export function PersonChip({ others, keys, onOpen }: { others: Others; keys: boolean; onOpen(): void }) {
  const t = useT(); useTick(500);
  const who = others.around(NEAR)[0]; if (!who) return null;
  return <button type="button" className="label pointer-events-auto flex max-w-[min(20rem,60vw)] items-center gap-2 bg-ink/70 px-3 py-1 text-[0.95rem]" data-testid="person-chip" aria-label={t('{name}: melden oder ausblenden', { name: who.name })} onClick={onOpen}><span className="truncate">{who.name}</span><span aria-hidden="true">⋯</span>{keys && <kbd className="key">X</kbd>}</button>;
}
