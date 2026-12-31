import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useNavigation } from 'react-router';
import { cinematics, useLiveMenu } from '@/app/liveMenu';
import { canFullscreen, toggleFullscreen } from '@/app/platform';
import { Backdrop } from '@/components/ui/Backdrop';
import { Icon } from '@/components/ui/Icons';
import { HintBar } from '@/components/ui/HintBar';
import { Logo } from '@/components/ui/Logo';
import type { MenuHudFx } from '@/components/ui/MenuHud';
import { assetUrl } from '@/services/assetUrl';
import { StageCaption } from '@/components/ui/StageCaption';
import type { Mood } from '@/game/cinematic/MenuStage';
import { storyDone } from '@/game/modes/berlinGate';
import { useBack } from '@/hooks/useBack';
import { useMusic } from '@/hooks/useMusic';
import { useProfile } from '@/store/profile';
import { useProgress } from '@/store/progress';
import { useRun } from '@/store/run';
import { useSettings } from '@/store/settings';
import { useT } from '@/hooks/useT';
import { fetchConfig, countVisit, type GameConfig } from '@/services/feedback';
import { useWallet } from '@/store/wallet';
import { unread } from './NewsScreen';
import { LOGO_TAPS_NEEDED, nextLogoTapCount } from '@/app/logoTap';

/** Brings the whole 3D library with it, so it comes after the menu. Without it the bar is drawn by the style sheet. */
const plain = { default: () => null };
const MenuHud = lazy(() => import('@/components/ui/MenuHud').then((m) => (m?.MenuHud ? { default: m.MenuHud } : plain), () => plain));

const ITEMS: readonly { id: string; to: string; name: string; sub: string; mood: Mood }[] = [
  { id: 'fight', to: '/kampf', name: 'Fight', sub: 'Duell, Wahlkampf, Turnier, Dauersitzung', mood: 'fight' },
  { id: 'story', to: '/story', name: 'Story Mode', sub: 'Das verschwundene Rednerpult', mood: 'story' },
  { id: 'training', to: '/training', name: 'Training', sub: 'Klausurtagung mit Trefferzonen', mood: 'training' },
  { id: 'characters', to: '/kandidaten', name: 'Character Select', sub: 'Kandidatenliste, Outfits, Techniken', mood: 'fighters' },
  { id: 'arenas', to: '/orte', name: 'Arena Select', sub: 'Sechs Tagungsorte', mood: 'arenas' },
  { id: 'online', to: '/online', name: 'Online', sub: 'Privater Raum mit Code', mood: 'quiet' },
  { id: 'settings', to: '/einstellungen', name: 'Settings', sub: 'Grafik, Ton, Steuerung', mood: 'quiet' },
];
type Item = (typeof ITEMS)[number];
/** Whoever has solved the case goes on in the city, through the same door. */
const SOLVED: readonly Item[] = ITEMS.map((m): Item => (m.id === 'story' ? { ...m, to: '/lobby', sub: 'Nachtspaziergang mit fünfzehn Gegnern', mood: 'arenas' } : m));

/** What the pointer or the focus rests on decides what the stage shows. A quick sweep across the list sets nothing off, and neither does the focus a screen begins with. */
function useShown(): [Item | null, (m: Item | null, focus?: boolean) => void] {
  const [shown, set] = useState<Item | null>(null), timer = useRef(0), born = useRef(0);
  useEffect(() => { born.current = performance.now(); return () => clearTimeout(timer.current); }, []);
  const want = useCallback((m: Item | null, focus = false) => {
    if (focus && (!born.current || performance.now() - born.current < 500)) return;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => set(m), m ? 170 : 2400);
  }, []);
  return [shown, want];
}
/** True once `on` has held for `ms`. */
function useHeld(on: boolean, ms: number): boolean {
  const [held, set] = useState(false);
  useEffect(() => { const t = setTimeout(() => set(on), on ? ms : 0); return () => clearTimeout(t); }, [on, ms]);
  return held && on;
}

export function MainMenu() {
  const go = useNavigate(), audio = useSettings((s) => s.audio), reduced = useSettings((s) => s.graphics.reducedMotion), patch = useSettings((s) => s.patch), setMode = useRun((s) => s.setMode), t = useT();
  const [fresh] = useState(unread), [full, setFull] = useState(false), [sel, setSel] = useState(0), [press, setPress] = useState(-1), muted = audio.master === 0, [shown, want] = useShown(), mood = shown?.mood ?? 'home', waiting = useNavigation().state !== 'idle', live = useLiveMenu((s) => s.live), opening = useLiveMenu((s) => s.opening), solemn = useHeld(mood === 'story', 900);
  const [announce, setAnnounce] = useState(''), [gameConfig, setGameConfig] = useState<GameConfig | null>(null);
  /** open for whoever has solved the case, or for everybody when the admin says so */
  const solved = storyDone(useProgress((s) => s.story)) || !!gameConfig?.berlinFree, items = solved ? SOLVED : ITEMS, credits = useWallet((s) => s.credits), nick = useProfile((s) => s.nick);
  useEffect(() => { void fetchConfig().then((c) => { setGameConfig(c); setAnnounce(c?.maintenance || c?.announcement || ''); if (c?.statsEnabled) countVisit(); }); }, []);
  useMusic(opening === 'running' ? null : solemn ? 'story' : 'menu', opening ? 'storm' : 'none');
  /** What was chosen is taken back: the blow of its plate takes a moment, and Berlin has to be fetched after that. */
  const activating = useRef(false), timers = useRef<number[]>([]), callOff = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; activating.current = false; setPress(-1); }, []);
  // whoever has chosen something else meanwhile is not pulled out of it
  useEffect(() => callOff, [callOff]);
  // the plate stays down while what was chosen is still fetched; a way that ended here without leaving gives it back
  const fetching = useRef(false);
  useEffect(() => { if (fetching.current && !waiting) callOff(); fetching.current = waiting; }, [waiting, callOff]);
  useBack(useCallback(() => { if (useLiveMenu.getState().opening) cinematics.skip(); else if (activating.current || waiting) { callOff(); void go('/menue', { replace: true }); } else void go('/'); }, [go, waiting, callOff]));
  // a layout effect: the menu must not flash up before the opening
  useLayoutEffect(() => { cinematics.open(); }, []);
  useEffect(() => {
    if (!opening) return;
    const key = (e: KeyboardEvent) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key !== 'Tab') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) cinematics.skip(); } };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [opening]);
  // Hidden operator entry, no visible hint: five quick taps (or Enter/Space
  // presses while the logo has focus) open Admin; a pause restarts the count.
  const logoTaps = useRef({ count: 0, last: 0 });
  const tapLogo = () => {
    const now = performance.now();
    logoTaps.current = { count: nextLogoTapCount(logoTaps.current.count, logoTaps.current.last, now), last: now };
    if (logoTaps.current.count >= LOGO_TAPS_NEEDED) { logoTaps.current = { count: 0, last: 0 }; void go('/admin'); }
  };
  const open = (to: string) => {
    if (to === '/training') { setMode('training'); void go('/auswahl'); } else void go(to);
  };
  const navRef = useRef<HTMLElement>(null), fxRef = useRef<MenuHudFx | null>(null), prevSel = useRef(0), soundRef = useRef<HTMLAudioElement | null>(null), lastSound = useRef(-Infinity);
  useEffect(() => { fxRef.current?.transfer(prevSel.current, sel); prevSel.current = sel; }, [sel]);
  // A confirmed item meets the real actions here. Buttons call this directly, so
  // navigation never depends on an event listener surviving the opening remount;
  // kombat:activate is still honoured for the 3D HUD contract.
  const activate = useCallback((id: string) => {
    const i = items.findIndex((m) => m.id === id);
    if (i < 0 || activating.current) return;
    if (id === 'online' && gameConfig && !gameConfig.onlineEnabled) { setAnnounce(gameConfig.maintenance || t('Online ist gerade ausgeschaltet.')); return; }
    activating.current = true;
    setSel(i); setPress(i);
    try { fxRef.current?.press(i); } catch { /* effects never block navigation */ }
    if (id === 'fight') {
      try {
        const now = performance.now();
        if (now - lastSound.current >= 80 && audio.master > 0 && audio.sfx > 0) {
          lastSound.current = now;
          soundRef.current ??= new Audio(assetUrl('assets/audio/fight-impact.wav'));
          const snd = soundRef.current;
          snd.volume = Math.min(1, 0.78 * audio.master * audio.sfx);
          snd.currentTime = 0;
          void snd.play().catch(() => { /* a refused sound never blocks the fight */ });
        }
      } catch { /* sound never blocks navigation */ }
    }
    // FIGHT keeps the stage until the shockwave has played out; the rest move at once.
    // The safety timer guarantees navigation even if the first attempt throws.
    let navigated = false;
    const from = location.href;
    const navigate = () => {
      // the address changes at once, the menu itself goes only when the next screen has been drawn: on a slow machine that takes longer than this timer
      if (navigated || location.href !== from) return;
      navigated = true;
      try { open(items[i].to); } catch { activating.current = false; setPress(-1); }
    };
    timers.current = [
      window.setTimeout(navigate, id === 'fight' && !reduced ? 720 : 160),
      window.setTimeout(() => { if (!navigated) navigate(); else if (activating.current && !fetching.current) { activating.current = false; setPress(-1); } }, 1600),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audio.master, audio.sfx, reduced, go, setMode, gameConfig, items]);
  useEffect(() => {
    const nav = navRef.current; if (!nav) return;
    const onActivate = (e: Event) => activate((e as CustomEvent<{ id: string }>).detail?.id ?? '');
    nav.addEventListener('kombat:activate', onActivate);
    return () => nav.removeEventListener('kombat:activate', onActivate);
  }, [activate, opening]);
  return (
    <main className="absolute inset-0 flex flex-col overflow-hidden pt-[calc(var(--safe-t)+0.6rem)] pr-[calc(var(--safe-r)+1.25rem)] pb-[calc(var(--safe-b)+0.55rem)] pl-[calc(var(--safe-l)+1.25rem)] menu" data-testid="menu" data-opening={opening ?? undefined}>
      <Backdrop figures mood={mood} />
      {opening && <button type="button" data-sound="none" className="absolute inset-0 z-10 cursor-default outline-none" autoFocus onClick={() => cinematics.skip()} data-testid="opening"><span className="label absolute right-[calc(var(--safe-r)+1.4rem)] bottom-[calc(var(--safe-b)+1.2rem)] text-[0.9rem] text-paper/75">{t('Tippen zum Überspringen')}</span></button>}
      {opening === 'title' && <Logo className="opening-logo" />}
      <div className="menu-head" data-head="">
        <button key={opening ? 0 : 1} type="button" className="menu-logo-btn" data-sound="none" aria-label="Political Kombat" data-testid="menu-logo" onClick={tapLogo}><Logo wide className="rise menu-logo" /></button>
        <div className="menu-corner menu-corner-r">
          <button type="button" data-nav-line="corners" className="icon-btn" aria-label={t(muted ? 'Ton einschalten' : 'Ton ausschalten')} onClick={() => patch('audio', { master: muted ? 0.85 : 0 })}><Icon name={muted ? 'mute' : 'sound'} /></button>
          {canFullscreen() && <button type="button" data-nav-line="corners" className="icon-btn" aria-label={t('Vollbild umschalten')} onClick={() => { setFull(!document.fullscreenElement); void toggleFullscreen(); }}><Icon name={full ? 'small' : 'full'} /></button>}
        </div>
      </div>
      {/* the arena in front of the Reichstag stands in for the open world, but is not what it is called */}
      {shown?.to !== '/lobby' ? <StageCaption mood={mood} /> : live && <div className="caption" style={{ '--accent': 'var(--color-signal)' } as React.CSSProperties} aria-hidden="true"><span className="title metal block">{t('Berlin-Mitte')}</span><span className="label block">{t(shown.sub)}</span></div>}
      <nav ref={navRef} key={opening ? 'later' : 'now'} className="menu-nav" style={{ '--sel': sel, '--n': items.length } as React.CSSProperties} aria-label={t('Hauptmenü')} onPointerLeave={(e) => { if (e.pointerType === 'mouse') want(null); }}>
        {items.map((m, i) => (
          <button key={m.to} type="button" data-nav-line="menu-bar" aria-label={`${m.name} – ${t(m.sub)}`} className={`slide menu-row${sel === i ? ' menu-row-sel' : ''}${press === i ? ' menu-row-press' : ''}`} style={{ '--i': i } as React.CSSProperties} onClick={() => activate(m.id)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') { setSel(i); want(m); } }} onFocus={() => { setSel(i); want(m, true); }} data-autofocus={i ? undefined : ''}>
            <span className="title name">{m.name}</span>
          </button>
        ))}
        {!opening && <Suspense fallback={null}><MenuHud navRef={navRef} sel={sel} reduced={reduced} fxRef={fxRef} /></Suspense>}
      </nav>
      <div className="menu-under">
        <footer className="menu-footer">
          <span className="menu-satire"><span>{t('Fiktive politische Satire')}</span><b>{t('Satire')}</b></span>
          {announce && <span className="menu-announce">{announce}</span>}
          <button type="button" data-nav-line="footer" className="underline underline-offset-4 hover:text-paper" data-testid="menu-profile" onClick={() => void go('/profil')}>{t('Profil')}: {nick}</button>
          <button type="button" data-nav-line="footer" className="underline underline-offset-4 hover:text-paper" data-testid="menu-office" onClick={() => void go('/amt')}>{t('Bürgeramt')}</button>
          {import.meta.env.DEV && <button type="button" data-nav-line="footer" className="text-gold underline underline-offset-4" onClick={() => void go('/baustelle')}>{t('Baustelle')}</button>}
          <button type="button" data-nav-line="footer" className="underline underline-offset-4 hover:text-paper" onClick={() => void go('/feedback')}>Feedback</button>
          {solved && <button type="button" data-nav-line="footer" className="underline underline-offset-4 hover:text-paper" onClick={() => void go('/story')}>{t('Kapitel der Story')}</button>}
          <button type="button" data-nav-line="footer" className="menu-legal underline underline-offset-4 hover:text-paper" onClick={() => void go('/impressum')}>{t('Hinweise und Quellen')}</button>
          <span className="text-gold tabular-nums" data-testid="menu-credits">{t('{n} Credits', { n: credits })}</span>
          <button type="button" data-nav-line="footer" className="underline underline-offset-4 hover:text-paper tabular-nums" data-testid="menu-news" onClick={() => void go('/neues')}>{t('Version')} {__APP_VERSION__}: {t('Was ist neu')}{fresh && <b className="ml-1.5 bg-gold px-1 text-ink">{t('NEU')}</b>}</button>
        </footer>
        <HintBar className="menu-hints" />
      </div>
    </main>
  );
}
