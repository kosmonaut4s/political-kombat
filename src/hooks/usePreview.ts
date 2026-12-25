import { type RefObject, useEffect, useRef, useState } from 'react';
import { exposePreview } from '@/app/debug';
import { cinematics } from '@/app/liveMenu';
import { getRenderer, showStage } from '@/app/stage';
import { audio } from '@/game/audio/AudioManager';
import type { PreviewView } from '@/game/rendering/PreviewView';
import { useSettings } from '@/store/settings';

/** Owns the 3D turntable for as long as the screen is visible. */
export function usePreview(): { view: RefObject<PreviewView | null>; ready: boolean; error: string | null; busy: [boolean, boolean] } {
  const view = useRef<PreviewView | null>(null), [ready, setReady] = useState(false), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState<[boolean, boolean]>([false, false]);
  useEffect(() => {
    let gone = false;
    cinematics.rest();
    void (async () => {
      try {
        const [gr, { PreviewView }] = await Promise.all([getRenderer(), import('@/game/rendering/PreviewView')]);
        if (gone) return;
        const v = new PreviewView(gr, { calm: useSettings.getState().graphics.reducedMotion, sound: (id, gain = 1, pan = 0, rate = 1) => audio.play(id, { gain, pan, rate }) });
        v.onLoading = (i, b) => setBusy((o) => (i ? [o[0], b] : [b, o[1]]));
        gr.onQuality = () => v.applyQuality();
        view.current = v; exposePreview(v);
        gr.resize(true);
        showStage(true);
        v.start();
        setReady(true);
      } catch (e) { if (!gone) setError(e instanceof Error ? e.message : String(e)); }
    })();
    return () => { gone = true; showStage(false); view.current?.dispose(); view.current = null; exposePreview(null); };
  }, []);
  return { view, ready, error, busy };
}
