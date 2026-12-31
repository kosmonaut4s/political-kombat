import { metres } from '@/i18n';
import { useEffect, useState } from 'react';
import { useT } from '@/hooks/useT';
import type { Atlas } from '@/world/plan/Atlas';
import { Navi } from '@/world/view/Navi';
import type { WorldSession } from '@/world/WorldSession';
import { useNow } from './EnergyChip';

/** The navigation of a city that has a plan; `say` tells somebody that they have arrived. It is null until the plan is there. */
export function useNavi(world: WorldSession | null, atlas: Atlas | null, say: (place: string) => void): Navi | null {
  const [navi, setNavi] = useState<Navi | null>(null), [, tell] = useState(0);
  useEffect(() => {
    if (!world || !atlas) return;
    const n = new Navi(atlas.streets, world.ground, atlas.rules, { heading: () => (world.dials ? world.mover.heading : null), roads: () => world.view.cars?.traffic?.roads ?? null }); world.view.world.add(n.group); world.extras.push(n);
    n.onChange = () => tell((c) => c + 1); n.onArrive = (g) => say(g.name); setNavi(n);
    return () => { const i = world.extras.indexOf(n); if (i >= 0) world.extras.splice(i, 1); n.dispose(); setNavi(null); };
  }, [world, atlas, say]);
  return navi;
}

const SOON = { left: 'In {n} m links', right: 'In {n} m rechts', back: 'In {n} m wenden' } as const, NOW = { left: 'Jetzt links', right: 'Jetzt rechts', back: 'Jetzt wenden' } as const;
/** Metres to a turn from which on it is now, and radians beside the way from which on somebody goes the wrong way. */
const AT = 12, WRONG = 2.2;

/** Where to go next, how far it still is, and a button that ends it. */
export function NaviChip({ navi, world }: { navi: Navi; world: WorldSession }) {
  const t = useT(); useNow(200);
  const h = navi.hint(world.mover.heading), { goal } = navi; if (!h || !goal) return null;
  const { turn } = h, says = Math.abs(h.aside) > WRONG && h.left > 25 ? t('Bitte wenden') : !turn ? t('Geradeaus') : h.ahead < AT ? t(NOW[turn.way]) : t(SOON[turn.way], { n: Math.round(h.ahead / 10) * 10 });
  return (
    <div className="flex max-w-[min(22rem,80vw)] items-center portrait:mt-7 gap-3 border-l-4 border-[#c8ff4d] bg-ink/80 py-2 pr-2 pl-3" data-testid="navi" data-left={Math.round(h.left)}>
      {/* it turns with whoever walks: up is straight on */}
      <svg viewBox="0 0 24 24" className="size-7 shrink-0 fill-[#c8ff4d]" style={{ rotate: `${-h.aside}rad` }} aria-hidden="true"><path d="M12 2l8 18-8-4.500L4 20z" /></svg>
      <p className="label min-w-0 text-[0.98rem]"><span className="block tabular-nums" role="status">{says}{turn?.name && says !== t('Bitte wenden') && <span className="block truncate text-[0.86rem]">{t(turn.name)}</span>}</span><span className="flex gap-2 text-[0.86rem] text-paper/80"><span className="truncate">{t(goal.name)}</span><span className="shrink-0 tabular-nums">{metres(h.left)}</span></span></p>
      <button type="button" className="icon-btn pointer-events-auto ml-auto shrink-0" data-testid="navi-stop" aria-label={t('Route beenden')} title={t('Route beenden')} onClick={() => navi.stop()}>×</button>
    </div>
  );
}
