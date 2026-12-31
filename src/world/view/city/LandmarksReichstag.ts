import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshBasicMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { HOUSE } from '../../city/parliament';
import type { Shared } from './shared';

const { pole: POLE, towers: TOWERS } = HOUSE;

/** Flags of black, red and gold without any emblem, all four in one piece. */
export function flags(): BufferGeometry {
  const W = 12, wide = 6.4, high = 3.8, pos: number[] = [], color: number[] = [], wave: number[] = [], idx: number[] = [], c = new Color();
  TOWERS.forEach(([x, z], k) => ['#14141a', '#c0121e', '#f0b010'].forEach((hue, band) => {
    const first = pos.length / 3; c.set(hue);
    for (let i = 0; i <= W; i++) for (const j of [0, 1]) { pos.push(x, POLE - 0.2 - ((band + j) * high) / 3, z - (i / W) * wide); color.push(c.r, c.g, c.b); wave.push(i / W, k * 1.9); }
    for (let i = 0; i < W; i++) { const a = first + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3)); g.setAttribute('aWave', new BufferAttribute(new Float32Array(wave), 2)); g.setIndex(idx);
  return g;
}
export function flagLook(d: Disposer, s: Shared): MeshBasicMaterial {
  const m = d.add(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = s.uniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aWave; uniform float uTime; varying float vFold;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; float ph = aWave.x * 7.0 - uTime * 4.2 + aWave.y + position.y * 0.25; transformed.x += sin( ph ) * 0.55 * smoothstep( 0.0, 0.5, aWave.x ); transformed.y -= aWave.x * aWave.x * 0.7; vFold = 0.72 + 0.4 * cos( ph ) * smoothstep( 0.0, 0.4, aWave.x );`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFold;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vFold;');
  };
  m.customProgramCacheKey = () => 'landmarks-flag';
  return m;
}
