import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAdmin } from '@/app/admin';
import { exposeFight } from '@/app/debug';
import { noteDevice, noteGamepad, useDevice } from '@/app/device';
import { cinematics } from '@/app/liveMenu';
import { addBack, enableMenuNav } from '@/app/menuNav';
import { getRenderer } from '@/app/stage';
import { CheatPanel } from '@/components/cheats/CheatPanel';
import { ComboHints, comboHintsVisible } from '@/components/ComboHints';
import { Hud } from '@/components/hud/Hud';
import { HudController } from '@/components/hud/HudController';
import { MoveList, useKeyLabels } from '@/components/MoveList';
import { TouchControls } from '@/components/touch/TouchControls';
import { HintBar } from '@/components/ui/HintBar';
import { Icon } from '@/components/ui/Icons';
import { Modal } from '@/components/ui/Modal';
import { CityFilmView } from '@/components/world-cinema/CityFilmView';
import { getArena } from '@/game/arenas';
import { audio } from '@/game/audio/AudioManager';
import { getCharacter, hudName } from '@/game/characters/roster';
import { STORY_HERO, STREET_FOE, streetFoe } from '@/game/characters/storyAvatar';
import { styles } from '@/game/characters/styles';
import { ULT_COST } from '@/game/combat/constants';
import type { MatchState, Phase } from '@/game/combat/types';
import type { FightConfig, FightSession, OnlineConfig } from '@/game/core/FightSession';
import { input } from '@/game/input/InputManager';
import { touchHeight, touchScale } from '@/game/input/touchLayout';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { useT } from '@/hooks/useT';
import { tr } from '@/i18n';
import { countFight } from '@/services/feedback';
import { useCheats } from '@/store/cheats';
import { useProgress } from '@/store/progress';
import { ONLINE_ERRORS } from '@/store/online';
import { STORY_PICK } from '@/store/run';
import { useScenes } from '@/store/scenes';
import { useSettings } from '@/store/settings';
import { useStyle } from '@/store/style';
import { claim, type Moved } from '@/store/economy';
import { stake, useWallet } from '@/store/wallet';
import type { RuleId } from '@/world/city/arenas';
import type { CityScene } from '@/world/cinema/CityFilm';
import { afterFight, triumph } from '@/world/cinema/scenes';
import { MASKED_SKILL } from '@/world/fight/passerby';
import type { Passer, Rival } from '@/world/fight/rivalList';
import type { Rivals } from '@/world/fight/Rivals';
import type { Spot } from '@/world/fight/spot';
import type { Others } from '@/world/online/Others';
import { openStreetFight, type StreetFight } from '@/world/fight/StreetFight';
import type { WorldSession } from '@/world/WorldSession';
import { effort, useEnergy } from '@/store/energy';
import { LEVELS } from '@/store/guide';
import { arenaEnds } from '@/store/arenaWins';
import { useRocket } from '@/store/rocket';
import { enterArena } from '@/store/arenas';
import { applyRule, DEPARTURE, signal, WARNINGS } from '@/world/fight/arenaRules';
import { ChallengeCard, Stake } from './ChallengeCard';
import { ResultCard } from './ResultCard';

export interface Challenge { rival: Rival; spot: Spot; /** the opponent is somebody from the street */ passer?: Passer; /** the opponent is another player */ net?: Net }
/** `side`: which of the two one is, on both machines the same. */
export interface Net { others: Others; seed: number; side: 0 | 1; name: string; /** public number of the other one */ foe: number }
interface Props extends Challenge { /** see the fight as well */ others: Others | null; /** hears nobody while this is shown */ world: WorldSession; rivals: Rivals; /** a short film shows how it ended */ films: boolean; /** the world goes on */ onEnd(): void; /** the arena of this challenge has just been bought */ onBought?(): void }
/** `closing` leads to the film and from there to `over`, `leaving` to `back`. */
type Stage = 'loading' | 'live' | 'closing' | 'film' | 'over' | 'error' | 'leaving' | 'back';

/** Music, ambience and steps are those of the square at night. */
const ARENA = 'brandenburg';
/** milliseconds until the picture has gone dark, before the city takes it back */
const FADE = 220;
/** How far beside the player the other one is seen afterwards, in radians: over somebody who stands there is a name, which needs room on an upright screen. And how many metres the camera is behind the player. */
const STANDS = 0.12, KNEELS = 0.16, BEHIND = 3.3;
const fightWith = (r: Rival, masked = false, rule?: RuleId): FightConfig => ({
  arena: ARENA, seed: (Math.random() * 0x7fffffff) | 0, skipIntro: true, ...(rule && { rule: (s: MatchState) => applyRule(rule, s) }), rules: { roundsToWin: 1, time: rule === 'clock' ? DEPARTURE : 0, finishers: useSettings.getState().game.finishers, ...(masked && { boss: [false, true] as [boolean, boolean] }) },
  players: [{ id: STORY_HERO, outfit: 0, control: 'human', skill: 0 }, { id: r.id, outfit: 0, control: 'cpu', skill: masked ? MASKED_SKILL : r.skill }],
});
/** Each arena pays one win a day. */
const UNPAID = 'Heute schon ausgezahlt. Morgen gibt es hier wieder Credits.';
/** One round against another player. Both machines have to calculate with the same: whoever changes something here raises SIMULATION in net/stamp.ts. */
const against = ({ others, seed, side }: Net, hear: Pick<OnlineConfig, 'onMeet' | 'onVersion' | 'onDesync' | 'onStall'>): FightConfig => {
  const me = { id: STORY_HERO, outfit: 0, control: 'human' as const, skill: 0 }, foe = { id: STREET_FOE, outfit: 0, control: 'remote' as const, skill: 0 };
  return { arena: ARENA, seed, skipIntro: true, rules: { roundsToWin: 1, time: 99, finishers: true }, players: side ? [foe, me] : [me, foe], online: { side, transport: others.transport, ...hear } };
};

/** From the challenge to the result, on the pavement where both of them have met. */
export function StreetFightScreen(p: Props) {
  // whoever attacks asks nobody
  const { style, setStyle } = useStyle(), { world, passer } = p, [bout, setBout] = useState(p.net || passer?.how === 'attacked' ? 1 : 0), seen = useRef<number[]>([]);
  /** in an arena its owner may want an entry before each fight: `waiting` until the server has answered, `refused` says why there is none */
  const [{ waiting, refused }, setEntry] = useState({ waiting: false, refused: '' }), asking = useRef(false);
  const again = useCallback(async () => {
    if (asking.current) return;
    if (passer?.arena) {
      asking.current = true; setEntry({ waiting: true, refused: '' });
      const r = await enterArena(passer.arena.place.id).finally(() => { asking.current = false; });
      setEntry({ waiting: false, refused: r.ok ? '' : r.why }); if (!r.ok) return;
    }
    passer?.begin(); setBout((n) => n + 1);
  }, [passer]), entry = { waiting, refused, onAgain: () => void again() };
  // the film of a first meeting lets the world listen again when it ends
  useLayoutEffect(() => { world.listen(false); }, [world]);
  return bout ? <Bout key={bout} {...p} seen={seen} {...entry} /> : <ChallengeCard rival={p.rival} passer={passer} costs={p.films} styles={styles()} value={style} onChange={setStyle} waiting={waiting} refused={refused} onFight={entry.onAgain} onLeave={() => { if (!waiting) p.onEnd(); }} onBought={p.onBought} />;
}

function Bout({ others, world, rivals, rival, spot, passer, net, films: filmed, seen, waiting, refused, onEnd, onAgain }: Props & { waiting: boolean; refused: string; /** who has already been seen winning in a film: with a rematch it does not come again */ seen: RefObject<number[]>; /** the same once more */ onAgain(): void }) {
  const t = useT(), settings = useSettings(), device = useDevice((s) => s.device), touch = device === 'touch', admin = useAdmin() && !net, side = net?.side ?? 0, films = filmed && !net, cheating = useCheats((s) => s.open) && admin;
  const [stage, setStage] = useState<Stage>('loading'), [progress, setProgress] = useState(0), [error, setError] = useState(''), [session, setSession] = useState<FightSession | null>(null);
  const [overlay, setOverlay] = useState<'none' | 'menu' | 'moves'>('none'), [phase, setPhase] = useState<Phase | null>(null), [great, setGreat] = useState(false), [result, setResult] = useState<{ winner: number; best: number; cheated: boolean; credits?: number; /** why it has brought nothing */ why?: string } | null>(null);
  /** credits change hands once in a fight, however it ends */
  const settled = useRef(false), settle = useCallback((winner: number): Promise<Moved> | undefined => { if (!passer || settled.current || useCheats.getState().used) return undefined; settled.current = true; if (passer.arena) { if (winner === 0) useRocket.getState().count('arena'); arenaEnds(passer.arena, winner === 0); if (!passer.arena.pays) return Promise.resolve({ n: 0, why: UNPAID }); } return winner === 0 || winner === 1 ? claim(passer.masked ? 'masked' : passer.how, winner === 0) : Promise.resolve({ n: 0, why: '' }); }, [passer]), boss: [boolean, boolean] = [false, !!passer?.masked];
  const bout = passer?.arena, call = useRef<HTMLParagraphElement>(null);
  /** the film stays until the world is back: its last picture lies behind the result */
  const [gr, setGr] = useState<GameRenderer | null>(null), [film, setFilm] = useState<CityScene | null>(null), [rolling, setRolling] = useState(false);
  const hud = useRef<HTMLDivElement>(null), fight = useRef<StreetFight | null>(null), places = useRef<ReturnType<StreetFight['close']> | null>(null);
  const chars = useMemo(() => (side ? [getCharacter(rival.id), getCharacter(STORY_HERO)] : [getCharacter(STORY_HERO), getCharacter(rival.id)]) as [ReturnType<typeof getCharacter>, ReturnType<typeof getCharacter>], [rival, side]);
  /** online: whether both are there, the line is slow, or the fight has ended before its time */
  const [met, setMet] = useState(!net), [stalled, setStalled] = useState(false), [cut, setCut] = useState('');
  const names: [string, string] = [hudName(chars[0], false, t), hudName(chars[1], settings.game.fictional && !net, t)], arena = getArena(ARENA), live = stage === 'live', paused = live && overlay !== 'none';
  // read by the controller while the fight is running, always with the current key bindings
  const key = useKeyLabels(0, device), label = useRef(key);
  useEffect(() => { label.current = key; });

  useEffect(() => {
    let gone = false, ctrl: HudController | null = null;
    const { graphics: g, game } = useSettings.getState();
    // a mode that is waiting for its next fight keeps its own mark
    const { used } = useCheats.getState();
    useCheats.getState().set({ used: false });
    // the last picture of the world stays until it has gone dark
    world.pause(); world.figure(false); rivals.hide(rival.id); rivals.away();
    void (async () => {
      try {
        const gr = await getRenderer();
        if (gone) return;
        setGr(gr);
        const config = net ? against(net, { onMeet: () => setMet(true), onStall: setStalled, onVersion: () => setCut(ONLINE_ERRORS.version), onDesync: () => setCut('Die Geräte sind nicht mehr synchron.') }) : fightWith(rival, passer?.masked, bout?.place.rule);
        const f = await openStreetFight(gr, world, spot, config, { feel: { shake: g.shake, punch: g.punch, distance: g.distance }, reducedMotion: g.reducedMotion, onProgress: (r) => { if (!gone) setProgress(r); } }, world.time, () => !gone);
        if (gone) { f.close(); return; }
        const s = f.session, k = label;
        fight.current = f;
        ctrl = new HudController(hud.current!, {
          names: [hudName(chars[0], false, tr), hudName(chars[1], game.fictional && !net, tr)], defs: s.env.def, accents: [chars[0].accent, chars[1].accent], human: [true, !!net], finisherNames: [chars[0].finishers.map((e) => e.name), chars[1].finishers.map((e) => e.name)],
          hint: () => [k.current('special'), `${k.current('left')}/${k.current('right')} + ${k.current('special')}`, `${k.current('down')} + ${k.current('special')}`], great: () => k.current('ultimate'), training: false, reduced: g.reducedMotion, boss: [false, !!passer?.masked],
        });
        s.observer = {
          onFrame: (st, ev, sure) => {
            // of two players one is enough to tell of it
            if (!side) others?.fight({ spot, state: st, plays: s.view.plays, foe: rival.id === STREET_FOE ? streetFoe.look ?? '{}' : rival.id, who: net?.foe });
            if (bout) {
              const { id, rule } = bout.place, fights = st.phase === 'fight', { k } = signal(rule, st.pf), says = fights && k > 0 ? WARNINGS[rule] : undefined, el = call.current;
              world.view.arenas?.fight(id, fights ? st.pf : 0);
              if (el && el.hidden === !!says) { el.hidden = !says; el.textContent = says ? tr(says) : ''; if (says) audio.play('tick'); }
            }
            setPhase(st.phase); setGreat(st.f[side].energy >= ULT_COST); ctrl!.update(st, ev, sure); },
          onOver: (st) => {
            const won = st.winner === side, winner = st.winner < 0 ? st.winner : won ? 0 : 1, { stats } = ctrl!, cheated = useCheats.getState().used;
            input.listening = false; if (won) world.view.celebrate?.(spot.x, spot.z); if (winner >= 0) world.press?.report(won ? 'won' : 'lost');
            if (!cheated && won && films && !passer) useScenes.getState().mark({ beaten: [...useScenes.getState().beaten, rival.id] });
            // nobody checks what a machine says about a fight between two players, so it counts for nothing
            if (!cheated && !net) { countFight(STORY_HERO); useProgress.getState().recordFight({ won, finisher: won && stats.finisher, combo: stats.best[0] }); }
            const end = { winner, best: stats.best[side], cheated }; setResult(end);
            void (passer ? settle(st.winner) : won && !cheated ? claim(net ? 'player' : 'rival', true) : undefined)?.then(({ n, why }) => { if (!gone) setResult((r) => (r === end ? { ...end, credits: why ? undefined : n, why } : r)); });
            // without a film the two stay in the picture
            const champion = bout?.level === LEVELS && won && !cheated && films && cinematics.allowed && !useScenes.getState().films.includes(`champion-${bout.place.id}`);
            const shows = champion || films && !passer && cinematics.allowed && !g.reducedMotion && st.winner >= 0 && !seen.current.includes(st.winner);
            if (shows && !champion) seen.current.push(st.winner);
            setStage(shows ? 'closing' : 'over');
          },
        };
        // a fight takes strength as soon as it begins, however it ends; the test area is for trying
        if (filmed) useEnergy.getState().use(effort(rival.id, passer?.masked));
        s.start(); world.sound.cheer(true); exposeFight(s); setSession(s); setStage('live');
        if (document.hidden && !net) setOverlay('menu');
      } catch (e) { if (!gone) { setError(e instanceof Error ? e.message : String(e)); setStage('error'); } }
    })();
    return () => {
      gone = true; others?.fight(null); world.view.arenas?.fight(null, 0); exposeFight(null); ctrl?.dispose(); setSession(null); useCheats.getState().set({ used });
      // the city only looks for new figures to light when it sees another number of them than before
      if (fight.current) { fight.current.close(); fight.current = null; world.advance(0); }
      // the city has its own sound around the player (CitySound); only the test area has that of the square
      world.sound.cheer(false); audio.setIntensity(0); audio.duck(1, 0.1); audio.ambience(filmed ? 'none' : 'plaza'); audio.music(null, 0.8);
    };
  }, [world, rivals, rival, spot, passer, settle, films, filmed, seen, chars, net, side, others, bout]);

  // the other one has left, or the line is broken: what is decided is played to its end, everything else is over
  useEffect(() => { if (!net) return; net.others.onLeft = () => setCut('Die andere Person ist nicht mehr da. Der Kampf zählt nicht.'); return () => { net.others.onLeft = null; }; }, [net]);
  useEffect(() => { if (cut && (stage === 'live' || stage === 'loading') && !session?.goOnAlone()) { input.listening = false; setError(cut); setStage('error'); } }, [cut, stage, session]);

  // back into the city, where both of them are standing now
  const lost = result?.winner === 0;
  useEffect(() => {
    if (stage !== 'closing' && stage !== 'leaving') return;
    const n = window.setTimeout(() => {
      // before anybody else gets the picture
      if (fight.current) { places.current = fight.current.close(); fight.current = null; world.advance(0); }
      setFilm(stage === 'closing' ? (bout ? triumph(bout.place.id, 'champion') : afterFight(rival.id, lost)) : null); setStage(stage === 'closing' ? 'film' : 'back');
    }, FADE);
    return () => clearTimeout(n);
  }, [stage, world, rival, lost, bout]);
  // only now has the film given back what it had
  useEffect(() => {
    if (stage !== 'back') return;
    const both = places.current ?? [], me = both[side], foe = both[side ? 0 : 1];
    world.figure(true); rivals.show(rival.id, foe, lost);
    // where there is no room to stand the world goes on where it was
    void world.resume(me).catch(() => undefined).then(() => {
      enableMenuNav(false);
      if (passer || net) { onEnd(); return; }
      // the other one is right in front of the player: the nearer they are, the further it has to turn until they are beside each other
      const { x, z } = foe ?? rival, side = lost ? KNEELS : STANDS;
      world.camera.yaw += side + Math.asin(Math.min(1, (Math.sin(side) * BEHIND) / Math.hypot(x - world.mover.x, z - world.mover.z)));
      onEnd();
    });
  }, [stage, world, rivals, rival, passer, net, side, lost, onEnd]);
  const leave = useCallback(() => { if (stage === 'live') settle(1); setOverlay('none'); setStage('leaving'); }, [stage, settle]);
  useLayoutEffect(() => { if (stage !== 'error') return; enableMenuNav(true); return addBack({ fn: leave }); }, [stage, leave]);

  // layout effects: the keys must work from the first picture on, and never for two screens at once
  useLayoutEffect(() => {
    if (!session || !live) return;
    session.setPaused(paused); input.listening = !paused && !cheating; enableMenuNav(paused || cheating);
    if (cheating) input.release();
  }, [session, live, paused, cheating]);
  useEffect(() => { if (paused) useCheats.getState().set({ open: false }); }, [paused]);
  useLayoutEffect(() => {
    if (!live) return;
    const pause = () => setOverlay((o) => (o === 'none' ? 'menu' : o)), hidden = () => { if (document.hidden && !net) pause(); };
    input.onPause = pause; input.onPad = noteGamepad; input.onDevice = noteDevice;
    document.addEventListener('visibilitychange', hidden);
    return () => { input.onPause = input.onPad = input.onDevice = null; document.removeEventListener('visibilitychange', hidden); };
  }, [live, net]);
  useLayoutEffect(() => { if (overlay === 'menu') return addBack({ fn: () => setOverlay('none') }); }, [overlay]);
  useEffect(() => { Object.assign(input, settings.controls); input.rebuild(); }, [settings.controls]);
  // on an upright screen the fight is shown above the buttons
  useEffect(() => { if (session) session.view.controls = touch && live ? touchHeight(settings.touch.spots) * touchScale(settings.touch, Math.min(innerWidth, innerHeight)) : 0; }, [session, touch, live, settings.touch]);
  const cinema = useCallback(() => ['finisher', 'over'].includes(session?.state.phase ?? ''), [session]);

  return (
    <div className="absolute inset-0 overflow-hidden" data-testid="street-fight" data-status={stage}>
      {!film && <Hud ref={hud} place={arena} skip={touch ? t('Tippen') : key('lp')} chars={chars} names={names} rounds={1} free={!net && bout?.place.rule !== 'clock'} touch={touch} boss={boss} labels={net ? (side ? ['Gegenüber', 'Du'] : ['Du', 'Gegenüber']) : ['', 'Computer']} />}
      {live && net && (!met || stalled) && <p className="label absolute top-[22%] left-1/2 z-20 -translate-x-1/2 bg-ink/80 px-4 py-2 text-center" role="status">{t(met ? 'Warte auf Verbindung …' : 'Warte auf {name} …', { name: net.name })}</p>}
      {live && bout && !paused && <div className="pointer-events-none absolute inset-x-0 z-10 grid justify-items-center gap-1" style={{ top: 'calc(var(--safe-t) + clamp(5rem, 20vh, 9rem))' }} data-testid="arena-rule">
        <p className="label bg-ink/70 px-3 py-0.5 text-[0.95rem] text-gold">{t(bout.place.ruleName)}</p>
        <p ref={call} hidden className="title bg-ink/80 px-4 py-1 text-[clamp(1.4rem,5vw,2.4rem)] text-[#ffe14d]" role="alert" />
      </div>}
      {live && touch && !paused && !cheating && <TouchControls cinema={cinema} />}
      {comboHintsVisible({ enabled: settings.game.comboHints, status: stage, phase, menuOpen: paused || cheating, lab: false }) && <ComboHints c={chars[side]} device={device} ultimateReady={great} onHide={() => settings.patch('game', { comboHints: false })} />}
      {live && session && !net && <CheatPanel session={session} onStyle={onAgain} />}
      {live && !paused && <button type="button" className="icon-btn absolute right-[calc(var(--safe-r)+0.8rem)] z-20 opacity-80" style={{ top: 'calc(var(--safe-t) + clamp(4.6rem, 17vh, 8.5rem))' }} aria-label={t('Pause')} onClick={() => setOverlay('menu')} data-testid="pause"><Icon name="pause" /></button>}

      {film && gr && <CityFilmView world={world} gr={gr} spot={spot} scene={film} cast={{ hero: STORY_PICK, rival: { id: rival.id, outfit: 0 } }} onStart={() => { rivals.away(); setRolling(true); }} onDone={(seen) => { const { films: had, mark } = useScenes.getState(); if (bout && seen) mark({ films: [...had, `champion-${bout.place.id}`] }); setStage('over'); }} />}

      {/* dark while one picture takes the place of the other */}
      <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-ink p-6 text-center transition-opacity duration-200" style={{ opacity: stage === 'film' ? (rolling ? 0 : 1) : ['loading', 'closing', 'leaving', 'back'].includes(stage) ? 1 : 0, animation: 'appear 0.2s' }}>
        {stage === 'loading' && <div role="status">
          <p className="label text-gold" data-testid="fight-plate">{t(net ? 'Duell unter Spielern!' : passer?.masked ? 'Die Maske fällt!' : passer?.how === 'attacked' ? 'Dringlichkeitsantrag!' : bout ? bout.place.title : 'Die Sitzung ist eröffnet!')}</p>
          <p className="title metal my-2 text-[clamp(2rem,min(14vh,9vw),5.5rem)]">{t('{a} gegen {b}', { a: names[0], b: names[1] })}</p>
          <i className="mx-auto block h-1 w-[min(20rem,60vw)] origin-left bg-signal transition-transform" style={{ transform: `scaleX(${progress})` }} />
          {passer?.how === 'attacked' && <Stake passer={passer} />}
        </div>}
      </div>
      {stage === 'error' && <div className="absolute inset-0 z-30 grid place-items-center bg-ink p-6" data-modal=""><div className="sheet max-w-lg p-6" role="alert"><h2 className="title text-3xl">{t(cut ? 'Kampf beendet' : 'Der Kampf konnte nicht starten')}</h2><p className="mt-3 leading-relaxed">{t(error)}</p><button type="button" className="btn btn-red mt-5" autoFocus onClick={leave}>{t('Weitergehen')}</button></div></div>}
      {stage === 'over' && result && <ResultCard rival={rival} waiting={waiting} refused={refused} winner={result.winner} best={result.best} credits={result.credits === undefined ? undefined : { delta: result.credits, now: useWallet.getState().credits }} beaten={films && !passer ? useScenes.getState().beaten.length : undefined} note={result.cheated ? 'Zählt nicht: Admin-Cheats' : result.why || (bout && result.winner === 0 && !result.cheated ? (bout.level < LEVELS ? 'Medaille erhalten. Der nächste Gegner ist stärker.' : 'Titel verteidigt. Stärker wird es hier nicht.') : undefined)} onNext={() => { if (!waiting) leave(); }} onAgain={net || (filmed && !useEnergy.getState().has(effort(rival.id, passer?.masked))) || (passer && result.winner === 0) ? undefined : onAgain} />}

      {paused && overlay === 'menu' && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-ink/80" data-modal="" data-testid="pause-menu">
          <div className="grid w-[min(24rem,88vw)] gap-2">
            <h2 className="title metal mb-1 text-center text-[clamp(1.6rem,min(10vh,9vw),2.5rem)]">{t('Unterbrechung')}</h2>
            <button type="button" className="btn btn-red" data-autofocus="" autoFocus onClick={() => setOverlay('none')}>{t('Weiter')}</button>
            <button type="button" className="btn" onClick={() => setOverlay('moves')}>{t('Techniken')}</button>
            {admin && <button type="button" className="btn" onClick={() => { setOverlay('none'); useCheats.getState().set({ open: true }); }}>{t('Admin-Cheats')}</button>}
            <button type="button" className="btn" data-testid="leave-fight" onClick={leave}>{t('Kampf verlassen')}</button>
            {net && <p className="text-center text-paper/80">{t('Der Kampf läuft weiter.')}</p>}
            {passer && bout?.pays !== false && <p className="label text-center text-[0.9rem] text-gold">{t('Verlassen zählt als Niederlage: -{loss} Credits', { loss: stake(passer.how, passer.masked)[1] })}</p>}
            <HintBar hints={['navigate', 'confirm', 'pause']} className="justify-center pt-1" />
          </div>
        </div>
      )}
      {paused && overlay === 'moves' && <Modal title={names[side]} onClose={() => setOverlay('menu')}><MoveList c={chars[side]} device={device} /></Modal>}
    </div>
  );
}
