import type { Object3D, Sprite } from 'three';
import { buildFighterDef } from '@/game/characters/derive';
import { avatarConfig, avatarName, sanitizeAvatar, type StoryAvatar } from '@/game/characters/storyAvatar';
import { pruneModels } from '@/game/engine/assets';
import { buildWord } from '@/game/net/stamp';
import { createBufferedTransport, type NetTransport } from '@/game/net/transport';
import { FighterView } from '@/game/rendering/FighterView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { QualityId } from '@/game/rendering/quality';
import { useStyle } from '@/store/style';
import { Walker } from '../actor/Walker';
import type { Ground } from '../core/Ground';
import type { Mover } from '../core/mover';
import { sign, SIGN, warm } from '../fight/Rivals';
import { nearMemorial } from '../fight/spot';
import type { Extra } from '../WorldSession';
import { type CityMessage, CityLink, type Match, type Say, Track } from './cityNet';

/** How many of the others have a figure at once: the nearest ones. */
const MOST: Record<QualityId, number> = { LOW: 4, MEDIUM: 8, HIGH: 12, ULTRA: 19 };
/** Metres within which somebody has a figure, how much nearer another one must be to get it instead, and within which a name can be read. */
const SEES = 80, KEEPS = 8, NAMED = 40;
/** Seconds between two messages about oneself, and between two looks at who is near. */
const TELLS = 0.1, LOOK = 0.25;

interface Other { readonly id: number; name: string; look: string; readonly track: Track; walker: Walker | null; sign: Sprite | null; awake: boolean; d: number }
/** The style goes with the look: both together are what somebody fights with. */
const lookOf = (a: StoryAvatar) => JSON.stringify({ ...a, style: useStyle.getState().style });
const card = (a: StoryAvatar, nick: string) => ({ name: (nick || avatarName(a)).slice(0, 20), look: lookOf(a), build: buildWord(__APP_VERSION__) });
/** Milliseconds a challenge can be accepted; the server waits just as long. */
const ASKS = 20_000;

/** Everybody else who walks through the city at the same moment. Nobody runs into them. */
export class Others implements Extra {
  /** called when somebody comes or goes; null without a connection */
  onCount: ((n: number | null) => void) | null = null;
  private readonly all = new Map<number, Other>();
  /** Somebody asks for a fight or says how it stands with one's own question. */
  onDuel: ((name: string, say: Say) => void) | null = null;
  onMatch: ((m: Match, name: string) => void) | null = null;
  /** The other one of a fight is gone, or the line is. */
  onLeft: (() => void) | null = null;
  readonly transport: NetTransport = createBufferedTransport((from, masks, ack) => this.link?.send({ t: 'input', from, masks, ack }), (frame, hash) => this.link?.send({ t: 'check', frame, hash }));
  private asked: { id: number; until: number } | null = null;
  private link: CityLink | null = null;
  private time = 0;
  private tell = 0;
  /** nobody is told where the player is */
  away = false;
  private look = 0;
  private told = '';
  private busy = false;
  private gone = false;
  private hidden = false;
  private children = 0;

  constructor(private readonly url: string, private me: StoryAvatar, private readonly gr: GameRenderer, private readonly root: Object3D, private readonly ground: Ground, private readonly mover: Mover) {}
  /** what the others call the player; without it the name of the figure */
  nick = '';
  dress(me: StoryAvatar) { this.me = me; this.link?.dress(card(me, this.nick)); }
  /** With the others, or alone: then nothing is sent and nobody sees one. */
  connect(on: boolean) {
    if (on === !!this.link || this.gone) return;
    if (on) { this.link = new CityLink(this.url, card(this.me, this.nick), (m) => this.hear(m)); return; }
    this.link!.close(); this.link = null; this.hear(null);
  }

  /** Whoever stands in front of one, or has just asked: their question can be answered from a little further away. */
  nearest(r: number): { id: number; name: string; x: number; z: number; asks: boolean } | null {
    const { asked } = this, waits = asked && asked.until > performance.now() ? asked.id : 0;
    let best: Other | null = null;
    for (const o of this.all.values()) if (o.id === waits ? o.d < r * 4 : o.d < r) if (!best || (best.id !== waits && (o.id === waits || o.d < best.d))) best = o;
    const at = best?.track.last;
    return best && at ? { id: best.id, name: best.name, x: at.x, z: at.z, asks: best.id === waits } : null;
  }
  /** Asks for a fight, or takes up the question of somebody else. */
  ask(id: number, say: 'ask' | 'yes') { this.transport.reset(); this.asked = null; this.link?.send({ t: 'duel', to: id, say, look: lookOf(this.me) }); }
  /** The fight is over or has been left. */
  quit() { this.transport.reset(); this.onLeft = null; this.link?.send({ t: 'quit' }); }

  private hear(m: CityMessage | null) {
    if (!m) { for (const o of [...this.all.values()]) this.leave(o); this.told = ''; this.asked = null; this.onCount?.(null); this.onLeft?.(); return; }
    if (m.t === 'at') { const now = performance.now(); for (const { id, ...at } of m.all) this.all.get(id)?.track.add(at, now); return; }
    if (m.t === 'input') { this.transport.receiveInput(m.from, m.masks, m.ack); return; }
    if (m.t === 'check') { this.transport.receiveCheck(m.frame, m.hash); return; }
    if (m.t === 'peer-left') { this.onLeft?.(); return; }
    if (m.t === 'duel') { const o = this.all.get(m.from); if (o && m.say === 'ask') this.asked = { id: o.id, until: performance.now() + ASKS }; if (o) this.onDuel?.(o.name, m.say); return; }
    if (m.t === 'match') { this.asked = null; this.onMatch?.(m, this.all.get(m.foe)?.name ?? ''); return; }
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
    // whoever sits in a taxi is seen again where it lands
    if ((this.tell -= dt) <= 0 && !this.away) {
      this.tell = TELLS;
      const { y, vx, vz, heading, grounded } = this.mover, at = { x, y, z, heading, speed: Math.hypot(vx, vz), grounded }, text = JSON.stringify(at);
      if (text !== this.told) { this.told = text; this.link?.move(at); }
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
  dispose() { if (this.gone) return; this.gone = true; this.onCount = this.onDuel = this.onMatch = this.onLeft = null; this.link?.close(); for (const o of this.all.values()) this.drop(o); this.all.clear(); }
}
