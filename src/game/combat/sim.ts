/**
 * Fixed-step fight simulation.
 *
 * Pure and deterministic: the next state depends only on the previous state, two input integers and
 * the static fighter definitions. No Date, Math.random, trigonometry or rendering imports. That is
 * what makes replays, headless tests and (later) rollback netcode possible.
 */
import { TOKEN_MOVE, moveLength } from './baseMoves';
import { activeHits, contactPoint, hurtboxes, overlaps, projectileBox, toWorld } from './boxes';
import * as C from './constants';
import { enter, isActionable, isComboState } from './stateMachine';
import {
  Btn, type FighterDef, type FighterState, type HitDef, type MatchState, type MoveDef, type Phase, type Projectile, type SimEnv, type SimEvent, type Token,
} from './types';

const BITS = [Btn.LEFT, Btn.RIGHT, Btn.UP, Btn.DOWN, Btn.LP, Btn.HP, Btn.LK, Btn.HK, Btn.BLOCK, Btn.DODGE, Btn.SPECIAL, Btn.GRAB, Btn.SKIP];
const NEVER = 99;
const DOUBLE_TAP = 16;
const bitIndex = (b: number): number => BITS.indexOf(b as (typeof BITS)[number]);

export function createFighter(def: FighterDef, side: 0 | 1, hpRatio = 1, energy: number = C.ENERGY_START, boss = false): FighterState {
  const maxHp = Math.round(def.stats.maxHp * (boss ? C.BOSS_HP : 1));
  return {
    x: side === 0 ? -C.START_X : C.START_X, y: 0, vx: 0, vy: 0, facing: side === 0 ? 1 : -1,
    state: 'IDLE', sf: 0, crouch: false, dir: 0, side: 0, move: null, mf: 0, contact: 0, contactAt: 0, hitMask: 0,
    hp: Math.max(1, Math.round(maxHp * hpRatio)), maxHp, energy, stun: 0, heavyHit: false,
    chain: '', chainTimer: 0, comboHits: 0, comboDmg: 0, juggle: 0, buffAtk: 0, buffDef: 0, fury: boss ? -1 : 0, lag: 0, prevInput: 0,
    buf: BITS.map(() => NEVER), great: false, tapF: NEVER, dash: false,
  };
}

export function createMatch(env: SimEnv, phase: Phase = 'intro'): MatchState {
  const hp = env.rules.startHp ?? [1, 1], boss = env.rules.boss;
  return {
    frame: 0, phase, pf: 0, round: 1, wins: [0, 0], timer: env.rules.time * C.FPS, freeze: 0, flash: 0, flashBy: 0,
    f: [createFighter(env.def[0], 0, hp[0], env.rules.startEnergy, boss?.[0]), createFighter(env.def[1], 1, hp[1], env.rules.startEnergy, boss?.[1])],
    proj: [], nextId: 1, winner: -1, roundWinner: -1, finisher: null, events: [],
  };
}

/** Cheap deep copy, needed every frame by rollback and by the renderer's interpolation. */
export function cloneState(s: MatchState): MatchState {
  return {
    ...s,
    wins: [s.wins[0], s.wins[1]],
    f: [{ ...s.f[0], buf: s.f[0].buf.slice() }, { ...s.f[1], buf: s.f[1].buf.slice() }],
    proj: s.proj.map((p) => ({ ...p })),
    finisher: s.finisher ? { ...s.finisher } : null,
    events: s.events.slice(),
  };
}

/** FNV-1a, 32 bits. */
export function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
/** Checksum of a match, used to detect desyncs. Events are derived data and excluded. */
export function hashState(s: MatchState): number { return hashText(JSON.stringify({ ...s, events: 0 })); }

const other = (i: 0 | 1): 0 | 1 => (i === 0 ? 1 : 0);
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

function setPhase(s: MatchState, p: Phase) {
  s.phase = p;
  s.pf = 0;
  s.events.push({ t: 'phase', phase: p, round: s.round });
}

// ------------------------------------------------------------------ input
function readInput(f: FighterState, input: number, frozen: boolean) {
  const pressed = input & ~f.prevInput;
  const age = frozen ? 0 : 1; // hit-stop must not eat buffered inputs
  for (let i = 0; i < BITS.length; i++) f.buf[i] = pressed & BITS[i] ? 0 : Math.min(NEVER, f.buf[i] + age);
  // both buttons need not come in the same picture, and the wish stays when they are let go before the fighter is free
  if (pressed & Btn.SPECIAL) f.great = (input & Btn.BLOCK) !== 0;
  else if (pressed & Btn.BLOCK && buffered(f, Btn.SPECIAL, 4)) f.great = true;
  const fwd = f.facing > 0 ? Btn.RIGHT : Btn.LEFT;
  if (!(input & fwd)) f.dash = false;
  else if (pressed & fwd && f.tapF < DOUBLE_TAP) f.dash = true;
  f.tapF = pressed & fwd ? 0 : Math.min(NEVER, f.tapF + age);
  f.prevInput = input;
}

const buffered = (f: FighterState, b: number, n = C.BUFFER): boolean => f.buf[bitIndex(b)] <= n;
const consume = (f: FighterState, b: number) => { f.buf[bitIndex(b)] = NEVER; };

interface Request { token: Token; id: string; button: number }
/** block + special = ultimate */
const ultimate = (f: FighterState): boolean => f.great && buffered(f, Btn.SPECIAL);

function requested(f: FighterState, input: number): Request | null {
  const down = (input & Btn.DOWN) !== 0;
  const side = (input & (Btn.LEFT | Btn.RIGHT)) !== 0;
  if (f.y > 0) {
    if (buffered(f, Btn.HP) || buffered(f, Btn.LP)) return { token: 'jP', id: 'jp', button: buffered(f, Btn.HP) ? Btn.HP : Btn.LP };
    if (buffered(f, Btn.HK) || buffered(f, Btn.LK)) return { token: 'jK', id: 'jk', button: buffered(f, Btn.HK) ? Btn.HK : Btn.LK };
    return null;
  }
  if (ultimate(f)) return { token: 'UL', id: 'ult', button: Btn.SPECIAL };
  if (buffered(f, Btn.GRAB)) return { token: 'GR', id: 'grab', button: Btn.GRAB };
  if (buffered(f, Btn.SPECIAL)) return { token: 'SP', id: down ? 'sp2' : side ? 'sp1' : 'sp0', button: Btn.SPECIAL };
  const table: [number, Token, Token][] = [[Btn.HK, 'HK', 'dHK'], [Btn.HP, 'HP', 'dHP'], [Btn.LK, 'LK', 'dLK'], [Btn.LP, 'LP', 'dLP']];
  for (const [b, stand, crouch] of table) {
    if (!buffered(f, b)) continue;
    const token = down ? crouch : stand;
    return { token, id: TOKEN_MOVE[token as keyof typeof TOKEN_MOVE], button: b };
  }
  return null;
}

// ------------------------------------------------------------------ moves
function startMove(s: MatchState, i: 0 | 1, id: string, def: FighterDef) {
  const f = s.f[i], m = def.moves[id];
  enter(f, 'ATTACKING');
  f.move = id;
  f.mf = 0;
  f.contact = 0;
  f.contactAt = 0;
  f.hitMask = 0;
  f.crouch = !!m.crouch;
  f.vx = f.y > 0 ? f.vx : 0;
  if (m.cost) f.energy -= m.cost;
  s.events.push({ t: 'move', who: i, id });
  if (m.flash) { s.flash = m.flash; s.flashBy = i; s.events.push({ t: 'ultimate', who: i, id }); }
  else if (m.kind === 'special') s.events.push({ t: 'special', who: i, id });
}

/** Starts a move without a button being pressed, whatever the fighter is doing. Only the skill lab does this; a fight goes by its inputs. */
export function perform(s: MatchState, i: 0 | 1, id: string, env: SimEnv): void { s.events = []; startMove(s, i, id, env.def[i]); }

/** Starts the requested move if energy and combo rules allow it. `cancel` = we are interrupting another move. */
function tryMove(s: MatchState, i: 0 | 1, input: number, def: FighterDef, cancel: boolean): boolean {
  const f = s.f[i];
  const req = requested(f, input);
  if (!req) return false;
  const live = f.chainTimer > 0 ? f.chain : '';
  const next = live ? `${live},${req.token}` : req.token;
  let id = req.id, chain: string = req.token, name: string | null = null;
  const route = live ? def.routes.filter((r) => { const q = r.seq.join(','); return q === next || q.startsWith(`${next},`); }) : [];
  if (route.length) {
    chain = next;
    const done = route.find((r) => r.seq.join(',') === next);
    if (done) { name = done.name; if (done.ender) id = done.ender.id; }
    else if (req.token === 'LP') id = next.split(',').length % 2 === 0 ? 'lp2' : 'lp3';
    if (done && !done.ender && req.token === 'LP') id = 'lp3';
  } else if (cancel) {
    // outside a route only a normal attack may be cancelled, and only into a special or the ultimate
    const kind = def.moves[f.move!].kind;
    if ((req.token !== 'SP' && req.token !== 'UL') || (kind !== 'light' && kind !== 'heavy') || !f.contact) return false;
  }
  const m = def.moves[id];
  // only one can have the floor
  if (m.flash && s.flash > 0) return false;
  if (m.cost && f.energy < m.cost) {
    consume(f, req.button);
    s.events.push({ t: 'noenergy', who: i });
    return false;
  }
  consume(f, req.button);
  startMove(s, i, id, def);
  f.chain = chain;
  f.chainTimer = moveLength(m) + 10;
  if (name && s.f[other(i)].state !== 'IDLE' && isComboState(s.f[other(i)].state)) s.events.push({ t: 'combo', who: i, name });
  return true;
}

function faceOpponent(f: FighterState, o: FighterState) {
  const dx = o.x - f.x;
  if (dx !== 0) f.facing = dx > 0 ? 1 : -1;
}

function neutral(f: FighterState) {
  if (f.state !== 'IDLE') enter(f, 'IDLE');
  f.crouch = false;
  f.dir = f.side = 0;
  f.vx = 0;
}
/** Up or down alone turns a dodge into a side step. */
const aside = (input: number): -1 | 0 | 1 => (input & (Btn.LEFT | Btn.RIGHT) ? 0 : input & Btn.UP ? -1 : input & Btn.DOWN ? 1 : 0);

/** Neutral decision making: which state follows from the held and buffered buttons. */
function control(s: MatchState, i: 0 | 1, input: number, env: SimEnv) {
  const f = s.f[i], o = s.f[other(i)], def = env.def[i];
  faceOpponent(f, o);
  if (f.lag > 0) { f.lag--; if (f.lag > 0 || f.state !== 'IDLE') { if (f.state !== 'IDLE') neutral(f); return; } }
  const fwd = f.facing > 0 ? Btn.RIGHT : Btn.LEFT, back = f.facing > 0 ? Btn.LEFT : Btn.RIGHT;
  const go = (st: 'IDLE' | 'WALKING' | 'RUNNING' | 'CROUCHING' | 'BLOCKING') => { if (f.state !== st) enter(f, st); };

  // block + light punch = counter stance
  if (input & Btn.BLOCK && buffered(f, Btn.LP, 4)) {
    consume(f, Btn.LP);
    startMove(s, i, 'counter', def);
    f.chain = '';
    return;
  }
  if (buffered(f, Btn.DODGE)) {
    consume(f, Btn.DODGE);
    enter(f, 'DODGING');
    f.crouch = false;
    f.side = aside(input);
    f.dir = f.side ? 0 : input & fwd ? 1 : -1;
    if (f.side) consume(f, Btn.UP);
    s.events.push({ t: 'dodge', who: i });
    return;
  }
  if ((!(input & Btn.BLOCK) || ultimate(f)) && tryMove(s, i, input, def, false)) return;
  if (input & Btn.BLOCK) {
    go('BLOCKING');
    f.crouch = (input & Btn.DOWN) !== 0;
    f.vx = 0;
    return;
  }
  if (buffered(f, Btn.UP, 3)) {
    consume(f, Btn.UP);
    enter(f, 'JUMPING');
    f.crouch = false;
    f.dir = input & fwd ? 1 : input & back ? -1 : 0;
    f.vx = 0;
    return;
  }
  if (input & Btn.DOWN) { go('CROUCHING'); f.crouch = true; f.vx = 0; return; }
  f.crouch = false;
  if (input & fwd && !(input & back)) {
    const run = f.dash;
    go(run ? 'RUNNING' : 'WALKING');
    f.dir = 1;
    f.vx = f.facing * (run ? def.stats.run : def.stats.walk);
  } else if (input & back && !(input & fwd)) {
    go('WALKING');
    f.dir = -1;
    f.vx = -f.facing * def.stats.back;
  } else neutral(f);
}

function stepMove(s: MatchState, i: 0 | 1, input: number, env: SimEnv) {
  const f = s.f[i], o = s.f[other(i)], def = env.def[i], m = def.moves[f.move!];
  const len = moveLength(m);
  f.mf++;
  if (f.y <= 0 && m.kind !== 'air') {
    let vx = 0;
    for (const d of m.drive ?? []) if (f.mf >= d.from && f.mf < d.to) vx = d.vx;
    // nobody runs on into an opponent they can already reach
    const next = m.kind === 'grab' ? undefined : m.hits.find((h) => f.mf < h.at + h.dur), way = (o.x - f.x) * f.facing;
    if (next && way > 0 && o.y < 1) vx = Math.min(vx, Math.max(0, way - next.box.x1 * C.CLOSE_ENOUGH));
    f.vx = f.facing * vx;
  }
  if (m.leap && f.mf >= m.leap.at) {
    const { at, vy, vx, onto } = m.leap, start = f.mf === at;
    if (start) { f.vy = vy; f.vx = f.facing * vx; f.y = 0.001; }
    // whoever wants to land on somebody goes along with them on the way up; from the top on the way is fixed
    if (onto && (start || (f.vy > 0 && f.contact === 0 && f.state === 'ATTACKING'))) f.vx = f.facing * clamp(((o.x - f.x) * f.facing) / Math.max(1, at + onto - f.mf), 0, vx);
  }
  if (m.hits.length && f.mf === Math.max(1, m.hits[0].at - 3)) s.events.push({ t: 'whiff', who: i, heavy: m.kind !== 'light', kick: /k/.test(m.id) || /kick/.test(m.anim) });
  if (m.teleport && f.mf === m.teleport.at) {
    const side = o.x - f.x >= 0 ? 1 : -1;
    f.x = clamp(o.x + side * m.teleport.behind, -C.STAGE_HALF, C.STAGE_HALF);
    // cornered opponents are switched in front of the wall instead
    if (Math.abs(f.x - o.x) < C.BODY_HALF * 2) f.x = o.x - side * m.teleport.behind;
    faceOpponent(f, o);
    s.events.push({ t: 'teleport', who: i });
  }
  if (m.heal && f.mf === m.heal.at) { f.hp = Math.min(f.maxHp, f.hp + m.heal.hp); s.events.push({ t: 'heal', who: i }); }
  if (m.buff && f.mf === m.buff.at) {
    if (m.buff.stat === 'attack') f.buffAtk = m.buff.frames; else f.buffDef = m.buff.frames;
    s.events.push({ t: 'buff', who: i });
  }
  const p = m.projectile;
  if (m.shock && f.mf === m.hits[0].at) s.events.push({ t: 'shock', who: i });
  if (p && f.mf === p.at) {
    const pr: Projectile = {
      id: s.nextId++, owner: i, move: m.id, x: p.overTarget ? o.x : f.x + f.facing * p.x, y: p.y, vx: p.vx * f.facing, vy: p.vy,
      life: p.life, age: 0, hitsLeft: p.hits ?? 1, cool: 0, dir: f.facing,
    };
    s.proj.push(pr);
    s.events.push({ t: 'spawn', id: pr.id });
  }
  if (m.kind === 'throw' && f.mf === C.THROW_HIT) resolveThrow(s, i, env);

  // an ultimate that has met nobody is over at once
  if (m.flash && f.contact === 0 && f.mf === m.hits[0].at + m.hits[0].dur) f.mf = m.startup + m.active;

  if (m.kind === 'air' || (m.leap && f.mf >= m.leap.at)) {
    if (f.y <= 0) land(s, i);
    return;
  }
  if (f.mf >= len) {
    if (m.crouch && input & Btn.DOWN) { enter(f, 'CROUCHING'); f.vx = 0; return; }
    neutral(f);
    return;
  }
  // cancel window: right after contact; light strings may also continue on whiff
  const after = m.startup + m.active;
  const onContact = f.contact > 0 && f.mf > f.contactAt + 1;
  const onWhiff = m.kind === 'light' && f.mf >= after && f.mf <= after + 7;
  if ((onContact || onWhiff) && f.mf < len - 1 && m.kind !== 'throw' && m.kind !== 'special') tryMove(s, i, input, def, true);
}

function land(s: MatchState, i: 0 | 1) {
  const f = s.f[i];
  f.y = 0; f.vy = 0; f.vx = 0;
  const contact = f.state === 'ATTACKING' && f.contact > 0;
  neutral(f);
  f.lag = contact ? 1 : C.LAND_LAG;
  if (contact) f.chainTimer = 14;
  s.events.push({ t: 'land', who: i });
}

/** A boss with little health left tears loose, once per round. In the air, on the ground and in a grip it has to wait. */
function flareUp(s: MatchState, i: 0 | 1, def: FighterDef): boolean {
  const f = s.f[i];
  if (f.fury >= 0 || s.phase !== 'fight' || f.hp <= 0 || f.hp > f.maxHp * C.FURY_AT || f.y > 0) return false;
  if (!isActionable(f.state) && f.state !== 'HITSTUN' && f.state !== 'BLOCKSTUN' && !(f.state === 'ATTACKING' && f.move !== 'throw')) return false;
  if (s.f[other(i)].move === 'ult') return false;
  if (f.state !== 'ATTACKING') neutral(f);
  faceOpponent(f, s.f[other(i)]);
  f.fury = C.FURY_FRAMES;
  f.energy = C.ENERGY_MAX;
  f.chain = ''; f.chainTimer = 0;
  s.events.push({ t: 'fury', who: i });
  startMove(s, i, 'fury', def);
  s.freeze = 20;
  return true;
}

// ------------------------------------------------------------------ per-frame fighter update
function act(s: MatchState, i: 0 | 1, input: number, env: SimEnv) {
  const f = s.f[i], def = env.def[i];
  f.sf++;
  if (f.chainTimer > 0 && --f.chainTimer === 0) f.chain = '';
  if (f.buffAtk > 0) f.buffAtk--;
  if (f.buffDef > 0) f.buffDef--;
  if (f.fury > 0) f.fury--;
  if (s.phase === 'fight') f.energy = Math.min(C.ENERGY_MAX, f.energy + C.ENERGY_REGEN * def.stats.energyGain);
  if (f.fury < 0 && flareUp(s, i, def)) return;

  switch (f.state) {
    case 'IDLE': case 'WALKING': case 'RUNNING': case 'CROUCHING': case 'BLOCKING':
      control(s, i, input, env);
      break;
    case 'JUMPING':
      if (f.y <= 0 && f.sf <= C.JUMP_SQUAT) {
        if (f.sf === C.JUMP_SQUAT) {
          f.vy = C.JUMP_VY; f.vx = f.facing * f.dir * C.JUMP_VX; f.y = 0.001;
          s.events.push({ t: 'jump', who: i });
        }
      } else if (f.y <= 0) land(s, i);
      else if (f.sf > C.JUMP_SQUAT + 3) tryMove(s, i, input, def, false);
      break;
    case 'DODGING': {
      const t = f.sf;
      // the direction may come a moment after the button
      if (!f.side && t <= 4 && aside(input)) { f.side = aside(input); f.dir = 0; consume(f, Btn.UP); }
      f.vx = f.facing * f.dir * (t < 16 ? C.DODGE_VX : t < 21 ? C.DODGE_VX * 0.35 : 0);
      if (t >= C.DODGE_FRAMES) neutral(f);
      break;
    }
    case 'ATTACKING':
      stepMove(s, i, input, env);
      break;
    case 'HITSTUN':
      f.vx *= 0.86;
      if (f.sf >= f.stun) neutral(f);
      break;
    case 'BLOCKSTUN':
      f.vx *= 0.84;
      f.crouch = (input & Btn.DOWN) !== 0;
      if (f.sf >= f.stun) { if (input & Btn.BLOCK) enter(f, 'BLOCKING'); else neutral(f); f.vx = 0; }
      break;
    case 'GRABBED': {
      const o = s.f[other(i)];
      f.x = o.x + o.facing * 0.62;
      f.vx = 0;
      if (f.sf <= C.THROW_TECH && buffered(f, Btn.GRAB, 5) && s.phase === 'fight') {
        s.events.push({ t: 'tech' });
        neutral(f); neutral(o);
        f.lag = 8; o.lag = 8;
        f.x += o.facing * 0.35; o.x -= o.facing * 0.35;
      } else if (o.move !== 'throw') neutral(f);
      break;
    }
    case 'LAUNCHED':
      if (f.y <= 0 && f.sf > 2) {
        f.y = 0; f.vy = 0; f.vx *= 0.35;
        enter(f, f.hp <= 0 && s.phase !== 'finish' ? 'DEFEAT' : 'KNOCKDOWN');
        s.events.push({ t: 'fall', who: i });
      }
      break;
    case 'KNOCKDOWN': {
      f.vx *= 0.85;
      const quick = f.sf > 12 && (buffered(f, Btn.DODGE, 4) || buffered(f, Btn.UP, 4));
      if (f.sf >= def.stats.knockdown || quick) { enter(f, 'GETTING_UP'); f.vx = 0; f.juggle = 0; s.events.push({ t: 'getup', who: i }); }
      break;
    }
    case 'GETTING_UP':
      if (f.sf >= def.stats.getup) {
        faceOpponent(f, s.f[other(i)]);
        if (f.hp <= 0) enter(f, 'DIZZY'); else neutral(f);
      }
      break;
    case 'DEFEAT':
      f.vx *= 0.85;
      break;
    case 'DIZZY': case 'VICTORY':
      f.vx = 0;
      break;
  }
}

function integrate(f: FighterState) {
  if (f.y > 0) {
    f.y += f.vy;
    f.vy -= C.GRAVITY * (f.state === 'LAUNCHED' ? 1 + f.juggle * 0.1 : 1);
    if (f.y < 0) f.y = 0;
  }
  f.x += f.vx;
}

/** Whoever flies lies across and needs room for the legs; somebody whose blow has been caught needs it for the arm that is held. */
const roomFor = (f: FighterState, o: FighterState): number => (f.state === 'LAUNCHED' && o.state !== 'LAUNCHED' ? C.FLY_ROOM : f.state === 'HITSTUN' && o.state === 'ATTACKING' && o.chain === 'CT' ? C.CATCH_ROOM : 0);

/** Height above which two fighters pass each other. Whoever comes down to land on somebody who crouches has to get lower for that. */
function clearance(s: MatchState, env: SimEnv): number {
  for (const i of [0, 1] as const) {
    const f = s.f[i], o = s.f[other(i)];
    if (o.crouch && f.y > 0 && f.state === 'ATTACKING' && f.contact === 0 && env.def[i].moves[f.move!].leap?.onto) return 0.7;
  }
  return 1.15;
}

/** Keeps bodies apart, inside the stage and inside the camera frame. */
function separate(s: MatchState, env: SimEnv) {
  const [a, b] = s.f;
  const pass = a.state === 'DODGING' || b.state === 'DODGING' || a.state === 'GRABBED' || b.state === 'GRABBED'
    || a.state === 'KNOCKDOWN' || b.state === 'KNOCKDOWN' || a.state === 'DEFEAT' || b.state === 'DEFEAT';
  const apartY = Math.abs(a.y - b.y) > clearance(s, env);
  if (!pass && !apartY) {
    const dx = b.x - a.x, min = C.BODY_HALF * 2 + 0.04;
    const dist = Math.abs(dx);
    if (dist < min) {
      const dir = dx > 0 || (dx === 0 && a.facing > 0) ? 1 : -1;
      const push = (min - dist) / 2;
      a.x -= dir * push; b.x += dir * push;
    }
  }
  // they are carried on a little until there is as much room as they need
  const f = roomFor(a, b) ? a : b, o = f === a ? b : a, dx = f.x - o.x, room = roomFor(f, o) - Math.abs(dx);
  if (room > 0 && !pass) {
    const way = (dx > 0 || (dx === 0 && o.facing > 0) ? 1 : -1) * Math.min(0.03, room * 0.2);
    if (Math.abs(f.x + way) > C.STAGE_HALF) o.x -= way; else f.x += way;
  }
  for (const f of s.f) f.x = clamp(f.x, -C.STAGE_HALF, C.STAGE_HALF);
  if (!pass && !apartY) {
    const dx = b.x - a.x, min = C.BODY_HALF * 2 + 0.04;
    if (Math.abs(dx) < min) {
      // someone stands at the wall: move the other one
      const dir = dx >= 0 ? 1 : -1;
      if (Math.abs(a.x) >= C.STAGE_HALF) b.x = a.x + dir * min; else if (Math.abs(b.x) >= C.STAGE_HALF) a.x = b.x - dir * min;
    }
  }
  const gap = b.x - a.x;
  if (Math.abs(gap) > C.MAX_SEPARATION) {
    const over = (Math.abs(gap) - C.MAX_SEPARATION) / 2 * (gap > 0 ? 1 : -1);
    a.x += over; b.x -= over;
  }
}

// ------------------------------------------------------------------ hits
function invulnerable(f: FighterState, def: FighterDef): boolean {
  if (f.state === 'KNOCKDOWN' || f.state === 'GETTING_UP' || f.state === 'DEFEAT' || f.state === 'VICTORY' || f.state === 'GRABBED') return true;
  if (f.state === 'DODGING') return f.sf >= C.DODGE_INVULN[0] && f.sf <= C.DODGE_INVULN[1];
  if (f.state === 'LAUNCHED' && f.juggle >= C.MAX_JUGGLE) return true;
  if (f.state === 'ATTACKING' && f.move) {
    const m = def.moves[f.move];
    if (m.invuln && f.mf >= m.invuln[0] && f.mf <= m.invuln[1]) return true;
  }
  return false;
}

const inWindow = (w: [number, number] | undefined, f: number): boolean => !!w && f >= w[0] && f <= w[1];

type HitLike = Omit<HitDef, 'at' | 'dur' | 'box'>;
interface Contact { by: 0 | 1; h: HitLike; m: MoveDef; x: number; y: number; proj?: Projectile }

function canBlock(f: FighterState, h: HitLike): boolean {
  if (f.y > 0 || (f.state !== 'BLOCKING' && f.state !== 'BLOCKSTUN')) return false;
  if (h.level === 'low') return f.crouch;
  if (h.level === 'overhead') return !f.crouch;
  return true;
}

/** `paid`: an ultimate has used up the bar and does not begin to fill it again. */
function applyDamage(s: MatchState, by: 0 | 1, dmg: number, env: SimEnv, paid = false) {
  const v = s.f[other(by)];
  v.hp = Math.max(0, v.hp - dmg);
  const a = s.f[by];
  if (!paid) a.energy = Math.min(C.ENERGY_MAX, a.energy + dmg * 0.11 * env.def[by].stats.energyGain);
  v.energy = Math.min(C.ENERGY_MAX, v.energy + dmg * 0.07 * env.def[other(by)].stats.energyGain);
}

function resolve(s: MatchState, c: Contact, env: SimEnv) {
  const a = s.f[c.by], vi = other(c.by), v = s.f[vi], vd = env.def[vi], ad = env.def[c.by];
  const dir = c.proj ? c.proj.dir : a.facing;
  const mark = (r: 1 | 2) => {
    if (c.proj) return;
    a.contact = r; a.contactAt = a.mf;
    const off = c.m.leap?.off;
    if (off) { a.vy = off.vy; a.vx = a.facing * off.vx; }
  };

  // counter stance catches strikes (not grabs or projectiles)
  const vm = v.state === 'ATTACKING' && v.move ? vd.moves[v.move] : null;
  if (vm?.counterWindow && inWindow(vm.counterWindow, v.mf) && !c.proj && !c.m.flash) {
    a.vx = 0;
    if (a.y > 0) { a.y = 0; a.vy = 0; }
    enter(a, 'HITSTUN');
    a.stun = 34; a.heavyHit = true; a.crouch = false;
    s.f[vi].energy = Math.min(C.ENERGY_MAX, v.energy + 8);
    faceOpponent(v, a);
    startMove(s, vi, vm.counterInto!, vd);
    v.chain = 'CT';
    v.chainTimer = 60;
    v.comboHits = 0; v.comboDmg = 0;
    s.freeze = 14;
    s.events.push({ t: 'parry', who: vi });
    return;
  }

  if (canBlock(v, c.h)) {
    mark(2);
    const chip = c.m.kind === 'special' ? Math.round(c.h.dmg * 0.12 * vd.stats.dmgIn) : 0;
    v.hp = Math.max(s.phase === 'fight' ? 1 : 0, v.hp - chip);
    const crouch = v.crouch;
    enter(v, 'BLOCKSTUN');
    v.crouch = crouch;
    v.stun = c.h.blockstun;
    v.vx = dir * c.h.pushBlock;
    if (Math.abs(v.x) >= C.STAGE_HALF - 0.05 && !c.proj && a.y <= 0) a.x -= dir * c.h.pushBlock * 3;
    v.energy = Math.min(C.ENERGY_MAX, v.energy + 1.5);
    s.freeze = Math.max(s.freeze, Math.round(c.h.stop * 0.6));
    s.events.push({ t: 'block', by: c.by, move: c.m.id, x: c.x, y: c.y, fx: c.h.fx });
    return;
  }

  mark(1);
  const wasCombo = isComboState(v.state);
  a.comboHits = wasCombo ? a.comboHits + 1 : 1;
  if (!wasCombo) a.comboDmg = 0;
  const scale = Math.max(ad.stats.minScale, c.m.flash ? C.ULT_SCALE : 0, 1 - ad.stats.decay * (a.comboHits - 1));
  const punish = v.state === 'ATTACKING' && !wasCombo;
  let dmg = c.h.dmg * scale * ad.stats.dmgOut * vd.stats.dmgIn * (punish ? 1.12 : 1);
  if (a.buffAtk > 0) dmg *= C.BUFF_ATK;
  if (a.fury > 0) dmg *= C.FURY_ATK;
  if (v.buffDef > 0) dmg *= C.BUFF_DEF;
  dmg = Math.max(1, Math.round(dmg));
  // nobody goes down before the last blow of an ultimate
  if (c.m.flash && c.h !== c.m.hits[c.m.hits.length - 1]) dmg = Math.min(dmg, Math.max(0, v.hp - 1));
  if (c.m.drain) v.energy = Math.max(0, v.energy - c.m.drain);

  const armored = vm && inWindow(vm.armor, v.mf) && v.hp > dmg && !c.m.flash;
  applyDamage(s, c.by, dmg, env, !!c.m.flash);
  a.comboDmg += dmg;
  if (armored) {
    s.freeze = Math.max(s.freeze, 5);
    s.events.push({ t: 'armor', who: vi, x: c.x, y: c.y });
    return;
  }
  const heavy = c.m.kind !== 'light';
  const launch = c.h.launch ?? 0;
  const air = v.y > 0 || v.state === 'LAUNCHED';
  v.heavyHit = heavy;
  // nobody turns round while somebody stands on their shoulders
  if (v.state !== 'DIZZY' && !c.m.leap?.onto) faceOpponent(v, a);
  if (launch > 0 || air) {
    v.juggle = v.state === 'LAUNCHED' ? v.juggle + 1 : 0;
    enter(v, 'LAUNCHED');
    v.crouch = false;
    v.vy = launch > 0 ? launch * (1 - v.juggle * 0.09) : 0.085;
    v.vx = dir * (launch > 0 ? c.h.push : Math.min(c.h.push, 0.05));
    v.y = Math.max(v.y, 0.001);
  } else {
    const crouch = v.crouch;
    enter(v, 'HITSTUN');
    v.crouch = crouch && c.h.level === 'low';
    v.stun = Math.max(9, Math.round(c.h.hitstun - (a.comboHits - 1) * 0.7 + (punish ? 3 : 0)));
    v.vx = dir * c.h.push;
    if (Math.abs(v.x) >= C.STAGE_HALF - 0.05 && !c.proj && a.y <= 0) a.x -= dir * c.h.push * 2.5;
  }
  s.freeze = Math.max(s.freeze, c.h.stop);
  s.events.push({ t: 'hit', by: c.by, move: c.m.id, x: c.x, y: c.y, fx: c.h.fx, dmg, heavy, level: c.h.level, counter: punish });
}

function resolveThrow(s: MatchState, i: 0 | 1, env: SimEnv) {
  const v = s.f[other(i)], a = s.f[i], m = env.def[i].moves.throw, h = m.hits[0];
  if (v.state !== 'GRABBED') return;
  a.hitMask = 1;
  resolve(s, { by: i, h, m, x: v.x, y: 1.1 }, env);
}

function strikes(s: MatchState, env: SimEnv) {
  const found: Contact[] = [];
  const grabs: (0 | 1)[] = [];
  for (const i of [0, 1] as const) {
    const a = s.f[i], v = s.f[other(i)];
    for (const { h, i: hi } of activeHits(a, env.def[i])) {
      const m = env.def[i].moves[a.move!];
      if (m.kind === 'throw') continue;
      const hb = toWorld(h.box, a.x, a.y, a.facing);
      if (invulnerable(v, env.def[other(i)])) continue;
      if (m.kind === 'grab') {
        const ok = v.y <= 0 && !['HITSTUN', 'BLOCKSTUN', 'LAUNCHED', 'JUMPING'].includes(v.state);
        const combo = v.y <= 0 && v.state === 'HITSTUN' && a.chain.endsWith('CT,GR');
        if ((ok || combo) && Math.abs(v.x - a.x) < h.box.x1 + C.BODY_HALF) { a.hitMask |= 1 << hi; grabs.push(i); }
        continue;
      }
      const hurt = hurtboxes(v, env.def[other(i)]).map((b) => toWorld(b, v.x, v.y, v.facing)).find((b) => overlaps(hb, b));
      if (!hurt) continue;
      a.hitMask |= 1 << hi;
      // what reaches across the stage meets the chest, not the middle of a box that is several metres long
      found.push({ by: i, h, m, ...(m.flash ? { x: v.x - a.facing * 0.14, y: v.y + (v.state === 'LAUNCHED' ? 0.7 : v.crouch ? 0.8 : 1.2) } : contactPoint(hb, hurt)) });
      break;
    }
  }
  // a strike beats a grab that connects on the same frame
  if (grabs.length === 2) { s.events.push({ t: 'tech' }); for (const f of s.f) { neutral(f); f.lag = 8; } }
  else if (grabs.length === 1 && !found.some((c) => c.by !== grabs[0])) {
    const i = grabs[0], v = s.f[other(i)];
    if (v.state !== 'GRABBED') {
      v.crouch = false; v.vx = 0;
      if (v.state === 'BLOCKSTUN') enter(v, 'IDLE');
      enter(v, 'GRABBED');
      const chain = s.f[i].chain;
      startMove(s, i, 'throw', env.def[i]);
      s.f[i].chain = chain;
      s.events.push({ t: 'grab', who: i });
    }
  }
  // trades: both contacts were found before either is applied
  for (const c of found) resolve(s, c, env);
}

function projectiles(s: MatchState, env: SimEnv) {
  for (const p of s.proj) {
    const d = env.def[p.owner].moves[p.move].projectile!;
    p.age++;
    p.life--;
    p.vy -= d.gravity ?? 0;
    p.x += p.vx;
    p.y += p.vy;
    if (p.cool > 0) p.cool--;
    if (d.overTarget && p.y - d.h / 2 <= 0 && p.vy < 0) { p.y = d.h / 2; p.vy = 0; p.life = Math.min(p.life, 12); }
    if (Math.abs(p.x) > C.STAGE_HALF + 1.4) p.life = 0;
    const v = s.f[other(p.owner)];
    if (p.hitsLeft > 0 && p.cool === 0 && p.life > 0 && !invulnerable(v, env.def[other(p.owner)])) {
      const pb = projectileBox(p, d);
      const hurt = hurtboxes(v, env.def[other(p.owner)]).map((b) => toWorld(b, v.x, v.y, v.facing)).find((b) => overlaps(pb, b));
      if (hurt) {
        p.hitsLeft--;
        p.cool = 9;
        resolve(s, { by: p.owner, h: d.hit, m: env.def[p.owner].moves[p.move], proj: p, ...contactPoint(pb, hurt) }, env);
        if (p.hitsLeft === 0 && !d.overTarget) p.life = 0;
      }
    }
  }
  // opposing projectiles cancel each other out
  for (const a of s.proj) for (const b of s.proj) {
    if (a.owner >= b.owner || a.life <= 0 || b.life <= 0) continue;
    const da = env.def[a.owner].moves[a.move].projectile!, db = env.def[b.owner].moves[b.move].projectile!;
    if (overlaps(projectileBox(a, da), projectileBox(b, db))) { a.life = 0; b.life = 0; }
  }
  for (const p of s.proj) if (p.life <= 0) s.events.push({ t: 'expire', id: p.id, x: p.x, y: p.y });
  s.proj = s.proj.filter((p) => p.life > 0);
}

// ------------------------------------------------------------------ rounds
function startRound(s: MatchState, env: SimEnv) {
  const hp = env.rules.startHp ?? [1, 1], boss = env.rules.boss;
  s.f = [createFighter(env.def[0], 0, hp[0], s.f[0].energy, boss?.[0]), createFighter(env.def[1], 1, hp[1], s.f[1].energy, boss?.[1])];
  s.proj = [];
  s.timer = env.rules.time * C.FPS;
  s.freeze = s.flash = 0;
  s.roundWinner = -1;
}

function concludeRound(s: MatchState, winner: -1 | 0 | 1, env: SimEnv) {
  s.roundWinner = winner;
  s.proj = [];
  if (winner >= 0) s.wins[winner as 0 | 1]++;
  if (winner >= 0 && s.wins[winner as 0 | 1] >= env.rules.roundsToWin) s.winner = winner;
}

function settle(s: MatchState) {
  for (const i of [0, 1] as const) {
    const f = s.f[i];
    if (f.y > 0 || f.state === 'DEFEAT' || f.state === 'VICTORY') continue;
    if (s.roundWinner === i && (isActionable(f.state) || f.state === 'HITSTUN') && f.hp > 0) { f.vx = 0; f.crouch = false; enter(f, 'VICTORY'); }
    else if (s.roundWinner !== i && s.roundWinner >= 0 && isActionable(f.state)) { f.vx = 0; f.crouch = false; enter(f, 'DEFEAT'); }
  }
}

function checkKo(s: MatchState, env: SimEnv) {
  const dead = [s.f[0].hp <= 0, s.f[1].hp <= 0];
  if (env.rules.training) {
    for (const i of [0, 1] as const) if (dead[i]) s.f[i].hp = s.f[i].maxHp;
    return;
  }
  if (!dead[0] && !dead[1]) return;
  if (dead[0] && dead[1]) { concludeRound(s, -1, env); for (const f of s.f) knockOut(f); setPhase(s, 'ko'); return; }
  const w: 0 | 1 = dead[1] ? 0 : 1, l = other(w);
  concludeRound(s, w, env);
  s.events.push({ t: 'ko', who: l, perfect: s.f[w].hp >= s.f[w].maxHp });
  if (s.winner >= 0 && env.rules.finishers) {
    // stay on your feet (or get up again) and sway: the winner now has time for a finisher
    const f = s.f[l];
    if (f.state === 'HITSTUN') f.stun = Math.max(f.stun, 26);
    setPhase(s, 'finish');
    return;
  }
  knockOut(s.f[l]);
  setPhase(s, 'ko');
}

function knockOut(f: FighterState) {
  if (f.state === 'DEFEAT') return;
  if (f.state !== 'LAUNCHED') { enter(f, 'LAUNCHED'); f.vy = 0.085; f.vx = -f.facing * 0.05; f.y = Math.max(f.y, 0.001); }
}

function tickTraining(s: MatchState, env: SimEnv) {
  const t = env.rules.training;
  if (!t) return;
  for (const f of s.f) {
    if (t.infiniteEnergy) f.energy = C.ENERGY_MAX;
    const o = s.f[f === s.f[0] ? 1 : 0];
    if (t.regen && f.hp < f.maxHp && isActionable(f.state) && !isComboState(f.state) && f.sf > 40 && o.state !== 'ATTACKING') f.hp = Math.min(f.maxHp, f.hp + 12);
  }
}

/** Advances the match by exactly one frame. Mutates `s`; clone first if the old state is still needed. */
export function step(s: MatchState, inputs: readonly [number, number], env: SimEnv): void {
  const events: SimEvent[] = [];
  s.events = events;
  s.frame++;
  const frozen = s.freeze > 0;
  readInput(s.f[0], inputs[0], frozen);
  readInput(s.f[1], inputs[1], frozen);
  const skip = ((inputs[0] | inputs[1]) & Btn.SKIP) !== 0;
  if (frozen) { s.freeze--; return; }
  // whoever has begun an ultimate has the floor: everybody else holds their breath, the clock too
  if (s.flash > 0) { const f = s.f[s.flashBy]; s.flash--; f.sf++; f.mf++; return; }
  s.pf++;

  switch (s.phase) {
    case 'intro':
      if (s.pf >= C.PHASE_FRAMES.intro || (skip && s.pf > 10)) setPhase(s, 'announce');
      return;
    case 'announce':
      if (s.pf >= C.PHASE_FRAMES.announce) setPhase(s, 'fight');
      return;
    case 'finisher':
      if (s.pf >= C.PHASE_FRAMES.finisher || (skip && s.pf > 12)) {
        const w = s.finisher!.by, l = other(w);
        if (s.f[l].state !== 'DEFEAT') enter(s.f[l], 'DEFEAT');
        if (s.f[w].state !== 'VICTORY') { if (!isActionable(s.f[w].state)) neutral(s.f[w]); enter(s.f[w], 'VICTORY'); }
        setPhase(s, 'over');
      }
      return;
    default: break;
  }

  const live = s.phase === 'fight' || s.phase === 'finish';
  const loser = s.phase === 'finish' ? other(s.winner as 0 | 1) : -1;
  // KO phases ignore input; during "finish" only the winner may act
  const in0 = live && loser !== 0 ? inputs[0] : 0, in1 = live && loser !== 1 ? inputs[1] : 0;

  if (s.phase === 'finish') {
    const w = s.winner as 0 | 1, f = s.f[w], l = s.f[other(w)];
    if (l.hp <= 0 && isActionable(l.state)) { l.vx = 0; l.crouch = false; enter(l, 'DIZZY'); }
    if (l.state === 'DIZZY' && isActionable(f.state) && buffered(f, Btn.SPECIAL) && Math.abs(f.x - l.x) < 3.4) {
      const inp = w === 0 ? in0 : in1;
      const n = env.def[w].stats.finishers;
      const want = inp & Btn.DOWN ? 2 : inp & (Btn.LEFT | Btn.RIGHT) ? 1 : 0;
      s.finisher = { by: w, index: Math.min(want, n - 1) };
      consume(f, Btn.SPECIAL);
      neutral(f);
      f.crouch = false;
      // fixed distance so that the choreography always lines up
      const mid = clamp((f.x + l.x) / 2, -C.STAGE_HALF + 2.2, C.STAGE_HALF - 2.2), side = l.x >= f.x ? 1 : -1;
      f.x = mid - side; l.x = mid + side;
      faceOpponent(f, l); faceOpponent(l, f);
      s.proj = [];
      events.push({ t: 'finisher', by: w, index: s.finisher.index });
      setPhase(s, 'finisher');
      return;
    }
    if (s.pf >= C.PHASE_FRAMES.finish) { if (l.state === 'DIZZY') enter(l, 'DEFEAT'); setPhase(s, 'over'); settle(s); return; }
  }

  act(s, 0, in0, env);
  act(s, 1, in1, env);
  integrate(s.f[0]);
  integrate(s.f[1]);
  separate(s, env);
  if (live) {
    const victim = loser < 0 ? null : s.f[loser as 0 | 1];
    const before = victim?.state;
    strikes(s, env);
    projectiles(s, env);
    // an ordinary last hit instead of a finisher
    if (victim && before === 'DIZZY' && victim.state !== 'DIZZY' && victim.state !== 'GRABBED') { knockOut(victim); setPhase(s, 'ko'); }
  }

  if (s.phase === 'fight') {
    checkKo(s, env);
    tickTraining(s, env);
    if ((s.phase as Phase) === 'fight' && env.rules.time > 0 && --s.timer <= 0) {
      const r0 = s.f[0].hp / s.f[0].maxHp, r1 = s.f[1].hp / s.f[1].maxHp;
      concludeRound(s, r0 === r1 ? -1 : r0 > r1 ? 0 : 1, env);
      setPhase(s, 'ko');
    }
  } else if (s.phase === 'ko') {
    settle(s);
    if (s.pf >= C.PHASE_FRAMES.ko) {
      if (s.winner >= 0) setPhase(s, 'over');
      else { s.round++; startRound(s, env); setPhase(s, 'announce'); }
    }
  } else if (s.phase === 'over') settle(s);
}
