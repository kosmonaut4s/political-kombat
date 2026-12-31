import { useCallback, useEffect, useState } from 'react';
import type { Device } from '@/game/input/InputManager';
import { GlyphKey, hasGlyph } from '@/components/touch/Glyph';
import { useT } from '@/hooks/useT';
import { asObject, readJson, writeJson } from '@/services/storage';
import type { WorldSession } from '@/world/WorldSession';

export const TIPS_KEY = 'political-kombat/tips/1';
type Labels = Readonly<Record<Device, string>>;
interface Tip { id: string; says: string; keys: Labels }
/** What there is to learn in the city, one after the other. */
export const TIPS: readonly Tip[] = [
  { id: 'walk', says: 'Bewege dich', keys: { keyboard: 'W A S D', gamepad: 'L', touch: 'Links ziehen' } },
  { id: 'look', says: 'Sieh dich um', keys: { keyboard: 'Maus', gamepad: 'R', touch: 'Rechts ziehen' } },
  { id: 'run', says: 'Renne ein Stück', keys: { keyboard: 'Umschalt', gamepad: 'RT', touch: 'Rennen' } },
  { id: 'jump', says: 'Spring einmal', keys: { keyboard: 'Leertaste', gamepad: 'A / ✕', touch: 'Springen' } },
  { id: 'strike', says: 'Schlag zu, wen du willst', keys: { keyboard: 'F / Klick', gamepad: 'B / ○', touch: 'Schlagen' } },
  { id: 'view', says: 'Wechsle die Perspektive', keys: { keyboard: 'V', gamepad: 'Y / △', touch: 'Perspektive' } },
  { id: 'map', says: 'Sieh die Stadt von oben', keys: { keyboard: 'M', gamepad: 'View / Share', touch: 'Pfeil an der Karte' } },
];
const ALL = TIPS.map((e) => e.id);
export const sanitizeTips = (raw: unknown): string[] => { const { learned } = asObject(raw); return Array.isArray(learned) ? ALL.filter((id) => learned.includes(id)) : []; };

/** Metres, radians and metres a second from which on something counts as done. */
const WALKED = 2, LOOKED = 0.7, RUNS = 3.5;
/** Milliseconds the tick stays before the next one comes. */
const TICK = 900;

interface Props { world: WorldSession; device: Device; /** there is a map */ maps: boolean; /** the city is seen from above */ open: boolean }
/** One thing at a time, ticked off as soon as somebody does it, and never shown again. */
export function ControlTips({ world, device, maps, open }: Props) {
  const t = useT(), [learned, setLearned] = useState(() => sanitizeTips(readJson(TIPS_KEY))), [ticked, setTicked] = useState(false);
  const list = TIPS.filter((e) => (maps || e.id !== 'map') && (world.brawl || e.id !== 'strike')), at = list.findIndex((e) => !learned.includes(e.id)), id = list[at]?.id;
  const learn = useCallback((ids: readonly string[]) => { setTicked(false); setLearned((l) => { const now = ALL.filter((e) => l.includes(e) || ids.includes(e)); writeJson(TIPS_KEY, { learned: now }); return now; }); }, []);
  useEffect(() => {
    if (!id || ticked) return;
    const { mover: m, camera: c } = world, from = { x: m.x, z: m.z, view: c.perspective }; let { yaw } = c, turned = 0;
    const n = window.setInterval(() => {
      turned += Math.abs(Math.atan2(Math.sin(c.yaw - yaw), Math.cos(c.yaw - yaw))); yaw = c.yaw;
      const done = id === 'walk' ? Math.hypot(m.x - from.x, m.z - from.z) > WALKED : id === 'look' ? turned > LOOKED : id === 'run' ? Math.hypot(m.vx, m.vz) > RUNS : id === 'jump' ? !m.grounded && m.vy > 0 : id === 'strike' ? !!world.brawl?.act(false) : id === 'view' ? c.perspective !== from.view : false;
      if (done) setTicked(true);
    }, 60);
    return () => clearInterval(n);
  }, [world, id, ticked]);
  useEffect(() => { if (id === 'map' && open) setTicked(true); }, [id, open]);
  useEffect(() => { if (!ticked || !id) return; const n = window.setTimeout(() => learn([id]), TICK); return () => clearTimeout(n); }, [ticked, id, learn]);
  // from above there is nothing else to try out
  if (!id || (open && id !== 'map')) return null;
  return (
    <div className="flex max-w-[min(24rem,86vw)] items-center gap-3 border-l-4 border-gold bg-ink/80 py-2 pr-2 pl-3" data-testid="control-tip" data-tip={id} data-done={ticked}>
      {device === 'touch' && !ticked && hasGlyph(id) ? <GlyphKey id={id} name={t(list[at].keys.touch)} /> : <kbd className={`key whitespace-nowrap ${device === 'touch' ? 'key-touch' : ''}`}>{ticked ? '✓' : t(list[at].keys[device])}</kbd>}
      <span className="min-w-0" role="status"><b className={`label block text-[1.05rem] leading-tight ${ticked ? 'text-gold' : ''}`}>{t(list[at].says)}</b><span className="label text-[0.8rem] text-paper/75 tabular-nums">{t('Steuerung {n} von {all}', { n: at + 1, all: list.length })}</span></span>
      <button type="button" className="icon-btn pointer-events-auto ml-auto shrink-0" aria-label={t('Tipps ausblenden')} title={t('Tipps ausblenden')} onClick={() => learn(ALL)}>×</button>
    </div>
  );
}

/** Every key of the city, for whoever asks for it with H or a click. */
export function KeyList({ keys, open = false, drives = false }: { keys: readonly (readonly [key: string, does: string])[]; /** they are all shown without being asked for */ open?: boolean; /** the dials and the button to get out are in the corner */ drives?: boolean }) {
  const t = useT(), [shown, setShown] = useState(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) setShown((s) => !s); };
    addEventListener('keydown', down); return () => removeEventListener('keydown', down);
  }, []);
  return (
    <div className={`pointer-events-none absolute ${drives ? 'inset-x-[17rem]' : 'inset-x-0'} bottom-[calc(var(--safe-b)+0.9rem)] flex flex-wrap items-center justify-center gap-x-5 gap-y-1`}>
      {(shown || open) && <ul className="contents" data-testid="key-list">{keys.map(([key, does]) => <li key={does} className="label flex items-center gap-2 bg-ink/60 px-2 text-[0.85rem]"><kbd className="key">{t(key)}</kbd>{t(does)}</li>)}</ul>}
      {!open && <button type="button" tabIndex={-1} className="label pointer-events-auto flex items-center gap-2 bg-ink/60 px-2 text-[0.85rem]" aria-expanded={shown} data-testid="key-help" onClick={() => setShown(!shown)}><kbd className="key">H</kbd>{t(shown ? 'Ausblenden' : 'Steuerung')}</button>}
    </div>
  );
}
