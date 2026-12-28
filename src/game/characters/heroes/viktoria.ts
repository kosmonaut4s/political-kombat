import { rising, rush, stomp } from '../specials';
import type { Hero } from './types';

export const viktoria: Hero = {
  id: 'viktoria', name: 'Viktoria', tagline: 'Vom Sockel gestiegen.', style: 'Ausgewogen', fantasy: true,
  description: 'Die goldene Siegesgöttin hat ihre Säule verlassen. Sie bringt Flügel, Lorbeer und wenig Geduld mit.',
  accent: '#f2b632', accent2: '#7a4a08', voice: 220,
  stats: { health: 6, speed: 6, attackSpeed: 5, defense: 7, strength: 7, combo: 5, energy: 6, recovery: 4 },
  specials: [
    rush({ slot: 0, name: 'Lorbeerstoß', info: 'Ein goldener Schulterstoß', cost: 24, fx: 'metal', look: 'gold', dmg: 98, anim: 'shoulder' }),
    stomp({ slot: 1, name: 'Vom Sockel', info: 'Springt auf und landet auf der Gegenseite', cost: 25, fx: 'heavy', look: 'trampolin', dmg: 104 }),
    rising({ slot: 2, name: 'Auffahrt', info: 'Steigt mit einem Flügelschlag auf', cost: 24, fx: 'wind', look: 'windstoss', dmg: 110 }),
  ],
  finisher: { id: 'siegeszug', name: 'Siegeszug', kind: 'blast', color: '#f2b632', look: 'gold' },
  stance: 'palm', temper: 'calm', intro: 'arms', victory: 'strong', defeat: 'kneel',
};
