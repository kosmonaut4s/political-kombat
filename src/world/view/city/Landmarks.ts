import { AdditiveBlending, type BufferGeometry, Group, type Material, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, Vector3 } from 'three';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import { glowField } from '@/game/arenas/kitCity';
import { BOARDS, CHANCELLERY, COLUMN, FORM, FRENCH, GATE, GERMAN, HALL, SCHILLER, SYNAGOGUE, type Place, REICHSTAG, SIGNAL_TOWER, WAR_MEMORIAL } from '../../city/places';
import { CELLS, CHUNK, type Chunk, chunkOf } from '../../core/chunk';
import { ENTRY, toWorld } from '../../guide/night';
import { later } from './bake';
import { isQuiet, screen, screenLook, stele } from './LandmarksBoards';
import { victoryColumn } from './LandmarksColumn';
import { changeArt, columnArt, type ColumnArt } from './LandmarksColumnArt';
import { columnLook, ColumnShow } from './LandmarksColumnLook';
import { far, farLook } from './LandmarksFar';
import { FormMonument } from './FormMonument';
import { NightGlass } from './NightGlass';
import { Festival } from './LandmarksFestival';
import { gate } from './LandmarksGate';
import { landmarkLook, weather } from './LandmarksLook';
import { chancellery, formSlab, signalTower, synagogueDomes, warMemorial } from './LandmarksPlain';
import { flagLook, flags } from './LandmarksReichstag';
import { domeFrame, domeGlass, domeGuests } from './LandmarksReichstagDome';
import { domeLook, guestLook, paneLook } from './LandmarksReichstagDomeLook';
import { houseCrown, houseEast, houseFar, housePorch, houseSides, houseWest } from './LandmarksReichstagHouse';
import { parliamentLook } from './LandmarksReichstagLook';
import { roofDeck, roofGlass } from './LandmarksReichstagRoof';
import { spill, spillLook } from './LandmarksSpill';
import { frenchChurch, germanChurch } from './LandmarksChurches';
import { hall, schiller } from './LandmarksHall';
import { Shape } from './LandmarksShape';
import { squareLook } from './LandmarksSquareLook';
import { MAST, mast, tent, tentLook } from './LandmarksTent';
import { Figures } from './LandmarksFigures';
import { lantern, twin } from './LandmarksTwins';
import { life } from './LifeField';
import type { Frame, Layer, Shared } from './shared';
import { SignalTower } from './SignalTower';

const at = ({ x, z, turn }: Place, a: number, y: number, b: number): [number, number, number] => [x + Math.cos(turn) * a + Math.sin(turn) * b, y, z - Math.sin(turn) * a + Math.cos(turn) * b];
const within = ({ cx, cz }: Chunk, p: { x: number; z: number }) => chunkOf(p.x) === cx && chunkOf(p.z) === cz;

/** Height of the ground as in Ground.height, for a place in this piece. */
function groundAt({ cx, cz, heights: h }: Chunk, x: number, z: number): number {
  const u = ((x - cx * CHUNK) * CELLS) / CHUNK, v = ((z - cz * CHUNK) * CELLS) / CHUNK, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, n = CELLS + 1, k = j * n + i;
  return a + b <= 1 ? h[k] + (h[k + 1] - h[k]) * a + (h[k + n] - h[k]) * b : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - a) + (h[k + 1] - h[k + n + 1]) * (1 - b);
}

/** Models of our own for the places everybody knows. */
export class Landmarks implements Layer {
  private readonly d = new Disposer();
  private readonly root = new Group();
  private readonly eye = { value: new Vector3() };
  private readonly look;
  /** the same stone for the two buildings on which the festival of lights plays */
  private readonly shown;
  /** the sandstone of Gendarmenmarkt */
  private readonly square;
  private readonly concert;
  private readonly queue: (() => void)[] = [];
  /** A speck of the stone of Gendarmenmarkt and one of the Victory Column in the first pictures: their shaders are made while the city loads and not when one gets there. */
  private readonly first; private seen = 0;
  private readonly festival: Festival;
  private readonly column;
  private readonly art: ColumnArt;
  private readonly show: ColumnShow;
  private readonly dome;
  private readonly cloth;
  private readonly warm;
  private readonly sails;
  private readonly horizon: Mesh; private readonly parliament: Mesh;
  private readonly figures: Figures;
  private readonly signal: SignalTower; private readonly form: FormMonument; private readonly night: NightGlass;
  /** what is loaded, and how to get rid of it */
  private readonly there = new Map<string, { c: Chunk; group: Group; d: Disposer }>();
  /** Models that were made once. Their place on the graphics chip goes with their piece of the city, the numbers stay: making them takes longer than a picture may. */
  private readonly models = new Map<string, BufferGeometry>();
  private spilt: Object3D[] = []; /** what hangs around the parliament, and what is written on it: only where there is power */ private readonly halo: Mesh; private readonly words = { value: 1 };
  private fine: boolean;

  constructor(s: Shared) {
    const { d, root } = this;
    root.userData.layer = true; s.world.add(root);
    this.fine = s.q.id !== 'LOW';
    const stone = weather(d); this.signal = new SignalTower(s, root); this.form = new FormMonument(s, root); this.night = new NightGlass(s, root); this.figures = new Figures(d, s, root); this.figures.sharp = this.fine; this.festival = new Festival(d, s); this.show = new ColumnShow(d, s); this.art = columnArt(this.fine, s.q.anisotropy, later); this.column = columnLook(d, this.art, stone, this.show); root.add(this.festival.flying, this.show.flying);
    this.halo = glowField(d, [{ at: at(REICHSTAG, 0, 37, 0), color: '#fff0dc', size: 74, power: 0.15 }, { at: at(REICHSTAG, 0, 10, 50), color: '#ffa04a', size: 38, power: 0.11 }]);
    this.look = landmarkLook(d, s, stone); this.shown = { gate: landmarkLook(d, s, stone, this.festival), house: parliamentLook(d, s, stone, this.festival) }; this.square = squareLook(d, s, stone); this.concert = squareLook(d, s, stone, true); this.dome = { frame: domeLook(d, s), glass: paneLook(d, s), guests: guestLook(d, s) }; this.cloth = flagLook(d, s); this.warm = spillLook(d, this.festival); this.sails = tentLook(d, s); this.sharpen();
    const speck = d.add(new Shape().slab(0.01, 0.01, -60, -59.99).done()), column = new Mesh(speck, this.column); this.first = new Mesh(speck, this.square); this.first.add(column, ...this.figures.trial(speck)); this.first.receiveShadow = column.receiveShadow = true; this.first.frustumCulled = column.frustumCulled = false; this.root.add(this.first);
    this.horizon = new Mesh(this.model('far', far), farLook(d, s, this.eye, this.show)); this.horizon.frustumCulled = false; root.add(this.horizon);
    this.parliament = new Mesh(this.d.add(houseFar()), this.shown.house); this.parliament.position.set(REICHSTAG.x, 0, REICHSTAG.z); this.parliament.rotation.y = REICHSTAG.turn; root.add(this.parliament);
    root.add(glowField(d, [
      ...[-12.3, -6.6, 0, 6.6, 12.3].map((a) => ({ at: at(GATE, a, 4.2, 0), color: '#ff9a3c', size: a ? 11 : 14, power: 0.2 })),
      ...[-25.6, 25.6].map((a) => ({ at: at(GATE, a, 4.6, 24), color: '#ff9a3c', size: 17, power: 0.09 })),
      { at: at(GATE, 0, 25, -4), color: '#37b6ff', size: 30, power: 0.17 },
    ]), this.halo);
  }

  private model(name: string, make: (fine: boolean) => BufferGeometry): BufferGeometry {
    let g = this.models.get(name); if (!g) this.models.set(name, g = make(this.fine));
    return g;
  }
  private sharpen() { for (const m of [this.look, this.shown.gate, this.shown.house, this.square, this.concert, this.column]) { m.defines = { STANDARD: '', ...(this.fine && { FINE: '' }) }; m.needsUpdate = true; } }

  quality(s: Shared) {
    const fine = s.q.id !== 'LOW', { anisotropy } = s.q;
    changeArt(this.art, anisotropy, fine === this.fine ? undefined : columnArt(fine, anisotropy, later)); if (fine === this.fine) return;
    this.fine = this.figures.sharp = fine; this.sharpen();
    const all = [...this.there]; for (const [key] of all) this.remove(key);
    for (const g of this.models.values()) g.dispose(); this.models.clear();
    this.horizon.geometry = this.model('far', far);
    for (const [key, { c }] of all) this.add(c, key);
  }

  add(c: Chunk, key: string) {
    const group = new Group(), d = new Disposer(), put = (g: BufferGeometry, m: Material, p: Place, y = 0, shade = false) => { const o = new Mesh(d.add(g), m); o.position.set(p.x, y, p.z); o.rotation.y = p.turn; o.castShadow = o.receiveShadow = shade; group.add(o); if ((g.userData.people as unknown[] | undefined)?.length) this.figures.stand(group, g, p); return o; };
    const soon = (make: () => void) => this.queue.push(() => { if (group.parent) make(); }); // the great houses are made one in every picture, or the game would stop for a moment
    if (within(c, GATE)) {
      put(this.model('gate', gate), this.shown.gate, GATE, 0, true);
      this.spilt = [put(spill(c), this.warm, { x: 0, z: 0, turn: 0 })];
    }
    if (within(c, REICHSTAG)) {
      for (const [name, make] of [['crown', houseCrown], ['porch', housePorch], ['west', houseWest], ['roof', roofDeck], ['sides', houseSides], ['east', houseEast]] as const) soon(() => put(this.model(`parliament ${name}`, make), this.shown.house, REICHSTAG, 0, true)); put(this.model('flags', flags), this.cloth, REICHSTAG);
      soon(() => put(this.model('dome', domeFrame), this.dome.frame, REICHSTAG)); soon(() => { for (const [name, make] of [['glass', domeGlass], ['roof glass', roofGlass]] as const) put(this.model(name, make), this.dome.glass, REICHSTAG).renderOrder = 2; put(this.model('guests', domeGuests), this.dome.guests, REICHSTAG); this.parliament.visible = false; });
      const map = canvasTexture(d, 1024, 64, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '700 50px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('DEM DEUTSCHEN VOLKE', w / 2, h / 2 + 2, w - 40); });
      const words = d.add(new MeshBasicMaterial({ map, color: '#ffc27a', transparent: true, depthWrite: false, blending: AdditiveBlending })); put(new PlaneGeometry(24, 1.5).translate(0.14, 25.95, 49.03), words, REICHSTAG).onBeforeRender = () => { words.opacity = this.words.value; };
    }
    if (within(c, WAR_MEMORIAL)) put(this.model('war memorial', warMemorial), this.look, WAR_MEMORIAL, 0, true);
    if (within(c, CHANCELLERY)) { const at = toWorld(0, ENTRY); put(this.model('chancellery', chancellery), this.look, CHANCELLERY, 0, true); this.night.stand(groundAt(c, at.x, at.z)); }
    if (within(c, COLUMN)) soon(() => { put(this.model('victory column', victoryColumn), this.column, COLUMN, 0, true); this.show.uniforms.uNear.value = 1; });
    if (within(c, SYNAGOGUE)) put(this.model('synagogue', synagogueDomes), this.look, SYNAGOGUE, 0, true);
    for (const p of [FRENCH, GERMAN]) if (within(c, p)) { soon(() => put(this.model('twin', twin), this.square, p, 0, true)); soon(() => put(this.model(p === FRENCH ? 'french' : 'german', p === FRENCH ? frenchChurch : germanChurch), this.square, p, 0, true)); const who = p === FRENCH ? 'religion' : 'virtue'; soon(() => put(this.model(who, (fine) => lantern(fine, who)), this.square, p)); void this.figures.put(group, who, p, soon); }
    if (within(c, HALL)) {
      soon(() => put(this.model('hall', hall), this.concert, HALL, 0, true)); soon(() => put(this.model('schiller', schiller), this.square, SCHILLER, 0, true));
      const map = canvasTexture(d, 1024, 64, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '700 46px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('K O N Z E R T H A U S   B E R L I N', w / 2, h / 2 + 2, w - 40); });
      put(new PlaneGeometry(15, 0.94).rotateY(Math.PI / 2).translate(32.3, 18.15, -0.25), d.add(new MeshBasicMaterial({ map, color: '#ffc27a', transparent: true, depthWrite: false, blending: AdditiveBlending })), HALL);
    }
    if (within(c, SIGNAL_TOWER)) this.signal.stand(put(this.model('signal tower', signalTower), this.look, SIGNAL_TOWER, 0, true), groundAt(c, SIGNAL_TOWER.x, SIGNAL_TOWER.z));
    if (within(c, FORM)) this.form.stand(put(this.model('form', formSlab), this.look, FORM, 0, true), groundAt(c, FORM.x, FORM.z));
    if (within(c, MAST)) { put(this.model('tent', tent), this.sails, MAST, 0); put(this.model('mast', mast), this.look, MAST); }
    for (const b of BOARDS) if (within(c, b)) {
      const quiet = isQuiet(b), y = groundAt(c, b.x, b.z);
      put(this.model(quiet ? 'plain stele' : 'stele', () => stele(quiet)), this.look, b, y, true); put(this.model('screen', screen), screenLook(d, b), b, y);
    }
    if (group.children.length) { this.root.add(group); this.there.set(key, { c, group, d }); }
  }
  remove(key: string) {
    const t = this.there.get(key); if (!t) return;
    t.d.dispose(); t.group.removeFromParent(); this.there.delete(key);
    if (within(t.c, GATE)) this.spilt = []; if (within(t.c, REICHSTAG)) this.parliament.visible = true;
    if (within(t.c, COLUMN)) this.show.uniforms.uNear.value = 0; if (within(t.c, SIGNAL_TOWER)) this.signal.stand(null); if (within(t.c, FORM)) this.form.stand(null); if (within(t.c, CHANCELLERY)) this.night.stand(null);
  }
  update(f: Frame) {
    if (this.first.parent && ++this.seen > 3) this.first.removeFromParent();
    this.queue.shift()?.(); this.eye.value.copy(f.lens.position); this.figures.update(f.lens.position); this.festival.update(f); this.show.update(f); this.signal.update(f); this.form.update(f); this.night.update(f);
    const lit = this.words.value = Math.max(0, life.power(REICHSTAG.x, REICHSTAG.z) * 2 - 1); this.halo.visible = lit > 0.01;
  }
  /** The light on the ground lies in the mirror itself. */
  hidden() { return this.spilt; }
  dispose() {
    for (const key of [...this.there.keys()]) this.remove(key);
    for (const g of this.models.values()) g.dispose(); for (const p of Object.values(this.art)) p.value.dispose();
    this.figures.dispose(); this.signal.dispose(); this.form.dispose(); this.night.dispose(); this.d.dispose(); this.root.removeFromParent();
  }
}
