import { useDevice, type PadKind } from '@/app/device';
import type { Device } from '@/game/input/InputManager';
import { useT } from '@/hooks/useT';
import stickUrl from '@/assets/menu/stick.svg';
import dpadUrl from '@/assets/menu/dpad.svg';

export type Hint = 'navigate' | 'confirm' | 'back' | 'close' | 'pause' | 'change' | 'outfit' | 'moves';
/** What the button is called on each device; the bindings are the ones menuNav/InputManager really use. */
export const HINT_KEYS: Record<Hint, Record<Device, string>> = {
  navigate: { touch: 'Wischen', keyboard: '↑ ↓ ← →', gamepad: 'Stick / Steuerkreuz' },
  confirm: { touch: 'Tippen', keyboard: 'Enter', gamepad: 'A / ✕' },
  back: { touch: '←', keyboard: 'Esc', gamepad: 'B / ○' },
  close: { touch: '←', keyboard: 'Esc', gamepad: 'B / ○' },
  pause: { touch: 'II', keyboard: 'Esc', gamepad: 'Start' },
  change: { touch: 'Wischen', keyboard: '← →', gamepad: 'Stick ← →' },
  outfit: { touch: 'Tippen', keyboard: 'O', gamepad: 'Y / △' },
  moves: { touch: 'Tippen', keyboard: 'T', gamepad: 'X / □' },
};
export const HINT_LABEL: Record<Hint, string> = {
  navigate: 'Navigieren', confirm: 'Auswählen', back: 'Zurück', close: 'Schließen', pause: 'Pause', change: 'Ändern', outfit: 'Outfit', moves: 'Techniken',
};

/** The face of a gamepad button: round, with the letter/symbol and colour of its family. */
export interface PadFace { text: string; color: string }
export const PAD_FACES: Record<PadKind, Record<'confirm' | 'back' | 'x' | 'y', PadFace>> = {
  xbox: {
    confirm: { text: 'A', color: '#52b043' }, back: { text: 'B', color: '#e81123' },
    x: { text: 'X', color: '#0078d7' }, y: { text: 'Y', color: '#ffb900' },
  },
  playstation: {
    confirm: { text: '✕', color: '#5b8def' }, back: { text: '○', color: '#e5484d' },
    x: { text: '□', color: '#e77fb1' }, y: { text: '△', color: '#3fae6a' },
  },
  generic: {
    confirm: { text: 'A', color: '#8a8f98' }, back: { text: 'B', color: '#8a8f98' },
    x: { text: 'X', color: '#8a8f98' }, y: { text: 'Y', color: '#8a8f98' },
  },
};

const FACES: Partial<Record<Hint, 'confirm' | 'back' | 'x' | 'y'>> = { confirm: 'confirm', back: 'back', close: 'back', outfit: 'y', moves: 'x' };

/** One button face as it looks on the device in use: round and coloured on a pad, a square keycap on PC, a tap sign on touch. */
export function HintButton({ hint }: { hint: Hint }) {
  const device = useDevice((s) => s.device), pad = useDevice((s) => s.pad), t = useT(), button = FACES[hint];
  if (device === 'gamepad' && button) {
    const face = PAD_FACES[pad][button];
    return <kbd className="pad-btn" style={{ '--pad': face.color } as React.CSSProperties}>{face.text}</kbd>;
  }
  if (device === 'gamepad' && (hint === 'navigate' || hint === 'change')) return (
    <span className="pad-glyphs"><img src={stickUrl} alt="" draggable={false} /><img src={dpadUrl} alt="" draggable={false} /></span>
  );
  if (device === 'gamepad' && hint === 'pause') return <kbd className="pad-start">≡</kbd>;
  if (device === 'touch') return <kbd className="key key-touch">{t(HINT_KEYS[hint].touch)}</kbd>;
  return <kbd className="key">{t(HINT_KEYS[hint][device])}</kbd>;
}

/** One small line explaining the buttons of the device last used; switches live with the device. */
export function HintBar({ hints = ['navigate', 'confirm', 'back'], className = '' }: { hints?: Hint[]; className?: string }) {
  const device = useDevice((s) => s.device), pad = useDevice((s) => s.pad), t = useT();
  return (
    <div className={`hintbar ${className}`} data-testid="hintbar" data-device={device} data-pad={device === 'gamepad' ? pad : undefined} aria-hidden="true">
      {hints.map((h) => (
        <span key={h} className="hint"><HintButton hint={h} />{t(HINT_LABEL[h])}</span>
      ))}
    </div>
  );
}
