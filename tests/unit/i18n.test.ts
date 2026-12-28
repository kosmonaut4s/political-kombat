import { describe, expect, it } from 'vitest';
import { translate } from '@/i18n';
import { ARENAS } from '@/game/arenas';
import { BASE_MOVES, BASE_ROUTES } from '@/game/combat/baseMoves';
import { hudName, ROSTER } from '@/game/characters/roster';
import { ULTIMATES } from '@/game/characters/ultimates';
import { WORLD_MOVES } from '@/game/effects/world/moves';
import { STORY, STORY_TITLE } from '@/game/modes/story';
import { defaultSettings, sanitizeSettings } from '@/store/settings';

const en = (s: string) => translate(s, 'en');
/** Display text that is the same word in English. */
const SAME = new Set(['Jab', 'Cross', 'Frontkick', 'Roundhouse', 'Riposte', 'Petrol', 'Bordeaux', 'Handicap', 'Ultimate', 'Boss', 'Training', 'Auto', 'Ultra', 'Platz der Republik', 'Pariser Platz', 'Artikel 1', 'Mia san mia', 'Digital First', 'Peer Review', 'Booster']);

describe('language setting', () => {
  it('defaults to German, also for settings stored before the language existed', () => {
    expect(defaultSettings().general.language).toBe('de');
    expect(sanitizeSettings({}).general.language).toBe('de');
    expect(sanitizeSettings({ graphics: { quality: 'HIGH' } }).general.language).toBe('de');
  });
  it('keeps English and rejects unknown languages', () => {
    expect(sanitizeSettings({ general: { language: 'en' } }).general.language).toBe('en');
    expect(sanitizeSettings({ general: { language: 'fr' } }).general.language).toBe('de');
    expect(sanitizeSettings({ general: 'en' }).general.language).toBe('de');
  });
  it('survives a round trip', () => {
    const s = defaultSettings(); s.general.language = 'en';
    expect(sanitizeSettings(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});

describe('translate', () => {
  it('leaves German untouched and falls back to German for unknown text', () => {
    expect(translate('Einzeldebatte', 'de')).toBe('Einzeldebatte');
    expect(en('Einzeldebatte')).toBe('One-on-One Debate');
    expect(en('Gibt es nicht')).toBe('Gibt es nicht');
  });
  it('fills placeholders after the lookup', () => {
    expect(translate('Runde {n}', 'en', { n: 2 })).toBe('Round 2');
    expect(translate('Runde {n}', 'de', { n: 2 })).toBe('Runde 2');
  });
});

describe('English coverage of the game data', () => {
  const check = (what: string, texts: (string | undefined)[]) => {
    for (const text of texts) {
      if (!text || SAME.has(text)) continue;
      expect(en(text), `${what}: ${text}`).not.toBe(text);
      expect(en(text), `${what}: ${text}`).not.toMatch(/[äöüÄÖÜß]/);
    }
  };
  it('fighters: alias, tagline, style, description, outfits, moves', () => {
    for (const c of ROSTER) {
      check(c.id, [c.alias, c.tagline, c.style, c.description]);
      check(c.id, c.outfits.map((o) => o.name));
      check(c.id, c.specials.flatMap((m) => [m.name, m.info]));
      check(c.id, c.combos.map((m) => m.name));
      check(c.id, c.finishers.map((m) => m.name));
    }
  });
  it('moves and strings that every fighter has', () => {
    check('move', Object.values(BASE_MOVES).map((m) => m.name));
    check('route', BASE_ROUTES.map((r) => r.name));
  });
  it('invented names in tight places lose their article, in both languages', () => {
    for (const c of ROSTER) {
      expect(hudName(c, true), c.id).not.toMatch(/^(Der|Die) /);
      expect(hudName(c, true, en), c.id).toBe(en(c.alias).replace(/^The /, ''));
      expect(hudName(c, false, en), c.id).toBe(en(c.shortName));
    }
  });
  it('ultimates, arenas, story and lab moves', () => {
    check('ultimate', Object.values(ULTIMATES).flatMap((u) => [u.name, u.info]));
    check('arena', ARENAS.flatMap((a) => [a.name, a.place, a.description, a.light]));
    check('story', [STORY_TITLE, ...STORY.flatMap((c) => [c.title, c.twist?.label, ...c.before, ...c.after])]);
    check('lab', Object.values(WORLD_MOVES).flatMap((m) => [m.title, m.note]));
  });
});
