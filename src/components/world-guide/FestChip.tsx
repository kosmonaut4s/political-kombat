import { useT } from '@/hooks/useT';
import { PIG } from '@/world/plan/marks';
import type { WorldSession } from '@/world/WorldSession';
import { useNow } from './EnergyChip';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Metres up to which nobody needs to be led to it any more. */
const THERE = 60;

/** What happens in the city right now for everybody: where, how long, and how full the piggy bank is. A click leads there. */
export function FestChip({ world, onGo }: { world: WorldSession; onGo?(to: { x: number; z: number; name: string }): void }) {
  const t = useT(); useNow(250);
  const { fest, mover } = world, s = fest?.state, at = fest?.spot; if (!s || !at) return null;
  const { place, phase } = s, far = Math.hypot(at.x - mover.x, at.z - mover.z), live = phase === 'on', goes = onGo && far > THERE && (live || phase === 'soon');
  const says = phase === 'soon' ? t('Gleich geht es los') : live ? t(s.mine ? 'Mach es voll!' : 'Fang das Sparschwein!') : phase === 'won' ? t('Geschafft, voll!') : t('Ins Haushaltsloch gesprungen');
  return <button type="button" className="label pointer-events-auto w-max min-w-60 max-w-[min(20rem,78vw)] border-l-4 border-[#ffb640] bg-ink/80 px-3 py-2 text-left text-[0.98rem]" data-testid="fest" data-phase={phase} data-sum={s.sum} disabled={!goes} onClick={() => onGo?.({ x: place.x, z: place.z, name: place.name })}>
    <span className="flex items-center gap-2.5"><svg viewBox="0 0 24 24" className="size-7 shrink-0 fill-[#ffb640]" aria-hidden="true"><path fillRule="evenodd" d={PIG} /></svg>
      <span className="min-w-0"><span className="block whitespace-nowrap" role="status">{says}</span><span className="flex gap-2 text-[0.86rem] text-paper/80"><span className="truncate">{t(place.name)}</span>{far > THERE && <span className="shrink-0 tabular-nums">{far < 1000 ? `${Math.round(far / 10) * 10} m` : `${(far / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} km`}</span>}</span></span>
      {(live || phase === 'soon') && <b className={`ml-auto tabular-nums ${live && s.left < 30 ? 'text-signal' : 'text-[#ffb640]'}`}>{clock(s.left)}</b>}</span>
    {live && <span className="mt-1.5 block h-1.5 bg-paper/15" role="progressbar" aria-label={t('So voll ist es')} aria-valuemin={0} aria-valuemax={s.goal} aria-valuenow={s.sum}><i className="block h-full bg-gradient-to-r from-[#ff8a1f] to-[#ffe08a] transition-[width] duration-300" style={{ width: `${(s.sum / s.goal) * 100}%` }} /></span>}
    {s.test && <span className="mt-1 block text-[0.82rem] text-mute">{t('Vorschau')}</span>}
  </button>;
}
