import type { ReactNode } from 'react';
import { longestWord, roomFor } from '@/app/letters';
import { useBack } from '@/hooks/useBack';
import { useT } from '@/hooks/useT';
import { HintBar } from './HintBar';
import { Icon } from './Icons';

interface Props { title: string; sub?: string; onBack: () => void; children: ReactNode; aside?: ReactNode; className?: string }

/** Frame of all secondary screens: back button, heading and one content area. */
export function Screen({ title, sub, onBack, children, aside, className = '' }: Props) {
  useBack(onBack);
  const t = useT();
  return (
    <div className={`absolute inset-0 flex flex-col pt-[var(--safe-t)] pr-[var(--safe-r)] pb-[var(--safe-b)] pl-[var(--safe-l)] ${className}`}>
      <header className="flex items-center gap-4 px-4 pt-3 pb-2 sm:px-8 sm:pt-5">
        <button type="button" className="icon-btn" data-sound="back" aria-label={t('Zurück')} onClick={onBack}><Icon name="back" /></button>
        <div className="@container min-w-0 flex-1">
          <h1 className="title metal" style={{ fontSize: `min(clamp(1.5rem, min(6vh, 9vw), 3rem), ${roomFor(longestWord(t(title)))})` }}>{t(title)}</h1>
          {sub && <p className="label text-[0.95rem] leading-tight break-words text-mute">{t(sub)}</p>}
        </div>
        {aside}
      </header>
      {children}
      <footer className="flex justify-center px-4 pb-2 pt-1"><HintBar /></footer>
    </div>
  );
}
