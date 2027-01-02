import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { translate } from '@/i18n';
import { LT } from '@/i18n.lt';
import { RU } from '@/i18n.ru';
import { ARENAS } from '@/game/arenas';
import { BASE_MOVES, BASE_ROUTES } from '@/game/combat/baseMoves';
import { hudName, ROSTER } from '@/game/characters/roster';
import { NICKS } from '@/world/fight/passerby';
import { ASKS, DISLIKED, LIKED, THANKS, ALARM_TEXT, LEFT, MISSED, NO_ROOM, OFFERS, QUIPS, TAKES, WARNS } from '@/world/people/remarks';
import { ULTIMATES } from '@/game/characters/ultimates';
import { WORLD_MOVES } from '@/game/effects/world/moves';
import { STORY, STORY_TITLE } from '@/game/modes/story';
import { defaultSettings, sanitizeSettings } from '@/store/settings';
import { RESULTS } from '@/world/cinema/results';
import { arenaFilm, ARRIVAL, FINALE, meeting, SIGHTS, triumph } from '@/world/cinema/scenes';
import { ARENAS as RINGS } from '@/world/city/arenas';
import { ROOF_TEXT, ROOFS } from '@/world/city/roofs';
import { STATIONS } from '@/world/under/net';
import { DISHES, TASTES } from '@/world/play/food';
import { WRITTEN } from '@/world/view/UnderPosters';
import { NEWS } from '@/world/city/news';
import { EMOTES, EXTRAS, TITLES } from '@/world/actor/wear';
import { FEST_TEXTS } from '@/world/guide/fests';
import { STORIES } from '@/world/guide/headlines';
import { GATES, LAWS, RESULTS as VOTED } from '@/world/guide/vote';
import { CHAPTERS, CLUES, CRIES, END, LUNCH, SMALL_TALK, STAMPS, TALE, TALKERS } from '@/world/guide/tale';
import { BURSTS, LIGHT, MEET } from '@/world/cinema/tale';
import { newsFilm } from '@/world/cinema/news';
import { ARRIVING, LAUNCHING } from '@/world/cinema/rocket';
import { ROCKET_MARK } from '@/world/plan/marks';
import { ENDS } from '@/world/rocket/links';
import { DEAL } from '@/world/cinema/deal';
import { CHAPTERS as TALKS, MOODS, WHO } from '@/world/guide/deal';
import { OFFICES } from '@/world/guide/office';
import { POLL_TEXTS } from '@/world/guide/poll';
import { AREAS, SIDES } from '@/world/guide/door';
import { EMPTY as NOTHING_LEFT, OFFICES as PROMISERS, SMALL } from '@/world/guide/posters';
import { COUNT_TEXTS, LINES, QUARTERS } from '@/world/guide/quarters';
import { FILLERS, GAP, LINES as SPOKEN, QUESTIONS, RIVAL, VERDICTS } from '@/world/guide/speech';
import { BACK, HEARD, NAMES as ON_DESK, SENT, THANKS as GLAD, VERDICTS as MOSTLY, WISHES as ASKED, WRONG } from '@/world/guide/hours';
import { HOLE } from '@/world/cinema/hole';
import { VOTE } from '@/world/cinema/vote';
import { heat, JOBS, RIDDLES, WISHES } from '@/world/guide/jobs';
import { BOARDS } from '@/world/city/places';
import { FILES, HELP } from '@/world/guide/guide';
import { DRONE_TEXTS } from '@/world/guide/droneTexts';
import { WORKER_TEXTS } from '@/world/guide/workerTexts';
import { CALM_TEXT, PARTNER, RIVALS } from '@/world/fight/rivalList';

const en = (s: string) => translate(s, 'en');
/** Display text that is the same word in English. */
const SAME = new Set(['Linden', 'Potsdamer', 'Friedrich', 'Alex', 'Kreuzberg', 'Hackesche', 'Nollendorf', 'TAXI!', 'Filter', 'LOBBY', 'Emojis in 3D', 'Alexanderplatz', 'Checkpoint Charlie', 'Gendarmenmarkt', 'Bebelplatz', 'Jab', 'Cross', 'Frontkick', 'Roundhouse', 'Riposte', 'Petrol', 'Bordeaux', 'Handicap', 'Ultimate', 'Boss', '{n} Credits', 'Training', 'Auto', 'Ultra', 'Platz der Republik', 'Pariser Platz', 'Potsdamer Platz', 'Status', 'Outfit', 'Pause', 'Version', 'Name', 'Satire', 'Artikel 1', 'Mia san mia', 'Digital First', 'Peer Review', 'Booster', 'km/h', 'Berlin', 'Feedback', 'Gamepad', 'Tunnel']);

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

describe('coverage of the game data in every language', () => {
  const check = (what: string, texts: (string | undefined)[]) => {
    for (const text of texts) {
      if (!text) continue;
      expect([text in LT, text in RU], `${what}, Lithuanian and Russian: ${text}`).toEqual([true, true]);
      if (SAME.has(text)) continue;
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
    check('rivals', [CALM_TEXT, ...[PARTNER, ...RIVALS].map((r) => r.why)]);
  });
  it('passers-by who have to do with the player', () => { check('passers', ['Auftraggeber', ...ASKS, ...THANKS, ...POLL_TEXTS, ...LIKED, ...DISLIKED, ...QUIPS, ...TAKES, ...OFFERS, ...LEFT, ...WARNS, ...MISSED, ...NO_ROOM, ALARM_TEXT, ...NICKS.m, ...NICKS.f, 'Zufällig vorbeigekommen', 'Herausforderer', 'Angreifer', 'Maskierter', 'Die Maske fällt!', 'Dringlichkeitsantrag!']); });
  it('the robots that help, those that work, and the secret files', () => { check('guide', [...HELP, ...WORKER_TEXTS, ...DRONE_TEXTS, ...FILES.flatMap((f) => [f.title, f.text])]); });
  it('films and famous places of Berlin', () => {
    check('film', [ARRIVAL, FINALE, ...Object.values(SIGHTS).map((s) => s.scene), ...RIVALS.map((r) => meeting(r.id)), ...RINGS.flatMap((a) => [arenaFilm(a.id), triumph(a.id, 'champion'), triumph(a.id, 'owner')])].flatMap((s) => s.text));
    check('result', Object.values(RESULTS).flatMap((r) => [r.won, r.lost]));
    check('board', BOARDS.flatMap((b) => [b.title, b.text])); check('station', STATIONS.map((s) => s.text)); check('written below', [...WRITTEN]); check('food', [...Object.values(DISHES), ...Object.values(TASTES).flat()]);
    check('wear', [...EMOTES.map((e) => e.name), ...Object.values(EXTRAS).map((e) => e.name), ...Object.values(TITLES)]);
    check('job', [...Object.values(JOBS).flatMap((j) => [j.name, j.say, j.done ?? j.say]), ...WISHES.flatMap((w) => [w.say, w.ask]), ...Object.values(RIDDLES), ...[5, 10, 40, 90].map(heat)]);
    check('roof', [ROOF_TEXT, ...ROOFS.flatMap((r) => [r.title, r.line])]);
    check('tale', [TALE, LUNCH, ...Object.values(TALKERS), ...SMALL_TALK, ...CRIES, ...STAMPS, ...END.map((l) => l.text), ...CLUES.flatMap((c) => [c.act, c.title, c.text]), ...CHAPTERS.flatMap((c) => [c.name, c.goal, c.place, c.tip, ...c.talk.map((l) => l.text)]), ...[MEET, BURSTS, LIGHT].flatMap((s) => s.text), 'Komm mit!', 'Geh ruhig nach Hause', 'Bis später', 'Weitergehen', 'Los geht’s', 'Weiter']);
    check('tale says', [...readFileSync('src/world/view/Tale.ts', 'utf8').matchAll(/say\('(?:lantern|fuse)', '([^']+)'|title: '([^']+)'/g)].map((m) => m[1] ?? m[2]));
    check('fest', Object.values(FEST_TEXTS).flatMap((f) => Object.values(f)));
    check('door', [...SIDES, ...AREAS]);
    check('posters', [SMALL, NOTHING_LEFT, ...PROMISERS.flatMap((o) => [o.name, ...o.says])]);
    check('count', [...QUARTERS.flatMap((q) => [q.short, q.name, q.hue]), ...LINES, ...Object.values(COUNT_TEXTS)]);
    check('news', [...Object.values(STORIES).flat(2), ...newsFilm({ up: 12, ahead: 24, high: 12 }).text, 'EILMELDUNG', 'Eilmeldung', 'Jetzt senden', 'Mit Film']);
    check('vote', [...GATES, ...GATES.map((g) => g.toUpperCase()), ...VOTED, ...LAWS.flatMap((l) => [l.name, l.ask, l.holds]), ...VOTE.text, 'Jetzt durch eine Tür!', 'Hol Dir eine Meinung in der Lobby!', 'Gilt für alle', 'Gilt zur Hälfte', 'Angenommen!', 'Abgelehnt!', 'Zur Hälfte angenommen!', 'Alles bleibt, wie es ist.', 'Nicht beschlussfähig', 'Vertagt auf unbestimmte Zeit, also auf Dienstag.', '{n} Stimme', '{n} Stimmen']);
    check('deal', [...DEAL.text, ...MOODS, ...TALKS.map((c) => c.name), ...WHO.flatMap((w) => [w.name, w.short, ...w.glad, ...w.cross]), 'WILL MEHR', 'WILL WENIGER', 'WILL SPÄTER', ...['DealShow', 'DealLook'].flatMap((f) => [...readFileSync(`src/world/view/${f}.ts`, 'utf8').matchAll(/tr\('([^']+)'/g)].map((m) => m[1]))]);
    check('speech', [GAP, RIVAL, ...SPOKEN, ...FILLERS, ...VERDICTS.map(([, s]) => s), ...QUESTIONS.flatMap((a) => [a.ask, ...a.parts, ...a.facts]), ...[...readFileSync('src/world/view/SpeechShow.ts', 'utf8').matchAll(/tr\('([^']+)'/g)].map((m) => m[1]), 'Perfekt leer!', 'Schön vage', 'Äh …', 'Elegant umgangen', 'Das war konkret!', 'Duell gewonnen', 'Duell verloren']);
    check('hours', [...Object.values(ON_DESK), ...ASKED.flatMap((w) => w.say), ...GLAD, ...WRONG, ...HEARD, ...SENT, ...BACK, ...MOSTLY.map(([, s]) => s), ...[...readFileSync('src/world/view/HoursShow.ts', 'utf8').matchAll(/tr\('([^']+)'/g)].map((m) => m[1])]);
    check('office', [...OFFICES.flatMap((o) => [o.task, o.says]), 'bekommst Du ab sofort das Amt', 'hast Du noch gar kein Amt:', 'Ohne Stempel ungültig. Mit Stempel auch nicht einfacher.', 'Hier ist Platz für einen Stempel.', ...['OfficeShow', 'OfficeLook'].flatMap((f) => [...readFileSync(`src/world/view/${f}.ts`, 'utf8').matchAll(/tr\('([^']+)'/g)].map((m) => m[1]))].filter(Boolean));
    check('hole', [...HOLE.text, ...[...readFileSync('src/world/view/HoleShow.ts', 'utf8').matchAll(/tr\('([^']+)'/g), ...readFileSync('src/world/view/HoleLook.ts', 'utf8').matchAll(/tr\('([^']+)'/g)].map((m) => m[1]), 'Wirf das Gold ins Loch!', 'Heb einen Goldbarren auf!', 'Eingespart! Bitte Abstand halten.']);
    check('rocket', [...LAUNCHING.text, ...ARRIVING.text, ROCKET_MARK.title, ROCKET_MARK.text, ...Object.values(ENDS), ...['screens/FlightScreen.tsx', 'components/world-guide/RocketBoard.tsx'].flatMap((f) => [...readFileSync(`src/${f}`, 'utf8').matchAll(/'([A-ZÄÖÜ][^'\n]*[ a-zäöüß][^'\n]*)'/g)].map((m) => m[1]).filter((s) => !/^(Key|Content)/.test(s)))]);
    check('news', NEWS.flatMap((n) => [n.title, ...n.points, ...n.places.flatMap((p) => [p.title, p.text])]));
  });
  it('what is painted or called out in the stories of the city', () => {
    for (const f of ['Tale', 'TaleShapes', 'EggShapes', 'FileRain']) check(f, [...readFileSync(`src/world/view/${f}.ts`, 'utf8').matchAll(/'(?!LOW'|YXZ')([A-ZÄÖÜ][A-ZÄÖÜa-zäöüß]{2,}[^'\n]*)'/g)].map((m) => m[1]));
  });
  it('everything the interface says', () => {
    const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
    for (const f of files) check(f, [...readFileSync(`src/${f}`, 'utf8').matchAll(/\btr?\(\s*'((?:[^'\\]|\\.)+)'/g)].map((m) => m[1].replace(/\\'/g, "'")));
  });
});
