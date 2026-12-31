import { type BufferGeometry, Color, DataTexture, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, type Object3D, type Texture, TextureLoader, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { type Disposer } from '@/game/arenas/kit';
import { assetUrl } from '@/services/assetUrl';
import type { Place } from '../../city/places';
import type { Look, Somebody } from './LandmarksShape';
import { AROUND_GLSL, GLOW_GLSL, type Shared } from './shared';

/** Up to where the fine model is shown, in metres. From further away her folds are smaller than a pixel. */
const NEAR = 150;
/** The same for the women of stone, who are smaller and many. */
const CLOSE = 45, MANY = 96;
/** What they are made of, and how high the top of their head is in the model. */
const STONE: Partial<Record<Look, string>> = { relief: '#8f8272', stone: '#7f7160', copper: '#4f9c86', pale: '#e8e4dc' }, TALL: Record<Somebody['who'], number> = { muse: 1.8, faith: 1.8, seated: 1.39 };
const put = new Matrix4(), size = new Matrix4(), own = new Matrix4();
export type Who = 'religion' | 'virtue';
const ALL = ['religion', 'virtue', 'muse', 'faith', 'seated'] as const;
/** Where the feet of the two figures are above the ground, and how many metres one metre of the model is: 5.6 m to the tip of the palm on the French dome, 7 m with the globe on the German one. */
export const STANDS: Record<Who, { y: number; size: number }> = { religion: { y: 64.86, size: 2.2 }, virtue: { y: 65.3, size: 2.6 } };

/** The slopes of the folds are in red and green of the sheet, and in blue how deep a place lies. */
const FOLDS = 'vec3 fine = texture2D( normalMap, vNormalMapUv ).xyz; fine.xy = fine.xy * 2.0 - 1.0; normal = normalize( tbn * vec3( fine.xy, sqrt( max( 0.05, 1.0 - dot( fine.xy, fine.xy ) ) ) ) );';

/**
 * Gilded copper at night. The city and the sky are mirrored in it, and four floodlights that stand around her feet shine up. The sheet has the slopes of the
 * folds in red and green and how deep a place lies in blue: there the gold is dark and the lamps do not get to. Nothing moves, the domes are quiet places.
 */
export function goldLook(d: Disposer, s: Shared, sheet: Texture): MeshStandardMaterial {
  const m = d.add(new MeshStandardMaterial({ color: '#ffb84d', normalMap: sheet, metalness: 1, roughness: 0.3, envMapIntensity: 0.25 })); m.customProgramCacheKey = () => 'dome-gold';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { ...s.around, uGlow: s.uniforms.uGlow, uHaze: s.uniforms.uHaze });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot, vFoot; varying float vSize;').replace('#include <project_vertex>', '#include <project_vertex>\n vSpot = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vFoot = vec3( modelMatrix[ 3 ] );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot, vFoot; uniform vec3 uHaze; ${GLOW_GLSL} ${AROUND_GLSL}`)
      .replace('#include <normal_fragment_maps>', FOLDS)
      .replace('#include <emissivemap_fragment>', /* glsl */`{
        float open = smoothstep( 0.0, 0.75, fine.b ); vec3 n = inverseTransformDirection( normal, viewMatrix ), to = inverseTransformDirection( normalize( vViewPosition ), viewMatrix ), r = reflect( - to, n );
        // where it is worn it is pale and smooth, in the depth of the folds red and dull
        vec3 gold = mix( vec3( 0.42, 0.15, 0.025 ), vec3( 1.0, 0.63, 0.2 ), open ); gold += ( 1.0 - gold ) * 0.7 * pow( max( 0.0, 1.0 - max( 0.25, dot( n, to ) ) ), 5.0 ); roughnessFactor = mix( 0.6, 0.3, open );
        // the dark sky above, a band of light along the horizon, and the dim roofs below: this is what makes it look like metal
        float level = r.y + 0.05; vec3 seen = mix( vec3( 0.012, 0.016, 0.05 ), vec3( 0.36, 0.22, 0.15 ) + uHaze * 0.7, exp( - level * level * ( level > 0.0 ? 15.0 : 30.0 ) ) ) + step( level, 0.0 ) * ( 1.0 - exp( level * 5.0 ) ) * ( vec3( 0.085, 0.045, 0.02 ) + glowAt( vSpot.xz + r.xz * 18.0 ) * 0.12 );
        vec4 city = cityIn( vSpot, r, 5.0 ); seen += min( city.rgb, vec3( 0.6 ) ) * city.a * 0.22;
        vec3 sum = seen * mix( 0.2, 1.0, open );
        for ( int i = 0; i < 4; i++ ) { // two in front, two behind, on the edge of the dome below her
          float a = 0.55 + float( i ) * 1.5708 + ( i > 1 ? 0.35 : 0.0 ); vec3 lamp = vFoot + vec3( cos( a ) * 3.4, -2.6, sin( a ) * 3.4 ) - vSpot; float far = length( lamp ); lamp /= far; vec3 h = normalize( lamp + to ); float face = max( 0.0, dot( n, lamp ) ), k = roughnessFactor * roughnessFactor, q = max( 0.0, dot( n, h ) ), b = q * q * ( k * k - 1.0 ) + 1.0;
          sum += ( i < 2 ? vec3( 1.0, 0.80, 0.55 ) : vec3( 1.0, 0.66, 0.36 ) ) * face * ( 0.2 + 0.55 * min( 16.0, k * k / ( 3.1416 * b * b ) ) ) * ( 5.5 / ( 1.5 + far ) ) * smoothstep( 0.0, 0.5, open + 0.12 ) * 0.42;
        }
        totalEmissiveRadiance += gold * sum;
      }`);
  };
  return m;
}

/** Sandstone, marble or old copper that stands on a house. The lamps are on the cornice at her feet and in front of her, the light of the city comes from behind; where water does not get to it is black with soot. */
export function stoneLook(d: Disposer, s: Shared, sheet: Texture): MeshStandardMaterial {
  const m = d.add(new MeshStandardMaterial({ normalMap: sheet, roughness: 0.85 })); m.customProgramCacheKey = () => 'dome-stone';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHaze = s.uniforms.uHaze;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFront; varying float vHigh;').replace('#include <project_vertex>', '#include <project_vertex>\n mat4 whole = modelMatrix * instanceMatrix; vFront = normalize( whole[ 2 ].xyz ); vHigh = ( whole * vec4( transformed, 1.0 ) ).y - whole[ 3 ].y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFront; varying float vHigh; uniform vec3 uHaze;')
      .replace('#include <normal_fragment_maps>', FOLDS)
      .replace('#include <emissivemap_fragment>', /* glsl */`{
        vec3 n = inverseTransformDirection( normal, viewMatrix ), to = inverseTransformDirection( normalize( vViewPosition ), viewMatrix ), side = vec3( vFront.z, 0.0, - vFront.x ); float open = smoothstep( 0.05, 0.8, fine.b );
        diffuseColor.rgb *= mix( 0.34, 1.0, open ) * ( 0.85 + 0.25 * max( 0.0, n.y ) );
        float key = max( 0.0, dot( n, normalize( vFront - vec3( 0.0, 0.75, 0.0 ) + side * 0.55 ) ) ), fill = max( 0.0, dot( n, normalize( vFront * 0.5 - side - vec3( 0.0, 0.3, 0.0 ) ) ) ), back = max( 0.0, - dot( n, vFront ) ), edge = pow( max( 0.0, 1.0 - saturate( dot( n, to ) ) ), 3.0 );
        vec3 light = vec3( 1.0, 0.66, 0.34 ) * ( 1.5 * key * key + 0.22 * fill + 0.5 * back ) * exp( - max( 0.0, vHigh ) / 6.0 ) + ( vec3( 0.10, 0.09, 0.22 ) + uHaze * 0.6 ) * ( 0.5 + 0.5 * n.y ) + vec3( 0.14, 0.12, 0.34 ) * edge;
        totalEmissiveRadiance += diffuseColor.rgb * light * mix( 0.5, 1.0, open );
      }`);
  };
  return m;
}

/** The two figures on the domes of Gendarmenmarkt and the women of stone on its houses, made in Blender (tools/domes). They are loaded when somebody comes to the square, and then stay. */
export class Figures {
  private readonly shapes = new Map<string, Mesh>();
  private readonly looks = new Map<string, MeshStandardMaterial>();
  private readonly shown: { fine: Mesh; plain: Mesh; at: Vector3; group: Object3D }[] = [];
  private readonly people: { who: Somebody['who']; m: Matrix4; at: Vector3; tint: Color; group: Object3D }[] = [];
  private readonly crowd = new Map<string, InstancedMesh>();
  private readonly last = new Vector3(Infinity); private coming?: Promise<void>; private detail?: Promise<void>; private gone = false; private crisp = true;
  constructor(private readonly d: Disposer, private readonly s: Shared, private readonly root: Group) {}
  /** Whether the fine models may be shown at all. */
  set sharp(on: boolean) { this.crisp = on; this.last.set(Infinity, 0, 0); if (on && this.crowd.size) this.refine(); }
  /** The same gold on something tiny, for the first pictures: so its shader is made while the city loads. */
  trial(speck: BufferGeometry) {
    const flat = this.d.add(new DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1)), gold = new Mesh(speck, goldLook(this.d, this.s, flat)), stone = this.d.add(new InstancedMesh(speck, stoneLook(this.d, this.s, flat), 1)); stone.setMatrixAt(0, new Matrix4()); stone.setColorAt(0, new Color()); gold.frustumCulled = stone.frustumCulled = false; return [gold, stone];
  }

  private load() {
    return this.coming ??= (async () => {
      const [{ scene }] = await Promise.all([new GLTFLoader().loadAsync(assetUrl('assets/domes/figures.glb')), this.dress(ALL.map((n) => `${n}-low`))]);
      scene.traverse((o) => { if ((o as Mesh).isMesh) { this.shapes.set(o.name, o as Mesh); this.d.add((o as Mesh).geometry as BufferGeometry); } });
      for (const n of ALL.slice(2)) for (const name of [n, `${n}-low`]) { const o = this.d.add(new InstancedMesh(this.shapes.get(name)!.geometry, undefined, MANY)); o.setColorAt(0, new Color()); o.count = 0; o.visible = o.frustumCulled = false; o.name = name; this.crowd.set(name, o); this.root.add(o); }
      if (this.gone) { this.dispose(); this.d.dispose(); } // somebody left while it was still on its way
      else if (this.crisp) this.refine();
    })();
  }
  /** The large sheets, only for whoever gets to see the fine models. */
  private refine() { void (this.detail ??= this.dress([...ALL])).then(() => this.last.set(Infinity, 0, 0)).catch((e: unknown) => console.error('Kuppelfiguren', e)); }
  private async dress(names: string[]) {
    const pictures = new TextureLoader(), sheets = await Promise.all(names.map((n) => pictures.loadAsync(assetUrl(`assets/domes/${n}.webp`)))); for (const t of sheets) { this.d.add(t).flipY = false; t.anisotropy = 8; }
    if (this.gone) { this.d.dispose(); return; }
    await this.s.gr.upload(sheets); names.forEach((n, i) => this.looks.set(n, (/^(rel|vir)/.test(n) ? goldLook : stoneLook)(this.d, this.s, sheets[i])));
  }
  /** Puts one of them on her dome, as soon as she is there. */
  async put(group: Group, who: Who, p: Place, on: (work: () => void) => void) {
    try { await this.load(); } catch (e) { console.error('Kuppelfiguren', e); return; }
    if (this.gone) return;
    on(() => {
      const { y, size } = STANDS[who], g = new Group(), make = (name: string) => { const from = this.shapes.get(name)!, o = new Mesh(from.geometry, this.looks.get(name)); o.position.copy(from.position); o.scale.copy(from.scale); o.name = name; g.add(o); return o; };
      g.position.set(p.x, y, p.z); g.rotation.y = p.turn + Math.PI / 2; g.scale.setScalar(size); group.add(g); this.shown.push({ fine: make(who), plain: make(`${who}-low`), at: g.position, group }); this.look(null);
    });
  }
  /** The women on a house: `g` is its geometry, which knows where they are. */
  stand(group: Group, g: BufferGeometry, p: Place) {
    void this.load().catch((e: unknown) => console.error('Steinfiguren', e)); const house = new Matrix4().makeRotationY(p.turn).setPosition(p.x, 0, p.z);
    for (const { who, at, look, power } of g.userData.people as Somebody[]) { const m = house.clone().multiply(at); this.people.push({ who, m, at: new Vector3().setFromMatrixPosition(m), tint: new Color(STONE[look]).multiplyScalar(0.7 + 0.25 * power), group }); }
    this.last.set(Infinity, 0, 0);
  }
  /** Who is near gets the fine model. */
  private sort(eye: Vector3) {
    for (let i = this.people.length; i--;) if (!this.people[i].group.parent) this.people.splice(i, 1);
    for (const o of this.crowd.values()) o.count = 0;
    for (const { who, m, at, tint } of this.people) {
      const name = this.crisp && this.looks.has(who) && at.distanceToSquared(eye) < CLOSE * CLOSE ? who : `${who}-low`, o = this.crowd.get(name)!, from = this.shapes.get(name)!; if (o.count === MANY) continue;
      o.setColorAt(o.count, tint); o.setMatrixAt(o.count++, put.copy(m).multiply(size.makeScale(1 / TALL[who], 1 / TALL[who], 1 / TALL[who])).multiply(own.compose(from.position, from.quaternion, from.scale)));
    }
    for (const o of this.crowd.values()) { o.visible = o.count > 0; if (o.visible) o.material = this.looks.get(o.name)!; o.instanceMatrix.needsUpdate = o.instanceColor!.needsUpdate = true; }
  }
  private look(eye: Vector3 | null) { for (const f of this.shown) { const look = this.looks.get(f.fine.name); f.fine.visible = this.crisp && !!look && !!eye && eye.distanceToSquared(f.at) < NEAR * NEAR; f.plain.visible = !f.fine.visible; if (f.fine.visible) f.fine.material = look!; } }
  update(eye: Vector3) { for (let i = this.shown.length; i--;) if (!this.shown[i].group.parent) this.shown.splice(i, 1); this.look(eye); if (this.crowd.size && (eye.distanceToSquared(this.last) > 1 || this.people.some((p) => !p.group.parent))) { this.last.copy(eye); this.sort(eye); } }
  dispose() { this.gone = true; this.shown.length = this.people.length = 0; for (const o of this.crowd.values()) o.removeFromParent(); }
}
