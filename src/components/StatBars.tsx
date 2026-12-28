import type { CharacterStats } from '@/game/characters/types';
import { useT } from '@/hooks/useT';

const LABELS: [keyof CharacterStats, string][] = [
  ['health', 'Gesundheit'], ['strength', 'Kraft'], ['defense', 'Abwehr'], ['speed', 'Tempo'], ['attackSpeed', 'Schlagfolge'], ['combo', 'Kombos'], ['energy', 'Energie'], ['recovery', 'Erholung'],
];

/** Gameplay values from 1 to 10. They describe the game character, never the real person. */
export function StatBars({ stats, accent }: { stats: CharacterStats; accent: string }) {
  const t = useT();
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-x-5 gap-y-1.5">
      {LABELS.map(([k, label]) => (
        <div key={k} className="grid grid-cols-[5.7rem_1fr] items-center gap-2">
          <dt className="label text-[length:min(0.86rem,0.8rem/var(--label-em,1))] tracking-[0.04em]! whitespace-nowrap text-paper/80">{t(label)}</dt>
          <dd className="flex -skew-x-[20deg] gap-[2px]" aria-label={t('{n} von 10', { n: stats[k] })}>
            {Array.from({ length: 10 }, (_, i) => <i key={i} className="h-2.5 flex-1" style={{ background: i < stats[k] ? accent : '#2a2e37', filter: i < stats[k] ? `brightness(${0.75 + i * 0.05})` : undefined }} />)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
