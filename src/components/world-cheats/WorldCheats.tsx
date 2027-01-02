import { useState } from 'react';
import { Choice } from '@/components/ui/fields';
import { hudName, ROSTER } from '@/game/characters/roster';
import { STORY } from '@/game/modes/story';
import { CreditBox } from '@/components/office/CreditBox';
import { LifeBox } from '@/components/world-life/LifeBox';
import { IdeaBox, type Visit } from '@/components/world-places/IdeaBox';
import { useT } from '@/hooks/useT';
import { useCheats } from '@/store/cheats';
import { useEnergy } from '@/store/energy';
import { useProgress } from '@/store/progress';
import { useRocket } from '@/store/rocket';
import { useScenes } from '@/store/scenes';
import { useSettings } from '@/store/settings';
import { ARENAS } from '@/world/city/arenas';
import type { District } from '@/world/city/life';
import { ROOFS } from '@/world/city/roofs';
import { NEW_PLACES, type NewPlace } from '@/world/city/news';
import { BOARDS } from '@/world/city/places';
import { FEST_TEXTS, type Kind, KINDS } from '@/world/guide/fests';
import { COUNT_TEXTS, QUARTERS, type Result } from '@/world/guide/quarters';
import { CHAPTERS } from '@/world/guide/tale';

const MEET = [['offer', 'Herausforderer'], ['attack', 'Angreifer'], ['mask', 'Maskierter'], ['job', 'Auftraggeber']] as const;
/** How far one is in the city, as a preview. */
const REACH = [[null, 'Echt'], [0, '0 %'], [10, '10 %'], [25, '25 %'], [55, '55 %'], [100, '100 %']] as const;
const TEMPO = [[1, '1×'], [3, '3×'], [10, '10×']] as const;
export const WORLD_TABS = [['world', 'Welt'], ['places', 'Orte'], ['people', 'Gegner'], ['mail', 'Postfach']] as const;
const hidden = (p: NewPlace) => p.id.startsWith('geheim-');

interface Props {
  tab: string;
  /** to a place that is new or hidden */ onGo?(to: NewPlace): void;
  /** to where the last jump began */ onBack?: (() => void) | null;
  /** to an idea of a player */ onVisit?(to: Visit): void;
  /** has a passer-by come */ onMeet?(as: 'offer' | 'attack' | 'mask' | 'job'): void;
  /** to the board of a famous place, or to an arena */ onJump?(place: string): void;
  /** shows the whole change of a district */ onLife?(): void; /** and what one repair does */ onRepair?(d: District): void;
  /** the event of the city begins at once, only for the admin */ onFest?(kind: Kind): void;
  /** the city has the colour of that district, of all or of nobody, and with `undefined` the one it was given */ onCount?(won: Result | undefined): void;
  /** the walls of lamps report something at once, with the film about that or without it */ onNews?(film: boolean): void;
  /** begins a chapter of the story of the light, where it is played */ onTale?(n: number): void;
  onCall?(fighter: string): void; onClear?(): void;
}
/** The sections of the open world in the admin panel. What is not given is not offered. */
export function WorldCheats({ tab, onGo, onBack, onJump, onCall, onClear, onMeet, onVisit, onLife, onRepair, onFest, onCount, onNews, onTale }: Props) {
  const [find, setFind] = useState(''), t = useT(), { fly, speed, leap, reach, set } = useCheats(), fictional = useSettings((s) => s.game.fictional), story = useProgress((s) => s.story);
  if (tab === 'mail') return onVisit ? <IdeaBox onVisit={onVisit} /> : null;
  if (tab === 'people') return <>
    {onCall && <><h3 className="label">{t('Gegner herbeirufen')}</h3><div className="seg">{ROSTER.map((c) => <button key={c.id} type="button" data-call={c.id} onClick={() => onCall(c.id)}>{hudName(c, fictional, t)}</button>)}{onClear && <button type="button" onClick={onClear}>{t('Gegner wegschicken')}</button>}</div></>}
    {onMeet && <><h3 className="label">{t('Passanten schicken')}</h3><div className="seg">{MEET.map(([as, name]) => <button key={as} type="button" data-meet={as} onClick={() => onMeet(as)}>{t(name)}</button>)}</div></>}
  </>;
  if (tab === 'places') {
    const groups: [title: string, all: { id: string; name: string; go(): void }[]][] = [
      ['Berühmte Orte', onJump ? BOARDS.map((b) => ({ id: b.id, name: b.id === 'memorial' ? 'Holocaust-Mahnmal' : b.title, go: () => onJump(b.id) })) : []],
      ['Arenen', onJump ? ARENAS.map((a) => ({ id: `arena-${a.id}`, name: a.title, go: () => onJump(`arena-${a.id}`) })) : []],
      ['Dachpartys', onJump ? ROOFS.map((r) => ({ id: `dach-${r.id}`, name: r.title, go: () => onJump(`dach-${r.id}`) })) : []],
      ['Neu in Berlin', onGo ? NEW_PLACES.filter((p) => !hidden(p)).map((p) => ({ id: `neu-${p.id}`, name: p.title, go: () => onGo(p) })) : []],
      ['Geheimnisse', onGo ? NEW_PLACES.filter(hidden).map((p) => ({ id: p.id, name: p.title, go: () => onGo(p) })) : []],
    ], wanted = find.trim().toLowerCase(), found = groups.map(([title, all]) => [title, all.filter((p) => t(p.name).toLowerCase().includes(wanted))] as const).filter(([, all]) => all.length);
    return <>
      <div className="cheats-line"><input className="cheats-find" type="search" value={find} placeholder={t('Ort suchen …')} aria-label={t('Ort suchen …')} onChange={(e) => setFind(e.target.value)} />{onBack && <div className="seg"><button type="button" onClick={onBack} data-testid="cheats-back">{t('Zurück zum letzten Ort')}</button></div>}</div>
      {!found.length && <p className="text-mute" role="status">{t('Kein Ort mit diesem Namen.')}</p>}
      {found.map(([title, all]) => <div key={title}><h3 className="label">{t(title)}</h3><div className="seg">{all.map((p) => <button key={p.id} type="button" data-jump={p.id} onClick={p.go}>{t(p.name)}</button>)}</div></div>)}
    </>;
  }
  return <>
    <h3 className="label">{t('Welt')}</h3>
    <div className="cheats-line" data-testid="world-cheats">
      <div className="seg"><button type="button" aria-pressed={fly} onClick={() => set({ fly: !fly })}>{t('Fliegen')}</button><button type="button" aria-pressed={leap} onClick={() => set({ leap: !leap })}>{t('Supersprung')}</button><button type="button" onClick={() => useEnergy.getState().fill()}>{t('Energie auffüllen')}</button></div>
      <div className="seg items-center"><span className="label px-1 text-[0.86rem]" aria-hidden="true">{t('Tempo')}</span><Choice label="Tempo" value={speed} options={TEMPO} onChange={(v) => set({ speed: v })} /></div>
    </div>
    <CreditBox />
    {onLife && onRepair && <LifeBox onFilm={onLife} onRepair={onRepair} />}
    {onTale && <><h3 className="label">{t('Geschichte vom Licht')}</h3><div className="seg">{CHAPTERS.map((c, n) => <button key={c.name} type="button" title={t(c.name)} aria-label={t(c.name)} data-testid={`tale-to-${n}`} onClick={() => onTale(n)}>{n + 1}</button>)}</div></>}
    {onJump && <><h3 className="label">{t('Rakete')}</h3><div className="seg"><button type="button" data-testid="rocket-to" onClick={() => onJump('raumhafen')}>{t('Zum Raumhafen')}</button><button type="button" data-testid="rocket-finish" onClick={() => useRocket.getState().finish()}>{t('Rakete fertig bauen')}</button><button type="button" data-testid="rocket-reset" onClick={() => useRocket.getState().reset()}>{t('Rakete zurücksetzen')}</button></div></>}
    {onCount && <><h3 className="label">{t('Hochrechnung vorziehen')}</h3><div className="seg">{QUARTERS.map((q, i) => <button key={q.name} type="button" data-testid={`count-${i}`} onClick={() => onCount(i)}>{t(q.name)}</button>)}<button type="button" data-testid="count-all" onClick={() => onCount('all')}>{t(COUNT_TEXTS.all)}</button><button type="button" data-testid="count-none" onClick={() => onCount(undefined)}>{t('Wieder das echte Ergebnis')}</button></div></>}
    {onFest && <><h3 className="label">{t('Stadtereignis')}</h3><div className="seg">{KINDS.map((k) => <button key={k} type="button" data-testid={`fest-${k}`} onClick={() => onFest(k)}>{t(FEST_TEXTS[k].start)}</button>)}</div></>}
    {onNews && <><h3 className="label">{t('Eilmeldung')}</h3><div className="seg"><button type="button" data-testid="news-now" onClick={() => onNews(false)}>{t('Jetzt senden')}</button><button type="button" data-testid="news-film" onClick={() => onNews(true)}>{t('Mit Film')}</button></div></>}
    <h3 className="label">{t('Stadtfortschritt')}<span className="text-mute"> · {t('Vorschau, Dein Spielstand bleibt.')}</span></h3>
    <div className="seg" data-testid="reach-preview">{REACH.map(([n, name]) => <button key={name} type="button" aria-pressed={reach === n} onClick={() => set({ reach: n })}>{t(name)}</button>)}</div>
    <h3 className="label">Story<span className="text-mute"> · {story}/{STORY.length}</span></h3>
    {/* Berlin opens with the end of the story. Whoever sets it back also gets the film of the arrival again, so that the whole way into the city can be tried once more. */}
    <div className="seg"><button type="button" onClick={() => useProgress.getState().finishChapter(STORY.length)}>{t('Story abschließen')}</button><button type="button" onClick={() => { useProgress.setState({ story: 0 }); useScenes.getState().mark({ arrived: false }); }}>{t('Story zurücksetzen')}</button></div>
  </>;
}
