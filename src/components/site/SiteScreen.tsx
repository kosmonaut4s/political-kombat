import { useNavigate } from 'react-router';
import { Screen } from '@/components/ui/Screen';
import { beginAt } from '@/store/site';
import { SiteBoard } from './Site';
import { SiteSounds } from './SiteSounds';

/** The board as a page of its own: one address to keep open beside the game. */
export function SiteScreen() {
  const go = useNavigate();
  return (
    <Screen title="Baustelle" sub="Was neu ist und woran gerade gebaut wird" onBack={() => void go('/menue')}>
      <div className="scroll mx-auto w-full max-w-4xl flex-1 px-4 pb-8"><SiteBoard onGo={(to) => { beginAt(to); void go('/berlin'); }} onPath={(path) => void go(path)} /><SiteSounds /></div>
    </Screen>
  );
}
