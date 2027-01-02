import { life, luckAt, woken } from './LifeField';
import { Revival } from './Revival';
import { BackSide, Color, DirectionalLight, DoubleSide, FogExp2, FrontSide, Group, HemisphereLight, type InstancedMesh, type Material, MathUtils, type Mesh, MeshDepthMaterial, type MeshStandardMaterial, type Object3D, PerspectiveCamera, Scene, ShaderChunk, type ShaderMaterial, type Texture, Vector3, WebGLRenderTarget } from 'three';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { ACTOR_LAYER, markActor, PlanarReflection } from '@/game/rendering/PlanarReflection';
import { defaultPost, type PostParams } from '@/game/rendering/PostPipeline';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import { breath } from '@/utils/breath';
import { MEMORIAL } from '../../city/format';
import { toStill } from '../../city/places';
import type { CityData } from '../../city/source';
import { type Chunk, chunkOf, keyOf } from '../../core/chunk';
import type { Flash } from '../../guide/headlines';
import type { Stage } from '../../people/crowd';
import type { Front } from '../../cinema/news';
import type { View } from '../../WorldSession';
import type { Aim } from '../press';
import { Air } from './Air';
import { Arenas } from './Arenas';
import { baking } from './bake';
import { Buildings } from './Buildings';
import { stuffCame } from './BuildingsStuff';
import { Carpet } from './Carpet';
import { aloft, CityLights } from './CityLights';
import { Cars } from './Cars';
import { Entrances } from './Entrances';
import { Fireworks } from './Fireworks';
import { Fountain } from './Fountain';
import { WorldClock } from './WorldClock';
import { Hochbahn } from './Hochbahn';
import { Landmarks } from './Landmarks';
import { Life } from './Life';
import { Media } from './Media';
import { People } from './People';
import { Props } from './Props';
import { Grass } from './PropsGrass';
import { LiveView } from './LiveView';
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
/** Milliseconds of a picture that go into pieces of the city that have just come. */
const BUILDS = 3;
/** Metres above the ground from which on the mirror is only drawn for every third picture. */
const FEW_MIRRORS = 150;
/** Where the moon stands above what it looks at, and the two directions across its light, which are those of its shadow map. */
const MOON = new Vector3(-46, 78, 40), ACROSS = new Vector3().crossVectors(new Vector3(0, 1, 0), MOON).normalize(), UPWARD = new Vector3().crossVectors(MOON, ACROSS).normalize();
// Beyond its map the moon throws no shadow, and the edge of the map, 34 m from the player, walked over the walls as a hard line with every step: now the shadows thin out over the last metres before it.
// shortcut: one piece of the engine's shader is rewritten for every lit material, and a light asks for the fading with a negative radius, which otherwise only turns the pattern of its samples around; use the cascades of three's SunLight when the shadows shall reach further
ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace('directionalLightShadow.shadowIntensity,', 'directionalLightShadow.shadowIntensity * ( directionalLightShadow.shadowRadius < 0.0 ? 1.0 - smoothstep( 0.42, 0.5, max( abs( vDirectionalShadowCoord[ i ].x - 0.5 ), abs( vDirectionalShadowCoord[ i ].y - 0.5 ) ) ) : 1.0 ),');

/** A look that is being made ready, and all that is hidden until then. */
interface Wait { ready: boolean; all: Object3D[] }

/** Berlin at night, some decades from now: the light, the haze and the layers that everything else is made of. */
export class CityView implements View {
  readonly world = new Group();
  readonly sight = SIGHT;
  private readonly scene = new Scene();
  private readonly fog = new FogExp2(0, HAZE);
  private readonly glow = new GlowMap();
  readonly shared: Shared;
  private readonly layers: Layer[] = [];
  private readonly moon = new DirectionalLight('#a9bcff', 1.7);
  private air!: Air;
  private readonly post = { ...defaultPost(), bloom: 0.95, threshold: 0.82, vignette: 0.34, grain: 0.02, exposure: 1.14, contrast: 1.1, saturation: 1.14, shadowTint: new Color(0.02, 0.01, 0.042) };
  private readonly ahead = new Vector3();
  people!: People;
  fireworks!: Fireworks;
  life!: Life;
  cars!: Cars;
  rides!: Rides;
  sky!: Sky;
  media!: Media;
  fx!: RideFx;
  props!: Props;
  arenas!: Arenas;
  /** how far the districts have come back to life */
  readonly districts = life;
  revival!: Revival; clock!: WorldClock;
  private marked = 0; private carpet: Carpet | null = null; private streets!: Streets;

  /** It takes one to two seconds to put all of it together: the page goes on in between. */
  static async open(gr: GameRenderer, city: CityData): Promise<CityView> { const v = new CityView(gr); for (const _ of v.raise(city)) await breath(); return v; }
  private constructor(private readonly gr: GameRenderer) {
    const { scene, world, moon } = this;
    scene.background = this.fog.color; scene.fog = this.fog; scene.add(world);
    Object.assign(moon.shadow.camera, { left: -SHADE, right: SHADE, top: SHADE, bottom: -SHADE, near: 1, far: 190 });
    moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03; moon.shadow.radius = -1;
    const sky = new HemisphereLight('#93a4e6', '#6a4478', 2.1);
    // the cheap mirror sees one layer only: without its lights the number of lights would change twice in every picture, and all lit materials would be looked up anew
    for (const l of [moon, sky]) l.layers.enable(ACTOR_LAYER);
    world.add(moon, moon.target, sky);
    this.shared = { gr, world, glow: this.glow, uniforms: { uTime: { value: 0 }, uGlow: { value: this.glow.texture }, uCalm: { value: 0 }, uHaze: { value: this.fog.color } }, around: around(), q: gr.quality, reflection: null };
  }
  /** One layer after the other. */
  private *raise(city: CityData): Generator<void, void> {
    const { gr, shared: s, layers } = this; this.mirror(gr.quality); yield;
    this.air = new Air(s); this.people = new People(s); yield; this.fireworks = new Fireworks(s); this.life = new Life(s); yield; this.cars = new Cars(s, city); yield; this.rides = new Rides(s, this.cars.relief); this.people.crowd.road = (x, z, seconds) => this.cars.clear(x, z, seconds) && !this.rides.near.some((t) => t.kind === 'tram' && Math.hypot(t.x - x, t.z - z) < 60); yield;
    const make: (() => Layer)[] = [() => this.glow, () => this.sky = new Sky(s), () => this.streets = new Streets(s), () => new Buildings(s, city), () => new Signs(s), () => this.media = new Media(s), () => this.props = new Props(s), () => new Grass(s), () => new Landmarks(s), () => this.arenas = new Arenas(s), () => this.revival = new Revival(s), () => new Fountain(s), () => this.clock = new WorldClock(s), () => new RoofParties(s), () => new Entrances(s), () => new Hochbahn(s), () => new CityLights(s, city, SIGHT), () => this.fx = new RideFx(s), () => this.cars, () => this.rides, () => new Show(s), () => this.fireworks, () => this.life, () => this.people, () => this.air];
    for (const one of make) { layers.push(one()); yield; }
    for (const _ of this.levels(gr.quality)) yield;
  }

  private rears: QualityProfile['id'] | null = null;
  private mirror(q: QualityProfile) {
    const { shared } = this, old = shared.reflection; if (this.rears !== q.id) { this.rears = q.id; shared.rear?.dispose(); shared.rear = RearView.of(q); shared.live?.dispose(); shared.live = LiveView.of(q); }
    if (old && old.target.width === q.reflection) return;
    shared.reflection = q.reflection ? new PlanarReflection(q.reflection, q.reflectWorld) : null; old?.dispose();
  }
  quality(q: QualityProfile) { for (const _ of this.levels(q)); }
  /** The same while nobody looks: the page goes on in between, and `hurry` makes the shaders of all that is there for the lights of this level. */
  async level(q: QualityProfile): Promise<void> { for (const _ of this.levels(q)) { await breath(); if (!this.scene.children.length) return; } this.seen = new WeakMap(); }
  private *levels(q: QualityProfile): Generator<void, void> {
    const { moon, shared } = this;
    this.mirror(q); shared.q = q;
    moon.castShadow = q.shadow > 0;
    if (q.shadow && moon.shadow.mapSize.x !== q.shadow) { moon.shadow.mapSize.setScalar(q.shadow); moon.shadow.map?.dispose(); moon.shadow.map = null; }
    for (const l of this.layers) { l.quality?.(shared); yield; }
  }

  spread(plan: HTMLCanvasElement, area: { x0: number; z0: number; x1: number; z1: number }) { this.carpet?.dispose(); this.carpet = new Carpet(plan, area); this.world.add(this.carpet.mesh); if (this.gr.quality.id !== 'LOW') this.gr.gl.initTexture(this.carpet.texture); const { uPlan, uArea } = this.streets.plain.material.uniforms; uPlan.value = this.carpet.texture; uArea.value.set(area.x0, area.z0, area.x1 - area.x0, area.z1 - area.z0); }
  /** The player is below the city, in light of this colour. */
  under(glow: Color, dt: number) { this.air.under(glow, dt); }
  stage(at: Stage | null) { this.people.crowd.stage = at; this.life.fight = at?.robots ? null : at; this.life.press.call(at?.fight ? at : null); }
  celebrate(x: number, z: number) { this.fireworks.celebrate(x, z); }
  /** Walls that are on: in a part of the city that still lies in the dark they are black. The same numbers as in the shader of Media. */
  get fronts(): readonly Front[] { return this.media.fronts.filter((f) => woken(life.at(f.x, f.z, 'strom'), 0.35 + 0.6 * luckAt(f.x, f.z)) > 0.95); }
  report(news: Flash, aim: (seconds: number) => Aim) { this.media.report(news, aim); }

  /**
   * Has the shaders of whatever has come made beside the pictures. Until they are there it is not drawn: otherwise the picture stops when something is seen for the first time, for up to two
   * seconds, and from high above that is everything at once. The city is not drawn straight onto the screen, and other colours need other programs.
   * `rush`: nobody sees the city yet, and all of them are made at the same time.
   */
  private async warm(lens: PerspectiveCamera, rush = false) {
    const { gr: { gl }, gr, known, seen, held, scene } = this, fresh: { o: Mesh; material: Material | Material[]; shade: boolean; opens: Wait[] }[] = [];
    /** Hides it for as long as this look of it is not ready, and hears whether nobody has asked for that look yet. */
    const isNew = (o: Object3D, m: Material, kind: string, opens: Wait[]) => {
      const kinds = known.get(m) ?? new Map<string, Wait>(), had = kinds.get(kind), w = had ?? { ready: false, all: [] }; if (!had) { known.set(m, kinds.set(kind, w)); opens.push(w); }
      if (!w.ready) { w.all.push(o); const h = held.get(o); if (h) h.n++; else { held.set(o, { mask: o.layers.mask, n: 1 }); o.layers.mask = 0; } }
      return !had;
    };
    // the lowest level has fewer lights and no shadows, and every lit material needs another program for that
    const lit = this.shared.q.id === 'LOW' ? 'L' : '';
    this.world.traverse((o) => {
      const { material, geometry } = o as Mesh, was = seen.get(o), one = Array.isArray(material) ? material[0] : material, placed = !!geometry?.attributes?.position; if (!one || (was?.material === material && was.geometry === geometry && was.version === one.version && was.placed === placed)) return; seen.set(o, { material, geometry, version: one.version, placed });
      // the same look needs another program for many of the same kind, for those with colours of their own, and for a model that brings more with it
      const a = geometry?.attributes ?? {}, kind = lit + [(o as InstancedMesh).isInstancedMesh, (o as InstancedMesh).instanceColor, 'skeleton' in o, a.normal, a.tangent, a.color, a.uv1, a.uv2, a.uv3, a.position].map((v) => (v ? 1 : 0)).join('') + (a.color?.itemSize ?? '') + (geometry?.morphAttributes?.position?.length ?? '');
      const opens: Wait[] = []; for (const m of ([] as Material[]).concat(material)) isNew(o, m, `${kind}/${m.defines ? JSON.stringify(m.defines) : ''}`, opens);
      const shade = this.moon.castShadow && (o.castShadow || !!o.customDepthMaterial) && !Array.isArray(material) && isNew(o, o.customDepthMaterial ?? this.shade, `${kind}/${one.side}${one.shadowSide}${(one as MeshStandardMaterial).map ? 1 : 0}${(one as MeshStandardMaterial).alphaMap ? 1 : 0}${one.alphaTest > 0 ? 1 : 0}`, opens);
      if (opens.length) { fresh.push({ o: o as Mesh, material, shade, opens }); this.keep(material); }
    });
    if (!fresh.length) return;
    this.warming++; const target = new WebGLRenderTarget(1, 1), one = async ({ o, material, shade, opens }: (typeof fresh)[number]) => {
      if (scene.children.length) { const old = gl.getRenderTarget(); gl.setRenderTarget(target); const ready = [gr.prepare(o, lens, scene, rush)]; if (shade) ready.push(this.dim(o, lens, rush)); gl.setRenderTarget(old); await Promise.all(ready); }
      this.free(material); // not what it looks like now: another graphics level may have given it something else. Everything that has waited for it comes at once; somebody may have put it on a layer meanwhile
      for (const w of opens) { w.ready = true; for (const o of w.all.splice(0)) { const h = held.get(o)!; if (!--h.n) { held.delete(o); o.layers.mask |= h.mask; } } }
    };
    try { if (rush) { const all: Promise<void>[] = []; for (const e of fresh) { all.push(one(e)); await breath(); } await Promise.all(all); } else for (const e of fresh) { await one(e); await new Promise((r) => setTimeout(r, 15)); } } finally { target.dispose(); this.warming--; }
  }
  /** Whatever leaves the city while its shader is being made is thrown away only afterwards: to delete it before makes the whole picture wait for it. */
  private keep(m: Material | Material[]) {
    for (const e of ([] as Material[]).concat(m)) { const b = this.busy.get(e) ?? { n: 0, gone: false, dispose: e.dispose }; if (!b.n++) { this.busy.set(e, b); e.dispose = () => { b.gone = true; }; } }
  }
  private free(m: Material | Material[]) {
    for (const e of ([] as Material[]).concat(m)) { const b = this.busy.get(e)!; if (--b.n) continue; this.busy.delete(e); e.dispose = b.dispose; if (b.gone) e.dispose(); }
  }
  private readonly busy = new Map<Material, { n: number; gone: boolean; dispose: () => void }>();
  /** The shader that something throws its shadow with, set up as three.js does it for the light. There is no fog in a shadow. */
  private dim(o: Mesh, lens: PerspectiveCamera, rush: boolean): Promise<void> {
    const { scene, gr } = this, { fog } = scene, own = o.material as MeshStandardMaterial, m = (o.customDepthMaterial ?? this.shade) as MeshDepthMaterial;
    m.side = own.shadowSide ?? [BackSide, FrontSide, DoubleSide][own.side]; m.map = own.map; m.alphaMap = own.alphaMap; m.alphaTest = own.alphaTest;
    o.material = m; scene.fog = null; try { return gr.prepare(o, lens, scene, rush); } finally { o.material = own; scene.fog = fog; }
  }
  private readonly shade = new MeshDepthMaterial();
  private readonly known = new WeakMap<Material, Map<string, Wait>>(); /** what is hidden, for how many looks, and the layers it was on */ private readonly held = new Map<Object3D, { mask: number; n: number }>(); private seen = new WeakMap<object, { material: Material | Material[]; geometry: unknown; version: number; placed: boolean }>(); /** how many are at it */ private warming = 0;

  /** what of the pieces that have come is not built yet: one kind of thing after the other, a little in every picture, so that nobody feels a piece come in */
  private due: { l: Layer; c: Chunk; key: string }[] = []; private readonly eye = { x: NaN, z: NaN };
  add(c: Chunk) {
    const key = keyOf(c.cx, c.cz); for (const l of this.layers) if (l.add) this.due.push({ l, c, key });
    // before the first picture, and where somebody stands, all of it is there at once
    if (Number.isNaN(this.eye.x) || (chunkOf(this.eye.x) === c.cx && chunkOf(this.eye.z) === c.cz)) this.build(Infinity);
    if (!this.begun) { this.begun = true; void this.warm(new PerspectiveCamera(), true); } // the first house is enough to have the shader of all houses made while the rest still comes
  }
  private begun = false;
  /** Goes on building for so many milliseconds. */
  private build(ms: number) { const from = performance.now(); while (this.due.length) { const { l, c, key } = this.due.shift()!; l.add!(c, key); if (performance.now() - from > ms) return; } }
  /** Nobody looks: everything that has come is built and has its shaders made, as fast as it goes. */
  async hurry(lens: PerspectiveCamera): Promise<void> {
    this.mark(); this.people.hasten(lens); this.sky.hasten();
    while (this.due.length) { this.build(8); await breath(); }
    const made = this.warm(lens, true); // the driver makes them beside everything else, and for that of the houses it needs longer than for all pictures
    await stuffCame(); // or the houses would stand there smooth at first
    const sheets = new Set<Texture>(), take = (v: unknown) => { const t = v as Texture | null; if (t?.isTexture && t.version && !t.isRenderTargetTexture) sheets.add(t); };
    this.world.traverse((o) => { for (const m of ([] as Material[]).concat((o as Mesh).material ?? [])) { for (const v of Object.values(m)) take(v); for (const { value } of Object.values((m as ShaderMaterial).uniforms ?? {})) take(value); } });
    await this.gr.upload(sheets); await made; await this.warm(lens, true);
  }
  /** Nothing waits to be built, to be worked out or for its shaders. */
  get whole(): boolean { return !this.due.length && !this.warming && !baking() && !this.people.waits && !this.sky.waits; }
  remove(key: string) { const late = new Set(this.due.filter((e) => e.key === key).map((e) => e.l)); this.due = this.due.filter((e) => e.key !== key); for (const l of this.layers) if (!late.has(l)) l.remove?.(key); }

  together = false; private mirrors = 0;
  /** The figure is put in by the session: it gets the light of the city, and the cheap mirror shows it. */
  private mark() { const { children } = this.world; if (this.marked === children.length) return; this.marked = children.length; for (const o of children) if (o.type === 'Group' && !o.userData.layer) { markActor(o); this.air.light(o); } }
  draw(lens: PerspectiveCamera, x: number, y: number, z: number, floor: number, time: number, dt: number, post?: (own: PostParams) => PostParams) {
    const { gr, moon, shared, world, scene } = this, f: Frame = { time, dt, x, y, z, floor, lens, together: this.together };
    this.mark();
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
    this.eye.x = x; this.eye.z = z; this.build(BUILDS); life.update(dt); for (const l of this.layers) l.update?.(f);
    void this.warm(lens);
    // from so high that all of Berlin is seen the ground is further away than the horizon is from below
    const end = Math.max(HORIZON, lens.position.y - floor + 300); if (lens.aspect !== gr.aspect || lens.far !== end) { lens.aspect = gr.aspect; lens.far = end; lens.updateProjectionMatrix(); }
    // everything is lowered so that the ground here is at 0: that is where the mirror lies
    const high = lens.position.y;
    world.position.y = -floor; lens.position.y = high - floor; lens.updateMatrixWorld();
    gr.beginFrame();
    // from high above the wet ground shows little, and what it shows hardly changes from one picture to the next
    if (shared.reflection && (up < FEW_MIRRORS || this.mirrors++ % 3 === 0)) shared.reflection.render(gr.gl, scene, lens, this.layers.flatMap((l) => l.hidden?.() ?? []));
    const { press } = this.media; if (shared.rear) shared.rear.also = press.on; if (press.on) press.render(gr.gl, scene, floor, this.layers.flatMap((l) => l.behind?.() ?? []));
    shared.rear?.render(gr.gl, scene, floor, this.layers.flatMap((l) => l.behind?.() ?? []));
    if (shared.live?.render(gr.gl, scene, floor, () => this.layers.flatMap((l) => l.hidden?.() ?? [])) && shared.rear) shared.rear.on = true;
    // where nothing is alive the picture has less colour as well
    const { post: look } = this, bleak = 1 - (life.at(x, z, 'strom') + life.at(x, z, 'haus') + life.at(x, z, 'natur') + life.at(x, z, 'leute')) / 4; look.saturation = 1.14 - 0.6 * bleak; look.exposure = (1.14 + 0.16 * bleak) * (1 - 0.5 * life.dark(x, z)); look.vignette = 0.34 + 0.16 * bleak;
    gr.render(scene, lens, post ? post(look) : look, time);
    lens.position.y = high; lens.updateMatrixWorld();
  }

  dispose() {
    for (const l of this.layers) l.dispose();
    this.carpet?.dispose(); this.shared.reflection?.dispose(); this.shared.rear?.dispose(); this.shared.live?.dispose(); this.moon.dispose(); this.scene.clear();
  }
}
