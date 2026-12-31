import { tr } from '@/i18n';
import type { CharacterConfig } from '../types';
import { baer } from './baer';
import { cyborg } from './cyborg';
import { drache } from './drache';
import { drehtuer } from './drehtuer';
import { elfe } from './elfe';
import { farbenspiel } from './farbenspiel';
import { linientreu } from './linientreu';
import { luftikus } from './luftikus';
import { sprechzettel } from './sprechzettel';
import { vampir } from './vampir';
import { viktoria } from './viktoria';
import type { Hero } from './types';

export type { Hero } from './types';

/** The finished heroes one can be instead of a figure of one's own making, in the order of the choice. */
export const HEROES: readonly Hero[] = [viktoria, elfe, baer, vampir, drache, cyborg, drehtuer, luftikus, sprechzettel, farbenspiel, linientreu];

export const heroConfig = (h: Hero): CharacterConfig => ({
  id: h.id, name: tr(h.name), shortName: tr(h.name), alias: tr(h.name), tagline: h.tagline, style: h.style, description: h.description, accent: h.accent, accent2: h.accent2,
  model: `assets/heroes/${h.id}.glb`, look: { own: true }, voice: h.voice,
  outfits: [{ id: 'eigen', name: 'Eigenes Gewand', jacket: h.accent, trousers: h.accent2, shirt: h.accent2, tie: null, shoes: h.accent2, native: true }],
  stats: h.stats, specials: h.specials, combos: [], /* come with the style, see styles.ts */ finishers: [h.finisher],
  stance: h.stance, temper: h.temper, intro: h.intro, victory: h.victory, defeat: h.defeat,
  // of the circus nobody raises one arm (CHARACTER_SYSTEM.md): in place of the raised fist of every story hero they show their own gestures
  ...(h.circus && { manner: { present: [h.victory, h.intro], taunt: h.victory } }),
});
