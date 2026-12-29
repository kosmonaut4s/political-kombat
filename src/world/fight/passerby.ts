import type { CharacterConfig } from '@/game/characters/types';
import { type Hero, heroConfig, HEROES } from '@/game/characters/heroes';
import { CHARACTER_IDS } from '@/game/characters/roster';
import { avatarConfig, CUTS, FACES, HAIR_OFFERED, HAIR_COLORS, OUTFIT_COLORS, SKIN_COLORS, sanitizeAvatar, STREET_FOE, type StoryAvatar, streetFoe } from '@/game/characters/storyAvatar';
import { styled } from '@/game/characters/styles';
import { ULTIMATES } from '@/game/characters/ultimates';
import { asObject } from '@/services/storage';
import { knownStyle } from '@/store/style';
import { CAST } from '../people/cast';
import type { Person } from '../people/crowd';
import { quiet } from '../people/routes';
import { nearMemorial } from './spot';

type Who = Pick<Person, 'own' | 'avatar'>;
/** Who of CAST never fights: the worker in his vest. A child would have to be entered here as well. */
export const NEVER: readonly string[] = ['m7'];
/** Shares: of everybody, of those who fight, and of those who fight once more. */
const FIGHTS = 0.666, ATTACKS = 0.3, VEILED = 0.15;
/** How strong the computer plays for whoever was behind a mask. */
export const MASKED_SKILL = 0.95;
/** Metres more than the crowd itself keeps quiet at the memorials: the stage of a fight has to fit in between. */
const CALM = 15;

/** What somebody is like follows from their own number alone, so they are the same whenever they are asked. 0 to 1, another number for every `salt`. */
export function trait(own: number, salt: number): number {
  let t = (Math.floor(own * 4294967296) ^ Math.imul(salt + 1, 0x9e3779b9)) >>> 0;
  t = Math.imul(t ^ (t >>> 16), 0x85ebca6b); t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}
export const one = <T>(list: readonly T[], own: number, salt: number): T => list[Math.floor(trait(own, salt) * list.length)];
export const fights = (p: Who): boolean => trait(p.own, 1) < FIGHTS && !NEVER.includes(CAST[p.avatar].id);
/** Whether they attack or ask, when they come of their own accord. */
export const attacks = (own: number): boolean => trait(own, 2) < ATTACKS;
/** Whether somebody much stronger is behind the face; only whoever provokes them finds out. */
export const veiled = (own: number): boolean => trait(own, 3) < VEILED;
export const skillOf = (own: number): number => 0.2 + Math.floor(trait(own, 4) * 9) * 0.05;
export const calm = (x: number, z: number): boolean => nearMemorial(x, z, CALM) || quiet(x, z, CALM);

export const NICKS: Readonly<Record<'m' | 'f', readonly string[]>> = {
  m: ['Aktenkönig', 'Formularfuchs', 'Protokollprinz', 'Fristenfalke', 'Büroklammerbaron', 'Kantinenkritiker', 'Zwischenrufer', 'Parkbankpräsident', 'Stammtischminister', 'Vorgartenkanzler', 'Leserbriefheld', 'Gremienhase'],
  f: ['Aktenkönigin', 'Formularfüchsin', 'Protokollprinzessin', 'Fristenfalkin', 'Büroklammerbaronin', 'Kantinenkritikerin', 'Zwischenruferin', 'Parkbankpräsidentin', 'Stammtischministerin', 'Vorgartenkanzlerin', 'Leserbriefheldin', 'Gremienhäsin'],
};
export function lookOf({ own, avatar }: Who): StoryAvatar {
  const { sex } = CAST[avatar], n = (salt: number, of: number) => Math.floor(trait(own, salt) * of);
  return { body: sex === 'm' ? 'male' : 'female', name: one(NICKS[sex], own, 5), face: n(6, FACES.length), hair: HAIR_OFFERED[n(7, HAIR_OFFERED.length)], hairColor: n(8, HAIR_COLORS.length), skin: n(9, SKIN_COLORS.length), cut: n(10, CUTS.length), outfitColor: n(11, OUTFIT_COLORS.length) };
}
/** Who is behind the mask: never the one the player is. */
export const heroOf = (own: number, mine?: string): Hero => one(HEROES.filter((h) => h.id !== mine), own, 14);

/** Fills the place of the opponent: with an ordinary figure, or with `hero`, who knows every combo and a great move. */
export function foe(p: Who, hero?: Hero): void {
  const { own } = p, look = lookOf(p), style = hero ? 'alle' : one(CHARACTER_IDS, own, 12), config = hero ? styled(heroConfig(hero), style) : { ...styled(avatarConfig(look), style), tagline: 'Zufällig vorbeigekommen' };
  streetFoe.config = { ...config, id: STREET_FOE }; streetFoe.hero = hero?.id; streetFoe.look = JSON.stringify({ ...look, hero: hero?.id, style });
  // a great move is looked up by the id of the figure
  if (hero) ULTIMATES[STREET_FOE] = ULTIMATES[one(CHARACTER_IDS, own, 13)]; else delete ULTIMATES[STREET_FOE];
}
function read(look: string) {
  let v: unknown = null;
  try { v = JSON.parse(look); } catch { /* then it is the ordinary figure */ }
  const style = knownStyle(asObject(v).style), avatar = sanitizeAvatar(v);
  return { avatar, style, config: styled(avatarConfig(avatar), style) };
}
/** The figure and the moves of somebody, from what the network says of them. shortcut: their great move is that of the local player, whose id it shares; give everybody an id of their own when it matters. */
export const configOf = (look: string): CharacterConfig => read(look).config;
/** Fills it with another player, exactly as the game does on their own machine: a figure and its style. `look` comes from the network. */
export function rivalPlayer(look: string): void {
  const { avatar, style, config } = read(look);
  streetFoe.look = look; streetFoe.config = { ...config, id: STREET_FOE, tagline: 'Auch nur zu Besuch' }; streetFoe.hero = avatar.hero;
  ULTIMATES[STREET_FOE] = ULTIMATES[style];
}
