import { useEffect, useState } from 'react';
import { adminStatus } from '@/services/feedback';

/** Some browsers forbid even to ask for it. */
export const adminToken = (): string => { try { return sessionStorage.getItem('pk-admin') ?? ''; } catch { return ''; } };
/** Somebody who may turn out to be the admin; asks nobody. */
export const maybeAdmin = (): boolean => import.meta.env.DEV || !!adminToken();

let confirmed = '';
/** Whether the admin cheats are offered: always while developing, in a published build only with a login the server has confirmed. */
export function useAdmin(): boolean {
  const [ok, setOk] = useState(import.meta.env.DEV);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    const token = adminToken();
    if (!token) return;
    if (token === confirmed) { setOk(true); return; }
    let gone = false;
    void adminStatus(token).then((s) => { if (s?.ok) { confirmed = token; if (!gone) setOk(true); } });
    return () => { gone = true; };
  }, []);
  return ok;
}
