import type { StanceId } from '@/game/animation/clips';
import type { ComboRoute, MoveDef, PropId } from '@/game/combat/types';

export interface Outfit {
  id: string;
  name: string;
  jacket: string;
  trousers: string;
  shirt: string;
  /** null = no tie (the tie geometry takes the shirt colour) */
  tie: string | null;
  shoes: string;
}

/** Everything the renderer needs. Swapping `model` and `look` is enough to replace a likeness. */
export interface CharacterLook {
  skin: string;
  skinTint: string;
  eyes: string;
  brows: string;
  browColor: string;
  hair: string | null;
  hairColor: string;
  glasses?: { texture: string; color: string };
  /** short cropped hair made of fur shells (built into the model) */
  crop?: boolean;
  /** hair collected in a bun instead of hanging loose */
  bun?: boolean;
  necklace?: string;
  tiePattern?: 'plain' | 'dots' | 'lozenge';
  /** colour of the short beard (fur shells built into the model) */
  stubble?: string;
}

/** Fictional gameplay values from 1 to 10. They do not rate the real people. */
export interface CharacterStats {
  health: number;
  speed: number;
  attackSpeed: number;
  defense: number;
  strength: number;
  combo: number;
  energy: number;
  recovery: number;
}

export type FinisherKind = 'blast' | 'drop' | 'launch' | 'whirl' | 'trapdoor';

export interface FinisherDef {
  id: string;
  name: string;
  kind: FinisherKind;
  color: string;
  prop?: PropId;
}

export interface CharacterConfig {
  id: string;
  name: string;
  shortName: string;
  /** Fictionalised name, used when the "fictional names" setting is on. */
  alias: string;
  tagline: string;
  /** fighting style shown on the character sheet */
  style: string;
  description: string;
  accent: string;
  accent2: string;
  model: string;
  look: CharacterLook;
  outfits: Outfit[];
  stats: CharacterStats;
  /** neutral, forward/back, down */
  specials: [MoveDef, MoveDef, MoveDef];
  /** move used after a successful special counter */
  answer?: MoveDef;
  combos: ComboRoute[];
  /** neutral, forward/back, down */
  finishers: FinisherDef[];
  stance: StanceId;
  /** scene clips, see animation/clips.ts */
  intro: string;
  victory: string;
  defeat: string;
  /** Base frequency (Hz) of the synthesised effort sounds. Never a voice clone. */
  voice: number;
}
