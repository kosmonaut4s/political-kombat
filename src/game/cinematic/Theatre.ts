import { Color, type FogExp2, Scene, Vector3 } from 'three';
import { getArena, loadArena } from '@/game/arenas';
import type { ArenaId, ArenaInstance } from '@/game/arenas/types';
import { Fx } from '@/game/effects/Fx';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { markActor, PlanarReflection } from '@/game/rendering/PlanarReflection';
import { defaultPost, type PostParams } from '@/game/rendering/PostPipeline';
import type { QualityProfile } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import type { Bout, Sound } from './Bout';
import { CameraDirector, type Framing } from './CameraDirector';
import { EnvironmentController } from './environment';
import { IdleController } from './idle';
import { type Block, Performer } from './Performer';
import { Steps } from './Steps';

export interface TheatreOptions {
  arena: ArenaId;
  first: Framing;
  /** no swaying and no rides */
  calm?: boolean;
  sound?: Sound;
  seed?: number;
  /** middle and half width of the ground on which figures cast shadows */
  shade?: { x: number; z: number; half: number };
  host?: TheatreHost;
}
/** Somewhere else than in an arena: its place is taken by `arena`, light and mirror are those of the world the host draws the scene into. */
export interface TheatreHost { arena: ArenaInstance; draw(t: Theatre): void }

/** Largest texture of a figure that is only seen from afar. */
const FAR_TEXTURE = 512;
/** metres from the camera at which a step sounds as loud as in a fight */
const NEAR = 5;
const p0 = new Vector3();

/**
 * A place with light, weather, effects and figures in it. The menu and the story scenes are played here; who does what is decided by
 * them, this class only keeps everything alive and draws it.
 */
export class Theatre {
  readonly scene = new Scene();
  readonly arena: ArenaInstance;
  readonly fx: Fx;
  readonly env: EnvironmentController;
  readonly director: CameraDirector;
  readonly idle: IdleController;
  readonly cast: Performer[] = [];
  /** things on the ground nobody walks through */
  readonly blocks: Block[];
  readonly rng: Rng;
  readonly post: PostParams;
  /** 0..1, how dark the picture is on top of everything else */
  fade = 0;
  /** depth of field, 0..1 */
  blur = 1;
  bout: Bout | null = null;
  /** figures somebody else looks after: they get no gestures of their own */
  readonly booked = new Set<Performer>();
  time = 0;
  /** 0..1, rises with blows; crowd and light react to it */
  excitement = 0;
  gone = false;
  /** since when somebody is out of the picture */
  private away = new Map<Performer, number>();
  private gr: GameRenderer;
  private q: QualityProfile;
  private basePost: PostParams;
  private refl: PlanarReflection | null;
  private sound: Sound;
  private steps: Steps;
  private host?: TheatreHost;

  static async open(gr: GameRenderer, o: TheatreOptions): Promise<Theatre> {
    const q = gr.quality, { host } = o, refl = q.reflection && !host ? new PlanarReflection(q.reflection, q.reflectWorld) : null;
    const arena = host?.arena ?? await loadArena(o.arena, { renderer: gr.gl, q, reflection: refl });
    const t = new Theatre(gr, q, o, arena, refl, await EnvironmentController.create(arena, o.arena, q));
    // a host compiles everything with the lights of its own world
    if (!host) await gr.prepare(t.scene, t.director.cam);
    return t;
  }

  private constructor(gr: GameRenderer, q: QualityProfile, o: TheatreOptions, arena: ArenaInstance, refl: PlanarReflection | null, env: EnvironmentController) {
    this.gr = gr; this.q = q; this.arena = arena; this.refl = refl; this.env = env; this.host = o.host; this.blocks = [...env.blocks];
    this.rng = new Rng(o.seed ?? 1); this.idle = new IdleController(this.rng);
    this.fx = new Fx(q, getArena(o.arena).wet);
    this.director = new CameraDirector(o.first); this.director.calm = o.calm ?? false;
    this.sound = o.sound ?? (() => undefined); this.steps = new Steps(getArena(o.arena).step, this.sound);
    const s = this.scene, k = arena.key, w = o.shade ?? { x: 0, z: -1.6, half: 6.2 }, off = arena.keyOffset;
    s.environment = arena.environment; s.environmentIntensity = arena.envIntensity; s.background = arena.background; s.fog = arena.fog as FogExp2 | null;
    s.add(arena.root, this.fx.group); env.addTo(s);
    k.castShadow = q.shadow > 0;
    if (q.shadow) {
      k.shadow.mapSize.setScalar(q.shadow); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.022; k.shadow.radius = 2;
      Object.assign(k.shadow.camera, { left: -w.half, right: w.half, top: w.half * 0.86, bottom: -w.half * 0.74, near: 0.5, far: 30 });
      k.shadow.camera.updateProjectionMatrix();
    }
    // the light stands still: a shadow map that moves along with the camera would make every edge crawl
    k.position.set(w.x + off[0] * 1.5, off[1] * 1.5, w.z + off[2] * 1.5); k.target.position.set(w.x, 0.8, w.z); k.target.updateMatrixWorld();
    arena.onSound = (id, gain, pan) => this.sound(id, gain, pan);
    this.basePost = { ...defaultPost(), ...arena.post };
    this.post = { ...this.basePost, center: this.basePost.center.clone(), flash: new Color(0, 0, 0) };
    this.director.update(gr.aspect, 0);
  }

  /** Fetches a figure and gets everything ready for it, so that its first picture does not stutter. It is not on the stage yet. */
  async hire(id: string, side: 0 | 1, o: { outfit?: number; far?: boolean } = {}): Promise<Performer> {
    const p = await Performer.load(id, side, o.far ? { ...this.q, figure: FAR_TEXTURE } : this.q, o.outfit ?? 0);
    if (this.gone) { p.dispose(); return p; }
    await this.gr.upload(p.view.model.textures);
    if (this.gone) { p.dispose(); return p; }
    if (this.host) return p;
    const wings = new Scene();
    p.addTo(wings);
    // lit by the same lights: only then are these the programs the stage will ask for
    await this.gr.prepare(wings, this.director.cam, this.scene);
    return p;
  }
  /** Lets somebody onto the stage. */
  enter(p: Performer): Performer {
    p.addTo(this.scene);
    markActor(p.view.model.root);
    this.cast.push(p);
    return p;
  }
  who(id: string): Performer | undefined { return this.cast.find((p) => p.id === id); }
  /** Lets somebody go for good. */
  release(p: Performer) { const i = this.cast.indexOf(p); if (i < 0) return; this.cast.splice(i, 1); this.booked.delete(p); this.away.delete(p); p.dispose(); }
  /** Is this place in the picture, or so close to its edge that it soon may be? */
  seen(x: number, z: number, margin = 0.15): boolean { p0.set(x, 1, z).project(this.director.cam); return Math.abs(p0.x) < 1 + margin && Math.abs(p0.y) < 1.4 + margin && p0.z > 0 && p0.z < 1; /* behind the lens it is above 1, or below 0 where the depth runs backwards */ }

  /** A sudden light, as from a stroke of lightning or a flash bulb. */
  flash(r: number, g: number, b: number) { this.post.flash.setRGB(r, g, b); }

  /** `lens`: seconds for the camera, which does not slow down when everything else does. */
  update(dt: number, lens = dt) {
    const t = (this.time += dt), { bout, fx, cast } = this;
    this.idle.audience.copy(this.director.cam.position);
    this.idle.update(cast, t, this.booked);
    if (bout) { bout.update(dt, t, fx, this.sound); if (bout.done && this.bout === bout) this.bout = null; }
    for (const p of cast) {
      if (p.engaged) continue;
      // who only stands about outside the picture is not worked out; nobody can tell
      if (p.walking || this.booked.has(p) || this.seen(p.x, p.z, 0.5)) this.away.delete(p);
      else { const since = this.away.get(p) ?? t; this.away.set(p, since); if (t - since > 0.6 && t > 4) continue; }
      p.update(dt, t, cast, this.blocks);
    }
    // whoever walks past close by is heard more than somebody at the back of the square
    for (const p of cast) { const d = p0.set(p.x, 0.1, p.z).applyMatrix4(this.director.cam.matrixWorldInverse).length(); this.steps.hear(p.view, Math.min(1.1, NEAR / d), (p0.x / d) * 0.8); }
    fx.update(dt);
    this.excitement = Math.max(0, this.excitement - dt * 0.35);
    this.arena.update({ t, dt, focusX: this.director.cam.position.x * 0.4, excitement: this.excitement });
    this.director.update(this.gr.aspect, lens);
    this.env.update(t, dt, fx, this.scene, this.director.cam);
    fx.flush();
    this.post.flash.multiplyScalar(Math.max(0, 1 - lens * 6));
  }

  draw() {
    const { gr, post, host } = this;
    if (gr.lost) return;
    post.fade = 1 - (1 - this.fade) * (1 - this.director.veil);
    if (host) { host.draw(this); return; }
    // a dark stage is dark all over, the sky included
    post.exposure = this.basePost.exposure * (0.3 + 0.7 * Math.min(1, this.env.light * 1.7));
    post.blur = this.blur; post.focus = this.director.focus;
    gr.beginFrame(this.scene);
    this.refl?.render(gr.gl, this.scene, this.director.cam, this.arena.floor);
    gr.render(this.scene, this.director.cam, post, this.time);
  }

  dispose() {
    this.gone = true;
    for (const p of this.cast) p.dispose();
    this.cast.length = 0;
    this.fx.dispose(); this.env.dispose(); this.arena.key.dispose(); this.arena.dispose(); this.refl?.dispose();
  }
}
