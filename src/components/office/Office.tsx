import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useT } from '@/hooks/useT';
import { refresh, useEconomy } from '@/store/economy';
import { useProfile } from '@/store/profile';
import { useWallet } from '@/store/wallet';
import { LifeTab } from '@/components/world-life/LifeTab';
import { AccountTab } from './AccountTab';
import { EggsTab } from './EggsTab';
import { type City, SMALL, useDesk } from './desk';
import { MarketTab } from './MarketTab';
import { MissionsTab } from './MissionsTab';
import { ShopTab } from './ShopTab';
import { WeekTab } from './WeekTab';

const TABS = [['shop', 'Amtsladen'], ['market', 'Markt'], ['missions', 'Aufträge'], ['week', 'Woche'], ['life', 'Dein Berlin'], ['eggs', 'Geheimnisse'], ['account', 'Konto']] as const;
export type Tab = (typeof TABS)[number][0];

/** Everything about credits and other players at one counter; in the city as a window, from the menus as a page. */
export function Office({ tab, onTab, city }: { tab: Tab; onTab(tab: Tab): void; city?: City }) {
  const t = useT(), go = useNavigate(), desk = useDesk(), { live, wallet } = useEconomy(), credits = useWallet((s) => s.credits), known = useProfile((s) => !!s.nick && !s.problem), { say } = desk;
  useEffect(() => { void refresh(); }, []);
  return (
    <div data-testid="office" data-live={live}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="seg" role="tablist" aria-label={t('Schalter')}>{TABS.map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={tab === id} aria-pressed={tab === id} data-testid={`office-tab-${id}`} data-autofocus={tab === id ? '' : undefined} onClick={() => { say(''); onTab(id); }}>{t(name)}</button>)}</div>
        <p className="label text-gold tabular-nums" data-testid="office-credits">{t('{n} Credits', { n: credits })}{live && wallet && <span className="text-mute"> · {t('Stufe {level}', { level: wallet.level })}</span>}</p>
      </div>
      {/* stays in sight however far down the button was */}
      <div className="sticky -top-4 z-10 mb-3 sm:-top-5" role="status" data-testid="office-said">{(desk.said || desk.busy) && <p className="mt-3 bg-[#1b1f28] px-3 py-1.5 text-gold">{desk.busy ? t('Einen Moment, bitte …') : desk.said}</p>}</div>
      {tab === 'eggs' ? <EggsTab desk={desk} /> : tab === 'life' ? <LifeTab /> : live ? tab === 'shop' ? <ShopTab desk={desk} /> : tab === 'market' ? <MarketTab desk={desk} /> : tab === 'missions' ? <MissionsTab desk={desk} city={city} /> : tab === 'week' ? <WeekTab desk={desk} /> : <AccountTab desk={desk} city={city} />
        : <div className="max-w-xl" data-testid="office-closed">
          <p className="title text-2xl">{t(known ? 'Der Schalter ist gerade nicht besetzt' : 'Ohne Profil kein Schalter')}</p>
          <p className="mt-2">{t(known ? 'Der Server antwortet nicht. Spiel ruhig weiter.' : 'Laden, Markt und Aufträge brauchen ein Profil. Ein Nickname reicht.')}</p>
          <p className="mt-2 text-gold">{t('Was Du ohne Server verdienst, gilt nur in diesem Browser und kommt später nicht auf Dein Konto.')}</p>
          <div className="mt-4 flex gap-2">{known ? <button type="button" className={`${SMALL} btn-red`} onClick={() => void refresh()}>{t('Noch einmal klopfen')}</button> : <button type="button" className={`${SMALL} btn-red`} onClick={() => void go('/profil')}>{t('Zum Profil')}</button>}</div>
        </div>}
    </div>
  );
}
