import { rush, stomp, vanish } from '../specials';
import type { Hero } from './types';

export const linientreu: Hero = {
  id: 'linientreu', name: 'Marionetta Linientreu', tagline: 'Stimmt ab, wie man sie hält.', style: 'Technik', fantasy: false, circus: true,
  description: 'Marionette aus der dritten Reihe: Die Fäden hat sie selbst durchgeschnitten, abgenickt wird aus Gewohnheit trotzdem.',
  accent: '#17a2a8', accent2: '#c81d33', voice: 232,
  stats: { health: 5, speed: 6, attackSpeed: 7, defense: 5, strength: 4, combo: 7, energy: 6, recovery: 6 },
  specials: [
    rush({ slot: 0, name: 'Fraktionszwang', info: 'Zieht die Gegenseite auf Linie', cost: 24, fx: 'heavy', look: 'spur', dmg: 96 }),
    stomp({ slot: 1, name: 'Hammelsprung', info: 'Springt hinaus und zur richtigen Tür wieder herein', cost: 25, fx: 'shock', look: 'trampolin', dmg: 104 }),
    vanish({ slot: 2, name: 'Abweichlerin', info: 'Ist plötzlich woanders, als man sie braucht', cost: 26, fx: 'wind', look: 'luecke', dmg: 94 }),
  ],
  finisher: { id: 'gewissensfrage', name: 'Gewissensfrage', kind: 'whirl', color: '#17a2a8', look: 'wende' },
  stance: 'guard', temper: 'steady', intro: 'bow', victory: 'robot', defeat: 'kneel',
};
