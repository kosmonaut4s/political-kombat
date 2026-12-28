import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { exposeScene } from '@/app/debug';
import { cinematics } from '@/app/liveMenu';
import { enableMenuNav } from '@/app/menuNav';
import { FilmFrame } from '@/components/FilmFrame';
import { audio } from '@/game/audio/AudioManager';
import type { Cutscene } from '@/game/cinematic/Cutscene';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { Reel } from '@/game/rendering/Reel';
import type { Film } from '@/hooks/useCutscene';
import { tr } from '@/i18n';
import { narrator } from '@/services/announcer';
import type { Pick } from '@/store/run';
import { useSettings } from '@/store/settings';
import type { CityFilm, CityScene } from '@/world/cinema/CityFilm';
import type { Spot } from '@/world/fight/spot';
import type { WorldSession } from '@/world/WorldSession';

interface Props { world: WorldSession; gr: GameRenderer; spot: Spot; scene: CityScene; cast: { hero: Pick; rival?: Pick }; /** the film has the picture now: whoever plays in it must not stand in the city as well */ onStart?: () => void; /** `seen` is false when the film could not be shown and may come another time */ onDone: (seen: boolean) => void }

/**
 * A film in the middle of Berlin. The world runs on until everything is there, but hears nobody. `onDone` is called exactly once: at the end, after a
 * skip, and where there is no film on this device or something goes wrong. The last picture stays until this component is taken away; only then the
 * world is drawn again, goes on and listens. Whoever wants it to be deaf after that says so in an effect. One component shows one film.
 */
export function CityFilmView(props: Props) {
  const [film, setFilm] = useState<Film>({ state: 'loading', line: null, paused: false }), playing = useRef<{ s: Cutscene; sync(): void } | null>(null), what = useRef(props), done = useRef(props.onDone), finish = useRef(() => {}), finished = useRef(false);
  useLayoutEffect(() => { done.current = props.onDone; });
  // A layout effect: when the whole screen is left, its end comes before that of the world.
  useLayoutEffect(() => {
    const { world, gr, spot, scene, cast } = what.current, { onLost, onResize } = gr;
    let gone = false, city: CityFilm | null = null, reel: Reel | null = null, giveBack = () => {}, seen = '';
    const end = finish.current = (seen = true) => {
      if (gone || finished.current) return;
      finished.current = true; reel?.stop();
      // a canvas with a new size is empty
      if (city) gr.onResize = () => city!.scene.draw();
      setFilm({ state: 'over', line: null, paused: false });
      // not at once: the key that has skipped the film would still reach the world, which then listens again
      setTimeout(() => { if (!gone) done.current(seen); });
    };
    const hidden = () => { if (document.hidden) { playing.current?.s.pause(true); playing.current?.sync(); } };
    world.listen(false); enableMenuNav(true);
    gr.onLost = (lost) => { onLost?.(lost); if (lost) end(); };
    void (async () => {
      try {
        const [{ openCityFilm }, { Reel, paceFor }] = await Promise.all([import('@/world/cinema/CityFilm'), import('@/game/rendering/Reel')]);
        if (gone) return;
        if (!cinematics.allowed || !cinematics.suits(gr)) { end(); return; }
        const now = await openCityFilm(gr, world, spot, { plan: scene.plan, text: scene.text.map((line) => tr(line)) }, cast, {
          voice: narrator(), calm: useSettings.getState().graphics.reducedMotion, sound: (id, gain = 1, pan = 0, rate = 1) => audio.play(id, { gain, pan, rate }),
        }, world.time, () => !gone && !finished.current);
        if (gone || finished.current) { now.close(); return; }
        const s = now.scene, sync = () => { if (s.done) { end(); return; } const is = `${s.paused}|${s.line}`; if (is !== seen) { seen = is; setFilm({ state: 'playing', line: s.line, paused: s.paused }); } };
        city = now; playing.current = { s, sync };
        world.pause(); what.current.onStart?.(); if (scene.plan.cast?.hero) world.figure(false);
        giveBack = gr.lend();
        const pace = paceFor('city', gr);
        // what the world could not afford the film cannot either
        pace.scale = Math.min(pace.scale, gr.scale);
        const roll = reel = new Reel(gr, pace, { update: (dt) => s.update(dt), draw: () => s.draw(), shown: sync, spare: () => false, giveUp: (broken) => { if (broken) end(); }, rest: () => (s.paused ? 200 : 0) });
        document.addEventListener('visibilitychange', hidden);
        s.update(0); s.draw(); hidden(); sync(); roll.start();
        exposeScene({ scene: s, step: (seconds) => { roll.stop(); for (let i = 0; i < seconds * 60; i++) s.update(1 / 60); s.draw(); sync(); } });
      } catch (e) { if (!gone) console.warn('Die Szene in der Stadt fällt aus.', e); end(false); }
    })();
    return () => {
      gone = true; reel?.stop(); document.removeEventListener('visibilitychange', hidden); enableMenuNav(false); playing.current = null;
      gr.onLost = onLost; gr.onResize = onResize;
      if (city) { exposeScene(null); city.close(() => { giveBack(); world.figure(true); world.advance(0); }); }
      world.listen(true); void world.resume();
    };
  }, []);
  const control = useCallback((run: (s: Cutscene) => void) => { const now = playing.current; if (now) { run(now.s); now.sync(); } }, []);
  // whoever wants to go on while the picture stands still wants it to move again first
  const next = useCallback(() => control((s) => { if (s.paused) s.pause(false); else s.next(); }), [control]), pause = useCallback((on: boolean) => control((s) => s.pause(on)), [control]);
  const skip = useCallback(() => { control((s) => { s.pause(false); s.skip(); }); finish.current(); }, [control]);
  return <FilmFrame film={{ ...film, next, skip, pause }} {...(film.state === 'loading' && { onBack: skip, backLabel: 'Szene überspringen' })} />;
}
