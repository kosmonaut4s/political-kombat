import { AdditiveBlending, type BufferGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import { CAR, CARS, DECK, HALL, LONG, PILLARS, PLATFORM, railAt, STATIONS, TRACK, TRAINS, type Train, trainAt } from '../../city/hochbahn';
import { landmarkLook, weather } from './LandmarksLook';
import { type Look, Shape } from './LandmarksShape';
import { AROUND_GLSL, type Frame, type Layer, type Shared } from './shared';

type P3 = readonly [number, number, number];
/** Metres of line in one piece, so that only what is in the picture is drawn. */
const PIECE = 240;
/** Half the width of a car, the height of its floor, windows and roof above the rails. */
const WIDE = 1.2, SIDE: readonly (readonly [Look, number, number, number, number])[] = [['roof', 0.3, 0.55, 1.08, 1.18], ['gold', 0.55, 1.3, 1.18, WIDE], ['lamp', 1.3, 2.25, WIDE, 1.16], ['gold', 2.25, 2.7, 1.16, 1.05], ['roof', 2.7, 3.05, 1.05, 0.6]];
/** How strong each of them shines. */
const POWER: Readonly<Partial<Record<Look, number>>> = { gold: 0.13, lamp: 0.9 };

/** A box along the line from `a` to `b`, between two sides and two heights measured from the rails. */
function along(s: Shape, a: number, b: number, l: number, r: number, y0: number, y1: number, ends = false) {
  const p = (u: number, side: number, y: number): P3 => { const o = railAt(u, side); return [o.x, o.y + y, o.z]; };
  s.quad(p(b, l, y0), p(a, l, y0), p(a, l, y1), p(b, l, y1)).quad(p(a, r, y0), p(b, r, y0), p(b, r, y1), p(a, r, y1)).quad(p(a, l, y1), p(a, r, y1), p(b, r, y1), p(b, l, y1)).quad(p(b, l, y0), p(b, r, y0), p(a, r, y0), p(a, l, y0));
  if (ends) s.quad(p(a, l, y0), p(a, r, y0), p(a, r, y1), p(a, l, y1)).quad(p(b, r, y0), p(b, l, y0), p(b, l, y1), p(b, r, y1));
}
/** From one square across the line to another above it. */
function horn(s: Shape, u: number, [m0, w0, d0, y0]: readonly number[], [m1, w1, d1, y1]: readonly number[]) {
  const p = (du: number, side: number, y: number): P3 => { const o = railAt(u + du, side), c = railAt(u); return [o.x, c.y + y, o.z]; };
  const low = [p(-d0, m0 - w0, y0), p(-d0, m0 + w0, y0), p(d0, m0 + w0, y0), p(d0, m0 - w0, y0)], top = [p(-d1, m1 - w1, y1), p(-d1, m1 + w1, y1), p(d1, m1 + w1, y1), p(d1, m1 - w1, y1)];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; s.quad(low[i], low[j], top[j], top[i]); }
}

/** The pillars, the deck and its light between two places. */
function viaduct(from: number, to: number, fine: boolean): BufferGeometry {
  const s = new Shape(), step = fine ? 6 : 12;
  for (let a = from; a < to - 0.01; a += step) {
    const b = Math.min(to, a + step);
    s.as('stone', 0, 14, 0.5); along(s, a, b, -DECK, DECK, -0.9, -0.3); s.as('roof'); for (const k of [-1, 1]) along(s, a, b, k * DECK - 0.09, k * DECK + 0.09, -0.3, 0.5);
    // a girder below, which makes the deck look carried
    s.as('roof'); along(s, a, b, -1.5, 1.5, -1.25, -0.9);
    s.as('line', 0, 1, 1.5); for (const k of [-1, 1]) along(s, a, b, k * (DECK + 0.13) - 0.04, k * (DECK + 0.13) + 0.04, -0.62, -0.5);
    if (fine) { s.as('copper'); for (const t of [-TRACK, TRACK]) for (const k of [-0.72, 0.72]) along(s, a, b, t + k - 0.05, t + k + 0.05, -0.3, -0.16); }
  }
  for (const [u, side] of PILLARS) if (u >= from && u < to) {
    s.as('stone', 0, 9, 1.1); horn(s, u, [side, 0.5, 0.5, -16], [side, 0.42, 0.42, -4]);
    // two arms that hold the deck like a tray
    horn(s, u, [side, 0.42, 0.42, -4], [0, DECK - 0.5, 0.34, -1.2]);
    s.as('line', 0, 1, 1.1); for (const k of [-1, 1]) horn(s, u, [side, 0.03, k * 0.52, -13], [side, 0.03, k * 0.46, -4]);
  }
  return s.done();
}

/** Platforms, roof and light of a station in the open. */
function station(u: number, fine: boolean): BufferGeometry {
  const s = new Shape(), a = u - PLATFORM, b = u + PLATFORM, OUT = 6.4, step = fine ? 4.5 : 9, bows = fine ? 12 : 6;
  for (let p = a; p < b - 0.01; p += step) {
    for (const k of [-1, 1]) {
      const [l, r] = k > 0 ? [DECK - 0.35, OUT] : [-OUT, 0.35 - DECK];
      s.as('pale', 0, 12, 0.7); along(s, p, p + step, l, r, -0.5, 0.45, true); s.as('gold', 0, 1, 0.8); along(s, p, p + step, k * (DECK - 0.3) - 0.08, k * (DECK - 0.3) + 0.08, 0.45, 0.48);
      s.as('roof'); along(s, p, p + step, k * OUT - 0.06, k * OUT + 0.06, 0.45, 0.95); s.as('line', 0, 1, 1.4); along(s, p, p + step, k * (OUT + 0.08) - 0.03, k * (OUT + 0.08) + 0.03, 0.2, 0.32);
    }
  }
  // ribs like a tunnel, closed only at the top, so that the train is seen from the street
  const rib = (p: number, wide: number, thick: number, w0: number, w1: number) => { for (let i = 0; i < bows; i++) { const at = (n: number, r: number) => { const w = Math.PI * (w0 + ((w1 - w0) * n) / bows); return [-Math.cos(w) * r, 1.6 + Math.sin(w) * r * 0.72] as const; }, q = (d: number, n: number, r: number): P3 => { const [x, y] = at(n, r), o = railAt(p + d, x); return [o.x, o.y + y, o.z]; }, r0 = OUT - thick, r1 = OUT;
    s.quad(q(-wide, i, r0), q(-wide, i + 1, r0), q(wide, i + 1, r0), q(wide, i, r0)).quad(q(wide, i, r1), q(wide, i + 1, r1), q(-wide, i + 1, r1), q(-wide, i, r1)).quad(q(-wide, i, r1), q(-wide, i + 1, r1), q(-wide, i + 1, r0), q(-wide, i, r0)).quad(q(wide, i, r0), q(wide, i + 1, r0), q(wide, i + 1, r1), q(wide, i, r1)); } };
  for (let p = a; p <= b + 0.01; p += 6) { s.as('stone', 0, 14, 0.8); rib(p, 0.22, 0.4, 0, 1); s.as('line', 0, 1, 1.6); rib(p, 0.05, 0.44, 0, 1); }
  s.as('roof'); for (let p = a + 3; p < b; p += 6) { rib(p, 2.72, 0.12, 0.27, 0.46); rib(p, 2.72, 0.12, 0.54, 0.73); }
  s.as('lamp', 0, 1, 0.9); for (let p = a; p < b - 0.01; p += step) for (const k of [-1, 1]) along(s, p + 0.4, p + step - 0.4, k * 4.6 - 0.09, k * 4.6 + 0.09, 4.2, 4.3);
  return s.done();
}

/** The mouth of the hall, so that no train drives through a wall. */
function mouth(): BufferGeometry {
  const s = new Shape(), u = HALL; s.as('white', 9, 1, 0); along(s, u - 0.3, u + 0.1, -3, 3, -0.3, 3.7, true); s.as('stone', 0, 12, 0.9); along(s, u - 0.3, u + 0.7, -3.7, -3, -0.9, 4.3, true); along(s, u - 0.3, u + 0.7, 3, 3.7, -0.9, 4.3, true); along(s, u - 0.3, u + 0.7, -3.7, 3.7, 3.7, 4.4, true);
  s.as('line', 0, 1, 1.8); along(s, u + 0.7, u + 0.76, -3.05, -2.93, -0.3, 3.8, true); along(s, u + 0.7, u + 0.76, 2.93, 3.05, -0.3, 3.8, true); along(s, u + 0.7, u + 0.76, -3.05, 3.05, 3.68, 3.8, true);
  return s.done();
}

/** The posts in the street that carry the signs of the stations. */
function posts(): BufferGeometry {
  const s = new Shape(); for (const { door: { x, y, z } } of STATIONS) { s.as('roof').box(x - 0.09, y - 0.3, z - 0.09, x + 0.09, y + 3.5, z + 0.09); s.as('line', 0, 1, 1.5).box(x - 0.11, y + 0.4, z - 0.11, x + 0.11, y + 0.5, z + 0.11).box(x - 0.11, y + 2.3, z - 0.11, x + 0.11, y + 2.4, z + 0.11); s.as('roof').box(x - 0.95, y + 2.6, z - 0.05, x + 0.95, y + 3.5, z + 0.05); }
  return s.done();
}

/** The paint of the trains: doors, windows with people behind them, and a clear coat that mirrors the street. */
function trainLook(d: Disposer, s: Shared, map: ReturnType<typeof weather>) {
  const look = landmarkLook(d, s, map), place = look.onBeforeCompile;
  look.onBeforeCompile = (sh, gl) => {
    place(sh, gl); Object.assign(sh.uniforms, s.around);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${AROUND_GLSL}
      float hashOf( float n ) { return fract( sin( n * 12.9898 ) * 43758.5453 ); }
      void main() {`).replace('#include <opaque_fragment>', `{
        vec3 to = inverseTransformDirection( normalize( vViewPosition ), viewMatrix ), at = cameraPosition - to * length( vViewPosition ), n = inverseTransformDirection( normal, viewMatrix ), r = reflect( - to, n );
        float rim = pow( 1.0 - saturate( abs( dot( n, to ) ) ), 5.0 ), z = vAt.z, w = fwidth( z ) + 0.004, door = abs( abs( z ) - 3.1 ), side = step( 0.7, abs( vOut.x ) );
        float gap = side * ( 1.0 - smoothstep( 0.012, 0.012 + w, min( door, abs( door - 0.72 ) ) ) ) * min( 1.0, 0.03 / w );
        if ( vKind == 5 ) {
          // panes between dark posts, and behind them those who have been riding since the opening
          float cell = z / 1.44 + 0.5, k = floor( cell ), x = ( fract( cell ) - 0.5 ) * 1.44, y = vAt.y - 1.3, own = hashOf( k + 31.0 ), soft = 0.02 + w;
          float post = side * smoothstep( 0.64 - soft, 0.64, abs( x ) ), lie = x - ( own - 0.5 ) * 0.6, head = 1.0 - smoothstep( 0.1, 0.1 + soft, length( vec2( lie, y - 0.47 ) * vec2( 1.0, 0.85 ) ) ), body = ( 1.0 - smoothstep( 0.2, 0.2 + soft, abs( lie ) ) ) * ( 1.0 - smoothstep( 0.35, 0.39, y ) );
          outgoingLight *= ( 0.45 + 0.7 * smoothstep( 0.0, 0.95, y ) ) * ( 1.0 - 0.9 * side * step( 0.35, own ) * max( head, body ) ); outgoingLight = mix( outgoingLight, vec3( 0.012, 0.013, 0.018 ), max( post, gap ) );
        } else outgoingLight *= 1.0 - 0.85 * gap;
        if ( vKind != 6 && vKind != 8 ) outgoingLight += ( cityIn( at, r, 0.8 ).rgb * ( ( vKind == 5 ? 0.12 : 0.16 ) + 0.84 * rim ) + ( vKind == 7 ? cityIn( at, r, 3.6 ).rgb * vec3( 0.75, 0.42, 0.06 ) : vec3( 0.0 ) ) ) * ( 1.0 - gap );
      }
      #include <opaque_fragment>`);
  };
  look.customProgramCacheKey = () => 'hochbahn';
  return look;
}

/** One car, its floor above the rails, along z. */
function car(): BufferGeometry {
  const s = new Shape(), l = CAR / 2 - 0.25, end = l - 0.35, nose = (y: number) => end + 0.35 * Math.max(0, 1 - ((y - 1) / 2.05) ** 2);
  for (const [look, y0, y1, w0, w1] of SIDE) {
    s.as(look, 0, 6, POWER[look] ?? 0);
    s.quad([w0, y0, end], [w0, y0, -end], [w1, y1, -end], [w1, y1, end]).quad([-w0, y0, -end], [-w0, y0, end], [-w1, y1, end], [-w1, y1, -end]);
    // a rounded nose at both ends, closed at the corners
    for (const k of [-1, 1]) {
      const a = k * w0, b = k * w1, za = k * nose(y0), zb = k * nose(y1), e = k * end;
      s.quad([-a * 0.8, y0, za], [a * 0.8, y0, za], [b * 0.8, y1, zb], [-b * 0.8, y1, zb]).quad([a * 0.8, y0, za], [a, y0, e], [b, y1, e], [b * 0.8, y1, zb]).quad([-a, y0, e], [-a * 0.8, y0, za], [-b * 0.8, y1, zb], [-b, y1, e]);
    }
  }
  s.as('roof').quad([-0.6, 3.05, end], [0.6, 3.05, end], [0.6, 3.05, -end], [-0.6, 3.05, -end]).box(-0.9, -0.1, -end + 1, 0.9, 0.3, end - 1);
  // neon along the sides, lamps at both ends
  s.as('line', 0, 1, 1.3); for (const k of [-1, 1]) s.box(k * 1.21 - 0.02, 1.2, -end, k * 1.21 + 0.02, 1.27, end);
  s.as('white', 0, 1, 1.6); for (const k of [-1, 1]) for (const x of [-0.75, 0.75]) s.box(x - 0.16, 0.8, k * (l - 0.02) - 0.05, x + 0.16, 0.98, k * (l - 0.02) + 0.05);
  return s.done();
}

/** The elevated railway of Kreuzberg with its stations and its trains (see src/world/city/hochbahn.ts). */
export class Hochbahn implements Layer {
  private readonly d = new Disposer(); private readonly root = new Group(); private readonly still = new Group(); private made = new Disposer(); private fine: boolean | null = null;
  private readonly look; private readonly train; private readonly cars: InstancedMesh; private readonly m = new Matrix4(); private readonly one: Train = { u: 0, speed: 0, dir: 1, at: -1 };
  constructor(s: Shared) {
    const { d, root } = this; const worn = weather(d); this.look = landmarkLook(d, s, worn); this.train = trainLook(d, s, worn); root.userData.layer = true;
    this.cars = new InstancedMesh(d.add(car()), this.train, TRAINS * CARS); this.cars.instanceMatrix.setUsage(DynamicDrawUsage); this.cars.frustumCulled = false;
    root.add(this.still, this.cars); s.world.add(root);
    for (const { name, u } of STATIONS.slice(1)) {
      const map = canvasTexture(d, 1024, 128, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 84px "Barlow Condensed", Arial, sans-serif'; c.fillStyle = '#ffd36a'; c.fillText(`U0 · ${name}`, w / 2, h / 2 + 4, w - 40); });
      const paint = d.add(new MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: AdditiveBlending })), g = d.add(new PlaneGeometry(13, 1.62));
      for (const k of [-1, 1]) { const o = railAt(u, k * 6.62), sign = new Mesh(g, paint); sign.position.set(o.x, o.y + 2.1, o.z); sign.rotation.y = o.yaw - (k * Math.PI) / 2; root.add(sign); }
    }
    // one picture for every sign in the street, seen from both sides
    const map = canvasTexture(d, 512, 240, (c, w, h) => { c.fillStyle = '#05060c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd36a'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffd36a'; c.font = '700 104px "Barlow Condensed", Arial, sans-serif'; c.fillText('HOCHBAHN', w / 2, 92, w - 50); c.fillStyle = '#5ff0ff'; c.font = '600 60px "Barlow Condensed", Arial, sans-serif'; c.fillText('▲  U0  ▲', w / 2, 180); });
    const paint = d.add(new MeshBasicMaterial({ map })), g = d.add(new PlaneGeometry(1.86, 0.87));
    for (const { door } of STATIONS) for (const k of [0, 1]) { const sign = new Mesh(g, paint); sign.position.set(door.x, door.y + 3.05, door.z + (k ? -0.06 : 0.06)); sign.rotation.y = k * Math.PI; root.add(sign); }
    this.quality(s);
  }
  quality(s: Shared) {
    const fine = s.q.id !== 'LOW'; if (fine === this.fine) return; this.fine = fine; for (const l of [this.look, this.train]) { l.defines = { STANDARD: '', ...(fine && { FINE: '' }) }; l.needsUpdate = true; }
    this.made.dispose(); this.made = new Disposer(); this.still.clear(); const put = (g: BufferGeometry) => this.still.add(new Mesh(this.made.add(g), this.look));
    for (let a = HALL; a < LONG; a += PIECE) put(viaduct(a, Math.min(LONG, a + PIECE), fine));
    for (const { u } of STATIONS.slice(1)) put(station(u, fine)); put(mouth()); put(posts());
  }
  update({ time }: Frame) {
    const { cars, m, one } = this; let n = 0;
    for (let k = 0; k < TRAINS; k++) {
      trainAt(time, k, one);
      for (let i = 0; i < CARS; i++) { const u = one.u + (i - (CARS - 1) / 2) * CAR, o = railAt(u, one.dir * TRACK); if (u < HALL - CAR) continue; m.makeRotationY(o.yaw).setPosition(o.x, o.y, o.z); cars.setMatrixAt(n++, m); }
    }
    cars.count = n; cars.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.root.removeFromParent(); this.made.dispose(); this.cars.dispose(); this.d.dispose(); }
}
