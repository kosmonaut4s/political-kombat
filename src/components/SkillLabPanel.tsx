import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { setBack } from '@/app/menuNav';
import { DUMMY } from '@/components/TrainingPanel';
import { Choice } from '@/components/ui/fields';
import { getCharacter, hudName } from '@/game/characters/roster';
import type { DummyMode, FightSession } from '@/game/core/FightSession';
import { bearers, LAB_KEYS, LAB_RANGES, LAB_SETS, type LabQuality, type LabValues, type SkillLab } from '@/game/core/SkillLab';
import { WORLD_MOVES } from '@/game/effects/world/moves';
import { useT } from '@/hooks/useT';
import { tr } from '@/i18n';

const PHASES = { idle: 'Bereit', start: 'Aufbau', contact: 'Kontakt', end: 'Ausklang' } as const;
const LEVELS = { high: 'Hoch', medium: 'Mittel', low: 'Niedrig' } as const;
const QUALITIES: readonly (readonly [LabQuality, string])[] = [['auto', 'Auto'], ['high', 'Hoch'], ['medium', 'Mittel'], ['low', 'Niedrig']];
const KNOBS: readonly (readonly [keyof LabValues, string])[] = [['particles', 'Partikeldichte'], ['size', 'Effektgröße'], ['speed', 'Geschwindigkeit'], ['light', 'Lichtstärke'], ['shake', 'Kamerawackeln'], ['motion', 'Bewegungsstärke'], ['stop', 'Trefferpause']];
const TIMES: readonly (readonly [keyof LabValues, string])[] = [['startTime', 'Aufbau'], ['contactTime', 'Kontakt'], ['endTime', 'Ausklang']];
const said = (k: keyof LabValues, v: number) => (k === 'stop' ? `${v} ms` : `${v.toFixed(2).replace('.', ',')}${k.endsWith('Time') ? ' s' : '×'}`);
/** skills above, great moves below */
const MOVES = [...LAB_SETS[2].moves, ...LAB_SETS[1].moves, ...LAB_SETS[0].moves];

/** The sixteen moves of the effect lab with everything that could be set there. What moves belongs to `SkillLab`; this only shows it. */
export function SkillLabPanel({ session, lab, fictional, onClose }: { session: FightSession; lab: SkillLab; fictional: boolean; onClose: () => void }) {
  const [, changed] = useReducer((n: number) => n + 1, 0), [open, setOpen] = useState(() => innerWidth >= 1100 && innerHeight > 600), [dummy, setDummy] = useState<DummyMode>(session.dummy === 'cpu' ? 'stand' : session.dummy), [marks, setMarks] = useState(session.view.overlays);
  const phase = useRef<HTMLSpanElement>(null), meter = useRef<HTMLMeterElement>(null), speed = useRef<HTMLSpanElement>(null), dock = useRef<HTMLDivElement>(null), knobs = useRef<HTMLElement>(null);
  const move = WORLD_MOVES[lab.id], owners = useMemo(() => bearers(lab.id), [lab.id]), still = lab.paused || lab.holding, t = useT();

  useEffect(() => {
    lab.onChange = changed;
    // sixty times a second, so past React
    lab.onPicture = () => {
      const word = tr(lab.holding ? 'Kontaktbild' : lab.paused ? 'Pausiert' : PHASES[lab.phase]), rate = `WebGL2 · ${tr(LEVELS[lab.shown])}${lab.fps ? ` · ${lab.fps} FPS` : ''}`;
      if (phase.current && phase.current.textContent !== word) phase.current.textContent = word;
      if (speed.current && speed.current.textContent !== rate) speed.current.textContent = rate;
      if (meter.current) meter.current.value = lab.overall;
    };
    return () => { lab.onChange = lab.onPicture = null; };
  }, [lab]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.metaKey || e.ctrlKey || (e.target as Element).closest?.('input, select, textarea')) return;
      const id = LAB_KEYS.get(e.key.toUpperCase()); if (id) lab.begin(id);
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [lab]);
  useEffect(() => { setBack(onClose); return () => setBack(null); }, [onClose]);
  // the picture moves out from under dock and knobs
  useLayoutEffect(() => {
    const d = dock.current!, measure = () => { const k = knobs.current; lab.cover(d.offsetHeight / innerHeight, k && k.offsetWidth < innerWidth * 0.4 ? k.offsetWidth / innerWidth : 0); }, o = new ResizeObserver(measure);
    measure(); o.observe(d); if (knobs.current) o.observe(knobs.current); addEventListener('resize', measure);
    return () => { o.disconnect(); removeEventListener('resize', measure); };
  }, [lab, open]);

  const knob = ([k, name]: readonly [keyof LabValues, string]) => {
    const [min, max, step] = LAB_RANGES[k], v = lab.values[k];
    return (
      <label key={k} className="lab-knob">
        <span>{t(name)}</span><output>{said(k, v)}</output>
        <input type="range" className="range" aria-label={k.endsWith('Time') ? t('Dauer {name}', { name: t(name) }) : t(name)} min={min} max={max} step={step} value={v} style={{ '--fill': `${((v - min) / (max - min)) * 100}%` } as CSSProperties} onChange={(e) => lab.set(k, Number(e.target.value))} />
      </label>
    );
  };
  const option = (name: string, on: boolean, click: () => void) => <button type="button" aria-pressed={on} onClick={click}>{t(name)}</button>;

  return (
    <div className="lab" data-testid="skill-lab" data-knobs={open ? '' : undefined}>
      <header className="lab-head">
        <p className="label text-mute">{t('Skill-Labor')}{lab.selected && ` · ${t(MOVES.find(([, id]) => id === lab.id)![2])}`}</p>
        <h2 className="title" style={{ color: lab.selected ? move.color : undefined }} data-testid="lab-move">{lab.selected ? t(move.title) : t('Kein Move aktiv')}</h2>
        <p className="lab-note">{lab.selected ? t(move.note) : t('Unten einen Move wählen oder seine Taste drücken.')}</p>
        {lab.selected && <p className="lab-note text-mute">{t('Im Kampf: {owners}', { owners: owners.map(({ who, name }) => `${t(hudName(getCharacter(who), fictional))}${name === move.title ? '' : ` („${t(name)}“)`}`).join(', ') })}</p>}
      </header>

      <div className="lab-top seg">
        <span ref={speed} className="lab-rate" />
        <button type="button" aria-pressed={open} onClick={() => setOpen(!open)}>{t('Regler')}</button>
        <button type="button" onClick={onClose} aria-label={t('Skill-Labor schließen')} data-testid="close-lab">×</button>
      </div>

      {open && (
        <aside ref={knobs} className="lab-knobs scroll" aria-label={t('Einstellungen des Skill-Labors')}>
          <h3 className="label">{t('Vorschau')}</h3>
          <div className="seg">
            {option('Kontaktbild halten', lab.hold, () => lab.setHold(!lab.hold))}{option('Zeitlupe ⅓×', lab.slow, () => lab.toggle('slow'))}{option('Weniger Bewegung', lab.calm, () => lab.toggle('calm'))}
            {option('Laborkamera', lab.studio, () => lab.toggle('studio'))}{option('Seite tauschen', lab.turned, () => lab.turn())}
            {option('Trefferzonen', marks.boxes, () => { session.view.showBoxes(!marks.boxes); setMarks(session.view.overlays); lab.touch(); })}{option('Skelett', marks.bones, () => { session.view.showBones(!marks.bones); setMarks(session.view.overlays); lab.touch(); })}{option('Kräfte', marks.forces, () => { session.view.showForces(!marks.forces); setMarks(session.view.overlays); lab.touch(); })}
          </div>
          <h3 className="label">{t('Grafikqualität der Effekte')}</h3>
          <Choice label="Grafikqualität der Effekte" value={lab.quality} options={QUALITIES} onChange={(v) => lab.setQuality(v)} />
          <h3 className="label">{t('Gegner')}</h3>
          <Choice label="Verhalten des Gegners" value={dummy} options={DUMMY.slice(0, 4)} onChange={(v) => { setDummy(v); session.dummy = v; lab.clear(); }} />
          <h3 className="label">{t('Effekteinstellungen')}</h3>
          {KNOBS.map(knob)}
          <h3 className="label">{t('Phasendauer')}</h3>
          {TIMES.map(knob)}
          <div className="seg"><button type="button" onClick={() => { lab.preset(); lab.touch(); }}>{t('Zeiten des Labors')}</button><button type="button" onClick={() => lab.fightTimes()}>{t('Zeiten im Kampf')}</button></div>
        </aside>
      )}

      <div ref={dock} className="lab-dock">
        <div className="lab-play">
          <div className="lab-line"><span ref={phase} className="label" role="status" data-testid="lab-phase">{t('Bereit')}</span><meter ref={meter} aria-label={t('Zeitlicher Fortschritt')} min={0} max={1} /></div>
          <div className="seg" role="group" aria-label={t('Wiedergabe')}>
            <button type="button" onClick={() => lab.begin(lab.id, 'start')}>{t('Aufbau')}</button>
            <button type="button" onClick={() => lab.begin(lab.id, 'contact')}>{t('Kontakt')}</button>
            <button type="button" onClick={() => lab.begin(lab.id, 'end')}>{t('Ausklang')}</button>
            <button type="button" aria-pressed={still} onClick={() => lab.togglePause()} data-testid="lab-pause">{t(lab.phase === 'idle' ? 'Abspielen' : still ? 'Fortsetzen' : 'Pause')}</button>
            <button type="button" onClick={() => lab.clear()}>{t('Zurücksetzen')}</button>
          </div>
        </div>
        <div className="lab-moves" role="group" aria-label={t('Skills und Ultimates')}>
          {MOVES.map(([k, id, kind]) => (
            <button key={id} type="button" className="lab-move" style={{ '--hue': WORLD_MOVES[id].color } as CSSProperties} aria-pressed={lab.selected && lab.id === id} aria-keyshortcuts={k} onClick={() => lab.begin(id)} data-move={id}>
              <small><kbd>{k}</kbd>{t(kind)}</small>{t(WORLD_MOVES[id].title)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
