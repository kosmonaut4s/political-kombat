import type { FighterDef, HitFx, MatchState, SimEvent } from '@/game/combat/types';
import { audio, type SfxId } from './AudioManager';
import type { Part } from './recipes/signatures';

const IMPACT: Record<HitFx, SfxId> = { light: 'hitLight', heavy: 'hitHeavy', energy: 'hitEnergy', fire: 'hitFire', wind: 'hitWind', shock: 'hitShock', metal: 'hitMetal' };
/** Damage from which a blow is one of the hardest there are. */
const CRUSH = 95;
/** Whether somebody was last hit hard: then they do not fall, they are thrown down. */
const thrown: [boolean, boolean] = [false, false];
/** Same rule as in the simulation. */
const kicks = (def: FighterDef, id: string) => /k/.test(id) || /kick/.test(def.moves[id]?.anim ?? '');
const other = (i: 0 | 1): 0 | 1 => (i ? 0 : 1);
const PART: Record<string, Part> = { sp0: 'cast0', sp1: 'cast1', sp2: 'cast2' };
const pan = (x: number) => Math.max(-0.8, Math.min(0.8, x / 5));

export interface Voices { hz: [number, number]; def: [FighterDef, FighterDef] }

/** First and last blow of an ultimate, hit or blocked. */
function great(v: Voices, s: MatchState, e: { by: 0 | 1; move: string }): boolean {
  const m = v.def[e.by].moves[e.move], mask = s.f[e.by].hitMask;
  return !!m?.flash && (mask === 1 || ((mask >> (m.hits.length - 1)) & 1) === 1);
}

/** Translates simulation events into sounds. */
export function playFightSounds(events: SimEvent[], s: MatchState, v: Voices) {
  for (const e of events) {
    switch (e.t) {
      case 'hit': {
        const w = other(e.by), p = pan(e.x);
        // the harder, the louder and the deeper
        const kick = kicks(v.def[e.by], e.move), hard = Math.min(1, e.dmg / CRUSH), gain = 0.72 + hard * 0.28, rate = 1.06 - hard * 0.1, body: SfxId = e.heavy ? (kick ? 'hitKickHeavy' : 'hitHeavy') : kick ? 'hitKick' : 'hitLight';
        if (e.fx === 'light' || e.fx === 'heavy') audio.play(body, { pan: p, gain, rate });
        else { audio.play(IMPACT[e.fx], { pan: p, gain }); if (e.heavy) audio.play(body, { pan: p, gain: 0.5, rate }); }
        if (v.def[e.by].moves[e.move]?.kind === 'special') audio.signature(v.def[e.by].id, 'hit', { pan: p, gain: 0.75 });
        if (e.dmg >= CRUSH) audio.play('hitCrush', { pan: p, gain: 0.8 });
        if (e.counter) audio.play('counter', { pan: p, gain: 0.75 });
        thrown[w] = e.heavy;
        if (great(v, s, e)) audio.play('finisherHit', { pan: p, gain: 0.7 });
        if (e.heavy || Math.random() < 0.35) audio.effort(v.hz[w], 'pain', p);
        if (e.heavy && Math.random() < 0.3) audio.play(Math.random() < 0.5 ? 'ooh' : 'cheer', { gain: 0.35 });
        break;
      }
      case 'block': audio.play(/heavy|special/.test(v.def[e.by].moves[e.move]?.kind ?? '') ? 'blockHeavy' : 'block', { pan: pan(e.x) }); if (great(v, s, e)) audio.play('finisherHit', { pan: pan(e.x), gain: 0.45 }); break;
      case 'armor': audio.play('armor', { pan: pan(e.x) }); break;
      case 'whiff': audio.play(e.kick ? 'whiffKick' : e.heavy ? 'whiffHeavy' : 'whiffLight', { pan: pan(s.f[e.who].x) }); break;
      case 'move': {
        const m = v.def[e.who].moves[e.id];
        if (m && (m.kind === 'heavy' || m.kind === 'special')) audio.effort(v.hz[e.who], 'heavy', pan(s.f[e.who].x));
        else if (m && Math.random() < 0.3) audio.effort(v.hz[e.who], 'light', pan(s.f[e.who].x));
        break;
      }
      case 'special': audio.play('special', { pan: pan(s.f[e.who].x), gain: 0.4 }); audio.signature(v.def[e.who].id, PART[e.id] ?? 'cast0', { pan: pan(s.f[e.who].x) }); break;
      case 'ultimate': audio.play('ultimate', { pan: pan(s.f[e.who].x) * 0.5, gain: 0.7 }); audio.signature(v.def[e.who].id, 'ult', { pan: pan(s.f[e.who].x) * 0.5 }); audio.play('ooh', { gain: 0.5 }); audio.duck(0.6, 1.2); break;
      case 'combo': audio.play('combo'); break;
      case 'parry': audio.play('parry', { pan: pan(s.f[e.who].x) }); break;
      case 'tech': audio.play('tech'); break;
      case 'grab': audio.play('grab', { pan: pan(s.f[e.who].x) }); break;
      case 'jump': audio.play('jump', { pan: pan(s.f[e.who].x) }); break;
      case 'land': audio.play('land', { pan: pan(s.f[e.who].x) }); break;
      case 'fall': audio.play(thrown[e.who] ? 'knockdown' : 'fall', { pan: pan(s.f[e.who].x) }); thrown[e.who] = false; break;
      case 'dodge': audio.play('dodge', { pan: pan(s.f[e.who].x) }); break;
      case 'spawn': audio.play('spawn'); break;
      case 'expire': audio.play('expire', { pan: pan(e.x), gain: 0.7 }); break;
      case 'heal': audio.play('heal'); break;
      case 'buff': audio.play('buff'); break;
      case 'teleport': audio.play('teleport'); break;
      case 'fury': audio.play('thunder', { gain: 0.75 }); audio.play('ooh', { gain: 0.6 }); break;
      case 'shock': audio.play('finisherHit', { pan: pan(s.f[e.who].x), gain: 0.8 }); break;
      case 'noenergy': audio.play('noEnergy'); break;
      case 'ko': audio.play('ko'); audio.effort(v.hz[e.who], 'ko', pan(s.f[e.who].x)); audio.play('cheer', { gain: 0.8 }); audio.duck(0.55, 1.4); break;
      case 'finisher': audio.duck(0.4, 1); audio.music('finisher', 0.4); break;
      case 'phase':
        if (e.phase === 'fight') audio.play('gong');
        if (e.phase === 'over' && s.winner >= 0) { audio.music('victory', 0.8); audio.effort(v.hz[s.winner as 0 | 1], 'win', 0); audio.play('cheer'); }
        break;
      default: break;
    }
  }
  if (s.phase === 'fight' && s.timer > 0 && s.timer <= 600 && s.timer % 60 === 0 && s.freeze === 0) audio.play('tick', { gain: s.timer <= 300 ? 1 : 0.6 });
}
