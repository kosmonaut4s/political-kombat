import { useState } from 'react';
import { Choice } from '@/components/ui/fields';
import { hudName, ROSTER } from '@/game/characters/roster';
import { STORY } from '@/game/modes/story';
import { IdeaBox, type Visit } from '@/components/world-places/IdeaBox';
import { useT } from '@/hooks/useT';
import { useCheats } from '@/store/cheats';
import { useEnergy } from '@/store/energy';
import { useProgress } from '@/store/progress';
import { useScenes } from '@/store/scenes';
import { useSettings } from '@/store/settings';
import { BOARDS } from '@/world/city/places';

const MEET = [['offer', 'Herausforderer'], ['attack', 'Angreifer'], ['mask', 'Maskierter'], ['job', 'Auftraggeber']] as const;
const TEMPO = [[1, '1×'], [3, '3×'], [10, '10×']] as const;

/** The section of the open world in the admin panel. What is not given is not offered. */
export function WorldCheats({ onJump, onCall, onClear, onMeet, onVisit }: { /** to an idea of a player */ onVisit?(to: Visit): void; /** has a passer-by come */ onMeet?(as: 'offer' | 'attack' | 'mask' | 'job'): void; /** to the board of a famous place */ onJump?(place: string): void; onCall?(fighter: string): void; onClear?(): void }) {
  const [mail, setMail] = useState(false), t = useT(), { fly, speed, leap, set } = useCheats(), fictional = useSettings((s) => s.game.fictional), story = useProgress((s) => s.story);
  return <>
    <h3 className="label">{t('Welt')}</h3>
    <div className="cheats-line" data-testid="world-cheats">
      <div className="seg"><button type="button" aria-pressed={fly} onClick={() => set({ fly: !fly })}>{t('Fliegen')}</button><button type="button" aria-pressed={leap} onClick={() => set({ leap: !leap })}>{t('Supersprung')}</button><button type="button" onClick={() => useEnergy.getState().fill()}>{t('Energie auffüllen')}</button></div>
      <div className="seg items-center"><span className="label px-1 text-[0.86rem]" aria-hidden="true">{t('Tempo')}</span><Choice label="Tempo" value={speed} options={TEMPO} onChange={(v) => set({ speed: v })} /></div>
    </div>
    <h3 className="label">Story<span className="text-mute"> · {story}/{STORY.length}</span></h3>
    {/* Berlin opens with the end of the story. Whoever sets it back also gets the film of the arrival again, so that the whole way into the city can be tried once more. */}
    <div className="seg"><button type="button" onClick={() => useProgress.getState().finishChapter(STORY.length)}>{t('Story abschließen')}</button><button type="button" onClick={() => { useProgress.setState({ story: 0 }); useScenes.getState().mark({ arrived: false }); }}>{t('Story zurücksetzen')}</button></div>
    {onVisit && <details onToggle={(e) => setMail(e.currentTarget.open)}><summary className="label cursor-pointer py-2">{t('Postfach: Ideen der Spieler')}</summary>{mail && <IdeaBox onVisit={onVisit} />}</details>}
    {onJump && <><h3 className="label">{t('Hinspringen')}</h3><div className="seg">{BOARDS.map((b) => <button key={b.id} type="button" data-jump={b.id} onClick={() => onJump(b.id)}>{t(b.id === 'memorial' ? 'Holocaust-Mahnmal' : b.title)}</button>)}</div></>}
    {onCall && <><h3 className="label">{t('Gegner herbeirufen')}</h3><div className="seg">{ROSTER.map((c) => <button key={c.id} type="button" data-call={c.id} onClick={() => onCall(c.id)}>{hudName(c, fictional)}</button>)}{onClear && <button type="button" onClick={onClear}>{t('Gegner wegschicken')}</button>}</div></>}
    {onMeet && <><h3 className="label">{t('Passanten schicken')}</h3><div className="seg">{MEET.map(([as, name]) => <button key={as} type="button" data-meet={as} onClick={() => onMeet(as)}>{t(name)}</button>)}</div></>}
  </>;
}
