import type { Device } from '@/game/input/InputManager';
import { useT } from '@/hooks/useT';
import { type Emote, EMOTES } from '@/world/actor/wear';
import { NEAR } from '@/world/guide/bear';
import { FEST_TEXTS } from '@/world/guide/fests';
import { FEST_ICONS } from '@/world/plan/marks';
import type { WorldSession } from '@/world/WorldSession';
import { useNow } from './EnergyChip';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Metres up to which nobody needs to be led to it any more. */
const THERE = 60;

/** What happens in the city right now for everybody: what and where, how long, and how much is still missing. A click leads there; right in front of the bear it makes the move that is on. */
export function FestChip({ world, device, onEmote, onGo }: { world: WorldSession; device: Device; onEmote?(e: Emote): void; onGo?(to: { x: number; z: number; name: string }): void }) {
  const t = useT(); useNow(250);
  const { fest, mover } = world, s = fest?.state, at = fest?.spot; if (!s || !at) return null;
  const { place, phase, kind } = s, text = FEST_TEXTS[kind], far = Math.hypot(at.x - mover.x, at.z - mover.z), live = phase === 'on', goes = onGo && far > THERE && (live || phase === 'soon'), move = onEmote && far < NEAR ? s.move : undefined;
  const says = move ? t('Mach nach: {move}', { move: t(move.name) }) : phase === 'soon' ? t('Gleich geht es los') : live ? t(s.mine ? text.more : text.go) : t(phase === 'won' ? text.full : text.gone);
  return <button type="button" className="label pointer-events-auto low:order-last w-max min-w-60 max-w-[min(25rem,80vw)] low:min-w-0 low:max-w-[min(18rem,34vw)] border-l-4 border-[#ffb640] bg-ink/80 px-3 py-2 text-left text-[0.98rem]" data-testid="fest" data-phase={phase} data-kind={kind} data-sum={s.sum} data-move={move?.id} disabled={!goes && !move} onClick={() => (move ? onEmote?.(move) : onGo?.({ x: place.x, z: place.z, name: place.name }))}>
    <span className="flex items-center gap-2.5">{move ? <span className="w-9 shrink-0 text-center text-[1.9rem] leading-none" aria-hidden="true">{move.icon}</span> : <svg viewBox="0 0 24 24" className="size-7 shrink-0 fill-[#ffb640]" aria-hidden="true"><path fillRule="evenodd" d={FEST_ICONS[kind]} /></svg>}
      <span className="min-w-0"><span className={move ? 'block whitespace-nowrap' : 'block'} role="status">{says}</span><span className="flex gap-2 text-[0.86rem] text-paper/80">{move && device === 'keyboard' ? <span><kbd className="key">G</kbd> {t('dann')} <kbd className="key">{EMOTES.indexOf(move) + 1}</kbd></span> : <span className="truncate">{t(move ? 'Hier tippen' : place.name)}</span>}{far > THERE && <span className="shrink-0 tabular-nums">{far < 1000 ? `${Math.round(far / 10) * 10} m` : `${(far / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} km`}</span>}</span></span>
      {(live || phase === 'soon') && <b className={`ml-auto shrink-0 pl-2 tabular-nums ${live && s.left < 30 ? 'text-signal' : 'text-[#ffb640]'}`}>{clock(s.left)}</b>}</span>
    {live && <span className="mt-1.5 block h-1.5 bg-paper/15" role="progressbar" aria-label={t(text.bar)} aria-valuemin={0} aria-valuemax={s.goal} aria-valuenow={s.sum}><i className="block h-full bg-gradient-to-r from-[#ff8a1f] to-[#ffe08a] transition-[width] duration-300" style={{ width: `${(s.sum / s.goal) * 100}%` }} /></span>}
    {s.test && <span className="mt-1 block text-[0.82rem] text-mute">{t('Vorschau')}</span>}
  </button>;
}
