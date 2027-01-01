import { afterEach, describe, expect, it } from 'vitest';
import { HEROES } from '@/game/characters/heroes';
import { ROSTER } from '@/game/characters/roster';
import { EN, loadLanguage, metres, setLanguage, translate } from '@/i18n';
import { LT } from '@/i18n.lt';
import { RU } from '@/i18n.ru';
import { GERMAN, SIGNS } from '@/i18n.signs';
import { canBend } from '@/world/view/city/SignsArt';

const fields = (s: string) => [...new Set([...s.matchAll(/\{(\w+)(?::[^}]+)?\}/g)].map((m) => m[1]))].sort().join();
const wrong = (keys: readonly string[], fine: (key: string) => boolean) => keys.filter((k) => !fine(k)).map((k) => k.slice(0, 90));

describe.each([['lt', LT], ['ru', RU]] as const)('everything in %s', (language, book) => {
  const keys = Object.keys(EN), signs = [...Object.keys(SIGNS), ...GERMAN];
  it('misses no text', () => { expect(keys.length).toBeGreaterThan(3500); expect(wrong([...keys, ...signs], (k) => !!book[k]?.trim())).toEqual([]); });
  it('fills in the same and has as many lines', () => {
    expect(wrong(keys, (k) => fields(book[k]) === fields(k))).toEqual([]);
    expect(wrong(keys, (k) => book[k].split('|').length === k.split('|').length && /^\s*/.exec(book[k])![0] === /^\s*/.exec(k)![0] && /\s*$/.exec(book[k])![0] === /\s*$/.exec(k)![0])).toEqual([]);
  });
  it('has three words for a number, and the last one for the most', () => {
    expect(wrong(keys, (k) => [...book[k].matchAll(/\{\w+:([^}]+)\}/g)].every((m) => m[1].split('/').length === 3))).toEqual([]);
  });
  it('has no letters of the other script inside a word', () => {
    expect(wrong(Object.keys(book), (k) => !(language === 'lt' ? /[а-яё]/i : /[а-яё][a-z]|[a-z][а-яё]/i).test(book[k].replace(/\{[^}]*\}/g, ' ')))).toEqual([]);
  });
  it('keeps the marks of the neon signs, and only has letters that a tube can be bent to', () => {
    for (const mark of '^~*»') expect(wrong(signs, (k) => book[k].split(mark).length === k.split(mark).length), mark).toEqual([]);
    expect(wrong(signs, (k) => !/^[^a-zäöüß]+$/.test(k) || [...book[k].replace(/[\^~*»|€◆]/g, '')].every(canBend))).toEqual([]);
  });
});

describe('languages that are fetched when they are chosen', () => {
  afterEach(() => setLanguage('de'));
  it('are English until they are there, and then take the word that goes with a number', async () => {
    expect(translate('Runde {n}', 'ru', { n: 2 })).toBe('Round 2');
    await Promise.all([loadLanguage('lt'), loadLanguage('ru')]);
    expect(translate('Runde {n}', 'ru', { n: 2 })).toBe('Раунд 2');
    expect([1, 3, 5, 11, 21, 1.5].map((n) => translate('{n} Credits', 'ru', { n }))).toEqual(['1 кредит', '3 кредита', '5 кредитов', '11 кредитов', '21 кредит', '1.5 кредитов']);
    expect([1, 3, 10, 21].map((n) => translate('{n} Credits', 'lt', { n }))).toEqual(['1 kreditas', '3 kreditai', '10 kreditų', '21 kreditas']);
    expect(translate('Gibt es nicht', 'lt')).toBe('Gibt es nicht');
  });
  it('write figures and distances as one does there', () => {
    expect(wrong([...ROSTER.flatMap((c) => [c.name, c.shortName, c.alias]), ...HEROES.map((h) => h.name)], (n) => /^[^a-z]+$/i.test(RU[n] ?? n))).toEqual([]);
    expect(metres(1240, true)).toMatch(/^1[.,]2 km$/); setLanguage('ru'); expect([metres(47.6), metres(47.6, true), metres(1240, true)]).toEqual(['48 м', '50 м', '1,2 км']);
  });
});
