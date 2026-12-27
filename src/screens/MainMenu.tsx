import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { cinematics, useLiveMenu } from '@/app/liveMenu';
import { canFullscreen, toggleFullscreen } from '@/app/platform';
import { Backdrop } from '@/components/ui/Backdrop';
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
  const [full, setFull] = useState(false), [sel, setSel] = useState(0), [press, setPress] = useState(-1), muted = audio.master === 0, [mood, want] = useMood(), opening = useLiveMenu((s) => s.opening), solemn = useHeld(mood === 'story', 900);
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
    <main className="absolute inset-0 flex flex-col overflow-hidden pt-[calc(var(--safe-t)+0.6rem)] pr-[calc(var(--safe-r)+1.25rem)] pb-[calc(var(--safe-b)+0.55rem)] pl-[calc(var(--safe-l)+1.25rem)] menu" data-testid="menu" data-opening={opening ?? undefined}>
      <Backdrop figures mood={mood} />
      {opening && <button type="button" data-sound="none" className="absolute inset-0 z-10 cursor-default outline-none" autoFocus onClick={() => cinematics.skip()} data-testid="opening"><span className="label absolute right-[calc(var(--safe-r)+1.4rem)] bottom-[calc(var(--safe-b)+1.2rem)] text-[0.9rem] text-paper/75">{t('Tippen zum Überspringen')}</span></button>}
      {opening === 'title' && <Logo className="opening-logo" />}
      <div className="menu-head" data-head="">
        <Logo key={opening ? 0 : 1} wide className="rise menu-logo" />
        <div className="menu-corner menu-corner-r">
          <button type="button" data-nav-line="corners" className="icon-btn" aria-label={t(muted ? 'Ton einschalten' : 'Ton ausschalten')} onClick={() => patch('audio', { master: muted ? 0.85 : 0 })}><Icon name={muted ? 'mute' : 'sound'} /></button>
          {canFullscreen() && <button type="button" data-nav-line="corners" className="icon-btn" aria-label={t('Vollbild umschalten')} onClick={() => { setFull(!document.fullscreenElement); void toggleFullscreen(); }}><Icon name={full ? 'small' : 'full'} /></button>}
        </div>
      </div>
      <StageCaption mood={mood} />
      <div className="menu-readout" aria-hidden="true"><span>{String(sel + 1).padStart(2, '0')} / 07</span></div>
      <nav key={opening ? 'later' : 'now'} className="menu-nav" style={{ '--sel': sel } as React.CSSProperties} aria-label={t('Hauptmenü')} onPointerLeave={(e) => { if (e.pointerType === 'mouse') want(null); }}>
        {ITEMS.map((m, i) => (
          <button key={m.to} type="button" data-nav-line="menu-bar" aria-label={`${m.name} – ${t(m.sub)}`} className={`slide menu-row${sel === i ? ' menu-row-sel' : ''}${press === i ? ' menu-row-press' : ''}`} style={{ '--i': i } as React.CSSProperties} onClick={() => { setPress(i); window.setTimeout(() => open(m.to), 160); }} onPointerEnter={(e) => { if (e.pointerType === 'mouse') { setSel(i); want(m.mood); } }} onFocus={() => { setSel(i); want(m.mood, true); }} data-autofocus={i ? undefined : ''}>
            <span className="title name">{m.name}</span>
          </button>
        ))}
      </nav>
      <div className="menu-under">
        <footer className="menu-footer">
          <span>{t('Fiktive politische Satire')}</span>
          <button type="button" data-nav-line="footer" className="underline underline-offset-4 hover:text-paper" onClick={() => void go('/impressum')}>{t('Hinweise und Quellen')}</button>
          <span className="tabular-nums">{t('Version')} {__APP_VERSION__}</span>
        </footer>
        <HintBar className="menu-hints" />
      </div>
    </main>
  );
}
