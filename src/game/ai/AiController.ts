import { moveLength } from '@/game/combat/baseMoves';
import * as C from '@/game/combat/constants';
import { isActionable } from '@/game/combat/stateMachine';
import { Btn, type FighterDef, type FighterState, type MatchState, type SimEnv, type Token } from '@/game/combat/types';
import { Rng } from '@/utils/random';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** How the computer plays at a given skill (0 = beginner, 1 = expert). */
export interface AiProfile {
  /** frames until the opponent's action is noticed */
  reaction: number;
  block: number;
  antiAir: number;
  aggression: number;
  /** longest combo route it will attempt */
  route: number;
  special: number;
  /** how surely it ends a combo or punishes a mistake with the ultimate, and how surely it answers one */
  ultimate: number;
  /** how often it saves its energy for the ultimate once the bar is half full */
  hoard: number;
  /** pause between two decisions */
  think: number;
}

export const aiProfile = (skill: number): AiProfile => ({
  reaction: Math.round(lerp(26, 7, skill)),
  block: lerp(0.16, 0.86, skill),
  antiAir: lerp(0.05, 0.7, skill),
  aggression: lerp(0.32, 0.8, skill),
  route: Math.round(lerp(2, 6, skill)),
  special: lerp(0.12, 0.42, skill),
  ultimate: lerp(0.12, 0.9, skill),
  hoard: lerp(0.02, 0.22, skill),
  think: Math.round(lerp(34, 9, skill)),
});

const TOKEN_INPUT: Record<Token, number> = {
  LP: Btn.LP, HP: Btn.HP, LK: Btn.LK, HK: Btn.HK, dLP: Btn.DOWN | Btn.LP, dHP: Btn.DOWN | Btn.HP, dLK: Btn.DOWN | Btn.LK, dHK: Btn.DOWN | Btn.HK,
  jP: Btn.HP, jK: Btn.HK, SP: Btn.SPECIAL, GR: Btn.GRAB, CT: Btn.BLOCK | Btn.LP, UL: Btn.BLOCK | Btn.SPECIAL,
};
const ACTIONS = Btn.LP | Btn.HP | Btn.LK | Btn.HK | Btn.DODGE | Btn.SPECIAL | Btn.GRAB | Btn.UP;

const SPECIALS = ['sp0', 'sp1', 'sp2'] as const;
type SpecialId = (typeof SPECIALS)[number];

interface Step { mask: number; frames: number }

/**
 * Computer opponent. It lives outside the simulation and only produces an input mask, exactly like a
 * human player, so it cannot cheat and every rule of the fight applies to it.
 */
export class AiController {
  private rng: Rng;
  private plan: Step[] = [];
  private route: Token[] = [];
  /** frames the first attack of a route may take to start (buffered input) */
  private routeWait = 0;
  private wait = 0;
  private seen = 0;
  private seenKey = '';
  private guard = 0;
  /** what it has decided to do against the ultimate that is running: 0 nothing yet, 1 block, 2 dodge, 3 it is too late */
  private brace = 0;
  /** whether it saves up for its own: 0 not decided yet, 1 yes, 2 no */
  private hoard = 0;
  private guardLow = false;
  private last = 0;
  private heldDir = 0;
  private heldFor = 0;
  private calm: AiProfile;
  /** a furious boss attacks more and thinks less */
  private furious: AiProfile;
  private profile: AiProfile;
  private def: FighterDef;

  constructor(def: FighterDef, skill: number, seed: number) {
    this.def = def;
    const p = this.calm = this.profile = aiProfile(Math.min(1, Math.max(0, skill)));
    this.furious = { ...p, aggression: Math.min(1, p.aggression + 0.25), special: Math.min(0.8, p.special + 0.25), think: Math.round(p.think * 0.6) };
    this.rng = new Rng(seed);
  }

  next(s: MatchState, me: 0 | 1, env: SimEnv): number {
    this.profile = s.f[me].fury > 0 ? this.furious : this.calm;
    let mask = this.decide(s, me, env);
    // buttons only count on their first frame, so release them in between
    const repeat = mask & this.last & ACTIONS;
    mask &= ~repeat;
    // keep the direction of a combo input held until the attack really starts
    if (mask & ACTIONS) { this.heldDir = mask & (Btn.DOWN | Btn.LEFT | Btn.RIGHT); this.heldFor = 7; }
    else if (this.heldFor > 0 && !(mask & Btn.BLOCK)) { this.heldFor--; mask |= this.heldDir; }
    this.last = mask;
    return mask;
  }

  private decide(s: MatchState, me: 0 | 1, env: SimEnv): number {
    const f = s.f[me], o = s.f[me === 0 ? 1 : 0], p = this.profile, r = this.rng;
    const fwd = f.facing > 0 ? Btn.RIGHT : Btn.LEFT, back = f.facing > 0 ? Btn.LEFT : Btn.RIGHT;
    const dist = Math.abs(o.x - f.x);

    if (s.phase === 'finish') {
      if (s.winner !== me || o.state !== 'DIZZY') return 0;
      if (dist > 2) return fwd;
      return s.pf > 70 + p.reaction ? Btn.SPECIAL | r.pick([0, fwd, Btn.DOWN]) : 0;
    }
    if (s.phase !== 'fight') { this.plan = []; this.route = []; this.guard = 0; return 0; }

    // what is the opponent doing, and for how long have we been able to see it?
    const key = o.state === 'ATTACKING' ? `${o.move}` : o.state;
    if (key !== this.seenKey) { this.seenKey = key; this.seen = 0; } else this.seen++;
    const noticed = this.seen >= p.reaction * (o.state === 'ATTACKING' ? 0.35 : 1);

    // everybody stands still while the opponent prepares an ultimate: enough time for one decision
    const om = o.move ? env.def[me === 0 ? 1 : 0].moves[o.move] : null;
    if (om?.flash && o.mf < om.startup + 3) {
      if (!this.brace) this.brace = dist > om.hits[0].box.x1 + 0.4 ? 3 : r.chance(p.ultimate) ? (r.chance(0.2) ? 2 : 1) : 3;
      this.plan = []; this.route = [];
      if (this.brace === 1) { this.guard = 6; this.guardLow = false; return Btn.BLOCK; }
      return this.brace === 2 && s.flash === 0 && isActionable(f.state) ? Btn.DODGE | (me ? Btn.UP : Btn.DOWN) : 0;
    }
    this.brace = 0;

    if (f.state === 'GRABBED') return f.sf < 8 && r.chance(p.block * 0.12) ? Btn.GRAB : 0;
    if (f.state === 'KNOCKDOWN') return f.sf > 14 && r.chance(0.05) ? Btn.DODGE : 0;

    const great = env.def[me].moves.ult, ready = !!great && f.energy >= C.ULT_COST;
    // the last blow of a combo has landed: the ultimate cannot be blocked any more
    if (ready && f.state === 'ATTACKING' && f.contact === 1 && f.mf === f.contactAt + 2 && this.route.length < 2 && dist < great.hits[0].box.x1) {
      const m = env.def[me].moves[f.move!];
      if ((m.kind === 'heavy' || (m.kind === 'light' && f.comboHits > 1)) && r.chance(p.ultimate)) { this.route = []; this.plan = []; return TOKEN_INPUT.UL; }
    }
    // continue a combo while it connects
    if (this.route.length && !this.plan.length) {
      const m = f.move ? env.def[me].moves[f.move] : null;
      if (f.state === 'ATTACKING' && m) {
        if (f.contact === 1 || (f.contact === 2 && r.chance(0.35))) {
          if (f.mf > f.contactAt + 1) return this.token(this.route.shift()!, fwd);
        } else if (f.mf > m.startup + m.active + 2) this.route = [];
        return 0;
      }
      if (isActionable(f.state) && f.chainTimer > 0 && f.contact === 1 && o.state === 'HITSTUN') return this.token(this.route.shift()!, fwd);
      if (this.routeWait > 0 && isActionable(f.state)) { this.routeWait--; return 0; }
      this.route = [];
    }
    if (!isActionable(f.state) && f.state !== 'BLOCKSTUN') {
      if (f.state === 'JUMPING' && f.y > 0 && f.vy < 0.02 && dist < 1.5 && this.plan.length) { const st = this.plan.shift()!; return st.mask; }
      return 0;
    }

    // defence
    if (this.guard > 0) {
      this.guard--;
      const low = this.guardLow ? Btn.DOWN : 0;
      if (this.guard === 0 && dist < 1.3 && r.chance(p.aggression)) this.wait = 0;
      return Btn.BLOCK | low;
    }
    const incoming = s.proj.some((q) => q.owner !== me && Math.abs(q.x - f.x) < 1.6 && (q.vx === 0 || Math.sign(q.vx) === Math.sign(f.x - q.x)));
    const threat = !!om && noticed && om.hits.length > 0 && o.mf < om.startup + om.active && dist < 1.9;
    if ((threat || incoming) && this.seen % 7 === 0) {
      if (r.chance(p.block)) {
        const level = om?.hits[0]?.level ?? 'mid';
        this.guard = threat && om ? Math.max(4, om.startup + om.active - o.mf + 4) : 10;
        this.guardLow = level === 'low' ? r.chance(p.block) : level === 'overhead' ? !r.chance(p.block) : r.chance(0.2);
        this.plan = [];
        return Btn.BLOCK | (this.guardLow ? Btn.DOWN : 0);
      }
      if (r.chance(p.block * 0.3)) return Btn.DODGE | r.pick([fwd, back, Btn.UP, Btn.DOWN]);
    }
    // whoever is in the air or has just struck into nothing cannot raise the guard
    if (ready && noticed && isActionable(f.state) && dist < great.hits[0].box.x1 - 0.2 && !this.plan.length) {
      const open = (o.state === 'JUMPING' && o.vy > -0.06 && o.y > 0.3) || (!!om && om.kind !== 'light' && o.mf >= om.startup + om.active && moveLength(om) - o.mf > C.ULT_AFTER + 2);
      if (open && r.chance(p.ultimate * 0.35)) return TOKEN_INPUT.UL;
    }
    if (o.state === 'JUMPING' && o.y > 0.35 && dist < 1.25 && noticed && r.chance(p.antiAir * 0.2)) return Btn.DOWN | Btn.HP;

    // running plan
    if (this.plan.length) {
      const st = this.plan[0];
      if (--st.frames <= 0) this.plan.shift();
      return st.mask;
    }
    if (this.wait > 0) { this.wait--; return dist > 2.2 && r.chance(0.7) ? fwd : 0; }
    this.wait = Math.round(p.think * r.range(0.4, 1.3));
    this.choose(f, dist, fwd, back, o.state === 'KNOCKDOWN' || o.state === 'GETTING_UP');
    return 0;
  }

  /** Picks the next small plan depending on distance and character. */
  private choose(f: FighterState, dist: number, fwd: number, back: number, down: boolean) {
    const p = this.profile, r = this.rng, moves = this.def.moves, hurt = f.hp < f.maxHp * 0.65;
    if (f.energy < 50) this.hoard = 0; else if (!this.hoard) this.hoard = moves.ult && r.chance(p.hoard) ? 1 : 2;
    const useful = (id: SpecialId) => { const m = moves[id]; return m.heal ? hurt : m.buff ? (m.buff.stat === 'attack' ? f.buffAtk : f.buffDef) === 0 : true; };
    // for a recovery it breaks into its savings
    const affordable = SPECIALS.filter((id) => f.energy >= (moves[id].cost ?? 0) && useful(id) && (this.hoard !== 1 || !!moves[id].heal));
    // whoever can recover saves energy for it when hurt
    const saving = hurt && SPECIALS.some((id) => moves[id].heal && !affordable.includes(id)) && r.chance(p.special + 0.2);
    const special = (want: (id: SpecialId) => boolean, chance = p.special): boolean => {
      const list = affordable.filter(want);
      if (saving || !list.length || !r.chance(chance)) return false;
      const id = r.pick(list);
      this.plan = [{ mask: Btn.SPECIAL | (id === 'sp1' ? fwd : id === 'sp2' ? Btn.DOWN : 0), frames: 1 }];
      return true;
    };
    if ((down || dist > 2) && special((id) => !!moves[id].heal, p.special * 1.6)) return;
    if (down && special((id) => !!moves[id].buff, p.special * 1.2)) return;
    // now and then without any preparation, beginners more often
    if (!down && moves.ult && f.energy >= C.ULT_COST && dist < moves.ult.hits[0].box.x1 - 0.3 && r.chance(0.04)) { this.plan = [{ mask: TOKEN_INPUT.UL, frames: 1 }]; return; }
    if (down && dist < 2) {
      this.plan = r.chance(0.5) ? [{ mask: back, frames: 18 }] : [{ mask: 0, frames: 14 }];
      return;
    }
    if (dist > 2.6) {
      if (special((id) => !!moves[id].projectile || !!moves[id].heal || !!moves[id].buff)) return;
      if (r.chance(p.aggression * 0.35)) this.plan = [{ mask: fwd, frames: 3 }, { mask: 0, frames: 3 }, { mask: fwd, frames: 22 }];
      else this.plan = [{ mask: r.chance(0.82) ? fwd : back, frames: Math.round(r.range(14, 34)) }];
      return;
    }
    if (dist > 1.35) {
      if (special((id) => { const m = moves[id]; return !!m.projectile || !!m.teleport || (m.drive ?? []).some((d) => d.vx > 0.08) || !!m.leap; })) return;
      const x = r.next();
      if (x < p.aggression * 0.3) this.plan = [{ mask: Btn.UP | fwd, frames: 2 }, { mask: r.chance(0.5) ? Btn.HK : Btn.HP, frames: 1 }];
      else if (x < p.aggression * 0.45) this.plan = [{ mask: Btn.HK, frames: 1 }];
      else if (x < 0.9) this.plan = [{ mask: fwd, frames: Math.round(r.range(8, 20)) }];
      else this.plan = [{ mask: back, frames: Math.round(r.range(8, 22)) }];
      return;
    }
    // close range
    if (!r.chance(lerp(0.55, 1, p.aggression))) { this.plan = [{ mask: r.chance(0.6) ? back : Btn.BLOCK, frames: Math.round(r.range(8, 20)) }]; return; }
    if (special((id) => { const m = moves[id]; return m.hits.length > 0 || !!m.counterWindow || !!m.projectile; })) return;
    if (r.chance(0.14)) { this.plan = [{ mask: Btn.GRAB, frames: 1 }]; return; }
    const usable = this.def.routes.filter((q) => q.seq.length <= p.route && !/^(j|CT|SP|GR)/.test(q.seq[0]));
    if (usable.length && r.chance(lerp(0.4, 0.9, p.aggression))) {
      const seq = [...r.pick(usable).seq];
      this.plan = [{ mask: this.token(seq.shift()!, fwd), frames: 1 }];
      this.route = seq;
      this.routeWait = 5;
      return;
    }
    this.plan = [{ mask: this.token(r.pick(['LP', 'LK', 'HP', 'HK', 'dLK', 'dHK', 'dHP'] as const), fwd), frames: 1 }];
  }

  private token(t: Token, fwd: number): number {
    return t === 'SP' && this.rng.chance(0.4) ? TOKEN_INPUT.SP | fwd : TOKEN_INPUT[t];
  }
}
