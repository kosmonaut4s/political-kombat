/** Drawings on the touch buttons, one line each. The combos show the same ones, so nobody has to learn letters. */
const FIST = 'M5 10V7.5a1.75 1.75 0 0 1 3.5 0V10M8.5 9V6.5a1.75 1.75 0 0 1 3.5 0V9M12 9V6.5a1.75 1.75 0 0 1 3.5 0V9M15.5 10V7.5a1.75 1.75 0 0 1 3.5 0V13.500a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6V9.500M5 12.500h7.500a1.75 1.75 0 0 1 0 3.500H10';
const BOOT = 'M7.500 3.500h6v7.500l5.200 2.600a3.200 3.200 0 0 1 1.800 2.900v3h-13zM7.500 16.500h13M10.500 7h3M10.500 10h3', UP = 'M12 20V5M5.500 11L12 4.500 18.500 11';
const PATHS = {
  lp: FIST, hp: FIST, strike: FIST, lk: BOOT, hk: BOOT, up: UP, jump: UP,
  block: 'M12 3l7.500 2.700v5.600c0 4.600-3 8-7.500 9.700-4.500-1.700-7.500-5.100-7.500-9.700V5.700z',
  dodge: 'M5 6l6 6-6 6M12.500 6l6 6-6 6',
  grab: 'M8 12.500V6a1.500 1.500 0 0 1 3 0v5M11 6V4.500a1.500 1.500 0 0 1 3 0V11M14 6a1.500 1.500 0 0 1 3 0v5.500M17 9a1.500 1.500 0 0 1 3 0v5.500a6.500 6.500 0 0 1-6.500 6.500c-3 0-4.600-1.300-6-3.800L4.300 13.200a1.500 1.500 0 0 1 2.500-1.600L8 13.500',
  special: 'M13.500 2.500L5 13.500h6l-1 8L18.500 10h-6z',
  ultimate: 'M12 2.500c.6 3.600 6 6 6 11.200a6 6 0 0 1-12 0c0-2.200 1-3.700 2.300-5 .3 1.700 1 2.600 2 3C9.800 8.600 10.300 5 12 2.500z',
  run: 'M13.700 4.500a1.800 1.800 0 1 0 3.600 0 1.800 1.800 0 1 0-3.600 0M13 9l-2.500 5 3.500 2.500v5M10.700 14.500L9 18H4.500M6.500 11.500l2-3.300L13 8l2.500 3.500H19',
  view: 'M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  sink: 'M12 4v15M5.500 13l6.500 6.500 6.500-6.500',
} as const;
export type GlyphId = keyof typeof PATHS;
export const hasGlyph = (id: string): id is GlyphId => Object.hasOwn(PATHS, id);

export function Glyph({ id }: { id: GlyphId }) {
  return <svg className="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[id]} /></svg>;
}
/** The same in a line of text, in the place of a key. */
export function GlyphKey({ id, name }: { id: GlyphId; name: string }) {
  return <kbd className="glyph-key" data-glyph={id} role="img" aria-label={name}><Glyph id={id} /></kbd>;
}
