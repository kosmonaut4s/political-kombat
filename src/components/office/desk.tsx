import { locale } from '@/i18n';
import { type CSSProperties, type ReactNode, useRef, useState } from 'react';
import { audio } from '@/game/audio/AudioManager';
import { useT } from '@/hooks/useT';
import { type Item, type ItemKind, type Point, type Reason, type Reputation, type Reply, wrong } from '@/services/economy';
import { send } from '@/store/economy';

/** What the office can do with the city, while one stands in it. */
export interface City {
  shard: string | null; count: number | null;
  near(): { id: number; name: string }[]; here(): Point;
  /** closes the office and opens the large map to choose a place for the mission that is being written */ pick(): void;
  follow(nick: string): boolean; mute(id: number): void;
}
/** One thing at a time, and one line that says how it went. */
export interface Desk { said: string; busy: boolean; say(text: string): void; /** Gives back what the server has answered, or null when it was refused. */ run<T>(what: () => Promise<Reply<T>>, good?: string): Promise<T | null> }
export function useDesk(): Desk {
  const t = useT(), [said, say] = useState(''), [busy, setBusy] = useState(false), at = useRef(false);
  return { said, busy, say, run: async (what, good) => {
    // buttons stay as they are while it takes a moment: one that is switched off would lose the focus
    if (at.current) return null;
    at.current = true; setBusy(true);
    const r = await what(); at.current = false; setBusy(false);
    if (!r.ok) { say(wrong(r)); audio.play('noEnergy'); return null; }
    if (good !== undefined) say(t(good));
    return r.value;
  } };
}

export const KIND_NAMES: Readonly<Record<ItemKind, string>> = { skin: 'Kostüme', colour: 'Farben', pattern: 'Muster', accessory: 'Zubehör', emote: 'Gesten', title: 'Titel', upgrade: 'Vorteile' };
/** A small picture of every thing: a colour, a pattern, or a sign. */
const LOOKS: Readonly<Record<string, string | CSSProperties>> = {
  'skin-aktenwolf': '🐺', 'skin-amtsschimmel': '🐴', 'skin-stempelritter': '🛡️', 'skin-neonbaer': '🐻',
  'farbe-beamtenbeige': { background: '#c9b48c' }, 'farbe-haushaltsloch': { background: 'radial-gradient(#000 30%, #23202b)' }, 'farbe-ampelstoerung': { background: 'linear-gradient(#d3222f 33%, #e8b021 33% 66%, #2f9e4f 66%)' }, 'farbe-spreegruen': { background: 'linear-gradient(#5f7a3c, #2f4a35)' },
  'muster-karo': { background: 'repeating-conic-gradient(#ebe4d3 0 25%, #7a1f2a 0 50%) 0 0 / 14px 14px' }, 'muster-durchschlag': { background: 'linear-gradient(120deg, #f3c5cf 33%, #f5ea9c 33% 66%, #ebe4d3 66%)' }, 'muster-funkloch': { background: 'radial-gradient(circle, #0b0d12 32%, #22cdf5 36% 44%, #1b2430 48%) 0 0 / 18px 18px' }, 'muster-baustelle': { background: 'repeating-linear-gradient(45deg, #e8b021 0 8px, #14161b 8px 16px)' },
  'zubehoer-aktenkoffer': '💼', 'zubehoer-warnweste': '🦺', 'zubehoer-aluhut': '🎩', 'zubehoer-faxgeraet': '📠', 'zubehoer-pfandkrone': '👑',
  'emote-schulterzucken': '🤷', 'emote-stempeln': '📮', 'emote-warteschlange': '🎫', 'emote-jubel': '🙌', 'emote-nickerchen': '😴',
  'plus-akku': '🔋', 'plus-taxi': '🚕', 'plus-idee': '💡',
};
export function Look({ item }: { item: string }) {
  const look = LOOKS[item] ?? '📜';
  return <span className="grid size-12 shrink-0 place-items-center border border-edge bg-ink/70 text-2xl" style={typeof look === 'string' ? undefined : look} aria-hidden="true">{typeof look === 'string' ? look : ''}</span>;
}
export const nameOf = (items: readonly Item[], id: string): string => items.find((i) => i.id === id)?.name ?? id;
export const day = (ms: number): string => new Date(ms).toLocaleString(locale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const Stars = ({ of }: { of: Reputation | null | undefined }) => { const t = useT(); return <span className="text-gold">{of?.stars ? `★ ${of.stars.toFixed(1)} (${of.n})` : t('noch ohne Bewertung')}</span>; };
export const Bar = ({ share }: { share: number }) => <span className="mt-1 block h-2 bg-paper/15" aria-hidden="true"><i className="block h-full bg-gold" style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} /></span>;
export const Row = ({ children, testid }: { children: ReactNode; testid?: string }) => <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-edge py-2" data-testid={testid}>{children}</li>;
/** Buttons of the office are smaller than those of the menus: there are many of them. */
export const SMALL = 'btn min-h-[42px]! px-4! text-[1.02rem]!';

export const REASONS: Readonly<Record<Reason, string>> = { insult: 'Beleidigung', harassment: 'Belästigung', spam: 'Spam', cheating: 'Schummeln', other: 'Etwas anderes' };
/** What is wrong with a player, a mission or an offer. `what` goes to the server as it is. */
export function ReportForm({ what, desk, onDone }: { what: { what: 'player' | 'mission' | 'offer'; id?: string; nick?: string; city?: number }; desk: Desk; onDone(): void }) {
  const t = useT(), [reason, setReason] = useState<Reason>('insult'), [text, setText] = useState('');
  const go = async () => { if (await desk.run(() => send('/community/report', { ...what, reason, text: text.trim() }), 'Danke. Die Meldung liegt beim Admin.')) onDone(); };
  return (
    <div className="grid w-full gap-2 border-l-2 border-signal pl-3" data-testid="report">
      <div className="seg" role="group" aria-label={t('Grund')}>{(Object.keys(REASONS) as Reason[]).map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)}>{t(REASONS[r])}</button>)}</div>
      <textarea className="w-full bg-ink/70 p-2" rows={2} maxLength={300} value={text} aria-label={t('Was ist passiert? (freiwillig)')} placeholder={t('Was ist passiert? (freiwillig)')} onMouseDown={(e) => e.stopPropagation()} onChange={(e) => setText(e.target.value)} />
      <div className="flex flex-wrap gap-2"><button type="button" className={`${SMALL} btn-red`} data-testid="report-send" onClick={() => void go()}>{t('Meldung abschicken')}</button><button type="button" className={SMALL} onClick={onDone}>{t('Doch nicht')}</button></div>
    </div>
  );
}
/** Somebody disappears from the city. Whoever has no profile can only be hidden here, until the page is closed. */
export async function hide(desk: Desk, city: City, id: number): Promise<boolean> {
  let alone = false;
  const r = await desk.run(async () => {
    const r = await send('/community/hide', { city: id }); alone = !r.ok && (r.error === 'player' || r.error === 'token' || r.error === 'away');
    return alone ? { ok: true as const, value: {} } : r;
  }, 'Ausgeblendet. Ihr seht euch nicht mehr.');
  if (alone) { city.mute(id); desk.say('Ausgeblendet, bis Du die Seite schließt.'); }
  return !!r;
}
