import { create } from 'zustand';
import { type Action, ACTIONS, DEFAULT_KEYS, DEFAULT_PAD, type KeyMap, type PadMap } from '@/game/input/actions';
import { DEFAULT_TOUCH, toCorner, TOUCH_IDS, untouched, type TouchId, type TouchSpot } from '@/game/input/touchLayout';
import type { Saving, Volumes } from '@/game/audio/AudioManager';
import { type Channel, CHANNELS } from '@/game/audio/routing';
import type { QualitySetting } from '@/game/rendering/quality';
import { asBool, asNumber, asObject, asOneOf, asStrings, readJson, writeJson } from '@/services/storage';
import { LANGUAGES, setLanguage, type Language } from '@/i18n';

export interface Settings {
  general: { language: Language };
  graphics: { quality: QualitySetting; showFps: boolean; shake: number; punch: number; distance: number; reducedMotion: boolean; liveMenu: LiveMenuSetting };
  audio: Volumes & { /** fewer voices and layers; AUTO decides by the device */ lean: Saving; announcer: boolean };
  controls: { keys: [KeyMap, KeyMap]; pad: PadMap; deadZone: number; vibration: boolean };
  touch: { scale: number; opacity: number; /** a button for the jump, beside the cross that can do it too */ jump: boolean; spots: Record<TouchId, TouchSpot> };
  game: { finishers: boolean; fictional: boolean; rounds: 1 | 2 | 3; time: 0 | 45 | 60 | 99; difficulty: number; inputDisplay: boolean; comboHints: boolean; /** passers-by may come and challenge or attack */ encounters: boolean; /** other players are met in Berlin */ online: boolean };
}
/** Moving figures behind the menus: AUTO leaves them out where they would be too much for the device or the connection. */
export type LiveMenuSetting = 'AUTO' | 'ON' | 'OFF';
const KEY = 'political-kombat/settings/1';
export const QUALITIES: readonly QualitySetting[] = ['AUTO', 'LOW', 'MEDIUM', 'HIGH', 'ULTRA'];

const prefersCalm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const defaultSettings = (): Settings => ({
  general: { language: 'de' },
  graphics: { quality: 'AUTO', showFps: false, shake: 1, punch: 1, distance: 1, reducedMotion: prefersCalm(), liveMenu: 'AUTO' },
  audio: { master: 0.85, music: 0.65, ui: 0.9, combat: 0.9, special: 0.9, ambience: 0.9, voice: 0.8, muted: false, lean: 'AUTO', announcer: false },
  controls: { keys: structuredClone(DEFAULT_KEYS), pad: structuredClone(DEFAULT_PAD), deadZone: 0.42, vibration: true },
  touch: { scale: 1, opacity: 0.85, jump: false, spots: structuredClone(DEFAULT_TOUCH) },
  game: { finishers: true, fictional: false, rounds: 2, time: 99, difficulty: 0.45, inputDisplay: true, comboHints: true, encounters: true, online: true },
});

/** The long side of the screen: phones are meant to be held sideways. */
const longSide = () => (typeof innerWidth === 'undefined' ? 0 : Math.max(innerWidth, innerHeight));

/** Rebuilds a complete, valid settings object from whatever was stored. */
export function sanitizeSettings(raw: unknown, wide = longSide()): Settings {
  const d = defaultSettings(), r = asObject(raw), n = asObject(r.general), g = asObject(r.graphics), a = asObject(r.audio), c = asObject(r.controls), t = asObject(r.touch), p = asObject(r.game);
  const keys = Array.isArray(c.keys) ? c.keys : [], pad = asObject(c.pad), old = asObject(t.spots), fresh = untouched(old), spots = fresh ? {} : old, scale = asNumber(t.scale, 1, 0.7, 1.4);
  // an action that is newer than what was stored gets its standard key, unless the player has given that key to something else
  const hush = a.master === 0 && a.muted === undefined, taken = new Set([...keys.map(asObject), pad].flatMap((o) => Object.values(o).flatMap((x): unknown[] => (Array.isArray(x) ? x : []))));
  const free = <T,>(o: Record<string, unknown>, x: Action, base: T[]): T[] => (x in o || !Object.keys(o).length ? base : base.filter((k) => !taken.has(k)));
  const keyMap = (v: unknown, base: KeyMap): KeyMap => { const o = asObject(v); return Object.fromEntries(ACTIONS.map((x) => [x, asStrings(o[x], free(o, x, base[x]))])) as KeyMap; };
  return {
    general: { language: asOneOf(n.language, LANGUAGES, 'de') },
    graphics: { quality: asOneOf(g.quality, QUALITIES, d.graphics.quality), showFps: asBool(g.showFps, false), shake: asNumber(g.shake, 1, 0, 1), punch: asNumber(g.punch, 1, 0, 1), distance: asNumber(g.distance, 1, 0.85, 1.3), reducedMotion: asBool(g.reducedMotion, d.graphics.reducedMotion), liveMenu: asOneOf(g.liveMenu, ['AUTO', 'ON', 'OFF'] as const, 'AUTO') },
    audio: {
      ...(Object.fromEntries(CHANNELS.map((c) => [c, asNumber(a[c], c === 'music' || c === 'voice' ? d.audio[c] : asNumber(a.sfx, d.audio[c], 0, 1), 0, 1)])) as Record<Channel, number>),
      // until 0.18 one slider, `sfx`, was for everything that is neither music nor voice, and "silent" meant that the master stood at 0
      master: hush ? d.audio.master : asNumber(a.master, d.audio.master, 0, 1), muted: hush || asBool(a.muted, false), lean: asOneOf(a.lean, ['AUTO', 'ON', 'OFF'] as const, 'AUTO'), announcer: asBool(a.announcer, false),
    },
    controls: {
      keys: [keyMap(keys[0], d.controls.keys[0]), keyMap(keys[1], d.controls.keys[1])],
      pad: Object.fromEntries(ACTIONS.map((x) => [x, Array.isArray(pad[x]) ? (pad[x] as unknown[]).filter((n): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 20).slice(0, 3) : free(pad, x, d.controls.pad[x])])) as PadMap,
      deadZone: asNumber(c.deadZone, d.controls.deadZone, 0.1, 0.9), vibration: asBool(c.vibration, true),
    },
    touch: {
      // 0.62 was what nobody had chosen
      scale, opacity: fresh && t.opacity === 0.62 ? d.touch.opacity : asNumber(t.opacity, d.touch.opacity, 0.15, 1), jump: asBool(t.jump, !fresh && Object.keys(old).length > 0),
      spots: Object.fromEntries(TOUCH_IDS.map((id) => { const s = asObject(spots[id]), b = DEFAULT_TOUCH[id]; return [id, toCorner(id, { x: asNumber(s.x, b.x, 0, 4000), y: asNumber(s.y, b.y, 0, 4000), ...(typeof s.left === 'boolean' && { left: s.left }) }, scale, wide)]; })) as Record<TouchId, TouchSpot>,
    },
    game: {
      finishers: asBool(p.finishers, true), fictional: asBool(p.fictional, false), rounds: asOneOf(p.rounds, [1, 2, 3] as const, 2), time: asOneOf(p.time, [0, 45, 60, 99] as const, 99),
      difficulty: asNumber(p.difficulty, d.game.difficulty, 0, 1), inputDisplay: asBool(p.inputDisplay, true), comboHints: asBool(p.comboHints, true), encounters: asBool(p.encounters, true), online: asBool(p.online, true),
    },
  };
}

interface SettingsStore extends Settings {
  patch<K extends keyof Settings>(section: K, change: Partial<Settings[K]>): void;
  bindKey(player: 0 | 1, action: Action, code: string): void;
  bindPad(action: Action, button: number): void;
  reset(section: keyof Settings): void;
}
const pickData = (s: Settings): Settings => ({ general: s.general, graphics: s.graphics, audio: s.audio, controls: s.controls, touch: s.touch, game: s.game });

export const useSettings = create<SettingsStore>()((set, get) => ({
  ...sanitizeSettings(readJson(KEY)),
  patch: (section, change) => set({ [section]: { ...get()[section], ...change } } as Partial<Settings>),
  bindKey: (player, action, code) => {
    const keys = structuredClone(get().controls.keys);
    // a key can only do one thing, so it is taken away from its old action
    for (const m of keys) for (const a of ACTIONS) m[a] = m[a].filter((c) => c !== code);
    keys[player][action] = [code];
    set({ controls: { ...get().controls, keys } });
  },
  bindPad: (action, button) => {
    const pad = structuredClone(get().controls.pad);
    for (const a of ACTIONS) pad[a] = pad[a].filter((b) => b !== button);
    pad[action] = [button];
    set({ controls: { ...get().controls, pad } });
  },
  reset: (section) => set({ [section]: defaultSettings()[section] } as Partial<Settings>),
}));
setLanguage(useSettings.getState().general.language);
useSettings.subscribe((s) => { setLanguage(s.general.language); writeJson(KEY, pickData(s)); });
