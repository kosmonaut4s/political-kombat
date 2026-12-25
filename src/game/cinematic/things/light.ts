import { AddEquation, AdditiveBlending, Color, CustomBlending, CylinderGeometry, DoubleSide, Group, Mesh, OneFactor, PlaneGeometry, ShaderMaterial, SrcAlphaFactor, Vector3 } from 'three';
import { glow } from '@/game/arenas/kit';
import type { Theatre } from '../Theatre';
import type { ThingMaker, Workshop } from './workshop';

const UP = new Vector3(0, 1, 0), way = new Vector3();

/** Mostly makes brighter what is there already (the alpha is how many times), so that one still sees what the ground is made of; the colour is what comes on top. */
const LIT = { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: SrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 } as const;
/** A bright patch on the ground with a soft edge. */
function pool(w: Workshop, color: string, radius: number, hard = 0.72): { mesh: Mesh; power(k: number): void } {
  const uniforms = { uC: { value: new Color(color) }, uK: { value: 1 }, uH: { value: hard } };
  const mesh = new Mesh(w.d.add(new PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2)), w.d.add(new ShaderMaterial({
    uniforms, ...LIT,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'varying vec2 vUv; uniform vec3 uC; uniform float uK, uH; void main(){ float r = length( vUv ); float a = ( 1.0 - smoothstep( uH, 1.0, r ) ) * ( 0.75 + 0.25 * smoothstep( 0.2, uH, r ) ); gl_FragColor = vec4( uC * a * uK * 0.05, 1.0 + 1.6 * a * uK ); }',
  })));
  mesh.position.y = 0.012; mesh.renderOrder = 6;
  return { mesh, power: (k) => { uniforms.uK.value = k; } };
}
/** Light one can see in the air: brightest at its source, soft at its edge. The cone points along -y. */
function shaft(w: Workshop, color: string, length: number, r0: number, r1: number): { mesh: Mesh; power(k: number): void } {
  const uniforms = { uC: { value: new Color(color) }, uK: { value: 1 }, uN: { value: w.noise }, uT: { value: 0 } };
  const mesh = new Mesh(w.d.add(new CylinderGeometry(r0, r1, length, 36, 1, true).translate(0, -length / 2, 0)), w.d.add(new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'varying vec3 vN, vV; varying vec2 vUv; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( -p.xyz ); gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec3 vN, vV; varying vec2 vUv; uniform vec3 uC; uniform float uK, uT; uniform sampler2D uN;
      void main(){ float f = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.7 ), n = texture2D( uN, vec2( vUv.x * 2.0 + uT * 0.013, vUv.y * 0.7 + uT * 0.02 ) ).r;
        gl_FragColor = vec4( uC * f * uK * pow( max( 0.0, vUv.y ), 1.2 ) * ( 0.65 + 0.7 * n ), 1.0 ); }`,
  })));
  mesh.renderOrder = 14; mesh.frustumCulled = false;
  mesh.onBeforeRender = () => { uniforms.uT.value = performance.now() / 1000; };
  return { mesh, power: (k) => { uniforms.uK.value = k; } };
}

/** A lamp somebody holds who is not in the picture. The thing itself is the spot it lights, so it can be sent across the floor. */
export const torch: ThingMaker = (w) => {
  const g = new Group(), color = new Color('#ffe9c4'), beam = shaft(w, '#ffe2b0', 9, 0.03, 0.62), spot = pool(w, '#ffdf9e', 0.95, 0.35), hand = new Vector3();
  let k = 1;
  spot.mesh.scale.set(1.25, 1, 1.25); g.add(beam.mesh, spot.mesh);
  return {
    object: g, set: (v) => { k = v; },
    update(t, _, stage) {
      // whoever holds it stands beside the camera, and no hand is quite still
      hand.set(3.4 + Math.sin(t * 1.1) * 0.05, 1.45 + Math.sin(t * 1.9) * 0.03, 2.6).sub(g.position);
      g.worldToLocal(beam.mesh.position.copy(hand).add(g.position));
      beam.mesh.quaternion.setFromUnitVectors(UP, way.copy(beam.mesh.position).normalize());
      beam.mesh.scale.y = beam.mesh.position.length() / 9;
      beam.power(0.2 * k); spot.power(3 * k);
      way.copy(beam.mesh.position).multiplyScalar(0.36).add(g.position); stage.fx.lamp(color, way.x, way.y + 0.35, way.z, 17 * k);
    },
  };
};

/** A cone of light from above and the circle it draws on the floor. */
const cone = (color: string, radius: number, high = 7.5, power = 1): ThingMaker => (w) => {
  const g = new Group(), c = new Color(color), beam = shaft(w, color, high, 0.16, radius), spot = pool(w, color, radius * 1.03, 0.86);
  beam.mesh.position.y = high; g.add(beam.mesh, spot.mesh);
  let k = 1;
  return { object: g, set: (v) => { k = v; }, update(_, __, stage) { beam.power(0.34 * power * k); spot.power(2 * power * k); g.visible = k > 0.01; stage.fx.lamp(c, g.position.x, 4.3, g.position.z + 1.1, 64 * power * k); } };
};
export const spot = cone('#fff0d6', 1.35);
export const spotBlue = cone('#9fc4ff', 1.35);
export const spotRed = cone('#ff9a8a', 1.35);
export const spotGreen = cone('#a9ffbe', 1.35);

/** A door that has been opened somewhere to the side: a wedge of light on the floor that gets wider. */
export const door: ThingMaker = (w) => {
  const uniforms = { uK: { value: 1 }, uC: { value: new Color('#ffe6bd') } }, g = new Group();
  const m = new Mesh(w.d.add(new PlaneGeometry(9, 7).rotateX(-Math.PI / 2).translate(-4.5, 0, 0)), w.d.add(new ShaderMaterial({
    uniforms, ...LIT,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    // x runs from the far end (0) to the door (1)
    fragmentShader: 'varying vec2 vUv; uniform vec3 uC; uniform float uK; void main(){ float far = 1.0 - vUv.x, half_ = uK * ( 0.09 + 0.36 * far ), d = abs( vUv.y - 0.5 ), e = 0.012 + 0.09 * far; float a = ( 1.0 - smoothstep( half_ - e, half_ + e, d ) ) * step( 0.004, uK ) * pow( max( 0.0, 1.0 - far ), 1.35 ); gl_FragColor = vec4( uC * a * 0.1, 1.0 + 3.0 * a ); }',
  })));
  m.position.y = 0.013; m.renderOrder = 6; g.add(m);
  const c = new Color('#ffe2b4');
  return { object: g, set: (k) => { uniforms.uK.value = k; }, update(_, __, stage) { stage.fx.lamp(c, g.position.x - 0.7, 3.1, g.position.z, 40 * uniforms.uK.value); } };
};

/** One single lamp behind the glass of the dome. */
export const attic: ThingMaker = (w) => {
  const g = new Group(), near = glow(w.d, '#ffb45a', 2.6, 3.4, [0, 0, 0]), far = glow(w.d, '#ff8a2e', 11, 0.62, [0, 0, 0]);
  g.add(near, far);
  // a single lamp only counts in a dome that is dark otherwise
  let dark = false;
  const update = (_t: number, _dt: number, stage: Theatre) => { if (dark) return; dark = true; const m = (stage.arena.root.getObjectByName('cupola') as Mesh | undefined)?.material as ShaderMaterial | undefined; (m?.uniforms.uIn.value as Color | undefined)?.multiplyScalar(0.16); };
  return { object: g, update, set: (k) => { g.visible = k > 0.01; near.scale.setScalar(k); (near.material as ShaderMaterial).uniforms.uS.value = 2.6 * k; (far.material as ShaderMaterial).uniforms.uS.value = 11 * k; } };
};
