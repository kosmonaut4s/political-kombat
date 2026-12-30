import { tr } from '@/i18n';
import { BoxGeometry, type BufferGeometry, CylinderGeometry, Float32BufferAttribute, LatheGeometry, LinearMipmapLinearFilter, Mesh, ShaderMaterial, Vector2 } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { merged, plate } from '@/game/arenas/kitCity';
import type { QualityProfile } from '@/game/rendering/quality';
import type { Shared } from './shared';
import type { Flown, SkyTaken } from './SkyTaken';

/** One line each, at most so long that it fits into a row of the picture. */
const NEWS = [
  'BITTE ZIEHEN SIE EINE NUMMER. BEDIENT WIRD: NR. 7',
  'DIE ZUKUNFT VERZÖGERT SICH UM WENIGE JAHRZEHNTE',
  'NÄCHSTER FREIER TERMIN IM BÜRGERAMT: 14.03.2094',
  'DIESES LUFTSCHIFF IST NUR MIT FORMULAR 17B SICHTBAR',
  'FLUGTAXIS: BITTE PARKSCHEIN GUT SICHTBAR AUSLEGEN',
  'DIE DIGITALISIERUNG KOMMT. PER FAX. IN DREIFACHER KOPIE',
  'WOLKE 7 WEGEN BRANDSCHUTZ BIS AUF WEITERES GESPERRT',
  'IHRE MEINUNG IST UNS WICHTIG. BITTE BLEIBEN SIE IN DER LEITUNG',
];
const LONG = 96, THICK = 12.5, ROW = 64;
/** The round it flies high over the park: middle, half of its width and length, height, and radians per second. It stays more than 400 metres away from the memorial and is dark for whoever stands there; whoever starts before the gate sees it pass the moon. */
const ROUND = { x: -800, z: 380, rx: 160, rz: 360, y: 276, turn: 0.03 }, LARGE = 1.5, /** from its middle down to the cabin */ DEEP = 23.7;

/** An airship with news from the administration on both sides. */
export class SkyShip {
  /** where it is on its round: the lowest point of its cabin */
  private readonly round = (time: number): Flown => { const { x, z, rx, rz, y, turn } = ROUND, a = time * turn + 0.45, c = Math.cos(a), s = Math.sin(a); return { kind: 'sky-ship', n: 0, x: x + c * rx, y: y + Math.sin(time * 0.11) * 3 - DEEP, z: z + s * rz, yaw: Math.atan2(-s * rx, c * rz), pitch: 0, bank: 0, burn: 0 }; };
  now: Flown = this.round(0);
  readonly mesh: Mesh;

  constructor(d: Disposer, { uTime, uCalm, uHaze }: Shared['uniforms']) {
    const paint = (g: BufferGeometry, k: number) => g.setAttribute('uv', new Float32BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 2 }, (_, i) => (i % 2 ? 0 : k)), 2));
    // nose towards +x
    const hull = new LatheGeometry(Array.from({ length: 23 }, (_, i) => { const t = 1 - i / 22; return new Vector2(THICK * Math.max(0, Math.sin(Math.PI * t ** 0.86)) ** 0.62, (0.5 - t) * LONG); }), 28).rotateZ(-Math.PI / 2);
    const fins = [0, 1, 2, 3].map((i) => paint(plate([[-LONG * 0.47, 2], [-LONG * 0.3, 6], [-LONG * 0.36, 17], [-LONG * 0.46, 17]], 0.7).rotateX(Math.PI / 4 + (i * Math.PI) / 2), 1));
    const cabin = [paint(new BoxGeometry(17, 2.6, 4.2).translate(6, -THICK - 0.9, 0), 2), paint(new BoxGeometry(18, 0.7, 4.8).translate(6, -THICK - 2.5, 0), 1)];
    const engines = [-1, 1].flatMap((s) => [paint(new CylinderGeometry(1.5, 1.1, 5, 10).rotateZ(Math.PI / 2).translate(-8, -THICK * 0.72, s * 11.4), 1), paint(new CylinderGeometry(1.25, 1.25, 0.3, 10).rotateZ(Math.PI / 2).translate(-10.7, -THICK * 0.72, s * 11.4), 3)]);
    const news = canvasTexture(d, 2048, ROW * NEWS.length, (c, w) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, ROW * NEWS.length); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = `700 ${ROW * 0.72}px "Arial Narrow", Arial, sans-serif`;
      for (const [i, t] of NEWS.map((n) => tr(n)).entries()) { const long = c.measureText(t).width, k = Math.min(1.5, (w - 150) / long); c.save(); c.translate((w - long * k) / 2, (i + 0.54) * ROW); c.scale(k, 1); c.fillText(t, 0, 0); c.restore(); }
    });
    news.minFilter = LinearMipmapLinearFilter;
    this.mesh = new Mesh(d.add(merged([paint(hull, 0), ...fins, ...cabin, ...engines])), d.add(new ShaderMaterial({
      uniforms: { uTime, uCalm, uHaze, uNews: { value: news } },
      vertexShader: 'varying vec3 vAt, vN, vTo; varying float vPart; void main() { vAt = position; vPart = uv.x; vN = mat3( modelMatrix ) * normal; vec4 p = modelMatrix * vec4( position, 1.0 ); vTo = p.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: /* glsl */`varying vec3 vAt, vN, vTo; varying float vPart; uniform sampler2D uNews; uniform float uTime, uCalm; uniform vec3 uHaze;
        void main() {
          vec3 n = normalize( vN ), v = normalize( vTo ); float d = length( vTo ), rim = pow( max( 0.0, 1.0 - abs( dot( n, v ) ) ), 3.0 );
          // lit by the city from below and by the moon from the west
          vec3 c = vec3( 0.1, 0.1, 0.14 ) * ( vec3( 0.5, 0.12, 0.42 ) * ( 0.5 - 0.5 * n.y ) * 1.2 + vec3( 0.2, 0.25, 0.5 ) * max( 0.0, dot( n, vec3( -0.7, 0.5, 0.45 ) ) ) ) + vec3( 0.06, 0.05, 0.13 ) * rim, light = vec3( 0.0 );
          if ( vPart < 0.5 ) {
            float gore = abs( fract( vAt.x / 6.0 ) - 0.5 ) * 6.0; c *= 0.75 + 0.25 * smoothstep( 0.05, 0.25, gore );
            // the picture on the side: it runs to the left for whoever looks at it
            vec2 s = vec2( vAt.x * sign( vAt.z ), vAt.y + 0.6 );
            float inside = ( 1.0 - smoothstep( 29.6, 30.0, abs( s.x + 1.0 ) ) ) * ( 1.0 - smoothstep( 4.3, 4.6, abs( s.y ) ) ) * step( 3.0, abs( vAt.z ) );
            if ( inside > 0.0 ) {
              float along = s.x / 200.0 + uTime * 0.03, row = floor( along ); vec2 uv = vec2( along - row, ( s.y / 9.2 + 0.5 ) );
              row = mod( row, ${NEWS.length}.0 ); uv.y = ( ${NEWS.length - 1}.0 - row + clamp( uv.y, 0.02, 0.98 ) ) / ${NEWS.length}.0;
              vec2 g = vec2( 1.0 / 200.0, 1.0 / ( 9.2 * ${NEWS.length}.0 ) );
              float t = textureGrad( uNews, uv, dFdx( s ) * g, dFdy( s ) * g ).r;
              // single lamps, as long as they are larger than a pixel
              vec2 p = s * 2.6, w = fwidth( p ), q = abs( fract( p ) - 0.5 ); float dots = mix( 1.0 - smoothstep( 0.22, 0.46, length( q ) ), 0.6, smoothstep( 0.25, 0.7, max( w.x, w.y ) ) );
              vec3 hue = mod( row, 2.0 ) < 0.5 ? vec3( 1.0, 0.33, 0.04 ) : vec3( 0.06, 0.75, 1.0 );
              light = hue * ( t * 2.9 + 0.045 ) * dots * inside; c *= 1.0 - inside;
            }
            light += vec3( 1.0, 0.05, 0.42 ) * 1.3 * ( 1.0 - smoothstep( 0.14, 0.3, abs( abs( s.y ) - 5.3 ) ) ) * ( 1.0 - smoothstep( 32.0, 32.6, abs( s.x + 1.0 ) ) ) * step( 3.0, abs( vAt.z ) );
          } else if ( vPart > 2.5 ) light = vec3( 0.1, 0.8, 1.4 );
          else if ( vPart > 1.5 && abs( n.y ) < 0.5 ) light = vec3( 1.0, 0.6, 0.28 ) * 1.1 * step( 0.18, fract( vAt.x * 0.62 ) );
          float clear = exp( - d * d * 0.8e-6 );
          gl_FragColor = vec4( mix( uHaze * 1.6, c, clear ) + light * exp( - d * 0.0007 ) * ( 1.0 - uCalm ), 1.0 );
        }`,
    })));
    this.mesh.scale.setScalar(LARGE);
  }
  /** Level of the picture: the letters are the same everywhere, only how sharp they are from the side changes. */
  quality(q: QualityProfile) { const m = this.mesh.material as ShaderMaterial, t = m.uniforms.uNews.value as { anisotropy: number; needsUpdate: boolean }; if (t.anisotropy !== q.anisotropy) { t.anisotropy = q.anisotropy; t.needsUpdate = true; } }
  update(time: number, taken: SkyTaken) {
    const { x, y, z, yaw, pitch, bank } = this.now = taken.ship(time, this.round); this.mesh.position.set(x, y + DEEP, z); this.mesh.rotation.order = 'YXZ'; this.mesh.rotation.set(-bank, yaw - Math.PI / 2, pitch);
  }
}
