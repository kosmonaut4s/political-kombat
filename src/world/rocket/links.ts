/** The other ends of the line: both belong to PixelMine, which has an address of its own. */
export type End = 'lobby' | 'lt';
export const ENDS: Readonly<Record<End, string>> = { lobby: 'Lobby-Insel', lt: 'Litauen' };
/** From an address somebody may have typed: nothing but the two ends is known. */
export const endOf = (v: string | null | undefined): End | null => (v === 'lobby' || v === 'lt' ? v : null);
/** Where PixelMine runs while it is tried out beside the game on the same computer. */
const TRIAL_PORT = 8090;
/** At home and in the home network the trial copy, everywhere else the real one. Where it goes is never read from an address. */
export function pixelMine(to: End, at: { protocol: string; hostname: string } = location): string {
  const local = /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|100\.\d+\.\d+\.\d+)$/.test(at.hostname);
  return `${local ? `http://${at.hostname}:${TRIAL_PORT}/` : 'https://pixelmine.online/'}?berlin=${to}`;
}
