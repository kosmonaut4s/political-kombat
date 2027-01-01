import { describe, expect, it } from 'vitest';
import { sanitizeScenes, useScenes } from '@/store/scenes';
import { deedNow } from '@/store/reach';
import { useCheats } from '@/store/cheats';
import { appointment, OFFICE_CUES } from '@/world/cinema/office';
import { STEPS } from '@/world/guide/ladder';
import { ASIDE, blocks, deedOf, front, hangs, isNear, LAWN, lawnAt, LETTERS, lies, OFFICE_IDS, officeId, OFFICES, PAIRS, SHEET, SIZES, STAMPED, taskOf, upTo } from '@/world/guide/office';

const ALL = STEPS.map((_, i) => i), REAL = ALL.slice(1);

describe('appointments', () => {
  it('has an office with a task for every step of the ladder', () => {
    for (const all of [OFFICES, SIZES, LETTERS]) expect(all).toHaveLength(STEPS.length); expect(OFFICE_IDS).toHaveLength(STEPS.length - 1); expect(OFFICE_IDS[0]).toBe(officeId(1));
    for (const n of REAL) { const { task, says } = OFFICES[n]; expect(says, STEPS[n].name).toContain(task.slice(0, -1)); expect(says.length).toBeLessThan(190); }
  });
  it('makes the certificate larger and the task on it smaller with every office', () => {
    for (const n of REAL.slice(1)) { expect(SIZES[n]).toBeGreaterThan(SIZES[n - 1]); expect(LETTERS[n]).toBeLessThan(LETTERS[n - 1]); }
    // it starts smaller than whoever gets it and ends larger than a house
    expect(SIZES[1]).toBeLessThan(1.5); expect(SIZES[SIZES.length - 1]).toBeGreaterThan(12);
    for (const n of ALL) { expect(hangs(SIZES[n]) - SIZES[n] / 2).toBeGreaterThan(1); expect(lies(SIZES[n])).toBeGreaterThan(1); expect(front(SIZES[n])).toBeGreaterThan(SIZES[n] / 2 + 1); expect(taskOf(n).wide).toBeLessThan(SIZES[n] * 0.45); }
  });
  it('keeps the stamp on the paper, clear of what is written', () => {
    const { seal, h, w, line } = SHEET; expect(seal.y - seal.r).toBeGreaterThan(line + LETTERS[1]); expect(seal.y + seal.r).toBeLessThan(h - 60); expect(seal.x - seal.r).toBeGreaterThan(60); expect(seal.x + seal.r).toBeLessThan(w - 60); expect(STAMPED.y).toBeLessThan(0);
  });
  it('appoints once, and only for the highest step somebody has reached', () => {
    expect(deedOf(0, [])).toEqual({ n: 0, due: false }); expect(deedOf(1, [])).toEqual({ n: 1, due: true }); expect(deedOf(7, ['amt-3'])).toEqual({ n: 7, due: true });
    expect(deedOf(7, upTo(7))).toEqual({ n: 7, due: false }); expect(upTo(3)).toEqual(['amt-1', 'amt-2', 'amt-3']);
    // nobody loses an office
    expect(deedOf(2, upTo(5))).toEqual({ n: 5, due: false });
  });
  it('remembers it in the save, and nothing that is no office', () => {
    expect(sanitizeScenes({ films: ['amt-2', 'amt-0', 'amt-99', 'deal'] }).films).toEqual(['deal', 'amt-2']);
    useScenes.getState().reset(); useCheats.getState().set({ reach: 40 }); expect(deedNow()).toEqual({ n: 8, due: true }); useScenes.getState().mark({ films: upTo(8) }); expect(deedNow()).toEqual({ n: 8, due: false }); useCheats.getState().set({ reach: null }); useScenes.getState().reset();
  });
  it('leaves room to walk up to it, and nobody runs through what stands there', () => {
    for (const n of ALL) {
      const at = lawnAt(0, front(SIZES[n])); expect(isNear(at.x, at.z, n)).toBe(true); expect(front(SIZES[n])).toBeLessThan(PAIRS[0]); expect(SIZES[n] * 0.43).toBeLessThan(ASIDE);
      const all = blocks(n, () => 0); expect(all).toHaveLength(PAIRS.length * 2 + 2); for (const b of all) expect(b.top).toBeGreaterThan(b.base + 2);
    }
    expect(isNear(LAWN.x + 60, LAWN.z, 11)).toBe(false);
  });
  it('tells it in the right order', () => {
    const { pairs, comes, lies: down, falls, hits, lifts, rises, gold, party, ends } = OFFICE_CUES, order = [...pairs, comes, down, falls, hits, lifts, rises, gold, party, ends]; expect([...order].sort((a, b) => a - b)).toEqual(order); expect(pairs).toHaveLength(PAIRS.length);
    for (const n of REAL) expect(appointment(n).text).toEqual([OFFICES[n].says]);
  });
});
