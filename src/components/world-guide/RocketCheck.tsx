import { useEffect, useRef, useState } from 'react';
import { audio } from '@/game/audio/AudioManager';
import { useT } from '@/hooks/useT';

/** The six systems, what is said when one runs, and what may be wrong with it. */
export const SYSTEMS = [
  { name: 'Triebwerk', good: 'Zündet beim ersten Antrag.', bad: 'Wartet auf die Unterschrift des Vergasers.' },
  { name: 'Treibstoff', good: 'Voll. Der Kassenbon liegt bei.', bad: 'Die Tankanzeige steht auf „ungefähr“.' },
  { name: 'Strom', good: 'Alle Lampen an, keine Sitzung unterbrochen.', bad: 'Die Sicherung ist im Urlaub.' },
  { name: 'Navigation', good: 'Kennt den Weg und drei Umleitungen.', bad: 'Die Karte zeigt nach Bonn.' },
  { name: 'Funk', good: 'Kontrollzentrum hört mit.', bad: 'Besetzt. Bitte bleiben Sie in der Leitung.' },
  { name: 'Lebenserhaltung', good: 'Luft für die ganze Strecke.', bad: 'Die Lüftung möchte erst angehört werden.' },
] as const;
/** Seconds that one test takes. */
const EACH = 0.75;
/** Tests one system after the other. One of them always has something, a different one each time: `turn` says which. Then it is switched off and on again, as everywhere. */
export function RocketCheck({ turn, onDone }: { turn: number; onDone(): void }) {
  const t = useT(), bad = (turn * 5 + 3) % SYSTEMS.length, [at, setAt] = useState(0), [mended, setMended] = useState(false), stuck = at === bad && !mended, done = at >= SYSTEMS.length, over = useRef(onDone);
  useEffect(() => { over.current = onDone; });
  useEffect(() => {
    if (done) { audio.play('combo'); const w = window.setTimeout(() => over.current(), 900); return () => window.clearTimeout(w); }
    if (stuck) { audio.play('uiError'); return; }
    const w = window.setTimeout(() => { audio.play('tick'); setAt((n) => n + 1); }, EACH * 1000); return () => window.clearTimeout(w);
  }, [at, stuck, done]);
  return <div data-testid="rocket-check" data-at={at} data-stuck={stuck}>
    <ol>{SYSTEMS.map(({ name, good, bad: wrong }, i) => { const ok = i < at, now = i === at, off = now && stuck;
      return <li key={name} className="flex items-center gap-3 border-b border-edge py-2"><span aria-hidden="true" className={`h-3 w-3 shrink-0 rounded-full ${ok ? 'bg-[#7dff9b] shadow-[0_0_10px_#7dff9b]' : off ? 'bg-[#ff4d5e] shadow-[0_0_10px_#ff4d5e]' : now ? 'animate-pulse bg-[#ffc14d]' : 'bg-paper/25'}`} />
        <span className="min-w-0 flex-1"><b className="block">{t(name)}</b><span className="block text-[0.92rem] text-paper/80">{t(ok ? good : off ? wrong : now ? 'Wird geprüft …' : 'Wartet')}</span></span>
        {off && <button type="button" className="btn btn-red shrink-0" autoFocus data-testid="rocket-mend" onClick={() => { audio.play('uiToggle'); setMended(true); }}>{t('Aus- und wieder einschalten')}</button>}</li>; })}</ol>
    <p role="status" className={`title mt-4 text-2xl ${done ? 'text-[#7dff9b]' : 'text-[#ffc14d]'}`}>{t(done ? 'STARTFREIGABE ERTEILT' : stuck ? 'STÖRUNG' : 'PRÜFUNG LÄUFT')}</p>
  </div>;
}
