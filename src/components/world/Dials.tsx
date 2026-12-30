import { useEffect, useRef, useState } from 'react';
import { useT } from '@/hooks/useT';
import type { Ride } from '@/world/play/seat';
import type { WorldSession } from '@/world/WorldSession';

/** What the player drives, as soon as they sit in it. */
export function useRiding(world: WorldSession | null): Ride | null {
  const [kind, setKind] = useState<Ride | null>(null);
  useEffect(() => { if (!world) return; const n = window.setInterval(() => setKind(world.dials?.kind ?? null), 120); return () => { clearInterval(n); setKind(null); }; }, [world]);
  return kind;
}
/** What it is called. */
export const RIDE_NAMES: Readonly<Record<Ride, string>> = {
  scooter: 'E-Scooter', bike: 'E-Bike', moto: 'Motorrad', hover: 'Schwebebike', 'car-taxi': 'Taxi', 'car-sedan': 'Dienstwagen', 'car-racer': 'Rennwagen', 'car-van': 'Lieferwagen', 'car-limo': 'Kanzlerlimousine',
  'car-patrol': 'Streifenwagen', 'car-bus': 'Linienbus', 'car-retro': 'Retro-Kleinwagen', 'car-sweeper': 'Kehrmaschine', 'car-stage': 'Wahlkampfwagen',
};
/** Speed and turbo. Written past React: it changes in every picture. */
export function Dials({ world, kind }: { world: WorldSession; kind: Ride }) {
  const t = useT(), speed = useRef<HTMLElement>(null), tank = useRef<HTMLElement>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0, was = -1;
    const draw = () => {
      raf = requestAnimationFrame(draw); const d = world.dials; if (!d) return;
      const kmh = Math.round(d.speed * 3.6); if (kmh !== was) speed.current!.textContent = String(was = kmh);
      tank.current!.style.transform = `scaleX(${d.tank.toFixed(3)})`; box.current!.dataset.state = d.burns ? 'turbo' : d.drifts ? 'drift' : 'drive';
    };
    draw(); return () => cancelAnimationFrame(raf);
  }, [world]);
  return (
    <div ref={box} className="group w-44 border-b-4 border-gold bg-ink/75 px-3 py-1.5 text-center" data-testid="dials" data-kind={kind} data-state="drive">
      <span className="label block text-[0.8rem] text-paper/75">{t(RIDE_NAMES[kind])}</span>
      <span className="title text-3xl leading-none tabular-nums"><b ref={speed}>0</b> <small className="label text-[0.85rem]">km/h</small></span>
      <span className="mt-1.5 block h-1.5 overflow-hidden bg-paper/20" role="img" aria-label={t('Turbo')}><i ref={tank} className="block h-full origin-left bg-[#4fe3ff] group-data-[state=turbo]:bg-signal" /></span>
    </div>
  );
}
