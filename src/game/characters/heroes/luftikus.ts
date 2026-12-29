import { rising, rush, spin } from '../specials';
import type { Hero } from './types';

export const luftikus: Hero = {
  id: 'luftikus', name: 'Lutz Luftikus', tagline: 'Verspricht viel, hält die Luft an.', style: 'Tempo', fantasy: false, circus: true,
  description: 'Ballonclown im Dauerwahlkampf: An jedem Ballon hängt ein Versprechen, und nach dem Kassensturz ist leider keiner mehr prall.',
  accent: '#8a44b8', accent2: '#f0bd2c', voice: 168,
  stats: { health: 5, speed: 7, attackSpeed: 6, defense: 4, strength: 4, combo: 7, energy: 8, recovery: 5 },
  specials: [
    rising({ slot: 0, name: 'Luftnummer', info: 'Steigt auf und reißt die Gegenseite mit', cost: 24, fx: 'wind', look: 'windstoss', dmg: 108 }),
    rush({ slot: 1, name: 'Wahlgeschenk', info: 'Überreicht es mit Anlauf', cost: 24, fx: 'heavy', look: 'gold', dmg: 100 }),
    spin({ slot: 2, name: 'Heiße Luft', info: 'Dreht sich, bis allen warm wird', cost: 24, fx: 'fire', look: 'heiz', dmg: 106 }),
  ],
  finisher: { id: 'kassensturz', name: 'Kassensturz', kind: 'smash', color: '#f0bd2c', look: 'gold' },
  stance: 'loose', temper: 'springy', intro: 'bow', victory: 'chicken', defeat: 'kneel',
};
