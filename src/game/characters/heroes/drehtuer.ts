import { rush, stomp, vanish } from '../specials';
import type { Hero } from './types';

export const drehtuer: Hero = {
  id: 'drehtuer', name: 'Direktor Drehtür', tagline: 'Wechselt die Seite, behält den Hut.', style: 'Konter', fantasy: false, circus: true,
  description: 'Zirkusdirektor mit besten Kontakten: gestern im Ausschuss, heute im Aufsichtsrat, morgen wieder zurück. Die Karenzzeit hat er im Kopfstand abgesessen.',
  accent: '#c9162b', accent2: '#1b1b20', voice: 150,
  stats: { health: 6, speed: 5, attackSpeed: 5, defense: 6, strength: 5, combo: 5, energy: 8, recovery: 6 },
  specials: [
    vanish({ slot: 0, name: 'Drehtür', info: 'Geht hinaus und kommt auf der anderen Seite wieder herein', cost: 26, fx: 'wind', look: 'luecke', dmg: 94 }),
    // what he takes along is the energy of the other side
    { ...rush({ slot: 1, name: 'Nebeneinkunft', info: 'Stößt vor und nimmt etwas mit', cost: 25, fx: 'heavy', look: 'gold', dmg: 96 }), drain: 14 },
    stomp({ slot: 2, name: 'Karenzzeit', info: 'Wartet kurz ab und landet dann weich, auf anderen', cost: 26, fx: 'shock', look: 'trampolin', dmg: 108 }),
  ],
  finisher: { id: 'aufsichtsrat', name: 'Aufsichtsrat', kind: 'launch', color: '#c9162b', look: 'gold' },
  stance: 'palm', temper: 'steady', intro: 'bow', victory: 'laugh', defeat: 'kneel',
};
