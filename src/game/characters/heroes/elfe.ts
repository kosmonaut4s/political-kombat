import { rising, spin, vanish } from '../specials';
import type { Hero } from './types';

export const elfe: Hero = {
  id: 'elfe', name: 'Nyra', tagline: 'Kennt jede Hintertür der Stadt.', style: 'Tempo', fantasy: true,
  description: 'Elfe aus den Serverkellern von Kreuzberg: spitze Ohren, leuchtendes Haar und eine Jacke voller Schaltkreise.',
  accent: '#19e3ff', accent2: '#4b1fa8', voice: 245,
  stats: { health: 4, speed: 9, attackSpeed: 8, defense: 4, strength: 4, combo: 8, energy: 6, recovery: 3 },
  specials: [
    vanish({ slot: 0, name: 'Hintertür', info: 'Verschwindet und schlägt von hinten zu', cost: 26, fx: 'energy', look: 'digital', dmg: 92 }),
    spin({ slot: 1, name: 'Lichtkreis', info: 'Ein weiter Rundumtritt aus Licht', cost: 23, fx: 'energy', look: 'tanz', dmg: 104 }),
    rising({ slot: 2, name: 'Überspannung', info: 'Hebt die Gegenseite in die Luft', cost: 24, fx: 'energy', look: 'zap', dmg: 106 }),
  ],
  finisher: { id: 'absturz', name: 'Systemabsturz', kind: 'whirl', color: '#19e3ff', look: 'digital' },
  stance: 'loose', temper: 'springy', intro: 'fold', victory: 'laugh', defeat: 'kneel',
};
