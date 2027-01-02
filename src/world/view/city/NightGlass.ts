import { AdditiveBlending, type Group, Mesh, type Object3D, PlaneGeometry, RingGeometry, ShaderMaterial, SRGBColorSpace, type Texture, Vector3, Vector4 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { readSheet } from '@/game/engine/assets';
import { assetUrl } from '@/services/assetUrl';
import { CHANCELLERY } from '../../city/places';
import { CELLS, COLS, CORNER, EACH, ENTRY, hourIn, KIND, kindOf, ROWS, toWorld, windowIn, windowNow } from '../../guide/night';
import { Shape } from './LandmarksShape';
import { life } from './LifeField';
import { fog } from './LifeShape';
import { AROUND_GLSL, type Frame, type Shared, uStill } from './shared';

/** Metres from which the pictures of the rooms are fetched; until they are there it is only warm light. */
const NEAR = 420;
/** How deep what stands in the glass is in its wall; the round opening, as in chancellery(); and the ring of light around it. */
const IN = 0.7, OUT = 1.9, ROUND = { y: 20.4, r: 13.6 } as const, RING = { from: 13.7, to: 15.1 } as const;
/** The opening of the entrance. */
const HALL = { w: 4, h: 3.1 } as const;
/** As tools/night/rooms.py has seen them: metres of a room, and how far before its window the camera stood. What stands in it is on two cards, this deep in the room. */
const ROOM = { w: 4, h: 3.56, deep: 5, back: 6 } as const, CARDS = { mid: 2.2, near: 0.8 } as const, SILL = 0.22;

const dice = (n: number) => { const v = Math.sin(n * 91.7 + 3.1) * 4375.5; return v - Math.floor(v); }, n = (v: number) => v.toFixed(3);

/** Panes with rooms behind them that are as deep as real ones: what is seen in each goes by where one stands. `uRooms`: how bright it is, what it is (and a half if it is the other way round), the two moments it is between, and how far it is from one to the other. */
function roomLook(d: Disposer, s: Shared, many: number, cols: number, x: number, y: number, sill: number) {
  const { detail } = s.q, rooms = Array.from({ length: many }, () => new Vector4()), own = { uRooms: { value: rooms }, uWalls: { value: null as Texture | null }, uThings: { value: null as Texture | null }, uThere: { value: 0 }, uCorner: { value: new Vector3(x, y, sill) } };
  const look = d.add(new ShaderMaterial({
    uniforms: { ...own, ...(detail ? s.around : {}), ...fog() }, fog: true,
    vertexShader: /* glsl */`
      varying vec3 vP, vEye, vSpot; varying vec3 vOut;
      #include <fog_pars_vertex>
      void main() {
        vP = position; vEye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vOut = mat3( modelMatrix ) * vec3( 0.0, 0.0, 1.0 );
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec4 uRooms[ ${many} ]; uniform sampler2D uWalls, uThings; uniform float uThere; uniform vec3 uCorner; varying vec3 vP, vEye, vSpot, vOut;
      #include <fog_pars_fragment>
      ${detail ? AROUND_GLSL : ''}
      vec2 gradX, gradY;
      vec2 seen( vec3 p ) { return clamp( 0.5 + vec2( p.x / ${n(ROOM.w)}, p.y / ${n(ROOM.h)} - 0.5 ) * ${n(ROOM.back)} / ( ${n(ROOM.back)} + p.z ), 0.004, 0.996 ); }
      vec4 tile( sampler2D sheet, vec2 many, vec2 at, vec2 uv, float far ) { float k = ( 1.0 + far * 0.12 ) * ${n(ROOM.back)} / ( ${n(ROOM.back)} + far ); return textureGrad( sheet, vec2( at.x + uv.x, many.y - at.y - 1.0 + uv.y ) / many, gradX * k / many, gradY * k / many ); }
      void main() {
        vec2 at = ( vP.xy - uCorner.xy ) / ${n(EACH)}, cell = clamp( floor( at ), vec2( 0.0 ), vec2( ${n(cols - 1)}, ${n(many / cols - 1)} ) ), q = ( at - cell ) * ${n(EACH)}; gradX = dFdx( vP.xy ) / ${n(ROOM.w)}; gradY = dFdy( vP.xy ) / ${n(ROOM.w)};
        vec4 room = uRooms[ int( cell.y * ${n(cols)} + cell.x + 0.5 ) ]; float kind = floor( room.y ), flip = room.y - kind > 0.25 ? -1.0 : 1.0; vec3 to = normalize( vP - vEye );
        // where the look ends: at a wall, the floor or the ceiling
        vec3 p = vec3( ( q.x - ${n(EACH / 2)} ) * flip, clamp( q.y - uCorner.z, 0.0, ${n(ROOM.h)} ), 0.0 ), w = vec3( to.x * flip, to.y, max( - to.z, 0.03 ) ); w.xy += vec2( abs( w.x ) < 1e-4 ? 1e-4 : 0.0, abs( w.y ) < 1e-4 ? 1e-4 : 0.0 );
        vec3 t = ( vec3( w.x > 0.0 ? ${n(ROOM.w / 2)} : ${n(-ROOM.w / 2)}, w.y > 0.0 ? ${n(ROOM.h)} : 0.0, ${n(ROOM.deep)} ) - p ) / w; float way = min( t.x, min( t.y, t.z ) ), lit = room.x; vec3 end = p + w * way, c = vec3( 0.62, 0.42, 0.22 );
        if ( uThere > 0.0 ) {
          vec3 hall = tile( uWalls, vec2( 3.0 ), vec2( mod( kind, 3.0 ), floor( kind / 3.0 ) ), seen( end ), end.z ).rgb;
          if ( kind < ${n(KIND.hall - 0.5)} ) {
            float mid = ${n(CARDS.mid)} / w.z, near = ${n(CARDS.near)} / w.z, was = floor( room.z / 4.0 + 0.01 );
            if ( mid < way ) { vec2 uv = seen( p + w * mid ); vec4 card = tile( uThings, vec2( 8.0, 4.0 ), vec2( kind, room.z - was * 4.0 ), uv, ${n(CARDS.mid)} ); if ( room.w < 1.0 ) card = mix( tile( uThings, vec2( 8.0, 4.0 ), vec2( kind, was ), uv, ${n(CARDS.mid)} ), card, room.w ); hall = mix( hall, card.rgb, card.a ); }
            if ( near < way ) { vec4 card = tile( uThings, vec2( 8.0, 4.0 ), vec2( kind, 3.0 ), seen( p + w * near ), ${n(CARDS.near)} ); hall = mix( hall, card.rgb, card.a ); }
          }
          c = mix( c, hall, uThere );
        }
        // the lamps in it are brighter than any picture can be; without them there is only what comes in from the city
        float most = max( c.r, max( c.g, c.b ) ); c = mix( c * vec3( 0.012, 0.019, 0.040 ) + vec3( 0.0015, 0.0035, 0.008 ), c * vec3( 1.06, 0.96, 0.84 ) * ( 1.05 + 1.7 * smoothstep( 0.80, 1.0, most ) ), lit );
        float rim = pow( max( 0.0, 1.0 + to.z ), 2.5 ), glass = 0.045 + 0.75 * rim; c *= 1.0 - 0.6 * rim;
        ${detail ? 'vec4 city = cityIn( vSpot, reflect( normalize( vSpot - cameraPosition ), vOut ), 0.8 ); c += mix( vec3( 0.03, 0.05, 0.10 ), city.rgb, city.a ) * glass;' : 'c += vec3( 0.03, 0.05, 0.10 ) * glass;'}
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  })) as ShaderMaterial;
  return { look, rooms, own };
}

/** What holds the glass: dark steel, lit from the side by the rooms it stands between. */
function steelLook(d: Disposer, s: Shared, rooms: { value: Vector4[] }): ShaderMaterial {
  const { detail } = s.q; return d.add(new ShaderMaterial({
    uniforms: { uRooms: rooms, ...(detail ? s.around : {}), ...fog() }, fog: true, vertexShader: /* glsl */`
      varying vec3 vP, vN, vSpot, vOut;
      #include <fog_pars_vertex>
      void main() {
        vP = position; vN = normal; vOut = mat3( modelMatrix ) * normal; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec4 uRooms[ ${CELLS} ]; varying vec3 vP, vN, vSpot, vOut;
      #include <fog_pars_fragment>
      ${detail ? AROUND_GLSL : ''}
      void main() {
        vec2 cell = floor( ( vP.xy + vN.xy * 0.4 - vec2( ${n(CORNER.x)}, ${n(CORNER.y)} ) ) / ${n(EACH)} ); float inside = step( 0.5, abs( vN.x ) + abs( vN.y ) ), lit = all( greaterThanEqual( cell, vec2( 0.0 ) ) ) && cell.x < ${n(COLS)} && cell.y < ${n(ROWS)} ? uRooms[ int( cell.y * ${n(COLS)} + cell.x + 0.5 ) ].x : 0.0;
        vec3 to = normalize( vSpot - cameraPosition ), c = vec3( 0.020, 0.022, 0.029 ) + vec3( 0.55, 0.40, 0.24 ) * lit * inside * 0.42; float rim = 0.10 + 0.6 * pow( max( 0.0, 1.0 - abs( dot( to, normalize( vOut ) ) ) ), 4.0 );
        ${detail ? 'vec4 city = cityIn( vSpot, reflect( to, normalize( vOut ) ), 3.0 ); c += mix( vec3( 0.05, 0.07, 0.13 ), city.rgb, city.a ) * rim;' : 'c += vec3( 0.05, 0.07, 0.13 ) * rim;'}
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  })) as ShaderMaterial;
}
const steel = (fine: boolean) => { const s = new Shape(), { y, r } = ROUND; s.as('roof'); for (let v = -12; v <= 12; v += EACH) s.slab(r, 0.1, y + v - SILL, y + v + SILL, 0, IN + 0.1); for (let x = CORNER.x; x <= -CORNER.x; x += fine ? 2 : 4) s.slab((x - CORNER.x) % EACH ? 0.05 : 0.11, 0.08, y - r, y + r, x, IN + 0.1); return s.done(); };

/** The ring around the large window is a clock: a light that grows with every minute, and a hand for the hours. */
function ringLook(d: Disposer, clock: { value: Vector3 }, time: { value: number }): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { uClock: clock, uTime: time, uStill }, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`
      uniform vec3 uClock; uniform float uTime, uStill; varying vec2 vP;
      float band( float v, float half_ ) { float w = fwidth( v ) + 0.004; return 1.0 - smoothstep( half_ - w * 0.5, half_ + w, abs( v ) ); }
      void main() {
        const float TURN = 6.2831853; float r = length( vP ), a = fract( atan( vP.x, vP.y ) / TURN + 1.0 ), hour = fract( uClock.x / 12.0 ), part = fract( uClock.x ), edge = smoothstep( ${n(RING.from)}, ${n(RING.from + 0.1)}, r ) * ( 1.0 - smoothstep( ${n(RING.to - 0.1)}, ${n(RING.to)}, r ) );
        // twelve marks, the quarters longer
        float k = a * 12.0, each = ( fract( k + 0.5 ) - 0.5 ) / 12.0 * TURN * r, quarter = mod( floor( k + 0.5 ), 3.0 ) < 0.5 ? 1.0 : 0.0; vec3 c = vec3( 1.9, 1.05, 0.34 ) * band( each, mix( 0.07, 0.13, quarter ) ) * band( r - 14.22, mix( 0.16, 0.27, quarter ) );
        // the minutes that are over, and the one it is
        float gone = step( a, part ), head = part - a; head -= floor( head + 0.5 ); head *= TURN * r; c += vec3( 0.10, 0.62, 1.35 ) * band( r - 13.86, 0.05 ) * ( 0.30 + 0.95 * gone ) + vec3( 0.55, 1.5, 2.6 ) * band( r - 13.86, 0.09 ) * exp( - abs( head ) * 1.5 );
        float flow = pow( max( 0.0, 0.5 + 0.5 * cos( ( a - uTime * 0.03 * ( 1.0 - uStill ) ) * TURN * 3.0 ) ), 6.0 ); c += vec3( 0.08, 0.40, 0.95 ) * band( r - 14.82, 0.035 ) * ( 0.35 + 0.9 * flow );
        float hand = a - hour; hand -= floor( hand + 0.5 ); hand *= TURN * r; c += vec3( 3.0, 2.5, 1.9 ) * band( hand, 0.13 ) * band( r - 14.34, 0.5 ) + vec3( 1.1, 0.72, 0.34 ) * exp( - abs( hand ) * 1.5 ) * 0.5;
        gl_FragColor = vec4( c * edge * uClock.y * ( 1.5 + uClock.z ), 1.0 );
      }`,
  })) as ShaderMaterial;
}

/** The round front of the chancellery: offices behind glass, in which somebody is always negotiating, the hall behind its entrance, and the clock around all of it. In the film about the long night (cinema/night.ts) they do what that says. */
export class NightGlass {
  /** the paragraph of the film and the seconds of it, while it is shown */
  static film: { part: number; seconds: number } | null = null;
  private readonly d = new Disposer(); private readonly front; private readonly hall; private readonly clock = { value: new Vector3() }; private readonly time = { value: 0 }; private readonly meshes: Mesh[];
  private asked = false; private gone = false; private loaded = false; private on = 0;

  constructor(private readonly s: Shared, root: Group) {
    const { d } = this, { x, z, turn } = CHANCELLERY, w = COLS * EACH, h = ROWS * EACH; this.front = roomLook(d, s, CELLS, COLS, CORNER.x, CORNER.y, SILL); this.hall = roomLook(d, s, 1, 1, -HALL.w / 2, 0, 0); this.hall.rooms[0].set(0, KIND.hall, 0, 1);
    for (let i = 0; i < CELLS; i++) this.front.rooms[i].y = kindOf(i) + (dice(i) > 0.5 && kindOf(i) !== KIND.talks ? 0.5 : 0);
    const glass = new Mesh(d.add(new PlaneGeometry(w, h).translate(CORNER.x + w / 2, CORNER.y + h / 2, IN)), this.front.look), bars = new Mesh(d.add(steel(s.q.id !== 'LOW')), steelLook(d, s, this.front.own.uRooms)), ring = new Mesh(d.add(new RingGeometry(RING.from, RING.to, 160, 1)), ringLook(d, this.clock, this.time)), hall = new Mesh(d.add(new PlaneGeometry(HALL.w, HALL.h).translate(0, HALL.h / 2, 0)), this.hall.look);
    for (const m of [glass, ring, hall, bars]) { m.position.set(x, 0, z); m.rotation.y = turn; m.visible = false; root.add(m); } ring.translateY(ROUND.y); ring.translateZ(OUT + 0.04); ring.renderOrder = 2; const at = toWorld(0, ENTRY + 0.06); hall.position.set(at.x, 0, at.z); this.meshes = [glass, ring, hall, bars];
  }
  /** The front is there, with the ground before its entrance `y` metres high, or is gone again. */
  stand(y: number | null): void { for (const m of this.meshes) m.visible = y !== null; if (y !== null) this.meshes[2].position.y = y + 0.02; }

  private async fetch() {
    this.asked = true; const low = this.s.q.texture > 1024 ? '' : '-low';
    try {
      const sheets = await Promise.all(['walls', 'things'].map((name) => readSheet(assetUrl(`assets/night/${name}${low}.webp`)))); if (this.gone) { for (const t of sheets) t.dispose(); return; }
      for (const t of sheets) { t.colorSpace = SRGBColorSpace; t.anisotropy = Math.min(4, this.s.q.anisotropy); this.d.add(t); } await this.s.gr.upload(sheets); if (this.gone) return;
      for (const { own } of [this.front, this.hall]) { own.uWalls.value = sheets[0]; own.uThings.value = sheets[1]; } this.loaded = true;
    } catch (e) { console.error('Kanzleramt: Räume fehlen', e); }
  }

  update({ time, dt, x, z }: Frame): void {
    if (!this.meshes[0].visible) return; if (!this.asked && Math.hypot(x - CHANCELLERY.x, z - CHANCELLERY.z) < NEAR) void this.fetch();
    const { film } = NightGlass, { rooms, own } = this.front, power = Math.max(0, life.power(CHANCELLERY.x + 2, CHANCELLERY.z) * 1.9 - 0.9); this.on += (power - this.on) * Math.min(1, dt * 1.5); this.time.value = time;
    for (let i = 0; i < CELLS; i++) { const o = film ? windowIn(i, film.part, film.seconds) : windowNow(i, time), r = rooms[i]; r.x = o.lit * Math.min(1, Math.max(0, (this.on * 1.2 - dice(i + 90)) * 7)); r.z = o.was * 4 + o.is; r.w = o.mix; }
    this.hall.rooms[0].x = this.on; if (this.loaded && own.uThere.value < 1) this.hall.own.uThere.value = own.uThere.value = Math.min(1, own.uThere.value + dt / 1.2);
    const now = new Date(), { value: c } = this.clock; c.set(film ? hourIn(film.part, film.seconds) : now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600, this.on, film && film.part < 4 ? 0.5 : 0);
  }
  dispose(): void { this.gone = true; for (const m of this.meshes) (m as Object3D).removeFromParent(); this.d.dispose(); }
}
