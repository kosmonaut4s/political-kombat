import { PerspectiveCamera, Vector3 } from 'three';
import { otherHand, strokeOf } from '@/game/animation/aim';
import { type Limb, strikingLimb } from '@/game/animation/Animator';
import { getCharacter } from '@/game/characters/roster';
import { moveLength } from '@/game/combat/baseMoves';
import { cloneState } from '@/game/combat/sim';
import type { MatchState, MoveDef } from '@/game/combat/types';
import type { Fx } from '@/game/effects/Fx';
import { HELD } from '@/game/effects/props';
import { anchors, limbEnd, OPPOSITE, readAnchors } from '@/game/effects/skills/anchors';
import type { Anchors } from '@/game/effects/skills/look';
import { caught } from '@/game/effects/skills/looks';
import { type Actor, SkillFx } from '@/game/effects/skills/SkillFx';
import type { Staged } from '@/game/effects/world/WorldStage';
import { PROFILES, type QualityId } from '@/game/rendering/quality';
import type { Puppet, Shown, Stage } from './stage';

/** Something the effects have drawn or thrown in one picture. `by`: the attack itself, something that flies, or a contact. */
export interface Mark { kind: string; by: 'cast' | 'flight' | 'burst'; x: number; y: number; z: number; /** radius in metres */ r: number; a: number; /** drawn by an effect of the lab: 'thing' is one of its props */ lab?: boolean; prop?: string }
type Any = (...a: never[]) => unknown;

/**
 * Stands in for the canvas: the effects of all skills run as in the game, on the same bones, and everything they draw is written down
 * with its place on the stage instead.
 */
export class Easel {
  marks: Mark[] = [];
  readonly skills: SkillFx;
  readonly actors: [Actor, Actor];
  /** where the last blow of a limb or a tool has met the opponent */
  readonly struck = new Vector3();
  private stage: Stage;
  /** metres by which everybody stands further to the right for this easel than on the stage */
  private offset: number;
  private camera = new PerspectiveCamera(30, 16 / 9);

  constructor(stage: Stage, quality: QualityId = 'HIGH', offset = 0) {
    this.stage = stage; this.offset = offset;
    let by: Mark['by'] = 'burst';
    const put = (kind: string, x: number, y: number, z: number, r: number, a: number) => { if (a > 0.02 && r > 0) this.marks.push({ kind, by, x, y, z, r, a }); };
    const emit = (e: { x: number; y: number; z?: number; size: number; alpha?: number }) => put('thrown', e.x, e.y, e.z ?? 0, e.size, e.alpha ?? 1);
    const particles = {
      put: (_s: string, x: number, y: number, z: number, size: number, _c: unknown, _p: number, a: number) => put('mote', x, y, z, size, a),
      burst: (n: number, f: (i: number, n: number) => Parameters<typeof emit>[0]) => { for (let i = 0; i < n; i++) emit(f(i, n)); }, emit,
    };
    this.skills = new SkillFx({ particles, lamp: (_c: unknown, x: number, y: number, z: number, k: number) => put('lamp', x, y, z - 1.1, 0.1, k) } as unknown as Fx, PROFILES[quality], false);
    const { kit } = this.skills, own = kit as unknown as Record<string, Any>, wrap = (name: string, note: (...a: never[]) => void) => { const f = own[name]; own[name] = (...a: never[]) => { note(...a); return f.apply(kit, a); }; };
    type P = Vector3;
    wrap('ring', (p: P, r: number, _c: never, a: number) => put('ring', p.x, p.y, p.z, r, a));
    wrap('oval', (p: P, x: number, y: number, _c: never, a: number) => put('oval', p.x, p.y, p.z, Math.max(x, y), a));
    wrap('glow', (p: P, r: number, _c: never, a: number) => put('glow', p.x, p.y, p.z, r, a));
    wrap('helix', (p: P, _t: number, x: number, y: number, _c: never, a: number) => put('helix', p.x, p.y, p.z, Math.max(x, y), a));
    wrap('shield', (p: P, _q: never, x: number, y: number, _c: never, a: number) => put('shield', p.x, p.y, p.z, Math.max(x, y), a));
    wrap('bubble', (p: P, x: number, y: number, _c: never, a: number) => put('bubble', p.x, p.y, p.z, Math.max(x, y), a));
    wrap('comet', (p: P, _x: number, _y: number, _z: number, _l: number, w: number, _c: never, a: number) => put('comet', p.x, p.y, p.z, w, a));
    wrap('burst', (p: P, r: number, _c: never, a: number) => put('burst', p.x, p.y, p.z, r, a));
    wrap('crack', (x: number, z: number, r: number, _c: never, a: number) => put('crack', x, 0, z, r, a));
    wrap('cone', (p: P, w: number, _h: number, _c: never, a: number) => put('cone', p.x, p.y, p.z, w, a));
    wrap('crystal', (x: number, y: number, z: number, w: number, h: number) => put('crystal', x, y, z, Math.max(w, h), 1));
    wrap('leaf', (p: P, s: number) => put('leaf', p.x, p.y, p.z, s, 1));
    wrap('rock', (p: P, s: number) => put('rock', p.x, p.y, p.z, s, 1));
    wrap('point', (x: number, y: number, z: number, half: number, a: number) => put('band', x, y, z, half, a));
    const lab = this.skills.world.kit as unknown as Record<string, Any>, trace = (name: string, note: (...a: never[]) => void) => { const f = lab[name]; lab[name] = (...a: never[]) => { const n = this.marks.length; note(...a); const v = f.apply(this.skills.world.kit, a); for (let i = n; i < this.marks.length; i++) this.marks[i].lab = true; return v; }; };
    const thing = (prop: string, x: number, y: number, z: number, r: number, a: number) => { put('thing', x, y, z, r, a); if (a > 0.02 && r > 0) this.marks[this.marks.length - 1].prop = prop; };
    trace('ring', (p: P, r: number, _c: never, a: number) => put('wave', p.x, p.y, p.z, r * 0.7, a));
    trace('aura', (p: P, r: number, _c: never, a: number) => put('aura', p.x, p.y, p.z, r, a));
    trace('curl', (p: P, x: number, y: number, _a: number, _b: number, _d: number, _c: never, a: number) => put('curl', p.x, p.y, p.z, Math.max(x, y), a));
    trace('barrier', (p: P, x: number, y: number, _w: number, _l: number, _c: never, a: number) => put('barrier', p.x, p.y, p.z, Math.max(x, y), a));
    trace('mote', (x: number, y: number, z: number, _c: never, r: number, a: number) => put('mote', x, y, z, r, a));
    trace('ray', (x: number, y: number, z: number, dx: number, dy: number, dz: number, _w: number, _c: never, a: number) => put('ray', x + dx / 2, y + dy / 2, z + dz / 2, Math.hypot(dx, dy, dz) / 2, a));
    trace('rock', () => 0); trace('leaf', () => 0); trace('trail', () => 0);
    trace('item', (k: string, x: number, y: number, z: number, w: number, h: number, d: number, _x: number, _y: number, _z: number, _c: never, a: number) => thing(k, x, y, z, Math.max(w, h, d) / 2, a));
    trace('place', (k: string, x: number, y: number, z: number, _q: never, w: number, h: number, d: number, _c: never, a: number) => thing(k, x, y, z, Math.max(w, h, d) / 2, a));
    trace('rod', (k: string, x: number, y: number, z: number, xx: number, yy: number, zz: number, _w: number, _c: never, a: number) => thing(k, (x + xx) / 2, (y + yy) / 2, (z + zz) / 2, Math.hypot(xx - x, yy - y, zz - z) / 2, a));
    trace('gate', (x: number, z: number, s: number, _p: number, a: number) => thing('gate', x, s * 1.4, z, s * 2, a));
    trace('book', (p: P, s: number, _o: number, a: number) => thing('book', p.x, p.y, p.z, s, a));
    trace('urn', (p: P, s: number, _o: number, a: number) => thing('urn', p.x, p.y, p.z, s, a));
    // before its contact an effect of the lab belongs to the attack or to what flies, afterwards to the place where it has met
    for (const h of (this.skills.world as unknown as { all: Staged[] }).all) { const f = h.s.paint.bind(h.s); h.s.paint = (k, a) => { by = (h.s as unknown as { met: boolean }).met ? 'burst' : h.pin ? 'flight' : 'cast'; f(k, a); by = 'burst'; }; }
    const inner = this.skills as unknown as Record<string, Any>;
    for (const [name, kind] of [['attack', 'cast'], ['fly', 'flight']] as const) { const f = inner[name]; inner[name] = (...a: never[]) => { by = kind; const v = f.apply(this.skills, a); by = 'burst'; return v; }; }
    this.actors = stage.p.map((p, i) => ({ at: anchors(i ? -1 : 1, p.figure.height), def: stage.env.def[i], accent: getCharacter(p.id).accent })) as [Actor, Actor];
  }

  /** Which limb strikes at the moment, and whether something is held. */
  private limb(p: Puppet, m: MoveDef | undefined, mf: number): { l: Limb; prop: string | null } {
    if (!m) return { l: 'hand_r', prop: null };
    const l = strikingLimb(m, getCharacter(p.id)), shown = m.prop && mf > 3 && mf < moveLength(m) - m.recovery * 0.35 ? m.prop : null;
    return { l: m.hits.length > 1 && otherHand(m, strokeOf(m, mf)) ? OPPOSITE[l] : l, prop: shown };
  }
  /** Follows one step of the match. Returns what has been drawn for this picture. */
  paint(now: Shown): Mark[] {
    const { stage, actors, skills, offset } = this, { events } = now, moved = (s: MatchState): MatchState => { const c = cloneState(s); for (const f of c.f) f.x += offset; for (const p of c.proj) p.x += offset; return c; }, s = offset ? moved(now.s) : now.s, prev = offset ? moved(now.prev) : now.prev;
    this.marks = [];
    for (const i of [0, 1] as const) {
      const f = s.f[i], m = f.state === 'ATTACKING' && f.move ? stage.env.def[i].moves[f.move] : undefined, { l, prop } = this.limb(stage.p[i], m, f.mf), a: Anchors = actors[i].at, { body } = stage.p[i];
      readAnchors(a, body, l); limbEnd(body, l, m?.anim, !!prop && !!HELD[prop as keyof typeof HELD], a.tip); a.held = prop ?? l;
      if (offset) for (const v of [a.floor, a.hand, a.off, a.elbow, a.offElbow, a.chest, a.head, a.hips, a.knee, a.offKnee, a.foot, a.offFoot, a.tip]) v.x += offset;
    }
    for (const e of events) if (e.t === 'hit' || e.t === 'block') {
      const m = stage.env.def[e.by].moves[e.move], shot = !!m.projectile || !!m.flash, { tool } = stage.p[e.by].body, own = tool.k > 0 && tool.near, at = own ? (tool.touched ? tool.touch : tool.close) : actors[e.by].at.tip, blocked = e.t === 'block', x = own ? at.x + offset : at.x;
      this.struck.set(x, at.y, at.z);
      skills.contact({ by: e.by, move: e.move, x: shot ? e.x + offset : x, y: shot ? e.y : at.y, dir: s.f[e.by].facing, blocked, heavy: e.fx !== 'light', css: '#ffffff', last: !m.hits.some((_h, i) => i > 0 && !(s.f[e.by].hitMask & (1 << i))) }, actors);
    }
    for (const e of events) {
      if (e.t === 'armor') skills.absorb(e.who, e.x + offset, e.y, actors[e.who]);
      else if (e.t === 'parry') { const { at } = stage.p[e.who].body.catch; skills.strike(caught, at.x + offset, at.y, s.f[e.who].facing, 1, actors[e.who].accent, actors[e.who ? 0 : 1].at, actors[e.who].at, 1); }
    }
    this.camera.position.set((s.f[0].x + s.f[1].x) / 2, 1.3, 5); this.camera.updateMatrixWorld();
    skills.update(this.camera, prev, s, 1, 1 / 60, actors, true);
    return this.marks;
  }
}
