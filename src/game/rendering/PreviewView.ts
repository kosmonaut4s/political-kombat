import { AmbientLight, Color, DirectionalLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, type Texture } from 'three';
import { identityTransform } from '@/game/animation/Body';
import { getCharacter } from '@/game/characters/roster';
import { buildFighterDef } from '@/game/characters/derive';
import { createFighter } from '@/game/combat/sim';
import type { FighterState } from '@/game/combat/types';
import { pruneModels } from '@/game/engine/assets';
import { FighterView } from './FighterView';
import type { GameRenderer } from './GameRenderer';
import { defaultPost } from './PostPipeline';

/** Where the fighters stand on screen, in normalised device coordinates (-1..1). */
export interface PreviewLayout { x: [number, number]; feet: number; /** body height relative to the screen height, 0..1 */ size: number }
interface Slot { key: string; view: FighterView | null; state: FighterState | null; turn: number; spin: number; clip: { name: string; from: number } | null; alpha: number }

const slot = (): Slot => ({ key: '', view: null, state: null, turn: 0, spin: 0, clip: null, alpha: 0 });

/** Turntable for one or two fighters, used by the selection screens. */
export class PreviewView {
  layout: PreviewLayout = { x: [-0.62, 0.62], feet: -0.82, size: 0.8 };
  onLoading: ((slot: 0 | 1, busy: boolean) => void) | null = null;
  private gr: GameRenderer;
  private scene = new Scene();
  private cam = new PerspectiveCamera(22, 1, 0.1, 60);
  private slots: [Slot, Slot] = [slot(), slot()];
  private env: Texture;
  private wall: ShaderMaterial;
  private key: DirectionalLight;
  private rims: [DirectionalLight, DirectionalLight];
  private raf = 0;
  private last = 0;
  private time = 0;
  private disposed = false;

  constructor(gr: GameRenderer) {
    this.gr = gr;
    const s = this.scene;
    const room = new Scene();
    const card = (color: string, power: number, w: number, h: number, x: number, y: number, z: number) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 1, 0); room.add(m); };
    room.background = new Color('#0b0d12');
    card('#fff1df', 7, 5, 3, 3, 5, 5); card('#6f8fc8', 3, 3, 6, -7, 2, 1); card('#c8784a', 2.4, 3, 6, 7, 2, -1); card('#20242e', 1, 30, 30, 0, -4, 0);
    const gen = new PMREMGenerator(gr.gl);
    this.env = gen.fromScene(room, 0.03).texture;
    gen.dispose();
    room.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as MeshBasicMaterial).dispose(); } });
    s.environment = this.env; s.environmentIntensity = 1.05;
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
  }

  async setFighter(i: 0 | 1, id: string | null, outfit = 0) {
    const s = this.slots[i], key = id ? `${id}` : '';
    if (s.key === key) { if (s.view && id) s.view.model.setOutfit(outfit); return; }
    s.key = key;
    s.view?.dispose(); s.view = null; s.clip = null; s.turn = 0; s.alpha = 0;
    if (!id) return;
    this.onLoading?.(i, true);
    const cfg = getCharacter(id), def = buildFighterDef(cfg);
    pruneModels(this.slots.map((x) => x.key).filter(Boolean).map((x) => getCharacter(x).model));
    try {
      const v = await FighterView.load(cfg, def, outfit, i, this.gr.quality);
      if (this.disposed || s.key !== key) { v.dispose(); return; }
      s.view = v;
      s.state = createFighter(def, i);
      v.addTo(this.scene);
      this.onLoading?.(i, false);
    } catch (e) { if (s.key === key) { s.key = ''; this.onLoading?.(i, false); } throw e; }
  }
  /** Horizontal drag in pixels. */
  rotate(i: 0 | 1, dx: number) { this.slots[i].spin += dx * 0.012; }
  play(i: 0 | 1, clip: 'intro' | 'victory') { const s = this.slots[i]; if (s.view) s.clip = { name: s.view.cfg[clip], from: this.time }; }

  start() { this.last = performance.now(); cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.loop); }
  stop() { cancelAnimationFrame(this.raf); }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.gr.tick(now);
    this.render(dt);
  };

  render(dt: number) {
    this.time += dt;
    const c = this.cam, l = this.layout, aspect = this.gr.aspect, t = this.time;
    const visible = 1.86 / l.size, tan = Math.tan((c.fov * Math.PI) / 360), dist = visible / 2 / tan, half = (visible / 2) * aspect;
    const mid = visible / 2 - ((l.feet + 1) / 2) * visible; // world height of the screen centre
    c.aspect = aspect; c.position.set(0, mid + 0.12, dist); c.lookAt(0, mid, 0); c.updateProjectionMatrix();
    for (const i of [0, 1] as const) {
      const s = this.slots[i], v = s.view, f = s.state;
      const u = (i ? this.wall.uniforms.uB.value : this.wall.uniforms.uA.value) as Color;
      u.lerp(new Color(v ? v.cfg.accent : '#10131a').multiplyScalar(v ? 0.55 : 0.5), Math.min(1, dt * 5));
      if (!v || !f) continue;
      f.x = l.x[i] * half;
      s.spin *= Math.exp(-dt * 7);
      s.turn += s.spin * Math.min(1, dt * 60) * 0.2;
      s.alpha = Math.min(1, s.alpha + dt * 3.5);
      f.sf = Math.floor(t * 60);
      const age = s.clip ? (t - s.clip.from) * 60 : 0;
      if (s.clip && age > 170) s.clip = null;
      const xf = identityTransform();
      xf.yaw = -v.direction * 0.62 + s.turn;
      xf.x = -v.direction * (1 - (1 - (1 - s.alpha) ** 3)) * 0.5;
      v.update({ prev: f, cur: f, alpha: 1, df: dt * 60, dt, time: t, freeze: 0, target: { x: f.x + v.direction * 2, eye: v.eye }, scene: s.clip ? { clip: s.clip.name, frame: age } : null, transform: xf, face: s.clip ? { angry: 0.4, smile: 0.3 } : { angry: 0.35 } });
      this.rims[i].color.set(v.cfg.accent).lerp(new Color('#ffffff'), 0.25);
    }
    this.wall.uniforms.uT.value = t; this.wall.uniforms.uX.value = Math.abs(l.x[0]) * half;
    const k = this.key;
    k.position.set(0.6, 3.6, 6.2); k.target.position.set(0, 0.9, 0);
    Object.assign(k.shadow.camera, { left: -half - 1, right: half + 1, top: 3, bottom: -2, near: 0.5, far: 14 }); k.shadow.camera.updateProjectionMatrix();
    this.gr.beginFrame();
    this.gr.render(this.scene, c, { ...defaultPost(), vignette: 0.4, exposure: 1.08 }, t);
  }

  dispose() {
    this.disposed = true;
    this.stop();
    for (const s of this.slots) s.view?.dispose();
    this.env.dispose(); this.key.dispose(); this.wall.dispose();
    this.scene.clear();
  }
}
