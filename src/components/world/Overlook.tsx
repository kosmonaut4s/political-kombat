import { useEffect, useRef } from 'react';
import { ARROW } from '@/world/plan/marks';
import type { WorldSession } from '@/world/WorldSession';

/** Where the player is while the city is seen from above. The camera keeps them in the middle, so this never has to go anywhere; it only turns and fades in and out with the flight. */
export function Overlook({ world }: { world: WorldSession }) {
  const me = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = me.current!, e = { update: () => { const { camera, mover } = world, high = Math.max(0, camera.high * 2.5 - 1.5); el.style.opacity = high.toFixed(2); if (high) el.style.rotate = `${camera.facing - mover.heading}rad`; } };
    world.extras.push(e); return () => { world.extras.splice(world.extras.indexOf(e), 1); };
  }, [world]);
  return <div ref={me} className="above-me" style={{ opacity: 0 }} aria-hidden="true" data-testid="above-me"><i /><svg viewBox="0 0 24 24"><path d={ARROW} /></svg></div>;
}
