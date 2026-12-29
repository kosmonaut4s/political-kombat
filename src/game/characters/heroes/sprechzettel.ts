import { rising, rush, vanish } from '../specials';
import type { Hero } from './types';

export const sprechzettel: Hero = {
  id: 'sprechzettel', name: 'Pierrot Sprechzettel', tagline: 'Sagt nichts, aber das ausführlich.', style: 'Konter', fantasy: false, circus: true,
  description: 'Regierungssprecher und Pantomime: Er hat zu allem einen Zettel und zu nichts eine Antwort. Die eine Träne ist abgestimmt.',
  accent: '#dfe6f5', accent2: '#14141c', voice: 132,
  stats: { health: 5, speed: 6, attackSpeed: 6, defense: 8, strength: 3, combo: 6, energy: 7, recovery: 5 },
  specials: [
    vanish({ slot: 0, name: 'Kein Kommentar', info: 'Ist kurz nicht zu sprechen', cost: 25, fx: 'wind', look: 'luecke', dmg: 92 }),
    rush({ slot: 1, name: 'Sprachregelung', info: 'Wiederholt sich, bis es wehtut', cost: 25, fx: 'light', look: 'zwischenruf', dmg: 102, hits: 3 }),
    rising({ slot: 2, name: 'Dementi', info: 'Weist alles weit von sich, nach oben', cost: 24, fx: 'wind', look: 'windstoss', dmg: 106 }),
  ],
  // neither 'trapdoor' nor 'explain': the winner of the one points, and so does the other without the recordings; with the hands inside these sleeves that is a straight arm held out at the opponent
  finisher: { id: 'hintergrund', name: 'Hintergrundgespräch', kind: 'blast', color: '#dfe6f5', look: 'luecke' },
  stance: 'palm', temper: 'calm', intro: 'fold', victory: 'bow', defeat: 'kneel',
};
