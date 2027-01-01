import { locale } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { useT } from '@/hooks/useT';
import { type Arena, readArenas, takeDown, wrong } from '@/services/economy';

/** For the admin: who owns an arena, and a way to take it back. */
export function ArenaBox({ token }: { token: string }) {
  const t = useT(), [all, setAll] = useState<Arena[] | null>(null), [msg, setMsg] = useState(''), [sure, setSure] = useState('');
  const load = useCallback(async () => { const r = await readArenas(); if (r.ok) setAll(r.value.arenas.filter((a) => a.owner)); else setMsg(wrong(r)); }, []);
  useEffect(() => { void load(); }, [load]);
  const free = async (id: string) => { const r = await takeDown(token, 'arena', id); setMsg(r.ok ? t('Die Arena ist wieder frei. Zurückgezahlt wird nichts.') : wrong(r)); await load(); };
  return (
    <div data-testid="arenas">
      <p role="status" className="text-gold">{msg}</p>
      {all?.length === 0 && <p className="mt-2 text-mute">{t('Gerade gehört keine Arena jemandem.')}</p>}
      {all?.map((a) => (
        <div key={a.id} className="mt-3 flex flex-wrap items-center gap-3 border-t border-edge pt-3" data-testid="admin-arena">
          <p className="min-w-0 flex-1 basis-48 wrap-anywhere"><b>{t(a.name)}</b>: {a.owner}{a.until !== null && ` · ${t(a.open ? 'nicht mehr geschützt seit {time}' : 'geschützt bis {time}', { time: new Date(a.until).toLocaleString(locale()) })}`}</p>
          <button type="button" className="btn" data-testid="free-arena" onClick={() => { if (sure !== a.id) { setSure(a.id); return; } setSure(''); void free(a.id); }}>{t(sure === a.id ? 'Wirklich freigeben' : 'Freigeben')}</button>
        </div>
      ))}
    </div>
  );
}
