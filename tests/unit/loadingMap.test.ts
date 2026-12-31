import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEAST, loaded, STEPS } from '@/components/world/LoadingMap';
import { widthOf } from '@/game/engine/assets';
import { translate } from '@/i18n';
import { BOARDS } from '@/world/city/places';
import { lightAt, PHOTO, TOUR } from '@/world/plan/Overflight';

const FOLDER = new URL('../../public/assets/ui/berlin/', import.meta.url);

describe('the city from above that fills the wait in front of Berlin', () => {
  it('has a picture of the whole city that is there at once, and every fine piece of it', () => {
    const all = readFileSync(new URL('all.webp', FOLDER)); expect(all.length).toBeLessThanOrEqual(800_000); expect(widthOf(all.subarray(0, 32))).toBeGreaterThanOrEqual(2000);
    for (let y = 0; y < PHOTO.ny; y++) for (let x = 0; x < PHOTO.nx; x++) { const f = new URL(`${x}_${y}.webp`, FOLDER); expect(existsSync(f), `${x}_${y}`).toBe(true); expect(statSync(f).size, `${x}_${y}`).toBeLessThanOrEqual(220_000); }
    expect(readdirSync(FOLDER)).toHaveLength(PHOTO.nx * PHOTO.ny + 1);
  });

  it('never goes back, ends at one, and names every step', () => {
    let before = -1; const seen = new Set<number>();
    for (const [built, share] of [[0, 0], [1, 0], ...Array.from({ length: 21 }, (_, i) => [2, i / 20])]) { const { whole, step } = loaded(built, share); expect(whole).toBeGreaterThan(before); before = whole; seen.add(step); }
    expect(before).toBeCloseTo(1); expect([...seen]).toEqual(STEPS.map((_, i) => i));
    for (const s of STEPS) { const en = translate(s, 'en'); expect(en).not.toBe(s); expect(en).not.toMatch(/[äöüÄÖÜß]/); }
  });

  it('brings the light to the furthest corner by the end, and not before', () => {
    for (const far of [3000, 5500]) { expect(lightAt(0, far)).toBeLessThan(200); expect(lightAt(0.5, far)).toBeLessThan(far); expect(lightAt(1, far) * 0.7).toBeGreaterThan(far * 0.94); }
  });

  it('flies over places that have a board, and over none of the places of silence', () => {
    for (const [id, zoom, seconds] of TOUR) { const b = BOARDS.find((e) => e.id === id); expect(b, id).toBeDefined(); expect(b!.calm, id).toBeUndefined(); expect(zoom).toBeLessThanOrEqual(1.3); expect(seconds).toBeGreaterThanOrEqual(6); }
  });

  it('does not just flash by', () => { expect(LEAST).toBeGreaterThanOrEqual(1500); expect(LEAST).toBeLessThanOrEqual(2500); });
});
