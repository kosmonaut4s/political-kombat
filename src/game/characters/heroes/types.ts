import type { StanceId } from '@/game/animation/clips';
import type { MoveDef } from '@/game/combat/types';
import type { CharacterStats, FinisherDef, Temper } from '../types';

/** A finished hero for the own figure: Berlin, street fights and the story. Its model is `public/assets/heroes/<id>.glb`. */
export interface Hero {
  id: string;
  name: string;
  tagline: string;
  /** one or two sentences for the choice of the figure */
  description: string;
  /** from a world of legends; the others belong to the city of tomorrow */
  fantasy: boolean;
  /** the third kind: an invented type of the political circus. Set `circus: true` and `fantasy: false`. */
  circus?: true;
  style: string;
  accent: string;
  accent2: string;
  /** STAT_BUDGET points, like everybody */
  stats: CharacterStats;
  /** neutral, forward/back, down */
  specials: [MoveDef, MoveDef, MoveDef];
  finisher: FinisherDef;
  stance: StanceId;
  temper: Temper;
  intro: string;
  victory: string;
  defeat: string;
  /** base frequency (Hz) of the synthesised effort sounds */
  voice: number;
}
