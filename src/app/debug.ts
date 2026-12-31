import type { Cutscene } from '@/game/cinematic/Cutscene';
import type { MenuStage } from '@/game/cinematic/MenuStage';
import type { PreviewView } from '@/game/rendering/PreviewView';
import type { FightSession } from '@/game/core/FightSession';
import type { AudioManager } from '@/game/audio/AudioManager';
import type { WorldSession } from '@/world/WorldSession';

declare global { interface Window { __audio?: AudioManager; __fight?: FightSession | null; __world?: WorldSession | null; __preview?: PreviewView | null; __menu?: { stage: MenuStage; /** plays on by so many seconds at once and then stands still */ step(seconds: number): void } | null; __scene?: { scene: Cutscene; /** the same for a scene of the story */ step(seconds: number): void } | null } }

/** With ?debug in the address the running fight and the stage behind the menu can be reached from the console; the browser tests use them. */
const on = import.meta.env.DEV || new URLSearchParams(location.search).has('debug');
export function exposeAudio(a: AudioManager) { if (on) window.__audio = a; }
export function exposeFight(s: FightSession | null) { if (on) window.__fight = s; }
export function exposeWorld(s: WorldSession | null) { if (on) window.__world = s; }
export function exposePreview(v: PreviewView | null) { if (on) window.__preview = v; }
export function exposeMenu(m: Window['__menu']) { if (on) window.__menu = m; }
export function exposeScene(s: Window['__scene']) { if (on) window.__scene = s; }
