import type { StanceId } from '@/game/animation/clips';
import type { ComboRoute, LookId, MoveDef, PropId } from '@/game/combat/types';

export interface Outfit {
  id: string;
  name: string;
  jacket: string;
  trousers: string;
  shirt: string;
  /** null = no tie (the tie geometry takes the shirt colour) */
  tie: string | null;
  shoes: string;
  /** colours as modelled; the values above are only used for the swatch in the menu (sculpted figures) */
  native?: boolean;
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
  /** Modular mesh indices for the fictional story avatar. Undefined keeps all meshes. */
  cut?: number;
  hairPart?: number;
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

/** What makes the hands of a figure its own; form, skin and joints are the same for all, see characters/hands.ts. */
export interface HandLook {
  /** metres from the wrist to the tip of the middle finger */
  length: number;
  /** 0 slender, 1 broad with strong knuckles */
  build: number;
  /** how much of folds and veins shows: about 0.35 for a young hand, 0.9 for an old one */
  wear: number;
  /** colour of the skin, linear red, green and blue */
  tone: readonly [number, number, number];
}

/** Figure with finished textures (tools/characters/sculpt). Only the dyeable cloth and the drawn eyes are variable. */
export interface SculptLook {
  /** colour of the iris */
  iris: string;
  /** what the second dye region of the mask covers */
  second: 'tie' | 'trousers';
  /** strength of the lash line */
  lashes?: number;
  /** colour of the wire, for figures whose glasses are a mesh of their own (`m_glasses`) */
  glasses?: string;
  /** colour of the strap, for whoever wears a watch on the left wrist */
  watch?: string;
  hands: HandLook;
}

/** Figure whose file brings its own materials along (public/assets/heroes, tools/characters/heroes). */
export interface OwnLook { own: true; glasses?: undefined }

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

export type FinisherKind = 'blast' | 'drop' | 'launch' | 'whirl' | 'trapdoor' | 'smash';

export interface FinisherDef {
  id: string;
  name: string;
  kind: FinisherKind;
  color: string;
  prop?: PropId;
  /** effect that goes along with it, see effects/skills/looks.ts */
  look: LookId;
}

/** How the guard lives between the moves, see animation/life.ts */
export type Temper = 'calm' | 'steady' | 'springy' | 'restless';

export interface CharacterConfig {
  id: string;
  name: string;
  shortName: string;
  /** Fictionalised name, used when the "fictional names" setting is on. */
  alias: string;
  tagline: string;
  /** fighting style shown on the character sheet */
  style: string;
  /** end opponent of the longer modes, fights there with the boss rules */
  boss?: boolean;
  description: string;
  accent: string;
  accent2: string;
  model: string;
  look: CharacterLook | SculptLook | OwnLook;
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
  temper: Temper;
  /** recorded acts (tools/motion/clips.json) or drawn scenes (animation/clips.ts) */
  intro: string;
  victory: string;
  defeat: string;
  /** what it shows instead of what MANNERS says for its id: when all eyes are on it, and at the opponent before the first bell */
  manner?: { present: readonly string[]; taunt: string };
  /** Base frequency (Hz) of the synthesised effort sounds. Never a voice clone. */
  voice: number;
}
