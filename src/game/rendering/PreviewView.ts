import { AmbientLight, Color, DirectionalLight, Fog, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, Vector3, type WebGLRenderTarget } from 'three';
import { getCharacter } from '@/game/characters/roster';
import type { Sound } from '@/game/cinematic/Bout';
import { IdleController } from '@/game/cinematic/idle';
import { Performer } from '@/game/cinematic/Performer';
import { Presentation } from '@/game/cinematic/Presentation';
import { Steps } from '@/game/cinematic/Steps';
import { Fx } from '@/game/effects/Fx';
import { pruneModels } from '@/game/engine/assets';
import { Rng } from '@/utils/random';
import type { GameRenderer } from './GameRenderer';
import { defaultPost } from './PostPipeline';

/** Where the fighters stand on screen, in normalised device coordinates (-1..1). */
export interface PreviewLayout { x: [number, number]; feet: number; /** body height relative to the screen height, 0..1 */ size: number }
interface Slot { key: string; outfit: number; show: Presentation | null; /** loaded, and waiting for the other one to have finished */ waits: boolean; spin: number; x: number }

const slot = (): Slot => ({ key: '', outfit: 0, show: null, waits: false, spin: 0, x: 0 });
/** How much larger somebody is in the picture when the camera is right in front of them. */
const CLOSE = 1.75;
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

/** Stage for one or two candidates behind the selection screens: they come in, show themselves and can be turned by hand. */
export class PreviewView {
  layout: PreviewLayout = { x: [-0.62, 0.62], feet: -0.82, size: 0.8 };
  onLoading: ((slot: 0 | 1, busy: boolean) => void) | null = null;
  private gr: GameRenderer;
  private scene = new Scene();
  private cam = new PerspectiveCamera(22, 1, 0.1, 60);
  private slots: [Slot, Slot] = [slot(), slot()];
  /** the layout as it is shown at the moment, on its way to the one that is wanted */
  private shown: { feet: number; size: number; aspect: number } | null = null;
  /** where the camera believes the figures to stand */
  private stood: [number, number] = [0, 0];
  private fx!: Fx;
  private idle = new IdleController(new Rng(7));
  private lens = new Vector3(0, 1.4, 8);
  private fog = new Fog('#04050a', 1, 10);
  private o: { sound: Sound; calm: boolean };
  private steps: Steps;
  private env: WebGLRenderTarget;
  private wall: ShaderMaterial;
  private key: DirectionalLight;
  private rims: [DirectionalLight, DirectionalLight];
  private raf = 0;
  private last = 0;
  private work = 0;
  private time = 0;
  private disposed = false;

  constructor(gr: GameRenderer, o: { sound: Sound; calm: boolean }) {
    this.gr = gr; this.o = o; this.steps = new Steps('stepHall', o.sound);
    const s = this.scene;
    s.fog = this.fog; // whoever comes in is seen as a silhouette first
    this.idle.zest = 0.5;
    const room = new Scene();
    const card = (color: string, power: number, w: number, h: number, x: number, y: number, z: number) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 1, 0); room.add(m); };
    room.background = new Color('#0b0d12');
    card('#fff1df', 7, 5, 3, 3, 5, 5); card('#6f8fc8', 3, 3, 6, -7, 2, 1); card('#c8784a', 2.4, 3, 6, 7, 2, -1); card('#20242e', 1, 30, 30, 0, -4, 0);
    const gen = new PMREMGenerator(gr.gl);
    this.env = gen.fromScene(room, 0.03);
    gen.dispose();
    room.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as MeshBasicMaterial).dispose(); } });
    s.environment = this.env.texture; s.environmentIntensity = 1.05;
    this.key = new DirectionalLight('#fff0dd', 3.6);
    this.rims = [new DirectionalLight('#5a8dff', 5), new DirectionalLight('#ff8a4a', 5)];
    this.rims[0].position.set(-4, 2.6, -3.4); this.rims[1].position.set(4, 2.6, -3.4);
    s.add(this.key, this.key.target, ...this.rims, new AmbientLight('#7c89a8', 0.3));
    this.wall = new ShaderMaterial({
      uniforms: { uA: { value: new Color('#223') }, uB: { value: new Color('#322') }, uT: { value: 0 }, uX: { value: 1 } }, depthWrite: false,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      // slanted bands of light, each half in the colour of its fighter
      fragmentShader: `varying vec2 vP; uniform vec3 uA, uB; uniform float uT, uX;
        float band( float v, float w ){ return smoothstep( 0.5 - w, 0.5, abs( fract( v ) - 0.5 ) ); }
        void main(){
          vec2 p = vP; float s = p.x + p.y * 0.32;
          vec3 c = mix( uA, uB, smoothstep( -0.25, 0.25, s ) );
          float d = min( length( ( p - vec2( -uX, 0.2 ) ) * vec2( 0.62, 0.42 ) ), length( ( p - vec2( uX, 0.2 ) ) * vec2( 0.62, 0.42 ) ) );
          float g = exp( -d * d * 1.1 );
          float l = 0.55 + 0.45 * band( s * 0.42 + uT * 0.006, 0.16 ) + 0.12 * band( s * 2.1 - uT * 0.01, 0.08 );
          gl_FragColor = vec4( c * g * l * 0.62 + vec3( 0.0035, 0.004, 0.006 ), 1.0 );
        }`,
    });
    const back = new Mesh(new PlaneGeometry(40, 20), this.wall);
    back.position.set(0, 0.9, -2.6);
    const floor = new Mesh(new PlaneGeometry(40, 7).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#0a0b0e', roughness: 0.42, metalness: 0.2 }));
    floor.position.set(0, 0, 0.9);
    floor.receiveShadow = true;
    s.add(back, floor);
    this.applyQuality();
  }

  applyQuality() {
    const q = this.gr.quality, k = this.key;
    k.castShadow = q.shadow > 0;
    k.shadow.mapSize.setScalar(Math.min(2048, q.shadow || 512));
    k.shadow.bias = -0.0004; k.shadow.normalBias = 0.018;
    this.fx?.dispose(); this.fx?.group.removeFromParent();
    this.fx = new Fx(q, false); this.scene.add(this.fx.group);
  }

  async setFighter(i: 0 | 1, id: string | null, outfit = 0) {
    const s = this.slots[i];
    s.outfit = outfit;
    if (s.key === (id ?? '')) { s.show?.who.view.model.setOutfit(outfit); return; }
    s.key = id ?? '';
    if (s.show) { this.idle.forget(s.show.who); s.show.who.dispose(); }
    s.show = null; s.waits = false; s.spin = 0;
    if (!id) { this.onLoading?.(i, false); return; }
    this.onLoading?.(i, true);
    pruneModels(this.slots.map((x) => x.key).filter(Boolean).map((x) => getCharacter(x).model));
    try {
      const who = await Performer.load(id, i, this.gr.quality, outfit);
      if (this.disposed || s.key !== id) { who.dispose(); return; }
      who.view.model.setOutfit(s.outfit); // may have changed while loading
      s.show = new Presentation(who.addTo(this.scene), s.x, { fx: this.fx, ...this.o }); s.waits = true;
      this.onLoading?.(i, false);
    } catch (e) { if (s.key === id) { s.key = ''; this.onLoading?.(i, false); } throw e; }
  }
  /** Horizontal drag in pixels. */
  rotate(i: 0 | 1, dx: number) { this.slots[i].spin += dx * 0.012; }
  /** Picked: the figure shows itself once more and puts its guard up. False when there is nobody to do so yet. */
  choose(i: 0 | 1): boolean { const { show, waits } = this.slots[i]; if (!show || waits) return false; show.choose(); return true; }
  release(i: 0 | 1) { this.slots[i].show?.release(); }

  start() { this.last = performance.now(); cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.loop); }
  stop() { cancelAnimationFrame(this.raf); }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - this.last) / 1000), from = performance.now();
    this.last = now;
    this.gr.tick(now, this.work);
    this.render(dt);
    this.work = performance.now() - from;
  };

  /** Half the width and height of the picture in metres at the place of the figures, and the height of its middle, without going up to anybody. */
  private room() {
    const { feet, size, aspect } = this.shown!, high = 0.93 / size;
    return { high, wide: high * aspect, mid: high - (feet + 1) * high };
  }

  render(dt: number) {
    const t = this.time += dt, l = this.layout, aspect = this.gr.aspect, c = this.cam;
    // the picture gives way slowly when the layout changes, and at once when the window does
    const turned = !this.shown || Math.abs(this.shown.aspect - aspect) > 1e-3;
    if (turned) this.shown = { feet: l.feet, size: l.size, aspect };
    const soft = 1 - Math.exp(-dt * 3.2), now = this.shown!; now.feet += (l.feet - now.feet) * soft; now.size += (l.size - now.size) * soft;
    const { high, wide, mid } = this.room(), dist = high / Math.tan((c.fov * Math.PI) / 360), [a, b] = this.slots, all = this.slots.flatMap((s) => (s.show && !s.waits ? [s.show.who] : []));
    for (const [i, s] of this.slots.entries()) {
      const u = (i ? this.wall.uniforms.uB.value : this.wall.uniforms.uA.value) as Color;
      u.lerp(tint.set(s.show ? s.show.who.cfg.accent : '#10131a').multiplyScalar(s.show ? 0.55 + 0.35 * s.show.near : 0.5), Math.min(1, dt * 5));
      s.x = l.x[i] * (0.93 / l.size) * aspect; s.show?.move(s.x, !turned);
      if (!s.show) continue;
      if (s.waits && !(i ? a : b).show?.busy) { s.waits = false; s.show.enter(); all.push(s.show.who); }
      s.spin *= Math.exp(-dt * 7); s.show.turn += s.spin * Math.min(1, dt * 60) * 0.2;
      this.rims[i].color.set(s.show.who.cfg.accent).lerp(WHITE, 0.25); this.rims[i].intensity = 5 + 4 * s.show.near;
    }
    this.idle.audience.copy(this.lens);
    this.idle.update(all, t, new Set(this.slots.flatMap((s) => (s.show && s.show.part !== 'idle' ? [s.show.who] : []))));
    for (const [i, { show }] of this.slots.entries()) if (show) { show.update(dt, t, all, this.lens); this.steps.hear(show.who.view, 0.9, i ? 0.3 : -0.3); }

    // from its place in the middle the camera goes up to whoever shows themselves
    c.aspect = aspect; c.clearViewOffset(); c.position.set(0, mid + 0.12, dist); aim.set(0, mid, 0);
    const pull = this.slots.map(({ show }) => (show ? show.near * show.near * (3 - 2 * show.near) : 0)), sum = pull[0] + pull[1];
    for (const [i, { show }] of this.slots.entries()) {
      if (!show) continue;
      const x = this.stood[i] += (show.home - this.stood[i]) * (pull[i] < 1e-4 ? 1 : soft);
      if (pull[i] < 1e-4) continue;
      // the top of their head stays where it is, the rest grows
      const scale = mix(1, CLOSE, show.near), top = show.who.view.height + 0.06, y = top - (top - mid) / scale, angle = (i ? 1 : -1) * mix(0.2, -0.16, show.round) * show.near;
      from.set(x + (Math.sin(angle) * dist) / scale, y + mix(0.12, show.above ? 0.3 : -0.16, show.near), (Math.cos(angle) * dist) / scale);
      c.position.lerp(from, pull[i]); aim.lerp(to.set(x, y, 0), pull[i]);
    }
    c.lookAt(aim); c.updateProjectionMatrix(); c.updateMatrixWorld();
    // and wherever it goes, they stay in the column that the controls leave free
    if (sum > 1e-4) {
      let shift = 0; for (const [i, x] of this.stood.entries()) shift += (pull[i] / sum) * (x / wide - to.set(x, aim.y, 0).project(c).x);
      c.setViewOffset(1000 * aspect, 1000, -shift * 500 * aspect, 0, 1000 * aspect, 1000);
    }
    this.lens.copy(c.position);
    this.fog.near = dist * 0.99; this.fog.far = dist + 2;

    this.wall.uniforms.uT.value = t; this.wall.uniforms.uX.value = Math.abs(l.x[0]) * wide;
    const k = this.key;
    k.position.set(0.6, 3.6, 6.2); k.target.position.set(0, 0.9, 0);
    Object.assign(k.shadow.camera, { left: -wide - 1, right: wide + 1, top: 3, bottom: -2, near: 0.5, far: 14 }); k.shadow.camera.updateProjectionMatrix();
    this.fx.update(dt); this.fx.flush();
    this.gr.beginFrame();
    this.gr.render(this.scene, c, { ...defaultPost(), vignette: 0.4, exposure: 1.08 }, t);
  }

  dispose() {
    this.disposed = true;
    this.stop();
    for (const s of this.slots) s.show?.who.dispose();
    this.fx.dispose(); this.env.dispose(); this.key.dispose(); this.wall.dispose();
    this.scene.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as MeshStandardMaterial).dispose(); } });
    this.scene.clear();
  }
}
const WHITE = new Color('#ffffff'), tint = new Color(), from = new Vector3(), to = new Vector3(), aim = new Vector3();
