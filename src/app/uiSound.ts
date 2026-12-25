import { audio } from '@/game/audio/AudioManager';

/** Menu sounds for every button, attached once to the document. `data-sound` picks another sound, or none. */
export function startUiSounds() {
  let last: Element | null = null;
  const button = (t: EventTarget | null) => (t instanceof Element ? t.closest('button, a[href], [role="tab"]') : null);
  document.addEventListener('focusin', (e) => { const b = button(e.target); if (b && b !== last && b.matches(':focus-visible')) audio.play('uiMove', { gain: 0.6 }); last = b; });
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const b = button(e.target); if (b && b !== last) audio.play('uiMove', { gain: 0.45 }); last = b; });
  document.addEventListener('click', (e) => { const b = button(e.target); if (b && !(b instanceof HTMLElement && b.dataset.sound === 'none')) audio.play(b instanceof HTMLElement && b.dataset.sound === 'back' ? 'uiBack' : b instanceof HTMLElement && b.dataset.sound === 'start' ? 'uiStart' : 'uiConfirm'); }, true);
}
