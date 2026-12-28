import { rising, rush, spin } from '../specials';
import type { Hero } from './types';

export const drache: Hero = {
  id: 'drache', name: 'Ignaz Glut', tagline: 'Heizt ohne Genehmigung.', style: 'Kraft', fantasy: true,
  description: 'Halb Mensch, halb Drache, ganz Berliner Altbau: Schuppen, Hörner, ein Schweif und Glut in der Kehle.',
  accent: '#ff6a1f', accent2: '#5a0f10', voice: 84,
  stats: { health: 7, speed: 5, attackSpeed: 5, defense: 7, strength: 8, combo: 4, energy: 6, recovery: 4 },
  specials: [
    rush({ slot: 0, name: 'Glutstoß', info: 'Stürmt in einer Wolke aus Funken vor', cost: 24, fx: 'fire', look: 'zunder', dmg: 100 }),
    spin({ slot: 1, name: 'Schweifschlag', info: 'Ein weiter Rundumschlag', cost: 24, fx: 'fire', look: 'spiral', dmg: 108 }),
    rising({ slot: 2, name: 'Steigflug', info: 'Reißt die Gegenseite mit in die Höhe', cost: 24, fx: 'fire', look: 'heiz', dmg: 110 }),
  ],
  finisher: { id: 'feuertaufe', name: 'Feuertaufe', kind: 'blast', color: '#ff6a1f', look: 'phoenix' },
  stance: 'low', temper: 'restless', intro: 'strong', victory: 'laugh', defeat: 'kneel',
};
