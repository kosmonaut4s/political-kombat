import type { MissionType } from '@/services/economy';

/** What the builder offers for each kind; the same limits as in server/src/missions.js, which has the last word. */
export interface MissionKind { name: string; say: string; points: readonly [number, number]; ordered?: boolean }
export const KINDS: Readonly<Record<MissionType, MissionKind>> = {
  explore: { name: 'Erkunden', say: 'Alle Orte besuchen, egal in welcher Reihenfolge.', points: [1, 5] },
  collect: { name: 'Einsammeln', say: 'Jeden Ort abklappern. Reihenfolge egal, Ausreden auch.', points: [2, 10] },
  transport: { name: 'Transport', say: 'Erst zum Abholort, dann zum Ziel. Mehr Logistik braucht kein Amt.', points: [2, 2], ordered: true },
  search: { name: 'Suchen', say: 'Ein versteckter Ort. Gezeigt wird nur der Umkreis von 150 Metern.', points: [1, 1] },
  talk: { name: 'Warten', say: 'Zehn Sekunden an einem Ort stehen bleiben. Behördentraining.', points: [1, 1] },
  timed: { name: 'Eilauftrag', say: 'Alle Orte der Reihe nach, und zwar in der gesetzten Zeit.', points: [2, 10], ordered: true },
  contest: { name: 'Wettlauf', say: 'Alle Orte der Reihe nach. Bezahlt werden nur die Schnellsten.', points: [2, 10], ordered: true },
  fight: { name: 'Kampfansage', say: 'An einen Ort kommen und dort Kämpfe gewinnen. Ob es stimmt, entscheidest Du.', points: [1, 1] },
};
export type Numbers = 'slots' | 'reward' | 'minutes' | 'days' | 'seconds' | 'wins' | 'winners';
/** From and to, for a kind and what has been chosen already; null: this kind has no such number. */
export function limits(type: MissionType, what: Numbers, slots = 20): readonly [number, number] | null {
  switch (what) {
    case 'slots': return type === 'contest' ? [2, 20] : type === 'fight' ? [1, 5] : [1, 20];
    case 'reward': return type === 'fight' ? [5, 50] : [5, 200];
    case 'minutes': return [2, 60];
    case 'days': return [1, 7];
    case 'seconds': return type === 'timed' ? [20, 900] : null;
    case 'wins': return type === 'fight' ? [1, 5] : null;
    case 'winners': return type === 'contest' ? [1, Math.min(3, slots - 1)] : null;
  }
}
/** Credits that are laid aside when it is published. */
export const costOf = (d: { type: MissionType; reward: number; slots: number; winners: number }): number => d.reward * (d.type === 'contest' ? d.winners : d.slots);
/** Metres between two places at least. */
export const APART = 30;
