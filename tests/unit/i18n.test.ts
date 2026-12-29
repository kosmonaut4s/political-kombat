import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { translate } from '@/i18n';
import { ARENAS } from '@/game/arenas';
import { ROSTER } from '@/game/characters/roster';
import { NICKS } from '@/world/fight/passerby';
import { ALARM_TEXT, LEFT, MISSED, NO_ROOM, OFFERS, QUIPS, TAKES, WARNS } from '@/world/people/remarks';
import { ULTIMATES } from '@/game/characters/ultimates';
import { WORLD_MOVES } from '@/game/effects/world/moves';
import { STORY, STORY_TITLE } from '@/game/modes/story';
import { defaultSettings, sanitizeSettings } from '@/store/settings';
import { RESULTS } from '@/world/cinema/results';
import { ARRIVAL, FINALE, meeting, SIGHTS } from '@/world/cinema/scenes';
import { BOARDS } from '@/world/city/places';
import { CALM_TEXT, PARTNER, RIVALS } from '@/world/fight/rivalList';

const en = (s: string) => translate(s, 'en');
/** Display text that is the same word in English. */
const SAME = new Set(['Petrol', 'Bordeaux', 'Handicap', 'Ultimate', 'Boss', '{n} Credits', 'Training', 'Auto', 'Ultra', 'Platz der Republik', 'Pariser Platz', 'Potsdamer Platz', 'Status', 'Outfit', 'Pause', 'Version', 'Name', 'ZWEITSTIMME', 'Artikel 1', 'Mia san mia', 'Digital First', 'Peer Review', 'Booster']);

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
  it('ultimates, arenas, story and lab moves', () => {
    check('ultimate', Object.values(ULTIMATES).flatMap((u) => [u.name, u.info]));
    check('arena', ARENAS.flatMap((a) => [a.name, a.place, a.description, a.light]));
    check('story', [STORY_TITLE, ...STORY.flatMap((c) => [c.title, c.twist?.label, ...c.before, ...c.after])]);
    check('lab', Object.values(WORLD_MOVES).flatMap((m) => [m.title, m.note]));
    check('rivals', [CALM_TEXT, ...[PARTNER, ...RIVALS].map((r) => r.why)]);
  });
  it('passers-by who have to do with the player', () => { check('passers', [...QUIPS, ...TAKES, ...OFFERS, ...LEFT, ...WARNS, ...MISSED, ...NO_ROOM, ALARM_TEXT, ...NICKS.m, ...NICKS.f, 'Zufällig vorbeigekommen', 'Herausforderer', 'Angreifer', 'Maskierter', 'Die Maske fällt!', 'Dringlichkeitsantrag!']); });
  it('films and famous places of Berlin', () => {
    check('film', [ARRIVAL, FINALE, ...Object.values(SIGHTS).map((s) => s.scene), ...RIVALS.map((r) => meeting(r.id))].flatMap((s) => s.text));
    check('result', Object.values(RESULTS).flatMap((r) => [r.won, r.lost]));
    check('board', BOARDS.flatMap((b) => [b.title, b.text]));
  });
  it('everything the interface says', () => {
    const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
    for (const f of files) check(f, [...readFileSync(`src/${f}`, 'utf8').matchAll(/\btr?\(\s*'((?:[^'\\]|\\.)+)'/g)].map((m) => m[1].replace(/\\'/g, "'")));
  });
});
