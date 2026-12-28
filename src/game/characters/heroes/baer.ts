import { rush, spin, stomp } from '../specials';
import type { Hero } from './types';

export const baer: Hero = {
  id: 'baer', name: 'Balduin Bär', tagline: 'Das Wappentier hat Feierabend.', style: 'Kraft', fantasy: true,
  description: 'Das Berliner Wappentier ist vom Wappen geklettert: viel Fell, große Tatzen und ein Panzer mit leuchtenden Fugen.',
  accent: '#ff4a3a', accent2: '#3a2417', voice: 72,
  stats: { health: 9, speed: 4, attackSpeed: 4, defense: 7, strength: 9, combo: 4, energy: 4, recovery: 5 },
  specials: [
    rush({ slot: 0, name: 'Prankenstoß', info: 'Gepanzerter Schulterstoß', cost: 25, fx: 'heavy', look: 'block', dmg: 102, armor: true, anim: 'shoulder', speed: 0.1 }),
    spin({ slot: 1, name: 'Bärentanz', info: 'Dreht sich durch alles, was im Weg steht', cost: 24, fx: 'wind', look: 'spiral', dmg: 108 }),
    stomp({ slot: 2, name: 'Plumpsack', info: 'Springt auf und landet auf der Gegenseite', cost: 26, fx: 'shock', look: 'trampolin', dmg: 110 }),
  ],
  finisher: { id: 'baerenhunger', name: 'Bärenhunger', kind: 'smash', color: '#ff4a3a', look: 'donner' },
  stance: 'low', temper: 'steady', intro: 'strong', victory: 'chest', defeat: 'kneel',
};
