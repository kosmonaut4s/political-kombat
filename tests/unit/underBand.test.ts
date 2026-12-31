import { expect, it } from 'vitest';
import { toStill } from '@/world/city/format';
import { BPM, played, TUNES } from '@/world/sound/bandMusic';
import { BENCH, hallOf, plays, STANDS } from '@/world/under/area';
import { BANDS, station } from '@/world/under/net';
import { lift } from '@/world/view/UnderBand';

it('nobody plays below a place of silence, and everybody has room between a bench and a machine', () => {
  for (const { id, line, tune } of BANDS) { const s = station(id); expect(toStill(s.x, s.z), id).toBeGreaterThan(60); expect(plays(hallOf(line, id))).toBe(true); expect(TUNES[tune]).toBeTruthy(); }
  const { at: [a], long } = STANDS.band; for (const [list, l] of [[BENCH.at, BENCH.long], [STANDS.vending.at, STANDS.vending.long], [STANDS.stall.at, STANDS.stall.long]] as const) for (const m of list) expect(Math.abs(a - m)).toBeGreaterThan(long + l + 0.5);
});
it('a tune is as long as its beats, is heard all the way through and never too loud', () => {
  for (const tune of TUNES) {
    const work = played(tune, 8000); let r = work.next(), n = 0; while (!r.done) { r = work.next(); n++; } const w = r.value as Float32Array; expect(n).toBe(tune.beats); expect(w.length / 8000).toBeCloseTo((tune.beats * 60) / BPM, 3);
    let most = 0; const part = w.length / tune.beats; for (let b = 0; b < tune.beats; b++) { let sum = 0; for (let i = Math.round(b * part); i < Math.round((b + 1) * part); i++) { sum += w[i] ** 2; most = Math.max(most, Math.abs(w[i])); } expect(Math.sqrt(sum / part), `${b}`).toBeGreaterThan(0.02); } expect(most).toBeLessThan(0.95); expect(most).toBeGreaterThan(0.3);
    expect(w.some(Number.isNaN)).toBe(false);
  }
});
it('a stick is on the drum when that is heard, and up between two strokes', () => {
  for (const { beats, left, right } of TUNES) for (const list of [left, right]) for (const h of list) { expect(lift(list, h, beats)).toBeLessThan(0.02); const later = Math.min(...list.filter((o) => o > h), beats + list[0]); expect(lift(list, ((h + later) / 2) % beats, beats)).toBeGreaterThan(0.3); }
});
