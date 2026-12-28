import { Color, DirectionalLight, FogExp2, Group, HemisphereLight, MathUtils, type PerspectiveCamera, PointLight, Scene } from 'three';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { markActor, PlanarReflection } from '@/game/rendering/PlanarReflection';
import { defaultPost } from '@/game/rendering/PostPipeline';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import { MEMORIAL } from '../../city/format';
import type { CityData } from '../../city/source';
import { type Chunk, keyOf } from '../../core/chunk';
import type { View } from '../../WorldSession';
import { Air } from './Air';
import { Buildings } from './Buildings';
import { Cars } from './Cars';
import { Landmarks } from './Landmarks';
import { Media } from './Media';
import { Props } from './Props';
import { type Frame, GlowMap, type Layer, type Shared } from './shared';
import { Show } from './Show';
import { Signs } from './Signs';
import { Sky } from './Sky';
import { Streets } from './Streets';

/** Metres around the player in which everything is there; behind it only the plain blocks of the horizon. */
const SIGHT: Readonly<Record<QualityId, number>> = { LOW: 180, MEDIUM: 260, HIGH: 380, ULTRA: 520 };
const HORIZON = 2600, SHADE = 34, FOLLOW = 2;
/** Colour of the haze, which is also that of the sky just above the roofs. */
export const HAZE = '#22124a';

/** Berlin at night, some decades from now: the light, the haze and the layers that everything else is made of. */
export class CityView implements View {
  readonly world = new Group();
  readonly sight = SIGHT;
  private readonly scene = new Scene();
  private readonly glow = new GlowMap();
  private readonly shared: Shared;
  private readonly layers: Layer[];
  private readonly moon = new DirectionalLight('#a9bcff', 1.7);
  private readonly near = new PointLight('#ffffff', 0, 9, 1.6);
  private readonly post = { ...defaultPost(), bloom: 0.85, threshold: 0.85, vignette: 0.34, grain: 0.02, exposure: 1.12, contrast: 1.08, saturation: 1.1 };
  private marked = 0;

  constructor(private readonly gr: GameRenderer, city: CityData) {
    const { scene, world, moon } = this;
    scene.background = new Color(HAZE); scene.fog = new FogExp2(HAZE, 0.0021); scene.add(world);
    Object.assign(moon.shadow.camera, { left: -SHADE, right: SHADE, top: SHADE, bottom: -SHADE, near: 1, far: 190 });
    moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03;
    world.add(moon, moon.target, new HemisphereLight('#93a4e6', '#6a4478', 2.1), this.near);
    this.shared = { gr, world, uniforms: { uTime: { value: 0 }, uGlow: { value: this.glow.texture }, uCalm: { value: 0 } }, q: gr.quality, reflection: null };
    this.mirror(gr.quality);
    this.layers = [this.glow, new Sky(this.shared), new Streets(this.shared), new Buildings(this.shared, city), new Signs(this.shared), new Media(this.shared), new Props(this.shared), new Landmarks(this.shared), new Cars(this.shared, city), new Show(this.shared), new Air(this.shared)];
    this.quality(gr.quality);
  }

  private mirror(q: QualityProfile) {
    const { shared } = this, old = shared.reflection;
    if (old && old.target.width === q.reflection) return;
    shared.reflection = q.reflection ? new PlanarReflection(q.reflection, q.reflectWorld) : null; old?.dispose();
  }
  quality(q: QualityProfile) {
    const { moon, shared } = this;
    this.mirror(q); shared.q = q;
    moon.castShadow = q.shadow > 0;
    if (q.shadow && moon.shadow.mapSize.x !== q.shadow) { moon.shadow.mapSize.setScalar(q.shadow); moon.shadow.map?.dispose(); moon.shadow.map = null; }
    for (const l of this.layers) l.quality?.(shared);
  }

  add(c: Chunk) { for (const l of this.layers) l.add?.(c, keyOf(c.cx, c.cz)); }
  remove(key: string) { for (const l of this.layers) l.remove?.(key); }

  draw(lens: PerspectiveCamera, x: number, y: number, z: number, floor: number, time: number, dt: number) {
    const { gr, moon, near, shared, world, scene } = this, at = (v: number) => Math.round(v / FOLLOW) * FOLLOW, f: Frame = { time, dt, x, y, z, floor, lens };
    // the figure is put in by the session; the cheap mirror only shows what is marked
    if (this.marked !== world.children.length) { this.marked = world.children.length; for (const o of world.children) if (o.type === 'Group' && !o.userData.layer) markActor(o); }
    shared.uniforms.uTime.value = time;
    const away = Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1)); shared.uniforms.uCalm.value = 1 - MathUtils.smoothstep(away, 20, 90);
    moon.target.position.set(at(x), at(floor), at(z)); moon.position.copy(moon.target.position); moon.position.x -= 46; moon.position.y += 78; moon.position.z += 40;
    const g = this.glow.at(x, z, [0, 0, 0]), power = Math.max(...g, 0.02);
    near.color.setRGB(g[0] / power, g[1] / power, g[2] / power); near.intensity = 5 * Math.sqrt(power); near.position.set(x, y + 2.7, z);
    for (const l of this.layers) l.update?.(f);
    if (lens.aspect !== gr.aspect || lens.far !== HORIZON) { lens.aspect = gr.aspect; lens.far = HORIZON; lens.updateProjectionMatrix(); }
    // everything is lowered so that the ground here is at 0: that is where the mirror lies
    const high = lens.position.y;
    world.position.y = -floor; lens.position.y = high - floor; lens.updateMatrixWorld();
    gr.beginFrame();
    if (shared.reflection) shared.reflection.render(gr.gl, scene, lens, this.layers.flatMap((l) => l.hidden?.() ?? []));
    gr.render(scene, lens, this.post, time);
    lens.position.y = high; lens.updateMatrixWorld();
  }

  dispose() {
    for (const l of this.layers) l.dispose();
    this.shared.reflection?.dispose(); this.moon.dispose(); this.near.dispose(); this.scene.clear();
  }
}
