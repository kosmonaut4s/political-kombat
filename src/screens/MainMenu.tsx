import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { canFullscreen, toggleFullscreen } from '@/app/platform';
import { Backdrop } from '@/components/ui/Backdrop';
import { BallotMark } from '@/components/ui/BallotMark';
import { Icon } from '@/components/ui/Icons';
import { Logo } from '@/components/ui/Logo';
import { useBack } from '@/hooks/useBack';
import { useMusic } from '@/hooks/useMusic';
import { useRun } from '@/store/run';
import { useSettings } from '@/store/settings';

const ITEMS = [
  { to: '/kampf', name: 'Fight', sub: 'Duell, Wahlkampf, Turnier, Dauersitzung' },
  { to: '/story', name: 'Story Mode', sub: 'Das verschwundene Rednerpult' },
  { to: '/training', name: 'Training', sub: 'Klausurtagung mit Trefferzonen' },
  { to: '/kandidaten', name: 'Character Select', sub: 'Kandidatenliste, Outfits, Techniken' },
  { to: '/orte', name: 'Arena Select', sub: 'Sechs Tagungsorte' },
  { to: '/online', name: 'Online', sub: 'Noch nicht verfügbar' },
  { to: '/einstellungen', name: 'Settings', sub: 'Grafik, Ton, Steuerung' },
] as const;

export function MainMenu() {
  const go = useNavigate(), audio = useSettings((s) => s.audio), patch = useSettings((s) => s.patch), setMode = useRun((s) => s.setMode);
  const [full, setFull] = useState(false), muted = audio.master === 0;
  useMusic('menu');
  useBack(useCallback(() => void go('/'), [go]));
  const open = (to: string) => {
    if (to === '/training') { setMode('training'); void go('/auswahl'); } else void go(to);
  };
  return (
    <main className="absolute inset-0 flex flex-col justify-between overflow-hidden pt-[calc(var(--safe-t)+1rem)] pr-[calc(var(--safe-r)+1.25rem)] pb-[calc(var(--safe-b)+0.8rem)] pl-[calc(var(--safe-l)+1.25rem)] sm:pl-14 low:pl-[calc(var(--safe-l)+1.25rem)] menu" data-testid="menu">
      <Backdrop figures />
      <div className="flex items-start justify-between gap-4">
        <Logo className="w-[min(21rem,46vw,52vh)]" />
        <div className="flex gap-2">
          <button type="button" className="icon-btn" aria-label={muted ? 'Ton einschalten' : 'Ton ausschalten'} onClick={() => patch('audio', { master: muted ? 0.85 : 0 })}><Icon name={muted ? 'mute' : 'sound'} /></button>
          {canFullscreen() && <button type="button" className="icon-btn" aria-label="Vollbild umschalten" onClick={() => { setFull(!document.fullscreenElement); void toggleFullscreen(); }}><Icon name={full ? 'small' : 'full'} /></button>}
        </div>
      </div>
      <nav className="scroll agenda my-2" aria-label="Hauptmenü">
        {ITEMS.map((m, i) => (
          <button key={m.to} type="button" className="agenda-row slide" style={{ '--i': i } as React.CSSProperties} onClick={() => open(m.to)} data-autofocus={i ? undefined : ''}>
            <span className="label text-right text-[0.86rem] text-mute">TOP {i + 1}</span>
            <span className="min-w-0"><span className="title name block">{m.name}</span><span className="label block truncate text-[0.86rem] text-mute"><span className="low:hidden">{m.sub}</span><span className="hidden low:inline">TOP {i + 1}</span></span></span>
            <BallotMark className="mr-1 size-[clamp(1.5rem,4.6vh,2.4rem)]" />
          </button>
        ))}
      </nav>
      <footer className="flex flex-wrap items-center gap-x-5 text-[0.82rem] text-mute">
        <span>Fiktive politische Satire</span>
        <button type="button" className="min-h-9 underline underline-offset-4 hover:text-paper" onClick={() => void go('/impressum')}>Hinweise und Quellen</button>
        <span className="tabular-nums">Version {__APP_VERSION__}</span>
      </footer>
    </main>
  );
}
