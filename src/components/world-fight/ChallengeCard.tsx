import { useDevice } from '@/app/device';
import { useKeyLabels } from '@/components/MoveList';
import { ArenaOwner } from '@/components/world-guide/ArenaOwner';
import { HintButton } from '@/components/ui/HintBar';
import type { Style } from '@/game/characters/styles';
import { displayName, getCharacter } from '@/game/characters/roster';
import { ACTION_LABEL } from '@/game/input/actions';
import { useT } from '@/hooks/useT';
import { effort, ENERGY } from '@/store/energy';
import { LEVELS, useGuide } from '@/store/guide';
import { useScenes } from '@/store/scenes';
import { useSettings } from '@/store/settings';
import { stake, useWallet } from '@/store/wallet';
import type { Passer, Rival } from '@/world/fight/rivalList';
import { Card } from './Card';

interface Props { rival: Rival; passer?: Passer; /** the fight takes energy */ costs: boolean; styles: readonly Style[]; /** the id of the chosen style */ value: string; onChange(id: string): void; /** for the entry to an arena */ waiting: boolean; /** why there is no fight, translated */ refused: string; onFight(): void; onLeave(): void; /** the arena has just been bought here */ onBought?(): void }
const MOST = 5;

/** What a fight with a passer-by is about, and that nobody knows who is behind a face. A mask is not given away. */
export function Stake({ passer }: { passer: Passer }) {
  const t = useT(), n = useWallet((s) => s.credits), [win, loss] = stake(passer.how, false), [much, most] = stake(passer.how, true);
  return <div className="mt-2 text-[0.92rem] leading-snug text-gold" data-testid="challenge-stake">
    <p>{t('Sieg +{win}, Niederlage -{loss} Credits. Du hast {n}.', { win, loss, n })}</p>
    {passer.how === 'provoked' && <p>{t('Risiko: Hinter jedem kann eine Maske stecken (+{win} / -{loss}).', { win: much, loss: most })}</p>}
  </div>;
}

/** Who stands there, how strong they are and with which style one wants to fight. */
export function ChallengeCard({ rival, passer, costs, styles, value, onChange, waiting, refused, onFight, onLeave, onBought }: Props) {
  const t = useT(), fictional = useSettings((s) => s.game.fictional), device = useDevice((s) => s.device), keys = device !== 'touch', key = useKeyLabels(0, device), first = useScenes((s) => !s.beaten.length), stars = 1 + Math.round(rival.skill * (MOST - 1));
  const arena = passer?.arena, won = useGuide((s) => (arena ? s.arenas[arena.place.id]?.wins ?? 0 : 0));
  const at = Math.max(0, styles.findIndex((s) => s.id === value)), turn = (by: number) => onChange(styles[(at + by + styles.length) % styles.length].id);
  return (
    <Card id="challenge" fighter={rival.id} title={displayName(getCharacter(rival.id), fictional)} onBack={onLeave} actions={<>
      <button type="button" className="btn btn-red" data-autofocus="" data-sound="start" data-testid="challenge-fight" aria-disabled={waiting} onClick={onFight}>{keys && <HintButton hint="confirm" />}{t(waiting ? 'Einen Moment, bitte …' : 'Kämpfen')}</button>
      <button type="button" className="btn" data-sound="back" data-testid="challenge-leave" onClick={onLeave}>{keys && <HintButton hint="back" />}{t('Weitergehen')}</button>
    </>} choice={
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1" role="group" aria-label={t('Dein Stil')}>
        <span className="label text-[0.9rem] text-mute">{t('Dein Stil')}</span>
        <span className="flex items-center gap-2">
          <button type="button" className="icon-btn" aria-label={t('Vorheriger Stil')} onClick={() => turn(-1)}>‹</button>
          <output className="label w-40 text-center text-[1.05rem] whitespace-nowrap" data-testid="challenge-style">{t(styles[at].name)}</output>
          <button type="button" className="icon-btn" aria-label={t('Nächster Stil')} onClick={() => turn(1)}>›</button>
        </span>
      </div>
    }>
      <p className="text-[1.15rem] tracking-[0.15em] text-gold" role="img" aria-label={t('Stärke {n} von 5', { n: stars })}>{'★'.repeat(stars)}<span className="opacity-25">{'★'.repeat(MOST - stars)}</span></p>
      {arena ? <div className="mt-1 leading-snug" data-testid="challenge-arena">
        <p className="label text-[1.05rem] text-gold">{t(arena.place.title)} · {t('Stufe {n} von {all}', { n: arena.level, all: LEVELS })}{won > 0 && <span aria-label={t('Hier schon {n} besiegt', { n: won })}> · {'🏅'.repeat(won)}</span>}</p>
        <p className="mt-1"><b>{t(arena.place.ruleName)}:</b> {t(arena.place.ruleText)}</p>
        <div className="mt-2 border-t border-white/15 pt-2"><ArenaOwner id={arena.place.id} onBought={onBought} /></div>
      </div> : <p className="mt-1 leading-snug">{t(rival.why)}</p>}
      {passer && (arena?.pays === false ? <p className="mt-2 text-[0.92rem] text-gold" data-testid="challenge-stake">{t('Heute schon gewonnen: Dieser Kampf geht nur um den nächsten Gegner.')}</p> : <Stake passer={passer} />)}
      {costs && <p className="mt-1 text-[0.92rem] text-[#9df0ff]" data-testid="challenge-energy">⚡ {t(passer?.how === 'provoked' ? 'Kostet {n} Energie, mit Maske {m}.' : 'Kostet {n} Energie.', { n: passer ? ENERGY.fight : effort(rival.id), m: ENERGY.boss })}</p>}
      {refused && <p className="mt-2 text-[#ff9d8a]" role="alert" data-testid="arena-refused">{refused}</p>}
      {/* on a phone the buttons say it themselves */}
      {keys && first && <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.88rem] text-mute" data-testid="challenge-keys">{(['lp', 'hp', 'lk', 'hk', 'block'] as const).map((a) => <span key={a} className="whitespace-nowrap"><kbd className="key">{key(a)}</kbd> {t(ACTION_LABEL[a])}</span>)}</p>}
    </Card>
  );
}
