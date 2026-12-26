import type { CharacterConfig } from '@/game/characters/types';
import { ultimate } from '@/game/characters/ultimates';
import type { Phase } from '@/game/combat/types';
import type { Action } from '@/game/input/actions';
import type { Device } from '@/game/input/InputManager';
import { useT } from '@/hooks/useT';
import { TOKEN_KEYS, useKeyLabels } from './MoveList';

/** The hint strip only lives while a round is actually being fought — never over intro, finisher or results. */
export function comboHintsVisible(o: { enabled: boolean; status: string; phase: Phase | null; menuOpen: boolean; lab: boolean }): boolean {
  return o.enabled && o.status === 'live' && !o.menuOpen && !o.lab && (o.phase === 'fight' || o.phase === 'announce');
}

const Key = ({ children }: { children: string }) => <kbd className="key" style={{ minWidth: '1.7em', height: '1.6em', padding: '0 0.35em', fontSize: '0.92em' }}>{children}</kbd>;

/**
 * A small, translucent strip with the local fighter's combo routes, so the combinations are
 * visible while playing without opening the move list. It never takes pointer input except
 * for its own hide button, sits above the touch controls, and can be switched off for good
 * in the settings (game.comboHints).
 */
export function ComboHints({ c, device, ultimateReady, bottom, onHide }: { c: CharacterConfig; device: Device; ultimateReady: boolean; bottom: number; onHide: () => void }) {
  const t = useT(), k = useKeyLabels(0, device), great = ultimate(c.id);
  const seq = (actions: Action[]) => actions.map((a, i) => <span key={i} className="flex items-center gap-0.5">{i > 0 && <span className="text-white/50">+</span>}<Key>{k(a)}</Key></span>);
  return (
    <div
      data-testid="combo-hints"
      className="pointer-events-none absolute left-1/2 z-10 w-max max-w-[min(94vw,46rem)] -translate-x-1/2 rounded bg-ink/55 px-2.5 py-1.5 text-[11px] leading-tight text-white/90 backdrop-blur-[2px] sm:text-xs"
      style={{ bottom: `calc(var(--safe-b) + ${bottom}px)` }}
      aria-label={t('Kombo-Hinweise')}
    >
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        {c.combos.slice(0, 3).map((r) => (
          <span key={r.id} className="flex items-center gap-1 whitespace-nowrap">
            <span className="font-semibold" style={{ color: c.accent }}>{t(r.name)}</span>
            {r.seq.map((tok, i) => <span key={i} className="flex items-center gap-0.5">{i > 0 && <span className="text-white/50">›</span>}{seq(TOKEN_KEYS[tok])}</span>)}
          </span>
        ))}
        {great && (
          <span className={`flex items-center gap-1 whitespace-nowrap ${ultimateReady ? 'text-gold' : 'text-white/60'}`}>
            <span className="font-semibold">{t(great.name)}</span>
            {seq(['ultimate'])}
            {ultimateReady && <span className="label">{t('Bereit')}</span>}
          </span>
        )}
        <button
          type="button"
          className="pointer-events-auto ml-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/15 text-white/85"
          aria-label={t('Kombo-Hinweise ausblenden')}
          title={t('Kombo-Hinweise ausblenden')}
          onClick={onHide}
        >×</button>
      </div>
    </div>
  );
}
