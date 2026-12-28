import { create } from 'zustand';
import { appearance, sanitizeAvatar, type StoryAvatar } from '@/game/characters/storyAvatar';
import { asObject, readJson, writeJson } from '@/services/storage';
import { useStyle } from './style';

export const AVATAR_KEY = 'political-kombat/story-avatar/1';
interface Profile {
  avatar: StoryAvatar; entered: boolean;
  /** has said who they are, a hero or a figure of their own; what was saved before there were heroes does not know it */
  chosen: boolean;
  /** of the figure of one's own making; a hero has one that comes with the game */
  picture: { key: string; url: string } | null;
}
interface Store extends Profile {
  saved: boolean;
  update(patch: Partial<StoryAvatar>): void;
  /** One of the heroes, or without one the figure of one's own making. */
  choose(hero?: string): void;
  setPicture(key: string, url: string): void;
  enter(): void;
}
const image = (v: unknown): v is string => typeof v === 'string' && v.length < 128_000 && /^data:image\/(?:webp|png);base64,[a-zA-Z0-9+/]+=*$/.test(v);
/** How the own figure looks, also while a hero walks in its place. */
const own = (a: StoryAvatar): string => appearance({ ...a, hero: undefined });
export function sanitizeProfile(value: unknown): Profile {
  const v = asObject(value), avatar = sanitizeAvatar(v.avatar), p = asObject(v.picture), key = own(avatar);
  return { avatar, entered: v.entered === true, chosen: v.chosen === true, picture: p.key === key && image(p.url) ? { key, url: p.url } : null };
}
export const useStoryAvatar = create<Store>()((set) => {
  const save = (s: Profile, patch: Partial<Profile>) => {
    const p: Profile = { avatar: s.avatar, entered: s.entered, chosen: s.chosen, picture: s.picture, ...patch };
    return { ...p, saved: writeJson(AVATAR_KEY, p) };
  };
  return {
    ...sanitizeProfile(readJson(AVATAR_KEY)), saved: true,
    update: (patch) => set((s) => {
      const avatar = sanitizeAvatar({ ...s.avatar, ...patch });
      return save(s, { avatar, picture: s.picture?.key === own(avatar) ? s.picture : null });
    }),
    choose: (hero) => {
      // the abilities of a hero only belong to them as long as they do not fight like somebody else
      if (hero) useStyle.getState().setStyle('alle');
      set((s) => save(s, { avatar: sanitizeAvatar({ ...s.avatar, hero }), chosen: true }));
    },
    setPicture: (key, url) => set((s) => key === own(s.avatar) && image(url) && key !== s.picture?.key ? save(s, { picture: { key, url } }) : s),
    enter: () => set((s) => save(s, { avatar: sanitizeAvatar({ ...s.avatar, name: s.avatar.name.trim() || 'Alex' }), entered: true, chosen: true })),
  };
});
