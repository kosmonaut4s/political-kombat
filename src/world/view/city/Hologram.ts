import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DataArrayTexture, Euler, LinearFilter, Matrix3, Matrix4, Mesh, NearestFilter, type PerspectiveCamera, Points, RGBAFormat, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { Rng } from '@/utils/random';
import type { Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { assetUrl } from '@/services/assetUrl';
import { BUILD, CITIES, clockText, CLOCK_Y, GLOBE, HOME, type Moment, ON_BAND, SIGHTS, sun } from '../../city/worldClock';
import { CLOCK } from '../../city/life';
import { type Shared, uStill } from './shared';

const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
/** A picture of 128 x 128 points for the earth, one for each sight, and two for words; so many points of it are drawn. */
const SIDE = 128, ALL = SIDE * SIDE, WORDS = SIGHTS.length + 1, SHOWN = { HIGH: ALL, MEDIUM: 12000, LOW: 7000 } as const;
/** What a picture of points is: the earth, something that stands and turns, words that face whoever looks, or the core out of which all of it comes. */
const EARTH = 0, STANDS = 1, FACES = 2, CORE = 3;
/** The band with the cities: so many fields side by side in four rows, and so many of them around the earth at a time. */
const ROW = 6, ROWS = ON_BAND / ROW, AROUND = 6, CELL = { w: 341, h: 64 };
/** Seconds after the winding-up in which the earth rises, and seconds that a city stays which somebody has asked for. */
export const RISES = [3.2, 11] as const, ASKED = 10;
/** The two colours of each show. */
const HUES = [[1.5, 0.75, 0.2, 0.2, 0.85, 1.5], [1.5, 0.95, 0.25, 1.4, 0.2, 0.75], [0.25, 1.3, 0.75, 1.5, 0.6, 0.15], [0.2, 0.9, 1.6, 1.5, 0.2, 0.9], [1.0, 0.35, 1.6, 0.2, 1.1, 1.5]] as const, FEAST = [1.8, 1.15, 0.3, 1.6, 0.25, 0.8] as const, SKY = [0.16, 0.62, 0.95] as const;

const at = (lat: number, lon: number) => { const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180; return new Vector3(Math.cos(a) * Math.cos(b), Math.sin(a), -Math.cos(a) * Math.sin(b)); };
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const GHOST_GLSL = /* glsl */`
uniform float uTime, uStill, uGain, uTorn; uniform vec3 uHueA, uHueB, uSun; uniform mat3 uGlobe;
/** While nobody has wound the clock up, whole strips of the light jump to the side. */
float tear( float y ) { float n = floor( y * 1.7 + floor( uTime * 13.0 ) * 7.3 ); return uTorn * ( step( 0.7, fract( sin( n * 12.9898 ) * 43758.547 ) ) * ( fract( sin( n * 78.233 ) * 9871.13 ) - 0.5 ) * 5.0 ); }`;

/**
 * The light above the clock: thousands of points that are the earth as it is at this moment, with day, night and the lamps of its cities, and that fly apart in the great show and become something else.
 * Whoever looks up sees the earth from the side and not from below: it leans towards each of them, which only light can do.
 */
export class Hologram {
  private readonly cloud: Points; private readonly shell: Mesh; private readonly ways: Points; private readonly band: Mesh; readonly all: (Mesh | Points)[];
  private readonly data = new Uint8Array(ALL * 4 * (WORDS + 2)); private readonly pictures = new DataArrayTexture(this.data, SIDE, SIDE, WORDS + 2);
  private readonly text = document.createElement('canvas'); private readonly pen: CanvasRenderingContext2D; private readonly letters: CanvasTexture; private written = ''; private readonly stands: [string, string] = ['', '']; /** how much room each picture takes from the front: the points of a narrow one lie on top of each other and have to be darker */ private readonly wide = new Array<number>(WORDS + 2).fill(1);
  private readonly u; private spin = 0; private lean = 0; private coming?: Promise<void>; private ready = false; /** all pictures still have to go to the graphics card: whoever names a single one now would be the only one to get there */ private whole = true;
  /** the city that this player has asked for, and until when it stays */
  private asked: { i: number; till: number } | null = null; private turn = -1;

  constructor(d: Disposer, s: Shared, own: Record<string, { value: unknown }>) {
    const { uTime } = s.uniforms, { pictures: p, text } = this, additive = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const;
    p.format = RGBAFormat; p.magFilter = p.minFilter = NearestFilter; p.needsUpdate = true; p.onUpdate = () => { this.whole = false; }; d.add(p);
    text.width = ROW * CELL.w; text.height = ROWS * CELL.h; this.pen = text.getContext('2d')!; this.letters = d.add(new CanvasTexture(text)); this.letters.magFilter = LinearFilter; this.letters.anisotropy = 4;
    this.u = { uTime, uStill, uGain: { value: 0 }, uTorn: { value: 0 }, uSun: { value: new Vector3(1, 0, 0) }, uGlobe: { value: new Matrix3() }, uStand: { value: new Matrix3() }, uFace: { value: new Matrix3() }, uPoints: { value: p }, uFrom: { value: 0 }, uTo: { value: 0 }, uAs: { value: EARTH }, uBe: { value: EARTH }, uMix: { value: 0 }, uWide: { value: 1 }, uBlow: { value: 0 }, uPx: { value: 1000 }, uSize: { value: 0.07 },
      uEarth: { value: 1 }, uCity: { value: new Vector3(0, 1, 0) }, uAsk: own.uAsk, uText: { value: this.letters }, uRoll: { value: 0 }, uSeam: { value: 0 }, uBand: { value: 1 }, uHueA: own.uHueA, uHueB: own.uHueB, uSpin: own.uSpin };
    const rng = new Rng(1969), foot = new Matrix4().makeTranslation(CLOCK.x, CLOCK_Y + GLOBE.y, CLOCK.z), put = <T extends Mesh | Points>(o: T, order: number): T => { o.matrixAutoUpdate = false; o.matrix.copy(foot); o.frustumCulled = false; o.visible = false; o.renderOrder = order; s.world.add(o); return o; };
    // each point knows three numbers of its own; where it is stands in the pictures
    const dots = d.add(new BufferGeometry()), own3 = new Float32Array(ALL * 3); for (let i = 0; i < own3.length; i++) own3[i] = rng.next(); dots.setAttribute('position', new BufferAttribute(own3, 3));
    this.cloud = put(new Points(dots, d.add(new ShaderMaterial({ ...additive, uniforms: this.u, vertexShader: CLOUD_VERTEX, fragmentShader: DOT_FRAGMENT }))), 14);
    this.shell = put(new Mesh(d.add(new SphereGeometry(GLOBE.r * 0.985, 56, 36)), d.add(new ShaderMaterial({ ...additive, uniforms: this.u, vertexShader: SHELL_VERTEX, fragmentShader: SHELL_FRAGMENT }))), 13);
    this.ways = put(new Points(d.add(this.arcs(rng)), d.add(new ShaderMaterial({ ...additive, uniforms: this.u, vertexShader: WAYS_VERTEX, fragmentShader: DOT_FRAGMENT }))), 15);
    this.band = put(new Mesh(d.add(new CylinderGeometry(1, 1, 1, 96, 1, true)), d.add(new ShaderMaterial({ ...additive, side: 2, uniforms: this.u, vertexShader: BAND_VERTEX, fragmentShader: BAND_FRAGMENT }))), 16);
    this.all = [this.cloud, this.shell, this.ways, this.band];
  }

  /** Bows between the cities, a light over Berlin, and a needle with rings for a city that somebody asks for: `aWay` is which of them, how far along it, a number of its own, and what it is. */
  private arcs(rng: Rng): BufferGeometry {
    const from: number[] = [], to: number[] = [], way: number[] = [], berlin = CITIES.findIndex(([n]) => n === 'BERLIN'), pairs = CITIES.flatMap((_, i) => [[berlin, i], [i, (i * 7 + 5) % CITIES.length]]).filter(([a, b]) => a !== b).slice(0, 38), put = (a: Vector3, b: Vector3, n: number, kind: number) => { const own = rng.next(); for (let k = 0; k < n; k++) { from.push(a.x, a.y, a.z); to.push(b.x, b.y, b.z); way.push((k + 0.5) / n, own, kind); } };
    for (const [a, b] of pairs) put(at(CITIES[a][1], CITIES[a][2]), at(CITIES[b][1], CITIES[b][2]), 46, 0); const home = at(CITIES[berlin][1], CITIES[berlin][2]); put(home, home, 90, 1); put(home, home, 70, 2); put(home, home, 150, 3);
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(from), 3)); g.setAttribute('aTo', new BufferAttribute(new Float32Array(to), 3)); g.setAttribute('aWay', new BufferAttribute(new Float32Array(way), 3)); return g;
  }

  load(): Promise<void> {
    return this.coming ??= (async () => { const got = await fetch(assetUrl('assets/worldclock/figures.bin')); if (!got.ok) throw new Error(`figures.bin: ${got.status}`); const a = new Uint8Array(await got.arrayBuffer()); if (a.length !== ALL * 4 * WORDS) throw new Error('figures.bin hat eine falsche Länge.'); this.data.set(a); for (let n = 1; n < WORDS; n++) { const seen = new Set<number>(); for (let i = n * ALL * 4; i < (n + 1) * ALL * 4; i += 4) seen.add((a[i] >> 2) * 64 + (a[i + 1] >> 2)); this.wide[n] = Math.max(0.3, Math.min(1, seen.size / 1100)); } this.whole = true; this.pictures.clearLayerUpdates(); this.pictures.needsUpdate = true; this.ready = true; })();
  }
  quality(s: Shared) { const n = SHOWN[s.q.id as keyof typeof SHOWN] ?? ALL; this.cloud.geometry.setDrawRange(0, n); this.u.uSize.value = 0.052 * Math.sqrt(ALL / n); }

  /** The next city from Berlin eastwards, for this player only. */
  ask(now: number): { name: string; time: string } {
    if (!this.asked || this.asked.till < now) this.turn = this.turn < 0 ? 1 : this.turn; this.turn = (this.turn + 1) % ON_BAND; this.asked = { i: this.turn, till: now + ASKED }; const [name, , , zone] = CITIES[this.turn]; return { name: tr(name), time: clockText(now, zone) };
  }
  get field(): number { return this.asked ? this.asked.i : -1; }

  /** Makes points out of words: what a canvas shows of them, a little thick. */
  private word(slot: 0 | 1, text: string): number {
    const layer = WORDS + slot; if (this.stands[slot] === text) return layer; this.stands[slot] = text;
    const w = 220, h = 120, c = document.createElement('canvas'); c.width = w; c.height = h; const p = c.getContext('2d', { willReadFrequently: true })!; let high = 112; p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillStyle = '#fff'; p.font = `800 ${high}px ${FONT}`; const wide = p.measureText(text).width; if (wide > w - 8) { high *= (w - 8) / wide; p.font = `800 ${high}px ${FONT}`; } p.fillText(text, w / 2, h / 2 + high * 0.05);
    const px = p.getImageData(0, 0, w, h).data, spots: number[] = [], lit = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && px[(y * w + x) * 4 + 3] > 110; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lit(x, y)) { const edge = !lit(x - 1, y) || !lit(x + 1, y) || !lit(x, y - 1) || !lit(x, y + 1); spots.push(y * w + x); if (edge) for (let k = 0; k < 5; k++) spots.push(-(y * w + x) - 1); }
    const rng = new Rng(7), from = layer * ALL * 4; if (!spots.length) return layer;
    for (let i = 0; i < ALL; i++) { const s = spots[Math.floor(rng.next() * spots.length)], edge = s < 0, k = edge ? -s - 1 : s, o = from + i * 4; this.data[o] = Math.round(127.5 + (((k % w) + rng.next() - w / 2) / w) * 250); this.data[o + 1] = Math.round(127.5 - ((Math.floor(k / w) + rng.next() - h / 2) / w) * 250); this.data[o + 2] = Math.round(127.5 + (rng.next() - 0.5) * (edge ? 26 : 18)); this.data[o + 3] = edge ? 255 : 110; }
    if (!this.whole) this.pictures.addLayerUpdate(layer); this.pictures.needsUpdate = true; return layer;
  }

  /** The band shows the cities with their times, or what somebody wants to know right now. */
  private write(now: number, m: Moment, broken: boolean) {
    const ask = this.asked, minute = Math.floor(now / 60), [city, , , zone] = CITIES.find(([n]) => n === m.city)!, show = m.stage !== 'earth', key = broken ? 'x' : ask ? `${ask.i} ${minute}` : show ? `${m.city} ${m.stage === 'gather' || m.stage === 'count'} ${minute}` : `${minute}`; if (key === this.written) return; this.written = key;
    const { pen: p } = this, cell = (i: number, a: string, b: string, hue: string) => {
      const x = (i % ROW) * CELL.w, y = Math.floor(i / ROW) * CELL.h + CELL.h / 2 + 3, room = CELL.w - 34; p.font = `800 46px ${FONT}`; p.textBaseline = 'middle'; p.textAlign = 'left'; const wb = b ? p.measureText(b).width : 0, wa = Math.min(p.measureText(a).width, room - wb - (b ? 14 : 0)), from = x + (CELL.w - wa - wb - (b ? 14 : 0)) / 2;
      p.fillStyle = hue; p.fillText(a, from, y, wa + 0.5); p.fillStyle = '#ffffff'; if (b) p.fillText(b, from + wa + 14, y); p.fillStyle = 'rgba(90,200,255,.55)'; p.fillRect(x + 1, y - 13, 3, 22);
    };
    p.fillStyle = '#000'; p.fillRect(0, 0, this.text.width, this.text.height);
    for (let i = 0; i < ON_BAND; i++) {
      const [name, , , of] = CITIES[ask ? ask.i : i], time = clockText(now, of), odd = i % 2 === 1;
      if (broken) cell(i, tr(odd ? 'KEINE ZEIT' : 'UHRWERK STEHT'), '', '#ff5a78');
      else if (ask) cell(i, tr(name), time, '#ffc36a');
      else if (show && (m.stage === 'gather' || m.stage === 'count')) cell(i, tr(odd ? 'GLEICH' : m.year ? 'NEUJAHR' : city), odd ? '' : m.year ? tr(city) : clockText(now, zone), '#ff9ad8');
      else if (show) cell(i, odd ? tr(m.year ? 'FROHES NEUES JAHR' : m.sight >= 0 ? SIGHTS[m.sight][1] : 'MITTERNACHT') : tr(city), odd ? '' : clockText(now, zone), odd ? '#ffd98a' : '#8fe8ff');
      else cell(i, tr(name), time, name === 'BERLIN' ? '#ffc36a' : '#8fe8ff');
    }
    this.letters.needsUpdate = true;
  }

  /** `woke`: seconds since the clock has been wound up, 0 while it has not; `flick`: how much of the light gets through then. `out`: how strong the show is and the light that falls down from here. */
  update({ now, m, dt, woke, flick, lens, high, near }: { now: number; m: Moment; dt: number; woke: number; flick: number; lens: PerspectiveCamera; high: number; near: boolean }, out: { show: number; hueA: Vector3; hueB: Vector3; beam: Vector3; spin: number }) {
    const { u } = this, still = !!uStill.value, on = near && this.ready && (woke > RISES[0] || flick > 0), broken = woke <= 0; if (this.asked && this.asked.till < now) this.asked = null;
    this.all.forEach((o) => { o.visible = on; }); const hues = m.year ? FEAST : HUES[((Math.floor((now + 13) / 300) % HUES.length) + HUES.length) % HUES.length]; out.hueA.set(hues[0], hues[1], hues[2]); out.hueB.set(hues[3], hues[4], hues[5]); out.show = 0; if (!on) { out.beam.setScalar(0); return; }
    // what it is, and what it is becoming
    const sight = (): [number, number] => (m.sight >= 0 ? [m.sight + 1, STANDS] : [this.word(0, tr(m.words)), FACES]), digit = (n: number): [number, number] => [this.word((n % 2) as 0 | 1, String(n)), FACES]; let a: [number, number] = [0, EARTH], b = a, mix = 0, blow = 0, earth = 1, gain = 1;
    const rising = woke < RISES[1]; if (rising && !broken) { a = [0, CORE]; mix = (woke - RISES[0]) / (RISES[1] - RISES[0]); earth = ease(0.55, 1, mix); gain = ease(0, 0.08, mix); }
    else if (!broken && !this.asked) {
      if (m.stage === 'gather') { b = [0, CORE]; mix = m.t / 3; earth = 1 - ease(0, 0.7, mix); }
      else if (m.stage === 'count') { b = digit(m.digit); a = m.digit === 10 ? [0, CORE] : digit(m.digit + 1); mix = Math.min(1, (m.t % 1) / 0.42); earth = 0; gain = 1.25 + 0.5 * Math.exp(-(m.t % 1) * 5); out.show = 0.25 + 0.05 * m.t; }
      else if (m.stage === 'burst') { a = digit(1); b = sight(); mix = m.t / BUILD; blow = Math.exp(-m.t * 0.55) * (1 - Math.exp(-m.t * 5)) * 13; earth = 0; gain = 1.2 + 1.6 * Math.exp(-m.t * 2.2); out.show = 1 + Math.exp(-m.t * 1.5); }
      else if (m.stage === 'sight') { a = b = sight(); earth = 0; gain = 1.2; out.show = 1 - 0.35 * ease(4, 12, m.t); }
      else if (m.stage === 'home') { a = sight(); mix = m.t / HOME; earth = ease(0.5, 1, mix); gain = 1.2 - 0.2 * ease(0, 1, mix); out.show = 0.65 * (1 - ease(0, 0.8, mix)); }
    }
    if (still) { gain *= Math.abs(2 * Math.min(1, mix) - 1); if (a !== b) mix = mix < 0.5 ? 0 : 1; blow = 0; out.show *= 0.5; }
    u.uFrom.value = a[0]; u.uAs.value = a[1]; u.uTo.value = b[0]; u.uBe.value = b[1]; u.uWide.value = this.wide[a[1] === STANDS ? a[0] : b[0]]; u.uMix.value = Math.max(0, Math.min(1, mix)); u.uBlow.value = blow; u.uEarth.value = earth; u.uTorn.value = broken ? 1 : 0; u.uGain.value = gain * (broken ? flick * 0.8 : 1);
    // the earth turns once in three minutes, eastwards; for whoever asks for a city it turns that one to the front
    const away = Math.atan2(lens.position.z - CLOCK.z, lens.position.x - CLOCK.x), far = Math.hypot(lens.position.x - CLOCK.x, lens.position.z - CLOCK.z), up = Math.atan2(GLOBE.y + CLOCK_Y - lens.position.y, far), pace = (now % 180) / 180 * Math.PI * 2; let goal = pace, tilt = up + 0.3;
    if (this.asked) { const [, lat, lon] = CITIES[this.asked.i]; goal = -(lon * Math.PI) / 180 - away; tilt = up + (lat * Math.PI) / 180 * 0.8; (u.uCity.value as Vector3).copy(at(lat, lon)); }
    const turn = ((goal - this.spin + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; this.spin += this.asked || Math.abs(turn) > 0.05 ? turn * Math.min(1, dt * 2.6) : turn; this.lean += (tilt - this.lean) * Math.min(1, dt * 3); out.spin = this.spin;
    // everything leans towards the camera: around the line that lies across its view
    const side = new Vector3(Math.sin(away), 0, -Math.cos(away)), over = (k: number) => new Matrix4().makeRotationAxis(side, k), body = new Matrix4(); u.uGlobe.value.setFromMatrix4(body.multiplyMatrices(over(this.lean), new Matrix4().makeRotationY(this.spin))); u.uStand.value.setFromMatrix4(body.multiplyMatrices(over(up * 0.8), new Matrix4().makeRotationY(Math.PI / 2 - away + (still ? 0.4 : 0.75 * Math.sin((now % 3600) * 0.21)))));
    u.uFace.value.setFromMatrix4(body.makeRotationFromEuler(new Euler(up, Math.PI / 2 - away, 0, 'YXZ')));
    const [lat, lon] = sun(now); (u.uSun.value as Vector3).copy(at((lat * 180) / Math.PI, (lon * 180) / Math.PI)); u.uPx.value = (lens.projectionMatrix.elements[5] * high) / 2; u.uRoll.value = (now / (still ? 20 : 6)) % ON_BAND;
    // where the text has its end stays behind the earth, on whatever side somebody walks around it; four rounds are all of it
    const behind = (Math.PI / 2 - away) / (Math.PI * 2) + 0.5, round = (((behind - u.uSeam.value + 0.5) % 1) + 1) % 1 - 0.5; u.uSeam.value = (((u.uSeam.value + round) % (ON_BAND / AROUND)) + ON_BAND / AROUND) % (ON_BAND / AROUND); u.uBand.value += ((earth < 0.5 && !broken ? 1 : 0) - u.uBand.value) * Math.min(1, dt * 1.5);
    this.write(now, m, broken); const k = broken ? flick * 0.6 : ease(RISES[0] - 1, RISES[0] + 2, woke), c = earth; out.beam.set(SKY[0] * c + (1 - c) * (hues[0] + hues[3]) * 0.4, SKY[1] * c + (1 - c) * (hues[1] + hues[4]) * 0.4, SKY[2] * c + (1 - c) * (hues[2] + hues[5]) * 0.4).multiplyScalar(k * (0.85 + 0.15 * gain));
  }
}

const R = GLOBE.r.toFixed(2), DOT_FRAGMENT = 'varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot( p, p ), a = max( 0.0, 1.0 - r ); gl_FragColor = vec4( vC * a * a * 1.35, 1.0 ); }';
const CLOUD_VERTEX = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uPoints; uniform float uFrom, uTo, uAs, uBe, uMix, uWide, uBlow, uPx, uSize; uniform mat3 uStand, uFace; varying vec3 vC; ${GHOST_GLSL}
/** Where the point is in this picture, and its colour there. */
vec3 place( float layer, float as, out vec3 hue ) {
  vec4 t = texelFetch( uPoints, ivec3( gl_VertexID & ${SIDE - 1}, gl_VertexID >> 7, int( layer + 0.5 ) ), 0 ); vec3 p = ( t.xyz - 0.5 ) * 2.5;
  if ( as < 0.5 ) {
    p = normalize( p ); float day = smoothstep( -0.12, 0.22, dot( p, uSun ) ), town = t.a * t.a; vec3 o = uGlobe * p; vec3 v = normalize( ( viewMatrix * modelMatrix * vec4( o * ${R}, 1.0 ) ).xyz ), n = mat3( viewMatrix ) * mat3( modelMatrix ) * o; float front = 1.0 - smoothstep( -0.18, 0.12, dot( v, n ) );
    hue = mix( vec3( 0.05, 0.2, 0.5 ) + vec3( 2.6, 1.35, 0.42 ) * town * ( 0.8 + 0.2 * sin( uTime * 3.0 + position.x * 40.0 ) ), vec3( 0.14, 0.82, 1.1 ) + vec3( 0.5, 0.35, 0.15 ) * position.y * position.y, day ) * mix( 0.13, 1.0, front ); return o * ${R};
  }
  if ( as < 1.5 ) { hue = mix( uHueA, uHueB, smoothstep( -0.8, 0.8, p.y + 0.25 * sin( uTime * 0.7 + p.x * 2.0 ) ) ) * ( 0.12 + 0.5 * t.a ) * uWide; hue *= 1.0 + 1.2 * smoothstep( 0.93, 1.0, sin( p.y * 2.2 - uTime * 1.5 ) ) * ( 1.0 - uStill ); return uStand * p * ${(GLOBE.r * 0.98).toFixed(2)}; }
  if ( as < 2.5 ) { hue = t.a > 0.7 ? uHueA * 0.55 + 0.06 : mix( uHueB, vec3( 1.0 ), 0.2 ) * 0.16; return uFace * p * ${(GLOBE.r * 0.95).toFixed(2)}; }
  float a = position.x * 6.28319 + uTime * ( 1.5 + 3.0 * position.z ), y = position.y * 2.0 - 1.0, r = sqrt( max( 0.0, 1.0 - y * y ) ) * ( 0.5 + 0.9 * position.z ); hue = vec3( 0.5, 1.0, 1.4 ); return vec3( cos( a ) * r, y * ( 0.5 + 0.9 * position.z ), sin( a ) * r );
}
void main() {
  vec3 ca, cb, p = place( uFrom, uAs, ca ); float k = 0.0;
  if ( uMix > 0.0 || uFrom != uTo ) {
    // they do not all leave at once, and on their way they swing around the middle
    vec3 q = place( uTo, uBe, cb ); float late = uAs > 2.5 && uBe < 0.5 ? 0.5 * ( q.y / ${R} * 0.5 + 0.5 ) + 0.1 * position.x : 0.45 * position.x; k = smoothstep( late, late + 0.5, uMix ); float fly = 4.0 * k * ( 1.0 - k ), a = fly * 1.1 * ( uAs > 1.5 && uBe > 1.5 ? 0.0 : 1.0 ); p = mix( p, q, k ); float c = cos( a ), s = sin( a ); p.xz = mat2( c, s, - s, c ) * p.xz; p += ( position - 0.5 ) * fly * 1.6; ca = mix( ca, cb, k ) * ( 1.0 + 0.6 * fly );
  }
  p += normalize( position - 0.5 ) * uBlow * ( 0.35 + position.z ); p.xz += tear( p.y ) * vec2( 0.7, 0.7 );
  vec4 mv = modelViewMatrix * vec4( p, 1.0 ); float size = uSize * ( 0.8 + 0.4 * position.z ) * 2.0 * uPx / max( 1.0, - mv.z ), least = max( 1.6, size ); gl_Position = projectionMatrix * mv; gl_PointSize = min( least, 22.0 );
  // a point that is drawn larger than it is has to be as much darker
  vC = ca * uGain * min( 1.0, size * size / ( least * least ) + 0.12 ) * ( uTorn > 0.5 ? step( 0.55, position.x ) : 1.0 );
}`;
const SHELL_VERTEX = /* glsl */`varying vec3 vN, vV, vOwn; varying float vY; ${GHOST_GLSL} void main() { vec3 p = position; vY = p.y; p.xz += tear( p.y ) * 0.7; vec4 mv = modelViewMatrix * vec4( p, 1.0 ); vV = - mv.xyz; vN = normalMatrix * normal; vOwn = transpose( uGlobe ) * normal; gl_Position = projectionMatrix * mv; }`;
const SHELL_FRAGMENT = /* glsl */`
uniform float uEarth; varying vec3 vN, vV, vOwn; varying float vY; ${GHOST_GLSL}
void main() {
  vec3 o = normalize( vOwn ); float f = max( 0.0, dot( normalize( vN ), normalize( vV ) ) ), rim = pow( max( 0.0, 1.0 - f ), 3.2 ), day = smoothstep( -0.12, 0.25, dot( o, uSun ) );
  // a net every fifteen degrees, one field for each hour, and the line of the evening
  float lon = atan( o.z, o.x ) / 0.2617994, lat = asin( clamp( o.y, -1.0, 1.0 ) ) / 0.2617994, wide = length( o.xz ), a = abs( fract( lon + 0.5 ) - 0.5 ) * wide, b = abs( fract( lat + 0.5 ) - 0.5 ), w = 0.02 + max( fwidth( o.x ), max( fwidth( o.y ), fwidth( o.z ) ) ) * 3.0; float net = max( ( 1.0 - smoothstep( 0.0, w, a ) ) * smoothstep( 0.12, 0.3, wide ), 1.0 - smoothstep( 0.0, w, b ) ), edge = dot( o, uSun ) * 26.0, dusk = exp( - edge * edge );
  float scan = 0.88 + 0.12 * sin( vY * 34.0 - uTime * mix( 5.0, 0.4, uStill ) ), sweep = exp( - abs( vY - ( fract( uTime * 0.11 ) * 2.6 - 1.3 ) * ${R} ) * 3.0 ) * ( 1.0 - uStill );
  vec3 c = mix( vec3( 0.02, 0.1, 0.42 ), vec3( 0.1, 0.72, 1.05 ), day ) * ( rim * 1.25 + 0.035 ) + vec3( 0.1, 0.55, 0.85 ) * net * ( 0.1 + 0.12 * day ) * ( 0.4 + 0.6 * f ) + vec3( 1.3, 0.5, 0.25 ) * dusk * 0.16 * ( 0.3 + rim ) + vec3( 0.2, 0.9, 1.2 ) * sweep * ( 0.05 + 0.4 * rim );
  gl_FragColor = vec4( c * scan * uEarth * uGain, 1.0 );
}`;
const WAYS_VERTEX = /* glsl */`
attribute vec3 aTo, aWay; uniform float uEarth, uPx, uAsk; uniform vec3 uCity; varying vec3 vC; ${GHOST_GLSL}
void main() {
  float t = aWay.x, kind = aWay.z, light; vec3 p, hue; float size = 0.055;
  if ( kind < 0.5 ) {
    // a light runs along the bow and leaves a tail behind
    float l = acos( clamp( dot( position, aTo ), -1.0, 1.0 ) ); p = normalize( sin( ( 1.0 - t ) * l ) * position + sin( t * l ) * aTo + 1e-4 ) * ( 1.0 + 0.05 + sin( t * 3.14159 ) * ( 0.04 + 0.13 * l ) ); float head = fract( uTime * mix( 0.13, 0.02, uStill ) + aWay.y * 7.0 ) * 1.6 - 0.2, back = head - t; light = 0.1 + ( back > 0.0 ? 1.7 * exp( - back * 9.0 ) : 0.0 ); hue = mix( vec3( 1.7, 0.8, 0.25 ), vec3( 0.3, 1.0, 1.6 ), step( 0.5, fract( aWay.y * 13.0 ) ) ); size += 0.05 * exp( - abs( back ) * 30.0 );
  } else {
    vec3 c = kind < 1.5 ? position : uCity, side = normalize( cross( c, vec3( 0.12, 1.0, 0.05 ) ) ), up = cross( side, c ); bool line = kind > 1.5 && kind < 2.5; float a = t * 6.28319 * ( kind > 2.5 ? 3.0 : 1.0 ), ring = kind > 2.5 ? floor( t * 3.0 ) / 3.0 : 0.0, r = fract( uTime * mix( 0.5, 0.1, uStill ) + ring ) * ( kind > 2.5 ? 0.42 : 0.2 );
    p = line ? c * ( 1.0 + t * 0.62 ) : normalize( c + ( side * cos( a ) + up * sin( a ) ) * r ) * 1.015; light = line ? 1.6 * ( 1.0 - t * 0.7 ) : 1.3 * ( 1.0 - r / ( kind > 2.5 ? 0.42 : 0.2 ) ); hue = vec3( 1.8, 0.95, 0.25 ); if ( kind > 1.5 ) light *= step( -0.5, uAsk ); size = 0.07;
  }
  p = uGlobe * p; vec3 n = mat3( modelViewMatrix ) * p; p *= ${R}; p.xz += tear( p.y ) * 0.7; vec4 mv = modelViewMatrix * vec4( p, 1.0 ); float front = 1.0 - smoothstep( -0.1, 0.25, dot( normalize( mv.xyz ), normalize( n ) ) ), px = size * 2.0 * uPx / max( 1.0, - mv.z ), least = max( 1.6, px );
  gl_Position = light * uEarth > 0.01 ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 ); gl_PointSize = min( least, 26.0 ); vC = hue * light * mix( 0.1, 1.0, front ) * uEarth * uGain * min( 1.0, px * px / ( least * least ) + 0.12 );
}`;
const BAND_VERTEX = /* glsl */`uniform float uBand, uSeam; varying vec2 vUv; varying vec3 vN, vV; ${GHOST_GLSL} void main() { vUv = uv; float r = mix( 7.3, 8.5, uBand ), y = mix( -4.7, -7.4 - 2.0 * cos( ( uv.x - uSeam + 0.5 ) * 6.28319 ), uBand ); vec3 p = vec3( position.x * r, y + position.y * mix( 1.42, 1.66, uBand ), position.z * r ); p.y += p.x * 0.05; p.xz += tear( p.y ) * 0.5; vec4 mv = modelViewMatrix * vec4( p, 1.0 ); vV = mv.xyz; vN = normalMatrix * vec3( position.x, 0.0, position.z ); gl_Position = projectionMatrix * mv; }`;
const BAND_FRAGMENT = /* glsl */`
uniform sampler2D uText; uniform float uRoll, uSeam; varying vec2 vUv; varying vec3 vN, vV; ${GHOST_GLSL}
void main() {
  // seen from outside it is read from left to right, against the angle; from behind one sees only that there is something
  bool back = dot( vN, vV ) > 0.0; float x = ( vUv.x + ceil( uSeam - vUv.x ) ) * ${AROUND}.0 + uRoll, cell = mod( floor( x ), ${ON_BAND}.0 ), row = floor( cell / ${ROW}.0 ); vec2 t = vec2( ( mod( cell, ${ROW}.0 ) + fract( x ) ) / ${ROW}.0, 1.0 - ( row + 1.0 - vUv.y ) / ${ROWS}.0 ), dx = dFdx( vUv ) * vec2( ${(AROUND / ROW).toFixed(1)}, ${(1 / ROWS).toFixed(3)} ), dy = dFdy( vUv ) * vec2( ${(AROUND / ROW).toFixed(1)}, ${(1 / ROWS).toFixed(3)} );
  vec3 ink = textureGrad( uText, t, dx, dy ).rgb; ink *= ink; float line = 1.0 - smoothstep( 0.0, 0.04, vUv.y ) + smoothstep( 0.96, 1.0, vUv.y ), scan = 0.85 + 0.15 * sin( vUv.y * 60.0 );
  gl_FragColor = vec4( ( ink * 1.75 * scan + vec3( 0.12, 0.65, 1.0 ) * ( line * 0.8 + 0.028 ) ) * ( back ? 0.09 : 1.0 ) * min( 1.0, uGain ), 1.0 );
}`;
