import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, FrontSide, Group, Matrix4, Mesh, type Object3D, PlaneGeometry, ShaderMaterial, Skeleton, SkinnedMesh, Sphere, SRGBColorSpace, type Texture, Vector2, Vector3, type Bone } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { readSheet } from '@/game/engine/assets';
import { markActor } from '@/game/rendering/PlanarReflection';
import { assetUrl } from '@/services/assetUrl';
import { fog } from './city/LifeShape';
import { DUSK_GLSL } from './city/PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './city/shared';

/** What glows in a corner, as tools/tale/craft.py writes it down. */
export const GLOW = { none: 0, eyeL: 1, eyeR: 2, flame: 3, warm: 4, cyan: 5, voice: 6, pane: 7, wire: 8, red: 9, /** painted in the colour it is given; rolls up into a box; and two kinds of lamps */ tint: 10, slat: 11, lampA: 12, lampB: 13 } as const;

/** What a figure or a thing of the story is like right now, for its look. */
export interface PuppetState {
  /** the light of what burns in it, on itself */ uFire: { value: Vector3 }; /** where the flame leans to, how high it is, and its restlessness */ uFlame: { value: Vector3 }; uWild: { value: number };
  /** where the eyes look, from their middle; what they shine in; how wide they are open for light */ uGaze: { value: Vector2 }; uIris: { value: Vector3 }; uPupil: { value: number };
  /** 1 while a sound comes out of it */ uTalk: { value: number }; /** how hot the wire is */ uHeat: { value: number };
  uFoot: { value: number }; /** metres from its middle to its skin: this close to the camera it dissolves */ uThick: { value: number }; uMid: { value: Vector3 }; /** from 0 to 1: the lamp beside the camera of a film, or nobody would see who plays in a city without light */ uStage: { value: number };
  /** the colour of its paint, and of its two kinds of lamps; how high its shutter is seen at all */ uTint: { value: Vector3 }; uLamps: { value: [Vector3, Vector3] }; uCut: { value: number };
}
const asleep = (): PuppetState => ({ uFire: { value: new Vector3() }, uFlame: { value: new Vector3(0, 0, 1) }, uWild: { value: 0 }, uGaze: { value: new Vector2() }, uIris: { value: new Vector3(0.12, 0.9, 1.5) }, uPupil: { value: 0.4 }, uTalk: { value: 0 }, uHeat: { value: 0 }, uFoot: { value: 0 }, uThick: { value: 0.2 }, uMid: { value: new Vector3() }, uStage: { value: 0 }, uTint: { value: new Vector3(1, 1, 1) }, uLamps: { value: [new Vector3(), new Vector3()] }, uCut: { value: 1e3 } });
export interface Puppet { root: Group; bones: Record<string, Object3D>; /** where every bone sits on the one it hangs on */ rest: Record<string, Vector3>; state: PuppetState; /** the plain one is enough from so far away */ far(is: boolean): void }

/** What stands in the file only once is there on the other side too: mirrored, and moved by the bones of that side. `unit`: metres that one of its whole numbers is. */
export function whole(g: BufferGeometry, bones: readonly string[], unit: number): BufferGeometry {
  const { position: p, normal: n, uv, _bone: b, _part: part } = g.attributes, count = p.count, twin = new Int32Array(count).fill(-1); let all = count; for (let i = 0; i < count; i++) if (part.getY(i)) twin[i] = all++;
  const over = bones.map((name) => (name.endsWith('L') ? Math.max(0, bones.indexOf(`${name.slice(0, -1)}R`)) : bones.indexOf(name)));
  const at = new Float32Array(all * 3), up = new Int8Array(all * 3), on = new Uint16Array(all * 2), who = new Uint8Array(all * 4), much = new Uint8Array(all * 4), what = new Uint8Array(all * 4), from = g.index!, index: number[] = [];
  const put = (o: number, i: number, side: 1 | -1) => {
    at.set([p.getX(i) * unit * side, p.getY(i) * unit, p.getZ(i) * unit], o * 3); up.set([Math.round(n.getX(i) * 127) * side, Math.round(n.getY(i) * 127), Math.round(n.getZ(i) * 127)], o * 3); on.set([Math.round(uv.getX(i) * 65535), Math.round(uv.getY(i) * 65535)], o * 2);
    const [b0, b1] = [b.getX(i), b.getY(i)], glow = part.getX(i); who.set(side > 0 ? [b0, b1] : [over[b0], over[b1]], o * 4); much.set([b.getZ(i), b.getW(i)], o * 4); what.set([side < 0 && glow === GLOW.eyeL ? GLOW.eyeR : glow, side > 0 ? part.getZ(i) : 256 - Math.max(1, part.getZ(i)), part.getW(i)], o * 4);
  };
  for (let i = 0; i < count; i++) { put(i, i, 1); if (twin[i] >= 0) put(twin[i], i, -1); }
  for (let i = 0; i < from.count; i += 3) { const [x, y, z] = [from.getX(i), from.getX(i + 1), from.getX(i + 2)]; index.push(x, y, z); if (twin[x] >= 0) index.push(twin[x], twin[z], twin[y]); }
  const out = new BufferGeometry(); out.setIndex(index); out.setAttribute('position', new BufferAttribute(at, 3)); out.setAttribute('normal', new BufferAttribute(up, 3, true)); out.setAttribute('uv', new BufferAttribute(on, 2, true)); out.setAttribute('skinIndex', new BufferAttribute(who, 4)); out.setAttribute('skinWeight', new BufferAttribute(much, 4, true)); out.setAttribute('aPart', new BufferAttribute(what, 4)); return out;
}

interface File { bones: readonly string[]; /** the bones that hang on nothing, with all that hangs on them */ trees: Object3D[]; near: BufferGeometry; far: BufferGeometry; glass: BufferGeometry | null }
const files = new Map<string, Promise<File>>();
/** Every file is only read once. */
export const read = (name: string) => {
  let f = files.get(name); if (!f) files.set(name, f = new GLTFLoader().loadAsync(assetUrl(`assets/tale/${name}.glb`)).then(({ scene }) => {
    const bones = scene.userData.bones as string[], of = (part: string) => { const m = scene.getObjectByName(part) as Mesh | undefined; return m ? whole(m.geometry, bones, m.scale.x) : null; }, near = of('near'), far = of('far'); if (!near || !far) throw new Error(`Modell fehlt: ${name}`);
    return { bones, trees: bones.map((b) => scene.getObjectByName(b)!).filter((b) => !bones.includes(b.parent!.name)), near, far, glass: of('nearGlass') };
  }).catch((e: unknown) => { files.delete(name); throw e; })); return f;
};

export interface Skins { hue: Texture; fine: Texture; made: Texture }
/** The sheets of a figure, in the size that this machine gets. Null when nobody waits for them any more. */
export async function skins(d: Disposer, s: Shared, gone: () => boolean, name: string): Promise<Skins | null> {
  const low = s.q.texture > 1024 ? '' : '-low', sheets = await Promise.all(['', '-n', '-m'].map((p) => readSheet(assetUrl(`assets/tale/${name}${p}${low}.webp`)))), [hue, fine, made] = sheets; if (gone()) { for (const t of sheets) t.dispose(); return null; }
  hue.colorSpace = SRGBColorSpace; for (const t of sheets) { t.anisotropy = Math.min(8, s.q.anisotropy); d.add(t); } await s.gr.upload(sheets); return { hue, fine, made };
}

/** A figure or a thing out of a file, on bones, `wide` metres from its middle at the most. Null when nobody waits for it any more. */
export async function puppet(d: Disposer, s: Shared, gone: () => boolean, name: string, worn?: Skins, wide = 1.7): Promise<Puppet | null> {
  const [file, art] = await Promise.all([read(name), worn ?? skins(d, s, gone, name)]); if (!art || gone()) return null;
  const state = asleep(), root = new Group(), bones: Record<string, Object3D> = {}, rest: Record<string, Vector3> = {}; root.add(...file.trees.map((t) => t.clone())); root.updateMatrixWorld(true); root.traverse((o) => { if (file.bones.includes(o.name)) { bones[o.name] = o; rest[o.name] = o.position.clone(); } });
  const skeleton = d.add(new Skeleton(file.bones.map((b) => bones[b] as Bone))), solid = d.add(look(s, state, art, false)), clear = d.add(look(s, state, art, true)), flat = new Matrix4();
  const mesh = (g: BufferGeometry, m: ShaderMaterial) => { const o = new SkinnedMesh(g, m); o.bind(skeleton, flat); o.boundingSphere = new Sphere(new Vector3(0, wide > 2 ? 1.3 : 0.95, 0), wide); o.castShadow = m === solid; o.onBeforeRender = () => { state.uFoot.value = root.matrixWorld.elements[13]; }; root.add(o); return o; };
  const near = mesh(file.near, solid), plain = mesh(file.far, solid); plain.visible = false; if (file.glass) mesh(file.glass, clear).renderOrder = 1;
  markActor(root); return { root, bones, rest, state, far: (is) => { near.visible = !is; plain.visible = is; } };
}

/** Something written on enamel or paper, in the same light as the thing that wears it. */
export function plate(d: Disposer, s: Shared, state: PuppetState, w: number, h: number, dots: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, rough = 0.35): Mesh {
  const one = (...rgb: number[]) => { const t = d.add(new DataTexture(new Uint8Array([...rgb, 255]), 1, 1)); t.needsUpdate = true; return t; }, hue = canvasTexture(d, dots, Math.round((dots * h) / w), draw);
  return new Mesh(d.add(new PlaneGeometry(w, h)), d.add(look(s, state, { hue, fine: one(128, 128, 255), made: one(0, Math.round(rough * 255), 0) }, false)));
}

/**
 * Things that have stood in the weather for two hundred years: metal, glaze, wool and leather from the sheets that tools/tale/bake.py has painted, in the light of the
 * street and in that of their own flame, which was painted along: how much of it reaches a place is in the third sheet. The panes are drawn apart, after everything else.
 */
function look(s: Shared, state: PuppetState, { hue, fine, made }: Skins, clear: boolean): ShaderMaterial {
  const { uTime, uGlow, uHaze } = s.uniforms;
  return new ShaderMaterial({
    defines: clear ? { CLEAR: 1 } : {}, uniforms: { uTime, uGlow, uHaze, uStill, ...s.around, ...state, tHue: { value: hue }, tFine: { value: fine }, tMade: { value: made }, ...fog() }, fog: true, /* a pane is as thick as glass is, and only drawn once */ side: clear ? FrontSide : DoubleSide, transparent: clear, depthWrite: !clear, premultipliedAlpha: true,
    vertexShader: /* glsl */`
      attribute vec4 aPart; uniform float uFoot, uTime, uStill, uWild; uniform vec3 uFlame;
      varying vec3 vN, vSpot; varying vec2 vUv, vOn; varying float vHigh; flat varying float vGlow;
      #include <common>
      #include <skinning_pars_vertex>
      #include <fog_pars_vertex>
      void main() {
        vec3 objectNormal = normal, transformed = position; vGlow = aPart.x; vOn = ( aPart.yz - 128.0 ) / 127.0; vUv = uv;
        if ( aPart.x > ${GLOW.flame}.0 - 0.5 && aPart.x < ${GLOW.flame}.0 + 0.5 ) {
          // it licks upwards, leans back when its lantern runs, and grows when it is glad
          float up = vOn.y, t = uTime * mix( 1.0, 0.25, uStill ), wild = 0.35 + uWild;
          transformed.y += up * 0.15 * ( uFlame.z - 1.0 ); transformed.xz = transformed.xz * mix( 1.0, 0.75 + 0.25 * uFlame.z, up ) + up * up * ( uFlame.xy * 0.09 + wild * 0.012 * vec2( sin( t * 9.0 - up * 5.0 ) + 0.6 * sin( t * 17.3 - up * 9.0 ), cos( t * 7.7 - up * 6.0 ) + 0.6 * sin( t * 14.9 - up * 8.0 + 2.0 ) ) );
        }
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vN = mat3( modelMatrix ) * objectNormal; vSpot = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vHigh = vSpot.y - uFoot;
        vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tHue, tFine, tMade; uniform float uTime, uStill, uTalk, uHeat, uPupil, uThick, uStage; uniform vec2 uGaze; uniform vec3 uHaze, uFire, uIris, uMid, uTint, uLamps[ 2 ]; uniform float uCut;
      varying vec3 vN, vSpot; varying vec2 vUv, vOn; varying float vHigh; flat varying float vGlow;
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL}
      const vec3 WARM = vec3( 1.0, 0.52, 0.16 ), MOON = vec3( -0.465, 0.788, 0.404 );
      /** The colour of a wire from dark red to the blue white just before it melts. */
      vec3 heat( float k ) { return mix( mix( vec3( 0.35, 0.02, 0.004 ), vec3( 3.4, 0.95, 0.12 ), smoothstep( 0.0, 0.45, k ) ), vec3( 3.2, 3.6, 4.6 ), smoothstep( 0.45, 1.0, k ) ); }
      /** Two directions along the skin: where the first and where the second of these coordinates grows. */
      void along( vec2 c, vec3 n, out vec3 u, out vec3 v ) { vec3 a = cross( dFdy( vSpot ), n ), b = cross( n, dFdx( vSpot ) ); vec2 x = dFdx( c ), y = dFdy( c ); u = a * x.x + b * y.x; v = a * x.y + b * y.y; }
      #ifndef CLEAR
      /** A camera for an eye. Behind the glass lies a ring of light, then blades that open and close, and deep down something that looks at you. */
      vec3 lens( vec2 p, vec3 n, vec3 to ) {
        vec3 u, v; along( p, n, u, v ); u = normalize( u + 1e-9 ); v = normalize( v + 1e-9 ); vec2 slant = vec2( dot( to, u ), dot( to, v ) ) / max( 0.45, dot( to, n ) );
        vec2 look = uGaze * 0.34, a = p - slant * 0.16, q = p - slant * 0.30 - look, k = p - slant * 0.62 - look * 1.25; float r = length( q ), w = fwidth( r ) + 0.012, turn = atan( q.y, q.x );
        // the blades overlap like the petals of a flower
        float blade = fract( ( turn + r * 1.9 - uPupil * 2.0 ) * 1.4324 ), hole = uPupil * ( 1.0 + 0.035 * cos( ( turn + r * 1.9 ) * 9.0 ) ), open = 1.0 - smoothstep( hole - w, hole + w, r );
        float ring = smoothstep( 0.60 - w, 0.63 + w, r ) * ( 1.0 - smoothstep( 0.78 - w, 0.81 + w, r ) ), dots = 0.72 + 0.28 * smoothstep( -0.3, 0.4, cos( turn * 28.0 ) ), run = 0.85 + 0.15 * sin( turn * 2.0 - uTime * 2.2 );
        vec3 c = mix( vec3( 0.012, 0.014, 0.018 ), vec3( 0.05, 0.055, 0.065 ), blade ) + uIris * ( 0.10 + 0.34 * blade * blade ) * smoothstep( 0.15, 0.62, r );
        c = mix( c, vec3( 0.002, 0.003, 0.006 ) + uIris * 0.22 * exp( - dot( k, k ) * 26.0 ) + vec3( 0.10, 0.03, 0.14 ) * ( 1.0 - smoothstep( 0.0, 0.3, length( k - vec2( 0.10, -0.12 ) ) ) ) * 0.6, open );
        c += uIris * ring * dots * run * 1.25 + uIris * 0.16 * exp( - abs( r - 0.70 ) * 9.0 ); c *= 1.0 - smoothstep( 0.90, 0.98, length( a ) );
        // a small bright window high on the glass makes it alive
        vec2 h = p - vec2( -0.30, 0.34 ) - slant * 0.05; return c + vec3( 1.5, 1.6, 1.8 ) * ( 1.0 - smoothstep( 0.085, 0.13, length( h * vec2( 1.0, 1.3 ) ) ) ) * 0.9;
      }
      #endif
      void main() {
        // it dissolves in front of a camera that it runs into, all of it alike, or one would look into its hollow inside
        float close = distance( cameraPosition, uMid ) - uThick; if ( close < 2.4 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) > smoothstep( 1.1, 2.4, close ) ) discard;
        float glow = floor( vGlow + 0.5 ); if ( glow == ${GLOW.slat}.0 && vHigh > uCut ) discard; // it is in its box
        float front = gl_FrontFacing ? 1.0 : -1.0; vec3 n = normalize( vN ) * front, to = normalize( cameraPosition - vSpot );
        #ifdef CLEAR
        if ( glow == ${GLOW.flame}.0 ) {
          // blue where the gas comes out, then nearly nothing, then white and yellow
          float in_ = abs( dot( n, to ) ), up = vOn.y, core = in_ * in_;
          vec3 c = mix( vec3( 1.0, 0.42, 0.06 ) * 1.5, vec3( 1.0, 0.80, 0.42 ) * 3.6, core ) * smoothstep( 0.08, 0.34, up ) * ( 1.0 - 0.55 * smoothstep( 0.72, 1.0, up ) ) + vec3( 0.06, 0.26, 1.1 ) * ( 1.0 - smoothstep( 0.02, 0.30, up ) ) * ( 0.5 + in_ );
          float power = dot( uFire, vec3( 0.55 ) ); gl_FragColor = vec4( c * smoothstep( 0.02, 0.5, in_ ) * ( 0.25 + power * 0.8 ), 0.35 * core * smoothstep( 0.1, 0.4, up ) ); return;
        }
        #endif
        // the night takes more from old iron than from porcelain: what is dark is lifted
        vec3 paint = texture2D( tHue, vUv ).rgb; if ( glow == ${GLOW.tint}.0 ) paint *= mix( uTint * 1.35, vec3( 1.0 ), smoothstep( 0.05, 0.22, paint.r - paint.b ) ); // rust and gold stay what they are
        vec3 albedo = pow( max( paint, 0.0 ), vec3( 0.76 ) ), t = texture2D( tFine, vUv ).xyz, m = texture2D( tMade, vUv ).rgb; vec2 bump = t.xy * 2.0 - 1.0; bump *= smoothstep( 0.008, 0.05, length( bump ) ); /* a sheet knows 256 steps: on smooth iron the smallest would shine as squares */ float ao = t.z, rough = m.g, metal = m.r, own = m.b * m.b;
        #ifndef CLEAR
        bool eye = glow == ${GLOW.eyeL}.0 || glow == ${GLOW.eyeR}.0; if ( eye ) { rough = 0.05; metal = 0.0; ao = 1.0; own = 0.0; bump = vec2( 0.0 ); albedo = vec3( 0.0 ); }
        #else
        ao = 1.0; own = 0.0;
        #endif
        { vec3 u, v; along( vUv, n, u, v ); float most = max( dot( u, u ), dot( v, v ) ); if ( most > 0.0 ) n = normalize( n * sqrt( max( 0.05, 1.0 - dot( bump, bump ) ) ) + ( u * bump.x + v * bump.y ) * inversesqrt( most ) ); }
        float facing = clamp( dot( n, to ), 0.0, 1.0 ); vec3 g = glowAt( vSpot.xz + n.xz * 0.8 ), r = reflect( - to, n );
        vec4 city = cityIn( vSpot, r, 0.4 + rough * 5.6 ); vec3 seen = mix( mix( g * 0.6 + uHaze * 0.5, vec3( 0.07, 0.06, 0.15 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) ), city.rgb, city.a );
        // what shines on metal is above all the bright line where the city meets the sky
        float line = ( r.y - 0.14 ) * mix( 5.5, 2.0, rough ), smooth_ = 1.0 - rough; seen += ( 0.55 * exp( - line * line ) + 0.12 * smoothstep( -0.2, 0.9, r.y ) ) * mix( vec3( 0.55, 0.62, 0.95 ), vec3( 0.9 ), 0.4 ) * ( 0.25 + 0.75 * smooth_ ) * 0.7;
        #ifdef CLEAR
        // a pane: hardly there from the front, a mirror from the side, and its dirt has the flame behind it
        float edge = pow( max( 1.0 - facing, 0.0 ), 5.0 ), mirror = 0.05 + 0.95 * edge, dirt = clamp( metal, 0.0, 0.9 ); vec3 through = uFire * ( 0.10 + 0.55 * dirt );
        vec3 c = seen * mirror * ( 1.0 - dirt * 0.6 ) + albedo * dirt * ( dusk( n, g, vHigh, 1.0 ) * 0.6 + through ) + uFire * ( 0.08 + 0.09 * uStage + 0.05 * edge ) + vec3( 0.7, 0.8, 1.0 ) * 1.6 * pow( max( dot( r, MOON ), 0.0 ), 220.0 );
        gl_FragColor = vec4( c, clamp( dirt * 0.62 + mirror * 0.8, 0.0, 0.92 ) );
        #else
        // glaze and metal throw back more at their edge; what is under the paint only a metal has
        vec3 base = mix( vec3( 0.04 ), albedo, metal ), shine = base + ( max( vec3( smooth_ ), base ) - base ) * pow( max( 1.0 - facing, 0.0 ), 5.0 ); float hidden = mix( 0.3, 1.0, ao );
        vec3 c = albedo * ( 1.0 - metal ) * dusk( n, g, vHigh, ao ) * 1.35 + shine * seen * hidden * 1.45 + ( g * 0.5 + uHaze * 0.25 ) * pow( max( 1.0 - facing, 0.0 ), 3.0 ) * ( 0.25 + 0.75 * smooth_ ) * hidden * 0.5;
        c += shine * vec3( 0.75, 0.84, 1.0 ) * mix( 0.4, 5.0, smooth_ * smooth_ ) * pow( max( dot( r, MOON ), 0.0 ), mix( 6.0, 160.0, smooth_ * smooth_ ) ) * hidden;
        // the light of its own flame, as far as it reaches this place
        c += ( albedo * ( 1.0 - metal ) + base * metal * 0.85 + shine * 0.10 ) * uFire * own * 2.9 + mix( albedo, base, metal ) * uFire * 0.05 * ( 0.5 - 0.5 * n.y ) * ( 1.0 - smoothstep( 0.0, 1.3, vHigh ) ) * ao; // and what the pavement gives back of it
        c += ( albedo * ( 1.0 - metal ) + base * metal * 0.7 ) * ao * uStage * ( vec3( 0.42, 0.40, 0.46 ) * pow( max( dot( n, normalize( to + vec3( 0.0, 0.7, 0.0 ) ) ), 0.0 ), 1.5 ) + uFire * 0.10 * ( 0.6 - 0.4 * n.y ) );
        if ( eye ) c = lens( vOn, n, to ) + seen * ( 0.05 + 0.7 * pow( max( 1.0 - facing, 0.0 ), 4.0 ) );
        else if ( glow == ${GLOW.warm}.0 ) c = vec3( 2.6, 1.1, 0.2 );
        else if ( glow == ${GLOW.cyan}.0 ) c = vec3( 0.2, 1.7, 2.5 ) * ( 0.8 + 0.4 * sin( uTime * mix( 3.0, 0.6, uStill ) + vSpot.y * 40.0 ) );
        else if ( glow == ${GLOW.red}.0 ) c = vec3( 2.8, 0.10, 0.05 ) * mix( 0.12 + 0.88 * step( 0.55, fract( uTime * 0.7 ) ), 0.6, uStill );
        else if ( glow == ${GLOW.voice}.0 ) c = uFire * ( vOn.x > 0.5 ? 0.35 + 1.9 * uTalk : 0.85 );
        else if ( glow == ${GLOW.lampA}.0 ) c = uLamps[ 0 ] * ( 0.65 + 0.35 * facing );
        else if ( glow == ${GLOW.lampB}.0 ) c = uLamps[ 1 ] * ( 0.65 + 0.35 * facing );
        else if ( glow == ${GLOW.wire}.0 ) c = heat( uHeat ) * ( 0.75 + 0.25 * facing );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
        #endif
      }`,
  });
}
