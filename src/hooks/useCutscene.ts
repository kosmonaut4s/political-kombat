import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { exposeScene } from '@/app/debug';
import { cinematics } from '@/app/liveMenu';
import { getRenderer, showStage } from '@/app/stage';
import { audio } from '@/game/audio/AudioManager';
import type { Cutscene } from '@/game/cinematic/Cutscene';
import type { Reel } from '@/game/rendering/Reel';
import { STORY } from '@/game/modes/story';
import { narrator } from '@/services/announcer';
import { fightFor, type Pick } from '@/store/run';
import { tr } from '@/i18n';

export interface Film { state: 'loading' | 'playing' | 'over'; /** what the narrator is saying */ line: string | null; paused: boolean }
export interface FilmControls { next(): void; skip(): void; pause(on: boolean): void }

/**
 * Owns the stage for as long as a scene of the story is shown on it. `fail` is called where it cannot be shown, because the device is too
 * weak or something went wrong: then the same story is there to be read. A component shows one scene in its life; the next one gets a new `key`.
 */
export function useCutscene(chapter: number, part: 'before' | 'after', hero: Pick, fail: () => void): Film & FilmControls {
  const [film, setFilm] = useState<Film>({ state: 'loading', line: null, paused: false }), scene = useRef<{ s: Cutscene; sync(): void } | null>(null), what = useRef({ chapter, part, hero }), failed = useRef(fail);
  useLayoutEffect(() => { failed.current = fail; });
  useEffect(() => {
    let gone = false, reel: Reel | null = null, seen = '', leave = () => undefined as void;
    // two stages at once are too much for a phone
    cinematics.close();
    const hidden = () => { if (document.hidden) { scene.current?.s.pause(true); scene.current?.sync(); } };
    void (async () => {
      try {
        const { chapter: n, part: which, hero: me } = what.current, c = STORY[n];
        const [gr, { Cutscene }, { SCENES }, { Reel, paceFor }] = await Promise.all([getRenderer(), import('@/game/cinematic/Cutscene'), import('@/game/modes/scenes'), import('@/game/rendering/Reel')]);
        if (gone) return;
        if (!cinematics.suits(gr)) { failed.current(); return; }
        // the scene keeps what it has been built with; only the resolution follows the frame rate
        gr.onQuality = null; gr.onResize = null;
        const giveBack = gr.lend();
        leave = () => { gr.onLost = null; giveBack(); };
        gr.resize(true);
        // the rival wears what they will wear in the fight
        const rival = fightFor({ mode: 'story', chapter: n, won: false }, me, me, c.arena).players[1];
        const s = await Cutscene.open(gr, {
          plan: SCENES[n][which], text: c[which].map((line) => tr(line)), arena: c.arena, hero: me, rival, voice: narrator(), seed: 5 + n,
          sound: (id, gain = 1, pan = 0, rate = 1) => audio.play(id, { gain, pan, rate }),
        });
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
      } catch (e) { if (!gone) { console.warn('Die Szene konnte nicht aufgebaut werden, der Text bleibt.', e); failed.current(); } }
    })();
    return () => { gone = true; reel?.stop(); document.removeEventListener('visibilitychange', hidden); exposeScene(null); showStage(false); scene.current?.s.dispose(); scene.current = null; leave(); };
  }, []);
  const control = useCallback((run: (s: Cutscene) => void) => { const now = scene.current; if (now) { run(now.s); now.sync(); } }, []);
  // whoever wants to go on while the picture stands still wants it to move again first
  const next = useCallback(() => control((s) => { if (s.paused) s.pause(false); else s.next(); }), [control]), skip = useCallback(() => control((s) => { s.pause(false); s.skip(); }), [control]), pause = useCallback((on: boolean) => control((s) => s.pause(on)), [control]);
  return { ...film, next, skip, pause };
}
