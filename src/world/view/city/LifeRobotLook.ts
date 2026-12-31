import { BufferAttribute, BufferGeometry, DoubleSide, type Mesh, ShaderMaterial, SRGBColorSpace, type Texture, TextureLoader } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Disposer } from '@/game/arenas/kit';
import { assetUrl } from '@/services/assetUrl';
import { AXLES, ROBOT, WHEELS } from './LifeRobotPose';
import { type Copies, copies, fog } from './LifeShape';
import { DUSK_GLSL } from './PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './shared';

/** What a corner is made of or how it glows, and what moves it (1 to 6 are the wheels), as tools/robot/build.py writes it down. */
export const KIND = { paint: 0, plastic: 1, rubber: 2, glass: 3, metal: 4, solar: 5, cloth: 6, gloss: 7, face: 8, headL: 10, headR: 11, lowL: 12, lowR: 13, tailL: 14, tailR: 15, trim: 16, ring: 17, beacon: 18, sensor: 19 } as const;
export const MOVE = { body: 0, mast: 7, flag: 8, arm: 11 } as const;
/** Whole numbers in the file are twentieths of a millimetre. The mast stands to the right at the back. */
const UNIT = 20000, MAST = [-0.125, -0.28, 0.6] as const;

let file: Promise<Map<string, BufferGeometry>> | undefined;
/** Only read once. */
const read = () => (file ??= new GLTFLoader().loadAsync(assetUrl('assets/robot/robot.glb')).then(({ scene }) => { const all = new Map<string, BufferGeometry>(); scene.traverse((o) => { if ((o as Mesh).isMesh) all.set(o.name, (o as Mesh).geometry); }); return all; }).catch((e: unknown) => { file = undefined; throw e; }));

/** A body with six times the same wheel. A wheel keeps its middle at zero: the shader turns it and puts it where it stands. */
export function assemble(body: BufferGeometry, wheel: BufferGeometry): BufferGeometry {
  const n = body.attributes.position.count, w = wheel.attributes.position.count, all = n + 6 * w, at = new Float32Array(all * 3), up = new Float32Array(all * 3), uv = new Float32Array(all * 2), what = new Uint8Array(all * 4), index = new Uint32Array(body.index!.count + 6 * wheel.index!.count); let o = 0, k = 0;
  const put = (g: BufferGeometry, side: number, move?: number) => {
    const { position: p, normal, uv: t, _part: part } = g.attributes, from = o;
    // the outer side of the wheel in the file looks to the left: on the right it stands the other way round
    for (let i = 0; i < p.count; i++, o++) { at.set([(p.getX(i) / UNIT) * side, p.getY(i) / UNIT, (p.getZ(i) / UNIT) * side], o * 3); up.set([normal.getX(i) * side, normal.getY(i), normal.getZ(i) * side], o * 3); uv.set([t.getX(i), t.getY(i)], o * 2); what.set([part.getX(i), move ?? part.getY(i), part.getZ(i), 0], o * 4); }
    for (let i = 0; i < g.index!.count; i++) index[k++] = from + g.index!.getX(i);
  };
  put(body, 1); AXLES.forEach((a, i) => put(wheel, Math.sign(a.x), i + 1));
  const g = new BufferGeometry(); g.setIndex(new BufferAttribute(index, 1)); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(up, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setAttribute('aWhat', new BufferAttribute(what, 4)); return g;
}

export interface Carts { near: Copies; far: Copies }
/** The robots near and far, with what is painted on them. */
export async function dressRobots(d: Disposer, s: Shared, gone: () => boolean, close: number, most: number): Promise<Carts | null> {
  const load = new TextureLoader(), [all, body, fine] = await Promise.all([read(), load.loadAsync(assetUrl('assets/robot/robot.webp')), load.loadAsync(assetUrl('assets/robot/robot-n.webp'))]), art = [body, fine];
  if (gone()) { for (const t of art) t.dispose(); return null; }
  body.colorSpace = SRGBColorSpace; for (const t of art) { t.anisotropy = Math.min(8, s.q.anisotropy); d.add(t); }
  await s.gr.upload(art); if (gone()) return null;
  const look = d.add(robotLook(s, body, fine)), of = (name: string) => { const g = all.get(name); if (!g) throw new Error(`Modell fehlt: ${name}`); return g; };
  return { near: copies(d.add(assemble(of('bodyNear'), of('wheelNear'))), look, close, ROBOT), far: copies(d.add(assemble(of('bodyFar'), of('wheelFar'))), look, most, ROBOT) };
}

const f = (v: number) => v.toFixed(4);
/** What is the same for a whole robot is flat: between corners that are the same it would still differ by a hair, and jump where only the fraction of it counts. */
const SHARED = 'varying vec3 vN, vAt, vSpot, vL, vM; varying vec2 vUv; varying float vHigh; flat varying vec4 vEye; flat varying vec2 vOwn; flat varying float vKind, vPart;';
function robotLook(s: Shared, body: Texture, fine: Texture): ShaderMaterial {
  const { uTime, uGlow, uHaze } = s.uniforms;
  return new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, ...s.around, tBody: { value: body }, tFine: { value: fine }, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 ${ROBOT.join(', ')}, aWhat; uniform float uTime, uStill;
      ${SHARED}
      #include <fog_pars_vertex>
      vec2 spin( vec2 p, float a ) { float c = cos( a ), s = sin( a ); return vec2( p.x * c - p.y * s, p.y * c + p.x * s ); }
      vec3 turned( vec3 v ) { float c = cos( aAt.w ), s = sin( aAt.w ); return vec3( v.x * c + v.z * s, v.y, v.z * c - v.x * s ); }
      /** The body on its springs: nose up, then its left side up. */
      vec3 swayed( vec3 v ) { v.zy = spin( v.zy, aBy.x ); v.xy = spin( v.xy, aBy.y ); return v; }
      vec3 borne( vec3 p ) { const vec3 at = vec3( 0.0, 0.17, 0.0 ); return swayed( p - at ) + at + vec3( 0.0, aBy.z, 0.0 ); }
      vec3 hub( float i, float low ) { return vec3( mix( ${f(WHEELS.x)}, -${f(WHEELS.x)}, mod( i, 2.0 ) ), ${f(WHEELS.r)} + low, ${f(WHEELS.z)} * ( 1.0 - floor( i * 0.5 ) ) ); }
      float lowOf( float i ) { return i < 3.5 ? aLow[ int( i ) ] : aRoll[ int( i ) - 4 ]; }
      void main() {
        float move = floor( aWhat.y + 0.5 ), w = aWhat.z / 255.0; vec3 p = position, n = normal;
        vUv = uv; vKind = aWhat.x; vL = position; vM = normal; vEye = aEye; vPart = move;
        if ( move > 0.5 && move < 6.5 ) {
          float i = move - 1.0, a = mod( i, 2.0 ) < 0.5 ? aRoll.z : aRoll.w;
          // the top goes ahead
          p.zy = spin( p.zy, - a ); n.zy = spin( n.zy, - a ); p += hub( i, lowOf( i ) );
        } else {
          if ( move == ${MOVE.flag}.0 ) {
            // it lies in the wind, hangs a little when there is none, and flutters the more the further out
            float along = p.z - ${f(MAST[1])}, pull = fract( aFlag.y * 0.5 ) * 2.0, wave = ( 1.0 - 0.8 * uStill ) * ( 0.25 + 0.75 * pull ) * sin( uTime * ( 6.0 + 9.0 * pull ) - along * 34.0 + aBy.w * 20.0 + p.y * 9.0 );
            vec2 q = spin( vec2( along, wave * along * 0.16 ), aFlag.x ); p = vec3( ${f(MAST[0])} + q.y, p.y - along * along * 2.6 * ( 1.0 - pull ), ${f(MAST[1])} + q.x ); n = vec3( cos( aFlag.x ), 0.0, - sin( aFlag.x ) ); n.xz += vec2( n.z, - n.x ) * wave * 0.45;
          }
          if ( move == ${MOVE.flag}.0 || move == ${MOVE.mast}.0 ) p.xz += aFlag.zw * w * w * 4.9;
          p = borne( p ); n = swayed( n );
          if ( move > ${MOVE.arm}.0 - 0.5 ) { float i = move - ${MOVE.arm}.0; p += w * ( hub( i, lowOf( i ) ) - borne( hub( i, 0.0 ) ) ); }
        }
        vOwn = vec2( aBy.w, aFlag.y ); vHigh = p.y; vN = turned( n ); vAt = turned( p ) + aAt.xyz; vSpot = ( modelMatrix * vec4( vAt, 1.0 ) ).xyz;
        vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tBody, tFine; uniform float uTime, uStill; uniform vec3 uHaze;
      ${SHARED}
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL}
      const vec3 CYAN = vec3( 0.1, 1.35, 2.3 ), WHITE = vec3( 1.5, 2.6, 3.1 ), AMBER = vec3( 3.2, 1.0, 0.05 );
      float edge( float d, float w ) { return 1.0 - smoothstep( - w, w, d ); }
      /** The face: two upright bars that blink, look around, grow when somebody comes, become arcs when it is glad, and move while it speaks. */
      vec3 face( vec2 p, vec3 back ) {
        float own = vOwn.x, shut = smoothstep( 0.93, 0.975, abs( sin( uTime * 0.63 + own * 17.0 ) ) ), mood = fract( vEye.w * 0.5 ) * 2.0, speaks = step( 1.5, vEye.z ), glad = clamp( vEye.z - speaks * 2.0, 0.0, 1.0 ), w = fwidth( p.y ) + 0.0006;
        p -= vec2( vEye.x * 0.026, 0.4808 + vEye.y * 0.012 ); p.x = abs( p.x ) - 0.049;
        float talk = speaks * ( 0.5 + 0.5 * sin( uTime * 9.0 ) * sin( uTime * 5.3 + 1.0 ) ), tall = ( 0.049 + 0.006 * mood ) * ( 1.0 - 0.93 * shut * ( 1.0 - glad ) ) * ( 1.0 - 0.28 * talk ), wide = 0.0123 + 0.003 * mood;
        vec2 q = abs( p ) - vec2( wide, max( tall, 0.003 ) ) + 0.003; float bar = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - 0.003;
        vec2 a = p + vec2( 0.0, 0.016 ); float arc = max( abs( length( a ) - 0.031 ) - 0.0085, - a.y ), d = mix( bar, arc, smoothstep( 0.2, 0.8, glad ) );
        return back + WHITE * 1.2 * edge( d, w ) + CYAN * 0.2 * exp( - max( d, 0.0 ) * 130.0 );
      }
      void main() {
        float kind = floor( vKind + 0.5 ), own = vOwn.x, wheel = step( 0.5, vPart ) * step( vPart, 6.5 ), front = gl_FrontFacing ? 1.0 : -1.0; vec3 n = normalize( vN ) * front, to = normalize( cameraPosition - vSpot );
        vec3 t = texture2D( tFine, vUv ).xyz; vec2 bump = t.xy * 2.0 - 1.0; vec3 albedo = texture2D( tBody, vUv ).rgb;
        // what is black by day would be a hole at night
        albedo *= kind == ${KIND.rubber}.0 ? 2.8 : kind == ${KIND.plastic}.0 || kind == ${KIND.metal}.0 ? 2.1 : kind == ${KIND.solar}.0 ? 1.8 : 1.0;
        {
          // the small things lie in the directions of the picture
          vec3 dx = dFdx( vSpot ), dy = dFdy( vSpot ); vec2 ux = dFdx( vUv ), uy = dFdy( vUv ); vec3 a = cross( dy, n ), b = cross( n, dx ), u = a * ux.x + b * uy.x, v = a * ux.y + b * uy.y; float m = max( dot( u, u ), dot( v, v ) );
          if ( m > 0.0 && kind != ${KIND.cloth}.0 ) n = normalize( n * sqrt( max( 0.05, 1.0 - dot( bump, bump ) ) ) + ( u * bump.x + v * bump.y ) * front * inversesqrt( m ) );
        }
        float ao = kind == ${KIND.cloth}.0 ? 1.0 : t.z, rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 4.0 ); vec3 g = glowAt( vAt.xz + n.xz * 0.8 ), r = reflect( - to, n );
        // how much it mirrors straight on, how soft, and how much at the edge
        vec3 gloss = kind == ${KIND.paint}.0 ? vec3( 0.05, 2.6, 0.55 ) : kind == ${KIND.glass}.0 || kind == ${KIND.face}.0 ? vec3( 0.09, 0.4, 0.95 ) : kind == ${KIND.gloss}.0 ? vec3( 0.08, 1.6, 0.85 ) : kind == ${KIND.rubber}.0 ? vec3( 0.03, 4.0, 0.3 ) : kind == ${KIND.cloth}.0 ? vec3( 0.0, 5.0, 0.03 ) : vec3( 0.05, 3.0, 0.55 );
        vec4 city = cityIn( vSpot, r, gloss.y ); vec3 seen = mix( mix( g * 0.55 + uHaze * 0.5, vec3( 0.05, 0.04, 0.13 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) ), city.rgb, city.a );
        vec3 c = albedo * dusk( n, g, vHigh, ao ) * 1.15 + seen * ( gloss.x + gloss.z * rim ) * ao + vec3( 0.6, 0.7, 1.0 ) * gloss.x * 5.0 * pow( max( dot( r, vec3( -0.465, 0.788, 0.404 ) ), 0.0 ), 48.0 );
        float signal = floor( vOwn.y * 0.5 + 0.001 ) - 1.0, blink = step( 0.0, sin( uTime * 9.5 + own ) ) * ( 1.0 - 0.6 * uStill ), brake = step( 1.95, vEye.w ), turn = mix( uTime * 5.2 + own * 9.0, own * 9.0, uStill );
        if ( wheel > 0.5 ) {
          // the ring lights the tyre around it, and one part of it is a little brighter: so one sees it turn
          float far = length( vL.yz ), ring = abs( far - 0.0692 ), out_ = step( 0.0, vL.x * vM.x ) * smoothstep( 0.02, 0.05, abs( vL.x ) );
          if ( kind == ${KIND.ring}.0 ) c = mix( CYAN, WHITE, 0.55 ) * ( 0.95 + 0.3 * smoothstep( 0.5, 1.0, sin( atan( vL.y, vL.z ) * 3.0 ) ) ); else c += ( albedo + 0.012 ) * CYAN * out_ * 1.5 * exp( - ring * 55.0 );
        }
        else if ( kind == ${KIND.face}.0 ) c = face( vL.xy, c );
        else if ( kind == ${KIND.headL}.0 || kind == ${KIND.headR}.0 ) c = WHITE * 1.5;
        else if ( kind == ${KIND.lowL}.0 || kind == ${KIND.lowR}.0 ) { float mine = kind == ${KIND.lowL}.0 ? 1.0 : -1.0; c = signal == mine ? mix( vec3( 0.12, 0.05, 0.01 ), AMBER, blink ) : WHITE * 1.1; }
        else if ( kind == ${KIND.tailL}.0 || kind == ${KIND.tailR}.0 ) { float mine = kind == ${KIND.tailL}.0 ? 1.0 : -1.0; c = signal == mine ? mix( vec3( 0.12, 0.05, 0.01 ), AMBER, blink ) : vec3( 2.2, 0.06, 0.04 ) * mix( 0.55, 1.6, brake ); }
        else if ( kind == ${KIND.trim}.0 ) c = mix( CYAN, WHITE, 0.45 ) * 1.05;
        else if ( kind == ${KIND.sensor}.0 ) c = mix( CYAN, WHITE, 0.4 ) * ( 0.55 + 0.75 * smoothstep( 0.2, 1.0, sin( turn * 0.8 - atan( vL.x, vL.z - 0.2295 ) ) ) );
        else {
          // the lamp on the mast sweeps over the roof and what stands on it
          vec3 l = vec3( ${f(MAST[0])}, 1.035, ${f(MAST[1])} ) - vL; float d = dot( l, l ); vec2 beam = normalize( - l.xz + 1e-4 );
          float sweep = 0.12 + 0.88 * pow( max( dot( beam, vec2( sin( turn ), cos( turn ) ) ) * 0.5 + 0.5, 0.0 ), 7.0 );
          if ( kind == ${KIND.beacon}.0 ) c = AMBER * ( 0.5 + 1.3 * pow( max( dot( normalize( vN.xz + 1e-4 ), normalize( ( cameraPosition - vSpot ).xz ) ) * 0.5 + 0.5, 0.0 ), 2.0 ) * ( 0.35 + 0.65 * sweep ) );
          else {
            c += albedo * vec3( 1.0, 0.34, 0.03 ) * max( dot( normalize( vM ) * front, l * inversesqrt( d ) ), 0.0 ) * sweep * 0.34 / ( d + 0.06 );
            // the bar at the back and the lamps in front shine onto what is around them
            c += albedo * CYAN * ( 0.5 * exp( - length( vec2( vL.y - 0.285, max( vL.z + 0.36, 0.0 ) ) ) * 26.0 ) + 0.35 * exp( - length( vec3( abs( vL.x ) - 0.155, vL.y - 0.33, vL.z - 0.41 ) ) * 17.0 ) );
            // what is written on it can be read, even in the shade
            if ( kind == ${KIND.paint}.0 || kind == ${KIND.cloth}.0 ) c += albedo * 0.07;
          }
        }
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  });
}
