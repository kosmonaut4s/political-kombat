import { Color, CustomBlending, FrontSide, Group, Matrix4, OneFactor, OneMinusSrcAlphaFactor, Quaternion, ShaderMaterial, Skeleton, SkinnedMesh, Vector3 } from 'three';
import type { CharacterModel } from '@/game/characters/CharacterModel';
import { coarse } from '@/game/characters/detail';
import { noiseTexture } from '@/game/effects/skills/noise';

export type GhostMode = 'partner' | 'echo' | 'leave';
/** The matrices come from the history of the figure, not from bones. */
class Still extends Skeleton { override update(): void { /* written by Ghosts */ } }

/** pictures that are remembered; frames by which every double lags behind, and its strength */
const KEEP = 28;
const LAG: Record<GhostMode, readonly number[]> = { partner: [7, 14], echo: [4, 8, 12], leave: [0] };
const POWER: Record<GhostMode, readonly number[]> = { partner: [0.95, 0.8], echo: [0.62, 0.38, 0.2], leave: [0.9] };
/** What is worth being drawn a second time: all of a figure but its glasses. */
const PARTS = /^m_(body|face|hands|watch|suit|skin|shoes|hair|bun)/;

const VERT = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
uniform mat4 uM; varying vec3 vN, vV, vW;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 w = uM * vec4( transformed, 1.0 );
  vN = mat3( uM ) * objectNormal; vW = w.xyz; vV = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */`
uniform vec3 uC; uniform float uA, uT, uGone; uniform sampler2D tN; varying vec3 vN, vV, vW;
void main() {
  float edge = pow( max( 0.0, 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ) ), 1.7 );
  vec4 n = textureLod( tN, vec2( vW.x * 0.45 + vW.z * 0.3, vW.y * 0.4 - uT * 0.45 ), 0.0 ); if ( n.b < uGone * 1.15 - 0.1 ) discard;
  float burn = exp( - abs( n.b - uGone * 1.15 + 0.1 ) * 22.0 ) * step( 0.01, uGone ), lines = 0.82 + 0.18 * sin( vW.y * 120.0 - uT * 16.0 );
  float f = ( edge * 1.25 + 0.1 + 0.24 * n.b * n.b + burn * 1.4 ) * lines * uA;
  gl_FragColor = vec4( uC * f * 1.9, clamp( 0.2 * uA + f * 0.3, 0.0, 0.7 ) );
}`;

interface Double { group: Group; skeletons: Still[]; mat: ShaderMaterial; m: Matrix4; a: number }
const alike = (a: Skeleton, b: Skeleton) => a.bones.length === b.bones.length && a.bones.every((x, i) => x === b.bones[i]);
const c = new Vector3(), t1 = new Matrix4(), r1 = new Matrix4(), q = new Quaternion(), UP = new Vector3(0, 1, 0);

/**
 * Doubles of a figure made of light: partners that attack along with it, echoes of a dash, the shell somebody leaves behind who
 * vanishes. They wear the same geometry and repeat movements the figure has really made, a few frames late.
 */
export class Ghosts {
  readonly group = new Group();
  private doubles: Double[] = [];
  /** the body and the hands each hang on bones of their own */
  private sources: Skeleton[] = [];
  private past: { tick: number; m: Float32Array[]; x: number; z: number }[] = [];
  private head = -1;
  private count = 0;
  private tick = 0;
  private mode: GhostMode | null = null;
  private left = 0;
  private time = { value: 0 };
  private make: () => Double;

  constructor(model: CharacterModel, accent: string, most: number) {
    const meshes: SkinnedMesh[] = [];
    model.root.traverse((o) => { const s = o as SkinnedMesh; if (s.isSkinnedMesh && PARTS.test(s.name)) meshes.push(s); });
    const at = meshes.map(({ skeleton }) => { const k = this.sources.findIndex((s) => alike(s, skeleton)); return k < 0 ? this.sources.push(skeleton) - 1 : k; });
    this.make = () => {
      const m = new Matrix4(), mat = new ShaderMaterial({
        uniforms: { uC: { value: new Color(accent) }, uA: { value: 0 }, uGone: { value: 0 }, uT: this.time, uM: { value: m }, tN: { value: noiseTexture() } }, vertexShader: VERT, fragmentShader: FRAG,
        transparent: true, depthWrite: false, side: FrontSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true,
      });
      const skeletons = this.sources.map((s) => new Still(s.bones, s.boneInverses)), group = new Group();
      for (const [j, s] of meshes.entries()) { const g = new SkinnedMesh(s.geometry, mat); g.name = s.name; g.bind(skeletons[at[j]], s.bindMatrix); g.frustumCulled = false; g.renderOrder = 20; coarse(g); group.add(g); }
      group.visible = false; this.group.add(group); return { group, skeletons, mat, m, a: 0 };
    };
    this.adapt(most);
    for (let i = 0; i < KEEP; i++) this.past.push({ tick: 0, m: this.sources.map((s) => new Float32Array(s.bones.length * 16)), x: 0, z: 0 });
  }

  /** How many there can be at most; those that are to be seen stay. */
  adapt(most: number) { while (this.doubles.length < most) this.doubles.push(this.make()); for (const d of this.doubles.splice(most)) this.drop(d); }
  private drop(d: Double) { d.group.removeFromParent(); d.mat.dispose(); for (const s of d.skeletons) s.dispose(); }

  /** Pale colours are toned down, otherwise a yellow double would look like a solid body. */
  tint(color: Color) { const k = 1.15 / (0.55 + 0.21 * color.r + 0.72 * color.g + 0.07 * color.b); for (const d of this.doubles) (d.mat.uniforms.uC.value as Color).copy(color).multiplyScalar(k); }

  /**
   * `mode` while an attack with doubles runs, otherwise null; `w` its strength, `jumped` true in the picture in which the figure appears
   * somewhere else. `df` are the frames that passed for the figure, `x` and `z` its place, `dir` its direction.
   */
  update(mode: GhostMode | null, w: number, jumped: boolean, df: number, dt: number, x: number, z: number, dir: 1 | -1) {
    this.time.value += dt;
    if (mode && mode !== this.mode) { this.mode = mode; this.count = 0; this.head = -1; this.left = 0; }
    if (!this.mode) return;
    if (mode && (df > 0 || !this.count)) { if (jumped && mode === 'leave') this.left = 1; else if (!this.left) this.record(x, z, df); }
    let seen = false;
    for (const [i, d] of this.doubles.entries()) {
      const lag = LAG[this.mode][i], power = POWER[this.mode][i] ?? 0;
      if (lag !== undefined && this.count) {
        if (this.mode === 'leave') {
          // the shell stays where it was, drifts up and falls apart
          if (this.left > 0) { if (i === 0) this.left = Math.max(0, this.left - dt * 1.7); if (this.left > 0.98 - dt * 1.7) this.show(d, 0); d.a = Math.min(power, this.left * 1.6); d.mat.uniforms.uGone.value = 1 - this.left; d.m.makeTranslation(0, 0.16 * (1 - this.left), 0); }
        } else {
          const goal = mode ? w * power : 0;
          if (goal > 0.01) { const p = this.show(d, lag); this.place(d.m, p.x, p.z, i, dir); }
          d.mat.uniforms.uGone.value = mode ? 0 : Math.min(1, (d.mat.uniforms.uGone.value as number) + dt * 4);
          d.a += (goal - d.a) * (1 - Math.exp(-dt * (goal > d.a ? 24 : 9)));
        }
      }
      d.mat.uniforms.uA.value = d.a; d.group.visible = d.a > 0.02 && this.count > 0; seen ||= d.group.visible;
    }
    if (!mode && !seen) this.mode = null;
  }

  private record(x: number, z: number, df: number) {
    this.tick += df; this.head = (this.head + 1) % KEEP; this.count = Math.min(KEEP, this.count + 1);
    const p = this.past[this.head]; p.tick = this.tick; p.x = x; p.z = z; for (const [i, s] of this.sources.entries()) { s.update(); p.m[i].set(s.boneMatrices!.subarray(0, p.m[i].length)); }
  }
  /** Puts a double into the pose of `lag` frames ago. */
  private show(d: Double, lag: number) {
    let k = this.head;
    for (let n = 1; n < this.count; n++) { if (this.tick - this.past[k].tick >= lag) break; k = (k + KEEP - 1) % KEEP; }
    for (const [i, s] of d.skeletons.entries()) { s.boneMatrices!.set(this.past[k].m[i]); if (s.boneTexture) s.boneTexture.needsUpdate = true; }
    return this.past[k];
  }
  /** Partners stand at both sides, a step back, and turn towards the opponent in the middle. */
  private place(m: Matrix4, x: number, z: number, i: number, dir: number) {
    if (this.mode !== 'partner') { m.identity(); return; }
    const side = i % 2 ? 1 : -1; c.set(x, 0, z);
    m.makeTranslation(x + dir * (0.04 + 0.1 * i), 0, z + side * 0.46).multiply(r1.makeRotationFromQuaternion(q.setFromAxisAngle(UP, side * dir * 0.24))).multiply(t1.makeTranslation(-c.x, 0, -c.z));
  }

  dispose() { this.group.removeFromParent(); for (const d of this.doubles) this.drop(d); }
}
