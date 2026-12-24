import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { onUpdateReady } from './pwa';

/** Offers a new version in the main menu, where it neither interrupts a fight nor covers a choice. */
export function UpdateNotice() {
  const [apply, setApply] = useState<(() => void) | null>(null), { pathname } = useLocation();
  useEffect(() => onUpdateReady((fn) => setApply(() => fn)), []);
  if (!apply || pathname !== '/menue') return null;
  return (
    <div className="absolute right-[calc(var(--safe-r)+1rem)] bottom-[calc(var(--safe-b)+1rem)] z-50 max-w-[calc(100%-2rem)]">
      <div className="sheet rise flex items-center gap-4 p-3 pl-4" role="status">
        <span>Eine neue Version ist da.</span><button type="button" className="btn btn-red shrink-0 whitespace-nowrap" onClick={apply}>Neu laden</button><button type="button" className="label min-h-10 px-2 text-mute" onClick={() => setApply(null)}>Später</button>
      </div>
    </div>
  );
}
