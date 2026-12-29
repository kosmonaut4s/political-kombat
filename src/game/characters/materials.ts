import { Color, DoubleSide, type Material, MeshPhysicalMaterial, MeshStandardMaterial, type Texture, Vector2 } from 'three';
import { loadTexture } from '@/game/engine/assets';
import { shared } from '@/game/rendering/shared';
import { type ClothUniforms, clothUniforms, hanging } from './cloth';
import type { CharacterLook, Outfit } from './types';

interface SuitUniforms {
  uJacket: { value: Color }; uTrousers: { value: Color }; uShirt: { value: Color }; uTie: { value: Color };
  uMask: { value: Texture | null }; uPattern: { value: number };
}

/**
 * One neutral shading map plus a region mask. Outfit colours are uniforms, so every outfit reuses the
 * same two textures. The tie pattern (dots, lozenges) is computed in the shader.
 */
async function suitMaterial(look: CharacterLook, outfit: Outfit, hem: ClothUniforms): Promise<{ mat: MeshStandardMaterial; uniforms: SuitUniforms }> {
  const cut = look.cut ? `_${look.cut}` : '';
  const [detail, mask, weave] = await Promise.all([
    loadTexture(`suit_detail${cut}`), loadTexture(`suit_mask${cut}`, { srgb: false }), loadTexture('fabric_normal', { srgb: false, repeat: 46 }),
  ]);
  const mat = new MeshStandardMaterial({ map: detail, normalMap: weave, normalScale: new Vector2(0.32, 0.32), roughness: 0.78, metalness: 0, side: DoubleSide });
  const uniforms: SuitUniforms = {
    uJacket: { value: new Color() }, uTrousers: { value: new Color() }, uShirt: { value: new Color() }, uTie: { value: new Color() },
    uMask: { value: mask }, uPattern: { value: 0 },
  };
  applyOutfit(uniforms, outfit, look);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, hem);
    sh.vertexShader = hanging(sh.vertexShader);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uJacket, uTrousers, uShirt, uTie; uniform sampler2D uMask; uniform float uPattern; float pkShirt;`)
      .replace('#include <map_fragment>', `
        vec3 det = texture2D( map, vMapUv ).rgb; det *= det * 1.15;
        vec3 mk = texture2D( uMask, vMapUv ).rgb;
        float none = clamp( 1.0 - mk.r - mk.g - mk.b, 0.0, 1.0 );
        vec3 tie = uTie;
        vec2 tuv = mat2( 0.92, 0.39, -0.39, 0.92 ) * vMapUv;
        if ( uPattern > 1.5 ) { vec2 q = tuv * vec2( 105.0, 62.0 ); vec2 r = vec2( q.x + q.y, q.x - q.y ); tie = mix( vec3( 0.88 ), uTie, step( 0.5, fract( ( floor( r.x ) + floor( r.y ) ) * 0.5 ) ) ); }
        else if ( uPattern > 0.5 ) { vec2 q = fract( tuv * 120.0 ) - 0.5; tie = mix( uTie, vec3( 0.72, 0.8, 0.95 ), ( 1.0 - smoothstep( 0.16, 0.24, length( q ) ) ) ); }
        pkShirt = mk.g;
        diffuseColor.rgb *= det * ( uJacket * mk.r + uShirt * mk.g + tie * mk.b + uTrousers * none );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( roughnessFactor, 0.62, clamp( pkShirt + mk.b, 0.0, 1.0 ) );')
      // soft retro-reflective fuzz at grazing angles, typical for wool
      .replace('#include <opaque_fragment>', `
        float fz = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 4.0 );
        outgoingLight += diffuseColor.rgb * fz * 0.35 * ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + 0.02 );
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'pk-suit';
  return { mat, uniforms };
}

function applyOutfit(u: SuitUniforms, o: Outfit, look: CharacterLook) {
  u.uJacket.value.set(o.jacket);
  u.uTrousers.value.set(o.trousers);
  u.uShirt.value.set(o.shirt);
  u.uTie.value.set(o.tie ?? o.shirt);
  u.uPattern.value = !o.tie ? 0 : look.tiePattern === 'lozenge' ? 2 : look.tiePattern === 'dots' ? 1 : 0;
}

/** Cheap subsurface look for everything that is skin: warm light bleeds past the terminator. `skin` says how much of it is. */
export const BLEED = (skin: string): string => `
        #if NUM_DIR_LIGHTS > 0
          float pkSkin = ${skin};
          float pkW = dot( normalize( vNormal ), directionalLights[ 0 ].direction );
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3( 0.42, 0.1, 0.05 ) * pkSkin * smoothstep( -0.45, 0.1, pkW ) * ( 1.0 - smoothstep( 0.0, 0.55, pkW ) ) * directionalLights[ 0 ].color * 0.16;
        #endif`;

/** Coloured edge light (buffs, charging) and whole-body flash (impact), shared by all materials of a fighter. */
export interface GlowUniforms { uRimC: { value: Color }; uHitC: { value: Color } }

export function glowable(m: Material, u: GlowUniforms) {
  const before = m.onBeforeCompile, key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : 'std';
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r);
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRimC, uHitC;')
      .replace('#include <opaque_fragment>', `float glowEdge = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
        outgoingLight += uRimC * pow( max( 0.0, glowEdge ), 2.2 ) + uHitC * ( 0.05 + 0.5 * diffuseColor.rgb + 0.9 * glowEdge * glowEdge );
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `glow|${key}`;
}

export interface MaterialSet { byName: Record<string, Material>; glow: GlowUniforms; cloth: { hem: ClothUniforms; hair: ClothUniforms | null }; textures: Texture[]; dress: (o: Outfit) => void }

/** `worn`: what a figure wears that is only to change its quality level; the new materials obey the same hems and light. */
export async function createMaterials(look: CharacterLook, outfit: Outfit, detail: boolean, worn?: MaterialSet): Promise<MaterialSet> {
  const used: Texture[] = [], cloth = { hem: worn?.cloth.hem ?? clothUniforms(), hair: worn?.cloth.hair ?? clothUniforms() };
  const get = async (name: string, srgb = true) => { const t = await loadTexture(name, { srgb }); used.push(t); return t; };
  const [skinMap, eyeMap, browMap, lashMap, teethMap, shoeMap, hairMap, glassesMap, suit, furMap, strandMap] = await Promise.all([
    get(`skin_${look.skin}`), get(`eye_${look.eyes}`), get(`brow_${look.brows}`), get('lashes'), get('teeth'), get('shoes'),
    look.hair ? get(`hair_${look.hair}`) : null,
    look.glasses ? get(`x_${look.glasses.texture}`) : null,
    suitMaterial(look, outfit, cloth.hem),
    look.crop || look.stubble ? loadTexture('fur', { repeat: 1 }) : null,
    look.bun ? loadTexture('strands', { repeat: 1 }) : null,
  ]);
  if (furMap) used.push(furMap);
  if (strandMap) used.push(strandMap);
  used.push(suit.mat.map!, suit.uniforms.uMask.value!, suit.mat.normalMap!);

  const skin = new MeshPhysicalMaterial({ map: skinMap, color: look.skinTint, roughness: 0.56, specularIntensity: 0.55, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new Color('#ff8a66') });
  if (detail) { skin.bumpMap = skinMap; skin.bumpScale = 1.6; }
  const tinted = !!(look.crop || look.stubble);
  skin.vertexColors = tinted;
  skin.onBeforeCompile = (sh) => {
    if (tinted) {
      // the scalp darkens towards the hairline, so short hair fades in instead of starting at a hard edge
      Object.assign(sh.uniforms, { uHairTint: { value: new Color(look.hairColor) }, uBeardTint: { value: new Color(look.stubble ?? look.browColor) } });
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHairTint, uBeardTint;')
        .replace('#include <color_fragment>', `diffuseColor.rgb = mix( diffuseColor.rgb, uHairTint * 0.9 + diffuseColor.rgb * 0.12, smoothstep( 0.02, 0.75, vColor.r ) * 0.86 );
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * uBeardTint * 1.5 + uBeardTint * 0.12, smoothstep( 0.05, 0.9, vColor.g ) * 0.5 );`);
    }
    // cheap subsurface look: warm light bleeds past the terminator
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      vec3 pkN = normalize( vNormal );
      #if NUM_DIR_LIGHTS > 0
        float pkW = dot( pkN, directionalLights[ 0 ].direction );
        float pkBleed = smoothstep( -0.45, 0.1, pkW ) * ( 1.0 - smoothstep( 0.0, 0.55, pkW ) );
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3( 0.42, 0.1, 0.05 ) * pkBleed * directionalLights[ 0 ].color * 0.16;
      #endif`);
  };
  skin.customProgramCacheKey = () => `pk-skin-${detail}-${tinted}`;

  const hair = new MeshStandardMaterial({ map: hairMap, color: new Color(look.hairColor).multiplyScalar(1.55), roughness: 0.46, metalness: 0, side: DoubleSide, alphaTest: 0.38, alphaToCoverage: true });
  hair.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, cloth.hair); sh.vertexShader = hanging(sh.vertexShader); };
  hair.customProgramCacheKey = () => 'pk-hair';
  // Fur shells: a strand is visible while its height (texture alpha) reaches the shell (vertex alpha).
  const fur = (map: Texture | null, color: string) => {
    const m = new MeshStandardMaterial({ map, color: new Color(color).multiplyScalar(1.7), roughness: 0.7, vertexColors: true, alphaTest: 0.5, alphaToCoverage: true });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uMsaa = shared.uMsaa;
      // Far away the strands are smaller than a pixel: widen the threshold there and let coverage do the blending.
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uMsaa;')
        .replace('#include <color_fragment>', `
          diffuseColor.rgb *= vColor.rgb;
          vec2 fd = fwidth( vMapUv ) * 256.0; float fw = mix( 0.07, 0.42, smoothstep( 0.7, 5.0, max( fd.x, fd.y ) ) );
          diffuseColor.a = smoothstep( -fw, fw, diffuseColor.a - 1.0 + vColor.a );`)
        .replace('#include <alphatest_fragment>', `
          float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
          if ( diffuseColor.a < ( uMsaa > 0.5 ? 0.04 : 0.1 + 0.8 * ign ) ) discard;`);
    };
    m.customProgramCacheKey = () => 'pk-fur';
    return m;
  };
  const overlay = (map: Texture | null, color: string, opacity = 1) => new MeshStandardMaterial({
    map, color, roughness: 0.8, transparent: true, depthWrite: false, opacity, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: DoubleSide,
  });
  const shoes = new MeshStandardMaterial({ map: shoeMap, color: outfit.shoes, roughness: 0.28, metalness: 0.05 });
  const byName: Record<string, Material> = {
    skin,
    suit: suit.mat,
    shoes,
    hair,
    bun: new MeshStandardMaterial({ map: strandMap, color: new Color(look.hairColor).multiplyScalar(1.5), roughness: 0.46 }),
    crop: fur(furMap, look.hairColor),
    stubble: fur(furMap, look.stubble ?? look.browColor),
    brows: overlay(browMap, look.browColor),
    lashes: overlay(lashMap, '#1a1210'),
    eyes: new MeshStandardMaterial({ map: eyeMap, color: '#b9b2ae', roughness: 0.1, alphaTest: 0.5 }),
    teeth: new MeshStandardMaterial({ map: teethMap, roughness: 0.4 }),
    glasses: new MeshStandardMaterial({ map: glassesMap, color: look.glasses?.color ?? '#fff', roughness: 0.25, metalness: 0.4, alphaTest: 0.5, side: DoubleSide }),
    necklace: new MeshStandardMaterial({ color: look.necklace ?? '#fff', roughness: 0.22, metalness: 0.35 }),
  };
  const glow: GlowUniforms = worn?.glow ?? { uRimC: { value: new Color(0, 0, 0) }, uHitC: { value: new Color(0, 0, 0) } };
  for (const m of Object.values(byName)) glowable(m, glow);
  return { byName, glow, cloth, textures: used, dress: (o) => { applyOutfit(suit.uniforms, o, look); shoes.color.set(o.shoes); } };
}
