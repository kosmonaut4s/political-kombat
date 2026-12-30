import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { displayName, getCharacter } from '@/game/characters/roster';
import { useT } from '@/hooks/useT';
import { useSettings } from '@/store/settings';
import { type Rival, RIVALS } from '@/world/fight/rivalList';
import { Card } from './Card';

interface Props { rival: Rival; /** as in the state of the fight: 0 is the player, 1 the opponent, everything else a draw */ winner: number; /** hits of the longest combo of the player */ best: number; /** how many of all opponents have been beaten by now, where that counts */ beaten?: number; /** for instance that the fight does not count */ note?: string; /** what a fight with a passer-by has brought or cost, and what there is now */ credits?: { delta: number; now: number }; /** for the entry to an arena */ waiting?: boolean; /** why there is no other round, translated */ refused?: string; onNext(): void; /** not there: nobody is left for it */ onAgain?(): void }

/** How it ended. */
export function ResultCard({ rival, winner, best, beaten, note, credits, waiting, refused, onNext, onAgain }: Props) {
  const t = useT(), fictional = useSettings((s) => s.game.fictional), keys = useDevice((s) => s.device !== 'touch'), name = t(displayName(getCharacter(rival.id), fictional));
  // whoever has lost wants to try again first; Escape leads on in any case
  const lost = winner === 1, first = { className: 'btn btn-red', 'data-autofocus': '' }, other = { className: 'btn' };
  const next = <button type="button" {...(lost ? other : first)} data-testid="result-next" onClick={onNext}>{keys && <HintButton hint={lost ? 'back' : 'confirm'} />}{t('Weitergehen')}</button>;
  const again = onAgain && <button type="button" {...(lost ? first : other)} data-sound="start" data-testid="result-again" aria-disabled={waiting} onClick={onAgain}>{keys && lost && <HintButton hint="confirm" />}{t(waiting ? 'Einen Moment, bitte …' : 'Revanche')}</button>;
  return (
    <Card id="street-result" fighter={rival.id} grey={winner === 0} title={winner === 0 ? 'Gewonnen' : lost ? 'Verloren' : 'Keine Mehrheit'} onBack={onNext} actions={lost ? <>{again}{next}</> : <>{next}{again}</>}>
      <p className="mt-1 leading-snug">{t(winner === 0 ? '{name} braucht jetzt eine kurze Sitzungspause.' : lost ? '{name} bedankt sich für das Vertrauen.' : '{name} schlägt eine Kommission vor.', { name })}</p>
      <p className="mt-3 flex items-baseline gap-3"><span className="label text-[0.95rem] text-mute">{t('Längste Kombo')}</span><b className="title text-[1.9rem] tabular-nums">{best}</b></p>
      {beaten !== undefined && <p className="label mt-1 text-[0.95rem] text-gold">{t('Besiegt: {n} von {all}', { n: beaten, all: RIVALS.length })}</p>}
      {credits && <p className="label mt-1 text-[0.95rem] text-gold" data-testid="result-credits">{credits.delta || winner === 1 ? t(credits.delta > 0 ? '+{d} Credits · Kontostand {n}' : '-{d} Credits · Kontostand {n}', { d: Math.abs(credits.delta), n: credits.now }) : t('Keine Mehrheit: Der Einsatz bleibt.')}</p>}
      {note && <p className="label mt-1 text-[0.9rem] text-gold">{t(note)}</p>}
      {refused && <p className="mt-2 text-[#ff9d8a]" role="alert" data-testid="arena-refused">{refused}</p>}
    </Card>
  );
}
