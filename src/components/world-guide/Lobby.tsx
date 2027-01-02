import { type RefObject, useEffect, useRef, useState } from 'react';
import { audio } from '@/game/audio/AudioManager';
import { useT } from '@/hooks/useT';
import { metres, tr } from '@/i18n';
import { claim } from '@/store/economy';
import { useGuide } from '@/store/guide';
import { within } from '@/world/city/life';
import { BAGS, LOBBY } from '@/world/guide/lobby';
import { LobbyHunt } from '@/world/view/LobbyHunt';
import type { LightWalk } from '@/world/view/LightWalk';
import type { WorldSession } from '@/world/WorldSession';
import { covers } from './covers';
import { useNow } from './EnergyChip';
import './lobby.css';

/** Metres around a caught one that get light again, and around the heart of the district after the last one. */
const LIT = 42, ALL = 130;
interface Host { note(text: string | null): void; covered: RefObject<boolean>; walk: RefObject<LightWalk | null>; /** a film or a duel has the picture, or the admin looks at another stage */ off: boolean }
/** The lobby hunt in a city that has a government district: who was caught stands in the save, and the first time all seven are, it pays. */
export function useLobby(world: WorldSession | null, host: Host): LobbyHunt | null {
  const [hunt, setHunt] = useState<LobbyHunt | null>(null), does = useRef(host); useEffect(() => { does.current = host; });
  useEffect(() => {
    const shared = world?.view.shared; if (!world || !shared) return; const { mark } = useGuide.getState();
    const h = new LobbyHunt(world.view.world, shared, world.ground, useGuide.getState().bags, {
      me: () => { const { x, y, z } = world.mover; return { x, y, z, foot: !world.seated && !world.aboard && !world.coming && !world.cheats.fly }; },
      held: () => does.current.covered.current || !!world.brawl?.active, lens: world.camera.lens, covers,
      caught: (bag, n, all) => {
        const { bags, hunts } = useGuide.getState(), { x, z } = world.mover, { note, walk } = does.current; mark({ bags: [...bags, bag.id], ...(n === all && { hunts: hunts + 1 }) }); walk.current?.burst(x, z, LIT);
        if (n < all) { note(tr('Koffer {n} von {all}. Drin war: „{law}“', { n, all, law: tr(bag.law) })); return; }
        const end = tr('Alle sieben Koffer! Das Regierungsviertel hat seine Gesetze zurück.'); audio.play('combo'); audio.play('cheer'); walk.current?.burst(LOBBY.heart.x, LOBBY.heart.z, ALL); world.view.celebrate?.(x, z); note(end);
        if (!hunts) void claim('tale', true, 'lobby').then(({ n: paid, why }) => does.current.note(`${end} ${why ? tr(why) : tr('+{n} Credits', { n: paid })}`));
      },
      again: () => { mark({ bags: [] }); does.current.note('Die Aktenkoffer sind wieder unterwegs.'); },
    });
    world.extras.push(h); setHunt(h);
    return () => { const i = world.extras.indexOf(h); if (i >= 0) world.extras.splice(i, 1); h.dispose(); setHunt(null); };
  }, [world]);
  const { off } = host; useEffect(() => { if (hunt) hunt.off = off; }, [hunt, off]);
  return hunt;
}

/** Metres to the next one up to which its sign has the room of others on a small screen. */
const CLOSE = 45;
/** In the government district: how many are caught, and how far the next one is. A click leads there. */
export function LobbyChip({ hunt, world, onGo }: { hunt: LobbyHunt; world: WorldSession; onGo?(to: { x: number; z: number; name: string }): void }) {
  const t = useT(), n = useGuide((s) => s.bags.length), all = BAGS.length; useNow(300);
  const { x, z } = world.mover; if (within(LOBBY, x, z) < 0.5) return null;
  const next = hunt.hunt.nearest(x, z), rest = Math.ceil(hunt.hunt.rest), name = t('Lobby-Jagd');
  return <button type="button" className="label pointer-events-auto w-[15.5rem] low:w-[13.5rem] border-l-4 border-gold bg-ink/80 px-3 py-2 low:py-1 text-left text-[0.98rem] low:text-[0.86rem]" data-testid="lobby" data-near={(next && Math.hypot(next.x - x, next.z - z) < CLOSE) || undefined} data-done={n} disabled={!next || !onGo} onClick={() => next && onGo?.({ x: next.x, z: next.z, name })}>
    <span className="flex items-baseline justify-between gap-2"><span>{name}</span><b className="text-gold tabular-nums">{n}/{all}</b></span>
    <span className="my-1 flex gap-1" aria-hidden="true">{BAGS.map((b, i) => <svg key={b.id} viewBox="0 0 20 18" className={`h-4 w-[1.15rem] ${i < n ? 'fill-gold' : 'fill-paper/25'}`}><path fillRule="evenodd" d="M7 1h6v3h6v10H1V4h6zM8.500 2.500V4h3V2.500zM5 14h2v4H4v-1.500h1zM13 14h2v2.500h1V18h-3z" /></svg>)}</span>
    <span className="flex justify-between gap-2 text-[0.86rem] low:text-[0.8rem] text-paper/80" role="status"><span className="min-w-0 truncate">{t(next ? 'Fang die Koffer' : 'Kaffeepause')}</span><span className="shrink-0 tabular-nums">{next ? metres(Math.hypot(next.x - x, next.z - z), true) : `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`}</span></span>
  </button>;
}
