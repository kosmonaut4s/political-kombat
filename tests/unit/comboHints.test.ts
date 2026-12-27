import { describe, expect, it } from 'vitest';
import { comboHintIndex, comboHintsVisible } from '@/components/ComboHints';
import { defaultSettings, sanitizeSettings } from '@/store/settings';

const base = { enabled: true, status: 'live', phase: 'fight' as const, menuOpen: false, lab: false };

describe('combo hints strip', () => {
  it('shows while fighting and announcing', () => {
    expect(comboHintsVisible(base)).toBe(true);
    expect(comboHintsVisible({ ...base, phase: 'announce' })).toBe(true);
  });
  it('hides over intro, finisher, over and loading', () => {
    for (const phase of ['intro', 'ko', 'finish', 'finisher', 'over'] as const) expect(comboHintsVisible({ ...base, phase })).toBe(false);
    expect(comboHintsVisible({ ...base, phase: null })).toBe(false);
    expect(comboHintsVisible({ ...base, status: 'loading' })).toBe(false);
    expect(comboHintsVisible({ ...base, status: 'over' })).toBe(false);
  });
  it('hides when switched off, in the pause menu or in the skill lab', () => {
    expect(comboHintsVisible({ ...base, enabled: false })).toBe(false);
    expect(comboHintsVisible({ ...base, menuOpen: true })).toBe(false);
    expect(comboHintsVisible({ ...base, lab: true })).toBe(false);
  });
  it('rotates one hint at a time and pins a ready ultimate', () => {
    expect([0, 1, 2, 3, 4].map((n) => comboHintIndex(n, 4, false))).toEqual([0, 1, 2, 3, 0]);
    expect(comboHintIndex(0, 4, true)).toBe(3);
    expect(comboHintIndex(7, 0, false)).toBe(0);
  });
  it('is on by default and old settings without it fall back to on', () => {
    expect(defaultSettings().game.comboHints).toBe(true);
    expect(sanitizeSettings({}).game.comboHints).toBe(true);
    expect(sanitizeSettings({ game: { comboHints: false } }).game.comboHints).toBe(false);
  });
});
