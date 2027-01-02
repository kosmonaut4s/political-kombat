import { asObject, asOneOf, writeJson } from '@/services/storage';
import { joinWalk } from '@/world/city/life';
import { sanitizeEnergy, useEnergy } from './energy';
import { START } from '@/world/guide/poll';
import { sanitizeGuide, useGuide } from './guide';
import { sanitizeProgress, useProgress } from './progress';
import { sanitizeScenes, useScenes } from './scenes';
import { AVATAR_KEY, sanitizeProfile, useStoryAvatar } from './storyAvatar';
import { knownStyle, useStyle } from './style';
import { sanitizeWallet, useWallet } from './wallet';

/** How far somebody has come in the whole game. Settings are not part of it: they belong to the device. */
export function readSave(raw: unknown, now = Date.now()) {
  const r = asObject(raw), { avatar, entered, chosen } = sanitizeProfile(r.avatar);
  return { progress: sanitizeProgress(r.progress), wallet: sanitizeWallet(r.wallet), energy: sanitizeEnergy(r.energy, now), scenes: sanitizeScenes(r.scenes), guide: sanitizeGuide(r.guide), avatar: { avatar, entered, chosen }, style: knownStyle(r.style) };
}
export type SaveGame = ReturnType<typeof readSave>;
/** The picture of the own figure stays behind: it is large, and every device draws it for itself. */
export const takeSave = (): SaveGame => readSave({ progress: useProgress.getState(), wallet: useWallet.getState(), energy: useEnergy.getState(), scenes: useScenes.getState(), guide: useGuide.getState(), avatar: useStoryAvatar.getState(), style: useStyle.getState().style });

export function putSave(s: SaveGame): void {
  useProgress.setState(s.progress); if (!useWallet.getState().server) useWallet.setState(s.wallet); useEnergy.setState(s.energy); useScenes.setState(s.scenes); useGuide.setState(s.guide);
  const p = sanitizeProfile({ ...s.avatar, picture: useStoryAvatar.getState().picture });
  useStoryAvatar.setState({ ...p, saved: writeJson(AVATAR_KEY, p) });
  if (useStyle.getState().style !== s.style) useStyle.getState().setStyle(s.style);
}
const both = (a: readonly string[], b: readonly string[]): string[] => [...new Set([...a, ...b])];
/** Two ways of the same player, played apart: nothing that was reached is lost. What can be spent (credits, energy) and the figure are those of `now`. */
export function mergeSaves(now: SaveGame, other: SaveGame): SaveGame {
  const a = now.progress, b = other.progress, top = (k: 'fights' | 'wins' | 'finishers' | 'combo' | 'tournaments' | 'story') => Math.max(a[k], b[k]);
  return {
    ...now,
    progress: {
      fights: top('fights'), wins: top('wins'), finishers: top('finishers'), combo: top('combo'), tournaments: top('tournaments'), story: top('story'), survival: b.survival.best > a.survival.best ? b.survival : a.survival,
      arcade: Object.fromEntries(both(Object.keys(a.arcade), Object.keys(b.arcade)).map((id) => [id, Math.max(a.arcade[id] ?? 0, b.arcade[id] ?? 0)])),
    },
    scenes: { arrived: now.scenes.arrived || other.scenes.arrived, finale: now.scenes.finale || other.scenes.finale, met: both(now.scenes.met, other.scenes.met), beaten: both(now.scenes.beaten, other.scenes.beaten), films: both(now.scenes.films, other.scenes.films) },
    guide: { found: both(now.guide.found, other.guide.found), shown: both(now.guide.shown, other.guide.shown), seen: both(now.guide.seen, other.guide.seen), done: both(now.guide.done, other.guide.done), light: now.guide.light || other.guide.light ? Object.fromEntries(both(Object.keys(now.guide.light ?? {}), Object.keys(other.guide.light ?? {})).map((id) => [id, Math.max(now.guide.light?.[id] ?? 0, other.guide.light?.[id] ?? 0)])) : null, walked: joinWalk(now.guide.walked, other.guide.walked), tips: Math.max(now.guide.tips, other.guide.tips), jobs: Math.max(now.guide.jobs, other.guide.jobs), tale: Math.max(now.guide.tale, other.guide.tale), bags: both(now.guide.bags, other.guide.bags), hunts: Math.max(now.guide.hunts, other.guide.hunts), /* it goes up and down: a device on which nobody has done anything yet knows nothing of it */ poll: now.guide.poll === START ? other.guide.poll : now.guide.poll, sunday: Math.max(now.guide.sunday, other.guide.sunday), arenas: Object.fromEntries(both(Object.keys(now.guide.arenas), Object.keys(other.guide.arenas)).map((id) => { const a = now.guide.arenas[id], b = other.guide.arenas[id]; return [id, { wins: Math.max(a?.wins ?? 0, b?.wins ?? 0), day: Math.max(a?.day ?? 0, b?.day ?? 0) }]; })) },
  };
}
/** Calls back whenever something of it changes. */
export const watchSave = (on: () => void): void => { for (const s of [useProgress, useWallet, useEnergy, useScenes, useGuide, useStoryAvatar, useStyle]) (s as { subscribe(f: () => void): unknown }).subscribe(on); };
export const asProblem = (v: unknown) => asOneOf(v, [null, 'taken', 'login'] as const, null);
