/** Facts about the device and the page that several screens need. */
const mq = (q: string) => typeof matchMedia !== 'undefined' && matchMedia(q).matches;
export const isTouch = (): boolean => mq('(pointer: coarse)') || (mq('(any-pointer: coarse)') && navigator.maxTouchPoints > 0 && !mq('(any-pointer: fine)'));
export const isEmbedded = (): boolean => { try { return window.self !== window.top; } catch { return true; } };
export const isStandalone = (): boolean => mq('(display-mode: standalone)') || mq('(display-mode: fullscreen)') || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const canFullscreen = (): boolean => !!document.documentElement.requestFullscreen && document.fullscreenEnabled;
export async function toggleFullscreen(on = !document.fullscreenElement) {
  try {
    if (!on) { await document.exitFullscreen(); return; }
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Android only; other systems reject the lock and stay as they are
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch { /* not supported or refused, the game works without it */ }
}
