import { life } from './LifeField';
import { Revival } from './Revival';
import { Color, DirectionalLight, FogExp2, Group, HemisphereLight, MathUtils, type Mesh, type PerspectiveCamera, Scene, ShaderChunk, Vector3, WebGLRenderTarget } from 'three';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { ACTOR_LAYER, markActor, PlanarReflection } from '@/game/rendering/PlanarReflection';
import { defaultPost, type PostParams } from '@/game/rendering/PostPipeline';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import { MEMORIAL } from '../../city/format';
import { toStill } from '../../city/places';
import type { CityData } from '../../city/source';
import { type Chunk, keyOf } from '../../core/chunk';
import type { Stage } from '../../people/crowd';
import type { View } from '../../WorldSession';
import { Air } from './Air';
import { Arenas } from './Arenas';
import { Buildings } from './Buildings';
import { Carpet } from './Carpet';
import { aloft, CityLights } from './CityLights';
import { Cars } from './Cars';
import { Entrances } from './Entrances';
import { Fireworks } from './Fireworks';
import { Hochbahn } from './Hochbahn';
import { Landmarks } from './Landmarks';
import { Life } from './Life';
import { Media } from './Media';
import { People } from './People';
import { Props } from './Props';
import { Grass } from './PropsGrass';
import { RearView } from './RearView';
import { RideFx } from './RideFx';
import { Rides } from './Rides';
import { RoofParties } from './RoofParties';
import { around, type Frame, GlowMap, type Layer, type Shared } from './shared';
import { Show } from './Show';
import { Signs } from './Signs';
import { Sky } from './Sky';
import { CLEARS, HAZE, hazeOf, THIN } from './SkyDome';
import { Streets } from './Streets';

/** Metres around the player in which everything is there; behind it only the plain blocks of the horizon. */
const SIGHT: Readonly<Record<QualityId, number>> = { LOW: 180, MEDIUM: 260, HIGH: 380, ULTRA: 520 };
const HORIZON = 2600, SHADE = 34;
/** Where the moon stands above what it looks at, and the two directions across its light, which are those of its shadow map. */
const MOON = new Vector3(-46, 78, 40), ACROSS = new Vector3().crossVectors(new Vector3(0, 1, 0), MOON).normalize(), UPWARD = new Vector3().crossVectors(MOON, ACROSS).normalize();
// Beyond its map the moon throws no shadow, and the edge of the map, 34 m from the player, walked over the walls as a hard line with every step: now the shadows thin out over the last metres before it.
// shortcut: one piece of the engine's shader is rewritten for every lit material, and a light asks for the fading with a negative radius, which otherwise only turns the pattern of its samples around; use the cascades of three's SunLight when the shadows shall reach further
ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace('directionalLightShadow.shadowIntensity,', 'directionalLightShadow.shadowIntensity * ( directionalLightShadow.shadowRadius < 0.0 ? 1.0 - smoothstep( 0.42, 0.5, max( abs( vDirectionalShadowCoord[ i ].x - 0.5 ), abs( vDirectionalShadowCoord[ i ].y - 0.5 ) ) ) : 1.0 ),');

/** Berlin at night, some decades from now: the light, the haze and the layers that everything else is made of. */
export class CityView implements View {
  readonly world = new Group();
  readonly sight = SIGHT;
  private readonly scene = new Scene();
  private readonly fog = new FogExp2(0, HAZE);
  private readonly glow = new GlowMap();
  readonly shared: Shared;
  private readonly layers: Layer[];
  private readonly moon = new DirectionalLight('#a9bcff', 1.7);
  private readonly air: Air;
  private readonly post = { ...defaultPost(), bloom: 0.95, threshold: 0.82, vignette: 0.34, grain: 0.02, exposure: 1.14, contrast: 1.1, saturation: 1.14, shadowTint: new Color(0.02, 0.01, 0.042) };
  private readonly ahead = new Vector3();
  readonly people: People;
  readonly fireworks: Fireworks;
  readonly life: Life;
  readonly cars: Cars;
  readonly rides: Rides;
  readonly sky: Sky;
  readonly fx: RideFx;
  readonly props: Props;
  readonly arenas: Arenas;
  /** how far the districts have come back to life */
  readonly districts = life;
  readonly revival: Revival;
  private marked = 0; private carpet: Carpet | null = null; private readonly streets: Streets;

  constructor(private readonly gr: GameRenderer, city: CityData) {
    const { scene, world, moon } = this;
    scene.background = this.fog.color; scene.fog = this.fog; scene.add(world);
    Object.assign(moon.shadow.camera, { left: -SHADE, right: SHADE, top: SHADE, bottom: -SHADE, near: 1, far: 190 });
    moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03; moon.shadow.radius = -1;
    const sky = new HemisphereLight('#93a4e6', '#6a4478', 2.1);
    // the cheap mirror sees one layer only: without its lights the number of lights would change twice in every picture, and all lit materials would be looked up anew
    for (const l of [moon, sky]) l.layers.enable(ACTOR_LAYER);
    world.add(moon, moon.target, sky);
    this.shared = { gr, world, glow: this.glow, uniforms: { uTime: { value: 0 }, uGlow: { value: this.glow.texture }, uCalm: { value: 0 }, uHaze: { value: this.fog.color } }, around: around(), q: gr.quality, reflection: null };
    this.mirror(gr.quality); this.air = new Air(this.shared); this.people = new People(this.shared); this.fireworks = new Fireworks(this.shared); this.life = new Life(this.shared); this.cars = new Cars(this.shared, city); this.cars.cab = this.life.taxi; this.rides = new Rides(this.shared, this.cars.relief);
    this.layers = [this.glow, this.sky = new Sky(this.shared), this.streets = new Streets(this.shared), new Buildings(this.shared, city), new Signs(this.shared), new Media(this.shared), this.props = new Props(this.shared), new Grass(this.shared), new Landmarks(this.shared), this.arenas = new Arenas(this.shared), this.revival = new Revival(this.shared), new RoofParties(this.shared), new Entrances(this.shared), new Hochbahn(this.shared), new CityLights(this.shared, city, SIGHT), this.fx = new RideFx(this.shared), this.cars, this.rides, new Show(this.shared), this.fireworks, this.life, this.people, this.air];
    this.quality(gr.quality);
  }

  private rears: QualityProfile['id'] | null = null;
  private mirror(q: QualityProfile) {
    const { shared } = this, old = shared.reflection; if (this.rears !== q.id) { this.rears = q.id; shared.rear?.dispose(); shared.rear = RearView.of(q); }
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

  spread(plan: HTMLCanvasElement, area: { x0: number; z0: number; x1: number; z1: number }) { this.carpet?.dispose(); this.carpet = new Carpet(plan, area); this.world.add(this.carpet.mesh); if (this.gr.quality.id !== 'LOW') this.gr.gl.initTexture(this.carpet.texture); const { uPlan, uArea } = this.streets.plain.material.uniforms; uPlan.value = this.carpet.texture; uArea.value.set(area.x0, area.z0, area.x1 - area.x0, area.z1 - area.z0); }
  /** The player is below the city, in light of this colour. */
  under(glow: Color, dt: number) { this.air.under(glow, dt); }
  stage(at: Stage | null) { this.people.crowd.stage = this.life.fight = at; }
  celebrate(x: number, z: number) { this.fireworks.celebrate(x, z); }

  /**
   * Has the shaders of whatever has come made beside the pictures, one after the other. Otherwise the picture stops when something is seen for the first time, and from high above that is
   * everything at once. The city is not drawn straight onto the screen, and other colours need other programs.
   */
  private async warm(lens: PerspectiveCamera) {
    const { gr: { gl }, gr, known, scene } = this, fresh: Mesh[] = [];
    this.world.traverse((o) => { const { material } = o as Mesh; if (material && !known.has(material)) { known.add(material); fresh.push(o as Mesh); } });
    if (!fresh.length) return;
    fresh.sort((a, b) => Number(a.visible) - Number(b.visible)); // what is visible was mostly in a picture already
    this.warming = true; const target = new WebGLRenderTarget(1, 1);
    for (const o of fresh) {
      if (!scene.children.length) break;
      const old = gl.getRenderTarget(); gl.setRenderTarget(target); const ready = gr.prepare(o, lens, scene); gl.setRenderTarget(old); await ready; await new Promise((r) => setTimeout(r, 15));
    }
    target.dispose(); this.warming = false;
  }
  private readonly known = new WeakSet<object>(); private warming = false; private looked = 0;

  add(c: Chunk) { for (const l of this.layers) l.add?.(c, keyOf(c.cx, c.cz)); }
  remove(key: string) { for (const l of this.layers) l.remove?.(key); }

  together = false;
  draw(lens: PerspectiveCamera, x: number, y: number, z: number, floor: number, time: number, dt: number, post?: (own: PostParams) => PostParams) {
    const { gr, moon, shared, world, scene } = this, f: Frame = { time, dt, x, y, z, floor, lens, together: this.together };
    // the figure is put in by the session; the cheap mirror only shows what is marked
    if (this.marked !== world.children.length) { this.marked = world.children.length; for (const o of world.children) if (o.type === 'Group' && !o.userData.layer) { markActor(o); this.air.light(o); } }
    shared.uniforms.uTime.value = time;
    // the air glows in another colour on every side of the city
    lens.getWorldDirection(this.ahead); hazeOf(this.ahead.x, this.ahead.z, this.fog.color);
    if (this.carpet) this.streets.plain.visible = this.sky.suburb.visible = !this.carpet.show(-this.ahead.y);
    // from high above there would be nothing but haze: whoever looks straight down looks through less of it, and whoever flies has the lights of the whole city below them
    const up = lens.position.y - floor; this.fog.density = HAZE * Math.min(MathUtils.lerp(1, 130 / Math.max(1, up), MathUtils.smoothstep(-this.ahead.y, 0.6, 0.98)), MathUtils.lerp(1, THIN, MathUtils.smoothstep(up, ...CLEARS)));
    this.streets.plain.material.uniforms.uUp.value = this.carpet ? aloft(up) : 0;
    const away = Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1)); shared.uniforms.uCalm.value = 1 - Math.min(MathUtils.smoothstep(away, 20, 90), MathUtils.smoothstep(toStill(x, z), -10, 25));
    // the shadows follow by whole points of their map, across the light: with any other step every edge swims and patterns crawl over the ground while somebody walks
    const point = (2 * SHADE) / moon.shadow.mapSize.x, rest = (axis: Vector3) => { const v = x * axis.x + floor * axis.y + z * axis.z; return Math.round(v / point) * point - v; };
    moon.target.position.set(x, floor, z).addScaledVector(ACROSS, rest(ACROSS)).addScaledVector(UPWARD, rest(UPWARD)); moon.position.copy(moon.target.position).add(MOON);
    life.update(dt); for (const l of this.layers) l.update?.(f);
    if ((this.looked += dt) > 1 && !this.warming) { this.looked = 0; void this.warm(lens); }
    // from so high that all of Berlin is seen the ground is further away than the horizon is from below
    const end = Math.max(HORIZON, lens.position.y - floor + 300); if (lens.aspect !== gr.aspect || lens.far !== end) { lens.aspect = gr.aspect; lens.far = end; lens.updateProjectionMatrix(); }
    // everything is lowered so that the ground here is at 0: that is where the mirror lies
    const high = lens.position.y;
    world.position.y = -floor; lens.position.y = high - floor; lens.updateMatrixWorld();
    gr.beginFrame();
    if (shared.reflection) shared.reflection.render(gr.gl, scene, lens, this.layers.flatMap((l) => l.hidden?.() ?? []));
    shared.rear?.render(gr.gl, scene, floor, this.layers.flatMap((l) => l.behind?.() ?? []));
    // where nothing is alive the picture has less colour as well
    const { post: look } = this, bleak = 1 - (life.at(x, z, 'strom') + life.at(x, z, 'haus') + life.at(x, z, 'natur') + life.at(x, z, 'leute')) / 4; look.saturation = 1.14 - 0.6 * bleak; look.exposure = (1.14 + 0.16 * bleak) * (1 - 0.5 * life.dark(x, z)); look.vignette = 0.34 + 0.16 * bleak;
    gr.render(scene, lens, post ? post(look) : look, time);
    lens.position.y = high; lens.updateMatrixWorld();
  }

  dispose() {
    for (const l of this.layers) l.dispose();
    this.carpet?.dispose(); this.shared.reflection?.dispose(); this.shared.rear?.dispose(); this.moon.dispose(); this.scene.clear();
  }
}
