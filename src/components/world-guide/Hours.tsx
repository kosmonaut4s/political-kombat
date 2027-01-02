import { type PointerEvent, useEffect, useReducer, useRef, useState } from 'react';
import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { audio } from '@/game/audio/AudioManager';
import type { SfxId } from '@/game/audio/sfx';
import { gamepads } from '@/game/input/gamepads';
import { useT } from '@/hooks/useT';
import { type Hours as Office, NAMES, PEOPLE, type Thing, THINGS, verdictOf } from '@/world/guide/hours';
import type { HoursShow } from '@/world/view/HoursShow';
import './hours.css';

/** How it sounds when somebody is given something; the stamp makes its own noise when it comes down. */
const SOUNDS: Readonly<Record<Thing, readonly [SfxId, number, number]>> = { can: ['stepWet', 0.8, 0.9], wrench: ['hitMetal', 1.5, 0.35], cake: ['uiOnline', 1.2, 0.6], duck: ['jump', 2, 0.7], horn: ['gong', 1.7, 0.4], stamp: ['uiPage', 1, 0.6] };
/** Seconds of the verdict before a button can end it: whoever is still at work would press it away. */
const CALM = 1.1;
const pressed = () => new Set<number>(gamepads().flatMap((g) => g.buttons.flatMap((b, i) => (b.pressed ? [i] : []))));
const words = (text: string) => text.split(' ');

interface Props { hours: Office; show: HoursShow; /** what it has brought, as soon as that is known */ prize: string | null; onWon(): void; onAgain(): void; onClose(): void }
/** What is over the picture while somebody is in office: the clock, what is said, the six things on the desk, and the quick way to room 12. */
export function Hours({ hours, show, prize, onWon, onAgain, onClose }: Props) {
  const t = useT(), device = useDevice((s) => s.device), [, tick] = useReducer((n: number) => n + 1, 0), [chosen, setChosen] = useState(-1), ends = useRef({ onWon, onAgain, onClose }), from = useRef(0), acts = useRef<{ give(thing: Thing): void; send(): void }>({ give: () => undefined, send: () => undefined }), { who } = hours, all = who ? who.say.map((s) => words(t(s))) : [], count = all.flat().length, told = hours.at < 0 ? 0 : Math.ceil(hours.said * count), fresh = useRef({ key: '', told: 0, pick: -1, count: 0 });
  useEffect(() => { ends.current = { onWon, onAgain, onClose }; fresh.current.pick = chosen; fresh.current.count = count; });
  useEffect(() => {
    let alive = true; if (document.pointerLockElement) document.exitPointerLock();
    hours.on = (e) => {
      if (!alive) return;
      if ('gave' in e) { show.gave(e.gave, e.right); if (e.right) { const [id, rate, gain] = SOUNDS[e.gave]; audio.play(id, { rate, gain }); audio.play('uiConfirm', { gain: 0.7 }); } else audio.play('uiError'); }
      else if ('heard' in e) audio.play('heal', { gain: 0.6 }); else if ('sent' in e) audio.play('whoosh', { gain: 0.6 }); else if ('next' in e) audio.play('uiPage', { gain: 0.5 });
      else if (e.phase === 'end') { from.current = performance.now(); audio.play(hours.won ? 'cheer' : 'gong', { gain: 0.9 }); if (hours.won) ends.current.onWon(); }
      tick();
    };
    const act = acts.current = { give: (thing: Thing) => { if (hours.open) hours.give(thing); }, send: () => { if (hours.open && !hours.send()) audio.play('uiLock'); } }, done = () => hours.phase === 'end' && performance.now() - from.current > CALM * 1000;
    const turn = (by: number) => { const n = (Math.max(fresh.current.pick, by > 0 ? -1 : 0) + by + THINGS.length) % THINGS.length; fresh.current.pick = n; setChosen(n); show.point(THINGS[n]); audio.play('uiMove', { gain: 0.5 }); }, take = () => { const thing = THINGS[fresh.current.pick]; if (thing) act.give(thing); };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') { e.preventDefault(); ends.current.onClose(); return; } if (hours.phase === 'end' || e.repeat) return;
      const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code); if (n) act.give(THINGS[+n[1] - 1]); else if (e.code === 'KeyX') act.send(); else if (e.code === 'ArrowLeft' || e.code === 'KeyA') turn(-1); else if (e.code === 'ArrowRight' || e.code === 'KeyD') turn(1); else if ((e.code === 'Enter' || e.code === 'Space') && fresh.current.pick >= 0 && !(e.target instanceof HTMLButtonElement)) take(); else return; e.preventDefault();
    };
    let held = pressed(), raf = requestAnimationFrame(function look() {
      raf = requestAnimationFrame(look); const is = pressed(), now = [...is].filter((b) => !held.has(b)); held = is;
      if (hours.phase === 'end') { if (done() && now.includes(1)) ends.current.onClose(); } else if (now.includes(9) || now.includes(8)) ends.current.onClose(); else { if (now.includes(14) || now.includes(4)) turn(-1); if (now.includes(15) || now.includes(5)) turn(1); if (now.includes(0)) take(); if (now.includes(2)) act.send(); }
      // a new picture only when there is something new in it: a second, a word, somebody else
      const heard = hours.at < 0 ? 0 : Math.ceil(hours.said * fresh.current.count), key = `${hours.phase}/${Math.ceil(hours.left)}/${heard}/${hours.at < 0}`; if (key === fresh.current.key) return;
      if (heard > fresh.current.told && hours.phase === 'serve') audio.play('tick', { gain: 0.16, rate: 0.55 + ((hours.line[0] * 7) % 10) * 0.07 + Math.random() * 0.12 }); Object.assign(fresh.current, { key, told: heard }); tick();
    }); addEventListener('keydown', down);
    return () => { alive = false; hours.on = null; show.point(null); cancelAnimationFrame(raf); removeEventListener('keydown', down); };
  }, [hours, show]);
  const { phase, left, word } = hours, clock = `${Math.floor(Math.ceil(left) / 60)}:${String(Math.ceil(left) % 60).padStart(2, '0')}`, sent = hours.people.filter((p) => p.back || p.mark === 'sent').length;
  if (phase === 'end') return (
    <div className="hours-end" data-testid="hours-end"><section className="sheet" role="dialog" aria-modal="true" aria-label={t(hours.won ? 'Feierabend' : 'Sprechzeit vorbei')}>
      <h2 className="title text-3xl">{t(hours.won ? 'Feierabend' : 'Sprechzeit vorbei')}</h2><p className="mt-1 leading-snug">{t(verdictOf(hours.done))}</p>
      <dl className="hours-sum"><div><dt>{t('Anliegen erledigt')}</dt><dd>{hours.done} / {PEOPLE}</dd></div><div><dt>{t('Davon nur zugehört')}</dt><dd>{hours.count('heard')}</dd></div><div><dt>{t('An Zimmer 12 geschickt')}</dt><dd>{sent}</dd></div><div><dt>{t('Von dort zurück')}</dt><dd>{hours.people.filter((p) => p.back).length}</dd></div><div><dt>{t('Kommen morgen wieder')}</dt><dd>{PEOPLE - hours.done}</dd></div></dl>
      {prize && <p className="label mt-2 text-gold" data-testid="hours-prize">{prize}</p>}
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={`btn ${hours.won ? 'btn-red' : ''}`} ref={hours.won ? (b) => b?.focus() : undefined} data-testid="hours-close" onClick={() => { if (performance.now() - from.current > CALM * 1000) onClose(); }}>{device !== 'touch' && <HintButton hint="back" />}{t('Vom Schreibtisch weg')}</button>
        <button type="button" className={`btn ${hours.won ? '' : 'btn-red'}`} ref={hours.won ? undefined : (b) => b?.focus()} data-sound="start" data-testid="hours-again" onClick={() => { if (performance.now() - from.current > CALM * 1000) onAgain(); }}>{t('Noch einmal')}</button></div>
    </section></div>);
  // what lies on the desk can be taken there as well
  const at = (e: PointerEvent) => (e.target === e.currentTarget ? show.pick(e.clientX / innerWidth, e.clientY / innerHeight) : null), serves = phase === 'serve'; let n = 0;
  return (
    <div className="hours" data-phase={phase} data-testid="hours" onPointerMove={(e) => { if (e.pointerType !== 'mouse' || e.target !== e.currentTarget) return; const thing = at(e); show.point(thing); setChosen(thing ? THINGS.indexOf(thing) : -1); e.currentTarget.style.cursor = thing ? 'pointer' : ''; }} onPointerDown={(e) => { const thing = at(e); if (thing) acts.current.give(thing); }}>
      <header className="hours-head"><div className="hours-clock" data-late={left <= 30 || undefined}><b data-testid="hours-clock">{clock}</b>{word?.mark === 'wrong' && <s key={`${word.who}-${who?.wrong}`}>{t('−{n} Sekunden', { n: 10 })}</s>}<ol aria-label={t('{n} von {all} Anliegen erledigt', { n: hours.done, all: PEOPLE })}>{hours.people.map((p, i) => <li key={i} data-mark={p.mark ?? undefined} data-back={p.back || undefined} data-now={(serves && hours.line[0] === i) || undefined} />)}</ol></div>
        <button type="button" className="icon-btn" data-sound="back" aria-label={t('Vom Schreibtisch weg')} data-testid="hours-leave" onClick={onClose}>✕</button></header>
      {phase === 'open' ? <p className="hours-say" role="status"><b>{t('Zehn Anliegen, drei Minuten')}</b>{t('Lass die Leute ausreden. Was sie brauchen, liegt auf dem Tisch. Manche wollen nur, dass jemand zuhört.')}</p>
        : phase === 'back' ? <p className="hours-say" data-back role="status"><b>{t('Zimmer 12 hat jetzt zu')}</b>{t('Alle, die Du weitergeschickt hast, sind wieder da. Und sie sind schneller als vorher.')}</p>
        : hours.at < 0 && word && word.mark !== 'wrong' ? <p className="hours-say" data-mark={word.mark} key={`${word.who}-goes`}><b>{t('Nummer {n}', { n: 815 + word.who })}</b><q>{t(word.text)}</q></p>
        : who && hours.at >= 0 && <p className="hours-say" data-back={who.back || undefined} key={hours.line[0]} data-testid="hours-say"><b>{t('Nummer {n}', { n: 815 + hours.line[0] })}{who.back && ` · ${t('war in Zimmer 12')}`}</b>{all.map((s, k) => <span key={k}>{s.map((w) => { const i = n++; return <span key={i} style={i < told ? undefined : { visibility: 'hidden' }}>{w} </span>; })}</span>)}</p>}
      <p className="hours-word" aria-live="polite" key={word ? `${word.who}-${word.mark}-${word.text}` : 'none'} data-mark={word?.mark}>{word?.mark === 'wrong' && serves ? <q>{t(word.text)}</q> : ''}</p>
      <div className="hours-desk" data-on={hours.open || undefined}>
        <div className="hours-things" role="group" aria-label={t('Auf dem Schreibtisch')}>{THINGS.map((k, i) => <button key={k} type="button" data-silent data-testid={`hours-${k}`} data-chosen={chosen === i || undefined} onPointerEnter={() => { show.point(k); setChosen(i); }} onPointerLeave={() => { show.point(null); setChosen(-1); }} onClick={() => acts.current.give(k)}>{device === 'keyboard' && <kbd>{i + 1}</kbd>}{t(NAMES[k])}</button>)}</div>
        <button type="button" className="hours-send" data-silent data-testid="hours-send" aria-disabled={serves && who?.back ? true : undefined} onClick={() => acts.current.send()}>{device !== 'touch' && <kbd>{device === 'gamepad' ? 'X / □' : 'X'}</kbd>}{t(who?.back ? 'Zimmer 12 ist geschlossen' : 'Weiterschicken an Zimmer 12')}</button>
      </div>
    </div>);
}
