import { type BufferGeometry, CustomBlending, Matrix4, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { COLUMN as STAR } from '../../city/places';
import { victory } from './LandmarksQuadriga';
import { Shape } from './LandmarksShape';
import type { Shared } from './shared';

/** Where they stand in the world: the television tower, the Victory Column, the dome of the cathedral, and the towers of the two churches on Gendarmenmarkt. The houses below the domes are in the data. */
const TOWER = [2081, -156], COLUMN = [STAR.x, STAR.z], DOM = [1507, 23], TWINS = [[909.9, 532], [925, 716.4]];
const m = new Matrix4(), t = new Matrix4();
type Row = readonly [number, number];
const ball = (r: number, y: number, n: number): Row[] => Array.from({ length: n + 1 }, (_, j) => { const w = (j / n - 0.5) * Math.PI; return [Math.cos(w) * r, y + Math.sin(w) * r]; });

/** All that is seen above the roofs from far away, in the coordinates of the world. A light is a corner without a size: the shader draws it as a spot that faces the eye, and big ones have to come first. */
export function far(fine: boolean): BufferGeometry {
  const s = new Shape(), seg = fine ? 24 : 12;
  const light = (x: number, y: number, z: number, size: number, power: number, hue: 'gold' | 'white' | 'relief') => { const from = s.count; s.as(hue, 1, size, power).quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]); s.spot(from, x, y, z); };
  { // 368 m: shaft, ball with its bands of windows, and the antenna in red and white
    const [x, z] = TOWER;
    s.as('stone').lathe([[16, 0], [11.5, 9], [8.6, 30], [7.2, 80], [6, 140], [5.2, 201]], seg, x, z);
    s.as('roof').lathe(ball(16, 216, fine ? 14 : 8), seg, x, z);
    s.as('lamp', 0, 1, 1.5).lathe([[16.5, 212.4], [16.8, 215]], seg, x, z); s.as('line', 0, 1, 1.6).lathe([[16.8, 217.6], [16.5, 219.4]], seg, x, z).lathe([[14.1, 207], [14.9, 208.4]], seg, x, z);
    s.as('stone').lathe([[6.4, 231], [6.4, 236], [4.6, 236], [4.2, 250]], seg, x, z).as('relief').lathe([[2.7, 250], [2.5, 290], [1.7, 292], [1.4, 330], [0.8, 332], [0.5, 368]], 8, x, z);
    light(x, 216, z, 95, 0.3, 'white'); light(x, 369, z, 15, 1.7, 'relief'); light(x, 332, z, 10, 1.2, 'relief'); light(x, 291, z, 10, 1.2, 'relief'); light(x, 250, z, 10, 1.2, 'relief');
  }
  { // 67 m: base, round hall, the shaft in its parts, and Victory in gold. From near by it is hidden inside of the model in LandmarksPlain.ts
    const [x, z] = COLUMN;
    s.as('stone').slab(10.2, 10.2, 0, 9.2, x, z).lathe([[4.5, 9], [4.5, 18.6], [7.5, 18.7], [7.5, 19.8], [3, 19.9]], seg, x, z).lathe([[3.5, 19.8], [3.3, 29.6], [3.4, 30.2], [3, 30.6], [2.9, 40.6], [3, 41.2], [2.6, 41.6], [2.5, 51.2], [2.4, 52], [4, 53.02], [4, 53.2], [2, 53.2], [1.7, 55.6], [1.9, 58.2], [0.4, 58.5]], seg, x, z);
    s.as('gold').lathe([[3.42, 29.6], [3.6, 30.3]], seg, x, z).lathe([[3.05, 40.6], [3.2, 41.3]], seg, x, z);
    const from = s.count; s.as('gold'); victory(s, 7); s.move(from, m.makeRotationY(Math.PI / 2).scale(new Vector3(2.6, 2.6, 2.6)).premultiply(t.makeTranslation(x, 58.6, z)));
    light(x, 26, z, 30, 0.3, 'gold'); light(x, 64, z, 26, 0.75, 'gold');
  }
  { // 98 m: the great dome with its lantern and cross, and the four towers around it
    const [x, z] = DOM, dome = (r: number, y: number, high: number, a: number, b: number) => {
      s.as('stone').lathe([[r, 41], [r, y - 1], [r * 1.08, y - 1], [r * 1.08, y]], seg, a, b);
      s.as('copper').lathe(Array.from({ length: 8 }, (_, j) => { const w = (j / 7) * 1.42; return [r * Math.cos(w), y + high * Math.sin(w)] as const; }), seg, a, b).as('stone').lathe([[r * 0.14, y + high * 0.98], [r * 0.14, y + high * 1.25]], 8, a, b).as('gold').lathe([[r * 0.17, y + high * 1.25], [r * 0.05, y + high * 1.4], [0.1, y + high * 1.75]], 8, a, b);
    };
    dome(16.5, 58, 21, x, z); for (const [e, f] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) dome(6, 51, 8, x + e * 33, z + f * 34);
    light(x, 66, z, 62, 0.16, 'white');
  }
  for (const [x, z] of TWINS) { // 70 m: a ring of columns around the tower that the data have, a drum, the dome and a figure in gold
    const n = fine ? 16 : 10;
    s.as('stone').lathe([[12.4, 23], [12.4, 24.2], [9.4, 24.2]], seg, x, z); for (let i = 0; i < n; i++) { const w = (i / n) * Math.PI * 2; s.lathe([[0.85, 24.2], [0.7, 36.4], [1, 37]], 6, x + Math.cos(w) * 11.2, z + Math.sin(w) * 11.2); }
    s.lathe([[10, 37], [12.4, 37], [12.6, 39], [12.2, 39], [12.2, 40.2], [9.5, 40.2], [9.5, 50.4], [10.4, 50.6], [10.4, 51.8], [9.7, 51.8]], seg, x, z);
    s.as('copper').lathe(Array.from({ length: 8 }, (_, j) => { const w = (j / 7) * 1.45; return [9.7 * Math.cos(w), 51.8 + 11.5 * Math.sin(w)] as const; }), seg, x, z);
    s.as('gold').lathe([[1.3, 63], [1.1, 64.2], [0.45, 64.6], [0.75, 66.4], [0.5, 68], [0.1, 70]], 8, x, z);
  }
  return s.done();
}

/** A look of its own without the fog of the streets: it gets paler towards the ground and lets the sky through. What is beyond the end of the picture is drawn nearer and smaller, which looks just the same. */
export function farLook(d: Disposer, s: Shared, eye: { value: Vector3 }): ShaderMaterial {
  const mid = ([x, z]: readonly number[]) => `vec3( ${x.toFixed(1)}, 0.0, ${z.toFixed(1)} )`;
  return d.add(new ShaderMaterial({
    uniforms: { uTime: s.uniforms.uTime, uEye: eye }, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 aLook; uniform vec3 uEye; flat varying int vKind; varying vec3 vAt, vN, vLit, vRay; varying vec2 vP;
      void main(){ vKind = int( aLook.x + 0.5 ); vLit = aLook.yzw; vAt = position; vRay = position - uEye; vN = normal; vP = uv * 2.0 - 1.0;
        vec3 mid = position.x < 0.0 ? ${mid(COLUMN)} : position.x > 1800.0 ? ${mid(TOWER)} : ${mid(DOM)}; float near = min( 1.0, 2250.0 / length( mid.xz - uEye.xz ) );
        if ( vKind == 5 || vKind == 6 ) near *= 0.985; // so far away the depth is too coarse to keep bands of light in front of their wall
        vec4 p = modelViewMatrix * vec4( uEye + ( position - uEye ) * near, 1.0 ); if ( vLit.x > 0.5 ) p.xy += vP * vLit.y * near; gl_Position = projectionMatrix * p;
        if ( vLit.x > 0.5 ) gl_Position.z = gl_Position.w * ( 0.99999 - 0.00002 / vLit.y ); } // behind the towers, a small light before a big one, or one would cut a hole into the other`,
    fragmentShader: `flat varying int vKind; varying vec3 vAt, vN, vLit, vRay; varying vec2 vP; uniform float uTime;
      void main(){
        vec3 n = normalize( vN ); float r = length( vP ), beat = 0.5 + 0.5 * sin( uTime * 2.6 + vAt.y * 0.02 );
        if ( vLit.x > 0.5 ) { // a light: only adds
          vec3 hue = vKind == 7 ? vec3( 1.0, 0.55, 0.14 ) : vKind == 8 ? vec3( 0.3, 0.75, 1.0 ) : vec3( 1.0, 0.03, 0.04 ) * ( 0.25 + 1.6 * beat * beat * beat );
          gl_FragColor = vec4( hue * vLit.z * ( pow( max( 0.0, 1.0 - r ), 2.4 ) + ( vKind == 8 ? 0.0 : exp( - r * r * 60.0 ) ) ), 0.0 ); if ( r > 1.0 ) discard; return; }
        bool gate = vAt.x < 0.0; float up = exp( - max( 0.0, vAt.y ) / ( gate ? 40.0 : 90.0 ) ), side = 0.55 + 0.45 * dot( n, normalize( vec3( gate ? 0.8 : -0.8, 0.1, 0.5 ) ) );
        vec3 c = vec3( 0.075, 0.07, 0.16 ) * side + vec3( 0.2, 0.05, 0.22 ) * up * side;
        if ( vKind == 0 && gate ) c = c * 0.4 + vec3( 0.75, 0.4, 0.15 ) * side * exp( - mod( vAt.y - 20.0, 11.0 ) / 9.0 ) * ( vAt.y < 20.0 ? 0.12 : 0.8 );
        else if ( vKind == 0 && vAt.x < 1800.0 ) c = c * 0.6 + vec3( 0.3, 0.19, 0.1 ) * side * exp( - max( 0.0, vAt.y - ( vAt.x < 1200.0 ? 24.0 : 42.0 ) ) / 20.0 );
        else if ( vKind == 2 ) c = mix( vec3( 0.62, 0.05, 0.06 ), vec3( 0.55, 0.52, 0.58 ), step( 0.5, fract( vAt.y / 19.0 ) ) ) * ( 0.3 + 0.5 * side );
        else if ( vKind == 3 ) c = vec3( 0.02, 0.13, 0.14 ) * ( 0.2 + side * side ) + vec3( 0.0, 0.2, 0.28 ) * pow( max( 1.0 - abs( n.x ), 0.0 ), 3.0 );
        else if ( vKind == 4 ) c = vec3( 0.2, 0.2, 0.32 ) * ( 0.25 + side ) + vec3( 0.35, 0.1, 0.4 ) * max( 0.0, - n.y ) + 0.25 * pow( max( 0.0, dot( n, normalize( vec3( -0.7, 0.55, 0.45 ) ) ) ), 12.0 );
        else if ( vKind == 5 ) c = vec3( 1.0, 0.56, 0.2 ) * vLit.z;
        else if ( vKind == 6 ) c = vec3( 0.02, 0.62, 1.0 ) * vLit.z;
        else if ( vKind == 7 ) c = vec3( 1.0, 0.56, 0.12 ) * ( 0.5 + 1.1 * side );
        float seen = 0.94 - 0.94 * exp( - max( 0.0, vAt.y ) / ( gate ? 14.0 : 45.0 ) ); if ( vAt.x > 0.0 ) seen = max( seen, 1.0 - smoothstep( 300.0, 1000.0, length( vRay ) ) ); gl_FragColor = vec4( c * seen, seen ); }`,
  }));
}
