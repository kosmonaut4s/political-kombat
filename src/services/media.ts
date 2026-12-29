import { STORY_HERO, STREET_FOE, streetFoe } from '@/game/characters/storyAvatar';
import { useStoryAvatar } from '@/store/storyAvatar';
import type { ArenaId } from '@/game/arenas/types';
import { assetUrl } from './assetUrl';

/** Shown for the own figure until it has a picture. */
export const standInUrl = (): string => assetUrl('assets/story/profile.svg');
// Every picture is rendered from the game's own models by tools/render-previews.mjs.
export const heroUrl = (hero: string): string => assetUrl(`assets/ui/hero_${hero}.webp`);
export function portraitUrl(id: string): string {
  if (id === STREET_FOE) return streetFoe.hero ? heroUrl(streetFoe.hero) : standInUrl();
  if (id !== STORY_HERO) return assetUrl(`assets/ui/portrait_${id}.webp`);
  const { avatar: { hero }, picture } = useStoryAvatar.getState();
  return hero ? heroUrl(hero) : picture?.url ?? standInUrl();
}
export const arenaUrl = (id: ArenaId): string => assetUrl(`assets/ui/arena_${id}.webp`);
export const keyArtUrl = (): string => assetUrl('assets/ui/keyart.webp');
/** Figures on a transparent ground that stand in front of the key art. */
export const castUrl = (who: 'bosses' | 'group'): string => assetUrl(`assets/ui/cast_${who}.webp`);
