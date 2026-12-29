import { type Bone, Group, Matrix4, type Mesh, type Object3D, type SkinnedMesh, type Texture, type Vector3 } from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { type Measures, PoseRig } from '@/game/animation/PoseRig';
import { mirrorPose, POSE_SIZE, type Pose } from '@/game/animation/pose';
import { loadModel, releaseModel, releaseTexture } from '@/game/engine/assets';
import type { QualityProfile } from '@/game/rendering/quality';
import { Cloth, hangHair, hangJacket } from './cloth';
import { Detail } from './detail';
import { loadHands, wearHands } from './hands';
import { createMaterials, type MaterialSet } from './materials';
import { Swing, ownMaterials } from './own';
import { createSculptMaterials, SculptEyes, type SculptInfo, type SculptSet } from './sculpt';
import type { CharacterConfig, Outfit } from './types';
import { wearWatch } from './watch';

/** Null for a figure that brings its own materials along: they are the same on every quality level. */
const materialsOf = async (c: CharacterConfig, o: Outfit, q: QualityProfile, worn?: MaterialSet): Promise<MaterialSet | null> => ('iris' in c.look ? createSculptMaterials(c.id, c.look, o, q, worn as SculptSet | undefined) : 'own' in c.look ? null : createMaterials(c.look, o, q.detail, worn));
const partOf = (o: Object3D) => o.name.replace(/^m_/, '').replace(/_\d+$/, '');
function drop(mats: MaterialSet) { for (const m of Object.values(mats.byName)) m.dispose(); for (const t of mats.textures) releaseTexture(t); }
/** New clothes of a figure that have been made ready: put on in one step, or thrown away. */
export interface Change { textures: readonly Texture[]; wear(): void; drop(): void }

export interface Expression { angry: number; pain: number; smile: number; blink: number; open: number }
export const NEUTRAL_FACE: Expression = { angry: 0, pain: 0, smile: 0, blink: 0, open: 0 };

/** A loaded, dressed and posable fighter. */
export class CharacterModel {
  readonly root = new Group();
  readonly rig: PoseRig;
  readonly height: number;
  readonly config: CharacterConfig;
  /** hems and long hair */
  readonly cloth: Cloth;
  /** drawn eyes, only for sculpted figures */
  readonly eyes: SculptEyes | null = null;
  private mats: MaterialSet;
  private detail: Detail;
  private faces: Mesh[] = [];
  private bones = new Map<string, Bone>();
  private mirrored: Pose = new Float32Array(POSE_SIZE);
  private outfit: number;
  /** wings, tails and ears that move by themselves */
  private swing: Swing | null;
  private gone = false;

  static async load(config: CharacterConfig, outfit: number, q: QualityProfile): Promise<CharacterModel> {
    const n = outfit % config.outfits.length, o = config.outfits[n], look = config.look;
    try {
      const [gltf, mats, hands] = await Promise.all([loadModel(config.model), materialsOf(config, o, q), 'iris' in look ? loadHands() : null]);
      // the model itself gets them, so all figures made of it share them
      if (hands && 'iris' in look) { wearHands(gltf.scene, hands, look.hands); if (look.watch) wearWatch(gltf.scene, look.watch); }
      const scene = SkeletonUtils.clone(gltf.scene);
      if ('cut' in look && look.cut !== undefined) {
        const unused: Object3D[] = [];
        scene.traverse((m) => {
          const hair = /^m_hair_(\d+)$/.exec(m.name), garment = /^m_(?:suit|skin)_(\d+)$/.exec(m.name);
          if ((hair && Number(hair[1]) !== look.hairPart) || (garment && Number(garment[1]) !== look.cut)) unused.push(m);
        });
        for (const m of unused) m.removeFromParent();
      }
      return new CharacterModel(config, scene, mats ?? ownMaterials(scene), n);
    } catch (e) { releaseModel(config.model); throw e; }
  }

  private constructor(config: CharacterConfig, scene: Object3D, mats: MaterialSet, outfit: number) {
    this.config = config;
    this.mats = mats;
    this.outfit = outfit;
    this.root.add(scene);
    let height = 1.75, info: SculptInfo | null = null;
    const bind = new Map<string, Matrix4>(), body: SkinnedMesh[] = [];
    scene.traverse((o) => {
      if (typeof o.userData.height === 'number') height = o.userData.height as number;
      if (o.userData.face) info = o.userData as unknown as SculptInfo;
      if ((o as Bone).isBone) this.bones.set(o.name, o as Bone);
      const m = o as SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const name = partOf(o);
      body.push(m);
      const mat = mats.byName[o.name] ?? mats.byName[name];
      if (mat) m.material = mat;
      m.castShadow = !['brows', 'lashes', 'eyes', 'teeth', 'stubble', 'crop', 'glasses'].includes(name);
      m.receiveShadow = true;
      if (name === 'brows') m.renderOrder = 1;
      if (name === 'lashes') m.renderOrder = 2;
      if (m.morphTargetInfluences?.length) this.faces.push(m);
      if (!bind.size) for (const [i, b] of m.skeleton.bones.entries()) bind.set(b.name, m.skeleton.boneInverses[i].clone().invert());
    });
    this.height = height;
    this.rig = new PoseRig(scene, height, bind);
    const known = scene.userData.measures as Measures | undefined, trunk = body.filter((m) => !/^m_(hands|watch)$/.test(m.name));
    // wings, horns and capes (m_x_…) are no part of the body that arms and legs keep out of
    if (known) this.rig.know(known); else this.rig.measure(trunk.filter((m) => !m.name.startsWith('m_x_')));
    this.rig.arms.fingers.vary([...config.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7));
    const y = (name: string) => bind.get(name)!.elements[13];
    for (const m of trunk) if (/^m_suit/.test(m.name)) hangJacket(m, y('pelvis') + 0.07); else if (/^m_hair/.test(m.name)) hangHair(m.geometry, y('neck_01'));
    this.detail = new Detail(body);
    this.cloth = new Cloth(trunk, (name) => this.bone(name), bind, mats.cloth.hem, mats.cloth.hair);
    this.swing = Swing.of(this.bones.values(), this.bone('pelvis'));
    if (info) this.eyes = new SculptEyes((mats as SculptSet).uniforms, info, this.bone('head'), bind);
  }

  get textures(): readonly Texture[] { return this.mats.textures; }
  /** edge light and impact flash */
  get glow() { return this.mats.glow; }
  get outfitIndex(): number { return this.outfit; }

  setOutfit(i: number) {
    this.outfit = i % this.config.outfits.length;
    this.mats.dress(this.config.outfits[this.outfit]);
  }

  /** The same figure with the pictures and materials of another quality level. */
  async change(q: QualityProfile): Promise<Change> {
    const mats = await materialsOf(this.config, this.config.outfits[this.outfit], q, this.mats);
    if (!mats) return { textures: [], drop: () => {}, wear: () => {} };
    return { textures: mats.textures, drop: () => drop(mats), wear: () => {
      const old = this.mats; this.mats = mats;
      this.root.traverse((o) => { const m = o as SkinnedMesh, mat = m.isSkinnedMesh && mats.byName[partOf(o)]; if (mat) m.material = mat; });
      mats.dress(this.config.outfits[this.outfit]);
      drop(old);
    } };
  }

  setPose(p: Pose, mirror: boolean, dt = 0) { this.rig.apply(mirror ? mirrorPose(this.mirrored, p) : p, dt); }

  setFace(e: Expression) {
    for (const m of this.faces) {
      const d = m.morphTargetDictionary!, w = m.morphTargetInfluences!;
      for (const k in e) if (d[k] !== undefined) w[d[k]] = e[k as keyof Expression];
    }
    this.eyes?.lids(e.blink, Math.min(1, e.angry * 0.75 + e.pain * 0.85 + e.smile * 0.45), Math.max(0, e.open - e.pain) * 0.6);
  }

  /** Eyes, cloth and the bounds of the figure. Needs world matrices of the current pose; `dt` = 0 while the fight is frozen, `floor` is its height in the space of the figure. */
  updateMotion(target: Vector3, driftX: number, driftY: number, dt: number, floor?: number) {
    this.eyes?.look(target, driftX, driftY);
    this.cloth.step(dt, floor);
    this.swing?.step(dt);
    this.detail.follow(this.bone('pelvis'));
  }

  bone(name: string): Bone { return this.bones.get(name)!; }

  /** Once is enough: what it shares with others is counted, and a second time would be taken from them. */
  dispose() {
    if (this.gone) return;
    this.gone = true;
    this.root.removeFromParent();
    drop(this.mats);
    this.root.traverse((o) => { const s = (o as SkinnedMesh).skeleton; if (s) s.dispose(); });
    releaseModel(this.config.model);
  }
}
