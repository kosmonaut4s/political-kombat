import { useEffect, useState } from 'react';
import { useT } from '@/hooks/useT';
import { useLife } from '@/store/life';
import { districtAt, meanOf, stageOf, STAGES } from '@/world/city/life';
import { percent } from './LifeBars';

/** In a district that is being brought back to life: how far it is. It leads to the page about it. */
export function LifeChip({ at, onOpen }: { at(): { x: number; z: number }; onOpen(): void }) {
  const t = useT(), { all, shown } = useLife(), [id, setId] = useState<string | null>(null);
  useEffect(() => { const look = () => { const { x, z } = at(); setId(districtAt(x, z)?.id ?? null); }, n = window.setInterval(look, 700); look(); return () => clearInterval(n); }, [at]);
  const d = all.find((e) => e.id === id); if (!d) return null;
  const levels = shown ?? d.levels, share = meanOf(levels), stage = stageOf(levels);
  return <button type="button" className="label pointer-events-auto w-60 border-l-4 border-gold bg-ink/80 px-3 py-2 text-left text-[0.98rem]" data-testid="life-chip" data-stage={stage} onClick={onOpen}>
    <span className="flex justify-between gap-3"><span>{t(STAGES[stage].name)}{shown && <span className="block text-[0.82rem] text-mute">{t('Vorschau')}</span>}</span><b className="text-gold tabular-nums">{percent(share).toLocaleString()} %</b></span>
    <span className="mt-1 block h-1.5 bg-paper/15" aria-hidden="true"><i className="block h-full bg-gradient-to-r from-[#ff3ea5] to-[#ffd76a] transition-[width] duration-1000" style={{ width: `${share * 100}%` }} /></span>
  </button>;
}
