import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { cinematics } from '@/app/liveMenu';
import { getRenderer, showStage } from '@/app/stage';
import { Screen } from '@/components/ui/Screen';
import { useNow } from '@/components/world-guide/EnergyChip';
import { appearance, avatarConfig, avatarName } from '@/game/characters/storyAvatar';
import { STORY } from '@/game/modes/story';
import type { StoryPreview } from '@/game/rendering/StoryPreview';
import { useMusic } from '@/hooks/useMusic';
import { useT } from '@/hooks/useT';
import { assetUrl } from '@/services/assetUrl';
import { energyAt, minutesTo, useEnergy } from '@/store/energy';
import { useGuide } from '@/store/guide';
import { useProgress } from '@/store/progress';
import { useScenes } from '@/store/scenes';
import { useSettings } from '@/store/settings';
import { useStoryAvatar } from '@/store/storyAvatar';
import { useWallet } from '@/store/wallet';
import { BOARDS } from '@/world/city/places';
import { RIVALS } from '@/world/fight/rivalList';
import { FILES } from '@/world/guide/guide';

const WALL = 'assets/ui/berlin_tor.webp';

/** In front of Berlin: who one is, how far one has come, and the way into the city. */
export function LobbyScreen() {
  const go = useNavigate(), t = useT(), avatar = useStoryAvatar((s) => s.avatar), calm = useSettings((s) => s.graphics.reducedMotion);
  const viewport = useRef<HTMLDivElement>(null), view = useRef<StoryPreview | null>(null), drag = useRef<{ id: number; x: number } | null>(null), [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const look = appearance(avatar), charge = useEnergy(), now = Math.max(useNow(), charge.at), energy = Math.floor(energyAt(charge, now));
  const beaten = useScenes((s) => s.beaten.length), credits = useWallet((s) => s.credits), found = useGuide((s) => FILES.filter((f) => s.found.includes(f.id)).length), shown = useGuide((s) => s.shown.length), chapters = Math.min(STORY.length, useProgress((s) => s.story));
  useMusic('story');

  useEffect(() => {
    let gone = false, cleanup = () => {};
    cinematics.close();
    void (async () => {
      try {
        const [gr, { StoryPreview }] = await Promise.all([getRenderer(), import('@/game/rendering/StoryPreview')]);
        if (gone || !viewport.current) return;
        const v = new StoryPreview(gr, viewport.current, calm, WALL);
        gr.onQuality = null; gr.onResize = null; gr.onLost = (lost) => showStage(!lost);
        cleanup = () => { gr.onLost = null; v.dispose(); };
        view.current = v; gr.resize(true); showStage(true);
        await v.dress(avatarConfig(useStoryAvatar.getState().avatar));
        if (!gone) setState('ready');
      } catch { if (!gone) setState('failed'); }
    })();
    return () => { gone = true; showStage(false); cleanup(); view.current = null; };
  }, [calm, look]);

  const rows: readonly (readonly [name: string, value: string, share: number | null, note?: string])[] = [
    ['Gegner besiegt', `${beaten} / ${RIVALS.length}`, beaten / RIVALS.length],
    ['Energie', `${energy} / ${charge.most}`, energy / charge.most, energy < charge.most ? t('Voll in {n} Minuten', { n: minutesTo(charge, charge.most, now) }) : undefined],
    ['Geheimakten', `${found} / ${FILES.length}`, found / FILES.length],
    ['Orte der Führung', `${shown} / ${BOARDS.length}`, shown / BOARDS.length],
    ['Kapitel der Story', `${chapters} / ${STORY.length}`, chapters / STORY.length],
    ['Credits', String(credits), null],
  ];
  return (
    <Screen title="Berlin-Mitte" sub="Dein Spielstand" onBack={useCallback(() => { void go('/menue'); }, [go])}>
      {state !== 'ready' && <div className="absolute inset-0 -z-10 bg-ink bg-cover bg-center" style={{ backgroundImage: `linear-gradient(rgb(8 9 12 / 0.45), rgb(8 9 12 / 0.45)), url('${assetUrl(WALL)}')` }} aria-hidden="true" />}
      <div className="flex min-h-0 flex-1 gap-4 px-4 pb-3 sm:px-14 portrait:flex-col" data-testid="lobby" data-state={state}>
        <div ref={viewport} className="relative min-h-0 min-w-0 flex-1 cursor-grab touch-none" onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { id: e.pointerId, x: e.clientX }; } }}
          onPointerMove={(e) => { if (drag.current?.id === e.pointerId) { view.current?.rotate(e.clientX - drag.current.x); drag.current.x = e.clientX; } }} onLostPointerCapture={() => { drag.current = null; }}>
          {state !== 'ready' && <p className="label absolute inset-x-0 top-1/2 text-center" role="status">{t(state === 'failed' ? 'Die 3D-Vorschau ist nicht verfügbar.' : 'Figur wird geladen …')}</p>}
        </div>
        <section className="sheet flex min-h-0 w-[min(27rem,46vw)] flex-none flex-col self-center p-4 portrait:w-full" style={{ maxHeight: '100%' }}>
          <p className="label text-[0.88rem] text-mute">{t('Du spielst als')}</p>
          <h2 className="title text-[clamp(1.3rem,4.5vh,2.2rem)] break-words" data-testid="lobby-name">{avatarName(avatar)}</h2>
          <dl className="scroll mt-2 grid min-h-0 grid-cols-2 gap-x-5 gap-y-2">
            {rows.map(([name, value, share, note]) => (
              <div key={name}>
                <dt className="label text-[0.82rem] text-mute">{t(name)}</dt>
                <dd><span className="title text-xl tabular-nums">{value}</span>{note && <span className="label block text-[0.75rem] text-mute">{note}</span>}{share !== null && <span className="mt-1 block h-1.5 bg-paper/15" aria-hidden="true"><i className="block h-full bg-gold" style={{ width: `${share * 100}%` }} /></span>}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex flex-none flex-wrap gap-2">
            <button type="button" className="btn btn-red" data-autofocus="" autoFocus data-sound="start" data-testid="lobby-start" onClick={() => void go('/berlin')}>{t('Berlin starten')}</button>
            <button type="button" className="btn low:px-4! low:text-[1.05rem]!" onClick={() => void go('/story/figur?lobby')}>{t('Figur ändern')}</button>
            <button type="button" className="btn low:px-4! low:text-[1.05rem]!" onClick={() => void go('/story')}>{t('Kapitel')}</button>
            <button type="button" className="btn low:px-4! low:text-[1.05rem]!" data-testid="lobby-office" onClick={() => void go('/amt')}>{t('Bürgeramt')}</button>
          </div>
        </section>
      </div>
    </Screen>
  );
}
