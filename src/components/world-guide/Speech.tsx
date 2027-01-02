import { Fragment, useEffect, useReducer, useRef } from 'react';
import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { audio } from '@/game/audio/AudioManager';
import { gamepads } from '@/game/input/gamepads';
import { useT } from '@/hooks/useT';
import { type Duel, type Mark, type Phase, type Phrase, RIVAL, type Said, verdictOf } from '@/world/guide/speech';
import type { SpeechShow } from '@/world/view/SpeechShow';
import './speech.css';

const KEYS: Readonly<Record<string, number>> = { KeyA: 0, ArrowLeft: 0, Digit1: 0, KeyW: 1, KeyS: 1, ArrowUp: 1, ArrowDown: 1, Digit2: 1, KeyD: 2, ArrowRight: 2, Digit3: 2 }, PADS: readonly (readonly number[])[] = [[2, 14], [3, 12, 0], [1, 15]];
const NAMES = { keyboard: ['A', 'W', 'D'], gamepad: ['X / □', 'Y / △', 'B / ○'] } as const;
/** What whoever speaks does meanwhile. */
const MOVES: Readonly<Record<Phase | 'lost', readonly [clip: string, seconds: number]>> = { walk: ['', 0], ask: ['', 0], speak: ['expound', 12], claps: ['arms', 1.9], rival: ['fold', 4.2], end: ['fistup', 5], lost: ['shrug', 3] };
/** What is said at once about a piece. */
const SHOUTS: Readonly<Record<Mark, string>> = { perfect: 'Perfekt leer!', good: 'Schön vage', missed: 'Äh …', passed: 'Elegant umgangen', said: 'Das war konkret!' };
/** Seconds of the verdict before a button can end it: whoever is still in the beat would press it away. */
const CALM = 1.1;

/** A speech as it was held: what was forced out, what was missed and what came on top look different. */
export function Words({ said }: { said: readonly Said[] }) { const t = useT(); return <>{said.map((w, i) => <Fragment key={i}>{i > 0 && ' '}<span className="speech-word" data-mark={w.mark}>{t(w.text)}</span></Fragment>)}</>; }

interface Props { duel: Duel; show: SpeechShow; /** lets whoever speaks move their hands */ onMove(clip: string, seconds: number): void; /** what it has brought, as soon as that is known */ prize: string | null; onWon(): void; onAgain(): void; onClose(): void }
/** What is over the picture while somebody speaks: the question, the speech so far, the applause, and three buttons. */
export function Speech({ duel, show, prize, onMove, onWon, onAgain, onClose }: Props) {
  const t = useT(), device = useDevice((s) => s.device), [, tick] = useReducer((n: number) => n + 1, 0), last = useRef<Phrase | null>(null), ends = useRef({ onMove, onWon, onAgain, onClose }), from = useRef(0);
  useEffect(() => { ends.current = { onMove, onWon, onAgain, onClose }; });
  useEffect(() => {
    let alive = true; last.current = null; if (document.pointerLockElement) document.exitPointerLock();
    duel.on = (e) => {
      if (!alive) return;
      if ('phrase' in e) {
        const { phrase: p } = e; last.current = p; show.hit(p);
        if (p.mark === 'perfect') audio.play('tick', { rate: 1.7 + 0.15 * p.lane, gain: 0.9 }); if (p.mark === 'perfect' || p.mark === 'good') audio.play('dodge', { rate: 1.6, gain: 0.5 }); else if (p.mark === 'missed') audio.play('noEnergy', { rate: 1.3, gain: 0.35 });
        else window.setTimeout(() => { if (alive) audio.play('land', { rate: p.mark === 'said' ? 0.8 : 1.1, gain: p.mark === 'said' ? 1 : 0.5 }); }, p.mark === 'said' ? 300 : 550); if (p.mark === 'said') audio.play('ooh', { gain: 0.9 });
      } else {
        const [clip, seconds] = MOVES[e.phase === 'end' && !duel.won ? 'lost' : e.phase]; last.current = null; if (clip) ends.current.onMove(clip, seconds); if (e.phase === 'ask') audio.play('uiConfirm'); if (e.phase === 'claps') audio.play(duel.mine > 25 ? 'cheer' : 'ooh', { gain: 0.25 + duel.mine / 140 }); if (e.phase === 'end') { from.current = performance.now(); audio.play(duel.won ? 'cheer' : 'gong', { gain: 0.9 }); if (duel.won) ends.current.onWon(); }
      }
      tick();
    };
    const say = (lane: number, at: number) => { if (duel.phase === 'speak' && !show.press(lane, at)) audio.play('tick', { rate: 0.5, gain: 0.4 }); tick(); }, done = () => duel.phase === 'end' && performance.now() - from.current > CALM * 1000;
    const down = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const lane = KEYS[e.code]; if (e.code === 'Escape') { e.preventDefault(); ends.current.onClose(); } else if (lane !== undefined && duel.phase !== 'end') { e.preventDefault(); if (!e.repeat) say(lane, e.timeStamp); } };
    let held = new Set<number>(gamepads().flatMap((g) => g.buttons.flatMap((b, i) => (b.pressed ? [i] : [])))), raf = requestAnimationFrame(function look(now) {
      const is = new Set<number>(gamepads().flatMap((g) => g.buttons.flatMap((b, i) => (b.pressed ? [i] : [])))), fresh = [...is].filter((b) => !held.has(b)); held = is; raf = requestAnimationFrame(look);
      if (duel.phase === 'end') { if (done() && fresh.includes(1)) ends.current.onClose(); } else if (fresh.includes(9) || fresh.includes(8)) ends.current.onClose(); else PADS.forEach((all, lane) => { if (fresh.some((b) => all.includes(b))) say(lane, now); });
    });
    const touch = (e: Event) => { const { lane, at } = (e as CustomEvent<{ lane: number; at: number }>).detail; say(lane, at); }, box = show.touches; box.addEventListener('lane', touch); addEventListener('keydown', down);
    return () => { alive = false; duel.on = null; cancelAnimationFrame(raf); removeEventListener('keydown', down); box.removeEventListener('lane', touch); };
  }, [duel, show]);
  const { phase, now, mine, rival, content } = duel, said = duel.said[duel.turn], p = last.current;
  if (phase === 'end') return (
    <div className="speech-end" data-testid="speech-end"><section className="sheet" role="dialog" aria-modal="true" aria-label={t(duel.won ? 'Duell gewonnen' : 'Duell verloren')}>
      <h2 className="title text-3xl">{t(duel.won ? 'Duell gewonnen' : 'Duell verloren')}</h2><p className="mt-1 leading-snug">{t(verdictOf(content))}</p>
      <dl className="speech-sum"><Bar name={t('Dein Applaus')} n={mine} ink="#4fe3ff" /><Bar name={t(RIVAL)} n={rival} ink="#ff5fc4" /><Bar name={t('Inhalt der Rede')} n={content} ink="#ffb070" /></dl>
      <div className="speech-whole">{duel.turns.map(({ q }, i) => <p key={q.ask}><b>{t(q.ask)}</b> <q><Words said={duel.said[i]} /></q></p>)}</div>
      {prize && <p className="label mt-2 text-gold" data-testid="speech-prize">{prize}</p>}
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={`btn ${duel.won ? 'btn-red' : ''}`} ref={duel.won ? (b) => b?.focus() : undefined} data-testid="speech-close" onClick={() => { if (performance.now() - from.current > CALM * 1000) onClose(); }}>{device !== 'touch' && <HintButton hint="back" />}{t('Weg vom Pult')}</button>
        <button type="button" className={`btn ${duel.won ? '' : 'btn-red'}`} ref={duel.won ? undefined : (b) => b?.focus()} data-sound="start" data-testid="speech-again" onClick={() => { if (performance.now() - from.current > CALM * 1000) onAgain(); }}>{t('Noch einmal')}</button></div>
    </section></div>);
  const speaks = phase === 'speak' || phase === 'ask';
  return (
    <div className="speech" data-phase={phase} data-testid="speech">
      <header className="speech-head"><div className="speech-bars"><Bar name={t('Dein Applaus')} n={mine} ink="#4fe3ff" /><Bar name={t(RIVAL)} n={rival} ink="#ff5fc4" /><Bar name={t('Inhalt der Rede')} n={content} ink="#ffb070" /></div>
        <button type="button" className="icon-btn" data-sound="back" aria-label={t('Weg vom Pult')} data-testid="speech-leave" onClick={onClose}>✕</button></header>
      {phase === 'walk' ? <p className="speech-line" role="status"><b>{t('Seifenblasen treffen, Betonklötze vorbeilassen')}</b>{t('In den Blasen stecken leere Phrasen. Auf dem Beton steht etwas, das man nachprüfen könnte.')}</p>
        : phase === 'rival' ? <p className="speech-line" data-side="rival"><b>{t(RIVAL)}</b>{t(now.line)}</p>
        : <p className="speech-line" data-side="mine"><b>{t(now.q.ask)}</b>{said.length ? <Words said={said} /> : phase === 'ask' ? '…' : ''}</p>}
      <p className="speech-shout" aria-live="off" key={p ? `${duel.turn}-${now.all.indexOf(p)}` : 'none'} data-mark={p?.mark ?? undefined} style={p ? { '--lane': p.lane } as object : undefined}>{p?.mark ? t(SHOUTS[p.mark]) : ''}</p>
      <div className="speech-keys" data-on={speaks || undefined}>{[0, 1, 2].map((lane) => <button key={lane} type="button" data-lane={lane} data-testid={`speech-${lane}`} aria-label={t('Satzteil {n}', { n: lane + 1 })} onPointerDown={(e) => show.touches.dispatchEvent(new CustomEvent('lane', { detail: { lane, at: e.timeStamp } }))}>{device === 'touch' ? '' : NAMES[device][lane]}</button>)}</div>
    </div>);
}
function Bar({ name, n, ink }: { name: string; n: number; ink: string }) { return <div className="speech-bar" style={{ color: ink }}><dt>{name}</dt><dd><i><b style={{ width: `${n}%` }} /></i><span>{n} %</span></dd></div>; }
