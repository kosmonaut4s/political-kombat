import type { CharacterConfig, Outfit } from './types';
import { answer, boost, drop, ender, heal, rising, rush, shot, slam, spin, stance, stomp, swing, vanish } from './specials';

const suit = (id: string, name: string, jacket: string, trousers: string, shirt: string, tie: string | null, shoes = '#16110f'): Outfit => ({ id, name, jacket, trousers, shirt, tie, shoes });
/** the colours the figure was modelled with */
const native = (o: Outfit): Outfit => ({ ...o, native: true });
const model = (id: string) => `assets/characters/${id}.glb`;

/**
 * Fictional, satirical game characters. Stats are pure gameplay values: every fighter gets exactly
 * STAT_BUDGET points (checked by a unit test), nobody is rated politically.
 */
export const STAT_BUDGET = 46;

export const ROSTER: CharacterConfig[] = [
  {
    id: 'merkel', name: 'Angela Merkel', shortName: 'Merkel', alias: 'Die Altkanzlerin', tagline: 'Ruhig. Abwartend. Alternativlos.', style: 'Konter',
    description: 'Wartet, bis alle anderen ihre Energie verbraucht haben, und gewinnt dann im Nachgang.',
    accent: '#3f82ff', accent2: '#0c2f8a', model: model('merkel'), voice: 215,
    look: { iris: '#5d7c93', second: 'trousers', lashes: 1.1 },
    outfits: [native(suit('blau', 'Blauer Blazer', '#1f3f8f', '#17171b', '#0c0c10', null)), suit('rot', 'Roter Blazer', '#a81f2b', '#17171b', '#0c0c10', null), suit('gruen', 'Grüner Blazer', '#1f7a55', '#1a1a1e', '#0c0c10', null), suit('gold', 'Gipfel-Gold', '#c79a2c', '#1a1a1e', '#0c0c10', null)],
    stats: { health: 7, speed: 4, attackSpeed: 5, defense: 8, strength: 6, combo: 4, energy: 6, recovery: 6 },
    specials: [
      shot({ slot: 0, name: 'Alternativlos', info: 'Projektil: Energie-Raute', cost: 24, fx: 'energy', look: 'raute', prop: 'raute', dmg: 76, speed: 0.082, w: 0.6, h: 0.8, anim: 'raute' }),
      rush({ slot: 1, name: 'Große Koalition', info: 'Mehrfachtreffer mit Schattenpartnern', cost: 28, fx: 'shock', look: 'koalition', dmg: 123, hits: 3, anim: 'coalition' }),
      stance({ slot: 2, name: 'Der ruhige Konter', info: 'Fängt Schläge ab', cost: 18, fx: 'energy', look: 'riposte', into: answer('Der ruhige Konter', 149, 'energy', 'riposte') }),
    ],
    answer: answer('Der ruhige Konter', 149, 'energy', 'riposte'),
    combos: [
      { id: 'm1', name: 'Richtlinienkompetenz', seq: ['LP', 'LP', 'HP'], ender: ender('m1', 'Richtlinienkompetenz', 'palm', { dmg: 95, fx: 'energy', look: 'zap' }) },
      { id: 'm2', name: 'Sitzungsmarathon', seq: ['LP', 'LK', 'HP'], ender: ender('m2', 'Sitzungsmarathon', 'uppercut', { dmg: 99, launch: 0.165, look: 'zap' }) },
      { id: 'm3', name: 'Kleine Schritte', seq: ['dLP', 'dLK', 'dHP'] },
    ],
    finishers: [
      { id: 'macht', name: 'Merkel-Macht', kind: 'blast', color: '#4f8dff', look: 'urknall' },
      { id: 'konter', name: 'Endgültiger Kanzler-Konter', kind: 'launch', color: '#ff6a2a', look: 'phoenix' },
      { id: 'euro', name: 'Euro-Exit', kind: 'drop', prop: 'coin', color: '#ffcf4a', look: 'gold' },
    ],
    stance: 'palm', temper: 'calm', intro: 'raute', victory: 'raute', defeat: 'kneel',
  },
  {
    id: 'scholz', name: 'Olaf Scholz', shortName: 'Scholz', alias: 'Der Schweiger', tagline: 'Leise. Trocken. Unerschütterlich.', style: 'Konter',
    description: 'Sagt wenig, blockt viel. Wer ihn angreift, merkt es meist erst hinterher.',
    accent: '#ef3340', accent2: '#5b0c12', model: model('scholz'), voice: 108,
    look: { iris: '#5b4029', second: 'tie' },
    outfits: [native(suit('schwarz', 'Schwarzer Anzug', '#1c1c21', '#1a1a1f', '#f1f1ee', '#a3121e')), suit('grau', 'Hamburger Grau', '#4a4d55', '#4a4d55', '#eef1f5', '#22304a'), suit('rot', 'Roter Anzug', '#6e1620', '#6e1620', '#f1f1ee', '#17171b')],
    stats: { health: 7, speed: 4, attackSpeed: 4, defense: 9, strength: 6, combo: 4, energy: 6, recovery: 6 },
    specials: [
      vanish({ slot: 0, name: 'Erinnerungslücke', info: 'Verschwindet, schlägt von hinten zu, kostet den Gegner Energie', cost: 26, fx: 'shock', look: 'luecke', dmg: 96, drain: 25 }),
      stance({ slot: 1, name: 'Der stille Konter', info: 'Fängt Schläge ab', cost: 18, fx: 'shock', look: 'still', into: answer('Der stille Konter', 161, 'shock', 'still') }),
      rush({ slot: 2, name: 'Kanzlerblock', info: 'Gepanzerter Schulterstoß', cost: 24, fx: 'metal', dmg: 108, armor: true, anim: 'shoulder', speed: 0.1, look: 'block' }),
    ],
    answer: answer('Der stille Konter', 161, 'shock', 'still'),
    combos: [
      { id: 's1', name: 'Respekt-Rente', seq: ['LP', 'LP', 'HP'], ender: ender('s1', 'Respekt-Rente', 'hook', { dmg: 94, look: 'wumms' }) },
      { id: 's2', name: 'Doppel-Wumms', seq: ['HP', 'HP'], ender: ender('s2', 'Doppel-Wumms', 'palm', { dmg: 100, fx: 'shock', look: 'wumms' }) },
      { id: 's3', name: 'Stille Post', seq: ['LK', 'LP', 'HK'] },
    ],
    finishers: [
      { id: 'schock', name: 'Scholz-Schock', kind: 'blast', color: '#ff2e3a', look: 'schock' },
      { id: 'ampel', name: 'Ampel-Aus', kind: 'drop', prop: 'trafficlight', color: '#ffb52e', look: 'ampel' },
    ],
    stance: 'guard', temper: 'calm', intro: 'adjust', victory: 'robot', defeat: 'kneel',
  },
  {
    id: 'merz', name: 'Friedrich Merz', shortName: 'Merz', alias: 'Der Sauerländer', tagline: 'Groß. Direkt. Ungeduldig.', style: 'Kraft',
    description: 'Lange Reichweite, harte Treffer und ein Zeigefinger, der auch aus der dritten Reihe wirkt.',
    accent: '#3a8dff', accent2: '#0b2a5c', model: model('merz'), voice: 112,
    look: { iris: '#6c8496', second: 'tie' },
    outfits: [native(suit('navy', 'Navy-Anzug', '#1b2240', '#181e38', '#f4f5f8', '#46608c')), suit('grau', 'Kanzleigrau', '#4b4f59', '#4b4f59', '#f2f4f8', '#1f3d73'), suit('schwarz', 'Abendtermin', '#121216', '#121216', '#f7f7f7', '#c79a2c')],
    stats: { health: 6, speed: 6, attackSpeed: 4, defense: 5, strength: 9, combo: 5, energy: 5, recovery: 6 },
    specials: [
      shot({ slot: 0, name: 'Kanzleransage', info: 'Schallwelle auf ganzer Bildschirmbreite', cost: 22, fx: 'shock', look: 'ansage', prop: 'soundwave', dmg: 77, speed: 0.105, w: 0.45, h: 1.0, y: 1.25, anim: 'point' }),
      vanish({ slot: 1, name: 'Richtungswechsel', info: 'Wechselt blitzschnell die Seite', cost: 24, fx: 'heavy', look: 'wechsel', dmg: 99, behind: 0.95 }),
      slam({ slot: 2, name: 'Wirtschaftshammer', info: 'Schwerer Überkopfschlag', cost: 32, fx: 'metal', prop: 'hammer', dmg: 157, look: 'rock' }),
    ],
    combos: [
      { id: 'z1', name: 'Bierdeckel-Reform', seq: ['LP', 'LP', 'HP'], ender: ender('z1', 'Bierdeckel-Reform', 'hook', { dmg: 96, look: 'splitter' }) },
      { id: 'z2', name: 'Klare Kante', seq: ['LK', 'HK'], ender: ender('z2', 'Klare Kante', 'roundhouse', { dmg: 106, look: 'splitter' }) },
      { id: 'z3', name: 'Steile Thesen', seq: ['dLP', 'dHP'] },
    ],
    finishers: [
      { id: 'macht', name: 'Merz-Macht', kind: 'blast', color: '#3a8dff', look: 'lichtschlag' },
      { id: 'fels', name: 'Schwarzfels-Schlag', kind: 'smash', prop: 'rock', color: '#7f8ea8', look: 'rock' },
    ],
    stance: 'palm', temper: 'steady', intro: 'point', victory: 'strong', defeat: 'kneel',
  },
  {
    id: 'habeck', name: 'Robert Habeck', shortName: 'Habeck', alias: 'Der Küstenphilosoph', tagline: 'Energie. Wandel. Kampfgeist.', style: 'Distanz',
    description: 'Hält mit Wind und Energie auf Abstand und erklärt dabei ausführlich, warum.',
    accent: '#7ddc1f', accent2: '#1f4d0a', model: model('habeck'), voice: 118,
    look: { iris: '#5f8291', second: 'tie' },
    outfits: [native(suit('nacht', 'Nachtanzug', '#20212b', '#1e1f28', '#191c2a', '#3f8f2c')), suit('oliv', 'Olivgrün', '#3b4230', '#3b4230', '#191c2a', '#b08d3c'), suit('kueste', 'Küstentag', '#566878', '#566878', '#191c2a', '#d8dde0')],
    stats: { health: 5, speed: 6, attackSpeed: 6, defense: 4, strength: 7, combo: 6, energy: 8, recovery: 4 },
    specials: [
      shot({ slot: 0, name: 'Energiewende', info: 'Projektil: trifft zweimal', cost: 20, fx: 'wind', prop: 'spiral', dmg: 62, speed: 0.07, hits: 2, w: 0.65, h: 0.65, look: 'spiral' }),
      rising({ slot: 1, name: 'Windstoß', info: 'Aufwärtsschlag', cost: 24, fx: 'wind', look: 'windstoss', dmg: 145, prop: 'turbine' }),
      slam({ slot: 2, name: 'Heizhammer', info: 'Power-Move mit Panzerung', cost: 32, fx: 'fire', look: 'heiz', prop: 'hammer', dmg: 175 }),
    ],
    combos: [
      { id: 'h1', name: 'Wärmestrom', seq: ['LP', 'LP', 'LK', 'HK'] },
      { id: 'h2', name: 'Küstenwind', seq: ['LP', 'LK', 'HP'], ender: ender('h2', 'Küstenwind', 'uppercut', { dmg: 97, launch: 0.17, fx: 'wind', look: 'boe' }) },
      { id: 'h3', name: 'Fördermittel', seq: ['LK', 'LK', 'HP'] },
    ],
    finishers: [
      { id: 'klima', name: 'Klima-Kollaps', kind: 'whirl', prop: 'turbine', color: '#ff7a1f', look: 'klima' },
      { id: 'pumpe', name: 'Wärmepumpen-Regen', kind: 'drop', prop: 'heatpump', color: '#7ddc1f', look: 'pumpe' },
    ],
    stance: 'palm', temper: 'restless', intro: 'sleeves', victory: 'cheer', defeat: 'kneel',
  },
  {
    id: 'soeder', name: 'Markus Söder', shortName: 'Söder', alias: 'Der Landesvater', tagline: 'Stark. Bayerisch. Unbeugsam.', style: 'Kraft',
    description: 'Steckt ein, teilt aus und bestellt zwischendurch nach.',
    accent: '#38a9ff', accent2: '#0d3a73', model: model('soeder'), voice: 98,
    look: { iris: '#5a4130', second: 'tie' },
    outfits: [native(suit('navy', 'Freistaat-Navy', '#1a2347', '#18203f', '#f3f6fa', '#4aa8ee')), suit('janker', 'Dunkler Janker', '#2f3338', '#2f3338', '#f4f4f0', '#8a1f2b'), suit('loden', 'Lodengrün', '#37452f', '#37452f', '#f3efe2', '#5a2a22')],
    stats: { health: 8, speed: 4, attackSpeed: 4, defense: 6, strength: 9, combo: 4, energy: 6, recovery: 5 },
    specials: [
      heal({ slot: 0, name: 'Bier-Boost', info: 'Heilung, unterbrechbar', cost: 32, fx: 'energy', look: 'bier', hp: 190, prop: 'mug' }),
      swing({ slot: 1, name: 'Brezn-Schlag', info: 'Gepanzerter Schwung mit Riesenbrezel', cost: 24, fx: 'heavy', look: 'brezn', prop: 'pretzel', dmg: 120, armor: true }),
      boost({ slot: 2, name: 'Freistaat-Defensive', info: '6 Sekunden fast halber Schaden', cost: 26, fx: 'energy', look: 'freistaat', stat: 'defense', seconds: 6, prop: 'shield' }),
    ],
    combos: [
      { id: 'o1', name: 'Mia san mia', seq: ['LP', 'LP', 'HP'], ender: ender('o1', 'Mia san mia', 'hook', { dmg: 78, look: 'watschn' }) },
      { id: 'o2', name: 'Watschnbaum', seq: ['HP', 'LP', 'HP'], ender: ender('o2', 'Watschnbaum', 'palm', { dmg: 75, look: 'watschn' }) },
      { id: 'o3', name: 'Föhn', seq: ['LK', 'dHP'] },
    ],
    finishers: [
      { id: 'ultimatum', name: 'Bayern-Ultimatum', kind: 'drop', prop: 'mug', color: '#ffb52e', look: 'bier' },
      { id: 'donner', name: 'Weiß-blauer Donner', kind: 'blast', color: '#63bcff', look: 'donner' },
    ],
    stance: 'palm', temper: 'restless', intro: 'strong', victory: 'chicken', defeat: 'kneel',
  },
  {
    id: 'weidel', name: 'Alice Weidel', shortName: 'Weidel', alias: 'Die Ökonomin', tagline: 'Kühl. Scharf. Kompromisslos.', style: 'Druck',
    description: 'Setzt früh unter Druck und lässt ungern los. Schwach, sobald man ihren Rhythmus bricht.',
    accent: '#2fa3ff', accent2: '#0b2b57', model: model('weidel'), voice: 205,
    look: { iris: '#6d8ea3', second: 'trousers', lashes: 1.25 },
    outfits: [native(suit('navy', 'Navy-Hosenanzug', '#1d2138', '#1b1e33', '#f6f7fa', null)), suit('weiss', 'Weißer Blazer', '#dcdad4', '#23232a', '#f6f7fa', null), suit('grau', 'Graphit', '#3f434c', '#393d45', '#f6f7fa', null)],
    stats: { health: 6, speed: 6, attackSpeed: 6, defense: 5, strength: 7, combo: 6, energy: 5, recovery: 5 },
    specials: [
      rush({ slot: 0, name: 'Freiheitsschlag', info: 'Power-Angriff', cost: 24, fx: 'energy', look: 'freiheit', dmg: 136, launch: 0.12, anim: 'lunge', speed: 0.125 }),
      shot({ slot: 1, name: 'EU-Exit', info: 'Spezialangriff: Sternenkreis', cost: 22, fx: 'energy', look: 'sterne', prop: 'stars', dmg: 95, speed: 0.09, w: 0.7, h: 0.7, anim: 'cast' }),
      boost({ slot: 2, name: 'Marktwirtschaft', info: '6 Sekunden mehr Schaden', cost: 24, fx: 'energy', look: 'markt', stat: 'attack', seconds: 6, prop: 'chart' }),
    ],
    combos: [
      { id: 'w1', name: 'Kaltes Kalkül', seq: ['LP', 'LP', 'HK'], ender: ender('w1', 'Kaltes Kalkül', 'roundhouse', { dmg: 98, look: 'kalkuel' }) },
      { id: 'w2', name: 'Zwischenfrage', seq: ['LK', 'LP', 'HP'] },
      { id: 'w3', name: 'Abkanzeln', seq: ['dLK', 'dHP'] },
    ],
    finishers: [
      { id: 'grenzenlos', name: 'Grenzenlos', kind: 'launch', color: '#2f7bff', look: 'licht' },
      { id: 'kurssturz', name: 'Kurssturz', kind: 'drop', prop: 'chart', color: '#ff4a4a', look: 'kurs' },
    ],
    stance: 'palm', temper: 'steady', intro: 'fold', victory: 'hips', defeat: 'kneel',
  },
  {
    id: 'baerbock', name: 'Annalena Baerbock', shortName: 'Baerbock', alias: 'Die Weltreisende', tagline: 'Schnell. Sprunghaft. Unterwegs.', style: 'Tempo',
    description: 'Ständig in Bewegung, gern auch einmal komplett um die eigene Achse.',
    accent: '#22c58b', accent2: '#0b4a3a', model: model('baerbock'), voice: 222,
    look: { skin: 'middleage_caucasian_female', skinTint: '#ffe2d2', eyes: 'brownlight', brows: 'eyebrow001', browColor: '#5a4030', hair: 'long01', hairColor: '#7b5638' },
    outfits: [suit('smaragd', 'Smaragd', '#12664e', '#17191c', '#f2efe8', null), suit('rot', 'Signalrot', '#b3262e', '#1a1a1e', '#101014', null), suit('creme', 'Dienstreise', '#cfc0a4', '#2a2622', '#f7f4ee', null)],
    stats: { health: 5, speed: 8, attackSpeed: 7, defense: 4, strength: 5, combo: 8, energy: 5, recovery: 4 },
    specials: [
      shot({ slot: 0, name: 'Diplomatenpass', info: 'Schnelles Projektil', cost: 16, fx: 'light', look: 'pass', prop: 'passport', dmg: 93, speed: 0.125, w: 0.4, h: 0.3, y: 1.3, anim: 'toss', startup: 12 }),
      spin({ slot: 1, name: '360-Grad-Wende', info: 'Dreht sich dreifach durch', cost: 22, fx: 'wind', look: 'wende', dmg: 153 }),
      stomp({ slot: 2, name: 'Trampolin', info: 'Landet von oben, trifft auch Geduckte', cost: 18, fx: 'heavy', look: 'trampolin', dmg: 98 }),
    ],
    combos: [
      { id: 'b1x', name: 'Pendeldiplomatie', seq: ['LP', 'LP', 'LK', 'HK'], ender: ender('b1x', 'Pendeldiplomatie', 'roundhouse', { dmg: 102, fx: 'wind', look: 'pendel' }) },
      { id: 'b2x', name: 'Völkerverständigung', seq: ['LK', 'LK', 'HK'], ender: ender('b2x', 'Völkerverständigung', 'roundhouse', { dmg: 91, launch: 0.12, look: 'pendel' }) },
      { id: 'b3x', name: 'Bodenhaftung', seq: ['dLK', 'dLK', 'dHK'] },
    ],
    finishers: [
      { id: 'dreh', name: '360-Grad-Finale', kind: 'whirl', prop: 'passport', color: '#35e0a4', look: 'wende' },
      { id: 'eiszeit', name: 'Diplomatische Eiszeit', kind: 'blast', color: '#9fe6ff', look: 'eis' },
    ],
    stance: 'loose', temper: 'springy', intro: 'arms', victory: 'cheer', defeat: 'kneel',
  },
  {
    id: 'lindner', name: 'Christian Lindner', shortName: 'Lindner', alias: 'Der Selbstoptimierer', tagline: 'Schnell. Schlank. Schuldenfrei.', style: 'Tempo',
    description: 'Extrem schnelle Serien, wenig Rücklagen. Lieber nicht kämpfen als falsch kämpfen.',
    accent: '#ffd400', accent2: '#7a5a00', model: model('lindner'), voice: 128,
    look: { skin: 'young_caucasian_male', skinTint: '#ffe0cc', eyes: 'lightblue', brows: 'eyebrow003', browColor: '#6b5038', hair: 'short04', stubble: '#93775a', hairColor: '#8a6a48' },
    outfits: [suit('blau', 'Business-Blau', '#24365c', '#20304f', '#f5f7fa', null), suit('schwarz', 'Schwarz-Gelb', '#141418', '#121215', '#f5f5f5', '#e8bf00'), suit('hell', 'Sommerfest', '#a9a69c', '#8f8c83', '#ffffff', null)],
    stats: { health: 5, speed: 8, attackSpeed: 8, defense: 4, strength: 5, combo: 8, energy: 4, recovery: 4 },
    specials: [
      shot({ slot: 0, name: 'Schuldenbremse', info: 'Rutscht flach über den Boden, muss tief geblockt werden', cost: 18, fx: 'metal', look: 'bremse', prop: 'brake', dmg: 99, speed: 0.095, y: 0.35, w: 0.6, h: 0.6, level: 'low', launch: 0.07, anim: 'lowcast' }),
      rush({ slot: 1, name: 'Überholspur', info: 'Sprint mit Mehrfachtreffern', cost: 24, fx: 'wind', look: 'spur', dmg: 169, hits: 3, anim: 'rush', speed: 0.135 }),
      vanish({ slot: 2, name: 'Koalitionsflucht', info: 'Steigt aus und hinter dem Gegner wieder ein', cost: 24, fx: 'shock', look: 'flucht', dmg: 122 }),
    ],
    combos: [
      { id: 'l1', name: 'Digital First', seq: ['LP', 'LP', 'LP', 'HP'], ender: ender('l1', 'Digital First', 'hook', { dmg: 122, fx: 'metal', look: 'digital' }) },
      { id: 'l2', name: 'Aktienrente', seq: ['LP', 'LK', 'LP', 'HK'] },
      { id: 'l3', name: 'Steuersenkung', seq: ['dLP', 'dLP', 'dHP'] },
    ],
    finishers: [
      { id: 'null', name: 'Schwarze Null', kind: 'drop', prop: 'zero', color: '#ffd400', look: 'nullnummer' },
      { id: 'brems', name: 'Vollbremsung', kind: 'launch', color: '#ffe45c', look: 'spur' },
    ],
    stance: 'guard', temper: 'springy', intro: 'adjust', victory: 'chest', defeat: 'kneel',
  },
  {
    id: 'pistorius', name: 'Boris Pistorius', shortName: 'Pistorius', alias: 'Der Verteidiger', tagline: 'Klar. Kantig. Einsatzbereit.', style: 'Allrounder',
    description: 'Solide in jeder Lage. Marschiert geradeaus, bis jemand im Weg steht.',
    accent: '#c2a35a', accent2: '#3b3a22', model: model('pistorius'), voice: 95,
    look: { skin: 'old_caucasian_male', skinTint: '#ffdcc8', eyes: 'deepblue', brows: 'eyebrow002', browColor: '#6b625a', hair: null, crop: true, hairColor: '#a5a09a' },
    outfits: [suit('anthrazit', 'Anthrazit', '#2d3036', '#292c32', '#dfe7f0', '#3b4a35'), suit('feld', 'Feldgrau', '#4a4f3c', '#41463a', '#d9d8c8', '#2b2e24'), suit('blau', 'Dienstblau', '#22304a', '#1e2a42', '#f0f3f7', '#8d1f2a')],
    stats: { health: 8, speed: 5, attackSpeed: 5, defense: 7, strength: 8, combo: 4, energy: 4, recovery: 5 },
    specials: [
      rush({ slot: 0, name: 'Marschbefehl', info: 'Gepanzerter Vorstoß', cost: 26, fx: 'heavy', look: 'marsch', dmg: 86, armor: true, anim: 'shoulder' }),
      shot({ slot: 1, name: 'Dienstappell', info: 'Druckwelle auf Kopfhöhe', cost: 22, fx: 'shock', look: 'appell', prop: 'soundwave', dmg: 67, speed: 0.09, w: 0.45, h: 0.95, y: 1.25, anim: 'shout' }),
      drop({ slot: 2, name: 'Sondervermögen', info: 'Schwere Lieferung von oben', cost: 34, fx: 'metal', look: 'lieferung', prop: 'crate', dmg: 113 }),
    ],
    combos: [
      { id: 'p1', name: 'Grundausbildung', seq: ['LP', 'LP', 'HP'], ender: ender('p1', 'Grundausbildung', 'elbow', { dmg: 86, look: 'drill' }) },
      { id: 'p2', name: 'Formaldienst', seq: ['LK', 'HP'], ender: ender('p2', 'Formaldienst', 'uppercut', { dmg: 84, launch: 0.165, look: 'drill' }) },
      { id: 'p3', name: 'Wachablösung', seq: ['HP', 'HK'] },
    ],
    finishers: [
      { id: 'zeiten', name: 'Zeitenwende', kind: 'blast', color: '#ffb35a', look: 'zeiten' },
      { id: 'liefer', name: 'Sonderzustellung', kind: 'drop', prop: 'crate', color: '#c2a35a', look: 'lieferung' },
    ],
    stance: 'guard', temper: 'steady', intro: 'salute', victory: 'salute', defeat: 'kneel',
  },
  {
    id: 'wagenknecht', name: 'Sahra Wagenknecht', shortName: 'Wagenknecht', alias: 'Die Dissidentin', tagline: 'Kontrolliert. Pointiert. Dagegen.', style: 'Technik',
    description: 'Hält mühelos die Distanz und gründet im Notfall einfach eine zweite Kämpferin.',
    accent: '#ff7a1a', accent2: '#5e1b2d', model: model('wagenknecht'), voice: 210,
    look: { skin: 'young_caucasian_female', skinTint: '#ffe6da', eyes: 'brown', brows: 'eyebrow012', browColor: '#2a1b14', hair: 'ponytail01', hairColor: '#33211a', bun: true, necklace: '#c9a45a' },
    outfits: [suit('bordeaux', 'Bordeaux', '#7a1430', '#17151a', '#17151a', null), suit('weiss', 'Studioweiß', '#e4e0d8', '#1a1a1e', '#e4e0d8', null), suit('petrol', 'Petrol', '#0f5060', '#15181c', '#101418', null)],
    stats: { health: 5, speed: 6, attackSpeed: 6, defense: 5, strength: 5, combo: 7, energy: 8, recovery: 4 },
    specials: [
      shot({ slot: 0, name: 'Talkshow-Monolog', info: 'Langsames Projektil, trifft dreimal', cost: 22, fx: 'fire', look: 'monolog', prop: 'speech', dmg: 35, speed: 0.05, hits: 3, w: 0.8, h: 0.7, y: 1.3, life: 150 }),
      rush({ slot: 1, name: 'Neugründung', info: 'Abspaltung greift gemeinsam an', cost: 28, fx: 'fire', look: 'abspaltung', dmg: 125, hits: 3, anim: 'coalition' }),
      stance({ slot: 2, name: 'Widerspruch', info: 'Fängt Schläge ab', cost: 18, fx: 'fire', look: 'widerspruch', into: answer('Widerspruch', 141, 'fire', 'widerspruch') }),
    ],
    answer: answer('Widerspruch', 141, 'fire', 'widerspruch'),
    combos: [
      { id: 'g1', name: 'Zuspitzung', seq: ['LP', 'LP', 'HK'], ender: ender('g1', 'Zuspitzung', 'roundhouse', { dmg: 91, look: 'zunder' }) },
      { id: 'g2', name: 'Nachfrage', seq: ['LK', 'LP', 'HP'], ender: ender('g2', 'Nachfrage', 'palm', { dmg: 87, look: 'zunder' }) },
      { id: 'g3', name: 'Fußnote', seq: ['dLP', 'dLK', 'dHK'] },
    ],
    finishers: [
      { id: 'bruch', name: 'Bündnisbruch', kind: 'blast', color: '#ff7a1a', look: 'bruch' },
      { id: 'abmod', name: 'Abmoderiert', kind: 'trapdoor', color: '#ff4d4d', look: 'monolog' },
    ],
    stance: 'loose', temper: 'calm', intro: 'fold', victory: 'fold', defeat: 'kneel',
  },
  {
    id: 'gysi', name: 'Gregor Gysi', shortName: 'Gysi', alias: 'Der Anwalt', tagline: 'Klein. Schnell. Schlagfertig.', style: 'Technik',
    description: 'Kurze Reichweite, blitzschnelle Antworten. Das letzte Wort gehört ihm, notfalls auch danach.',
    accent: '#ff3d6e', accent2: '#5a0f2a', model: model('gysi'), voice: 135,
    look: { skin: 'old_caucasian_male', skinTint: '#ffe4d6', eyes: 'brown', brows: 'eyebrow010', browColor: '#8b857e', hair: null, crop: true, hairColor: '#b5b0a8', glasses: { texture: 'spamrakuen_sagerfrogs_glasses_04', color: '#6a5a48' } },
    outfits: [suit('braun', 'Kanzleibraun', '#4a3a30', '#3a2f28', '#eef0ee', '#8a1c2c'), suit('grau', 'Plenargrau', '#5a5d63', '#4d5056', '#f0f0ee', '#2a3b52'), suit('schwarz', 'Abendprogramm', '#17171b', '#141417', '#101014', '#c22045')],
    stats: { health: 4, speed: 6, attackSpeed: 8, defense: 6, strength: 4, combo: 8, energy: 6, recovery: 4 },
    specials: [
      shot({ slot: 0, name: 'Pointe', info: 'Sehr schnelles Projektil', cost: 18, fx: 'light', look: 'pointe', prop: 'speech', dmg: 97, speed: 0.13, w: 0.5, h: 0.45, y: 1.2, anim: 'toss', startup: 11 }),
      rising({ slot: 1, name: 'Zwischenruf', info: 'Unverwundbarer Aufwärtsschlag', cost: 24, fx: 'shock', look: 'zwischenruf', dmg: 155 }),
      drop({ slot: 2, name: 'Aktenlage', info: 'Ein Berg Akten fällt von oben', cost: 28, fx: 'heavy', look: 'akten', prop: 'files', dmg: 162 }),
    ],
    combos: [
      { id: 'y1', name: 'Plädoyer', seq: ['LP', 'LP', 'LP', 'HP'] },
      { id: 'y2', name: 'Kreuzverhör', seq: ['LP', 'LK', 'LP', 'HP'], ender: ender('y2', 'Kreuzverhör', 'uppercut', { dmg: 97, launch: 0.165, look: 'kreuz' }) },
      { id: 'y3', name: 'Kleingedrucktes', seq: ['dLP', 'dLK', 'dLK'] },
    ],
    finishers: [
      { id: 'pointe', name: 'Schlusspointe', kind: 'launch', color: '#ff3d6e', look: 'pointe' },
      { id: 'redezeit', name: 'Redezeit abgelaufen', kind: 'trapdoor', color: '#ffb52e', look: 'kreuz' },
    ],
    stance: 'low', temper: 'restless', intro: 'arms', victory: 'laugh', defeat: 'kneel',
  },
  {
    id: 'lauterbach', name: 'Karl Lauterbach', shortName: 'Lauterbach', alias: 'Der Professor', tagline: 'Wach. Belesen. Besorgt.', style: 'Distanz',
    description: 'Wirft mit Studien, bis die Datenlage eindeutig ist. Salzarm, aber energiegeladen.',
    accent: '#5de0e6', accent2: '#0f4a55', model: model('lauterbach'), voice: 140,
    look: { skin: 'middleage_caucasian_male', skinTint: '#ffeade', eyes: 'grey', brows: 'eyebrow006', browColor: '#5c4a3a', hair: 'short03', hairColor: '#6a5544', glasses: { texture: 'spamrakuen_tbm_glasses_frames_01', color: '#22222a' } },
    outfits: [suit('grau', 'Hörsaalgrau', '#4d535e', '#444a54', '#f3f6fa', '#8d2430'), suit('kittel', 'Laborweiß', '#e9ebee', '#3a4250', '#cfe0ea', '#27566a'), suit('blau', 'Talkshow-Blau', '#23355a', '#1f2f50', '#f4f6fa', null)],
    stats: { health: 4, speed: 7, attackSpeed: 6, defense: 5, strength: 5, combo: 6, energy: 9, recovery: 4 },
    specials: [
      shot({ slot: 0, name: 'Studienlage', info: 'Projektil: Aktenstapel im Bogen', cost: 18, fx: 'light', look: 'studien', prop: 'files', dmg: 73, speed: 0.075, vy: 0.055, gravity: 0.0032, w: 0.5, h: 0.5, y: 1.3, anim: 'toss' }),
      shot({ slot: 1, name: 'Nächste Welle', info: 'Bodenwelle, muss tief geblockt werden', cost: 22, fx: 'energy', look: 'welle', prop: 'wave', dmg: 79, speed: 0.08, y: 0.4, w: 0.7, h: 0.8, level: 'low', launch: 0.08, anim: 'lowcast' }),
      drop({ slot: 2, name: 'Salzverbot', info: 'Ein Salzstreuer in Übergröße', cost: 28, fx: 'metal', look: 'salz', prop: 'salt', dmg: 118 }),
    ],
    combos: [
      { id: 'k1', name: 'Peer Review', seq: ['LP', 'LP', 'HP'], ender: ender('k1', 'Peer Review', 'palm', { dmg: 79, fx: 'energy', look: 'labor' }) },
      { id: 'k2', name: 'Doppelblind', seq: ['LK', 'LK', 'HP'] },
      { id: 'k3', name: 'Nachtschicht', seq: ['dLP', 'dHP'], ender: ender('k3', 'Nachtschicht', 'uppercut', { dmg: 86, launch: 0.17, look: 'labor' }) },
    ],
    finishers: [
      { id: 'studien', name: 'Studienberg', kind: 'drop', prop: 'files', color: '#5de0e6', look: 'studien' },
      { id: 'booster', name: 'Booster', kind: 'launch', prop: 'syringe', color: '#7ff5d0', look: 'labor' },
    ],
    stance: 'loose', temper: 'springy', intro: 'adjust', victory: 'explain', defeat: 'kneel',
  },
  // ---------------------------------------------------------------- bosses
  {
    id: 'zelensky', name: 'Wolodymyr Selenskyj', shortName: 'Selenskyj', alias: 'Der Bühnenprofi', tagline: 'Wach. Zäh. Bühnenreif.', style: 'Boss · Tempo', boss: true,
    description: 'Kam von der Fernsehbühne, tanzt durch jede Lücke und steht nach jedem Treffer sofort wieder.',
    accent: '#ffd23c', accent2: '#1d4f9c', model: model('zelensky'), voice: 104,
    look: { iris: '#5d4b33', second: 'trousers' },
    outfits: [native(suit('oliv', 'Olivgrün', '#4d5038', '#5c5540', '#4d5038', null)), suit('schwarz', 'Bühnenschwarz', '#1b1c20', '#26272c', '#1b1c20', null), suit('blau', 'Probenblau', '#27497f', '#2b2d33', '#27497f', null)],
    stats: { health: 6, speed: 7, attackSpeed: 6, defense: 5, strength: 5, combo: 6, energy: 4, recovery: 7 },
    specials: [
      drop({ slot: 0, name: 'Scheinwerfer', info: 'Ein Bühnenscheinwerfer kommt von oben', cost: 30, fx: 'light', look: 'scheinwerfer', prop: 'spotlight', dmg: 106 }),
      spin({ slot: 1, name: 'Tanzturnier', info: 'Dreht sich dreifach durch', cost: 25, fx: 'wind', look: 'tanz', dmg: 142 }),
      shot({ slot: 2, name: 'Mikrofonwurf', info: 'Schnelles Projektil im Bogen', cost: 18, fx: 'shock', look: 'mikro', prop: 'mic', dmg: 79, speed: 0.115, vy: 0.03, gravity: 0.0024, w: 0.45, h: 0.45, y: 1.35, anim: 'toss', startup: 12 }),
    ],
    combos: [
      { id: 'x1', name: 'Dreivierteltakt', seq: ['LP', 'LP', 'LK', 'HK'], ender: ender('x1', 'Dreivierteltakt', 'roundhouse', { dmg: 94, fx: 'wind', look: 'takt' }) },
      { id: 'x2', name: 'Einschaltquote', seq: ['LP', 'LK', 'HP'], ender: ender('x2', 'Einschaltquote', 'uppercut', { dmg: 77, launch: 0.165, look: 'takt' }) },
      { id: 'x3', name: 'Zugabe', seq: ['LK', 'LK', 'HP'] },
    ],
    finishers: [
      { id: 'fluegel', name: 'Konzertflügel', kind: 'drop', prop: 'piano', color: '#ffd23c', look: 'fluegel' },
      { id: 'rampe', name: 'Rampenlicht', kind: 'blast', color: '#5aa2ff', look: 'scheinwerfer' },
    ],
    stance: 'loose', temper: 'springy', intro: 'fistup', victory: 'salsa', defeat: 'kneel',
  },
  {
    id: 'putin', name: 'Wladimir Putin', shortName: 'Putin', alias: 'Der Judoka', tagline: 'Kalt. Geduldig. Auf Abstand.', style: 'Boss · Konter', boss: true,
    description: 'Hält Gäste gern sechs Meter auf Abstand. Wer trotzdem näher kommt, landet auf der Matte.',
    accent: '#c2304a', accent2: '#3a0c18', model: model('putin'), voice: 116,
    look: { iris: '#71899a', second: 'tie' },
    outfits: [native(suit('nacht', 'Nachtblau', '#1a1c26', '#181a23', '#f1f2f4', '#702832')), suit('grau', 'Protokollgrau', '#4c5058', '#4c5058', '#f1f2f4', '#23365c'), suit('weinrot', 'Festsaal', '#4a1620', '#4a1620', '#f1f2f4', '#c79a2c')],
    stats: { health: 6, speed: 5, attackSpeed: 5, defense: 7, strength: 6, combo: 6, energy: 6, recovery: 5 },
    specials: [
      shot({ slot: 0, name: 'Der lange Tisch', info: 'Schiebt den Gegner bis ans andere Ende', cost: 30, fx: 'heavy', look: 'tisch', prop: 'longtable', dmg: 86, speed: 0.085, y: 0.55, w: 1.7, h: 0.75, anim: 'cast', push: 0.24 }),
      shot({ slot: 1, name: 'Schlagschuss', info: 'Flacher Puck, muss tief geblockt werden', cost: 26, fx: 'metal', look: 'puck', prop: 'puck', held: 'stick', dmg: 80, speed: 0.13, y: 0.28, w: 0.4, h: 0.35, level: 'low', launch: 0.06, anim: 'slapshot' }),
      stance({ slot: 2, name: 'Schwarzgurt', info: 'Fängt Schläge ab und wirft', cost: 24, fx: 'shock', look: 'gurt', into: answer('Schwarzgurt', 127, 'heavy', 'gurt') }),
    ],
    answer: answer('Schwarzgurt', 127, 'heavy', 'gurt'),
    combos: [
      { id: 't1', name: 'Protokollfrage', seq: ['LP', 'LP', 'HP'], ender: ender('t1', 'Protokollfrage', 'palm', { dmg: 90, fx: 'shock', look: 'judo' }) },
      { id: 't2', name: 'Fußfeger', seq: ['LK', 'dHK'] },
      { id: 't3', name: 'Mattenrand', seq: ['HP', 'LK', 'HP'], ender: ender('t3', 'Mattenrand', 'elbow', { dmg: 92, look: 'judo' }) },
    ],
    finishers: [
      { id: 'frost', name: 'Väterchen Frost', kind: 'blast', color: '#8fd4ff', look: 'eis' },
      { id: 'tisch', name: 'Bitte Platz nehmen', kind: 'drop', prop: 'longtable', color: '#e6b95a', look: 'tisch' },
    ],
    stance: 'guard', temper: 'steady', intro: 'bow', victory: 'squat', defeat: 'kneel',
  },
  {
    id: 'trump', name: 'Donald Trump', shortName: 'Trump', alias: 'Der Golfplatzbesitzer', tagline: 'Laut. Golden. Unübersehbar.', style: 'Boss · Kraft', boss: true,
    description: 'Erhebt Zölle auf alles, was näher als zwei Meter kommt. Der Rest wird vom Platz geschlagen.',
    accent: '#ffb52e', accent2: '#6b1118', model: model('trump'), voice: 101,
    look: { iris: '#6b8ca6', second: 'tie' },
    outfits: [native(suit('navy', 'Navy mit roter Krawatte', '#1c2130', '#1a1e2c', '#f4f5f7', '#d3131f')), suit('blau', 'Königsblau', '#2b3f73', '#2b3f73', '#f4f5f7', '#d3a02e'), suit('gold', 'Goldrausch', '#b58a35', '#b58a35', '#f4f5f7', '#17171b')],
    stats: { health: 7, speed: 4, attackSpeed: 4, defense: 5, strength: 9, combo: 5, energy: 6, recovery: 6 },
    specials: [
      swing({ slot: 0, name: 'Zollschranke', info: 'Gepanzerter Schwung mit großer Reichweite', cost: 28, fx: 'metal', look: 'zoll', prop: 'barrier', dmg: 103, armor: true, reach: 1.95 }),
      swing({ slot: 1, name: 'Abschlag', info: 'Golfschwung, schlägt den Gegner in die Luft', cost: 28, fx: 'heavy', look: 'abschlag', prop: 'club', dmg: 96, launch: 0.175, reach: 1.2, step: 0.07, anim: 'golf' }),
      drop({ slot: 2, name: 'Goldreserve', info: 'Ein Stapel Barren fällt von oben', cost: 38, fx: 'metal', look: 'gold', prop: 'goldbar', dmg: 110 }),
    ],
    combos: [
      { id: 'q1', name: 'Verhandlungsmasse', seq: ['LP', 'LP', 'HP'], ender: ender('q1', 'Verhandlungsmasse', 'hook', { dmg: 87, look: 'deal' }) },
      { id: 'q2', name: 'Großbaustelle', seq: ['HP', 'HP'], ender: ender('q2', 'Großbaustelle', 'palm', { dmg: 89, fx: 'metal', look: 'deal' }) },
      { id: 'q3', name: 'Handicap', seq: ['LK', 'dHP'] },
    ],
    finishers: [
      { id: 'barren', name: 'Goldstandard', kind: 'drop', prop: 'goldbar', color: '#ffb52e', look: 'gold' },
      { id: 'fristlos', name: 'Fristlos', kind: 'trapdoor', color: '#ff3b30', look: 'deal' },
    ],
    stance: 'palm', temper: 'restless', intro: 'arms', victory: 'twist', defeat: 'kneel',
  },
];

export const CHARACTER_IDS = ROSTER.map((c) => c.id);
export const BOSS_IDS = ROSTER.filter((c) => c.boss).map((c) => c.id);
const byId = new Map(ROSTER.map((c) => [c.id, c]));

export function getCharacter(id: string): CharacterConfig {
  const c = byId.get(id);
  if (!c) throw new Error(`Unknown character "${id}"`);
  return c;
}

export const displayName = (c: CharacterConfig, fictional: boolean): string => (fictional ? c.alias : c.name);
export const hudName = (c: CharacterConfig, fictional: boolean): string => (fictional ? c.alias.replace(/^(Der|Die) /, '') : c.shortName);
