import type { Color, DirectionalLight, Fog, FogExp2, Group, Object3D, Texture, WebGLRenderer } from 'three';
import type { AmbienceId, MusicId, SfxId } from '@/game/audio/AudioManager';
import type { PlanarReflection } from '@/game/rendering/PlanarReflection';
import type { PostParams } from '@/game/rendering/PostPipeline';
import type { QualityProfile } from '@/game/rendering/quality';

export type ArenaId = 'regierungsviertel' | 'bundestag' | 'kanzleramt' | 'brandenburg' | 'tvstudio' | 'presse';

export interface ArenaMeta {
  id: ArenaId;
  name: string;
  place: string;
  description: string;
  /** one-line lighting preview for the selection screen */
  light: string;
  accent: string;
  /** wet ground: spray instead of dust */
  wet: boolean;
  music: MusicId;
  ambience: AmbienceId;
  /** how a shoe sounds on this floor */
  step: SfxId;
}

export interface ArenaContext {
  renderer: WebGLRenderer;
  q: QualityProfile;
  reflection: PlanarReflection | null;
}

export interface ArenaUpdate {
  /** seconds */
  t: number;
  dt: number;
  /** horizontal centre between the fighters */
  focusX: number;
  /** 0..1, rises with heavy hits, knock-outs and finishers; crowds and lights react to it */
  excitement: number;
}

export interface ArenaInstance {
  root: Group;
  /** surfaces that must not appear in their own mirror image */
  floor: Object3D[];
  environment: Texture;
  envIntensity: number;
  background: Color | null;
  fog: Fog | FogExp2 | null;
  /** shadow-casting light; its direction is constant, the position follows the fighters */
  key: DirectionalLight;
  keyOffset: [number, number, number];
  post: Partial<PostParams>;
  /** look = vertical offset of the framing in metres */
  camera: { height: number; look: number; minDist: number; fov: number };
  /** set by the view; arenas use it for thunder, camera shutters and similar */
  onSound: ((id: SfxId, gain?: number, pan?: number) => void) | null;
  update(u: ArenaUpdate): void;
  dispose(): void;
}

export type ArenaFactory = (ctx: ArenaContext) => Promise<ArenaInstance>;
