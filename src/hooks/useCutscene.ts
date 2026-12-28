import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { exposeScene } from '@/app/debug';
import { cinematics } from '@/app/liveMenu';
import { getRenderer, showStage } from '@/app/stage';
import { audio } from '@/game/audio/AudioManager';
import type { Cutscene, CutsceneOptions } from '@/game/cinematic/Cutscene';
import type { Reel } from '@/game/rendering/Reel';
import { narrator } from '@/services/announcer';

export interface Film { state: 'loading' | 'playing' | 'over'; /** what the narrator is saying */ line: string | null; paused: boolean }
export interface FilmControls { next(): void; skip(): void; pause(on: boolean): void }
/** What is played, where and by whom; the text in the language of the player. */
export type Staged = Pick<CutsceneOptions, 'plan' | 'text' | 'arena' | 'hero' | 'rival' | 'seed'>;

/**
 * Owns the stage for as long as a scene is shown on it. `fail` is called where it cannot be shown, because the device is too weak or something
 * went wrong: then the game goes on without it. A component shows one scene in its life; the next one gets a new `key`.
 */
export function useCutscene(stage: () => Staged | Promise<Staged>, fail: () => void): Film & FilmControls {
  const [film, setFilm] = useState<Film>({ state: 'loading', line: null, paused: false }), scene = useRef<{ s: Cutscene; sync(): void } | null>(null), what = useRef(stage), failed = useRef(fail);
  useLayoutEffect(() => { failed.current = fail; });
  useEffect(() => {
    let gone = false, reel: Reel | null = null, seen = '', leave = () => undefined as void;
    // two stages at once are too much for a phone
    cinematics.close();
    const hidden = () => { if (document.hidden) { scene.current?.s.pause(true); scene.current?.sync(); } };
    void (async () => {
      try {
        const [gr, { Cutscene }, staged, { Reel, paceFor }] = await Promise.all([getRenderer(), import('@/game/cinematic/Cutscene'), what.current(), import('@/game/rendering/Reel')]);
        if (gone) return;
        if (!cinematics.suits(gr)) { failed.current(); return; }
        // the scene keeps what it has been built with; only the resolution follows the frame rate
        gr.onQuality = null; gr.onResize = null;
        const giveBack = gr.lend();
        leave = () => { gr.onLost = null; giveBack(); };
        gr.resize(true);
        const s = await Cutscene.open(gr, { ...staged, voice: narrator(), sound: (id, gain = 1, pan = 0, rate = 1) => audio.play(id, { gain, pan, rate }) });
        if (gone) { s.dispose(); return; }
        const sync = () => { const now = `${s.done}|${s.paused}|${s.line}`; if (now !== seen) { seen = now; setFilm({ state: s.done ? 'over' : 'playing', line: s.line, paused: s.paused }); } };
        scene.current = { s, sync };
        // a scene that has begun is shown to its end, however slow the device is
        const film = reel = new Reel(gr, paceFor('story', gr), { update: (dt) => s.update(dt), draw: () => s.draw(), shown: sync, spare: () => s.spare(), giveUp: (broken) => { if (broken && !gone) failed.current(); }, rest: () => (s.paused ? 200 : 0) });
        // a graphics chip that lets go of the picture gives it back a moment later; the narrator goes on meanwhile
        gr.onLost = (lost) => showStage(!lost, true);
        document.addEventListener('visibilitychange', hidden);
        s.update(0); s.draw(); hidden(); sync();
        showStage(true, true);
        film.start();
        exposeScene({ scene: s, step: (seconds) => { film.stop(); for (let i = 0; i < seconds * 60; i++) s.update(1 / 60); s.draw(); sync(); } });
      } catch (e) { if (!gone) { console.warn('Die Szene konnte nicht aufgebaut werden, es geht ohne sie weiter.', e); failed.current(); } }
    })();
    return () => { gone = true; reel?.stop(); document.removeEventListener('visibilitychange', hidden); exposeScene(null); showStage(false); scene.current?.s.dispose(); scene.current = null; leave(); };
  }, []);
  const control = useCallback((run: (s: Cutscene) => void) => { const now = scene.current; if (now) { run(now.s); now.sync(); } }, []);
  // whoever wants to go on while the picture stands still wants it to move again first
  const next = useCallback(() => control((s) => { if (s.paused) s.pause(false); else s.next(); }), [control]), skip = useCallback(() => control((s) => { s.pause(false); s.skip(); }), [control]), pause = useCallback((on: boolean) => control((s) => s.pause(on)), [control]);
  return { ...film, next, skip, pause };
}
