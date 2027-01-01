import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { ems, longestWord, roomFor } from '@/app/letters';
import { Backdrop } from '@/components/ui/Backdrop';
import { BallotMark } from '@/components/ui/BallotMark';
import { Screen } from '@/components/ui/Screen';
import { getCharacter, hudName } from '@/game/characters/roster';
import { useMusic } from '@/hooks/useMusic';
import { useProgress } from '@/store/progress';
import { type ModeId, useRun } from '@/store/run';
import { useSettings } from '@/store/settings';
import { useT } from '@/hooks/useT';

export function ModeScreen() {
  const go = useNavigate(), setMode = useRun((s) => s.setMode), p = useProgress(), fictional = useSettings((s) => s.game.fictional), t = useT();
  useMusic('menu');
  const runs = Object.values(p.arcade).reduce((a, b) => a + b, 0), best = p.survival;
  const modes: { id: ModeId; name: string; sub: string; info: string }[] = [
    { id: 'versus', name: 'Einzeldebatte', sub: 'Gegen den Computer', info: t('Beide Seiten, Ort und Stärke frei wählen') },
    { id: 'duel', name: 'Streitgespräch', sub: 'Zwei Personen an einem Gerät', info: t('Tastatur geteilt oder Gamepads') },
    { id: 'arcade', name: 'Wahlkampf', sub: 'Arcade: fünf Kämpfe, danach drei Bosse', info: runs ? t('{n}-mal gewonnen', { n: runs }) : t('Noch nicht gewonnen') },
    { id: 'tournament', name: 'Parteitag', sub: 'Turnier: acht Kandidaten, drei Runden', info: p.tournaments ? t('{n}-mal gewonnen', { n: p.tournaments }) : t('Noch nicht gewonnen') },
    { id: 'survival', name: 'Dauersitzung', sub: 'Survival: ein Balken, jeder fünfte Gegner ist ein Boss', info: best.best ? (best.by ? t('Rekord: {n} Siege mit {name}', { n: best.best, name: hudName(getCharacter(best.by), fictional, t) }) : t('Rekord: {n} Siege', { n: best.best })) : t('Noch kein Rekord') },
  ];
  return (
    <Screen title="Fight" sub="Wie soll debattiert werden?" className="modes" onBack={useCallback(() => void go('/menue'), [go])}>
      <Backdrop figures mood="fight" />
      <nav data-edge="" className="scroll agenda mt-2 w-[min(40rem,100%)] low:w-full content-start px-4 sm:px-14" aria-label={t('Spielmodus')}>
        {modes.map((m, i) => (
          <button key={m.id} type="button" className="agenda-row slide" style={{ '--i': i } as React.CSSProperties} data-autofocus={i ? undefined : ''} onClick={() => { setMode(m.id); void go('/auswahl'); }}>
            <span className="label text-right text-[0.86rem] text-mute">1.{i + 1}</span>
            <span className="@container min-w-0"><span className="title name block" style={{ '--room': roomFor(longestWord(t(m.name))), '--line': roomFor(ems(t(m.name))) } as React.CSSProperties}>{t(m.name)}</span><span className="block text-[0.95rem] leading-snug text-paper/85">{t(m.sub)}</span><span className="label block text-[0.86rem] text-gold low:max-[760px]:hidden">{m.info}</span></span>
            <BallotMark className="mr-1 size-9" />
          </button>
        ))}
      </nav>
    </Screen>
  );
}
