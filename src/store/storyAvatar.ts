import { create } from 'zustand';
import { appearance, sanitizeAvatar, type StoryAvatar } from '@/game/characters/storyAvatar';
import { asObject, readJson, writeJson } from '@/services/storage';

export const AVATAR_KEY = 'political-kombat/story-avatar/1';
interface Profile { avatar: StoryAvatar; entered: boolean; picture: { key: string; url: string } | null }
interface Store extends Profile {
  saved: boolean;
  update(patch: Partial<StoryAvatar>): void;
  setPicture(key: string, url: string): void;
  enter(): void;
}
const image = (v: unknown): v is string => typeof v === 'string' && v.length < 128_000 && /^data:image\/(?:webp|png);base64,[a-zA-Z0-9+/]+=*$/.test(v);
export function sanitizeProfile(value: unknown): Profile {
  const v = asObject(value), avatar = sanitizeAvatar(v.avatar), p = asObject(v.picture), key = appearance(avatar);
  return { avatar, entered: v.entered === true, picture: p.key === key && image(p.url) ? { key, url: p.url } : null };
}
export const useStoryAvatar = create<Store>()((set) => {
  const save = (p: Profile) => ({ ...p, saved: writeJson(AVATAR_KEY, p) });
  return {
    ...sanitizeProfile(readJson(AVATAR_KEY)), saved: true,
    update: (patch) => set((s) => {
      const avatar = sanitizeAvatar({ ...s.avatar, ...patch });
      return save({ avatar, entered: s.entered, picture: s.picture?.key === appearance(avatar) ? s.picture : null });
    }),
    setPicture: (key, url) => set((s) => key === appearance(s.avatar) && image(url) && key !== s.picture?.key ? save({ avatar: s.avatar, entered: s.entered, picture: { key, url } }) : s),
    enter: () => set((s) => save({ avatar: sanitizeAvatar({ ...s.avatar, name: s.avatar.name.trim() || 'Alex' }), entered: true, picture: s.picture })),
  };
});
