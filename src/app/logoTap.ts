/** Hidden operator entry: five taps on the main-menu logo within a short
 * window open the Admin screen. A pause longer than the window restarts
 * the count, so stray taps never add up over time. */
export const LOGO_TAPS_NEEDED = 5;
export const LOGO_TAP_WINDOW_MS = 2000;

export function nextLogoTapCount(count: number, lastTap: number, now: number): number {
  if (!lastTap || now - lastTap > LOGO_TAP_WINDOW_MS) return 1;
  return count + 1;
}
