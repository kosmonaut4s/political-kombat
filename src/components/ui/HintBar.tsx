import { useDevice } from '@/app/device';
import type { Device } from '@/game/input/InputManager';
import { useT } from '@/hooks/useT';

export type Hint = 'navigate' | 'confirm' | 'back' | 'close' | 'pause' | 'change';
/** What the button is called on each device; the bindings are the ones menuNav/InputManager really use. */
export const HINT_KEYS: Record<Hint, Record<Device, string>> = {
  navigate: { touch: 'Wischen', keyboard: '↑ ↓ ← →', gamepad: 'Stick / Steuerkreuz' },
  confirm: { touch: 'Tippen', keyboard: 'Enter', gamepad: 'A / ✕' },
  back: { touch: '←', keyboard: 'Esc', gamepad: 'B / ○' },
  close: { touch: '←', keyboard: 'Esc', gamepad: 'B / ○' },
  pause: { touch: 'II', keyboard: 'Esc', gamepad: 'Start' },
  change: { touch: 'Wischen', keyboard: '← →', gamepad: 'Stick ← →' },
};
export const HINT_LABEL: Record<Hint, string> = {
  navigate: 'Navigieren', confirm: 'Auswählen', back: 'Zurück', close: 'Schließen', pause: 'Pause', change: 'Ändern',
};

/** One small line explaining the buttons of the device last used; switches live with the device. */
export function HintBar({ hints = ['navigate', 'confirm', 'back'], className = '' }: { hints?: Hint[]; className?: string }) {
  const device = useDevice((s) => s.device), t = useT();
  return (
    <div className={`hintbar ${className}`} data-testid="hintbar" data-device={device} aria-hidden="true">
      {hints.map((h) => (
        <span key={h} className="hint"><kbd className="key">{t(HINT_KEYS[h][device])}</kbd>{t(HINT_LABEL[h])}</span>
      ))}
    </div>
  );
}
