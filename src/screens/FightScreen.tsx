import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { maybeAdmin, useAdmin } from '@/app/admin';
import { claim } from '@/store/economy';
import { exposeFight } from '@/app/debug';
import { ems, roomFor } from '@/app/letters';
import { addBack, enableMenuNav } from '@/app/menuNav';
import { isTouch } from '@/app/platform';
import { cinematics } from '@/app/liveMenu';
import { getRenderer, showStage, useStage } from '@/app/stage';
import { CheatPanel } from '@/components/cheats/CheatPanel';
import { Hud } from '@/components/hud/Hud';
import { HudController, type MatchStats } from '@/components/hud/HudController';
import { LoadingCard } from '@/components/LoadingCard';
import { LostPicture } from '@/components/LostPicture';
import { MoveList, useKeyLabels } from '@/components/MoveList';
import { ComboHints, comboHintsVisible } from '@/components/ComboHints';
import type { Phase, Token } from '@/game/combat/types';
import { ULT_COST } from '@/game/combat/constants';
import { Results } from '@/components/Results';
import { TouchControls } from '@/components/touch/TouchControls';
import { freeCorner, touchHeight, touchLength, touchScale } from '@/game/input/touchLayout';
import { type TrainingFeed, TrainingPanel } from '@/components/TrainingPanel';
import { Icon } from '@/components/ui/Icons';
import { noteDevice, noteGamepad } from '@/app/device';
import { HintBar } from '@/components/ui/HintBar';
import { Modal } from '@/components/ui/Modal';
import { getArena } from '@/game/arenas';
import { audio } from '@/game/audio/AudioManager';
import { getCharacter, hudName } from '@/game/characters/roster';
import { STORY_HERO } from '@/game/characters/storyAvatar';
import { ComboPlayer } from '@/game/core/ComboPlayer';
import type { FightConfig, FightSession } from '@/game/core/FightSession';
import type { SkillLab } from '@/game/core/SkillLab';
import { type Device, input } from '@/game/input/InputManager';
import { STORY } from '@/game/modes/story';
import { ROUND_NAMES } from '@/game/modes/tournament';
import { SettingsPanel } from '@/screens/SettingsScreen';
import { useCheats } from '@/store/cheats';
import { useProgress } from '@/store/progress';
import { ONLINE_ERRORS, useOnline } from '@/store/online';
import { type Run, useRun } from '@/store/run';
import { useSettings } from '@/store/settings';
import { useMedia } from '@/hooks/useMedia';
import { useT } from '@/hooks/useT';
import { tr } from '@/i18n';
import { countFight } from '@/services/feedback';

/** Knows all effects and with them the whole 3D library: not a thing to load before the title. */
const SkillLabPanel = lazy(() => import('@/components/SkillLabPanel').then((m) => ({ default: m.SkillLabPanel })));

type Status = 'loading' | 'live' | 'over' | 'error';
type Overlay = 'none' | 'menu' | 'moves' | 'settings';
interface Result { wins: [number, number]; winner: number; stats: MatchStats; /** admin cheats were used: it does not count */ cheated: boolean; credits: number; /** why it has brought nothing */ why?: string }
/** The first fight of a mode, or a fight on its own. */
const begins = (r: Run | null) => (r?.mode === 'arcade' ? r.stage + r.losses : r?.mode === 'survival' ? r.won : r?.mode === 'tournament' ? r.cup.round : 0) === 0;

export function FightScreen() {
  const fight = useRun((s) => s.fight);
  // only who comes here without a fight is sent on; who leaves one is already on the way to the menu
  const [lost] = useState(() => !useRun.getState().fight);
  return fight ? <Fight key={fight.seed} config={fight} /> : lost ? <Navigate to="/kampf" replace /> : null;
}

/** Says what has become of a new quality level. */
function Turning({ failed = false, className = '' }: { failed?: boolean; className?: string }) {
  const t = useT();
  return <p role="status" data-testid="turning" className={`w-max max-w-[88vw] justify-self-center border-l-4 border-signal bg-ink/90 px-3 py-1 text-center text-[0.95rem] leading-snug ${className}`}>{t(failed ? 'Die neue Grafikstufe ließ sich nicht laden. Sie gilt ab dem nächsten Kampf.' : 'Die Grafik wird umgestellt …')}</p>;
}

function Fight({ config }: { config: FightConfig }) {
  const go = useNavigate(), run = useRun(), settings = useSettings(), t = useT();
  const [status, setStatus] = useState<Status>('loading'), [progress, setProgress] = useState(0), [error, setError] = useState(''), [overlay, setOverlay] = useState<Overlay>('none'), [result, setResult] = useState<Result | null>(null);
  const [session, setSession] = useState<FightSession | null>(null), [device, setDevice] = useState<Device>(isTouch() ? 'touch' : input.device);
  const [lab, setLab] = useState<SkillLab | null>(null), [labBusy, setLabBusy] = useState(false);
  const [phase, setPhase] = useState<Phase | null>(null), [ultReady, setUltReady] = useState(false);
  const hud = useRef<HTMLDivElement>(null), feed = useRef<TrainingFeed | null>(null), fps = useRef<HTMLDivElement>(null);
  const chars = useMemo(() => [getCharacter(config.players[0].id), getCharacter(config.players[1].id)] as [ReturnType<typeof getCharacter>, ReturnType<typeof getCharacter>], [config]);
  const names: [string, string] = [chars[0].id === STORY_HERO ? chars[0].name : hudName(chars[0], settings.game.fictional, t), hudName(chars[1], settings.game.fictional, t)];
  const training = !!config.rules.training, duel = config.players[1].control === 'human', online = !!config.online, arena = getArena(config.arena), touch = device === 'touch';
  const onlineState = useOnline(), admin = useAdmin() && !online, cheating = useCheats((s) => s.open) && admin;
  const localSide = (config.online ? config.online.side : Math.max(0, config.players.findIndex((p) => p.control === 'human'))) as 0 | 1;
  // online everybody sits at a device of their own and uses the first set of keys, whichever side they are on
  const key0 = useKeyLabels(0, device), key1 = useKeyLabels(1, device === 'touch' ? 'keyboard' : device), keysOf = (p: 0 | 1) => (p && !online ? key1 : key0);
  // read by the controller while the fight is running, always with the current key bindings
  const hint = useRef<(p: 0 | 1) => [string, string, string]>(() => ['', '', '']), great = useRef<(p: 0 | 1) => string>(() => '');
  // whoever may cheat is only counted at the end, when it is known that they have not; in a mode of several fights one cheat spoils all that follow
  const count = useCallback(() => { if (!training) countFight(config.players.find((p) => p.control === 'human')?.id ?? ''); }, [config, training]);
  useEffect(() => { if (begins(run.run)) useCheats.getState().set({ used: false }); if (!maybeAdmin()) count(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { great.current = (p) => keysOf(p)('ultimate'); hint.current = (p) => { const k = keysOf(p); return [k('special'), `${k('left')}/${k('right')} + ${k('special')}`, `${k('down')} + ${k('special')}`]; }; });

  // fixed when the fight begins, because the result already moves the mode on to its next stage
  const [title] = useState(() => { const r = run.run; return r?.mode === 'arcade' ? r.stages[r.stage]?.title : r?.mode === 'tournament' ? ROUND_NAMES[r.cup.round] : r?.mode === 'story' ? STORY[r.chapter].title : r?.mode === 'survival' ? tr('Gegner {n}', { n: r.won + 1 }) : training ? 'Training' : undefined; });

  // ------------------------------------------------ session
  useEffect(() => {
    let gone = false, live: FightSession | null = null, ctrl: HudController | null = null;
    cinematics.close();
    const g = useSettings.getState();
    void (async () => {
      try {
        const [gr, { FightSession }] = await Promise.all([getRenderer(), import('@/game/core/FightSession')]);
        if (gone) return;
        gr.onQuality = null; // a running fight keeps its scene; resolution and effects adapt on their own
        gr.resize(true);
        const s = new FightSession(gr, config);
        live = s;
        await s.load({ feel: { shake: g.graphics.shake, punch: g.graphics.punch, distance: g.graphics.distance }, reducedMotion: g.graphics.reducedMotion, onProgress: (r) => { if (!gone) setProgress(r); } });
        if (gone) return;
        ctrl = new HudController(hud.current!, {
          names: [chars[0].id === STORY_HERO ? chars[0].name : hudName(chars[0], g.game.fictional, tr), hudName(chars[1], g.game.fictional, tr)], defs: s.env.def, accents: [chars[0].accent, chars[1].accent], boss: config.rules.boss, human: [config.players[0].control === 'human', config.players[1].control === 'human'],
          finisherNames: [chars[0].finishers.map((f) => f.name), chars[1].finishers.map((f) => f.name)], hint: (p) => hint.current(p), great: (p) => great.current(p), training, reduced: g.graphics.reducedMotion,
        });
        s.observer = {
          onFrame: (st, ev, sure) => {
            setPhase((old) => (old === st.phase ? old : st.phase));
            setUltReady((old) => { const ready = st.f[localSide].energy >= ULT_COST; return old === ready ? old : ready; });
            ctrl!.update(st, ev, sure);
            if (st.round > 1 && ev.some((e) => e.t === 'phase' && e.phase === 'announce')) { const eased = s.ease(); if (eased) { setTurning('busy'); void eased.then(() => setTurning('')); } }
            feed.current?.onFrame(s, ev);
            if (fps.current && st.frame % 30 === 0) { const f = gr.frameStats(); fps.current.textContent = `${Math.round(f.fps)} FPS · ${f.quality} · ${Math.round(f.scale * 100)} % · ${Math.round(f.triangles / 1000)}k · CPU ${f.work.toFixed(1)} ms · ${f.chip}`; }
          },
          onOver: (st) => {
            const won = st.winner === 0, h = st.f[0].hp / st.f[0].maxHp, p = useProgress.getState(), cheated = useCheats.getState().used;
            if (maybeAdmin() && !cheated) count();
            input.listening = false;
            enableMenuNav(true);
            if (!duel && !training && !online && !cheated) p.recordFight({ won, finisher: won && ctrl!.stats.finisher, combo: ctrl!.stats.best[0] });
            if (online) useOnline.getState().fightOver();
            const r = useRun.getState();
            r.finish(won, st.wins, h);
            const now = cheated ? null : useRun.getState().run;
            if (now?.mode === 'arcade' && won && now.stage >= now.stages.length) p.finishArcade(r.p1.id);
            if (now?.mode === 'survival' && now.over) p.recordSurvival(r.p1.id, now.won);
            if (now?.mode === 'tournament' && now.cup.rounds[2]?.[0]?.winner === r.p1.id) p.winTournament();
            if (now?.mode === 'story' && won) p.finishChapter(now.chapter + 1);
            // two at one machine and the training are for fun
            const mine = online ? st.winner === localSide : won && !duel && !training, end: Result = { wins: [...st.wins], winner: st.winner, stats: ctrl!.stats, cheated, credits: 0 };
            setResult(end);
            // what it has brought the server says, a moment later
            if (mine && !cheated) void claim(online ? 'player' : config.rules.boss?.[1] ? 'boss' : 'fight', true).then(({ n, why }) => setResult((r) => (r === end ? { ...end, credits: n, why } : r)));
            setStatus('over');
          },
        };
        enableMenuNav(false);
        showStage(true);
        s.start();
        exposeFight(s);
        setSession(s);
        setStatus('live');
        if (document.hidden) setOverlay('menu');
      } catch (e) { if (!gone) { setError(e instanceof Error ? e.message : String(e)); setStatus('error'); } }
    })();
    return () => { gone = true; exposeFight(null); ctrl?.dispose(); live?.dispose(); showStage(false); enableMenuNav(true); audio.setIntensity(0); audio.duck(1, 0.1); setSession(null); };
  }, [config, chars, duel, training, online, localSide, count]);

  // ------------------------------------------------ the other side, online
  const waiting = online && status === 'live' && !onlineState.met, silent = waiting || (online && onlineState.stalled), [late, setLate] = useState(false), [alone, setAlone] = useState(false);
  useEffect(() => { if (!silent) return; const id = setTimeout(() => setLate(true), 8000); return () => { clearTimeout(id); setLate(false); }; }, [silent]);
  // whoever has already won or lost sees the end, even if the other one does not wait for it
  useLayoutEffect(() => { if (online && onlineState.status === 'peer-left' && session?.goOnAlone()) setAlone(true); }, [online, onlineState.status, session]);
  const cutOff = online && status !== 'over' && (onlineState.error === 'version' || (onlineState.status === 'peer-left' && !alone));

  // ------------------------------------------------ pause
  // a quality level chosen in the settings takes effect as soon as they are closed; the fight waits until its picture is there
  const [turning, setTurning] = useState<'' | 'busy' | 'failed'>('');
  const closeSettings = () => { setOverlay('menu'); if (!session) return; setTurning(session.turning ? 'busy' : ''); void session.change().then((well) => setTurning(well ? '' : 'failed')); };
  // without a picture nobody can fight; online the other side can, so there the match goes on
  const { lost: dark, late: stuck } = useStage(), menuOpen = overlay !== 'none' && status === 'live', paused = (menuOpen || dark || turning === 'busy') && !online;
  // layout effects: the keys must work from the first picture on, and never for two screens at once
  useLayoutEffect(() => {
    if (!session || status !== 'live') return;
    session.setPaused(paused);
    // the skill lab and the cheats are panels with buttons and keys of their own; online the fight runs on behind the menu
    input.listening = !menuOpen && !lab && !cheating && !cutOff && !stuck;
    enableMenuNav(menuOpen || !!lab || cheating || cutOff || stuck);
    if (cheating) input.release();
  }, [paused, menuOpen, session, status, lab, cheating, cutOff, stuck]);
  useEffect(() => { if (menuOpen) useCheats.getState().set({ open: false }); }, [menuOpen]);
  const openLab = async () => { if (!session || labBusy) return; setLabBusy(true); try { setLab(await session.openLab(isTouch())); } finally { setLabBusy(false); } };
  const closeLab = useCallback(() => { session?.closeLab(); setLab(null); }, [session]);
  useLayoutEffect(() => {
    if (status !== 'live' || lab) return;
    const pause = () => setOverlay((o) => (o === 'none' ? 'menu' : o)), hidden = () => { if (document.hidden && !online) pause(); };
    input.onPause = pause;
    input.onPad = (id) => noteGamepad(id);
    input.onDevice = (d) => { noteDevice(d); setDevice((old) => (d === 'keyboard' && old === 'touch' && isTouch() ? old : d)); };
    document.addEventListener('visibilitychange', hidden);
    return () => { input.onPause = null; input.onDevice = null; input.onPad = null; document.removeEventListener('visibilitychange', hidden); };
  }, [status, lab, online]);
  useLayoutEffect(() => { if (overlay === 'menu') return addBack({ fn: () => setOverlay('none') }); }, [overlay]);
  useEffect(() => { input.keys = settings.controls.keys; input.pad = settings.controls.pad; input.deadZone = settings.controls.deadZone; input.vibration = settings.controls.vibration; input.rebuild(); }, [settings.controls]);

  const cover = useCallback((share: number) => { if (session) session.view.sheet = share; }, [session]);
  const cinema = useCallback(() => ['intro', 'finisher', 'over'].includes(session?.state.phase ?? ''), [session]);
  /** In the training the own figure shows a combo; the partner stands still for it. */
  const demonstrate = (seq: readonly Token[]) => { const s = session!, demo = new ComboPlayer(s.env.def[0], seq); s.dummy = 'stand'; s.script = (st, who) => demo.next(st, who); setOverlay('none'); };

  // on an upright screen the fight is shown above the buttons
  useEffect(() => { if (session) session.view.controls = touch && status === 'live' ? touchHeight(settings.touch.spots) * touchScale(settings.touch, Math.min(innerWidth, innerHeight)) : 0; }, [session, touch, status, settings.touch]);

  // a phone held sideways is so low that the attack buttons reach up to the corner with the pause: it moves over to the cross
  // so low that there is no room for a line below the buttons of the menu
  const flat = useMedia('(max-height: 375px)');
  const low = useMedia('(max-height: 480px) and (min-aspect-ratio: 11/10)'), narrow = useMedia('(max-width: 480px)'), corner = touch && low ? freeCorner(settings.touch.spots, 64 / settings.touch.scale) : 'right';

  // ------------------------------------------------ after the fight
  const mode = run.run?.mode, leave = useCallback(() => { if (online) useOnline.getState().leave(); useRun.setState({ run: null, fight: null }); void go('/menue'); }, [go, online]);
  const won = result?.winner === 0;
  const actions = online
    ? onlineState.status === 'peer-left'
      ? <p className="self-center text-paper/80" role="status">{t(onlineState.error ? ONLINE_ERRORS[onlineState.error] : 'Die andere Person hat den Raum verlassen.')}</p>
      : <button type="button" className="btn btn-red" data-autofocus="" disabled={onlineState.rematchMe} onClick={() => onlineState.rematch()}>{onlineState.rematchMe ? t('Warte auf die andere Person …') : onlineState.rematchPeer ? t('Revanche annehmen') : t('Revanche')}</button>
    : mode === 'story'
    ? won ? <button type="button" className="btn btn-red" data-autofocus="" onClick={() => void go('/story')}>{t('Weiter')}</button> : <><button type="button" className="btn btn-red" data-autofocus="" onClick={() => run.next()}>{t('Noch einmal')}</button><button type="button" className="btn" onClick={() => { useRun.setState({ run: null }); void go('/story');}} >{t('Kapitel')}</button></>
    : mode === 'arcade' || mode === 'survival' || mode === 'tournament'
      ? <button type="button" className="btn btn-red" data-autofocus="" onClick={() => void go('/plan')} data-testid="to-plan">{t('Weiter')}</button>
      : <><button type="button" className="btn btn-red" data-autofocus="" data-sound="start" onClick={() => run.next()} data-testid="rematch">{t('Revanche')}</button><button type="button" className="btn" onClick={() => void go('/auswahl')}>{t('Andere Figuren')}</button><button type="button" className="btn" onClick={() => void go('/ort')}>{t('Anderer Ort')}</button></>;

  return (
    <main className="absolute inset-0 overflow-hidden" data-testid="fight" data-status={waiting ? 'loading' : status} data-lab={lab ? '' : undefined} data-pause={corner}>
      <Hud ref={hud} place={arena} skip={touch ? t('Tippen') : keysOf(config.players[0].control === 'human' ? 0 : 1)('lp')} chars={chars} names={names} rounds={training ? 0 : config.rules.roundsToWin} free={config.rules.time === 0} touch={touch} labels={online ? [onlineState.players[0]?.name ?? '', onlineState.players[1]?.name ?? ''] : [duel ? 'Person 1' : '', duel ? 'Person 2' : training ? 'Partner' : 'Computer']} boss={config.rules.boss} />
      {settings.graphics.showFps && <div ref={fps} className="absolute bottom-[calc(var(--safe-b)+4px)] left-1/2 -translate-x-1/2 bg-ink/70 px-2 text-[0.8rem] tabular-nums" />}
      {touch && status === 'live' && !menuOpen && !lab && !cheating && <TouchControls cinema={cinema} />}
      {comboHintsVisible({ enabled: settings.game.comboHints, status, phase, menuOpen: menuOpen || cheating, lab: !!lab }) && (
        <ComboHints c={chars[localSide]} device={device} ultimateReady={ultReady} onHide={() => settings.patch('game', { comboHints: false })} />
      )}
      {!settings.game.comboHints && !touch && status === 'live' && !menuOpen && !lab && !cheating && (phase === 'fight' || phase === 'announce') && (
        <button type="button" className="absolute left-1/2 z-10 -translate-x-1/2 rounded-full bg-ink/45 px-2.5 py-1 text-[11px] text-white/75 backdrop-blur-[2px]" style={{ bottom: 'calc(var(--safe-b) + 6px)' }} aria-label={t('Kombo-Hinweise einblenden')} onClick={() => settings.patch('game', { comboHints: true })}>{t('Kombos')}</button>
      )}
      {online && status === 'live' && onlineState.stalled && !cutOff && !alone && <div className="absolute left-1/2 top-[22%] z-20 grid -translate-x-1/2 gap-2 bg-ink/80 px-4 py-2 text-center"><span role="status">{t('Warte auf Verbindung …')}</span>{late && <button type="button" className="btn" onClick={leave}>{t('Kampf verlassen')}</button>}</div>}
      {online && onlineState.desync && !cutOff && !alone && status === 'live' && <div className="absolute left-1/2 top-[30%] z-20 -translate-x-1/2 bg-ink/80 px-4 py-2 text-signal" role="alert">{t('Die Geräte sind nicht mehr synchron. Bitte Raum neu erstellen.')}</div>}
      {status === 'live' && session && training && !paused && !lab && <div hidden={cheating}><TrainingPanel session={session} feed={feed} onLab={() => void openLab()} busy={labBusy} folded={touch && (low || narrow)} reach={touch ? touchLength(touchHeight(settings.touch.spots), settings.touch) : '0px'} /></div>}
      {status === 'live' && session && lab && <Suspense fallback={null}><SkillLabPanel session={session} lab={lab} fictional={settings.game.fictional} onClose={closeLab} /></Suspense>}
      {status === 'live' && session && !lab && !online && <CheatPanel session={session} onStyle={() => run.next()} />}
      {status === 'live' && (!paused || (turning === 'busy' && !menuOpen)) && !lab && <button type="button" className={`icon-btn absolute z-20 opacity-80 ${corner === 'left' ? 'left-[calc(var(--safe-l)+0.8rem)]' : 'right-[calc(var(--safe-r)+0.8rem)]'}`} style={{ top: 'calc(var(--safe-t) + clamp(4.6rem, 17vh, 8.5rem))' }} aria-label={t('Pause')} onClick={() => setOverlay('menu')} data-testid="pause"><Icon name="pause" /></button>}

      {(status === 'loading' || waiting) && <LoadingCard chars={chars} names={names} arena={arena} progress={waiting ? 1 : progress} title={title} boss={config.rules.boss?.[1]} note={waiting ? 'Warte auf die andere Person …' : undefined}>{waiting && late && <button type="button" className="btn mt-2" onClick={leave}>{t('Kampf verlassen')}</button>}</LoadingCard>}
      {status === 'error' && <div className="absolute inset-0 grid place-items-center bg-ink p-6"><div className="sheet max-w-lg p-6"><h1 className="title text-3xl">{t('Der Kampf konnte nicht starten')}</h1><p className="mt-3 leading-relaxed">{t(error)}</p><div className="mt-5 flex gap-3"><button type="button" className="btn btn-red" onClick={() => run.next()}>{t('Erneut versuchen')}</button><button type="button" className="btn" onClick={leave}>{t('Zum Menü')}</button></div></div></div>}
      {status === 'over' && result && <Results chars={chars} names={names} wins={result.wins} winner={result.winner} stats={result.stats} note={result.cheated ? 'Zählt nicht: Admin-Cheats' : result.why || title} credits={result.credits} onCover={cover}>{actions}<button type="button" className="btn" onClick={leave}>{t('Hauptmenü')}</button></Results>}

      {menuOpen && overlay === 'menu' && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-ink/80" data-modal="" data-testid="pause-menu">
          <div className="grid w-[min(24rem,88vw)] grid-cols-[minmax(0,1fr)] gap-2">
            <h1 className="title metal mb-[calc(0.25rem-0.14em)]! text-center" style={{ fontSize: `min(4rem, max(2rem, 10vh), ${roomFor(ems(t('Unterbrechung'), 0.01), 'min(24rem, 88vw)')})` }}>{t('Unterbrechung')}</h1>
            {online && <p className="text-center text-paper/80">{t('Der Kampf läuft weiter.')}</p>}
            <button type="button" className="btn btn-red" data-autofocus="" autoFocus onClick={() => setOverlay('none')}>{t('Weiter')}</button>
            {!online && <button type="button" className="btn" onClick={() => setOverlay('moves')}>{t('Techniken')}</button>}
            {!online && <button type="button" className="btn" onClick={() => setOverlay('settings')}>{t('Einstellungen')}</button>}
            {!online && !['arcade', 'survival', 'tournament'].includes(mode ?? '') && <button type="button" className="btn" onClick={() => run.next()}>{t('Neu starten')}</button>}
            {admin && !lab && <button type="button" className="btn" onClick={() => { setOverlay('none'); useCheats.getState().set({ open: true }); }}>{t('Admin-Cheats')}</button>}
            <button type="button" className="btn" onClick={leave}>{t('Kampf verlassen')}</button>
            {turning ? <Turning failed={turning === 'failed'} className={flat ? 'absolute left-1/2 top-1 -translate-x-1/2 bg-ink!' : ''} /> : <HintBar hints={['navigate', 'confirm', 'pause']} className="justify-center pt-1 low:hidden!" />}
          </div>
        </div>
      )}
      {turning === 'busy' && !menuOpen && status === 'live' && <Turning className="absolute left-1/2 top-[34%] z-30 -translate-x-1/2" />}
      {cutOff && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-ink/80" data-modal="">
          <div className="grid w-[min(24rem,88vw)] grid-cols-[minmax(0,1fr)] gap-3 text-center">
            <h1 className="title metal text-[clamp(1.6rem,8vh,3rem)]">{t(onlineState.error === 'version' ? 'Verschiedene Versionen' : 'Verbindung verloren')}</h1>
            <p>{t(onlineState.error ? ONLINE_ERRORS[onlineState.error] : 'Die andere Person hat den Raum verlassen.')}</p>
            <button type="button" className="btn btn-red" data-autofocus="" autoFocus onClick={leave}>{t('Hauptmenü')}</button>
          </div>
        </div>
      )}
      {(stuck || !menuOpen) && <LostPicture modal leave={leave} note={online ? 'Der Kampf läuft weiter.' : status === 'live' ? 'Der Kampf ist angehalten.' : ''} className="absolute left-1/2 top-[34%] z-30 -translate-x-1/2" />}
      {paused && overlay === 'moves' && <Modal title={names[0]} onClose={() => setOverlay('menu')}><MoveList c={chars[0]} device={device} onShow={training ? demonstrate : undefined} /></Modal>}
      {paused && overlay === 'settings' && <Modal title="Einstellungen" wide onClose={closeSettings}><SettingsPanel /></Modal>}
    </main>
  );
}
