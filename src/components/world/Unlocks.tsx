import { useEffect, useState } from 'react';
import { audio } from '@/game/audio/AudioManager';
import { useT } from '@/hooks/useT';
import { useCheats } from '@/store/cheats';
import { useGuide } from '@/store/guide';
import { reachNow } from '@/store/reach';
import { useScenes } from '@/store/scenes';
import { STEPS, stepOf, TITLES } from '@/world/guide/ladder';

interface Fresh { step: number | null; title: string; opens: readonly string[]; percent: number }
/** Milliseconds one of them is to be seen, and a place that has only been found. */
const LONG = 7500, SHORT = 3500, /** names in one of them */ MOST = 8;

/** Says what has just opened, one after the other. While something else has the picture it waits. */
export function Unlocks({ quiet }: { quiet: boolean }) {
  const t = useT(), [all, setAll] = useState<readonly Fresh[]>([]), now = quiet ? undefined : all[0];
  useEffect(() => {
    let last = reachNow();
    const look = () => {
      const next = reachNow(), { percent } = next, from = stepOf(last.percent), to = stepOf(percent), known = last.done.seen, found = next.done.seen.filter((id) => !known.includes(id));
      // many at once are a save from another device, not somebody who walks
      const fresh: Fresh[] = (found.length > 2 ? [] : found).map((id) => ({ step: null, title: TITLES.get(id) ?? id, opens: [], percent }));
      if (to > from) fresh.push({ step: to, title: STEPS[to].name, opens: STEPS.slice(from + 1, to + 1).flatMap((s) => s.opens), percent });
      last = next; if (fresh.length) setAll((old) => [...old, ...fresh]);
    }, stops = [useGuide.subscribe(look), useScenes.subscribe(look), useCheats.subscribe(look)];
    return () => { for (const stop of stops) stop(); };
  }, []);
  useEffect(() => {
    if (!now) return;
    audio.play(now.step === null ? 'uiConfirm' : 'combo'); const n = window.setTimeout(() => setAll((old) => old.slice(1)), now.step === null ? SHORT : LONG);
    return () => clearTimeout(n);
  }, [now]);
  return now ? (
    <div className="unlocks" role="status" data-testid="unlocks" data-step={now.step ?? undefined}>
      <p className="label">{t(now.step === null ? 'Entdeckt' : 'Neu freigeschaltet')} · <span className="tabular-nums">{t('{n} % geschafft', { n: now.percent })}</span></p>
      <h3 className="title">{now.step === null ? t(now.title) : t('Stufe {n}: {name}', { n: now.step + 1, name: t(now.title) })}</h3>
      {!!now.opens.length && <p>{now.opens.slice(0, MOST).map((id) => t(TITLES.get(id)!)).join(' · ')}{now.opens.length > MOST && ` · +${now.opens.length - MOST}`}</p>}
    </div>
  ) : null;
}
