import type { FighterDef, HitFx, MatchState, SimEvent } from '@/game/combat/types';
import { audio, type SfxId } from './AudioManager';

const IMPACT: Record<HitFx, SfxId> = { light: 'hitLight', heavy: 'hitHeavy', energy: 'hitEnergy', fire: 'hitFire', wind: 'hitWind', shock: 'hitShock', metal: 'hitMetal' };
const other = (i: 0 | 1): 0 | 1 => (i ? 0 : 1);
const pan = (x: number) => Math.max(-0.8, Math.min(0.8, x / 5));

export interface Voices { hz: [number, number]; def: [FighterDef, FighterDef] }

/** Translates simulation events into sounds. */
export function playFightSounds(events: SimEvent[], s: MatchState, v: Voices) {
  for (const e of events) {
    switch (e.t) {
      case 'hit': {
        const w = other(e.by), p = pan(e.x);
        audio.play(e.heavy && e.fx === 'light' ? 'hitHeavy' : IMPACT[e.fx], { pan: p, gain: e.heavy ? 1 : 0.8 });
        if (e.heavy && e.fx !== 'heavy') audio.play('hitHeavy', { pan: p, gain: 0.55 });
        if (e.heavy || Math.random() < 0.35) audio.effort(v.hz[w], 'pain', p);
        if (e.heavy && Math.random() < 0.3) audio.play(Math.random() < 0.5 ? 'ooh' : 'cheer', { gain: 0.35 });
        break;
      }
      case 'block': audio.play('block', { pan: pan(e.x) }); break;
      case 'armor': audio.play('armor', { pan: pan(e.x) }); break;
      case 'whiff': audio.play(e.heavy ? 'whiffHeavy' : 'whiffLight', { pan: pan(s.f[e.who].x) }); break;
      case 'move': {
        const m = v.def[e.who].moves[e.id];
        if (m && (m.kind === 'heavy' || m.kind === 'special')) audio.effort(v.hz[e.who], 'heavy', pan(s.f[e.who].x));
        else if (m && Math.random() < 0.3) audio.effort(v.hz[e.who], 'light', pan(s.f[e.who].x));
        break;
      }
      case 'special': audio.play('special', { pan: pan(s.f[e.who].x) }); break;
      case 'combo': audio.play('combo'); break;
      case 'parry': audio.play('parry', { pan: pan(s.f[e.who].x) }); break;
      case 'tech': audio.play('tech'); break;
      case 'grab': audio.play('grab', { pan: pan(s.f[e.who].x) }); break;
      case 'jump': audio.play('jump', { pan: pan(s.f[e.who].x) }); break;
      case 'land': audio.play('land', { pan: pan(s.f[e.who].x) }); break;
      case 'fall': audio.play('fall', { pan: pan(s.f[e.who].x) }); break;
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
