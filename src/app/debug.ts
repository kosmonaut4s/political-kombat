import type { FightSession } from '@/game/core/FightSession';

declare global { interface Window { __fight?: FightSession | null } }

/** With ?debug in the address the running fight can be reached from the console; the browser tests use it. */
const on = import.meta.env.DEV || new URLSearchParams(location.search).has('debug');
export function exposeFight(s: FightSession | null) { if (on) window.__fight = s; }
