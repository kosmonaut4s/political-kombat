import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { onUpdateReady } from './pwa';
import { useT } from '@/hooks/useT';

/** Where a new version may take over without asking: nothing is being played or chosen here. */
const CALM = ['/', '/menue', '/lobby'];

/** Loads a new version as soon as the way leads through the title or the main menu. A fight or a choice is never interrupted. */
export function UpdateNotice() {
  const [apply, setApply] = useState<(() => void) | null>(null), { pathname } = useLocation(), now = !!apply && CALM.includes(pathname), t = useT();
  useEffect(() => onUpdateReady((fn) => setApply(() => fn)), []);
  useEffect(() => { if (now) { const t = setTimeout(apply, 700); return () => clearTimeout(t); } }, [now, apply]);
  if (!now) return null;
  return (
    <div className="absolute right-[calc(var(--safe-r)+1rem)] bottom-[calc(var(--safe-b)+1rem)] z-50 max-w-[calc(100%-2rem)]">
      <div className="sheet rise flex items-center gap-4 p-3 pl-4" role="status">
        <span>{t('Eine neue Version wird geladen.')}</span><button type="button" className="btn btn-red shrink-0 whitespace-nowrap" onClick={apply}>{t('Neu laden')}</button>
      </div>
    </div>
  );
}
