import { useEffect, useState } from 'react';
import { useT } from '@/hooks/useT';
import { type Brawl, LIFE } from '@/world/fight/Brawl';

/** How strong both still are while there is a fight in the street. */
export function BrawlBar({ brawl }: { brawl: Brawl }) {
  const t = useT(), [now, setNow] = useState<{ me: number; foe: number | null; tough: boolean; combo: string | null } | null>(null);
  useEffect(() => {
    const n = window.setInterval(() => {
      const { last, active } = brawl, next = brawl.visible ? { me: Math.round((brawl.hp / LIFE.most) * 100), foe: last && (active || last.hp <= 0) ? Math.round(Math.max(0, last.hp / last.most) * 100) : null, tough: !!last?.tough, combo: brawl.combo?.name ?? null } : null;
      setNow((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    }, 80);
    return () => clearInterval(n);
  }, [brawl]);
  if (!now) return null;
  const bar = (name: string, share: number, color: string) => (
    <div role="meter" aria-label={name} aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}><span className="label text-[0.8rem]">{name}</span><div className="h-2.5 -skew-x-12 border border-paper/40 bg-ink/80"><div className="h-full transition-[width] duration-150" style={{ width: `${share}%`, background: color }} /></div></div>
  );
  return <div className="pointer-events-none relative grid w-[min(20rem,70vw)] grid-cols-2 gap-3 bg-ink/60 px-3 py-1.5" data-testid="brawl">{bar(t('Du'), now.me, '#39e08c')}{now.foe !== null && bar(t(now.tough ? 'Härter als gedacht' : 'Gegner'), now.foe, now.tough ? '#ff3df0' : '#ff4a3d')}{now.combo && <div className="title absolute inset-x-0 top-full pt-1 text-center text-[1.3rem] text-gold" data-testid="brawl-combo" role="status">{t(now.combo)}!</div>}</div>;
}
