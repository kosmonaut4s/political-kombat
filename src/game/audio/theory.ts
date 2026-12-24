/** Just enough music theory to write the tracks as chord symbols and let the computer lead the voices. */
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUALITY: Record<string, readonly number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7],
};

const pitchClass = (s: string): number => (LETTER[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? 11 : 0)) % 12;

/** 'Bb3' -> 58 */
export function midi(note: string): number {
  const m = /^([A-G][#b]?)(\d)$/.exec(note);
  if (!m) throw new Error(`Invalid note "${note}"`);
  // B# and Cb would cross the octave; the scores do not use them
  return (Number(m[2]) + 1) * 12 + pitchClass(m[1]);
}

export const hz = (m: number): number => 440 * 2 ** ((m - 69) / 12);

export interface Chord { root: number; tones: readonly number[] }

export function chord(symbol: string): Chord {
  const m = /^([A-G][#b]?)(.*)$/.exec(symbol), q = m && QUALITY[m[2]];
  if (!m || !q) throw new Error(`Invalid chord "${symbol}"`);
  return { root: pitchClass(m[1]), tones: q };
}

/** Chord tones in ascending order, starting with the first root at or above `base`. */
export function ladder(c: Chord, base: number, index: number): number {
  const root = base + ((c.root - base) % 12 + 12) % 12;
  return root + c.tones[index % c.tones.length] + 12 * Math.floor(index / c.tones.length);
}

/**
 * Chooses the inversion that moves the voices as little as possible from the previous chord.
 * With fewer voices than chord tones the root is left to the bass.
 */
export function voicing(c: Chord, count: number, centre: number, previous: readonly number[] | null): number[] {
  const skip = Math.max(0, c.tones.length - count), wanted = Array.from({ length: count }, (_, i) => (c.root + c.tones[(i + skip) % c.tones.length]) % 12);
  let best: number[] = [], bestCost = Infinity;
  const visit = (i: number, acc: number[]) => {
    if (i === count) {
      const v = [...acc].sort((a, b) => a - b);
      let cost = Math.abs(v.reduce((s, x) => s + x, 0) / count - centre) * 1.2;
      for (let k = 1; k < count; k++) {
        const gap = v[k] - v[k - 1];
        if (gap === 0) cost += 30;
        else if (gap > 9) cost += 4;
        else if (gap < 3 && v[k - 1] < 55) cost += 5;
        // a root above its major seventh sounds like a mistake, the other way round like jazz
        for (let j = 0; j < k; j++) if ((v[k] - v[j]) % 12 === 1) cost += 14;
      }
      if (previous) v.forEach((x, k) => { cost += Math.abs(x - previous[k]); });
      if (cost < bestCost) { best = v; bestCost = cost; }
      return;
    }
    for (let n = centre - 12; n <= centre + 12; n++) if ((n % 12 + 12) % 12 === wanted[i]) visit(i + 1, [...acc, n]);
  };
  visit(0, []);
  return best;
}
