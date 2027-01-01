import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { useDevice } from '@/app/device';
import { useT } from '@/hooks/useT';
import { tr } from '@/i18n';
import { useGuide } from '@/store/guide';
import { useMapView } from '@/store/mapView';
import { useReach, useSigns } from '@/store/reach';
import { useScenes } from '@/store/scenes';
import type { Rivals } from '@/world/fight/Rivals';
import type { Job } from '@/world/guide/jobs';
import type { Others } from '@/world/online/Others';
import type { Atlas } from '@/world/plan/Atlas';
import { MiniMap as Drawing } from '@/world/plan/MiniMap';
import { litOf } from '@/world/plan/walked';
import { Whereabouts } from '@/world/plan/Whereabouts';
import { roomAt } from '@/world/under/area';
import { inClub, PARTY } from '@/world/under/club';
import { station } from '@/world/under/net';
import { trainsNear } from '@/world/under/trains';
import type { Navi } from '@/world/view/Navi';
import type { WorldSession } from '@/world/WorldSession';
import { type Rail, RailInfo, railOf } from './RailInfo';

interface Props { /** null while the plan is still on its way */ atlas: Atlas | null; world: WorldSession; rivals: Rivals | null; others: Others | null; where: string | null; onWhere(name: string | null): void; /** the job somebody is on */ job: Job | null; /** where a mission of another player leads */ goal(x: number, z: number): { x: number; z: number } | null; navi: Navi | null; onOpen(): void; /** the city itself, seen from above */ onAbove(): void }

/** The map in the corner. The world draws it along with its own pictures, so it stands still whenever the world does. */
export function MiniMap({ atlas, world, rivals, others, where, onWhere, job, goal, navi, onOpen, onAbove }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null), t = useT(), keys = useDevice((s) => s.device === 'keyboard'), [rail, setRail] = useState<Rail | null>(null);
  const signs = useSigns(useReach().signs), drawn = useRef<Drawing | null>(null);
  const task = useRef(job), leads = useRef(goal), shows = useRef(navi); useEffect(() => { task.current = job; leads.current = goal; shows.current = navi; }, [job, goal, navi]);
  useEffect(() => {
    if (!atlas) return;
    const el = canvas.current!, map = drawn.current = new Drawing(el, atlas), place = new Whereabouts(atlas.streets), sized = new ResizeObserver(() => map.resize(el.clientWidth, el.clientHeight));
    let asked = -Infinity;
    sized.observe(el);
    world.onFrame = (now) => {
      const { x, y, z, heading } = world.mover, deep = map.deep = world.under.on, { off } = useMapView.getState(), { beaten } = useScenes.getState(); map.trains = deep ? () => trainsNear(world.time, x, y, z, 170) : null;
      map.draw(x, z, heading, world.camera.facing, now, rivals?.places.filter((r) => !off.includes(beaten.includes(r.id) ? 'beaten' : 'rivals')) ?? [], beaten, off.includes('fellows') ? [] : others?.places, off.includes('robots') ? [] : world.view.life?.robots.seen, task.current?.leads(x, z) ?? world.view.life?.robots.lead ?? leads.current(x, z) ?? shows.current?.goal, off.includes('fest') ? null : world.fest?.spot, shows.current);
      if (now - asked > 250) { asked = now; const room = deep ? roomAt(x, y, z) : null; setRail(deep ? railOf(world, room) : null); onWhere(room ? (room.id ? `U ${tr(station(room.id).name)}` : `${tr('Tunnel')} ${room.line}`) : deep && inClub(x, y, z) ? tr(PARTY.title) : tr(place.at(x, z) ?? '') || null); }
    };
    return () => { world.onFrame = null; sized.disconnect(); map.dispose(); drawn.current = null; };
  }, [atlas, world, rivals, others, onWhere]);
  useEffect(() => { drawn.current?.dress(signs); }, [atlas, world, rivals, others, onWhere, signs]);
  const walked = useGuide((s) => s.walked), dark = useMapView((s) => s.off.includes('life'));
  useEffect(() => { if (drawn.current) drawn.current.lit = dark ? [] : litOf(walked); }, [atlas, world, rivals, others, onWhere, walked, dark]);
  return (
    <div className="mini" data-covers>
      {/* a second finger never makes a click while the first one walks */}
      <button type="button" className="mini-map" data-testid="mini-map" data-ready={!!atlas} aria-label={t('Karte öffnen')} onClick={onOpen} onPointerDown={(e: PointerEvent) => { if (!e.isPrimary) onOpen(); }}>
        <canvas ref={canvas} />{keys && <kbd className="key">P</kbd>}
      </button>
      <div className="mini-bar">
        {where && <p className="mini-where label" data-testid="world-where">{where}</p>}
        <button type="button" className="mini-above" data-testid="mini-above" aria-label={t('Stadt von oben')} title={t('Stadt von oben')} onClick={onAbove} onPointerDown={(e: PointerEvent) => { if (!e.isPrimary) onAbove(); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v9M8 8l4-5 4 5M4 19h16" /></svg>{keys && <kbd className="key">M</kbd>}
        </button>
      </div>
      {rail && <RailInfo rail={rail} />}
    </div>
  );
}
