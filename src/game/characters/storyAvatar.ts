import { tr } from '@/i18n';
import { asObject, asOneOf } from '@/services/storage';
import { STREET } from '@/game/audio/voice';
import { HEROES, heroConfig } from './heroes';
import { ender, rising, rush, spin } from './specials';
import type { CharacterConfig } from './types';

export const STORY_HERO = 'storyhero';
/** Whoever is met in the street and fights: one place that is filled anew for each of them, see world/fight/passerby.ts. `hero`: who is behind the mask. */
export const STREET_FOE = 'streetfoe';
export const streetFoe: { config: CharacterConfig | null; hero?: string; /** the same as JSON, for whoever watches from another machine */ look?: string } = { config: null };
export const BODIES = ['male', 'female'] as const;
export const FACES = ['Oval', 'Markant', 'Rund'] as const;
export const HAIR = ['short01', 'short04', 'afro01', 'bob01', 'ponytail01', null] as const;
export const HAIR_NAMES = ['Kurz', 'Seitenscheitel', 'Afro', 'Bob', 'Pferdeschwanz', 'Rasiert'] as const;
/** What the editor offers. The afro lies on the head like a cap full of holes and stays out until there is a usable model; the numbers of the others are stored with the figures and must not move. */
export const HAIR_OFFERED = [0, 1, 3, 4, 5] as const;
export const CUTS = ['Anzug', 'Freizeit', 'Sport'] as const;
export const HAIR_COLORS = [['Schwarz', '#282223'], ['Braun', '#69432b'], ['Kupfer', '#a54e29'], ['Blond', '#d5b079'], ['Silber', '#d8d5d1']] as const;
export const SKIN_COLORS = [
  { label: 'Porzellan', map: 'caucasian', tint: '#ffffff' },
  { label: 'Beige', map: 'caucasian', tint: '#e1b59d' },
  { label: 'Goldbraun', map: 'asian', tint: '#efcfaf' },
  { label: 'Kupferbraun', map: 'african', tint: '#fff3e9' },
  { label: 'Tiefbraun', map: 'african', tint: '#bd9580' },
] as const;
export const OUTFIT_COLORS = [['Bordeaux', '#782839'], ['Nachtblau', '#344768'], ['Graphit', '#4e515a'], ['Sand', '#ad8f6e'], ['Oliv', '#576044'], ['Petrol', '#347279']] as const;
export const NAME_MAX = 22;

export interface StoryAvatar {
  body: typeof BODIES[number]; name: string; face: number; hair: number;
  hairColor: number; skin: number; cut: number; outfitColor: number;
  /** a finished hero (heroes/) instead of the figure put together from the choices above */
  hero?: string;
}
export const DEFAULT_AVATAR: StoryAvatar = { body: 'male', name: 'Alex', face: 0, hair: 0, hairColor: 1, skin: 0, cut: 0, outfitColor: 0 };
const idx = (v: unknown, n: number, fallback: number) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n ? v : fallback;
/** Joins two signs to one: part of many emojis and of Persian or Hindi names. All other invisible signs are taken out, some of them turn the writing direction around. */
const JOINER = /[\u200c\u200d]/g;
const visible = (name: string) => name.replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === '\u200c' || c === '\u200d' ? c : ''));
export function sanitizeAvatar(value: unknown): StoryAvatar {
  const v = asObject(value), d = DEFAULT_AVATAR;
  return {
    body: asOneOf(v.body, BODIES, d.body),
    name: typeof v.name === 'string' ? [...visible(v.name)].slice(0, NAME_MAX).join('') : d.name,
    face: idx(v.face, FACES.length, d.face), hair: asOneOf(v.hair, HAIR_OFFERED, d.hair as 0),
    hairColor: idx(v.hairColor, HAIR_COLORS.length, d.hairColor), skin: idx(v.skin, SKIN_COLORS.length, d.skin),
    cut: idx(v.cut, CUTS.length, d.cut), outfitColor: idx(v.outfitColor, OUTFIT_COLORS.length, d.outfitColor),
    ...(HEROES.some((h) => h.id === v.hero) && { hero: v.hero as string }),
  };
}
const heroOf = (a: StoryAvatar) => HEROES.find((h) => h.id === a.hero);
export const avatarName = (a: StoryAvatar) => tr(heroOf(a)?.name ?? '') || (a.name.replace(JOINER, '').trim() ? a.name.trim() : DEFAULT_AVATAR.name);
export const appearance = (a: StoryAvatar) => a.hero ? `hero:${a.hero}` : [a.body, a.face, a.hair, a.hairColor, a.skin, a.cut, a.outfitColor].join(':');

/** The space suit from the rocket of Berlin. It is worn over whatever somebody looks like, and only in the city: whoever shows the city puts it on and takes it off again. */
export const space = { on: false };
export const avatarConfig = (a: StoryAvatar): CharacterConfig => { const c = ownConfig(a); return space.on ? { ...c, model: 'assets/rocket/suit.glb', look: { own: true }, outfits: [{ ...c.outfits[0], id: 'raumanzug', native: true }] } : c; };
function ownConfig(a: StoryAvatar): CharacterConfig {
  const hero = heroOf(a);
  if (hero) return { ...heroConfig(hero), id: STORY_HERO };
  const name = avatarName(a), skin = SKIN_COLORS[a.skin], hairColor = HAIR_COLORS[a.hairColor][1], [color, jacket] = OUTFIT_COLORS[a.outfitColor];
  return {
    id: STORY_HERO, name, shortName: name, alias: name, tagline: 'Auf eigener Spur', style: 'Ausgewogen',
    description: 'Deine fiktive Hauptfigur im Fall um das verschwundene Rednerpult.',
    accent: '#da343c', accent2: '#621725', model: `assets/story/${a.body}-${a.face}.glb`, voice: a.body === 'male' ? STREET.m[0] : STREET.f[0],
    look: { skin: `young_${skin.map}_${a.body}`, skinTint: skin.tint, eyes: 'brown', brows: 'eyebrow001', browColor: hairColor, hair: HAIR[a.hair], hairColor, cut: a.cut, hairPart: a.hair },
    outfits: [{ id: `${a.cut}-${a.outfitColor}`, name: color, jacket, trousers: a.cut === 1 ? '#374252' : '#25262a', shirt: '#e6dfd0', tie: null, shoes: '#25201e' }],
    stats: { health: 6, speed: 6, attackSpeed: 6, defense: 6, strength: 6, combo: 6, energy: 5, recovery: 5 },
    specials: [
      rush({ slot: 0, name: 'Vorstoß', info: 'Ein schneller Schulterstoß', cost: 24, fx: 'heavy', look: 'block', dmg: 96, anim: 'shoulder' }),
      spin({ slot: 1, name: 'Drehtritt', info: 'Ein weiter Rundumtritt', cost: 23, fx: 'wind', look: 'spiral', dmg: 106 }),
      rising({ slot: 2, name: 'Aufwärtshaken', info: 'Hebt die Gegenseite in die Luft', cost: 24, fx: 'shock', look: 'riposte', dmg: 110 }),
    ],
    // its own; in a fight the style puts others in their place, see styles.ts
    combos: [
      { id: 'v1', name: 'Wortmeldung', seq: ['LP', 'LP', 'HP'], ender: ender('v1', 'Wortmeldung', 'hook', { dmg: 88, look: 'splitter' }) },
      { id: 'v2', name: 'Spurensuche', seq: ['LP', 'LK', 'HP'], ender: ender('v2', 'Spurensuche', 'uppercut', { dmg: 86, launch: 0.165, look: 'kalkuel' }) },
      { id: 'v3', name: 'Kurzer Dienstweg', seq: ['LK', 'LP', 'HK'] },
    ],
    finishers: [{ id: 'schlusspunkt', name: 'Schlusspunkt', kind: 'blast', color: '#e9af58', look: 'urknall' }],
    stance: 'guard', temper: 'steady', intro: 'fistup', victory: 'cheer', defeat: 'kneel',
  };
}
