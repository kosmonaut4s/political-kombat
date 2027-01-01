import { useEffect, useRef, useState } from 'react';
import { useT } from '@/hooks/useT';
import { DRIVES } from '@/world/play/drive';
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
  'boat-taxi': 'Wassertaxi', 'boat-police': 'Polizeiboot', tram: 'Straßenbahn', 'sky-car': 'Schwebewagen', 'sky-parcel': 'Paketdrohne', 'sky-ship': 'Luftschiff',
};
/** Speed and turbo. Written past React: it changes in every picture. `slim`: one low line for a phone, where the bars and the wheel are right behind it. */
export function Dials({ world, kind, slim = false }: { world: WorldSession; kind: Ride; slim?: boolean }) {
  const t = useT(), speed = useRef<HTMLElement>(null), tank = useRef<HTMLElement>(null), box = useRef<HTMLDivElement>(null), gear = useRef<HTMLElement>(null), revs = useRef<HTMLElement>(null);
  useEffect(() => {
    let raf = 0, was = -1;
    const draw = () => {
      raf = requestAnimationFrame(draw); const d = world.dials; if (!d) return;
      const kmh = Math.round(d.speed * 3.6); if (kmh !== was) speed.current!.textContent = String(was = kmh);
      if (gear.current) { gear.current.textContent = d.gear ? String(d.gear) : 'R'; revs.current!.style.transform = `scaleX(${d.revs.toFixed(3)})`; }
      tank.current!.style.transform = `scaleX(${d.tank.toFixed(3)})`; box.current!.dataset.state = d.burns ? 'turbo' : d.drifts ? 'drift' : 'drive';
    };
    draw(); return () => cancelAnimationFrame(raf);
  }, [world]);
  return (
    <div ref={box} className={`group border-gold bg-ink/75 text-center ${slim ? 'flex w-40 flex-wrap items-center justify-center gap-x-3 border-b-2 px-2 py-0.5' : 'w-44 border-b-4 px-3 py-1.5'}`} data-testid="dials" data-kind={kind} data-state="drive">
      <span className={slim ? 'sr-only' : 'label block text-[0.8rem] text-paper/75'}>{t(RIDE_NAMES[kind])}</span>
      <span className={`title leading-none tabular-nums ${slim ? 'text-xl' : 'text-3xl'}`}><b ref={speed}>0</b> <small className="label text-[0.85rem]">{t('km/h')}</small></span>
      {DRIVES[kind].gears > 1 && <span className={`flex items-center gap-2 ${slim ? 'flex-1' : 'mt-1'}`} role="img" aria-label={t('Gang und Drehzahl')}><b ref={gear} className="title w-4 text-lg leading-none text-gold">1</b><span className="block h-1 flex-1 overflow-hidden bg-paper/20"><i ref={revs} className="block h-full origin-left bg-gold" /></span></span>}
      <span hidden={kind === 'tram'} className={`block overflow-hidden bg-paper/20 ${slim ? 'mt-0.5 h-1 w-full' : 'mt-1.5 h-1.5'}`} role="img" aria-label={t('Turbo')}><i ref={tank} className="block h-full origin-left bg-[#4fe3ff] group-data-[state=turbo]:bg-signal" /></span>
    </div>
  );
}
