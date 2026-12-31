import { Color, Mesh, MeshStandardMaterial, type Object3D, Vector3 } from 'three';
import { patch } from '@/game/arenas/kitCity';
import type { Frame, GlowMap } from './shared';

/**
 * Where the light on a figure comes from, seen from the camera: from behind on both sides, which draws its outline, and a weak one over the shoulder
 * of whoever looks, which gives the back a shape. three.js cannot light a single figure, a real lamp would paint a circle on the ground, and so the
 * materials of the figure do it themselves. That is also cheaper, and works without a mirror, shadows or bloom.
 */
const FROM = [new Vector3(-0.74, 0.4, -0.54), new Vector3(0.88, 0.16, -0.45), new Vector3(-0.4, 0.62, 0.68)].map((v) => v.normalize());
/**
 * What is there without any neon: the plain night, a little cooler on the side of the moon, and over a lawn the green of the grass. At the memorial
 * all of it turns into moonlight. It was a strong blue and a strong magenta once: then everybody had the same pink edge wherever they stood.
 */
const NIGHT = [new Color(0.3, 0.4, 0.62), new Color(0.34, 0.3, 0.52), new Color(0.26, 0.27, 0.42)], MOON = new Color(0.4, 0.46, 0.62), GRASS = new Color(0.16, 0.42, 0.36);
/** Metres to the side at which the light of the street is looked up, and how much it counts there. */
const LOOK: readonly (readonly [number, number])[] = [[4, 1], [9, 0.9], [16, 0.7]];

export class AirHero {
  private readonly uniforms = { uKey: { value: NIGHT.map(() => new Color(0, 0, 0)) }, uKeyFrom: { value: FROM } };
  private readonly lit = new WeakSet<MeshStandardMaterial>();
  private readonly g: [number, number, number] = [0, 0, 0];
  private readonly want = new Color();
  private readonly night = new Color();

  constructor(private readonly glow: GlowMap) {}

  /** Lights a figure from now on. */
  light(figure: Object3D) {
    figure.traverse((o) => { if (o instanceof Mesh) for (const m of [o.material].flat()) if (m instanceof MeshStandardMaterial && !this.lit.has(m)) { this.lit.add(m); this.dress(m); } });
  }
  private dress(m: MeshStandardMaterial) {
    patch(m, 'hero', (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uKey[ 3 ], uKeyFrom[ 3 ];').replace('#include <opaque_fragment>', /* glsl */`{
          vec3 eye = normalize( vViewPosition ); float front = dot( normal, eye ), gloss = 1.0 - roughnessFactor;
          // in the folds of the cloth some normals point away: they would be white dots
          float edge = pow( 1.0 - saturate( front ), 2.4 ) * smoothstep( -0.12, 0.04, front );
          // black cloth gives nothing back but at its edges: a little of the light is added whatever its colour
          vec3 cloth = diffuseColor.rgb * 0.6 + 0.018;
          // what glows by itself is painted into the figure and would be the same pink in every street: less of it, and a part of it takes the colour of the light around
          vec3 around = uKey[ 0 ] + uKey[ 1 ] + uKey[ 2 ]; float glowing = max( totalEmissiveRadiance.r, max( totalEmissiveRadiance.g, totalEmissiveRadiance.b ) );
          outgoingLight += mix( totalEmissiveRadiance, glowing * around / max( 1e-4, max( around.r, max( around.g, around.b ) ) ), 0.35 ) * 0.6 - totalEmissiveRadiance;
          for ( int i = 0; i < 3; i ++ ) {
            float d = dot( normal, uKeyFrom[ i ] ), wide = saturate( d * 0.8 + 0.2 ), shine = pow( saturate( dot( normal, normalize( uKeyFrom[ i ] + eye ) ) ), 26.0 );
            outgoingLight += uKey[ i ] * ( cloth * wide * wide + ( i < 2 ? edge * smoothstep( 0.0, 0.6, d ) * ( 0.6 - 0.36 * gloss ) : 0.0 ) + shine * gloss * gloss * 0.2 );
          }
        }
        #include <opaque_fragment>`);
    });
    m.needsUpdate = true;
  }

  /** For whoever is below the city: a little of the colour of the place from both sides, and plain light over the shoulder. */
  under(glow: Color, dt: number) { const { uKey: { value: keys } } = this.uniforms, k = 1 - Math.exp(-dt * 3.5); keys.forEach((key, i) => key.lerp(this.want.copy(glow).multiplyScalar(i < 2 ? 0.3 : 0.08).add(this.night.setScalar(i < 2 ? 0.08 : 0.16)), k)); }

  update({ x, z, dt, lens }: Frame, calm: number) {
    const { uKey: { value: keys } } = this.uniforms, { g, want } = this, e = lens.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1, rx = e[0] / l, rz = e[2] / l;
    for (const [i, key] of keys.entries()) {
      const side = i === 0 ? -1 : i === 1 ? 1 : 0;
      want.setRGB(0, 0, 0);
      // a little ahead of the figure, because its outline is drawn by what lies behind it
      for (const [far, k] of LOOK) { this.glow.at(x + (rx * side + rz * 0.35) * far, z + (rz * side - rx * 0.35) * far, g); want.r += g[0] * k; want.g += g[1] * k; want.b += g[2] * k; }
      const most = Math.max(want.r, want.g, want.b, 1e-4), power = Math.min(0.8, Math.sqrt(most) * 0.6);
      // neon keeps its colour. The white light of lamps takes on that of the night, and in the dark there is only that, weakly: a figure with a white line around it looks cut out
      const plain = Math.min(want.r, want.g, want.b) / most, own = this.night.copy(NIGHT[i]).lerp(GRASS, this.glow.paved(x, z) ? 0 : 0.6), rest = 0.34 - 0.25 * power, tint = (c: number, n: number) => (c / most) * power * (1 - plain + plain * n * 1.25) * 0.85 + n * rest;
      want.setRGB(tint(want.r, own.r), tint(want.g, own.g), tint(want.b, own.b));
      key.lerp(want.lerp(MOON, calm * 0.8), 1 - Math.exp(-dt * 3.5));
    }
  }
}
