import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import { audio } from '@/game/audio/AudioManager';
import { input } from '@/game/input/InputManager';
import { ProfileGate } from '@/screens/ProfileScreen';
import { useOnline } from '@/store/online';
import { useProfile } from '@/store/profile';
import { useSettings } from '@/store/settings';
import { exposeAudio } from './debug';
import { startDeviceWatch } from './device';
import { startMenuNav } from './menuNav';
import { mountStage } from './stage';
import { startUiSounds } from './uiSound';
import { UpdateNotice } from './UpdateNotice';
import { useT } from '@/hooks/useT';

/** What can be read without a name. */
const OPEN: ReadonlySet<string> = new Set(['/', '/impressum', '/neues', '/feedback', '/admin']);

/** Holds the one canvas of the game; every screen is drawn above it. */
export function App() {
  const canvas = useRef<HTMLCanvasElement>(null), sound = useSettings((s) => s.audio), calm = useSettings((s) => s.graphics.reducedMotion), controls = useSettings((s) => s.controls), language = useSettings((s) => s.general.language), t = useT();
  useEffect(() => {
    mountStage(canvas.current!);
    exposeAudio(audio);
    startUiSounds();
    startMenuNav();
    startDeviceWatch();
    const unlock = () => void audio.unlock();
    for (const t of ['pointerup', 'keydown', 'touchend'] as const) addEventListener(t, unlock, { once: true, capture: true });
    // the right mouse button belongs to the game; in a field for text its menu pastes and corrects
    addEventListener('contextmenu', (e) => { if (!(e.target as Element).closest('input, textarea')) e.preventDefault(); });
  }, []);
  // the Back key leaves an online room like every button does
  const { pathname } = useLocation();
  // nobody plays without a name; whoever has to give another one is not pulled out of a fight for it
  const asks = useProfile((s) => (!s.nick && !OPEN.has(pathname) && !pathname.startsWith('/flug/')) || (!!s.problem && (pathname === '/menue' || pathname === '/profil')));
  useEffect(() => { useOnline.getState().visit(pathname); }, [pathname]);
  useEffect(() => { audio.setVolumes(sound); }, [sound]);
  useEffect(() => { document.documentElement.lang = language; document.title = t('POLITICAL KOMBAT – satirisches 3D-Kampfspiel'); }, [language, t]);
  useEffect(() => { input.keys = controls.keys; input.pad = controls.pad; input.deadZone = controls.deadZone; input.vibration = controls.vibration; }, [controls]);
  return (
    <div className={`absolute inset-0 isolate overflow-hidden ${calm ? 'calm' : ''}`}>
      <canvas ref={canvas} className="absolute inset-0 -z-5 size-full" style={{ visibility: 'hidden', touchAction: 'none' }} />
      {asks ? <ProfileGate /> : <Outlet />}
      <UpdateNotice />
    </div>
  );
}
