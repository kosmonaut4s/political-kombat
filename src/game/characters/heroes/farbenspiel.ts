import { rush, spin, stomp } from '../specials';
import type { Hero } from './types';

export const farbenspiel: Hero = {
  id: 'farbenspiel', name: 'Fanny Farbenspiel', tagline: 'Passt zu allem, hält mit keinem.', style: 'Tempo', fantasy: false, circus: true,
  description: 'Harlekin der Koalitionen: Rot, Gelb und Grün in einem Kostüm, das an jeder Naht knirscht. Ein schwarzer Flicken ist schon angenäht, man weiß ja nie.',
  accent: '#35c24f', accent2: '#c8102e', voice: 262,
  stats: { health: 4, speed: 8, attackSpeed: 8, defense: 4, strength: 4, combo: 8, energy: 6, recovery: 4 },
  specials: [
    rush({ slot: 0, name: 'Sondierung', info: 'Tastet sich mit schnellen Stichen vor', cost: 25, fx: 'shock', look: 'spur', dmg: 102, hits: 3 }),
    spin({ slot: 1, name: 'Farbwechsel', info: 'Dreht sich aus der Verantwortung', cost: 23, fx: 'wind', look: 'ampelkrise', dmg: 104 }),
    stomp({ slot: 2, name: 'Koalitionsbruch', info: 'Springt ab und landet hart', cost: 26, fx: 'heavy', look: 'trampolin', dmg: 106 }),
  ],
  finisher: { id: 'neuwahl', name: 'Neuwahl', kind: 'whirl', color: '#35c24f', look: 'neuwahlen' },
  stance: 'loose', temper: 'springy', intro: 'bow', victory: 'laugh', defeat: 'kneel',
};
