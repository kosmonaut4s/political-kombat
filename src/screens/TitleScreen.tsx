import { useCallback, useEffect, useLayoutEffect } from 'react';
import { useNavigate } from 'react-router';
import { Backdrop } from '@/components/ui/Backdrop';
import { Logo } from '@/components/ui/Logo';
import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { audio } from '@/game/audio/AudioManager';
import { useT } from '@/hooks/useT';

export function TitleScreen() {
  const go = useNavigate(), t = useT(), device = useDevice((s) => s.device);
  const start = useCallback(() => { void audio.unlock(); audio.play('uiStart'); void go('/menue'); }, [go]);
  useEffect(() => audio.prepare('menu'), []);
  // layout effect: the title must never be on screen before it listens
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key !== 'Tab') { e.preventDefault(); if (!e.repeat) start(); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [start]);
  return (
    <main className="absolute inset-0 opening" data-testid="title">
      <Backdrop figures mood="title" />
      <button type="button" data-sound="start" onClick={start} className="absolute inset-0 flex w-full flex-col items-start justify-end gap-5 low:gap-3 pt-6 low:pt-2 pr-[calc(var(--safe-r)+1.5rem)] pb-[calc(var(--safe-b)+1.6rem)] low:pb-[calc(var(--safe-b)+1rem)] pl-[calc(var(--safe-l)+1.5rem)] text-left outline-none sm:pl-16">
        {/* it is almost as tall as it is wide: on a phone held sideways it becomes as small as the lines below it demand */}
        <Logo data-edge="" className="rise min-h-0 w-[min(23rem,72vh,58vw)] object-contain object-[left_bottom] drop-shadow-[0_6px_24px_rgb(0_0_0/0.7)]" />
        <span className="title blink flex items-center gap-3 text-[clamp(1.3rem,4.4vh,2.1rem)] text-paper">{device !== 'touch' && <HintButton hint="confirm" />}{t(device === 'touch' ? 'Tippen zum Starten' : 'drücken zum Starten')}</span>
        <span className="words text-[0.85rem] leading-snug text-mute">
          {t('Fiktive politische Satire. Alle Handlungen, Texte und Spielwerte sind frei erfunden; die Figuren sind Karikaturen und machen keine Aussagen im Namen realer Personen. Keine Verbindung zu Parteien, Ämtern oder den dargestellten Personen.')}
        </span>
      </button>
    </main>
  );
}
