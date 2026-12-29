import { ems, longestWord } from '@/app/letters';
import type { FighterDef, MatchState, SimEvent } from '@/game/combat/types';
import { INTRO, ULT_COST } from '@/game/combat/constants';
import type { Settled } from '@/game/net/Ledger';
import { announce as speak } from '@/services/announcer';
import { tr } from '@/i18n';

export interface HudInfo { names: [string, string]; defs: [FighterDef, FighterDef]; accents: [string, string]; human: [boolean, boolean]; finisherNames: [string[], string[]]; /** controls for the three finishers */ hint(player: 0 | 1): [string, string, string]; /** control for the ultimate */ great(player: 0 | 1): string; training: boolean; boss?: [boolean, boolean]; reduced: boolean }
interface Banner { text: string; sub?: string; tone?: 'red' | 'gold' | 'paper'; ms: number; say?: string }

/** Statistics of one match for the result screen. */
export interface MatchStats { damage: [number, number]; hits: [number, number]; blocked: [number, number]; best: [number, number]; specials: [number, number]; parries: [number, number]; finisher: boolean; perfect: boolean }
const emptyStats = (): MatchStats => ({ damage: [0, 0], hits: [0, 0], blocked: [0, 0], best: [0, 0], specials: [0, 0], parries: [0, 0], finisher: false, perfect: false });
const other = (i: 0 | 1): 0 | 1 => (i ? 0 : 1);
/** frames after somebody has come into the picture at which their name does */
const NAMED = 84;
/** The name of the winner, within the first picture of the finale. */
const WON = { from: 14, to: 92 };

/**
 * Drives the head-up display by writing to the DOM directly. React renders the static structure once
 * and is not involved while a fight is running.
 */
export class HudController {
  stats = emptyStats();
  private root: HTMLElement;
  private info: HudInfo;
  private el = new Map<string, HTMLElement>();
  private cache = new Map<string, string>();
  private ghost: [number, number] = [1, 1];
  private combo: [{ hits: number; until: number }, { hits: number; until: number }] = [{ hits: 0, until: 0 }, { hits: 0, until: 0 }];
  /** the round that has been opened with an announcement */
  private opened = 0;

  constructor(root: HTMLElement, info: HudInfo) {
    this.root = root;
    this.info = info;
    for (const e of root.querySelectorAll<HTMLElement>('[data-hud]')) this.el.set(e.dataset.hud!, e);
    this.el.set('root', root);
  }

  private set(id: string, prop: 'text' | 'show' | 'x' | 'cls' | 'x2' | 'ult' | 'charge', value: string) {
    const k = `${id}.${prop}`;
    if (this.cache.get(k) === value) return;
    this.cache.set(k, value);
    const e = this.el.get(id);
    if (!e) return;
    if (prop === 'text') e.textContent = value;
    else if (prop === 'show') e.style.opacity = value;
    else if (prop === 'x' || prop === 'x2') e.style.transform = `scaleX(${value})`;
    else if (prop === 'ult') e.dataset.ult = value;
    // the touch buttons lie beside the HUD, not in it
    else if (prop === 'charge') e.parentElement?.style.setProperty('--charge', value);
    else e.dataset.state = value;
  }

  /** `sure`: online, the frames that have become final. Only they count for the statistics, so that both sides read the same numbers. It has to be named even where there is no such thing: left out by accident, nobody would notice. */
  update(s: MatchState, events: SimEvent[], sure: readonly Settled[] | undefined) {
    for (const q of sure ?? [{ state: s, events }]) for (const e of q.events) this.tally(e, q.state);
    for (const e of events) this.event(e, s);
    for (const i of [0, 1] as const) {
      const f = s.f[i], hp = f.hp / f.maxHp;
      this.set(`hp${i}`, 'x', hp.toFixed(3));
      if (this.ghost[i] < hp) this.ghost[i] = hp;
      else if (f.state !== 'HITSTUN' && f.state !== 'LAUNCHED' && this.ghost[i] > hp) this.ghost[i] = Math.max(hp, this.ghost[i] - 0.012);
      this.set(`ghost${i}`, 'x2', this.ghost[i].toFixed(3));
      this.set(`hpbox${i}`, 'cls', hp < 0.25 ? 'low' : 'ok');
      this.set(`en${i}`, 'x', (f.energy / 100).toFixed(3));
      const full = f.energy >= ULT_COST && !!this.info.defs[i].moves.ult;
      this.set(`enbox${i}`, 'cls', full ? 'full' : 'ok');
      this.set(`ready${i}`, 'show', full && this.info.human[i] ? '1' : '0');
      if (full && this.info.human[i]) this.set(`readyKey${i}`, 'text', this.info.great(i));
      this.set(`side${i}`, 'cls', f.fury > 0 ? 'fury' : 'ok');
      this.set(`buffA${i}`, 'show', f.buffAtk > 0 || f.fury > 0 ? '1' : '0');
      this.set(`buffD${i}`, 'show', f.buffDef > 0 ? '1' : '0');
      for (let w = 0; w < 3; w++) this.set(`win${i}${w}`, 'cls', s.wins[i] > w ? 'on' : 'off');
      const c = this.combo[i];
      if (c.hits && s.frame > c.until) { c.hits = 0; this.set(`combo${i}`, 'show', '0'); }
    }
    const sec = s.timer <= 0 ? 0 : Math.ceil(s.timer / 60);
    this.set('time', 'text', this.el.get('time')?.dataset.free ? '∞' : String(sec).padStart(2, '0'));
    this.set('timebox', 'cls', s.phase === 'fight' && s.timer > 0 && sec <= 10 ? 'low' : 'ok');
    this.set('bars', 'show', s.phase === 'intro' || s.phase === 'finisher' || s.phase === 'over' ? '0' : '1');
    const shown = (from: number, to: number) => (s.phase === 'intro' && s.pf > from && s.pf < to ? 'on' : 'off');
    this.set('place', 'cls', shown(12, INTRO.first - 8));
    const wins = (i: 0 | 1) => (s.phase === 'over' && s.roundWinner === i && s.pf > WON.from && s.pf < WON.to ? 'on' : 'off'), either = (a: string, b: string) => (a === 'on' || b === 'on' ? 'on' : 'off');
    this.set('intro0', 'cls', either(shown(INTRO.first + NAMED, INTRO.second - 8), wins(0))); this.set('intro1', 'cls', either(shown(INTRO.second + NAMED, INTRO.stare - 8), wins(1)));
    for (const i of [0, 1] as const) { if (wins(i) === 'on') this.say(`won${i}`, tr('{name} gewinnt', { name: this.info.names[i] })); else if (s.phase === 'intro' && s.pf > [INTRO.first, INTRO.second][i] + NAMED && s.pf < [INTRO.second, INTRO.stare][i] - 8) this.say(`name${i}`, this.info.names[i]); }
    this.set('skip', 'cls', either(shown(40, INTRO.end - 30), s.phase === 'over' && s.pf > 40 && s.pf < 150 ? 'on' : 'off'));
    const film = s.phase === 'intro' || s.phase === 'finisher' || s.phase === 'over';
    this.set('film', 'cls', film || s.flash > 0 ? 'on' : 'off');
    // counted in frames of the fight and not by the clock: a pause in between would swallow the announcement, and the hint would come to somebody who has long pressed the key
    if (s.phase === 'announce' && s.pf >= 60 && this.opened !== s.round && !this.info.training) { this.opened = s.round; this.banner({ text: 'Debatte eröffnet!', tone: 'red', ms: 900 }); }
    this.set('prompt', 'show', s.phase === 'finish' && s.pf > 42 && this.info.human[s.winner as 0 | 1] ? '1' : '0');
    this.set('root', 'cls', film ? 'film' : 'play');
    // the button on a touch screen belongs to whoever sits in front of it
    const { energy } = s.f[this.info.human[0] || !this.info.human[1] ? 0 : 1];
    this.set('root', 'ult', energy >= ULT_COST ? '1' : '0'); this.set('root', 'charge', Math.min(1, energy / ULT_COST).toFixed(2));
  }

  private tally(e: SimEvent, s: MatchState) {
    const st = this.stats;
    switch (e.t) {
      case 'hit': st.damage[e.by] += e.dmg; st.hits[e.by]++; { const n = s.f[e.by].comboHits; if (n > 1) st.best[e.by] = Math.max(st.best[e.by], n); } break;
      case 'block': st.blocked[other(e.by)]++; break;
      case 'special': if (e.id !== 'fury') st.specials[e.who]++; break;
      case 'ultimate': st.specials[e.who]++; break;
      case 'parry': st.parries[e.who]++; break;
      case 'ko': st.perfect ||= e.perfect; break;
      case 'finisher': st.finisher = true; break;
      default: break;
    }
  }

  private event(e: SimEvent, s: MatchState) {
    switch (e.t) {
      case 'hit': {
        const a = s.f[e.by], c = this.combo[e.by];
        if (a.comboHits > 1) {
          c.hits = a.comboHits; c.until = s.frame + 75;
          this.set(`combo${e.by}`, 'show', '1');
          this.set(`comboN${e.by}`, 'text', String(a.comboHits));
          this.set(`comboD${e.by}`, 'text', tr('{n} Schaden', { n: Math.round(a.comboDmg) }));
          this.pop(`comboN${e.by}`);
        } else if (c.hits === 0) this.set(`comboT${e.by}`, 'text', '');
        if (e.counter) this.toast(e.by, 'Zwischenruf!');
        break;
      }
      case 'special': this.toast(e.who, this.info.defs[e.who].moves[e.id]?.name ?? ''); break;
      case 'ultimate': this.great(e.who, this.info.defs[e.who].moves[e.id]?.name ?? ''); break;
      case 'combo': this.set(`comboT${e.who}`, 'text', tr(e.name)); this.toast(e.who, e.name); break;
      case 'fury': this.banner({ text: 'Krisensitzung!', sub: 'Letztes Drittel, volle Energie', tone: 'red', ms: 1250 }); this.pop(`hpbox${e.who}`); break;
      case 'parry': this.toast(e.who, 'Gekontert!'); break;
      case 'tech': this.toast(0, 'Griff gelöst'); this.toast(1, 'Griff gelöst'); break;
      case 'noenergy': if (this.info.human[e.who]) { this.toast(e.who, 'Zu wenig Energie'); this.pop(`enbox${e.who}`); } break;
      case 'phase': this.phase(e.phase, s); break;
      case 'ko': this.banner(e.perfect ? { text: 'Einstimmig!', sub: 'Ohne Gegenstimme', tone: 'gold', ms: 2200 } : { text: 'Abgewählt!', tone: 'red', ms: 2000 }); break;
      case 'finisher': this.clearBanner(); this.banner({ text: this.info.finisherNames[e.by][e.index] ?? '', sub: 'Schlusswort', tone: 'red', ms: 1500, say: '' }); break;
      default: break;
    }
  }

  private phase(p: MatchState['phase'], s: MatchState) {
    if (p === 'announce' && !this.info.training) {
      const last = s.wins[0] > 0 && s.wins[1] > 0;
      this.banner({ text: last ? 'Stichwahl' : tr('Runde {n}', { n: s.round }), sub: this.info.boss?.some(Boolean) ? 'Bosskampf' : undefined, ms: 950, tone: 'paper' });
    }
    if (p === 'finish') {
      const w = s.winner as 0 | 1;
      this.banner({ text: 'Schlusswort!', tone: 'red', ms: 1500 });
      if (this.info.human[w]) this.info.hint(w).forEach((key, i) => { const name = this.info.finisherNames[w][i] ?? ''; this.set(`finKey${i}`, 'text', name && key); this.set(`finName${i}`, 'text', tr(name)); });
    }
    if (p === 'ko' && s.roundWinner === -1) this.banner({ text: 'Patt', sub: 'Keine Mehrheit', tone: 'paper', ms: 2000 });
    // the round is over although nobody has fallen
    if (p === 'ko' && s.roundWinner >= 0 && s.f[other(s.roundWinner as 0 | 1)].hp > 0) this.banner({ text: 'Redezeit abgelaufen', tone: 'gold', ms: 2100 });
  }

  /** The announcer says something once. */
  private say(key: string, text: string) { if (!this.said.has(key)) { this.said.add(key); speak(text); } }
  private said = new Set<string>();

  private pop(id: string) {
    const e = this.el.get(id);
    if (e && !this.info.reduced) e.animate([{ transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' });
  }
  private toast(i: 0 | 1, text: string) {
    const e = this.el.get(`toast${i}`);
    if (!e || !text) return;
    e.textContent = tr(text);
    e.getAnimations().forEach((a) => a.cancel());
    const from = i ? 30 : -30;
    e.animate([{ opacity: 0, transform: `translateX(${from}px)` }, { opacity: 1, transform: 'none', offset: 0.09 }, { opacity: 1, transform: 'none', offset: 0.8 }, { opacity: 0, transform: 'none' }], { duration: 1500, easing: 'ease-out' });
  }

  /** Name of an ultimate, on the side of whoever does it. */
  private great(i: 0 | 1, name: string) {
    const box = this.el.get(`great${i}`), text = this.el.get(`greatN${i}`);
    if (!box || !text || !name) return;
    const shown = tr(name); text.textContent = shown; box.dataset.long = String(shown.length > 14);
    box.getAnimations().forEach((a) => a.cancel());
    const from = i ? 60 : -60;
    box.animate(this.info.reduced
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
      : [{ opacity: 0, transform: `translateX(${from}%) skewX(${i ? 14 : -14}deg)` }, { opacity: 1, transform: 'none', offset: 0.1 }, { opacity: 1, transform: `translateX(${-from / 40}%)`, offset: 0.84 }, { opacity: 0, transform: `translateX(${-from / 6}%)` }], { duration: 1900, easing: 'cubic-bezier(.2,.8,.3,1)' });
    speak(shown);
  }

  private banner(b: Banner) {
    const box = this.el.get('banner'), text = this.el.get('bannerText'), sub = this.el.get('bannerSub');
    if (!box || !text || !sub) return;
    const shown = tr(b.text); text.textContent = shown; sub.textContent = b.sub ? tr(b.sub) : '';
    box.dataset.tone = b.tone ?? 'paper'; box.dataset.long = String(shown.length > 12);
    // how long the text is on one line, and its longest word: it is written smaller before it runs off the screen
    box.style.setProperty('--len', String(ems(shown))); box.style.setProperty('--word', String(longestWord(shown)));
    box.getAnimations().forEach((a) => a.cancel());
    box.animate(this.info.reduced
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
      : [{ opacity: 0, transform: 'scale(2.2)', filter: 'blur(8px)' }, { opacity: 1, transform: 'scale(.96)', filter: 'none', offset: 0.13 }, { opacity: 1, transform: 'scale(1)', offset: 0.2 }, { opacity: 1, transform: 'scale(1.03)', offset: 0.85 }, { opacity: 0, transform: 'scale(1.12)' }], { duration: b.ms, easing: 'ease-out' });
    speak(b.say ?? b.text);
  }
  private clearBanner() { this.el.get('banner')?.getAnimations().forEach((a) => a.cancel()); }

  reset() { this.said.clear(); this.stats = emptyStats(); this.ghost = [1, 1]; this.opened = 0; }
  dispose() { this.root.removeAttribute('data-ready'); }
}
