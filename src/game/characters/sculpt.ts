import { type Bone, Color, DoubleSide, Matrix3, Matrix4, MeshStandardMaterial, Quaternion, Vector3, Vector4 } from 'three';
import { loadTexture } from '@/game/engine/assets';
import type { QualityProfile } from '@/game/rendering/quality';
import { type ClothUniforms, clothUniforms, hanging } from './cloth';
import { handMaterial } from './hands';
import { BLEED, type GlowUniforms, glowable, type MaterialSet } from './materials';
import type { Outfit, SculptLook } from './types';
import { watchMaterial } from './watch';

/** Opening of one eye in the face frame: millimetres, x to the figure's left, y up, z out of the face. Lid curves are in units of `half`. */
export interface EyeInfo { center: [number, number, number]; half: number; tilt: number; upper: [number, number, number]; lower: [number, number, number]; radius: number }
/** Written by tools/characters/sculpt/export.py: `frame` maps bind-pose metres to the face frame (3x4, row by row). */
export interface FaceInfo { frame: number[]; eyes: { l: EyeInfo; r: EyeInfo } }
export interface SculptInfo { face: FaceInfo; tint: [number, number] }

const DEG = Math.PI / 180;

/** Uniforms that change while the figure moves. */
export interface SculptUniforms {
  uFrame: { value: Matrix4 };
  uEyeC: { value: Vector4[] }; uEyeU: { value: Vector4[] }; uEyeL: { value: Vector4[] };
  /** gaze in radians: x to the figure's left, y up */
  uGaze: { value: Vector4 };
  /** blink, squint, wide */
  uLid: { value: Vector3 };
  uIris: { value: Color }; uLash: { value: number };
  /** face axes in world space */
  uFaceWorld: { value: Matrix3 };
  uMain: { value: Color }; uSecond: { value: Color }; uDye: { value: Vector4 };
}

const EYE_GLSL = /* glsl */ `
  uniform vec4 uEyeC[ 2 ], uEyeU[ 2 ], uEyeL[ 2 ]; uniform vec4 uGaze; uniform vec3 uLid, uIris; uniform float uLash; uniform mat3 uFaceWorld;
  varying vec3 vFace;
  vec4 pkEye = vec4( 0.0 ); float pkWet = 0.0; // normal in the face frame with its share; how much of it is the eye itself
  void pkDrawEyes( inout vec3 col ) {
    for ( int i = 0; i < 2; i ++ ) {
      vec4 C = uEyeC[ i ], U = uEyeU[ i ], L = uEyeL[ i ];
      vec2 p = ( vFace.xy - C.xy ) / C.z;
      if ( abs( p.x ) > 1.3 || abs( p.y ) > 1.1 || vFace.z > U.w + 11.0 || vFace.z < U.w - 22.0 ) continue;
      float y = p.y - C.w * p.x, b = max( 0.0, 1.0 - p.x * p.x ), aa = fwidth( p.y ) * 0.8 + 0.006;
      float open = b * ( U.x + U.y * p.x + U.z * p.x * p.x ), low = b * ( L.x + L.y * p.x + L.z * p.x * p.x );
      open += b * 0.09 * uLid.z;
      float under = low; low += ( open - low ) * 0.24 * uLid.y;
      float up = mix( open - ( open - low ) * 0.24 * uLid.y, low + 0.015, uLid.x );
      float inside = smoothstep( - aa, aa, up - y ) * smoothstep( - aa, aa, y - low ) * step( abs( p.x ), 1.0 );
      if ( inside > 0.0 ) {
        float inner = i == 0 ? - p.x : p.x; // 0 = left eye, its nose side lies towards -x
        vec2 mm = vFace.xy - C.xy, g = uGaze.xy;
        vec2 ic = vec2( 12.0 * sin( g.x ), 12.0 * sin( g.y ) + C.z * ( 0.56 * U.x + 0.44 * L.x ) );
        vec2 d = mm - ic; d /= vec2( max( 0.6, cos( g.x ) ), max( 0.6, cos( g.y ) ) );
        float r = length( d ) / L.w, a = atan( d.y, d.x ), pa = fwidth( r ) + 0.02;
        float fibre = 0.86 + 0.16 * sin( a * 19.0 + 2.2 * sin( a * 7.0 + float( i ) ) ) * smoothstep( 0.3, 0.6, r ) + 0.10 * sin( a * 43.0 );
        vec3 iris = uIris * fibre * mix( 1.35, 0.8, smoothstep( 0.35, 0.95, r ) );
        iris = mix( iris, iris * vec3( 1.25, 1.05, 0.75 ), 1.0 - smoothstep( 0.38, 0.6, r ) );
        iris *= 1.0 - 0.75 * smoothstep( 0.78, 1.0, r );
        iris = mix( vec3( 0.004 ), iris, smoothstep( 0.40 - pa, 0.40 + pa, r ) );
        vec3 white = vec3( 0.60, 0.565, 0.53 ) * ( 1.0 - 0.42 * dot( mm, mm ) / ( C.z * C.z ) );
        white = mix( white, vec3( 0.42, 0.16, 0.13 ), smoothstep( 0.74, 0.98, inner ) );
        vec3 e = mix( iris, white, smoothstep( 1.0 - pa, 1.0 + pa * 1.4, r ) );
        e *= mix( 0.34, 1.0, smoothstep( 0.0, 0.26, up - y ) ) * mix( 0.75, 1.0, smoothstep( 0.0, 0.1, y - low ) );
        // catch light, keeps the look alive even from far away
        e += vec3( 0.55 ) * ( 1.0 - smoothstep( 0.55, 1.05, length( mm - ic * 0.55 - vec2( 1.5, C.z * 0.5 * ( U.x + L.x ) + 1.9 ) ) ) );
        col = mix( col, e, inside );
        vec3 n = vec3( mm / 12.5, 0.0 ); n.xy += d / L.w * 0.16 * ( 1.0 - smoothstep( 0.8, 1.05, r ) ); n.z = sqrt( max( 0.1, 1.0 - dot( n.xy, n.xy ) ) );
        pkEye = vec4( normalize( n ), inside ); pkWet = inside;
      }
      // a lid is as round as the eye under it; the relief of the skin still shows the eye of the model there
      float lid = smoothstep( 0.0, 0.14, open - y ) * smoothstep( 0.0, 0.14, y - under ) * ( 1.0 - inside );
      if ( lid > pkEye.w ) { vec3 n = vec3( ( vFace.xy - C.xy ) / 16.0, 0.0 ); n.z = sqrt( max( 0.1, 1.0 - dot( n.xy, n.xy ) ) ); pkEye = vec4( normalize( n ), lid ); }
      // lash lines and the crease of the open lid
      float edge = 1.0 - smoothstep( 0.92, 1.12, abs( p.x ) );
      float lash = ( 1.0 - smoothstep( 0.0, 0.055 * uLash + aa, abs( y - up - 0.02 ) ) ) * edge;
      float rim = ( 1.0 - smoothstep( 0.0, 0.03 + aa, abs( y - low + 0.012 ) ) ) * edge * 0.38;
      float fold = ( 1.0 - smoothstep( 0.02, 0.10, abs( y - open - 0.17 * sqrt( b ) ) ) ) * edge * 0.30 * ( 1.0 - uLid.x );
      col *= 1.0 - 0.86 * lash; col *= 1.0 - rim; col *= 1.0 - fold * vec3( 0.7, 0.85, 0.9 );
    }
  }`;

function sculptMaterial(maps: { map: MeshStandardMaterial['map']; normal: MeshStandardMaterial['normalMap']; mask: MeshStandardMaterial['roughnessMap'] }, u: SculptUniforms & ClothUniforms, face: boolean): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ map: maps.map, normalMap: maps.normal, roughnessMap: maps.mask, roughness: 1, metalness: 0, side: DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    if (face) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uFrame; varying vec3 vFace;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = ( uFrame * vec4( position, 1.0 ) ).xyz;');
    } else sh.vertexShader = hanging(sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uMain, uSecond; uniform vec4 uDye;${face ? EYE_GLSL : ' varying vec3 vRest;'}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 pkMask = texture2D( roughnessMap, vRoughnessMapUv ).rgb;
        float pkLum = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, uMain * clamp( pow( max( pkLum / uDye.z, 0.0 ), 0.8 ), 0.25, 2.2 ), pkMask.r * uDye.x );
        diffuseColor.rgb = mix( diffuseColor.rgb, uSecond * clamp( pow( max( pkLum / uDye.w, 0.0 ), 0.8 ), 0.25, 2.2 ), pkMask.b * uDye.y );
        ${face ? 'pkDrawEyes( diffuseColor.rgb );' : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp( pkMask.g * 1.02, 0.22, 1.0 );
        roughnessFactor = max( roughnessFactor, 0.8 * pkMask.r ); // the modelled cloth is as shiny as leather
        ${face ? 'roughnessFactor = mix( roughnessFactor, 0.09, pkWet );' : ''}`)
      // Under a raised arm the cloth is stretched far and turns other than its bones do. Where it is much wider than in the delivered pose, or
      // folded over, and the normal it carries along looks away from it, the surface itself decides; without this, stains of light and dark
      // appear in the armpit.
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        ${face ? '' : `vec3 pkFlat = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) );
        float pkArea = max( length( pkFlat ), 1e-12 ), pkWide = ( gl_FrontFacing ? smoothstep( 2.0, 3.5, pkArea / max( length( cross( dFdx( vRest ), dFdy( vRest ) ) ), 1e-12 ) ) : 1.0 ) * max( pkMask.r, pkMask.b );
        pkFlat /= pkArea;
        normal = normalize( mix( pkFlat, normal, max( 1.0 - pkWide, smoothstep( 0.1, 0.55, dot( pkFlat, normal ) ) ) ) );
        #ifdef USE_NORMALMAP_TANGENTSPACE
          tbn = getTangentFrame( - vViewPosition, normal, vNormalMapUv ); tbn[0] *= faceDirection; tbn[1] *= faceDirection;
        #endif`}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${face ? 'if ( pkEye.w > 0.0 ) normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( uFaceWorld * pkEye.xyz, 0.0 ) ).xyz ), pkEye.w ) );' : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
${BLEED('smoothstep( 0.05, 0.22, diffuseColor.r - diffuseColor.b ) * ( 1.0 - max( pkMask.r, pkMask.b ) )')}`)
      // soft fuzz at grazing angles, typical for wool
      .replace('#include <opaque_fragment>', `
        float pkFuzz = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 4.0 ) * max( pkMask.r, pkMask.b );
        outgoingLight += diffuseColor.rgb * pkFuzz * 0.35 * ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + 0.02 );
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `pk-sculpt-${face}-${!!maps.normal}`;
  return mat;
}

export interface SculptSet extends MaterialSet { uniforms: SculptUniforms }

/** The pictures `createSculptMaterials` will ask for. */
export const sculptPictures = (id: string, q: QualityProfile): string[] => (q.id === 'LOW' ? ['c', 'm'] : ['c', 'm', 'n']).map((k) => `assets/textures/sculpt_${id}_${k}.webp`);
/** `worn`: what a figure wears that is only to change its quality level; the new materials obey the same eyes, hems and light. */
export async function createSculptMaterials(id: string, look: SculptLook, outfit: Outfit, q: QualityProfile, worn?: SculptSet): Promise<SculptSet> {
  const get = (key: string, srgb: boolean) => loadTexture(`sculpt_${id}_${key}`, { srgb, min: 1024, max: q.figure });
  const [map, mask, normal, hands] = await Promise.all([get('c', true), get('m', false), q.id === 'LOW' ? null : get('n', false), handMaterial(look.hands, q)]);
  const v4 = () => [new Vector4(), new Vector4()];
  const uniforms: SculptUniforms = worn?.uniforms ?? {
    uFrame: { value: new Matrix4() }, uEyeC: { value: v4() }, uEyeU: { value: v4() }, uEyeL: { value: v4() }, uGaze: { value: new Vector4() }, uLid: { value: new Vector3() },
    uIris: { value: new Color(look.iris) }, uLash: { value: look.lashes ?? 1 }, uFaceWorld: { value: new Matrix3() },
    uMain: { value: new Color() }, uSecond: { value: new Color() }, uDye: { value: new Vector4(0, 0, 1, 1) },
  }, hem = worn?.cloth.hem ?? clothUniforms(), hair = worn?.cloth.hair ?? clothUniforms(), maps = { map, normal, mask };
  // long hair and glasses are meshes of their own where a figure has them; a material nobody wears costs nothing
  const byName: Record<string, MeshStandardMaterial> = { hands: hands.material, body: sculptMaterial(maps, { ...uniforms, ...hem }, false), face: sculptMaterial(maps, { ...uniforms, ...hem }, true), hair: sculptMaterial(maps, { ...uniforms, ...hair }, false) };
  if (look.glasses) byName.glasses = new MeshStandardMaterial({ color: look.glasses, metalness: 0.55, roughness: 0.34 });
  if (look.watch) byName.watch = watchMaterial();
  const glow: GlowUniforms = worn?.glow ?? { uRimC: { value: new Color(0, 0, 0) }, uHitC: { value: new Color(0, 0, 0) } };
  for (const m of Object.values(byName)) glowable(m, glow);
  const dress = (o: Outfit) => {
    const second = look.second === 'trousers' ? o.trousers : o.tie;
    uniforms.uMain.value.set(o.jacket);
    if (second) uniforms.uSecond.value.set(second);
    uniforms.uDye.value.x = o.native ? 0 : 1;
    uniforms.uDye.value.y = o.native || !second ? 0 : 1;
  };
  dress(outfit);
  return { byName, glow, dress, uniforms, cloth: { hem, hair }, textures: [map, mask, ...(normal ? [normal] : []), ...hands.textures] };
}

const va = new Vector3(), vb = new Vector3(), qa = new Quaternion(), qb = new Quaternion(), m4 = new Matrix4();

/** The drawn eyes of a sculpted figure. */
export class SculptEyes {
  private u: SculptUniforms;
  private head: Bone;
  /** face axes relative to the head bone */
  private axes = new Quaternion();
  private eyes = new Vector3();

  constructor(u: SculptUniforms, info: SculptInfo, head: Bone, bind: ReadonlyMap<string, Matrix4>) {
    this.u = u;
    this.head = head;
    const f = info.face.frame, frame = u.uFrame.value.set(f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8], f[9], f[10], f[11], 0, 0, 0, 1);
    for (const [i, k] of (['l', 'r'] as const).entries()) {
      const e = info.face.eyes[k];
      u.uEyeC.value[i].set(e.center[0], e.center[1], e.half, e.tilt);
      u.uEyeU.value[i].set(...e.upper, e.center[2]);
      u.uEyeL.value[i].set(...e.lower, Math.min(6.1, Math.max(5.5, e.radius)));
    }
    u.uDye.value.z = info.tint[0]; u.uDye.value.w = info.tint[1];
    // rows of the frame are the face axes in the bind pose
    const toModel = m4.copy(frame).invert(), x = new Vector3().setFromMatrixColumn(toModel, 0).normalize(), y = new Vector3().setFromMatrixColumn(toModel, 1).normalize(), z = new Vector3().setFromMatrixColumn(toModel, 2).normalize();
    this.eyes.set(0, 0, 0).applyMatrix4(toModel).applyMatrix4(new Matrix4().copy(bind.get('head')!).invert());
    this.axes.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)).premultiply(qa.setFromRotationMatrix(bind.get('head')!).invert());
  }

  lids(blink: number, squint: number, wide: number) { this.u.uLid.value.set(blink, squint, wide); }

  /** Turns the drawn eyes towards a point in world space; `drift` adds small involuntary movements (radians). Needs current world matrices. */
  look(target: Vector3, driftX: number, driftY: number) {
    this.head.matrixWorld.decompose(va, qa, vb);
    const face = qa.multiply(this.axes);
    this.u.uFaceWorld.value.setFromMatrix4(m4.makeRotationFromQuaternion(face));
    const d = va.copy(target).sub(vb.copy(this.eyes).applyMatrix4(this.head.matrixWorld)).applyQuaternion(qb.copy(face).invert());
    const flat = Math.hypot(d.x, d.z);
    // beyond the comfortable range people turn the head instead, the eyes return to the middle
    const behind = d.z < 0.15 * flat ? Math.max(0, d.z / (0.15 * flat || 1)) : 1;
    const x = Math.max(-26, Math.min(26, Math.atan2(d.x, Math.max(d.z, 1e-3)) / DEG)) * behind, y = Math.max(-16, Math.min(14, Math.atan2(d.y, Math.max(flat, 1e-3)) / DEG)) * behind;
    this.u.uGaze.value.set(x * DEG + driftX, y * DEG + driftY, 0, 0);
  }
}
