import { rush, spin, vanish } from '../specials';
import type { Hero } from './types';

export const vampir: Hero = {
  id: 'vampir', name: 'Gräfin Nox', tagline: 'Einlass erst nach Sonnenuntergang.', style: 'Tempo', fantasy: true,
  description: 'Steht seit 1742 auf der Gästeliste. Bleiche Haut, roter Blick und ein Mantel mit hohem Kragen.',
  accent: '#e0123c', accent2: '#1a0712', voice: 190,
  stats: { health: 5, speed: 7, attackSpeed: 7, defense: 5, strength: 6, combo: 6, energy: 7, recovery: 3 },
  specials: [
    vanish({ slot: 0, name: 'Nachtflug', info: 'Verschwindet, schlägt von hinten zu und raubt Energie', cost: 26, fx: 'shock', look: 'luecke', dmg: 90, drain: 20 }),
    rush({ slot: 1, name: 'Blutmond', info: 'Zwei schnelle Treffer im Vorwärtsgehen', cost: 25, fx: 'shock', look: 'spur', dmg: 104, hits: 2 }),
    spin({ slot: 2, name: 'Mantelwirbel', info: 'Ein weiter Rundumtritt', cost: 23, fx: 'wind', look: 'spiral', dmg: 104 }),
  ],
  finisher: { id: 'morgengrauen', name: 'Morgengrauen', kind: 'whirl', color: '#e0123c', look: 'luecke' },
  stance: 'palm', temper: 'calm', intro: 'bow', victory: 'laugh', defeat: 'kneel',
};
