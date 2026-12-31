import {
  Color, type ColorRepresentation, DepthTexture, FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, type MeshStandardMaterial, type Object3D, PerspectiveCamera, Plane, type Scene, type Texture, Vector3, Vector4, type WebGLRenderer, WebGLRenderTarget,
} from 'three';

export const ACTOR_LAYER = 1;

/** Puts an object on the layer that even the cheap reflection mode renders. */
export const markActor = (o: Object3D) => o.traverse((c) => c.layers.enable(ACTOR_LAYER));

/**
 * Mirror image of the scene at y = 0, rendered into a mip-mapped texture. Wet or polished floors sample
 * it by roughness, so puddles are sharp and dry stone only shows a soft shimmer.
 */
export class PlanarReflection {
  readonly target: WebGLRenderTarget;
  readonly uniforms: { tRefl: { value: Texture }; uReflMatrix: { value: Matrix4 }; uReflLod: { value: number } };
  private cam = new PerspectiveCamera();
  private world: boolean;
  private plane = new Plane();
  private clip = new Vector4();
  private q = new Vector4();

  constructor(size: number, world: boolean, aspect = 16 / 9) {
    this.world = world;
    this.target = new WebGLRenderTarget(size, Math.round(size / aspect), { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    this.uniforms = { tRefl: { value: this.target.texture }, uReflMatrix: { value: new Matrix4() }, uReflLod: { value: Math.log2(size) - 2.5 } };
  }

  render(r: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, hide: Object3D[]) {
    const c = this.cam, pos = camera.position;
    c.position.set(pos.x, -pos.y, pos.z);
    const dir = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    c.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    c.up.y *= -1; c.up.negate();
    c.lookAt(pos.x + dir.x, -(pos.y + dir.y), pos.z + dir.z);
    c.far = camera.far;
    c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix); const back = camera.reversedDepth; (c as unknown as { _reversedDepth: boolean })._reversedDepth = back; // or three would put its own matrix in place of this one
    if (back) this.target.depthTexture ??= new DepthTexture(this.target.width, this.target.height, FloatType);
    this.uniforms.uReflMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // oblique near plane: nothing below the floor may leak into the mirror image
    this.plane.set(new Vector3(0, 1, 0), 0.01).applyMatrix4(c.matrixWorldInverse);
    this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const e = c.projectionMatrix.elements, q = this.q;
    q.x = (Math.sign(this.clip.x) + e[8]) / e[0]; q.y = (Math.sign(this.clip.y) + e[9]) / e[5]; q.z = -1; q.w = 1 / camera.far;
    this.clip.multiplyScalar((back ? -1 : 2) / this.clip.dot(q));
    e[2] = this.clip.x; e[6] = this.clip.y; e[10] = this.clip.z + (back ? -1 : 1); e[14] = this.clip.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    if (this.world) c.layers.enableAll(); else c.layers.set(ACTOR_LAYER);

    const seen = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    const shadows = r.shadowMap.autoUpdate, target = r.getRenderTarget(), bg = scene.background;
    r.shadowMap.autoUpdate = false;
    if (!this.world) scene.background = null;
    r.setRenderTarget(this.target);
    r.clear();
    r.render(scene, c);
    r.setRenderTarget(target);
    r.shadowMap.autoUpdate = shadows;
    scene.background = bg;
    for (const [i, o] of hide.entries()) o.visible = seen[i];
  }

  dispose() { this.target.dispose(); }
}

/** Sky that is hidden behind houses is not mirrored either: they stand up to this high above the horizon and look like this from below. */
const SKYLINE = `
        vec3 skyDir = reflect( - inverseTransformDirection( normalize( vViewPosition ), viewMatrix ), inverseTransformDirection( normal, viewMatrix ) );
        outgoingLight += ( uSkyline * ( 0.25 + 0.75 * roughnessFactor ) - reflectedLight.indirectSpecular * 0.86 ) * ( 1.0 - smoothstep( 0.2, 0.62, skyDir.y ) ) * saturate( 1.6 - roughnessFactor * 1.8 );`;

/**
 * Adds the mirror image to a floor material. `strength` scales the Fresnel term. `skyline` is the colour of the buildings around the
 * place; it is used where the quality level does not mirror them.
 */
export function makeReflective(mat: MeshStandardMaterial, refl: PlanarReflection | null, strength = 1, distortion = 0.05, skyline?: ColorRepresentation) {
  const houses = { uSkyline: { value: new Color(skyline ?? 0) } };
  if (!refl) {
    // without a mirror the puddles would only show the brightest part of the sky
    mat.envMapIntensity = skyline ? 0.6 : 0.42;
    if (!skyline) return;
    mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, houses); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSkyline;').replace('#include <opaque_fragment>', `${SKYLINE}\n#include <opaque_fragment>`); };
    mat.customProgramCacheKey = () => 'pk-skyline';
    return;
  }
  const world = refl.target.width > 400 ? 1 : 0, line = !world && skyline;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, refl.uniforms, houses, { uReflStrength: { value: strength }, uReflDistort: { value: distortion } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vReflPos; uniform mat4 uReflMatrix;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvReflPos = uReflMatrix * modelMatrix * vec4( transformed, 1.0 );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vReflPos; uniform sampler2D tRefl; uniform float uReflLod, uReflStrength, uReflDistort; uniform vec3 uSkyline;')
      .replace('#include <opaque_fragment>', `${line ? SKYLINE : ''}
        vec2 rp = vReflPos.xy / vReflPos.w;
        vec3 wn = inverseTransformDirection( normal, viewMatrix );
        rp += wn.xz * uReflDistort;
        float ndv = saturate( dot( normal, normalize( vViewPosition ) ) );
        float fr = 0.05 + 0.95 * pow( max( 0.0, 1.0 - ndv ), 4.0 );
        float lod = roughnessFactor * uReflLod;
        vec4 rc = textureLod( tRefl, rp, lod ) * 0.4;
        float st = 0.012 + roughnessFactor * 0.09;
        rc += textureLod( tRefl, rp + vec2( 0.0, st ), lod ) * 0.3 + textureLod( tRefl, rp - vec2( 0.0, st ), lod ) * 0.3;
        float rk = fr * uReflStrength * pow( max( 0.0, 1.0 - roughnessFactor ), 1.5 ) * smoothstep( -0.02, 0.04, rp.y ) * ( 1.0 - smoothstep( 0.96, 1.02, rp.y ) );
        ${world ? 'outgoingLight = outgoingLight - reflectedLight.indirectSpecular + rc.rgb * rk;' : 'outgoingLight = mix( outgoingLight, outgoingLight * 0.25 + rc.rgb * rk * 1.2, saturate( rc.a ) * saturate( rk * 6.0 ) );'}
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `pk-refl-${world}${line ? '-line' : ''}`;
}
