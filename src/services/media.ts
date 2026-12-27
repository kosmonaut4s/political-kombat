import { STORY_HERO } from '@/game/characters/storyAvatar';
import { useStoryAvatar } from '@/store/storyAvatar';
import type { ArenaId } from '@/game/arenas/types';
import { assetUrl } from './assetUrl';

// Every picture is rendered from the game's own models by tools/render-previews.mjs.
export const portraitUrl = (id: string): string => id === STORY_HERO
  ? (useStoryAvatar.getState().picture?.url ?? assetUrl('assets/story/profile.svg'))
  : assetUrl(`assets/ui/portrait_${id}.webp`);
export const arenaUrl = (id: ArenaId): string => assetUrl(`assets/ui/arena_${id}.webp`);
export const keyArtUrl = (): string => assetUrl('assets/ui/keyart.webp');
/** Figures on a transparent ground that stand in front of the key art. */
export const castUrl = (who: 'bosses' | 'group'): string => assetUrl(`assets/ui/cast_${who}.webp`);
