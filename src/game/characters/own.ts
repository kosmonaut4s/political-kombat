import { type Bone, Color, type Material, MathUtils, type MeshStandardMaterial, type Object3D, type SkinnedMesh, Texture, Vector3 } from 'three';
import { clothUniforms, hanging } from './cloth';
import { BLEED, type GlowUniforms, glowable, type MaterialSet } from './materials';

/**
 * Materials of a figure that brings its own along (public/assets/heroes). Every figure gets copies, so that a hit or an edge light stays its own;
 * the pictures in them belong to the model and are shared.
 */
export function ownMaterials(scene: Object3D): MaterialSet {
  const cloth = { hem: clothUniforms(), hair: clothUniforms() }, glow: GlowUniforms = { uRimC: { value: new Color(0, 0, 0) }, uHitC: { value: new Color(0, 0, 0) } };
  const byName: Record<string, Material> = {}, textures = new Set<Texture>();
  scene.traverse((o) => {
    const mesh = o as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const m = (mesh.material as MeshStandardMaterial).clone(), hair = /hair/.test(o.name), skin = /^m_skin/.test(o.name);
    for (const v of Object.values(m)) if (v instanceof Texture) textures.add(v);
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, hair ? cloth.hair : cloth.hem);
      sh.vertexShader = hanging(sh.vertexShader);
      if (skin) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${BLEED('1.0')}`);
    };
    m.customProgramCacheKey = () => `pk-own-${skin}`;
    glowable(m, glow);
    byName[o.name] = m;
  });
  return { byName, glow, cloth, textures: [...textures], dress: () => { /* one look only */ } };
}

const now = new Vector3();
/**
 * Wings, tails and ears that move by themselves: bones with the property `swing` = [degrees around x, y, z, seconds, phase from 0 to 1]. They swing
 * slowly while the figure stands and faster and wider the faster it moves.
 */
export class Swing {
  private clock = 0;
  private haste = 0;
  private was = new Vector3();
  private parts: { bone: Bone; by: readonly number[] }[];
  private body: Bone;

  static of(bones: Iterable<Bone>, body: Bone): Swing | null {
    const parts = [...bones].filter((b) => Array.isArray(b.userData.swing)).map((bone) => ({ bone, by: bone.userData.swing as number[] }));
    return parts.length ? new Swing(parts, body) : null;
  }
  private constructor(parts: Swing['parts'], body: Bone) { this.parts = parts; this.body = body; }

  step(dt: number) {
    if (dt <= 0) return;
    const fast = Math.min(1, now.setFromMatrixPosition(this.body.matrixWorld).distanceTo(this.was) / dt / 5);
    this.was.copy(now);
    this.haste += (fast - this.haste) * Math.min(1, dt * 4);
    this.clock += dt * (1 + 1.6 * this.haste);
    for (const { bone, by: [x, y, z, seconds, phase] } of this.parts) {
      const k = Math.sin((this.clock / seconds + phase) * Math.PI * 2) * (1 + 0.8 * this.haste) * MathUtils.DEG2RAD;
      bone.rotation.set(x * k, y * k, z * k);
    }
  }
}
