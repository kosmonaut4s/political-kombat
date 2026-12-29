import { ENERGY_MAX } from '@/game/combat/constants';
import { canEnter } from '@/game/combat/stateMachine';
import type { DerivedStats, MatchState, Phase, Token } from '@/game/combat/types';
import { type Cheats, useCheats } from '@/store/cheats';
import { ComboPlayer } from './ComboPlayer';
import type { Control, DummyMode, FightObserver, FightSession } from './FightSession';

const SLOW = 0.3;
/** Every hit costs at least one point, whatever the defence is worth: more than that can land in one frame, so nobody invulnerable has less. */
const FLOOR = 10;

/**
 * Lets the admin cheats act on one running fight, without a word of it in the rules: through the stats of this session's own fighters
 * and by writing into the state between two steps. `end` puts everything back.
 */
export class FightCheats {
  /** what the opponent does instead of what the fight wants from them */
  foe: DummyMode | null = null;
  /** id of the combo that is being shown */
  showing: string | null = null;
  /** a change that the panel shows */
  onChange: (() => void) | null = null;
  phase: Phase;
  readonly me: 0 | 1;
  private them: 0 | 1;
  private stats: DerivedStats;
  private usual: { dmgIn: number; dmgOut: number; control: Control };
  private observer: FightObserver | null;
  private watch: FightObserver;
  private stop: () => void;
  /** health that nobody takes away, and the round it belongs to */
  private hp = 0;
  private round = 0;
  /** the energy there was before it was filled up */
  private bar: number | null = null;
  /** what the partner did in the training before the opponent was told something else */
  private before: DummyMode | null = null;
  private needsBlow = false;
  /** the opponent is to lose this round */
  private fall = false;

  /** null in an online fight: there are no cheats in it. The observer of the session has to be set before. */
  static on(s: FightSession): FightCheats | null { return s.config.online ? null : new FightCheats(s); }

  private constructor(private s: FightSession) {
    const { players } = s.config;
    this.me = players[0].control === 'human' ? 0 : 1; this.them = this.me ? 0 : 1;
    this.stats = s.env.def[this.me].stats; this.phase = s.state.phase;
    this.usual = { dmgIn: this.stats.dmgIn, dmgOut: this.stats.dmgOut, control: players[this.them].control };
    const inner = this.observer = s.observer;
    this.watch = s.observer = { onFrame: (st, ev, sure) => { this.act(st); inner?.onFrame(st, ev, sure); }, onOver: (st) => inner?.onOver(st) };
    this.stop = useCheats.subscribe(() => this.apply());
    this.apply();
  }
  /** two people in front of one screen: nobody decides what the other one does */
  get duel() { return this.usual.control === 'human'; }

  private apply() {
    const c = useCheats.getState();
    this.stats.dmgIn = c.god ? 0 : this.usual.dmgIn;
    this.stats.dmgOut = this.usual.dmgOut * c.damage;
    this.s.pace = c.slow ? SLOW : 1;
    this.act(this.s.state, c);
  }

  /** Between two steps. */
  private act(st: MatchState, c: Cheats = useCheats.getState()) {
    const f = st.f[this.me], v = st.f[this.them], demo = !!this.s.script;
    if (this.round !== st.round) { this.round = st.round; this.hp = 0; }
    if (c.god && st.phase === 'fight') f.hp = Math.max(f.hp, this.hp, FLOOR);
    this.hp = f.hp;
    // the rules know no fall for somebody who lies on the ground: they have to stand up first
    if (st.phase !== 'fight') this.fall = false; else if (this.fall && canEnter(v.state, 'LAUNCHED')) v.hp = 0;
    if (c.energy || demo) { this.bar ??= f.energy; f.energy = ENERGY_MAX; } else if (this.bar !== null) { f.energy = this.bar; this.bar = null; }
    // nobody hits whoever shows a combo or reads the list; only a counter needs somebody who strikes
    this.order(demo ? (this.needsBlow ? 'cpu' : 'stand') : this.foe ?? (c.open && this.usual.control === 'cpu' ? 'stand' : null));
    if (this.phase !== st.phase || (!demo && this.showing)) { this.phase = st.phase; if (!demo) this.showing = null; this.onChange?.(); }
    if (!c.used && (c.god || c.energy || c.damage > 1 || c.slow || demo || this.foe)) this.mark();
  }
  private mark() { useCheats.getState().set({ used: true }); }

  private order(mode: DummyMode | null) {
    if (this.duel) return;
    const p = this.s.config.players[this.them];
    if (mode) { this.before ??= this.s.dummy; p.control = 'dummy'; this.s.dummy = mode; } else if (this.before) { p.control = this.usual.control; this.s.dummy = this.before; this.before = null; }
  }

  setFoe(mode: DummyMode | null) { this.foe = mode; this.act(this.s.state); this.onChange?.(); }

  heal() { if (this.s.state.phase !== 'fight') return; const f = this.s.state.f[this.me]; f.hp = this.hp = f.maxHp; this.mark(); }

  /** The next step finds the opponent without health and ends the round. */
  knockOut() {
    if (this.s.state.phase !== 'fight') return;
    this.fall = true; this.act(this.s.state); this.mark();
  }

  /** The own figure shows a combo while the fight goes on. The opponent gets their health back, so that no round ends with it. */
  show(id: string, seq: readonly Token[]) {
    const { s, them, me } = this, player = new ComboPlayer(s.env.def[me], seq), v = s.state.f[them];
    if (s.state.phase !== 'fight') return;
    v.hp = v.maxHp; this.fall = false;
    s.script = (st, who) => player.next(st, who);
    this.showing = id; this.needsBlow = seq.includes('CT'); this.act(s.state); this.onChange?.();
  }

  end() {
    this.stop(); this.onChange = null;
    this.stats.dmgIn = this.usual.dmgIn; this.stats.dmgOut = this.usual.dmgOut; this.s.pace = 1;
    if (this.showing) this.s.script = null;
    this.order(null);
    if (this.bar !== null) this.s.state.f[this.me].energy = this.bar;
    if (this.s.observer === this.watch) this.s.observer = this.observer;
  }
}
