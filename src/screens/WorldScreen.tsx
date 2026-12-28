import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { exposeWorld } from '@/app/debug';
import { useDevice } from '@/app/device';
import { cinematics } from '@/app/liveMenu';
import { enableMenuNav } from '@/app/menuNav';
import { getRenderer, showStage } from '@/app/stage';
import { Icon } from '@/components/ui/Icons';
import { avatarConfig } from '@/game/characters/storyAvatar';
import { useBack } from '@/hooks/useBack';
import { useMusic } from '@/hooks/useMusic';
import { useT } from '@/hooks/useT';
import { useSettings } from '@/store/settings';
import { useStoryAvatar } from '@/store/storyAvatar';
import type { Thing } from '@/world/core/chunk';
import type { WorldSession } from '@/world/WorldSession';

const KEYS = {
  keyboard: [['W A S D', 'Gehen'], ['Umschalt', 'Rennen'], ['Leertaste', 'Springen'], ['V', 'Perspektive'], ['Esc', 'Zurück']],
  gamepad: [['L', 'Gehen'], ['RT', 'Rennen'], ['A / ✕', 'Springen'], ['Y / △', 'Perspektive'], ['Start', 'Zurück']],
} as const;
/** two buttons fit next to each other on a phone that is held upright */
const THUMB = { fontSize: 'clamp(0.95rem, 3.6vw, 1.28rem)' };

/** Berlin, and under /berlin/test the plain area on which the engine is tried. No menu leads here yet. */
export function WorldScreen() {
  const go = useNavigate(), test = useParams().place === 'test', t = useT(), device = useDevice((s) => s.device), showFps = useSettings((s) => s.graphics.showFps);
  const area = useRef<HTMLDivElement>(null), fps = useRef<HTMLDivElement>(null), world = useRef<WorldSession | null>(null);
  const [ready, setReady] = useState(false), [error, setError] = useState<string | null>(null), [thing, setThing] = useState<Thing | null>(null), [read, setRead] = useState<Thing | null>(null);
  const leave = useCallback(() => { void go('/menue', { replace: true }); }, [go]);
  useMusic(null, 'plaza'); useBack(leave);

  useEffect(() => {
    let gone = false, end = () => {};
    cinematics.close();
    void (async () => {
      try {
        const [gr, { WorldSession }, place] = await Promise.all([getRenderer(), import('@/world/WorldSession'), (test ? import('@/world/stream/testPlace') : import('@/world/city/cityPlace')).then((m) => m.openPlace())]);
        if (gone) return;
        const giveBack = gr.lend();
        gr.onQuality = null; gr.onResize = null; gr.onLost = (lost) => showStage(!lost);
        end = () => { gr.onQuality = gr.onLost = null; giveBack(); };
        gr.resize(true);
        const s = await WorldSession.open(gr, {
          hero: avatarConfig(useStoryAvatar.getState().avatar), ...place, area: area.current!,
          onThing: (at) => { setThing(at); setRead(null); }, onUse: (at) => setRead((old) => (old ? null : at)), onLeave: leave,
        });
        if (gone) { s.dispose(); return; }
        gr.onQuality = (q) => s.quality(q);
        world.current = s; exposeWorld(s); enableMenuNav(false); s.start(); showStage(true); setReady(true);
      } catch (e) { if (!gone) { setError(e instanceof Error ? e.message : String(e)); end(); } }
    })();
    return () => { gone = true; exposeWorld(null); enableMenuNav(true); showStage(false); world.current?.dispose(); world.current = null; end(); };
  }, [leave, test]);
  useEffect(() => {
    if (!ready || !showFps) return;
    const n = window.setInterval(() => { const f = world.current?.stats(); if (f && fps.current) fps.current.textContent = `${Math.round(f.fps)} FPS · ${f.quality} · ${Math.round(f.scale * 100)} % · ${Math.round(f.triangles / 1000)}k`; }, 500);
    return () => clearInterval(n);
  }, [ready, showFps]);

  // a second finger never makes a click while the first one walks
  const act = () => world.current?.give('use'), USE = { onClick: act, onPointerDown: (e: PointerEvent) => { if (!e.isPrimary) act(); } };
  const touch = device === 'touch', use = touch ? null : device === 'gamepad' ? 'X / □' : 'E';
  return (
    <div className="absolute inset-0 select-none" data-testid="world" data-status={error ? 'error' : ready ? 'live' : 'loading'}>
      <div ref={area} className="absolute inset-0 touch-none" />
      {!ready && <div className="absolute inset-0 grid place-items-center bg-ink p-6"><div className="text-center" role="status"><p className="title text-3xl">{t(error ?? 'Die Welt wird aufgebaut')}</p>{error && <button type="button" className="btn btn-red mt-5" onClick={leave}>{t('Zurück')}</button>}</div></div>}
      {ready && <>
        <header className="pointer-events-none absolute top-[calc(var(--safe-t)+0.75rem)] left-[calc(var(--safe-l)+0.75rem)] flex items-center gap-3">
          <button type="button" className="icon-btn pointer-events-auto" data-sound="back" aria-label={t('Zurück')} onClick={leave}><Icon name="back" /></button>
          <span className="label bg-ink/70 px-3 py-1 text-[0.95rem]">{t(test ? 'Testfläche' : 'Berlin-Mitte')}</span>
        </header>
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--safe-b)+4.2rem)] grid place-items-center px-4" aria-live="polite">
          {read ? <div className="sheet max-w-md px-5 py-4" data-testid="world-text"><h2 className="title text-xl">{t(read.title)}</h2><p className="mt-1 leading-snug">{t(read.text)}</p><button type="button" className="btn pointer-events-auto mt-3" style={THUMB} {...USE}>{use && <kbd className="key">{use}</kbd>}{t('Schließen')}</button></div>
            : thing && <button type="button" className="btn pointer-events-auto" data-testid="world-use" {...USE}>{use && <kbd className="key">{use}</kbd>}{t('{thing} ansehen', { thing: t(thing.title) })}</button>}
        </div>
        {touch ? (
          <div className="absolute right-[calc(var(--safe-r)+1rem)] bottom-[calc(var(--safe-b)+1rem)] flex gap-3">
            <button type="button" className="btn" style={THUMB} onPointerDown={() => world.current?.give('view')}>{t('Perspektive')}</button>
            <button type="button" className="btn btn-red" style={THUMB} onPointerDown={() => world.current?.give('jump')}>{t('Springen')}</button>
          </div>
        ) : (
          <ul className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--safe-b)+0.9rem)] flex flex-wrap justify-center gap-x-5 gap-y-1">
            {KEYS[device].map(([key, does]) => <li key={does} className="label flex items-center gap-2 bg-ink/60 px-2 text-[0.85rem]"><kbd className="key">{t(key)}</kbd>{t(does)}</li>)}
          </ul>
        )}
        {showFps && <div ref={fps} className="pointer-events-none absolute top-[calc(var(--safe-t)+4px)] left-1/2 -translate-x-1/2 bg-ink/70 px-2 text-[0.8rem] tabular-nums" />}
      </>}
    </div>
  );
}
