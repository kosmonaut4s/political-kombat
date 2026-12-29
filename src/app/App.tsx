import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import { audio } from '@/game/audio/AudioManager';
import { input } from '@/game/input/InputManager';
import { useOnline } from '@/store/online';
import { useSettings } from '@/store/settings';
import { startDeviceWatch } from './device';
import { startMenuNav } from './menuNav';
import { mountStage } from './stage';
import { startUiSounds } from './uiSound';
import { UpdateNotice } from './UpdateNotice';
import { useT } from '@/hooks/useT';

/** Holds the one canvas of the game; every screen is drawn above it. */
export function App() {
  const canvas = useRef<HTMLCanvasElement>(null), sound = useSettings((s) => s.audio), calm = useSettings((s) => s.graphics.reducedMotion), controls = useSettings((s) => s.controls), language = useSettings((s) => s.general.language), t = useT();
  useEffect(() => {
    mountStage(canvas.current!);
    startUiSounds();
    startMenuNav();
    startDeviceWatch();
    const unlock = () => void audio.unlock();
    for (const t of ['pointerup', 'keydown', 'touchend'] as const) addEventListener(t, unlock, { once: true, capture: true });
  }, []);
  // the Back key leaves an online room like every button does
  const { pathname } = useLocation();
  useEffect(() => { useOnline.getState().visit(pathname); }, [pathname]);
  useEffect(() => { audio.setVolumes(sound); }, [sound]);
  useEffect(() => { document.documentElement.lang = language; document.title = t('POLITICAL KOMBAT – satirisches 3D-Kampfspiel'); }, [language, t]);
  useEffect(() => { input.keys = controls.keys; input.pad = controls.pad; input.deadZone = controls.deadZone; input.vibration = controls.vibration; }, [controls]);
  return (
    <div className={`absolute inset-0 isolate overflow-hidden ${calm ? 'calm' : ''}`}>
      <canvas ref={canvas} className="absolute inset-0 -z-5 size-full" style={{ visibility: 'hidden', touchAction: 'none' }} />
      <Outlet />
      <UpdateNotice />
    </div>
  );
}
