import { useEffect, useRef } from 'react';
import { useDiary } from '@/store/diary';
import { calm } from '@/world/fight/passerby';
import { dayOf, LABELS } from '@/world/guide/bulletin';
import type { Heard } from '@/world/guide/poll';
import type { Others } from '@/world/online/Others';
import type { WorldSession } from '@/world/WorldSession';

/** Seconds until the same thing counts again, as on the server (server/src/daily.js); until the news may come after somebody has arrived: by then they know what the server says; and between two tries. */
const AGAIN = 10.5, FIRST = 12, TRY = 2;

/** Writes down what the player does, for the news of the next day, and shows those of this day on the first visit. `free`: nothing else has the place; `show`: false when there was no air for the studio, then it is tried again further on. */
export function useLage(world: WorldSession | null, others: Others | null, free: () => boolean, show: () => Promise<boolean>): void {
  const now = useRef({ free, show }); useEffect(() => { now.current = { free, show }; });
  useEffect(() => {
    const press = world?.press; if (!world || !press) return; const at = new Map<Heard, number>(), today = () => dayOf(world.now); let time = 0, next = FIRST, busy = false;
    const hear = (what: Heard) => { const { x, z } = world.mover; if (!LABELS[what] || calm(x, z) || world.now - (at.get(what) ?? -Infinity) < AGAIN) return; at.set(what, world.now); useDiary.getState().note(what, today()); others?.vote(what); };
    const extra = { update: (dt: number, x: number, z: number) => {
      if ((time += dt) < next || busy) return; next = time + TRY; const { seen, see } = useDiary.getState(), day = today(); if (seen === day) return;
      // whoever is here for the very first time has enough to look at
      if (!seen) { see(day); return; } if (calm(x, z) || !now.current.free()) return;
      busy = true; void now.current.show().then((done) => { if (!done) next = time + TRY * 4; }, () => { next = time + TRY * 30; }).finally(() => { busy = false; });
    } };
    press.ears.add(hear); world.extras.push(extra); if (others) { others.onDaily = (all) => useDiary.getState().hear(all); if (others.daily) others.onDaily(others.daily); }
    return () => { press.ears.delete(hear); world.extras.splice(world.extras.indexOf(extra), 1); if (others) others.onDaily = null; useDiary.getState().hear(null); };
  }, [world, others]);
}
