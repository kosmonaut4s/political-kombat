import type { Object3D, Sprite } from 'three';
import { buildFighterDef } from '@/game/characters/derive';
import { avatarConfig, avatarName, sanitizeAvatar, type StoryAvatar } from '@/game/characters/storyAvatar';
import { pruneModels } from '@/game/engine/assets';
import { FighterView } from '@/game/rendering/FighterView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { QualityId } from '@/game/rendering/quality';
import { Walker } from '../actor/Walker';
import type { Ground } from '../core/Ground';
import type { Mover } from '../core/mover';
import { sign, SIGN, warm } from '../fight/Rivals';
import { nearMemorial } from '../fight/spot';
import type { Extra } from '../WorldSession';
import { type CityMessage, CityLink, Track } from './cityNet';

/** How many of the others have a figure at once: the nearest ones. */
const MOST: Record<QualityId, number> = { LOW: 4, MEDIUM: 8, HIGH: 12, ULTRA: 19 };
/** Metres within which somebody has a figure, how much nearer another one must be to get it instead, and within which a name can be read. */
const SEES = 80, KEEPS = 8, NAMED = 40;
/** Seconds between two messages about oneself, and between two looks at who is near. */
const TELLS = 0.1, LOOK = 0.25;

interface Other { readonly id: number; name: string; look: string; readonly track: Track; walker: Walker | null; sign: Sprite | null; awake: boolean; d: number }
const card = (a: StoryAvatar) => ({ name: avatarName(a).slice(0, 20), look: JSON.stringify(a) });

/** Everybody else who walks through the city at the same moment. Nobody runs into them. */
export class Others implements Extra {
  /** called when somebody comes or goes; null without a connection */
  onCount: ((n: number | null) => void) | null = null;
  private readonly all = new Map<number, Other>();
  private readonly link: CityLink;
  private time = 0;
  private tell = 0;
  private look = 0;
  private told = '';
  private busy = false;
  private gone = false;
  private hidden = false;
  private children = 0;

  constructor(url: string, me: StoryAvatar, private readonly gr: GameRenderer, private readonly root: Object3D, private readonly ground: Ground, private readonly mover: Mover) {
    this.link = new CityLink(url, card(me), (m) => this.hear(m));
  }
  dress(me: StoryAvatar) { this.link.dress(card(me)); }

  private hear(m: CityMessage | null) {
    if (!m) { for (const o of [...this.all.values()]) this.leave(o); this.told = ''; this.onCount?.(null); return; }
    if (m.t === 'at') { const now = performance.now(); for (const { id, ...at } of m.all) this.all.get(id)?.track.add(at, now); return; }
    const here = new Set(m.people.map((p) => p.id));
    for (const o of [...this.all.values()]) if (!here.has(o.id)) this.leave(o);
    for (const { id, name, look } of m.people) {
      if (id === m.you) continue;
      const o = this.all.get(id);
      if (!o) this.all.set(id, { id, name, look, track: new Track(), walker: null, sign: null, awake: false, d: Infinity });
      else if (o.look !== look || o.name !== name) { this.drop(o); Object.assign(o, { name, look }); }
    }
    // what was said before the server had let one in, nobody has heard
    this.told = ''; this.onCount?.(m.people.length);
  }
  private leave(o: Other) { this.drop(o); this.all.delete(o.id); }

  update(dt: number, x: number, z: number) {
    this.time += dt;
    if ((this.tell -= dt) <= 0) {
      this.tell = TELLS;
      const { y, vx, vz, heading, grounded } = this.mover, at = { x, y, z, heading, speed: Math.hypot(vx, vz), grounded }, text = JSON.stringify(at);
      if (text !== this.told) { this.told = text; this.link.move(at); }
    }
    const now = performance.now();
    for (const o of this.all.values()) {
      const at = o.track.at(now);
      o.d = at ? Math.hypot(at.x - x, at.z - z) : Infinity;
      if (!o.walker || !o.sign || !at) continue;
      const on = o.awake && !this.hidden, k = Math.max(0.3, Math.min(1, (o.d + 3) / NAMED)), { view } = o.walker;
      view.group.parent!.visible = on; o.sign.visible = on && o.d < NAMED && !nearMemorial(at.x, at.z);
      if (!on) continue;
      o.walker.update(dt, this.time, { ...at, floor: at.grounded ? at.y : Math.min(at.y, this.ground.height(at.x, at.z) ?? at.y), rise: 0 }, true);
      o.sign.position.set(at.x, at.y + view.height + 0.2, at.z); o.sign.scale.set(SIGN * k * (o.sign.userData.wide as number), SIGN * k, 1);
    }
    // the city looks for new figures to light when their number is another: never two changes in one picture
    const { length } = this.root.children, still = length === this.children;
    this.children = length;
    if ((this.look -= dt) <= 0 && still) { this.look = LOOK; this.change(); }
  }

  /** The nearest ones have a figure; one comes or goes at a time. */
  private change() {
    const order = [...this.all.values()].filter((o) => o.d < SEES + (o.walker ? KEEPS : 0)).sort((a, b) => a.d - b.d - (a.walker ? KEEPS : 0) + (b.walker ? KEEPS : 0)).slice(0, MOST[this.gr.quality.id]);
    const far = [...this.all.values()].find((o) => o.walker && !order.includes(o)), next = order.find((o) => !o.walker);
    if (far) this.drop(far); else if (next && !this.busy) void this.fetch(next);
  }
  private async fetch(o: Other) {
    const { gr, root } = this, { look } = o;
    this.busy = true;
    try {
      const c = avatarConfig(sanitizeAvatar(JSON.parse(look))), v = await FighterView.load(c, buildFighterDef(c), 0, 1, gr.quality), wanted = () => !this.gone && this.all.get(o.id) === o && o.look === look;
      if (wanted()) await gr.upload(v.model.textures);
      if (!wanted()) { v.dispose(); return; }
      const w = o.walker = new Walker(v).addTo(root), lift = v.group.parent!;
      o.sign = sign(o.name, c.accent); o.sign.visible = lift.visible = false; root.add(o.sign);
      // the city puts its light on a figure with the next picture, and only then it is known what the graphics chip has to get ready
      await new Promise((yes) => requestAnimationFrame(() => requestAnimationFrame(yes)));
      if (o.walker === w) await warm(gr, lift);
      if (o.walker === w) o.awake = true;
    } catch (e) { console.warn('Eine Figur ließ sich nicht laden.', e); o.look = ''; } finally { this.busy = false; }
  }
  private drop(o: Other) {
    if (!o.walker) return;
    o.walker.dispose(); o.walker = null; o.awake = false;
    if (o.sign) { o.sign.removeFromParent(); o.sign.material.map!.dispose(); o.sign.material.dispose(); o.sign = null; }
    pruneModels([]);
  }

  /** Everybody out of the picture, while a film or a fight is played in it. */
  hide(on: boolean) { this.hidden = on; if (on) for (const o of this.all.values()) if (o.walker && o.sign) o.walker.view.group.parent!.visible = o.sign.visible = false; }
  /** Where everybody is, for the map. */
  get places(): { x: number; z: number }[] { return [...this.all.values()].flatMap((o) => o.track.last ?? []); }
  dispose() { if (this.gone) return; this.gone = true; this.onCount = null; this.link.close(); for (const o of this.all.values()) this.drop(o); this.all.clear(); }
}
