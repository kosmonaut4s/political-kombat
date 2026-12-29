import { type ReactNode, useLayoutEffect, useRef } from 'react';
import type { CharacterConfig } from '@/game/characters/types';
import type { MatchStats } from '@/components/hud/HudController';
import { portraitUrl } from '@/services/media';
import { useT } from '@/hooks/useT';

interface Props { chars: [CharacterConfig, CharacterConfig]; names: [string, string]; wins: [number, number]; winner: number; stats: MatchStats; note?: string; /** what the win has brought */ credits?: number; /** told which share of the screen the sheet takes up at the lower edge */ onCover?: (share: number) => void; children: ReactNode }

/** Result screen in the style of an election night. */
export function Results({ chars, names, wins, winner, stats, note, credits = 0, onCover, children }: Props) {
  const sheet = useRef<HTMLDivElement>(null), t = useT();
  useLayoutEffect(() => {
    const measure = () => onCover?.(Math.min(0.88, ((sheet.current?.offsetHeight ?? 0) + 12) / innerHeight));
    measure(); addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, [onCover]);
  const rows: [string, [number, number]][] = [['Schaden', stats.damage], ['Treffer', stats.hits], ['Längste Kombo', stats.best], ['Geblockt', stats.blocked], ['Spezialangriffe', stats.specials], ['Konter', stats.parries]];
  return (
    <div className="absolute inset-0 z-30 flex items-end justify-center bg-[linear-gradient(180deg,transparent_10%,rgb(8_9_12/0.9)_70%)] p-3 pb-[calc(var(--safe-b)+0.8rem)] sm:p-6" data-modal="" data-testid="results">
      <div ref={sheet} className="sheet rise scroll max-h-full w-full max-w-4xl px-4 py-4 sm:px-7">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6">
          <h2 className="title metal min-w-0 wrap-anywhere text-[clamp(1.7rem,7vh,3.2rem)]">{winner < 0 || winner > 1 ? t('Keine Mehrheit') : t('Mehrheit für {name}', { name: names[winner] })}</h2>
          <span className="title text-[clamp(1.7rem,7vh,3.2rem)] tabular-nums">{wins[0]} : {wins[1]}</span>
        </div>
        <p className="label text-[0.95rem] text-gold">{[stats.finisher ? t('Mit Schlusswort') : '', stats.perfect ? t('Eine Runde einstimmig') : '', note ? t(note) : '', credits ? t('+{d} Credits', { d: credits }) : ''].filter(Boolean).join(' · ') || t('Vorläufiges amtliches Endergebnis')}</p>
        <div className="mt-3 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 sm:gap-x-5">
          {([0, 1] as const).map((i) => <img key={i} src={portraitUrl(chars[i].id)} alt={names[i]} className={`row-span-6 row-start-1 h-[clamp(4rem,24vh,9.5rem)] w-[clamp(3.4rem,20vh,8rem)] object-cover object-top ${i ? 'col-start-3' : 'col-start-1 -scale-x-100'}`} style={{ background: `linear-gradient(165deg, ${chars[i].accent}, #14161b 80%)`, filter: winner === (i ? 0 : 1) ? 'grayscale(0.85) brightness(0.7)' : undefined }} />)}
          {rows.map(([label, v]) => {
            const max = Math.max(1, v[0], v[1]);
            return (
              <div key={label} className="col-start-2 grid grid-cols-[1fr_7.2rem_1fr] items-center gap-2 py-[0.18rem] sm:grid-cols-[1fr_9rem_1fr]">
                {([0, 1] as const).map((i) => (
                  <div key={i} className={`flex items-center gap-2 ${i ? 'col-start-3' : 'col-start-1 flex-row-reverse'} row-start-1`}>
                    <span className="h-3 origin-left" style={{ width: `${(v[i] / max) * 78}%`, background: chars[i].accent }} /><span className="title text-[1.05rem] tabular-nums">{Math.round(v[i])}</span>
                  </div>
                ))}
                <span className="label col-start-2 row-start-1 text-center text-[0.86rem] text-paper/80">{t(label)}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-3">{children}</div>
      </div>
    </div>
  );
}
