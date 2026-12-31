import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { ems, longestWord, roomFor } from '@/app/letters';
import { cinematics } from '@/app/liveMenu';
import { FilmFrame, FilmWait } from '@/components/FilmFrame';
import { Backdrop } from '@/components/ui/Backdrop';
import { BallotMark } from '@/components/ui/BallotMark';
import { Screen } from '@/components/ui/Screen';
import { getArena } from '@/game/arenas';
import { audio } from '@/game/audio/AudioManager';
import { getCharacter, hudName } from '@/game/characters/roster';
import type { ArenaId } from '@/game/arenas/types';
import { ARCADE_STAGES } from '@/game/modes/arcade';
import { type ModeFilm, modeFilm } from '@/game/modes/modeScenes';
import { survivalFight } from '@/game/modes/survival';
import { isBoss } from '@/game/modes/opponents';
import { isChampion, opponentOf, ROUND_NAMES, type Tie } from '@/game/modes/tournament';
import { useCutscene } from '@/hooks/useCutscene';
import { useMusic } from '@/hooks/useMusic';
import { arenaUrl, portraitUrl } from '@/services/media';
import { useProgress } from '@/store/progress';
import { type Run, useRun } from '@/store/run';
import { useSettings } from '@/store/settings';
import { useT } from '@/hooks/useT';
import { tr } from '@/i18n';

const Face = ({ id, className = 'size-14' }: { id: string; className?: string }) => {
  const c = getCharacter(id);
  return <img src={portraitUrl(id)} alt="" className={`shrink-0 object-cover object-top ${className}`} style={{ background: `linear-gradient(165deg, ${c.accent}, #14161b 80%)` }} />;
};

/** A name that becomes smaller before it runs out of its box, and goes on two lines before it cannot be read any more; the box around it has to be a container. */
const room = (name: string) => ({ '--room': roomFor(ems(name)), '--word': roomFor(longestWord(name)) }) as React.CSSProperties;

const BossTag = () => <b className="mr-2 bg-signal px-1.5 text-white">{useT()('Boss')}</b>;

/** Poster of the next pairing, or of the player alone once the mode is over. */
function Poster({ me, foe, arena, name, label, beside }: { me: string; foe: string | null; arena: ArenaId; name(id: string): string; label: string; beside: string }) {
  const t = useT(), boss = foe && isBoss(foe);
  useEffect(() => { if (boss) audio.play('uiBoss', { gain: 0.8 }); }, [boss, foe]);
  return (
    <aside className={`slide relative isolate min-h-[13rem] overflow-hidden border-b-4 border-signal low:h-full low:min-h-0 ${beside}`} style={{ '--i': 3 } as React.CSSProperties}>
      <img src={arenaUrl(arena)} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(8_9_12/0.25),rgb(8_9_12/0.1)_45%,rgb(8_9_12/0.94)_94%)]" />
      <img src={portraitUrl(me)} alt="" className={`absolute bottom-0 -z-10 h-[92%] -scale-x-100 object-contain object-bottom ${foe ? 'left-[-5%] w-[62%]' : 'inset-x-0 w-full'}`} />
      {foe && <img src={portraitUrl(foe)} alt="" className="absolute right-[-5%] bottom-0 -z-10 h-[92%] w-[62%] object-contain object-bottom" />}
      <div className="absolute inset-x-0 bottom-0 bg-[linear-gradient(180deg,transparent,rgb(8_9_12/0.92)_38%)] px-5 pt-10 pb-3 text-center">
        <div className="@container"><div className="title flex flex-wrap items-baseline justify-center gap-x-[0.4em] text-[min(clamp(1.15rem,min(4.6vh,3.1vw),2.4rem),var(--word))] max-md:text-[min(1.7rem,var(--word))] low:text-[min(1.3rem,var(--word))]" style={room(foe ? `${name(me)} ${name(foe)}` : name(me))}><span>{name(me)}</span>{foe && <><span className="text-[0.62em] text-signal">{t('gegen')}</span><span>{name(foe)}</span></>}</div></div>
        <div className="label text-[0.92rem] text-gold">{foe && isBoss(foe) && <BossTag />}{t(label)}</div>
      </div>
    </aside>
  );
}

const headingOf = (run: Run) => (run.mode === 'arcade' ? 'Wahlkampf' : run.mode === 'survival' ? 'Dauersitzung' : 'Parteitag');

/** The film that has begun last: each is shown once, however often one comes back to this screen. A run does not outlive the page, so neither has this to. */
let shown = '';
/** What there is to be seen before the plan. As in the story there is no film with calm display. */
function waiting(): ModeFilm | null {
  const { run, p1 } = useRun.getState(), { game, graphics } = useSettings.getState();
  const film = run && cinematics.allowed && !graphics.reducedMotion ? modeFilm(run, p1.id, (id) => hudName(getCharacter(id), game.fictional, tr)) : null;
  return film && film.event !== shown ? film : null;
}

export function PlanScreen() {
  const [film, setFilm] = useState(waiting), over = useCallback(() => setFilm(null), []);
  return film ? <Prelude film={film} onDone={over} /> : <Plan />;
}

/** A film in front of the plan. However it ends, and also when there is no stage for it, the plan is what follows. */
function Prelude({ film, onDone }: { film: ModeFilm; onDone: () => void }) {
  const { run, p1 } = useRun.getState(), t = useT(), mode = t(headingOf(run!));
  const reel = useCutscene(() => ({
    plan: film.plan, text: film.text.map(([line, values]) => tr(line, values)), arena: film.arena, hero: p1,
    // nobody meets themselves in these modes, so the other one wears their first outfit here and in the fight
    rival: { id: film.rival ?? p1.id, outfit: 0 },
  }), onDone);
  useMusic('story');
  useEffect(() => { shown = film.event; }, [film]);
  useEffect(() => { if (reel.state === 'over') onDone(); }, [reel.state, onDone]);
  return <FilmFrame film={reel} onBack={onDone} head={reel.state !== 'loading' && <p className="label">{mode} <span className="text-mute">{t(film.title)}</span></p>} wait={<FilmWait arena={film.arena} label={mode} title={film.title} />} />;
}

/** Stage plan between the fights of the longer modes. */
function Plan() {
  const go = useNavigate(), { run, p1, next } = useRun(), fictional = useSettings((s) => s.game.fictional), difficulty = useSettings((s) => s.game.difficulty), record = useProgress((s) => s.survival.best), t = useT();
  useMusic('select');
  const leave = useCallback(() => void go('/kampf'), [go]);
  if (!run || !(run.mode === 'arcade' || run.mode === 'survival' || run.mode === 'tournament')) return <Navigate to="/kampf" replace />;
  const name = (id: string) => hudName(getCharacter(id), fictional, t), start = () => { next(); void go('/live'); };
  const again = () => { useRun.getState().begin(); void go('/live'); };
  const done = run.mode === 'arcade' ? run.stage >= ARCADE_STAGES : run.mode === 'survival' ? run.over : run.cup.out || isChampion(run.cup);
  const sub = run.mode === 'arcade' ? (done ? t('{name} hat alle acht Kämpfe gewonnen', { name: name(p1.id) }) : t('Station {n} von {total}', { n: run.stage + 1, total: ARCADE_STAGES }))
    : run.mode === 'survival' ? (done ? t(run.won === 1 ? 'Nach {n} Sieg ist Schluss. Rekord: {record}' : 'Nach {n} Siegen ist Schluss. Rekord: {record}', { n: run.won, record }) : t(run.won === 1 ? '{n} Sieg · Rekord {record}' : '{n} Siege · Rekord {record}', { n: run.won, record }))
      : isChampion(run.cup) ? t('{name} gewinnt das Turnier', { name: name(p1.id) }) : run.cup.out ? t('Ausgeschieden') : t(ROUND_NAMES[run.cup.round]);

  // three rounds beside a poster need the width of a computer; on a tablet held upright the poster stands above them
  const cup = run.mode === 'tournament';
  const last = run.mode === 'survival' ? survivalFight(p1.id, difficulty, run.seed, run.won) : null;
  const foe = done ? null : run.mode === 'arcade' ? run.stages[run.stage].opponent : last ? last.opponent : run.mode === 'tournament' ? opponentOf(run.cup) : null;
  const arena: ArenaId = run.mode === 'arcade' ? run.stages[Math.min(run.stage, ARCADE_STAGES - 1)].arena : last ? last.arena : run.mode === 'tournament' ? run.cup.arenas[Math.min(run.cup.round, 2)] : 'bundestag';
  const won = run.mode === 'arcade' ? done : run.mode === 'tournament' && isChampion(run.cup);

  // a phone held sideways and a narrow window have no room for the poster, so there the own pairing has to be in sight; beside the poster it does no harm
  const show = (el: HTMLElement | null) => { if (innerWidth > innerHeight) el?.scrollIntoView({ block: 'nearest' }); };
  const row = (t: Tie, i: number) => {
    const mine = !t.winner && (t.a === p1.id || t.b === p1.id);
    return (
    <div key={i} ref={mine ? show : undefined} className="slab px-5 py-2 low:px-3 low:py-0.5" style={{ boxShadow: mine ? 'inset 0 -4px 0 #d3222f' : undefined }}>
      {[t.a, t.b].map((id, k) => <div key={id} className="flex items-center gap-3 py-0.5 low:py-0" style={{ opacity: t.winner && t.winner !== id ? 0.45 : 1 }}><Face id={id} className="size-9 low:size-[1.4rem]" /><span className="@container min-w-0 flex-1"><span className={`title block text-[max(min(0.8rem,var(--word)),min(1.15rem,var(--room)))] low:text-[max(min(0.75rem,var(--word)),min(1rem,var(--room)))] ${id === p1.id ? 'text-gold' : ''}`} style={room(name(id))}>{name(id)}</span></span><span className="title text-xl low:text-[1rem]">{t.score ? t.score[k] : ''}</span></div>)}
    </div>
    );
  };
  return (
    <Screen title={headingOf(run)} sub={sub} onBack={leave}>
      <Backdrop dim />
      <div className={`scroll grid min-h-0 flex-1 content-start gap-x-8 gap-y-4 px-4 sm:px-10 low:grid-rows-1 low:content-stretch ${cup ? 'lg:grid-cols-[minmax(0,2.6fr)_minmax(15rem,1fr)] xl:grid-cols-[minmax(0,1.9fr)_minmax(15rem,1fr)] lg:grid-rows-1 lg:content-stretch max-lg:landscape:grid-rows-1 max-lg:landscape:content-stretch low:grid-cols-1!' : 'md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:grid-rows-1 md:content-stretch low:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]'}`} data-testid="plan">
        <div className={`scroll order-2 min-h-0 low:order-1 ${cup ? 'lg:order-1' : 'md:order-1'}`}>
        {run.mode === 'arcade' && (
          <ol className="grid grid-cols-[minmax(0,1fr)] content-start gap-1.5 py-1">
            {run.stages.map((s, i) => {
              const state = i < run.stage ? 'won' : i === run.stage ? 'now' : 'open';
              return (
                <li key={s.opponent} ref={state === 'now' ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} className="slab slide flex items-center gap-4 pr-6" style={{ '--i': i, opacity: state === 'open' ? 0.62 : 1, boxShadow: state === 'now' ? 'inset 0 -4px 0 #d3222f' : undefined } as React.CSSProperties}>
                  <Face id={s.opponent} className="ml-1 h-[clamp(2.9rem,8.6vh,4.6rem)] w-[clamp(2.9rem,8.6vh,4.6rem)]" />
                  <span className="min-w-0 flex-1"><span className="label block text-[0.84rem] leading-tight text-mute">{isBoss(s.opponent) && <BossTag />}{i + 1}. {t(s.title)} · {t(getArena(s.arena).name)}</span><span className="@container block"><span className="title block text-[max(min(0.9rem,var(--word)),min(clamp(1.2rem,3.4vh,1.7rem),var(--room)))]" style={room(name(s.opponent))}>{name(s.opponent)}</span></span></span>
                  <BallotMark on={state === 'won'} className="size-8" />
                </li>
              );
            })}
          </ol>
        )}
        {run.mode === 'survival' && (
          <div className="sheet p-5 low:p-3">
            <div className="flex items-center gap-4"><Face id={p1.id} className="size-24 low:size-14" /><div className="@container min-w-0 flex-1"><div className="title text-[max(min(1rem,var(--word)),min(1.875rem,var(--room)))]" style={room(name(p1.id))}>{name(p1.id)}</div><div className="label text-mute">{t('{n} Gegner besiegt', { n: run.won })}</div></div></div>
            {!done && <><div className="label mt-4 text-[0.95rem]">{t('Gesundheit zum nächsten Kampf: {n} %', { n: Math.round(run.health * 100) })}</div><div className="mt-1 h-4 -skew-x-[20deg] bg-edge"><div className="h-full bg-gold" style={{ width: `${run.health * 100}%` }} /></div><p className="mt-3 text-[0.95rem] text-mute">{t('Nach jedem Sieg kommen 20 Prozent zurück. Die Gegner werden stärker.')}</p></>}
            <div className="label mt-4 border-t border-edge pt-3 text-gold">{t(record === 1 ? 'Rekord: {n} Sieg' : 'Rekord: {n} Siege', { n: record })}</div>
          </div>
        )}
        {run.mode === 'tournament' && (
          <div className="grid gap-4 py-1 md:grid-cols-3 low:grid-cols-3">
            {ROUND_NAMES.map((r, k) => (
              <section key={r} className={`flex flex-col justify-around gap-3 low:justify-start low:gap-1.5 ${k === Math.min(run.cup.round, 2) ? 'max-md:-order-1 low:order-none!' : ''}`}>
                <h2 className="label text-[0.95rem] text-gold low:flex low:flex-wrap low:items-baseline low:gap-x-2">{t(r)}<span className="block truncate text-[0.82rem] text-mute">{t(getArena(run.cup.arenas[k]).name)}</span></h2>
                {run.cup.rounds[k] ? run.cup.rounds[k].map(row) : Array.from({ length: 4 >> k }, (_, i) => <div key={i} className="slab h-20 opacity-40 low:h-12" />)}
              </section>
            ))}
            <p className="text-[0.88rem] text-mute max-md:order-last md:col-span-3 low:col-span-3">{t('Die übrigen Begegnungen kämpfen zwei Computergegner wirklich aus, nur ohne Bild.')}</p>
          </div>
        )}
        </div>
        <div className={`order-1 low:order-2 low:pb-1 ${cup ? 'lg:order-2 lg:pb-1 low:hidden max-lg:landscape:hidden' : 'md:order-2 md:pb-1'}`}><Poster beside={cup ? 'lg:h-full lg:min-h-0' : 'md:h-full md:min-h-0'} me={p1.id} foe={foe} arena={arena} name={name} label={foe ? getArena(arena).name : won ? (run.mode === 'arcade' ? 'Absolute Mehrheit' : 'Turniersieg') : run.mode === 'survival' ? t(run.won === 1 ? '{n} Sieg am Stück' : '{n} Siege am Stück', { n: run.won }) : 'Bis zum nächsten Parteitag'} /></div>
      </div>
      <footer className="flex flex-wrap gap-3 px-4 py-3 sm:px-10">
        {done ? <><button type="button" className="btn btn-red" data-autofocus="" onClick={again}>{t('Noch einmal')}</button><button type="button" className="btn" onClick={leave}>{t('Zur Übersicht')}</button></>
          : <button type="button" className="btn btn-red" data-sound="start" data-autofocus="" onClick={start} data-testid="next-fight">{t(run.mode === 'arcade' && run.losses > 0 ? 'Erneut antreten' : 'Zum Kampf')}</button>}
      </footer>
    </Screen>
  );
}
