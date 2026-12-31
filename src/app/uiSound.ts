import { audio, type SfxId } from '@/game/audio/AudioManager';

/** What `data-sound` can say. Without it a button sounds like a confirmation, one of a row like a switch. */
const SOUNDS: Record<string, SfxId | null> = { none: null, back: 'uiBack', start: 'uiStart', fight: 'uiFight', online: 'uiOnline', toggle: 'uiToggle' };

/** Menu sounds for every button and slider, attached once to the document. */
export function startUiSounds() {
  let last: Element | null = null, slid = 0;
  const button = (t: EventTarget | null) => (t instanceof Element ? t.closest('button, a[href], [role="tab"]') : null);
  document.addEventListener('focusin', (e) => { const b = button(e.target); if (b && b !== last && b.matches(':focus-visible')) audio.play('uiMove', { gain: 0.6 }); last = b; });
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const b = button(e.target); if (b && b !== last) audio.play('uiMove', { gain: 0.45 }); last = b; });
  document.addEventListener('click', (e) => {
    const b = button(e.target); if (!b) return;
    const id = SOUNDS[(b as HTMLElement).dataset.sound ?? (b.closest('.seg') || b.getAttribute('role') === 'switch' ? 'toggle' : '')];
    if (id !== null) audio.play(id ?? 'uiConfirm');
  }, true);
  document.addEventListener('input', (e) => { const t = e.target; if (t instanceof HTMLInputElement && t.type === 'range' && performance.now() - slid > 45) { slid = performance.now(); audio.play('uiSlide', { rate: 0.8 + 0.5 * ((Number(t.value) - Number(t.min)) / (Number(t.max) - Number(t.min) || 1)) }); } });
}
