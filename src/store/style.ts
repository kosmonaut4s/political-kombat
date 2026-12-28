import { create } from 'zustand';
import { STORY_HERO } from '@/game/characters/storyAvatar';
import { ULTIMATES } from '@/game/characters/ultimates';
import { readJson, writeJson } from '@/services/storage';

export const STYLE_KEY = 'political-kombat/style/1';
interface Store { style: string; setStyle(id: string): void }

// An ultimate is looked up by the id of the figure, wherever one is needed: the own figure borrows the entry of its style.
ULTIMATES.alle ??= ULTIMATES[STORY_HERO];
function take(value: unknown): string {
  const style = typeof value === 'string' && value !== STORY_HERO && Object.hasOwn(ULTIMATES, value) ? value : 'alle';
  ULTIMATES[STORY_HERO] = ULTIMATES[style];
  return style;
}

/** How the own figure fights. A fight that is running keeps the style it has begun with. */
export const useStyle = create<Store>()((set) => ({
  style: take(readJson(STYLE_KEY)),
  setStyle: (id) => { const style = take(id); writeJson(STYLE_KEY, style); set({ style }); },
}));
