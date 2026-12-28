import { type CSSProperties, useEffect, useState } from 'react';
import type { CharacterConfig } from '@/game/characters/types';
import { ultimate } from '@/game/characters/ultimates';
import type { Phase } from '@/game/combat/types';
import type { Action } from '@/game/input/actions';
import type { Device } from '@/game/input/InputManager';
import { touchHeight } from '@/game/input/touchLayout';
import { useMedia } from '@/hooks/useMedia';
import { useT } from '@/hooks/useT';
import { useSettings } from '@/store/settings';
import { TOKEN_KEYS, useKeyLabels } from './MoveList';

/** The hint only lives while a round is actually being fought — never over intro, finisher or results. */
export function comboHintsVisible(o: { enabled: boolean; status: string; phase: Phase | null; menuOpen: boolean; lab: boolean }): boolean {
  return o.enabled && o.status === 'live' && !o.menuOpen && !o.lab && (o.phase === 'fight' || o.phase === 'announce');
}

/** Which hint is on show: one at a time, rotating; a ready ultimate takes the slot at once. */
export function comboHintIndex(tick: number, count: number, ultimateReady: boolean): number {
  if (count <= 0) return 0;
  if (ultimateReady) return count - 1;
  return ((tick % count) + count) % count;
}

/** At the lower edge. On an upright phone the touch buttons leave no gap there, so it lies above them. */
export function useHintPlace(device: Device): CSSProperties {
  const { spots, scale } = useSettings((s) => s.touch), upright = useMedia('(orientation: portrait)');
  return { bottom: `calc(var(--safe-b) + ${upright && device === 'touch' ? touchHeight(spots) * scale + 8 : 6}px)` };
}

const Key = ({ children }: { children: string }) => <kbd className="key" style={{ minWidth: '1.55em', height: '1.45em', padding: '0 0.3em', fontSize: '0.9em' }}>{children}</kbd>;

/**
 * One compact combo hint at a time, rotating every four seconds, in a single tiny line at the
 * bottom centre — between the touch pad (bottom left) and the touch buttons (bottom right), so
 * it covers neither the health bars nor the controls; on an upright phone above them. At most
 * 45% of the width of a wide screen, never takes pointer input except for its own hide button,
 * and can be switched off for good in the settings (game.comboHints). A ready ultimate replaces the rotation until it is spent.
 */
export function ComboHints({ c, device, ultimateReady, onHide }: { c: CharacterConfig; device: Device; ultimateReady: boolean; onHide: () => void }) {
  const t = useT(), k = useKeyLabels(0, device), great = ultimate(c.id), place = useHintPlace(device);
  const items = [...c.combos.slice(0, 3).map((r) => ({ id: r.id, name: r.name, seq: r.seq.map((tok) => TOKEN_KEYS[tok]), ult: false })),
    ...(great ? [{ id: 'ultimate', name: great.name, seq: [['ultimate'] as Action[]], ult: true }] : [])];
  const [tick, setTick] = useState(0);
  useEffect(() => { setTick(0); }, [c.id]);
  useEffect(() => {
    if (ultimateReady || items.length < 2) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 4000);
    return () => window.clearInterval(id);
  }, [ultimateReady, items.length]);
  const at = comboHintIndex(tick, items.length, ultimateReady), item = items[at];
  if (!item) return null;
  const seq = (actions: Action[]) => actions.map((a, i) => <span key={i} className="flex items-center gap-0.5">{i > 0 && <span className="text-white/50">+</span>}<Key>{k(a)}</Key></span>);
  return (
    <div
      data-testid="combo-hints"
      className="pointer-events-none absolute left-1/2 z-10 w-max max-w-[min(45vw,26rem)] -translate-x-1/2 portrait:max-w-[min(92vw,26rem)] overflow-hidden rounded-full bg-ink/50 px-2.5 py-1 text-[11px] leading-tight text-white/90 backdrop-blur-[2px]"
      style={place}
      aria-label={t('Kombo-Hinweise')}
    >
      <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
        <span className={`truncate font-semibold ${item.ult && ultimateReady ? 'text-gold' : ''}`} style={item.ult ? undefined : { color: c.accent }}>{t(item.name)}</span>
        {item.seq.map((actions, i) => <span key={i} className="flex shrink-0 items-center gap-0.5">{i > 0 && <span className="text-white/50">›</span>}{seq(actions)}</span>)}
        {item.ult && ultimateReady && <span className="label shrink-0 text-gold">{t('Bereit')}</span>}
        <span className="ml-0.5 flex shrink-0 gap-0.5" aria-hidden="true">{items.map((x, i) => <span key={x.id} className={`h-1 w-1 rounded-full ${i === at ? 'bg-white/85' : 'bg-white/30'}`} />)}</span>
        <button
          type="button"
          className="pointer-events-auto ml-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white/15 text-[10px] text-white/85"
          aria-label={t('Kombo-Hinweise ausblenden')}
          title={t('Kombo-Hinweise ausblenden')}
          onClick={onHide}
        >×</button>
      </div>
    </div>
  );
}
