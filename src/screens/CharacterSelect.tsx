import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useDevice } from '@/app/device';
import { ems, longestWord, roomFor } from '@/app/letters';
import { marked, setExtra } from '@/app/menuNav';
import { LostPicture } from '@/components/LostPicture';
import { MoveList } from '@/components/MoveList';
import { StatBars } from '@/components/StatBars';
import { Choice } from '@/components/ui/fields';
import { Modal } from '@/components/ui/Modal';
import { type Hint, HintBar } from '@/components/ui/HintBar';
import { Logo } from '@/components/ui/Logo';
import { useBack } from '@/hooks/useBack';
import { audio } from '@/game/audio/AudioManager';
import { displayName, getCharacter, hudName, ROSTER } from '@/game/characters/roster';
import type { CharacterConfig } from '@/game/characters/types';
import { useMedia } from '@/hooks/useMedia';
import { useMusic } from '@/hooks/useMusic';
import { usePreview } from '@/hooks/usePreview';
import { portraitUrl } from '@/services/media';
import { type ModeId, type Pick, useRun } from '@/store/run';
import { useSettings } from '@/store/settings';
import { useT } from '@/hooks/useT';

const TITLE: Record<ModeId, string> = { versus: 'Einzeldebatte', duel: 'Streitgespräch', arcade: 'Wahlkampf', survival: 'Dauersitzung', tournament: 'Parteitag', story: 'Story Mode', training: 'Training', online: 'Online' };
const LEVELS = [[0.1, 'Ortsverein'], [0.45, 'Landtag'], [0.75, 'Bundestag'], [1, 'Kanzleramt']] as const;
const PAIR: readonly ModeId[] = ['versus', 'duel', 'training'];
/** Milliseconds the last chosen figure has the stage to itself before the screen changes. */
const SHOW = 1350;
/** Four candidates per row, one boss at its end. */
const GRID = (() => {
  const rest = ROSTER.filter((c) => !c.boss), bosses = ROSTER.filter((c) => c.boss), rows = Math.max(Math.ceil(rest.length / 4), bosses.length);
  return Array.from({ length: rows }, (_, i) => [...rest.slice(i * 4, i * 4 + 4), ...bosses.slice(i, i + 1)]).flat();
})();
const HINTS: Hint[] = ['navigate', 'confirm', 'back', 'outfit', 'moves'];
const nearest = (v: number) => LEVELS.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))[0];

function Tile({ c, name, marks, active, onHover, onPick }: { c: CharacterConfig; name: string; marks: { p1: boolean; p2: boolean }; active: boolean; onHover: () => void; onPick: () => void }) {
  const wasActive = useRef(false), t = useT();
  return (
    <button
      type="button" className="tile group" data-sound="none" aria-label={name} aria-pressed={active} data-char={c.id} data-boss={c.boss} data-active={active} data-autofocus={active ? '' : undefined} style={{ '--accent': c.accent, '--ems': ems(name, -0.02) } as React.CSSProperties}
      onPointerDown={() => { wasActive.current = active; }}
      onFocus={(e) => { if (marked(e.currentTarget)) onHover(); }}
      // first tap shows the fighter, second tap (or Enter) confirms
      onClick={(e) => { if (e.detail === 0 || wasActive.current) onPick(); else onHover(); }}
    >
      <img src={portraitUrl(c.id)} alt="" loading="eager" draggable={false} />
      <span className="title">{name}</span>
      {c.boss && <b className="tile-boss label">{t('Boss')}</b>}
      {marks.p1 && <b className="tile-tag tile-p1">P1</b>}
      {marks.p2 && <b className="tile-tag tile-p2">P2</b>}
    </button>
  );
}

/** Selection of one or two fighters. With `browse` it is the candidate list of the main menu. */
export function CharacterSelect({ browse = false }: { browse?: boolean }) {
  const go = useNavigate(), run = useRun(), fictional = useSettings((s) => s.game.fictional), difficulty = useSettings((s) => s.game.difficulty), patch = useSettings((s) => s.patch), t = useT();
  const mode = run.mode, pair = !browse && PAIR.includes(mode), wide = useMedia('(min-aspect-ratio: 11/10)');
  const [step, setStep] = useState<0 | 1>(0), [picks, setPicks] = useState<[Pick, Pick]>([run.p1, run.p2]), [moves, setMoves] = useState(false);
  const touch = useDevice((s) => s.device === 'touch'), { view, ready, error, busy } = usePreview(), [leaving, setLeaving] = useState(false), leave = useRef<{ timer: number; go: () => void } | null>(null);
  const now = picks[step], c = getCharacter(now.id);
  useMusic('select');
  // whoever is looked at says so in their own way; quick steps through the row stay quiet
  const heard = useRef(`${step}${now.id}`);
  useEffect(() => { const key = `${step}${now.id}`; if (heard.current === key) return; heard.current = key; const wait = setTimeout(() => audio.pick(now.id, { gain: 0.7 }), 90); return () => clearTimeout(wait); }, [now.id, step]);

  // ------------------------------------------------ 3D
  const [a, b] = picks, showB = pair && step === 1;
  useEffect(() => {
    if (!ready || !view.current) return;
    const place = () => {
      if (!view.current) return;
      // on low screens the figures shrink until the tallest head stays below the title. Held upright they stand right under it, side by side they stand left and right of it
      const title = wide ? 68 : Math.max(80, (document.querySelector('.select-banner')?.getBoundingClientRect().bottom ?? 0) + 8);
      const fit = (x: [number, number], feet: number, size: number) => ({ x, feet, size: Math.min(size, ((1 - feet) / 2 - title / innerHeight) * (wide ? 1.03 : 0.94)) });
      view.current.layout = wide
        ? pair ? fit([-0.68, 0.68], -0.74, 0.75) : fit([-0.6, 3], -0.78, 0.78)
        : showB ? fit([-0.48, 0.48], 0.12, 0.37) : fit([0, 5], 0.02, 0.42);
    };
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, [ready, wide, pair, showB, view]);
  useEffect(() => { if (ready) { const t = setTimeout(() => void view.current?.setFighter(0, a.id, a.outfit).catch(() => undefined), 110); return () => clearTimeout(t); } }, [ready, a.id, a.outfit, view]);
  useEffect(() => { if (ready) { const t = setTimeout(() => void view.current?.setFighter(1, showB ? b.id : null, b.outfit).catch(() => undefined), 110); return () => clearTimeout(t); } }, [ready, b.id, b.outfit, showB, view]);
  const drag = useRef<{ id: number; x: number; slot: 0 | 1 } | null>(null);

  // whoever chooses with keys or a controller goes on from the opponent that is proposed, not from their own figure
  useEffect(() => { const e = document.activeElement; if (e?.matches('.tile') && marked(e)) document.querySelector<HTMLElement>('.tile[data-active=true]')?.focus(); }, [step]);

  // the choice has moved on without the focus (random): it follows, or Enter would bring the old figure back
  useEffect(() => { if (document.activeElement?.matches('.tile')) document.querySelector<HTMLElement>('.tile[data-active=true]')?.focus({ preventScroll: true }); }, [now.id]);

  // ------------------------------------------------ actions
  const choose = useCallback((p: Pick) => setPicks((o) => (step ? [o[0], p] : [p, o[1]])), [step]);
  const highlight = (id: string) => {
    if (id === now.id || leaving) return;
    choose({ id, outfit: step === 1 && id === picks[0].id && picks[0].outfit === 0 ? 1 : 0 });
  };
  /** The figure shows itself before the screen changes. Whoever presses again does not want to wait for it. */
  const after = (next: () => void) => {
    if (!view.current?.choose(step) || useSettings.getState().graphics.reducedMotion) { next(); return; }
    leave.current = { go: next, timer: window.setTimeout(next, SHOW) }; setLeaving(true);
  };
  useEffect(() => () => clearTimeout(leave.current?.timer), []);
  const confirm = () => {
    if (leave.current) { clearTimeout(leave.current.timer); leave.current.go(); return; }
    audio.play(c.boss ? 'uiBoss' : 'uiLock'); audio.pick(now.id, { gain: 0.8 });
    if (browse) { after(() => { run.setMode('versus'); run.pick(0, picks[0]); void go('/auswahl'); }); return; }
    run.pick(step, now);
    if (pair && step === 0) {
      view.current?.choose(0);
      if (picks[1].id === now.id && picks[1].outfit === now.outfit) setPicks([now, { id: now.id, outfit: (now.outfit + 1) % c.outfits.length }]);
      setStep(1);
      return;
    }
    after(() => {
      if (pair) { void go('/ort'); return; }
      if (mode === 'story') { void go('/story'); return; }
      useRun.getState().begin();
      void go('/plan');
    });
  };
  const back = useCallback(() => {
    if (leave.current) { clearTimeout(leave.current.timer); leave.current = null; setLeaving(false); view.current?.release(step); return; }
    if (step === 1) { view.current?.release(0); setStep(0); return; }
    void go(browse || mode === 'training' ? '/menue' : mode === 'story' ? '/story' : '/kampf');
  }, [step, go, mode, browse, view]);

  useBack(back);
  const random = useCallback(() => { const pool = ROSTER.filter((x) => x.id !== now.id); highlight(pool[Math.floor(Math.random() * pool.length)].id); }, [now.id, step, picks, leaving]); // eslint-disable-line react-hooks/exhaustive-deps
  // every direction leads from a tile to another figure, so without a mouse the outfits need a key of their own
  const dress = useCallback(() => { if (!leaving) choose({ id: now.id, outfit: (now.outfit + 1) % getCharacter(now.id).outfits.length }); }, [choose, now, leaving]);
  // from the very picture in which the screen appears: an effect would come a little later, and on a slow computer the first key went lost
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => { if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !moves) { if (e.code === 'KeyR') random(); if (e.code === 'KeyT') setMoves(true); if (e.code === 'KeyO') dress(); } };
    addEventListener('keydown', key); setExtra((b) => { if (!moves) { if (b === 'x') setMoves(true); else dress(); } });
    return () => { removeEventListener('keydown', key); setExtra(null); };
  }, [random, dress, moves]);
  const human = mode === 'duel', who = !pair ? 'Deine Wahl' : step === 0 ? (human ? 'Person 1 wählt' : 'Deine Wahl') : human ? 'Person 2 wählt' : mode === 'training' ? 'Trainingspartner' : 'Gegner';
  const caption = (i: 0 | 1) => {
    const x = getCharacter(picks[i].id);
    return (
      <div key={`${i}${x.id}`} className={`card pointer-events-none min-w-0 ${i ? 'ml-auto text-right' : ''}`} data-side={i} style={{ '--accent': x.accent, '--room': roomFor(longestWord(t(displayName(x, fictional)), 0.01)) } as React.CSSProperties}>
        {(i ? leaving : leaving || step === 1) && <span className="card-stamp label">{t('Aufgestellt')}</span>}
        <div className="title text-[min(clamp(1.15rem,min(3.4vw,7vh),3.4rem),var(--room))] drop-shadow-[0_2px_8px_#000]">{t(displayName(x, fictional))}</div>
        <div className="label text-[clamp(0.75rem,1.9vh,1rem)]">{t(x.tagline)}</div>
      </div>
    );
  };
  // the choice works without a picture as well
  const gone = <LostPicture note="Die Auswahl funktioniert trotzdem." className="mb-2" />;
  const grid = (
    <div className="tiles" role="group" aria-label={t('Kandidaten')}>
      {GRID.map((x) => <Tile key={x.id} c={x} name={hudName(x, fictional, t)} active={now.id === x.id} marks={{ p1: picks[0].id === x.id, p2: pair && step === 1 && picks[1].id === x.id }} onHover={() => highlight(x.id)} onPick={() => { if (now.id === x.id) confirm(); else highlight(x.id); }} />)}
    </div>
  );
  const outfits = (
    <div className="select-dress flex flex-wrap items-center gap-2" role="group" aria-label={t('Outfit')}>
      {c.outfits.map((o, i) => (
        <button key={o.id} type="button" aria-label={t(o.name)} title={t(o.name)} aria-pressed={i === now.outfit} onClick={() => choose({ id: now.id, outfit: i })} className="swatch" style={{ background: `linear-gradient(115deg, ${o.jacket} 0 58%, ${o.tie ?? o.shirt} 58% 72%, ${o.trousers} 72%)` }} />
      ))}
      <span className="label ml-1 text-[0.95rem] text-mute low:hidden">{c.outfits[now.outfit] ? t(c.outfits[now.outfit].name) : ''} <kbd className="select-kbd">O</kbd></span>
    </div>
  );
  const total = (of: (move: string) => number) => c.specials.reduce((n, s) => n + of(t(s.name)), 0);
  const sheet = (
    <div className="sheet select-sheet select-info scroll flex min-h-0 flex-col gap-2.5 p-3 sm:p-4" style={{ borderTopColor: c.accent, '--ems': ems(t(displayName(c, fictional)), 0.01), '--outfits': c.outfits.length, '--tech': ems(t('Techniken'), 0.09), '--moves': total((s) => ems(s, 0.09)), '--words': total((s) => longestWord(s, 0.09)) } as React.CSSProperties}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 low:justify-start"><span className="title select-name">{t(displayName(c, fictional))}</span><button type="button" className="label min-h-8 text-[0.95rem] text-gold underline underline-offset-4" onClick={() => setMoves(true)}>{t('Techniken')} <kbd className="select-kbd">T</kbd></button></div>
      <p className="select-quote">{t(c.tagline)} · {t(c.style)}</p>
      <p className="select-text2 leading-snug text-paper/85">{t(c.description)}{c.boss && <span className="select-rule mt-1 block text-[0.92rem] text-gold">{t('Als Computergegner: 15 % mehr Gesundheit, eine Wutphase pro Runde.')}</span>}</p>
      <StatBars stats={c.stats} accent={c.accent} />
      <ul className="select-specials label grid gap-x-4 text-[0.95rem] sm:grid-cols-3">{c.specials.map((s) => <li key={s.id} className="border-l-[3px] py-0.5 pl-2 leading-tight" style={{ borderColor: c.accent }}>{t(s.name)}</li>)}</ul>
      {outfits}
    </div>
  );
  const rival = mode === 'versus' && step === 1 && !browse;
  const [fight, away, any] = [browse ? 'Mit dieser Figur kämpfen' : pair && step === 0 ? 'Aufstellen' : pair ? 'Weiter zum Ort' : 'Fight', 'Zurück', 'Zufall'].map((x) => t(x)), long = [fight, away, any].map((x) => ems(x, -0.02));
  const footer = (
    <div className="select-foot">
      {rival && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 pb-1"><span className="label text-[0.95rem] text-mute low:hidden">{t('Stärke')}</span><Choice label="Stärke des Gegners" value={nearest(difficulty)} options={LEVELS} onChange={(v) => patch('game', { difficulty: v })} /></div>}
      <div className="select-actions" role="group" aria-label={t('Auswählen')} style={{ '--long': Math.max(...long), '--row': Math.max(long[0] / 0.44, long[1] / 0.27, long[2] / 0.27) } as React.CSSProperties}>
        <button type="button" className="select-act select-act-fight" onClick={confirm} data-testid="confirm"><span>{fight}</span></button>
        <button type="button" className="select-act" onClick={back}><kbd className="select-kbd">Esc</kbd><span>{away}</span></button>
        <button type="button" className="select-act" onClick={random}><kbd className="select-kbd">R</kbd><span>{any}</span></button>
      </div>
      <HintBar className="select-hints" hints={touch ? undefined : HINTS} />
    </div>
  );

  return (
    <div
      className="absolute inset-0" data-testid="select" data-step={step}
      onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button, .sheet')) return; drag.current = { id: e.pointerId, x: e.clientX, slot: pair && step === 1 && e.clientX > innerWidth / 2 ? 1 : 0 }; }}
      onPointerMove={(e) => { const d = drag.current; if (d?.id === e.pointerId) { view.current?.rotate(d.slot, e.clientX - d.x); d.x = e.clientX; } }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
    >
      <div className="select-screen absolute inset-0 flex flex-col pt-[var(--safe-t)] pr-[var(--safe-r)] pb-[var(--safe-b)] pl-[var(--safe-l)]">
        <header className="select-head">
          <Logo wide className="select-logo" />
          <h1 className="select-banner"><span>{t(browse ? 'Character Select' : TITLE[mode])}</span></h1>
          <p className="select-who label">{t(browse ? 'Kandidatenliste' : who)}</p>
        </header>
        {error && <p className="mx-8 max-w-xl border-l-4 border-signal bg-panel p-3">{t(error)} {t('Die Auswahl funktioniert trotzdem.')}</p>}
        {wide && pair ? (
          <div className="grid min-h-0 flex-1 grid-cols-[1fr_minmax(20rem,44%)_1fr] low:grid-cols-[1fr_60%_1fr] grid-rows-[minmax(0,1fr)] items-end gap-4 px-4 pb-3 sm:px-6">
            <div className="@container min-w-0">{gone}{busy[0] && <Spinner />}{caption(0)}</div>
            <div className="select-column" data-rival={rival || undefined}>{grid}<div className="select-room">{sheet}</div></div>
            <div className="@container min-w-0">{step === 1 ? <>{busy[1] && <Spinner right />}{caption(1)}</> : <div className="title text-right text-[clamp(1.3rem,min(3.4vw,7vh),3.4rem)] text-paper/45">{t('{who} offen', { who: t(mode === 'training' ? 'Partner' : 'Gegner') })}</div>}</div>
          </div>
        ) : wide ? (
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,0.6fr)_minmax(24rem,1fr)] grid-rows-[minmax(0,1fr)] items-end gap-4 px-4 pb-3 sm:px-6">
            <div className="@container min-w-0">{gone}{busy[0] && <Spinner />}{caption(0)}</div>
            <div className="select-column">{grid}<div className="select-room">{sheet}</div></div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col justify-end gap-2 px-3 pb-3">
            <div className="select-air" style={{ '--air': showB ? '33vh' : '38vh' } as React.CSSProperties}>{gone}</div>
            <div className="flex items-end justify-between gap-3">{caption(0)}{pair && step === 1 && caption(1)}</div>
            {grid}
            {sheet}
          </div>
        )}
        {footer}
      </div>
      {/* on the lowest screens and with very large letters the sheet has no room for the values: they head the list of the moves then */}
      {moves && <Modal title={displayName(c, fictional)} onClose={() => setMoves(false)}>{!document.querySelector('.select-sheet dl')?.getClientRects().length && <div className="mb-4"><StatBars stats={c.stats} accent={c.accent} /></div>}<MoveList c={c} player={human && step === 1 ? 1 : 0} /></Modal>}
    </div>
  );
}
function Spinner({ right = false }: { right?: boolean }) { const t = useT(); return <div className={`label blink mb-2 text-[0.9rem] low:hidden text-mute ${right ? 'text-right' : ''}`}>{t('Wird aufgerufen …')}</div>; }
