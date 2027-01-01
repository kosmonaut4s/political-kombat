import type { Device } from '@/game/input/InputManager';
import { useT } from '@/hooks/useT';
import { type Emote, EMOTES } from '@/world/actor/wear';
import { NEAR } from '@/world/guide/bear';
import { FEST_TEXTS } from '@/world/guide/fests';
import { GATES } from '@/world/guide/vote';
import { FEST_ICONS } from '@/world/plan/marks';
import type { WorldSession } from '@/world/WorldSession';
import { useNow } from './EnergyChip';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Metres up to which nobody needs to be led to it any more. */
const THERE = 60;

/** Metres from a vote or the hole from which on it is said what to do next. */
const AT_DOORS = 45;
/** In the light of the three doors; the words stand beside them. */
const INK = ['text-[#4fe3ff]', 'text-[#ff8ad6]', 'text-[#ffd98a]'];

/** The law that was voted for and still holds for everybody in the city. */
function LawChip({ world }: { world: WorldSession }) {
  const t = useT(), now = world.fest?.law; if (!now) return null;
  return <div className="label pointer-events-auto low:order-last w-max max-w-[min(25rem,80vw)] low:max-w-[min(18rem,34vw)] border-l-4 border-[#4fe3ff] bg-ink/80 px-3 py-2 text-left text-[0.98rem]" data-testid="law" data-law={now.law.id} data-power={now.power}>
    <span className="flex items-center gap-2.5"><span className="w-7 shrink-0 text-center text-[1.7rem] font-bold leading-none text-[#4fe3ff]" aria-hidden="true">§</span>
      <span className="min-w-0"><span className="block">{t(now.law.name)}</span><span className="block text-[0.86rem] text-paper/80">{t(now.power < 1 ? 'Gilt zur Hälfte' : 'Gilt für alle')}. {t(now.law.holds)}</span></span>
      <b className="ml-auto shrink-0 pl-2 tabular-nums text-[#4fe3ff]">{clock(now.left)}</b></span>
  </div>;
}

/** What happens in the city right now for everybody: what and where, how long, and how much is still missing. A click leads there; right in front of the bear it makes the move that is on. */
export function FestChip({ world, device, onEmote, onGo }: { world: WorldSession; device: Device; onEmote?(e: Emote): void; onGo?(to: { x: number; z: number; name: string }): void }) {
  const t = useT(); useNow(250);
  const { fest, mover } = world, s = fest?.state, at = fest?.spot; if (!s || !at) return <LawChip world={world} />;
  const { place, phase, kind } = s, text = FEST_TEXTS[kind], far = Math.hypot(at.x - mover.x, at.z - mover.z), live = phase === 'on', goes = onGo && far > THERE && (live || phase === 'soon'), move = onEmote && far < NEAR ? s.move : undefined, /* there the name of the law stands over the doors, and a phone has no room to say it twice */ doors = !!s.vote && far < AT_DOORS;
  const says = move ? t('Mach nach: {move}', { move: t(move.name) }) : phase === 'soon' ? t('Gleich geht es los') : live ? t(s.vote && doors ? (s.vote.has ? 'Jetzt durch eine Tür!' : 'Hol Dir eine Meinung in der Lobby!') : s.gold ? 'Wirf das Gold ins Loch!' : s.gold === false && far < AT_DOORS ? 'Heb einen Goldbarren auf!' : s.mine ? text.more : text.go) : t(phase === 'won' ? text.full : text.gone);
  return <><button type="button" className="label pointer-events-auto low:order-last w-max min-w-60 max-w-[min(25rem,80vw)] low:min-w-0 low:max-w-[min(18rem,34vw)] border-l-4 border-[#ffb640] bg-ink/80 px-3 py-2 text-left text-[0.98rem]" data-testid="fest" data-phase={phase} data-kind={kind} data-sum={s.sum} data-move={move?.id} disabled={!goes && !move} onClick={() => (move ? onEmote?.(move) : onGo?.({ x: place.x, z: place.z, name: place.name }))}>
    <span className="flex items-center gap-2.5">{move ? <span className="w-9 shrink-0 text-center text-[1.9rem] leading-none" aria-hidden="true">{move.icon}</span> : <svg viewBox="0 0 24 24" className="size-7 shrink-0 fill-[#ffb640]" aria-hidden="true"><path fillRule="evenodd" d={FEST_ICONS[kind]} /></svg>}
      <span className="min-w-0"><span className={move ? 'block whitespace-nowrap' : 'block'} role="status">{says}</span><span className={`flex gap-2 text-[0.86rem] text-paper/80${doors ? ' low:hidden' : ''}`}>{move && device === 'keyboard' ? <span><kbd className="key">G</kbd> {t('dann')} <kbd className="key">{EMOTES.indexOf(move) + 1}</kbd></span> : <span className="truncate">{t(move ? 'Hier tippen' : place.name)}</span>}{far > THERE && <span className="shrink-0 tabular-nums">{far < 1000 ? `${Math.round(far / 10) * 10} m` : `${(far / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} km`}</span>}</span></span>
      {(live || phase === 'soon') && <b className={`ml-auto shrink-0 pl-2 tabular-nums ${live && s.left < 30 ? 'text-signal' : 'text-[#ffb640]'}`}>{clock(s.left)}</b>}</span>
    {s.vote && phase !== 'lost' && <span className="mt-1 block text-[0.86rem]"><span className={`block text-paper/90${doors ? ' low:hidden' : ''}`}>{t(s.vote.law.name)}</span>{phase !== 'soon' && <span className="flex gap-3 tabular-nums" data-testid="votes">{GATES.map((g, i) => <span key={g} className={INK[i]}>{t(g)} {s.vote!.votes[i]}</span>)}</span>}</span>}
    {live && <span className="mt-1.5 block h-1.5 bg-paper/15" role="progressbar" aria-label={t(text.bar)} aria-valuemin={0} aria-valuemax={s.goal} aria-valuenow={s.sum}><i className="block h-full bg-gradient-to-r from-[#ff8a1f] to-[#ffe08a] transition-[width] duration-300" style={{ width: `${(s.sum / s.goal) * 100}%` }} /></span>}
    {s.test && <span className="mt-1 block text-[0.82rem] text-mute">{t('Vorschau')}</span>}
  </button>{s.vote && phase === 'won' ? null : <LawChip world={world} />}</>;
}
