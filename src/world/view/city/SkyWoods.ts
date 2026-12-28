import { type Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { shared } from '@/game/rendering/shared';
import { Rng } from '@/utils/random';
import { X0 } from './SkyCity';
import { SKY_GLSL } from './SkyDome';

const SHAPES = 4;

/** Leaves of a few trees, lighter where the moon meets them. */
const crowns = (d: Disposer) => canvasTexture(d, 1024, 256, (c, w, h) => {
  const rng = new Rng(19), cw = w / SHAPES;
  for (let s = 0; s < SHAPES; s++) {
    const mx = (s + 0.5) * cw, lumps = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2, k = i ? 0.3 : 0; return [mx + Math.cos(a) * cw * k * rng.range(0.6, 1), h * (0.36 + Math.sin(a) * k * rng.range(0.6, 0.95)), cw * rng.range(0.13, 0.19)]; });
    c.strokeStyle = c.fillStyle = '#1a1a1a'; c.lineWidth = 9; c.beginPath(); c.moveTo(mx, h); c.lineTo(mx + rng.range(-4, 4), h * 0.5); c.stroke();
    c.lineWidth = 3; for (const [x, y] of lumps) { c.beginPath(); c.moveTo(mx, h * 0.68); c.quadraticCurveTo(mx, h * 0.5, x, y); c.stroke(); }
    for (let i = 0; i < 2600; i++) {
      const [x, y, r] = rng.pick(lumps), a = rng.next() * 7, q = Math.sqrt(rng.next()) * r * (rng.chance(0.12) ? 1.3 : 1), px = x + Math.cos(a) * q, py = y + Math.sin(a) * q * 0.86, v = Math.round(Math.max(20, 120 - ((py - h * 0.05) / h) * 190 - ((px - mx) / cw) * 60 + rng.range(-24, 24)));
      c.fillStyle = `rgb(${v},${v},${v})`; c.save(); c.translate(px, py); c.rotate(rng.next() * 7); c.beginPath(); c.ellipse(0, 0, 3.4, 1.9, 0, 0, 7); c.fill(); c.restore();
    }
  }
});

/** The Tiergarten goes on behind the border in the west: rows of trees that turn to whoever looks at them. */
export function woods(d: Disposer, uHaze: { value: Color }): Mesh {
  const rng = new Rng(77), at: number[] = [], size: number[] = [];
  for (let off = 6, gap = 6.5; off < 1250; off += gap * 1.6, gap *= 1.11) for (let z = 30; z < 950; z += gap * rng.range(0.7, 1.4)) {
    const x = X0 - off - rng.next() * gap, h = rng.range(14, 23);
    // the street to the victory column, and the place around it
    if (Math.abs(z - 378 + (x - X0) * 0.08) < 25 + rng.next() * 3 || Math.hypot(x + 1880, z - 449) < 70) continue;
    at.push(x, -1.2, z); size.push(h * rng.range(0.85, 1.15) * Math.min(2, 0.8 + gap / 22), h, rng.int(SHAPES), rng.next());
  }
  const g = d.add(new InstancedBufferGeometry()), quad = d.add(new PlaneGeometry(1, 1).translate(0, 0.5, 0)), map = crowns(d);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.instanceCount = at.length / 3;
  g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(at), 3)); g.setAttribute('aSize', new InstancedBufferAttribute(new Float32Array(size), 4));
  const m = new Mesh(g, d.add(new ShaderMaterial({
    uniforms: { uHaze, uMap: { value: map }, uMsaa: shared.uMsaa }, side: DoubleSide, alphaToCoverage: true,
    vertexShader: /* glsl */`attribute vec3 aAt; attribute vec4 aSize; varying vec2 vUv; varying vec3 vTo; varying float vHigh, vSeed;
      void main() {
        vec3 p = ( modelMatrix * vec4( aAt, 1.0 ) ).xyz; vec2 to = normalize( cameraPosition.xz - p.xz );
        p += vec3( to.y, 0.0, - to.x ) * position.x * aSize.x; p.y += position.y * aSize.y;
        vUv = vec2( ( aSize.z + mix( uv.x, 1.0 - uv.x, step( 0.5, aSize.w ) ) ) / ${SHAPES}.0, uv.y ); vHigh = position.y * aSize.y; vSeed = aSize.w; vTo = p - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      }`,
    fragmentShader: /* glsl */`${SKY_GLSL}
      varying vec2 vUv; varying vec3 vTo; varying float vHigh, vSeed; uniform sampler2D uMap; uniform float uMsaa;
      void main() {
        vec4 t = texture2D( uMap, vUv ); float a = ( t.a - 0.42 ) / max( fwidth( t.a ), 0.02 ) + 0.5;
        if ( a < mix( 0.5, 0.05, uMsaa ) ) discard;
        float d = length( vTo ); vec4 air = veil( vTo / d, d, vHigh );
        vec3 c = mix( vec3( 0.03, 0.06, 0.09 ), vec3( 0.06, 0.05, 0.1 ), vSeed ) * t.r / max( t.a, 0.1 ) * 1.6 + vec3( 0.002, 0.004, 0.006 );
        gl_FragColor = vec4( mix( air.rgb, c, air.a ), clamp( a, 0.0, 1.0 ) );
      }`,
  })));
  m.frustumCulled = false;
  return m;
}
