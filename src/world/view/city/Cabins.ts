import { metres as reach, tr } from '@/i18n';
import { type BufferGeometry, BackSide, CanvasTexture, CustomBlending, FrontSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, SRGBColorSpace, type Texture, Vector2, Vector3, Vector4 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { CABINS, frameOf, HATCHES, postOf, TRAM_DOOR, wheelTurn } from '../../play/cabin';
import { DOOR_GLSL, DOORS, OPENS, WING } from '../../play/climb';
import { CARS, type Driven } from '../../play/seat';
import { DRIVES } from '../../play/drive';
import { box, put as place, room, TRIM } from './CabinShape';
import { PART } from './CarsShape';
import { fog } from './PropsTrees';
import { GLASS, hangs } from './RearView';
import { GLOW_GLSL, type Shared } from './shared';

/** Where a car is made of glass. Its model is one skin with a picture on it, so the picture has to say it; the paint of the cars asks in the same way. `t` is the picture, `p` the place in the car, `a` its room. */
export const PANE_GLSL = /* glsl */`
float paneAt( vec4 t, vec3 p ) { float m = clamp( ( 1.0 - t.a ) * 2.0, 0.0, 1.0 ), most = max( t.r, max( t.g, t.b ) ); return ( 1.0 - m ) * ( 1.0 - smoothstep( 0.03, 0.12, most ) ) * smoothstep( 0.5, 0.8, p.y ); }
bool roomAt( vec3 p, vec4 a ) { return p.z < a.x + 0.45 && p.z > a.y - 0.3 && p.y > a.z + 0.25; }
/** the same for a car somebody can be seen in: all that is dark at the height of the head is glass then */
float paneIn( vec4 t, vec3 p, vec4 a ) { return max( paneAt( t, p ), ( 1.0 - smoothstep( 0.07, 0.17, max( t.r, max( t.g, t.b ) ) ) ) * step( mix( a.z, a.w, 0.42 ), p.y ) * step( p.y, a.w ) ); }`;

/** Where the models of the tram and the boats have their windows, measured on them: all are flat, so it is enough to know from where to where. `k` is the kind, see RIDE. */
export const HULL_GLSL = /* glsl */`
bool inside( float v, float a, float b ) { return v > a && v < b; }
// the opening for the door behind the cabin of a boat; its two halves are in Helms
bool hullHatch( int k, vec3 p ) { if ( k == 10 ) return abs( p.x ) > 1.0 && inside( p.y, ${TRAM_DOOR.low.toFixed(2)}, ${TRAM_DOOR.high.toFixed(2)} ) && inside( p.z, ${(TRAM_DOOR.z - TRAM_DOOR.half).toFixed(2)}, ${(TRAM_DOOR.z + TRAM_DOOR.half).toFixed(2)} ); ${HATCHES.map(([half, low, high, z0, z1], i) => `if ( k == ${12 + i} ) return abs( p.x ) < ${half.toFixed(2)} && inside( p.y, ${low.toFixed(2)}, ${high.toFixed(2)} ) && inside( p.z, ${z0.toFixed(2)}, ${z1.toFixed(2)} );`).join(' ')} return false; }
// the model of the tram has a plate through the middle of it, at the height of the windowsill
bool hullPlate( int k, vec3 p ) { return k < 12 && p.y > 1.5 && p.y < 1.64 && abs( normalize( cross( dFdx( p ), dFdy( p ) ) ).y ) > 0.8; }
bool hullPane( int k, vec3 p ) {
  float x = abs( p.x ), z = k == 11 ? - p.z : p.z, y = p.y;
  if ( k < 12 ) return ( x > 1.0 && inside( y, 1.66, 2.33 ) && ( ( inside( z, 0.62, 7.8 ) && fract( ( z - 0.62 ) / 1.466 ) < 0.915 ) || ( k == 10 && inside( z, 9.02, 10.12 ) ) ) ) || ( k == 10 && z > 10.1 && x < 0.86 && inside( y, 1.66, 2.36 ) );
  if ( k == 12 ) return ( x > 0.8 && ( ( inside( z, -1.18, -0.36 ) && inside( y, 1.32, 2.4 ) ) || ( inside( z, -0.24, 0.46 + ( y - 1.62 ) * 0.42 ) && inside( y, 1.63, 2.4 ) ) ) ) || ( z > 0.4 && x < 0.9 && inside( y, 1.68, 2.42 ) && ! inside( p.x, -0.46, -0.34 ) && ! inside( p.x, 0.23, 0.36 ) );
  return ( x > 0.6 && inside( y, 1.89, 2.38 ) && ( inside( z, -1.0, -0.26 ) || inside( z, -0.1, 0.62 + ( y - 1.88 ) * 0.42 ) ) ) || ( z > 0.5 && x < 0.66 && x > 0.02 && inside( y, 1.89, 2.38 ) );
}`;

/** The skin of a car seen from inside, and its panes: both from the same model, so that they fit to the millimetre. */
export const skinLook = (s: Shared, body: Texture, glass: boolean, hull = false) => new ShaderMaterial({ defines: hull ? { HULL: 1 } : {},
  uniforms: { ...fog(), ...s.around, uGlow: s.uniforms.uGlow, uHaze: s.uniforms.uHaze, uBody: { value: body }, uRoom: { value: new Vector4() }, uNeon: { value: new Vector3() }, uWithin: { value: 0 }, uBelt: { value: new Vector4() }, uSide: { value: 0 }, uDoor: { value: new Vector4() }, uHalf: { value: 0 }, uKind: { value: 0 }, /* 1: the left, the right door is left out; -1: nothing but the left one */ uAjar: { value: new Vector2() } }, fog: true, side: glass ? FrontSide : BackSide,
  ...(glass ? { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } : {}),
  vertexShader: /* glsl */`
    attribute vec4 aInfo; varying vec3 vPos, vN, vAt; varying vec2 vPic; varying float vSkin;
    void main() {
      float mark = floor( ( aInfo.y + 0.5 ) / 256.0 ); vSkin = abs( aInfo.x - ${PART.skin}.0 ) < 0.5 && mark < 0.5 ? 1.0 : 0.0; vPos = position; vPic = aInfo.zw; vN = mat3( modelMatrix ) * normal;
      vec4 w = modelMatrix * vec4( position, 1.0 ); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */`
    ${GLOW_GLSL} ${PANE_GLSL} ${HULL_GLSL} ${DOOR_GLSL} uniform sampler2D uBody; uniform int uKind; uniform vec4 uRoom, uDoor; uniform float uHalf; uniform vec2 uAjar; uniform vec3 uHaze, uNeon; uniform vec4 uBelt; uniform float uWithin, uSide; varying vec3 vPos, vN, vAt; varying vec2 vPic; varying float vSkin;
    void main() {
      vec4 hole = ${glass ? 'vec4( uDoor.xyz, 9.0 )' : 'uDoor'}; bool left = ofDoor( vPos, hole, uHalf ), right = ofDoor( vPos * vec3( -1.0, 1.0, 1.0 ), hole, uHalf );
      if ( vSkin < 0.99 || ( uAjar.x < -0.5 ? ! left : ( uAjar.x > 0.5 && left ) || ( uAjar.y > 0.5 && right ) ) ) discard; vec4 t = texture2D( uBody, vPic ); float pane = roomAt( vPos, uRoom ) ? paneIn( t, vPos, uRoom ) : 0.0; vec3 n = normalize( vN );
      // the picture shows the panes as one sees them from the street. Whoever sits behind them needs a clear windscreen: all around between the board and the roof, but for the posts
      if ( uWithin > 0.5 ) { float post = min( abs( vPos.z - uBelt.w + ( vPos.y - uBelt.x ) * 0.6 ), abs( vPos.z - uBelt.z ) ) + step( abs( vPos.x ), uSide ) * 9.0; pane = vPos.y > uBelt.x && vPos.y < uBelt.y && post > 0.035 && vPos.z > uRoom.y ? 1.0 : 0.0; }
      #ifdef HULL
      if ( hullPlate( uKind, vPos ) || hullHatch( uKind, vPos ) ) discard;
      pane = hullPane( uKind, vPos ) ? 1.0 : 0.0;
      #endif
      vec3 e = normalize( cameraPosition - vAt ), glow = glowAt( vAt.xz );
      ${glass ? /* glsl */`if ( pane <= 0.5 ) discard;
      // the sky and the fronts across the street lie on it, more of them the flatter one looks; a dark edge where it is glued in
      float rim = pow( max( 0.0, 1.0 - abs( dot( n, e ) ) ), 5.0 ), edge = 1.0 - smoothstep( 0.5, 0.95, pane ); vec3 r = reflect( - e, n ), sky = mix( uHaze * 1.4 + glow * 0.25, vec3( 0.03, 0.04, 0.12 ), smoothstep( 0.0, 0.7, r.y ) );
      gl_FragColor = vec4( sky * ( 0.05 + 0.85 * rim ), 0.08 + 0.4 * rim + 0.7 * edge );`
    : /* glsl */`if ( pane > 0.5 || vPos.z > uRoom.x + 0.55 || vPos.z < uRoom.y - 0.5 ) discard;
      // some models have a lid where the room is
      vec3 flat3 = cross( dFdx( vPos ), dFdy( vPos ) ); if ( abs( flat3.y ) > 0.7 * length( flat3 ) && vPos.y > uRoom.z && vPos.y < uRoom.w - 0.25 && abs( vPos.x ) < 1.2 && vPos.z < uRoom.x ) discard;
      // cloth below the roof, plastic along the doors, light of the street from the side and of the instruments from ahead
      n = - n; float top = smoothstep( 0.4, 0.8, - n.y ); vec3 stuff = mix( vec3( 0.05, 0.052, 0.062 ), vec3( 0.105, 0.105, 0.115 ), top );
      float d = uRoom.x - vPos.z; vec3 light = vec3( 0.13, 0.125, 0.155 ) + glow * 0.3 + uNeon * 0.16 * exp( - ( vPos.y - uRoom.z ) * 2.5 ) + vec3( 0.1, 0.4, 0.65 ) * 0.35 / ( 0.4 + d * d * 2.0 );
      #ifdef HULL
      // the lamps are on in there
      light += vec3( 0.62, 0.47, 0.3 ) * ( 0.55 + 0.45 * n.y * n.y );
      #endif
      gl_FragColor = vec4( stuff * light * 1.6, 1.0 );`}
    }`,
});

/** One room with everything in it that moves. */
interface Cabin { root: Group; kind: number; seat: Mesh; back: Mesh; wheel: Mesh; skin: Mesh; panes: Mesh; /** turns around the hinge, and what is seen of the skin on it while it does */ door: Group; leaf: Mesh; /** the same on the right, in a mirror; null where nobody sits */ gate: Group | null; board: Board; /** the glass of the mirror under the roof */ glass: Mesh; used: boolean }
/** The instruments: speed, gear, how high it turns and what is left of the turbo. Drawn again only when one of the numbers is another. */
export class Board {
  private readonly c = Object.assign(document.createElement('canvas'), { width: 290, height: 100 }); private said = ''; readonly picture = new CanvasTexture(this.c);
  constructor() { this.picture.colorSpace = SRGBColorSpace; }
  /** `gear`: or, with `metres`, how high it flies */
  tell(speed: number, gear: number, revs: number, turn: number, metres = false) {
    const kmh = Math.round(Math.abs(speed) * 3.6), bars = Math.round(revs * 14), said = `${kmh}|${gear}|${bars}|${turn}`; if (said === this.said) return; this.said = said;
    const g = this.c.getContext('2d')!; g.fillStyle = '#03070d'; g.fillRect(0, 0, 290, 100); g.textAlign = 'center'; g.fillStyle = '#dff6ff'; g.font = '700 58px "Arial Narrow", Arial, sans-serif'; g.fillText(String(kmh), 145, 62); g.font = '600 17px Arial, sans-serif'; g.fillStyle = '#58c8f0'; g.fillText(tr('km/h'), 145, 86);
    g.font = `700 ${metres ? 26 : 34}px Arial, sans-serif`; g.fillStyle = '#ffcf4a'; g.fillText(metres ? reach(gear) : speed < -0.4 ? 'R' : String(Math.max(1, gear)), 245, 56);
    for (let i = 0; i < 14; i++) { g.fillStyle = i < bars ? (i > 10 ? '#ff3b52' : '#29d3ff') : '#12303e'; g.fillRect(18 + i * 5, 72 - i * 3.2, 3.5, 10 + i * 3.2); }
    for (const s of [-1, 1]) { g.fillStyle = turn === s ? '#46ff7a' : '#0e2417'; g.beginPath(); g.moveTo(145 + s * 84, 20); g.lineTo(145 + s * 66, 10); g.lineTo(145 + s * 66, 30); g.fill(); }
    this.picture.needsUpdate = true;
  }
  dispose() { this.picture.dispose(); }
}

/** The insides of the cars that somebody drives nearby. The figure sits in the middle of them: seat, wheel and pedals are where it is held. */
export class Cabins {
  readonly root = new Group();
  private readonly all: Cabin[] = []; private readonly stuff: MeshStandardMaterial; private readonly rooms = new Map<number, ReturnType<typeof room>>(); private readonly plane = new PlaneGeometry(1, 1);
  private readonly frame = place(box(GLASS.wide + 0.02, GLASS.high + 0.02, 0.022, 0.01), TRIM, [0, 0, 0]); private readonly rod = place(box(0.02, 1, 0.012, 0.004), TRIM, [0, 0, 0]); private readonly dull = new MeshBasicMaterial({ color: 0x0a0d16 });
  private skins: { inner: ShaderMaterial; panes: ShaderMaterial } | null = null;
  constructor(private readonly s: Shared, private readonly d: Disposer) {
    this.stuff = d.add(new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 })); d.add(this.plane); d.add(this.frame); d.add(this.rod); d.add(this.dull);
    // what is brighter than white shines by itself
    this.stuff.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = min( diffuseColor.rgb, vec3( 0.6 ) );').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += max( vec3( 0.0 ), vColor.rgb - 1.0 ) * 1.1 + vColor.rgb * step( 1.0, max( vColor.g, vColor.b ) ) * 0.35;'); };
  }
  /** The picture on the cars has come. */
  dress(body: Texture) { this.skins = { inner: this.d.add(skinLook(this.s, body, false)), panes: this.d.add(skinLook(this.s, body, true)) }; }
  private made(kind: number, shape: BufferGeometry): Cabin {
    const free = this.all.find((c) => !c.used && c.kind === kind); if (free) return free;
    const post = postOf(CARS[kind])!, r = this.rooms.get(kind) ?? room(kind, shape, post); if (!this.rooms.has(kind)) { this.rooms.set(kind, r); for (const g of [r.still, r.door, r.seat, r.back, r.wheel]) this.d.add(g); }
    const root = new Group(), mesh = (g: BufferGeometry) => { const m = new Mesh(g, this.stuff); root.add(m); return m; }, board = new Board(), [x, y, z, w, h, tilt] = r.screen;
    const inner = this.skins!.inner.clone(), panes = this.skins!.panes.clone(), leaf = this.skins!.inner.clone(), at = DOORS[kind]; for (const m of [inner, panes, leaf]) { const [front, back, floor, roof, half] = CABINS[kind]; m.uniforms.uRoom.value = new Vector4(front, back, floor, roof); m.uniforms.uBelt.value.set(Math.min(roof - 0.45, post.wheel[1] + 0.06) + 0.02, roof - 0.12, post.hip[2] - 0.16, post.wheel[2] + 0.3); m.uniforms.uSide.value = half * 0.55; m.uniforms.uDoor.value.set(at[0], at[1], at[2], at[3]); m.uniforms.uHalf.value = at[4]; m.uniforms.uAjar.value = new Vector2(m === leaf ? -1 : 0, 0); Object.assign(m.uniforms, { ...this.s.around, uGlow: this.s.uniforms.uGlow, uHaze: this.s.uniforms.uHaze, uBody: this.skins!.inner.uniforms.uBody }); this.d.add(m); }
    mesh(r.still); const cabin: Cabin = { root, kind, seat: mesh(r.seat), back: mesh(r.back), wheel: mesh(r.wheel), skin: new Mesh(shape, inner), panes: new Mesh(shape, panes), door: new Group(), leaf: new Mesh(shape, leaf), gate: null, board, glass: new Mesh(this.plane, this.dull), used: false };
    // the mirror: a frame, the glass before it and what it hangs from
    const { at: spot, turn, stem } = hangs(CABINS[kind][3], post.hip), hung = new Group(), rod = new Mesh(this.rod, this.stuff); rod.position.set(0, stem / 2, -0.014); rod.scale.y = stem; hung.position.set(...spot); hung.rotation.y = turn; hung.add(new Mesh(this.frame, this.stuff), rod, cabin.glass); cabin.glass.position.z = 0.0125; cabin.glass.scale.set(GLASS.wide, GLASS.high, 1); root.add(hung);
    const { door } = cabin; door.position.set(at[4] + 0.06, at[2] + (at[3] - at[2]) * 0.55, at[1]); for (const m of [new Mesh(r.door, this.stuff), cabin.leaf]) { m.position.copy(door.position).negate(); door.add(m); } root.add(door);
    // where nobody can sit the right side belongs to what stands still
    if (CABINS[kind][7]) { cabin.gate = door.clone(); const mirror = new Group(); mirror.scale.x = -1; mirror.add(cabin.gate); root.add(mirror); }
    const dial = new Mesh(this.plane, this.d.add(new MeshBasicMaterial({ map: board.picture, toneMapped: false }))); dial.position.set(x, y, z); dial.scale.set(w, h, 1); dial.rotation.set((-tilt * Math.PI) / 180, Math.PI, 0, 'YXZ');
    cabin.panes.renderOrder = 3; root.add(cabin.skin, cabin.panes, dial); root.matrixAutoUpdate = false; this.root.add(root); this.d.add(board); this.all.push(cabin); return cabin;
  }
  begin() { for (const c of this.all) c.used = false; }
  /** Shows the room of one of them; false when there is none, or none yet. */
  put(o: Driven, kind: number, shape: BufferGeometry | undefined, neon: ArrayLike<number>, at: number): boolean {
    const h = o.held; if (!h || !shape || !this.skins) return false;
    const c = this.made(kind, shape), { post } = h; c.used = true; frameOf(o, c.root.matrix); c.root.matrixWorldNeedsUpdate = true; const doors = [h.door, o.gate ?? 0], ajar = doors.map((d) => (d > 0.005 ? 1 : 0)); for (const [i, g] of [c.door, c.gate].entries()) if (g) { g.children[1].visible = !!ajar[i]; g.rotation.set(kind === WING ? doors[i] * OPENS : 0, kind === WING ? 0 : -doors[i] * OPENS, 0); } for (const m of [c.skin, c.panes, c.leaf]) { const { uniforms: u } = m.material as ShaderMaterial; u.uNeon.value.set(neon[at], neon[at + 1], neon[at + 2]); u.uWithin.value = o.within ? 1 : 0; if (m !== c.leaf) u.uAjar.value.set(ajar[0], ajar[1]); }
    c.seat.position.copy(h.sat.hip); c.back.position.copy(h.sat.hip); c.back.rotation.x = (-h.sat.back * Math.PI) / 180; c.wheel.position.set(post.wheel[0], post.wheel[1], post.wheel[2] - h.sat.pull); wheelTurn(post, h.wheel, c.wheel.quaternion);
    const { rear } = this.s, own = !!o.within && !!rear; /* a black board before the eyes helps nobody */ c.glass.parent!.visible = !!rear; c.glass.material = own ? rear.look : this.dull; if (own) rear.aim(c.root.matrix, DRIVES[o.kind].long + 0.6, CABINS[kind][3] - 0.25);
    c.board.tell(o.b?.speed ?? 0, o.gear ?? 1, o.revs ?? Math.min(1, Math.abs(o.b?.speed ?? 0) / 30), o.turn); return true;
  }
  end() { for (const c of this.all) c.root.visible = c.used; }
}
