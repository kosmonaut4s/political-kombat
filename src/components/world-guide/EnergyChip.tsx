import { useEffect, useState } from 'react';
import { useT } from '@/hooks/useT';
import { ENERGY, energyAt, minutesTo, useEnergy } from '@/store/energy';

/** The time, again every few seconds: energy grows while nobody does anything. */
export function useNow(every = 5000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const n = window.setInterval(() => setNow(Date.now()), every); return () => clearInterval(n); }, [every]);
  return now;
}
/** How much strength for fights is left. */
export function EnergyChip() {
  const t = useT(), charge = useEnergy(), now = Math.max(useNow(), charge.at), much = Math.floor(energyAt(charge, now)), low = much < ENERGY.fight;
  return (
    <span className="label relative overflow-hidden bg-ink/70 px-3 py-1 text-[0.95rem] tabular-nums portrait:px-2" data-testid="world-energy" data-energy={much} title={much < ENERGY.most ? t('Voll in {n} Minuten', { n: minutesTo(charge, ENERGY.most, now) }) : undefined}>
      <i className={`absolute inset-x-0 bottom-0 h-[3px] origin-left ${low ? 'bg-signal' : 'bg-[#4fe3ff]'}`} style={{ transform: `scaleX(${much / ENERGY.most})` }} aria-hidden="true" />
      <span className={low ? 'text-signal' : 'text-[#9df0ff]'}><span aria-hidden="true">⚡ </span><span className="sr-only">{t('Energie')} </span>{much}</span>
    </span>
  );
}
