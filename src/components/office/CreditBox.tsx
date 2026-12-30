import { useRef, useState } from 'react';
import { adminToken } from '@/app/admin';
import { useT } from '@/hooks/useT';
import { giveCredits, newKey, wrong } from '@/services/economy';
import { refresh } from '@/store/economy';
import { useProfile } from '@/store/profile';
import { CREDITS, useWallet } from '@/store/wallet';

const SUMS = [100, 1000, 10_000] as const;

/** The admin gives credits to the profile this browser plays with; without a profile, to the number that is kept in this browser only. */
export function CreditBox() {
  const t = useT(), credits = useWallet((s) => s.credits), nick = useProfile((s) => s.nick), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  // as long as nobody has answered the same gift keeps its key, so that it is booked once
  const open = useRef<{ amount: number; nick: string; key: string } | null>(null);
  const give = async (amount: number) => {
    if (!nick) { useWallet.setState({ credits: Math.min(CREDITS.most, credits + amount) }); setSaid(t('+{n} Credits.', { n: amount })); return; }
    setBusy(true);
    if (open.current?.amount !== amount || open.current.nick !== nick) open.current = { amount, nick, key: newKey() };
    const r = await giveCredits(adminToken(), nick, amount, open.current.key);
    if (r.ok || r.error !== 'away') open.current = null;
    if (r.ok) await refresh();
    setSaid(r.ok ? t('+{n} Credits.', { n: amount }) : wrong(r)); setBusy(false);
  };
  return <div data-testid="credit-box">
    <h3 className="label">{t('Credits für mich')}<span className="text-mute"> · {nick || t('ohne Profil')} · {credits}</span></h3>
    <div className="seg">{SUMS.map((n) => <button key={n} type="button" disabled={busy} data-credits={n} onClick={() => void give(n)}>+{n}</button>)}</div>
    <p className="text-mute" role="status">{said}</p>
  </div>;
}
