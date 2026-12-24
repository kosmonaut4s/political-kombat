import { type Bone, Group, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { PoseRig } from '@/game/animation/PoseRig';
import { mirrorPose, POSE_SIZE, type Pose } from '@/game/animation/pose';
import { loadModel, releaseTexture } from '@/game/engine/assets';
import { applyOutfit, createMaterials, type MaterialSet } from './materials';
import type { CharacterConfig } from './types';

export interface Expression { angry: number; pain: number; smile: number; blink: number; open: number }
export const NEUTRAL_FACE: Expression = { angry: 0, pain: 0, smile: 0, blink: 0, open: 0 };

/** A loaded, dressed and posable fighter. */
export class CharacterModel {
  readonly root = new Group();
  readonly rig: PoseRig;
  readonly height: number;
  readonly config: CharacterConfig;
  private mats: MaterialSet;
  private faces: Mesh[] = [];
  private bones = new Map<string, Bone>();
  private mirrored: Pose = new Float32Array(POSE_SIZE);
  private outfit: number;

  static async load(config: CharacterConfig, outfit = 0, detail = true): Promise<CharacterModel> {
    const o = config.outfits[outfit % config.outfits.length];
    const [gltf, mats] = await Promise.all([loadModel(config.model), createMaterials(config.look, o, detail)]);
    return new CharacterModel(config, SkeletonUtils.clone(gltf.scene), mats, outfit % config.outfits.length);
  }

  private constructor(config: CharacterConfig, scene: Object3D, mats: MaterialSet, outfit: number) {
    this.config = config;
    this.mats = mats;
    this.outfit = outfit;
    this.root.add(scene);
    let height = 1.75;
    scene.traverse((o) => {
      if (typeof o.userData.height === 'number') height = o.userData.height as number;
      if ((o as Bone).isBone) this.bones.set(o.name, o as Bone);
      const m = o as SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const name = o.name.replace(/^m_/, '').replace(/_\d+$/, '');
      const mat = mats.byName[name];
      if (mat) m.material = mat;
      m.castShadow = !['brows', 'lashes', 'eyes', 'teeth', 'stubble', 'crop'].includes(name);
      m.receiveShadow = true;
      m.frustumCulled = false; // the bind-pose bounds are useless during acrobatics
      if (name === 'brows') m.renderOrder = 1;
      if (name === 'lashes') m.renderOrder = 2;
      if (m.morphTargetInfluences?.length) this.faces.push(m);
    });
    this.height = height;
    this.rig = new PoseRig(scene, height);
  }

  /** edge light and impact flash */
  get glow() { return this.mats.glow; }
  get outfitIndex(): number { return this.outfit; }

  setOutfit(i: number) {
    this.outfit = i % this.config.outfits.length;
    const o = this.config.outfits[this.outfit];
    applyOutfit(this.mats.suit, o, this.config.look);
    this.mats.shoes.color.set(o.shoes);
  }

  setPose(p: Pose, mirror: boolean) { this.rig.apply(mirror ? mirrorPose(this.mirrored, p) : p); }

  setFace(e: Expression) {
    for (const m of this.faces) {
      const d = m.morphTargetDictionary!, w = m.morphTargetInfluences!;
      for (const k in e) if (d[k] !== undefined) w[d[k]] = e[k as keyof Expression];
    }
  }

  bone(name: string): Bone { return this.bones.get(name)!; }

  dispose() {
    this.root.removeFromParent();
    for (const m of Object.values(this.mats.byName)) m.dispose();
    for (const t of this.mats.textures) releaseTexture(t);
    this.root.traverse((o) => { const s = (o as SkinnedMesh).skeleton; if (s) s.dispose(); });
  }
}
