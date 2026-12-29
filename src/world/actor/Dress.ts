import { BoxGeometry, BufferAttribute, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, Group, Matrix4, Mesh, type Object3D, ShaderMaterial, SkinnedMesh, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FighterView } from '@/game/rendering/FighterView';
import { COLOURS, PATTERNS, SKINS, type Worn } from './wear';

const LIGHT = /* glsl */`float pkLight( vec3 n ) { return 0.3 + 0.55 * max( 0.0, dot( n, normalize( vec3( -0.35, 0.8, 0.5 ) ) ) ) + 0.25 * pow( max( 0.0, 1.0 - abs( n.z ) ), 2.0 ); }`;

// ---------------------------------------------------------------- what is put on: masks, hats and what is carried
/** `at`: metres from the middle of the head, or of whatever carries it, x to its left, y up and z to where it looks. `glow`: shines by itself. */
interface Part { g: BufferGeometry; c: string; at?: readonly [number, number, number]; turn?: readonly [number, number, number]; size?: readonly [number, number, number]; glow?: number }
const ball = (r = 1) => new SphereGeometry(r, 18, 12), box = (x: number, y: number, z: number) => new BoxGeometry(x, y, z), cone = (r: number, h: number, n = 14) => new ConeGeometry(r, h, n), tube = (r: number, h: number, top = r) => new CylinderGeometry(top, r, h, 16);
const both = (p: Part): Part[] => { const [x, y, z] = p.at!, [a, b, c] = p.turn ?? [0, 0, 0]; return [p, { ...p, g: p.g.clone(), at: [-x, y, z], turn: [a, -b, -c] }]; };
const eyes = (c: string, x: number, y: number, z: number, r = 0.018) => both({ g: ball(r), c, at: [x, y, z], glow: 2.2 });

function mask(id: string): Part[] {
  if (id === 'skin-aktenwolf') return [
    { g: ball(), c: '#56657f', size: [0.128, 0.155, 0.14], at: [0, 0.01, 0] }, { g: ball(), c: '#39465c', size: [0.145, 0.1, 0.12], at: [0, -0.05, -0.03] }, { g: tube(0.075, 0.17, 0.04), c: '#c3cad6', at: [0, -0.035, 0.17], turn: [Math.PI / 2, 0, 0] }, { g: ball(0.028), c: '#12141a', at: [0, -0.02, 0.26] },
    ...both({ g: cone(0.05, 0.15, 4), c: '#39465c', at: [0.075, 0.18, -0.01], turn: [0, 0, -0.22] }), ...both({ g: cone(0.028, 0.1, 4), c: '#22e6ff', at: [0.072, 0.172, 0.018], turn: [0, 0, -0.22], glow: 0.8 }), ...eyes('#22e6ff', 0.055, 0.03, 0.123)];
  if (id === 'skin-amtsschimmel') return [
    { g: ball(), c: '#ece8dd', size: [0.125, 0.16, 0.14], at: [0, 0.015, 0] }, { g: tube(0.098, 0.27, 0.07), c: '#ece8dd', at: [0, -0.07, 0.15], turn: [2.0, 0, 0] }, { g: ball(0.078), c: '#b9a99a', at: [0, -0.125, 0.265] }, ...both({ g: ball(0.013), c: '#3c332e', at: [0.032, -0.11, 0.335] }),
    ...both({ g: cone(0.034, 0.13, 8), c: '#ece8dd', at: [0.07, 0.2, -0.02], turn: [0, 0, -0.18] }), ...eyes('#14141a', 0.096, 0.035, 0.085, 0.022),
    // a mane of forms
    ...Array.from({ length: 7 }, (_, i): Part => ({ g: box(0.012, 0.1, 0.075), c: i % 2 ? '#fff6d8' : '#ff4fae', at: [0, 0.2 - i * 0.055, -0.07 - Math.sin(i / 2.2) * 0.07], turn: [-0.5 - i * 0.18, 0, 0], glow: i % 2 ? 0.1 : 0.9 }))];
  if (id === 'skin-stempelritter') return [
    { g: tube(0.135, 0.3, 0.128), c: '#7d8694', at: [0, -0.01, 0] }, { g: ball(), c: '#8d96a5', size: [0.128, 0.07, 0.128], at: [0, 0.14, 0] }, { g: box(0.2, 0.016, 0.03), c: '#ffb02e', at: [0, 0.035, 0.123], glow: 1.8 }, { g: box(0.022, 0.24, 0.026), c: '#c9a24a', at: [0, -0.02, 0.135] },
    ...[0, 1, 2].flatMap((i) => both({ g: box(0.014, 0.05, 0.01), c: '#0d0e12', at: [0.03 + i * 0.026, -0.08, 0.13 - i * 0.008] })),
    // a rubber stamp for a plume
    { g: tube(0.03, 0.12), c: '#7a3f22', at: [0, 0.26, 0] }, { g: ball(0.045), c: '#7a3f22', at: [0, 0.33, 0] }, { g: box(0.13, 0.03, 0.08), c: '#da343c', at: [0, 0.205, 0], glow: 0.6 }];
  if (id === 'skin-neonbaer') return [
    { g: ball(), c: '#4b2a78', size: [0.155, 0.16, 0.15], at: [0, 0.015, 0] }, { g: ball(), c: '#d9b8ff', size: [0.07, 0.055, 0.075], at: [0, -0.035, 0.125] }, { g: ball(0.026), c: '#14101c', at: [0, -0.008, 0.195] },
    ...both({ g: ball(0.055), c: '#4b2a78', at: [0.115, 0.145, 0] }), ...both({ g: new TorusGeometry(0.042, 0.009, 8, 20), c: '#ff4fae', at: [0.115, 0.145, 0.045], glow: 2 }), ...eyes('#22e6ff', 0.06, 0.045, 0.133, 0.02)];
  return [];
}
function carried(id: string): Part[] {
  if (id === 'zubehoer-aluhut') return [{ g: cone(0.17, 0.27, 9), c: '#cfd6de', at: [0, 0.235, -0.01], turn: [-0.08, 0, 0] }, { g: new TorusGeometry(0.155, 0.018, 6, 9), c: '#9fa8b4', at: [0, 0.11, 0], turn: [Math.PI / 2, 0, 0] }, { g: ball(0.018), c: '#7dff9b', at: [0, 0.378, -0.02], glow: 2.4 }];
  if (id === 'zubehoer-pfandkrone') return [{ g: new TorusGeometry(0.128, 0.02, 8, 24), c: '#f2c14e', at: [0, 0.115, 0], turn: [Math.PI / 2, 0, 0], glow: 0.35 },
    ...Array.from({ length: 8 }, (_, i): Part[] => { const a = (i / 8) * Math.PI * 2, at = (y: number): [number, number, number] => [Math.sin(a) * 0.128, y, Math.cos(a) * 0.128], c = i % 2 ? '#2f9e5b' : '#a8641f'; return [{ g: tube(0.026, 0.1), c, at: at(0.175), glow: 0.35 }, { g: tube(0.02, 0.06, 0.01), c, at: at(0.253), glow: 0.35 }, { g: tube(0.012, 0.014), c: '#ffd76a', at: at(0.288), glow: 0.8 }]; }).flat()];
  if (id === 'zubehoer-aktenkoffer') return [{ g: box(0.1, 0.42, 0.3), c: '#4a2d1b', at: [0, 0, 0.22] }, { g: box(0.104, 0.42, 0.014), c: '#d8a94c', at: [0, 0, 0.15], glow: 0.25 }, { g: box(0.024, 0.15, 0.022), c: '#2b1a10', at: [0, 0, 0.04] }, ...[0.12, -0.12].map((y): Part => ({ g: box(0.11, 0.035, 0.03), c: '#ffd76a', at: [0, y, 0.1], glow: 0.7 }))];
  if (id === 'zubehoer-faxgeraet') return [{ g: box(0.36, 0.3, 0.14), c: '#d8d3c4', at: [0, 0, -0.08] }, { g: box(0.3, 0.05, 0.05), c: '#3a3d46', at: [0, 0.15, -0.09] }, { g: box(0.22, 0.24, 0.006), c: '#fffdf2', at: [0, 0.27, -0.1], turn: [-0.18, 0, 0], glow: 0.25 }, ...[0, 1, 2, 3].map((i): Part => ({ g: box(0.16 - (i % 2) * 0.05, 0.01, 0.004), c: '#30333c', at: [-(i % 2) * 0.025, 0.2 + i * 0.045, -0.107 - i * 0.008], turn: [-0.18, 0, 0] })), { g: box(0.12, 0.06, 0.01), c: '#7dff9b', at: [-0.08, 0.05, -0.152], glow: 1.4 }, { g: ball(0.014), c: '#ff3b4e', at: [0.1, 0.05, -0.152], glow: 2.4 }];
  return [];
}
function join(parts: readonly Part[], k: number): BufferGeometry {
  const all = parts.map(({ g, c, at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], glow = 0 }) => {
    g.deleteAttribute('uv'); g.scale(...size).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...at).scale(k, k, k);
    const n = g.attributes.position.count, { r, g: gr, b } = new Color(c), v = new Float32Array(n * 4); for (let i = 0; i < n; i++) v.set([r, gr, b, glow], i * 4);
    return g.setAttribute('_own', new BufferAttribute(v, 4));
  });
  const out = mergeGeometries(all)!; for (const g of all) g.dispose();
  return out;
}

// ---------------------------------------------------------------- a skin of colour over the clothes
/** Parts of a figure that are no clothes. */
const BARE = /^m_(eyes|iris|teeth|brows|lashes|hair|hands|watch|glasses|face|stubble|crop|shoes|boots|horn|machine|x_|skin(_\d+)?$)/;

/** The things from the shop on a figure in the open world. */
export class Dress {
  private readonly made: { removeFromParent(): void }[] = [];
  private readonly kept: { dispose(): void }[] = [];
  private readonly time = { value: 0 };
  private readonly undo: (() => void) | null = null;
  constructor(view: FighterView, worn: Worn) {
    const { model } = view, clothes: SkinnedMesh[] = []; let first: SkinnedMesh | null = null;
    model.root.traverse((o) => { const m = o as SkinnedMesh; if (!m.isSkinnedMesh) return; first ??= m; if (!BARE.test(m.name) && !m.morphTargetInfluences?.length) clothes.push(m); });
    if (!first) return;
    const { skeleton, layers } = first as SkinnedMesh, bind = (name: string) => { const i = skeleton.bones.findIndex((b) => b.name === name); return { back: skeleton.boneInverses[i], at: new Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert()) }; };
    const head = bind('head'), neck = bind('neck_01').at.y, hips = bind('pelvis').at.y, arm = Math.abs(bind('upperarm_l').at.x);
    // sizes are those of a grown man of 1.78 m
    const k = Math.min(1.15, Math.max(0.8, (neck - hips) / 0.56));
    const put = (parts: Part[], to: Object3D, frame?: { back: Matrix4; at: Vector3 }) => {
      if (!parts.length) return;
      const g = join(parts, k), mat = new ShaderMaterial({ vertexShader: 'attribute vec4 _own; varying vec4 vOwn; varying vec3 vN; void main() { vOwn = _own; vN = normalize( normalMatrix * normal ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: `varying vec4 vOwn; varying vec3 vN; ${LIGHT} void main() { gl_FragColor = vec4( vOwn.rgb * ( pkLight( normalize( vN ) ) + vOwn.a ), 1.0 ); }` });
      const m = new Mesh(g, mat), lift = new Group(); lift.add(m); m.castShadow = true; m.layers.mask = layers.mask;
      if (frame) { lift.matrixAutoUpdate = false; lift.matrix.copy(frame.back).multiply(new Matrix4().makeTranslation(frame.at)); }
      to.add(lift); this.made.push(lift); this.kept.push(g, mat);
    };
    const skull = { back: head.back, at: head.at.clone().add(new Vector3(0, 0.085 * k, 0.015 * k)) }, { skin = '', accessory = '', colour = '', pattern = '' } = worn;
    put(mask(skin), model.bone('head'), skull);
    if (accessory === 'zubehoer-aktenkoffer') put(carried(accessory), view.palm('r'));
    else if (accessory === 'zubehoer-faxgeraet') { const back = bind('spine_03'); put(carried(accessory), model.bone('spine_03'), { back: back.back, at: new Vector3(0, neck - 0.24 * k, back.at.z - 0.13 * k) }); }
    // a hat goes onto a mask as well
    else put(carried(accessory), model.bone('head'), { ...skull, at: skull.at.clone().add(new Vector3(0, (skin ? 0.03 : -0.065) * k, 0)) });

    // the figure that was put together from the editor has a jacket whose colour can be changed, the others get a coat of paint
    const tint = SKINS[skin] ?? COLOURS[colour], own = tint && 'cut' in model.config.look;
    if (own) { const { outfits } = model.config, old = outfits[model.outfitIndex], i = model.outfitIndex; outfits[i] = { ...old, jacket: tint }; model.setOutfit(i); this.undo = () => { outfits[i] = old; model.setOutfit(i); }; }
    const lamp = colour === 'farbe-ampelstoerung', vest = accessory === 'zubehoer-warnweste', kind = PATTERNS[pattern] ?? 0;
    if (!kind && !vest && !lamp && (!tint || own)) return;
    const mat = new ShaderMaterial({
      uniforms: { uTime: this.time, uTint: { value: new Color(tint ?? '#000') }, uBody: { value: [hips - 0.12 * k, neck + 0.01, arm] } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      defines: { PATTERN: kind, ...(tint && !own && { TINT: 1 }), ...(vest && { VEST: 1 }), ...(lamp && { LAMP: 1 }) },
      vertexShader: `#include <common>
        #include <skinning_pars_vertex>
        varying vec3 vAt, vN;
        void main() {
          vAt = ( bindMatrix * vec4( position, 1.0 ) ).xyz;
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          transformed += normalize( objectNormal ) * 0.006;
          vN = normalize( normalMatrix * objectNormal );
          #include <project_vertex>
        }`,
      fragmentShader: `uniform float uTime; uniform vec3 uTint; uniform float uBody[ 3 ]; varying vec3 vAt, vN; ${LIGHT}
        float line( float d, float h ) { float w = max( fwidth( d ), 1e-4 ); return 1.0 - smoothstep( h - w, h + w, abs( d ) ); }
        void main() {
          if ( vAt.y < uBody[ 0 ] || vAt.y > uBody[ 1 ] ) discard;
          float l = pkLight( normalize( vN ) ), glow = 0.0; vec4 o = vec4( 0.0 ); vec2 p = vec2( vAt.x + vAt.z * 0.35, vAt.y );
          #ifdef TINT
          o = vec4( uTint * l, 0.75 );
          #endif
          #ifdef LAMP
          float s = mod( floor( uTime * 0.8 ), 4.0 ); vec3 lamp = s < 1.0 ? vec3( 1.0, 0.1, 0.12 ) : s < 2.0 ? vec3( 1.0, 0.62, 0.05 ) : s < 3.0 ? vec3( 0.1, 1.0, 0.35 ) : vec3( 1.0, 0.62, 0.05 );
          float ring = line( mod( vAt.y, 0.12 ) - 0.06, 0.012 ); o = mix( o, vec4( lamp * 1.6, 0.95 ), ring ); o.rgb += lamp * 0.16; o.a = max( o.a, 0.3 );
          #endif
          #if PATTERN == 1
          vec2 q = abs( fract( p / 0.075 ) - 0.5 ) * 0.075; float g = max( line( q.x, 0.0035 ), line( q.y, 0.0035 ) ); o = mix( o, vec4( mix( vec3( 1.0, 0.35, 0.7 ), vec3( 0.15, 0.9, 1.0 ), step( 0.5, fract( p.x / 0.15 ) ) ) * 1.2, 0.95 ), g );
          #elif PATTERN == 2
          // three copies of one text, each a little paler and further off
          for ( int i = 0; i < 3; i ++ ) { float f = float( i ); vec2 q = p + vec2( 0.011, -0.009 ) * f; float r = floor( q.y / 0.04 ), n = fract( sin( floor( q.x / 0.03 ) * 12.98 + r * 78.2 ) * 43758.5 ); float g = line( mod( q.y, 0.04 ) - 0.02, 0.0045 ) * step( 0.25, n ); o = mix( o, vec4( ( i == 0 ? vec3( 0.2, 0.55, 1.0 ) : i == 1 ? vec3( 0.9, 0.3, 0.9 ) : vec3( 1.0, 0.7, 0.75 ) ) * 1.1, 0.9 - 0.2 * f ), g * ( 1.0 - o.a * 0.4 ) ); }
          #elif PATTERN == 3
          // waves of a mast, with a hole in every net
          vec2 c = ( fract( p / 0.24 ) - 0.5 ) * 0.24; float d = length( c ), g = line( mod( d - uTime * 0.03, 0.03 ) - 0.015, 0.004 ) * step( 0.035, d ) * step( d, 0.115 ); o = mix( o, vec4( vec3( 0.35, 1.0, 0.6 ) * 1.3, 0.95 ), g ); if ( d < 0.03 ) o = vec4( 0.0, 0.0, 0.0, 0.8 );
          #elif PATTERN == 4
          float b = fract( ( p.x + p.y ) / 0.13 ), e = max( fwidth( ( p.x + p.y ) / 0.13 ), 1e-3 ); vec3 k = mix( vec3( 1.0, 0.36, 0.04 ), vec3( 0.95 ), smoothstep( 0.5 - e, 0.5 + e, b ) ); o = vec4( k * ( l + 0.12 ), 0.92 );
          #endif
          #ifdef VEST
          if ( abs( vAt.x ) < uBody[ 2 ] * 1.02 ) { float up = ( vAt.y - uBody[ 0 ] ) / ( uBody[ 1 ] - uBody[ 0 ] ), band = max( line( up - 0.3, 0.035 ), line( up - 0.52, 0.035 ) ), open = vAt.z > 0.0 ? smoothstep( 0.0, 0.004, abs( vAt.x ) - 0.012 - 0.1 * max( 0.0, up - 0.62 ) ) : 1.0; if ( up < 0.97 ) o = mix( o, vec4( mix( vec3( 1.0, 0.34, 0.03 ) * ( l + 0.35 ), vec3( 0.92, 0.97, 1.0 ) * ( l + 0.55 ), band ), 0.96 ), open ); }
          #endif
          if ( o.a < 0.02 ) discard;
          gl_FragColor = o;
        }`,
    });
    this.kept.push(mat);
    for (const m of clothes) {
      const s = new SkinnedMesh(m.geometry, mat); s.bind(m.skeleton, m.bindMatrix); s.layers.mask = m.layers.mask; s.renderOrder = 3; s.frustumCulled = false; s.position.copy(m.position); s.quaternion.copy(m.quaternion); s.scale.copy(m.scale);
      s.name = 'dress'; m.parent!.add(s); this.made.push(s);
    }
  }
  update(time: number) { this.time.value = time; }
  dispose() { this.undo?.(); for (const m of this.made) m.removeFromParent(); for (const k of this.kept) k.dispose(); }
}
