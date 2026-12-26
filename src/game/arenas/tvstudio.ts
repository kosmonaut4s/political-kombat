import {
  type BufferGeometry, ClampToEdgeWrapping, Color, CylinderGeometry, DirectionalLight, DoubleSide, FogExp2, Group, HemisphereLight, type InstancedMesh, Mesh, Object3D, PlaneGeometry, PointLight, Quaternion, ShaderMaterial, Shape, SphereGeometry, type Texture, Vector3,
} from 'three';
import { Rng } from '@/utils/random';
import { ambient, bakeEnvironment, Builder, canvasTexture, card, crowd, Disposer, glow, glowing, haze, instances, plain, surface } from './kit';
import { beams, calmFloor, curtain, glossy, lampHousing, merged, patch, people, plate, strut, truss } from './kitCity';
import type { ArenaFactory, ArenaInstance } from './types';
import { tr } from '@/i18n';

const MAGENTA = '#ff2f8e', CYAN = '#22d3ff';
const R = 17, CZ = 3.4; // the LED wall is part of a cylinder around (0, CZ)

/** Curved wall segment; u runs along the arc, v upwards, one unit of `uv` equals one metre. */
function curved(radius: number, a0: number, a1: number, y0: number, y1: number, seg: number): BufferGeometry {
  const g = new PlaneGeometry(1, 1, seg, 1), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const a = a0 + (p.getX(i) + 0.5) * (a1 - a0), y = y0 + (p.getY(i) + 0.5) * (y1 - y0);
    p.setXYZ(i, Math.sin(a) * radius, y, CZ - Math.cos(a) * radius); uv.setXY(i, a * radius, y);
  }
  g.computeVertexNormals();
  return g;
}

const LED = /* glsl */`
varying vec2 vUv; varying vec3 vP; uniform float uT, uE, uGain; uniform sampler2D tTitle, tTicker; uniform vec3 uA, uB; uniform float uMode;
float hash( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float tri( vec2 p, out float id ){ p *= mat2( 1.0, 0.0, 0.5774, 1.1547 ); vec2 i = floor( p ), f = fract( p ); float up = step( f.x + f.y, 1.0 ); id = hash( i + up * 17.3 ); vec3 b = up > 0.5 ? vec3( f.x, f.y, 1.0 - f.x - f.y ) : vec3( 1.0 - f.x, 1.0 - f.y, f.x + f.y - 1.0 ); return min( b.x, min( b.y, b.z ) ); }
void main(){
  vec2 p = vUv; float pulse = 0.75 + uE * 0.6;
  float sweep = 0.5 + 0.5 * sin( p.x * 0.32 + uT * 0.35 );
  vec3 base = mix( uA, uB, smoothstep( -9.0, 9.0, p.x + sin( uT * 0.25 ) * 4.0 ) );
  vec3 c = base * ( 0.05 + 0.10 * smoothstep( 0.0, 6.0, p.y ) );
  if ( uMode < 0.5 ) {
    float id; float e = tri( p * 0.62 + vec2( uT * 0.03, 0.0 ), id );
    float lit = smoothstep( 0.72, 1.0, sin( uT * ( 0.5 + id ) + id * 40.0 ) * 0.5 + 0.5 );
    c += base * ( ( 1.0 - smoothstep( 0.0, 0.035, e ) ) * 0.22 + lit * 0.32 * smoothstep( 0.0, 0.3, e ) ) * pulse * smoothstep( 0.4, 3.2, p.y );
    float ring = abs( length( ( p - vec2( 0.0, 4.02 ) ) * vec2( 1.0, 1.25 ) ) - mod( uT * 1.6, 11.0 ) ); c += base * ( 1.0 - smoothstep( 0.0, 0.5, ring ) ) * 0.35 * pulse;
    // title block
    vec2 q = ( p - vec2( 0.0, 4.02 ) ) / vec2( 9.4, 2.35 ) + 0.5;
    if ( q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ) { vec4 t = texture2D( tTitle, vec2( q.x, q.y ) ); float shine = ( 1.0 - smoothstep( 0.0, 0.09, abs( q.x - 0.4 * q.y - mod( uT * 0.22, 1.9 ) + 0.4 ) ) ); c = mix( c, t.rgb * ( 0.95 + shine * 1.6 ), t.a ); }
  } else {
    // side fins: running bars
    float row = floor( p.y * 3.2 ), k = hash( vec2( row, uMode ) ); float bar = ( 1.0 - smoothstep( 0.2, 0.25, abs( fract( p.y * 3.2 ) - 0.5 ) ) );
    float level = 0.5 + 0.5 * sin( uT * ( 1.5 + k * 3.0 ) + k * 30.0 + p.x * 0.4 ); c += base * bar * ( 0.1 + 0.75 * step( 0.55, level ) * pulse );
  }
  // ticker
  float ty = ( p.y - 0.62 ) / 0.5;
  if ( uMode < 0.5 && ty > 0.0 && ty < 1.0 ) { float s = texture2D( tTicker, vec2( ( p.x + uT * 1.35 ) / 32.0, ty ) ).r; c = mix( vec3( 0.32, 0.01, 0.09 ), vec3( 1.25 ), s ) * ( 0.9 + 0.2 * uE ); }
  if ( uMode < 0.5 ) c += mix( uA, uB, sweep ) * ( ( 1.0 - smoothstep( 0.0, 0.035, abs( p.y - 0.58 ) ) ) + ( 1.0 - smoothstep( 0.0, 0.035, abs( p.y - 1.17 ) ) ) ) * 1.6;
  // visible diodes up close, module seams further away
  float px = max( fwidth( p.x ), fwidth( p.y ) ); vec2 dp = fract( p * 52.0 ) - 0.5; float dots = ( 1.0 - smoothstep( 0.1, 0.55, length( dp ) ) );
  c *= mix( 1.6 * dots, 1.0, smoothstep( 0.003, 0.009, px ) );
  vec2 seam = abs( fract( p * vec2( 1.0, 1.0 ) ) - 0.5 ); c *= 1.0 - 0.18 * smoothstep( 0.494, 0.5, max( seam.x, seam.y ) );
  gl_FragColor = vec4( c * uGain, 1.0 );
}`;

/** Rounded armchair, facing +z, seat height 0.45. */
function chair(): { shell: BufferGeometry; metal: BufferGeometry } {
  const s = new Shape();
  s.absarc(0, 0, 0.46, Math.PI * 0.98, Math.PI * 2.02, false); s.absarc(0, 0, 0.36, Math.PI * 2.02, Math.PI * 0.98, true); s.closePath();
  const back = plate(s, 0.56, { bevel: 0.025, curve: 18 }).rotateX(Math.PI / 2).translate(0, 0.72, 0), p = back.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.75) p.setY(i, p.getY(i) + Math.max(0, -p.getZ(i)) * 0.55);
  back.computeVertexNormals();
  return {
    shell: merged([back, new CylinderGeometry(0.39, 0.41, 0.16, 26).translate(0, 0.42, 0.02), new SphereGeometry(0.36, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.16, 1).translate(0, 0.5, 0.02)]),
    metal: merged([new CylinderGeometry(0.035, 0.035, 0.34, 10).translate(0, 0.2, 0), new CylinderGeometry(0.26, 0.3, 0.03, 24).translate(0, 0.015, 0)]),
  };
}

export const create: ArenaFactory = async ({ renderer, q, reflection }) => {
  const d = new Disposer(), root = new Group(), rng = new Rng(52);
  const [noise, floorMat] = await Promise.all([d.env('noise', { srgb: false }), surface(d, 'marble', { tile: 6, color: '#191b22', roughness: 0.16, metalness: 0.1 })]);
  const black = plain(d, { color: '#0c0d11', roughness: 0.55 }), gloss = plain(d, { color: '#0e1016', roughness: 0.14, metalness: 0.3 }), steel = plain(d, { color: '#6b717c', roughness: 0.4, metalness: 0.8 });
  const drape = plain(d, { color: '#120d1a', roughness: 0.95, side: DoubleSide }), white = plain(d, { color: '#c9ccd6', roughness: 0.35 });
  const mag = glowing(d, MAGENTA, 2.6), cya = glowing(d, CYAN, 2.4), red = glowing(d, '#ff1420', 3);
  const uT = { value: 0 }, uE = { value: 0 };

  // ---------------------------------------------------------------- floor with inlaid LED lines
  glossy(floorMat, reflection, 1.15, 0.03);
  calmFloor(floorMat, 0.1, q.reflectWorld ? '#ffffff' : '#9a9a9a');
  patch(floorMat, 'ledfloor', (sh) => {
    Object.assign(sh.uniforms, { uT, uE, uA: { value: new Color(MAGENTA) }, uB: { value: new Color(CYAN) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp;').replace('#include <project_vertex>', '#include <project_vertex>\nvFp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp; uniform float uT, uE; uniform vec3 uA, uB;\nfloat ln( float x, float w ){ float a = fwidth( x ) * 0.8 + 1e-4; return 1.0 - smoothstep( w - a * 0.4, w + a, abs( x ) ); }')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec2 f = vFp.xz; float r = length( ( f - vec2( 0.0, ${CZ.toFixed(1)} ) ) );
          float mixc = smoothstep( -7.0, 7.0, f.x ); vec3 c = mix( uA, uB, mixc );
          float run = 0.55 + 0.45 * sin( atan( f.x, ${CZ.toFixed(1)} - f.y ) * 14.0 - uT * 3.0 );
          float l = ln( r - 6.6, 0.028 ) * ( 0.5 + 0.9 * run ) + ln( r - 10.2, 0.022 ) * 0.8 + ln( r - 13.4, 0.018 ) * 0.6;
          float ang = atan( f.x, ${CZ.toFixed(1)} - f.y ); float spoke = abs( fract( ang * 3.8197 + 0.5 ) - 0.5 ) / 3.8197 * r;
          l += ln( spoke, 0.014 ) * step( 6.62, r ) * step( r, 15.6 ) * 0.5;
          l += ln( abs( f.y - 2.3 ) , 0.02 ) * ( 1.0 - smoothstep( 3.0, 9.0, abs( f.x ) ) ) * 0.6;
          totalEmissiveRadiance += c * l * ( 0.8 + uE * 1.4 ); }`);
  });
  const ground = new Mesh(d.add(new PlaneGeometry(64, 40).rotateX(-Math.PI / 2)), floorMat);
  { const uv = ground.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 10.7, uv.getY(i) * 6.7); }
  ground.position.z = -4; ground.receiveShadow = true;
  root.add(ground);

  // ---------------------------------------------------------------- LED walls
  const title: Texture = canvasTexture(d, 1024, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.save(); c.transform(1, 0, -0.16, 1, 22, 0);
    c.fillStyle = 'rgba(8,4,16,.72)'; c.fillRect(24, 14, w - 70, h - 28);
    c.fillStyle = '#ff2f8e'; c.fillRect(24, 14, 14, h - 28); c.fillStyle = '#22d3ff'; c.fillRect(w - 60, 14, 14, h - 28);
    c.fillStyle = '#ffffff'; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = '900 118px "Arial Black", "Arial", sans-serif'; c.letterSpacing = '-2px';
    c.fillText(tr('DAS LETZTE WORT'), w / 2 - 6, h / 2 - 20, w - 130);
    c.font = '700 32px Arial, sans-serif'; c.letterSpacing = '9px'; c.fillStyle = '#ffd0e6'; c.fillText(tr('DIE TALKSHOW OHNE REDEZEITBEGRENZUNG'), w / 2, h - 46, w - 170);
    c.restore();
  });
  const ticker = canvasTexture(d, 2048, 32, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '700 23px Arial, sans-serif'; c.textBaseline = 'middle'; c.letterSpacing = '1px';
    const text = tr('LIVE AUF PK TV  +++  GÄSTE UNEINIG, OB SIE SICH UNEINIG SIND  +++  FAKTENCHECK FOLGT NACH DER NÄCHSTEN RUNDE  +++  STUDIOBODEN BLEIBT NEUTRAL  +++  SATIRE  +++  ');
    let x = 0; const m = c.measureText(text).width; c.save(); c.scale(w / Math.max(w, m) , 1); while (x < Math.max(w, m)) { c.fillText(text, x, h / 2 + 1); x += m; } c.restore();
  }, true);
  title.wrapS = title.wrapT = ClampToEdgeWrapping;
  const led = (mode: number, gain: number) => d.add(new ShaderMaterial({
    side: DoubleSide, uniforms: { uT, uE, uGain: { value: gain }, uMode: { value: mode }, tTitle: { value: title }, tTicker: { value: ticker }, uA: { value: new Color(MAGENTA) }, uB: { value: new Color(CYAN) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: LED,
  }));
  root.add(new Mesh(d.add(curved(R - 1.2, -0.385, 0.385, 0.5, 6.1, 40)), led(0, 0.95)));
  const b = new Builder(d);
  const frame = (r: number, a0: number, a1: number, y0: number, y1: number, m = gloss) => b.add(m, curved(r, a0, a1, y0, y1, 24));
  frame(R - 1.25, -0.4, 0.4, 0, 0.5); frame(R - 1.25, -0.4, 0.4, 6.1, 6.5);
  for (const [i, a] of [0.455].entries()) for (const s of [-1, 1]) {
    const m = new Mesh(d.add(curved(R - 1.8 - i * 0.7, s * (a - 0.045), s * (a + 0.045), 0.3, 7.2 - i * 0.4, 6)), led(i + 1 + (s > 0 ? 4 : 0), 0.9));
    root.add(m);
    const mid = s * a, r = R - 1.7 - i * 0.7;
    b.box(black, 1.75, 7.5 - i * 0.4, 0.14, { x: Math.sin(mid) * r, z: CZ - Math.cos(mid) * r - 0.04, ry: -mid });
  }

  // ---------------------------------------------------------------- side walls and back of the studio
  b.add(drape, curtain(CZ, 25, 0.5, Math.PI * 2 - 0.5, 12, 110)).add(drape, curtain(CZ, 21, -0.56, 0.56, 12, 26));
  for (let i = 0; i < 9; i++) { const a = 0.78 + (i / 8) * (Math.PI * 2 - 1.56); b.box(i % 2 ? mag : cya, 0.08, 9, 0.08, { x: Math.sin(a) * 24, z: CZ - Math.cos(a) * 24 }); }
  b.box(black, 60, 0.3, 60, { y: 11.8, z: 2 });

  // ---------------------------------------------------------------- presenter's desk and guest chairs
  const desk = new Shape(); desk.absarc(0, 0, 3.1, Math.PI * 1.27, Math.PI * 1.73, false); desk.absarc(0, 0, 2.25, Math.PI * 1.73, Math.PI * 1.27, true); desk.closePath();
  const rim = new Shape(); rim.absarc(0, 0, 3.13, Math.PI * 1.27, Math.PI * 1.73, false); rim.absarc(0, 0, 3.08, Math.PI * 1.73, Math.PI * 1.27, true); rim.closePath();
  const foot = new Shape(); foot.absarc(0, 0, 2.95, Math.PI * 1.3, Math.PI * 1.7, false); foot.absarc(0, 0, 2.55, Math.PI * 1.7, Math.PI * 1.3, true); foot.closePath();
  const lay = (s: Shape, h: number, y: number) => plate(s, h, { curve: 30 }).rotateX(Math.PI / 2).rotateY(Math.PI).scale(1, 1, 1).translate(0, y, 0);
  const DZ = -9.4;
  b.add(white, lay(desk, 0.06, 0.98), { z: DZ }).add(gloss, lay(foot, 0.9, 0.48), { z: DZ }).add(mag, lay(rim, 0.05, 0.92), { z: DZ }).add(cya, lay(rim, 0.03, 0.1), { z: DZ });
  const logo = canvasTexture(d, 256, 128, (c, w, h) => { c.fillStyle = '#0a0b10'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff2f8e'; c.beginPath(); c.moveTo(34, 20); c.lineTo(128, 20); c.lineTo(108, 108); c.lineTo(14, 108); c.fill(); c.fillStyle = '#fff'; c.font = '900 72px "Arial Black", Arial, sans-serif'; c.textBaseline = 'middle'; c.fillText('PK', 30, 68, 84); c.fillText('TV', 138, 68, 96); });
  const sign = new Mesh(d.add(new PlaneGeometry(0.95, 0.475)), glowing(d, '#ffffff', 1.25, logo)); sign.position.set(0, 0.52, DZ + 3.02); root.add(sign);
  const ch = chair(), shell = plain(d, { color: '#7c1233', roughness: 0.6 }), seats: [number, number, number][] = [[-3.5, -6.6, 0.5], [-4.75, -5.75, 0.72], [3.5, -6.6, -0.5], [4.75, -5.75, -0.72], [0, -8.1, 0]];
  instances(d, root, ch.shell, shell, seats.length, (i, o) => { o.position.set(seats[i][0], 0, seats[i][1]); o.rotation.y = seats[i][2]; });
  instances(d, root, ch.metal, steel, seats.length, (i, o) => { o.position.set(seats[i][0], 0, seats[i][1]); o.rotation.y = seats[i][2]; });
  for (const s of [-1, 1]) {
    b.cyl(gloss, 0.3, 0.3, 0.02, 22, { x: s * 4.0, y: 0.5, z: -5.75 }).cyl(steel, 0.025, 0.025, 0.5, 8, { x: s * 4.0, z: -5.75 }).cyl(steel, 0.18, 0.2, 0.02, 18, { x: s * 4.0, z: -5.75 });
    for (const e of [-0.1, 0.12]) b.cyl(plain(d, { color: '#a8d4e0', roughness: 0.05, metalness: 0.2 }), 0.032, 0.027, 0.12, 10, { x: s * 4.0 + e, y: 0.52, z: -5.75 + e });
  }
  for (const x of [-0.8, 0.75]) b.box(white, 0.21, 0.004, 0.3, { x, y: 1.012, z: DZ + 2.65, ry: x * 0.3 });

  // ---------------------------------------------------------------- lighting rig
  truss(b, steel, [-13, 5.55, -9.2], [13, 5.55, -9.2], 0.4, 0.62); truss(b, steel, [-13, 7.4, -4.6], [13, 7.4, -4.6], 0.4, 0.62);
  for (const s of [-1, 1]) { truss(b, steel, [s * 9.6, 0, -9.2], [s * 9.6, 5.4, -9.2], 0.4, 0.62); truss(b, steel, [s * 12.6, 7.4, -9.2], [s * 12.6, 7.4, 8], 0.4, 0.8); }
  const heads: { p: Vector3; c: Color; k: number }[] = [];
  for (let i = 0; i < 8; i++) heads.push({ p: new Vector3(-8.4 + i * 2.4, 5.1, -9.1), c: new Color(i % 2 ? CYAN : MAGENTA), k: i });
  for (let i = 0; i < 6; i++) heads.push({ p: new Vector3(-8.5 + i * 3.4, 6.95, -4.5), c: new Color(i % 2 ? '#ffd9b0' : i % 3 ? MAGENTA : CYAN), k: i + 9 });
  for (const h of heads) { b.box(black, 0.3, 0.12, 0.24, { x: h.p.x, y: h.p.y + 0.24, z: h.p.z }); for (const e of [-0.19, 0.19]) b.box(black, 0.035, 0.34, 0.1, { x: h.p.x + e, y: h.p.y - 0.06, z: h.p.z }); }
  const housing: InstancedMesh = instances(d, root, lampHousing(), black, heads.length, (i, o) => { o.position.copy(heads[i].p); });
  housing.frustumCulled = false;
  const cones = beams(d, heads.length, 9.5, 1.15, 0.11);
  root.add(cones.mesh);
  const spots = instances(d, root, new SphereGeometry(0.11, 10, 8), glowing(d, '#ffffff', 5), heads.length, (i, o, tint) => { o.position.copy(heads[i].p); tint.copy(heads[i].c); }, true);
  // static wash lights on the upper truss
  for (let i = 0; i < 9; i++) b.cyl(black, 0.12, 0.16, 0.3, 10, { x: -11.2 + i * 2.8, y: 6.95, z: -4.3, rx: -0.7 }).cyl(glowing(d, i % 2 ? '#ff9ccb' : '#a5ecff', 2.2), 0.13, 0.13, 0.02, 12, { x: -11.2 + i * 2.8, y: 6.95, z: -4.3, rx: -0.7 });

  // ---------------------------------------------------------------- cameras
  const camera = (x: number, z: number, ry: number, h: number) => {
    const g = new Group(), c = new Builder(d);
    for (let k = 0; k < 3; k++) { const a = (k * Math.PI * 2) / 3; c.add(steel, strut([0, 0.18, 0], [Math.cos(a) * 0.52, 0.1, Math.sin(a) * 0.52], 0.045)).cyl(black, 0.075, 0.075, 0.05, 12, { x: Math.cos(a) * 0.52, y: 0.05, z: Math.sin(a) * 0.52 }); }
    c.cyl(steel, 0.075, 0.12, h - 0.35, 14, { y: 0.15 }).cyl(black, 0.21, 0.21, 0.05, 20, { y: h - 0.24 }).box(black, 0.2, 0.14, 0.2, { y: h - 0.19 });
    c.box(black, 0.3, 0.34, 0.62, { y: h - 0.05 }).add(black, new CylinderGeometry(0.13, 0.1, 0.42, 18).rotateX(Math.PI / 2), { y: h + 0.13, z: 0.5 }).add(gloss, new CylinderGeometry(0.115, 0.115, 0.01, 18).rotateX(Math.PI / 2), { y: h + 0.13, z: 0.712 }).box(black, 0.36, 0.05, 0.2, { y: h + 0.26, z: 0.72 });
    c.box(gloss, 0.34, 0.22, 0.05, { y: h + 0.32, z: -0.3 }).box(red, 0.08, 0.045, 0.03, { y: h + 0.31, z: 0.27 }).add(steel, strut([0.12, h - 0.1, -0.2], [0.3, h - 0.32, -0.72], 0.016)).add(steel, strut([-0.12, h - 0.1, -0.2], [-0.3, h - 0.32, -0.72], 0.016));
    c.box(gloss, 0.42, 0.3, 0.03, { y: h - 0.42, z: 0.62, rx: -0.5 });
    c.build(g); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
  };
  camera(-7.9, -3.5, 1.15, 1.42); camera(8.3, -3.9, -1.2, 1.5);
  if (q.density > 0.5) camera(-12.6, 1.2, 1.7, 1.42);
  // cable ramps
  for (const s of [-1, 1]) b.box(black, 0.4, 0.03, 5, { x: s * 8.9, z: -6.4, ry: s * 0.5 });

  // ---------------------------------------------------------------- audience stands
  const near: { x: number; y: number; z: number; ry?: number }[] = [], rest: { x: number; y: number; z: number; s?: number; ry?: number }[] = [];
  const ROWS = 6, detailRows = q.density > 0.9 ? 3 : q.density > 0.5 ? 2 : 1;
  for (const s of [-1, 1]) for (let r = 0; r < ROWS; r++) {
    const rad = 13.6 + r * 0.95, y = 0.35 + r * 0.42, a0 = 0.56, a1 = 1.72;
    b.add(black, curved(rad - 0.45, s > 0 ? a0 : -a1, s > 0 ? a1 : -a0, 0, y, 16)); b.add(r % 2 ? mag : cya, curved(rad - 0.46, s > 0 ? a0 : -a1, s > 0 ? a1 : -a0, y - 0.05, y - 0.02, 16));
    const n = Math.floor(((a1 - a0) * rad) / 0.66);
    for (let i = 0; i <= n; i++) {
      const a = s * (a0 + (i / n) * (a1 - a0)), at = { x: Math.sin(a) * rad, y, z: CZ - Math.cos(a) * rad, ry: -a };
      if (rng.next() < 0.05) continue;
      if (r < detailRows) near.push(at); else rest.push(at);
    }
  }
  for (const s of [-1, 1]) for (let r = 0; r < ROWS; r++) { const rad = 13.6 + r * 0.95, y = 0.35 + r * 0.42; for (let i = 0; i < 18; i++) { const a = s * (0.56 + ((i + 0.5) / 18) * 1.16); b.box(black, 1.1, 0.04, 0.98, { x: Math.sin(a) * rad, y: y - 0.04, z: CZ - Math.cos(a) * rad, ry: -a }); } }
  const guests = people(d, near, { seated: true, phones: 0.03, dim: 0.45, seed: 5 }), behind = crowd(d, rest, { rim: '#3d1030', base: '#0b0910', seated: true });
  root.add(guests.group, behind.mesh);

  // ---------------------------------------------------------------- ON AIR
  const airTex = canvasTexture(d, 256, 96, (c, w, h) => { c.fillStyle = '#25030a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ff4a55'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#ffd9dc'; c.font = '900 58px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ON AIR', w / 2, h / 2 + 4, w - 40); });
  const airMat = glowing(d, '#ff3a48', 2.2, airTex);
  for (const s of [-1, 1]) {
    const x = s * 7.35, z = -8.7;
    b.box(black, 1.62, 0.66, 0.14, { x, y: 4.2, z: z - 0.09 }).add(steel, strut([x - 0.6, 4.86, z - 0.09], [x - 0.6, 5.4, z - 0.09], 0.015)).add(steel, strut([x + 0.6, 4.86, z - 0.09], [x + 0.6, 5.4, z - 0.09], 0.015));
    const m = new Mesh(d.add(new PlaneGeometry(1.52, 0.57)), airMat); m.position.set(x, 4.53, z); root.add(m, glow(d, '#ff1f38', 3.4, 0.35, [x, 4.53, z + 0.1]));
  }
  b.build(root);

  // ---------------------------------------------------------------- atmosphere
  const layers = [haze(d, noise, '#5a1f58', 40, 8, [-4, -0.2, -8.4], 0.34, 0.012), haze(d, noise, '#1f4a66', 40, 7, [6, -0.2, -7.2], 0.3, 0.014)];
  if (q.density > 0.5) for (const l of layers) root.add(l.mesh);
  const motes = ambient(d, { kind: 'dust', count: 150 * q.particles, box: [18, 5.5, 9], at: [0, 2.6, -3], velocity: [0.06, 0.05, 0.02], size: 0.02, color: '#ffc6e6', opacity: 0.6, turbulence: 0.45 });
  root.add(motes.mesh);

  // ---------------------------------------------------------------- light
  const key = new DirectionalLight('#fff4f0', 4.4);
  const rimPink = new DirectionalLight(MAGENTA, 11); rimPink.position.set(-6.5, 3.8, -5);
  const rimCyan = new DirectionalLight(CYAN, 7.5); rimCyan.position.set(6.5, 4, -5);
  const hemi = new HemisphereLight('#7a78a8', '#2c2036', 0.95);
  root.add(key, key.target, rimPink, rimCyan, hemi);
  const wash = q.detail ? [new PointLight(MAGENTA, 30, 14, 1.7), new PointLight(CYAN, 26, 14, 1.7)] : [];
  for (const [i, l] of wash.entries()) { l.position.set(i ? 6 : -6, 4.2, -7.4); root.add(l); }

  const environment = bakeEnvironment(d, renderer, (s) => {
    const shellM = new Mesh(new SphereGeometry(40, 16, 10), d.add(new ShaderMaterial({ side: 1, vertexShader: 'varying float vY; void main(){ vY = normalize( position ).y; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying float vY; void main(){ gl_FragColor = vec4( mix( vec3( 0.03, 0.025, 0.045 ), vec3( 0.12, 0.11, 0.17 ), smoothstep( -0.3, 0.9, vY ) ), 1.0 ); }' })));
    shellM.userData.temporary = true; s.add(shellM);
    s.add(card(MAGENTA, 6, 9, 6, -9, 4, -12), card(CYAN, 5, 9, 6, 9, 4, -12), card('#ffffff', 10, 6, 1.4, 0, 9, 3), card('#ffffff', 6, 2, 3, -9, 5, 9), card('#ffb0d4', 4, 5, 2, 9, 7, 6));
  });

  let buzz = 0;
  const dir = new Vector3(), aim = new Object3D(), down = new Vector3(0, -1, 0), quat = new Quaternion();
  const arena: ArenaInstance = {
    root, floor: [ground], environment, envIntensity: 0.55, background: new Color('#050409'), fog: new FogExp2('#150c1e', 0.012), key, keyOffset: [-3.2, 6.4, 5.4],
    post: { exposure: 1.02, bloom: 0.72, threshold: 0.95, contrast: 1.05, saturation: 1.08, vignette: 0.5, shadowTint: new Color(0.008, 0.002, 0.018), highTint: new Color(1.01, 1, 1.02) },
    camera: { height: 1.05, look: 0, minDist: 4.5, fov: 33 },
    onSound: null,
    update({ t, dt, excitement, focusX }) {
      buzz += (excitement - buzz) * Math.min(1, dt * 6);
      uT.value = t; uE.value = buzz;
      for (const l of layers) l.update(t);
      motes.update(t);
      guests.update(t, 0.05 + buzz * 0.95); behind.update(t, 0.05 + buzz * 0.9);
      const beat = 0.5 + 0.5 * Math.sin(t * 7.4);
      for (const [i, h] of heads.entries()) {
        const upper = h.k > 8, sp = 0.45 + 0.07 * (h.k % 5);
        dir.set(Math.sin(t * sp + h.k * 1.9) * (0.55 + buzz * 0.25) + (upper ? (focusX - h.p.x) * 0.06 : -h.p.x * 0.02), -1, (upper ? 0.32 : 0.42) + Math.cos(t * sp * 0.8 + h.k) * 0.3).normalize();
        aim.position.copy(h.p); aim.quaternion.copy(quat.setFromUnitVectors(down, dir)); aim.scale.setScalar(1); aim.updateMatrix(); housing.setMatrixAt(i, aim.matrix);
        aim.position.addScaledVector(dir, 0.22); aim.updateMatrix(); spots.setMatrixAt(i, aim.matrix);
        cones.aim(i, [h.p.x + dir.x * 0.25, h.p.y + dir.y * 0.25, h.p.z + dir.z * 0.25], dir, h.c, (upper ? 0.16 : 0.3) * (0.75 + buzz * (0.4 + beat * 0.9)));
      }
      cones.commit(); housing.instanceMatrix.needsUpdate = true; spots.instanceMatrix.needsUpdate = true;
      rimPink.intensity = 11 * (1 + buzz * 0.35 * beat); rimCyan.intensity = 7.5 * (1 + buzz * 0.35 * (1 - beat));
      for (const [i, l] of wash.entries()) l.intensity = (i ? 26 : 30) * (1 + buzz * (i ? beat : 1 - beat));
      airMat.color.set('#ff3a48').multiplyScalar(2.1 + 0.3 * Math.sin(t * 2.2));
    },
    dispose() { key.dispose(); d.dispose(); root.clear(); },
  };
  return arena;
};
