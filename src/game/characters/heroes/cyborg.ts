import { rising, rush, spin } from '../specials';
import type { Hero } from './types';

export const cyborg: Hero = {
  id: 'cyborg', name: 'Kai 9', tagline: 'Zur Hälfte Update.', style: 'Konter', fantasy: false,
  description: 'Zur Hälfte Mensch, zur Hälfte Chrom. Der Arm stammt aus dem Kraftwerk, das Auge aus der Zukunft.',
  accent: '#5fd8ff', accent2: '#2a3340', voice: 98,
  stats: { health: 6, speed: 5, attackSpeed: 6, defense: 8, strength: 7, combo: 5, energy: 6, recovery: 3 },
  specials: [
    rush({ slot: 0, name: 'Kolbenstoß', info: 'Gepanzerter Schulterstoß', cost: 25, fx: 'metal', look: 'block', dmg: 98, armor: true, anim: 'shoulder', speed: 0.1 }),
    spin({ slot: 1, name: 'Rotor', info: 'Ein weiter Rundumtritt', cost: 23, fx: 'metal', look: 'wende', dmg: 104 }),
    rising({ slot: 2, name: 'Startsequenz', info: 'Hebt mit Schub ab', cost: 24, fx: 'energy', look: 'heiz', dmg: 108 }),
  ],
  finisher: { id: 'kaltstart', name: 'Kaltstart', kind: 'launch', color: '#5fd8ff', look: 'digital' },
  stance: 'guard', temper: 'steady', intro: 'adjust', victory: 'robot', defeat: 'kneel',
};
