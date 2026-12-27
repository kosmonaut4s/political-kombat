import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { cinematics, useLiveMenu } from '@/app/liveMenu';
import { canFullscreen, toggleFullscreen } from '@/app/platform';
import { Backdrop } from '@/components/ui/Backdrop';
import { BallotMark } from '@/components/ui/BallotMark';
import { Icon } from '@/components/ui/Icons';
import { HintBar } from '@/components/ui/HintBar';
import { Logo } from '@/components/ui/Logo';
import { StageCaption } from '@/components/ui/StageCaption';
import type { Mood } from '@/game/cinematic/MenuStage';
import { useBack } from '@/hooks/useBack';
import { useMusic } from '@/hooks/useMusic';
import { useRun } from '@/store/run';
import { useSettings } from '@/store/settings';
import { useT } from '@/hooks/useT';

const ITEMS: readonly { to: string; name: string; sub: string; mood: Mood }[] = [
  { to: '/kampf', name: 'Fight', sub: 'Duell, Wahlkampf, Turnier, Dauersitzung', mood: 'fight' },
  { to: '/story', name: 'Story Mode', sub: 'Das verschwundene Rednerpult', mood: 'story' },
  { to: '/training', name: 'Training', sub: 'Klausurtagung mit Trefferzonen', mood: 'training' },
  { to: '/kandidaten', name: 'Character Select', sub: 'Kandidatenliste, Outfits, Techniken', mood: 'fighters' },
  { to: '/orte', name: 'Arena Select', sub: 'Sechs Tagungsorte', mood: 'arenas' },
  { to: '/online', name: 'Online', sub: 'Privater Raum mit Code', mood: 'quiet' },
  { to: '/einstellungen', name: 'Settings', sub: 'Grafik, Ton, Steuerung', mood: 'quiet' },
];

/** What the pointer or the focus rests on decides what the stage shows. A quick sweep across the list sets nothing off, and neither does the focus a screen begins with. */
function useMood(): [Mood, (m: Mood | null, focus?: boolean) => void] {
  const [mood, set] = useState<Mood>('home'), timer = useRef(0), born = useRef(0);
  useEffect(() => { born.current = performance.now(); return () => clearTimeout(timer.current); }, []);
  const want = useCallback((m: Mood | null, focus = false) => {
    if (focus && (!born.current || performance.now() - born.current < 500)) return;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => set(m ?? 'home'), m ? 170 : 2400);
  }, []);
  return [mood, want];
}
/** True once `on` has held for `ms`. */
function useHeld(on: boolean, ms: number): boolean {
  const [held, set] = useState(false);
  useEffect(() => { const t = setTimeout(() => set(on), on ? ms : 0); return () => clearTimeout(t); }, [on, ms]);
  return held && on;
}

export function MainMenu() {
  const go = useNavigate(), audio = useSettings((s) => s.audio), patch = useSettings((s) => s.patch), setMode = useRun((s) => s.setMode), t = useT();
  const [full, setFull] = useState(false), muted = audio.master === 0, [mood, want] = useMood(), opening = useLiveMenu((s) => s.opening), solemn = useHeld(mood === 'story', 900);
  useMusic(opening === 'running' ? null : solemn ? 'story' : 'menu', opening ? 'storm' : 'none');
  useBack(useCallback(() => { if (useLiveMenu.getState().opening) cinematics.skip(); else void go('/'); }, [go]));
  // a layout effect: the menu must not flash up before the opening
  useLayoutEffect(() => { cinematics.open(); }, []);
  useEffect(() => {
    if (!opening) return;
    const key = (e: KeyboardEvent) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key !== 'Tab') { e.preventDefault(); e.stopPropagation(); cinematics.skip(); } };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [opening]);
  const open = (to: string) => {
    if (to === '/training') { setMode('training'); void go('/auswahl'); } else void go(to);
  };
  return (
    <main className="absolute inset-0 flex flex-col justify-between overflow-hidden pt-[calc(var(--safe-t)+1rem)] pr-[calc(var(--safe-r)+1.25rem)] pb-[calc(var(--safe-b)+0.8rem)] pl-[calc(var(--safe-l)+1.25rem)] sm:pl-14 low:pl-[calc(var(--safe-l)+1.25rem)] menu" data-testid="menu" data-opening={opening ?? undefined}>
      <Backdrop figures mood={mood} />
      {opening && <button type="button" data-sound="none" className="absolute inset-0 z-10 cursor-default outline-none" autoFocus onClick={() => cinematics.skip()} data-testid="opening"><span className="label absolute right-[calc(var(--safe-r)+1.4rem)] bottom-[calc(var(--safe-b)+1.2rem)] text-[0.9rem] text-paper/75">{t('Tippen zum Überspringen')}</span></button>}
      {opening === 'title' && <Logo className="opening-logo" />}
      <div className="flex items-start justify-between gap-4" data-head="">
        <Logo key={opening ? 0 : 1} className="rise menu-logo" />
        <div className="flex gap-2">
          <button type="button" className="icon-btn" aria-label={t(muted ? 'Ton einschalten' : 'Ton ausschalten')} onClick={() => patch('audio', { master: muted ? 0.85 : 0 })}><Icon name={muted ? 'mute' : 'sound'} /></button>
          {canFullscreen() && <button type="button" className="icon-btn" aria-label={t('Vollbild umschalten')} onClick={() => { setFull(!document.fullscreenElement); void toggleFullscreen(); }}><Icon name={full ? 'small' : 'full'} /></button>}
        </div>
      </div>
      <StageCaption mood={mood} />
      <nav key={opening ? 'later' : 'now'} className="scroll agenda my-2" aria-label={t('Hauptmenü')} data-edge="" onPointerLeave={(e) => { if (e.pointerType === 'mouse') want(null); }}>
        {ITEMS.map((m, i) => (
          <button key={m.to} type="button" className={i === 0 ? 'agenda-row slide agenda-first' : 'agenda-row slide'} style={{ '--i': i } as React.CSSProperties} onClick={() => open(m.to)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') want(m.mood); }} onFocus={() => want(m.mood, true)} data-autofocus={i ? undefined : ''}>
            <span className="label text-right text-[0.86rem] text-mute">{t('TOP {n}', { n: i + 1 })}</span>
            <span className="min-w-0"><span className="title name block">{m.name}</span><span className="label block truncate text-[0.86rem] text-mute"><span className="low:hidden">{t(m.sub)}</span><span className="hidden low:inline">{t('TOP {n}', { n: i + 1 })}</span></span></span>
            <BallotMark className="mr-1 size-[clamp(1.5rem,4.6vh,2.4rem)]" />
          </button>
        ))}
      </nav>
      <footer className="flex flex-wrap items-center gap-x-5 text-[0.82rem] text-mute">
        <span>{t('Fiktive politische Satire')}</span>
        <button type="button" className="min-h-9 underline underline-offset-4 hover:text-paper" onClick={() => void go('/impressum')}>{t('Hinweise und Quellen')}</button>
        <span className="tabular-nums">{t('Version')} {__APP_VERSION__}</span>
        <HintBar className="ml-auto" />
      </footer>
    </main>
  );
}
