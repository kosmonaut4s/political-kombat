import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { onUpdateReady } from './pwa';

/** Offers a new version, but never during a fight. */
export function UpdateNotice() {
  const [apply, setApply] = useState<(() => void) | null>(null), { pathname } = useLocation();
  useEffect(() => onUpdateReady((fn) => setApply(() => fn)), []);
  if (!apply || pathname === '/live') return null;
  return (
    <div className="sheet rise absolute right-4 bottom-4 z-50 flex items-center gap-4 p-3 pl-4" role="status">
      <span>Eine neue Version ist da.</span><button type="button" className="btn btn-red" onClick={apply}>Neu laden</button><button type="button" className="label min-h-10 px-2 text-mute" onClick={() => setApply(null)}>Später</button>
    </div>
  );
}
