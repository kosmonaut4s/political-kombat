import type { Solid } from '../core/chunk';
import { REICHSTAG, REICHSTAG_PLAN } from '../city/places';

/**
 * The duel of phrases at the foot of the steps of the Reichstag. Somebody in the audience asks something simple, and the answer flies towards whoever speaks, in pieces and in time
 * with the music. Who catches the pieces that say nothing gets applause; who says something that can be checked loses it. Places and rules only, no pictures.
 */
/** Metres from the foot of the steps to the line of the two lecterns, and from the middle of the steps to the right: what has to be repaired there is in the middle between them. */
const BEFORE = 7.5, ASKEW = 2.4;
/** The middle between the lecterns, and where somebody looks who speaks: up the steps. */
export const PLACE = (() => { const way = REICHSTAG_PLAN.to + (REICHSTAG_PLAN.steps - 1) * REICHSTAG_PLAN.tread + BEFORE; const { x, z, turn } = REICHSTAG, s = Math.sin(turn), c = Math.cos(turn); return { x: x + s * way + c * ASKEW, z: z + c * way - s * ASKEW, yaw: turn + Math.PI }; })();
/** A place there: metres to the left of whoever speaks, and ahead of them. */
export const placeAt = (side: number, ahead: number): { x: number; z: number } => { const c = Math.cos(PLACE.yaw), s = Math.sin(PLACE.yaw); return { x: PLACE.x + side * c + ahead * s, z: PLACE.z - side * s + ahead * c }; };
/** How far to the right the player has their lectern and to the left the other one, how far behind it somebody stands, and where the job can be had. */
export const ASIDE = 2.5, BEHIND = 0.74, TAKEN = { side: -5.6, ahead: -1.4 } as const;
/** The rows on the steps: on which step, and how many chairs. The first ones are there on every device. */
export const ROWS = [[1, 8], [3, 8], [5, 8]] as const;
const WIDE = 1.16;
export const SEATS: readonly { side: number; ahead: number; up: number }[] = ROWS.flatMap(([step, n], row) => Array.from({ length: n }, (_, i) => ({ side: (((i + 1) >> 1) * (i % 2 ? 1 : -1) + (row % 2 ? 0.5 : 0)) * WIDE, ahead: BEFORE + step * REICHSTAG_PLAN.tread + 0.37, up: ((REICHSTAG_PLAN.floor - REICHSTAG_PLAN.foot) * (step + 1)) / REICHSTAG_PLAN.steps })));
const ring = (x: number, z: number, r: number, n = 6) => Array.from({ length: n * 2 }, (_, i) => (i % 2 ? z + Math.cos(((i >> 1) / n) * Math.PI * 2) * r : x + Math.sin(((i >> 1) / n) * Math.PI * 2) * r));
/** What somebody can run into, and what the passers-by walk around. */
export const FURNITURE = (y: number): Solid[] => { const post = (side: number, ahead: number, r: number, high: number, up = 0): Solid => { const p = placeAt(side, ahead); return { ring: ring(p.x, p.z, r), base: y - 0.5, top: y + up + high, thin: true }; }; return [ASIDE, -ASIDE].flatMap((a) => [post(a, 0, 0.56, 1.3), ...[1.02, -1.02].map((b) => post(a + b, 0.5, 0.2, 1.6))]).concat(SEATS.map((s) => post(s.side, s.ahead, 0.42, 1.05, s.up))); };
export const KEPT = (y: number): Solid[] => [{ ring: ring(PLACE.x, PLACE.z, 5.6, 12), base: y - 0.5, top: y + 3 }];

/** The music of it, and seconds of a beat and of a bar. */
export const TRACK = 'studio', BEAT = 60 / 116, BAR = BEAT * 4;
/** What is asked; what can be said without saying anything, in this order; and what somebody could check. */
export interface Question { readonly ask: string; readonly parts: readonly string[]; readonly facts: readonly string[] }
export const QUESTIONS: readonly Question[] = [
  { ask: 'Wann kommt der Bus?', parts: ['Liebe Mitbürger,', 'wir nehmen den Bus', 'sehr, sehr ernst', 'und bewegen ihn', 'Schritt für Schritt', 'in Richtung Zukunft.'], facts: ['um 7 Uhr 40', 'alle zehn Minuten'] },
  { ask: 'Was kostet das alles?', parts: ['Lassen Sie mich', 'eines ganz klar sagen:', 'Der Preis', 'ist am Ende des Tages', 'immer auch', 'eine Haltung.'], facts: ['4 Euro 20', 'doppelt so viel'] },
  { ask: 'Wer ist dafür zuständig?', parts: ['Zuständig sind', 'im Kern', 'wir alle', 'und damit', 'in besonderer Weise', 'niemand allein.'], facts: ['ich', 'Zimmer 12'] },
  { ask: 'Wird der Platz noch fertig?', parts: ['Fertig, das', 'ist ein großes Wort.', 'Wir sind', 'auf einem guten Weg', 'zu einem Weg,', 'der begonnen hat.'], facts: ['nein', 'am Dienstag'] },
  { ask: 'Ja oder nein?', parts: ['Ich sage', 'in aller Deutlichkeit:', 'Sowohl', 'als auch,', 'und zwar', 'ausdrücklich.'], facts: ['ja', 'nein'] },
];
/** What comes on top of three perfect ones in a row, as it says even less. */
export const FILLERS = ['sozusagen', 'ergebnisoffen', 'auf Augenhöhe', 'mit Augenmaß', 'ganzheitlich', 'zeitnah'] as const;
/** Said where a piece was missed, and what the one at the other lectern says. */
export const GAP = 'äh', RIVAL = 'Dr. Sowohl-Alsauch';
export const LINES = ['Da bin ich ganz bei Ihnen. Und zugleich nicht.', 'Das haben wir immer gesagt. Auch das Gegenteil.', 'Wir prüfen jetzt, ob wir prüfen.', 'Das nehmen wir mit. Wohin, ist offen.', 'Wer fragt, hat die Lage nicht verstanden. Ich auch nicht.', 'Dazu gibt es ein Papier. Es ist leer, aber abgestimmt.'] as const;
/** What the papers make of a speech in which so many per cent of something was said, from little to much. */
export const VERDICTS: readonly (readonly [most: number, says: string])[] = [[0, 'Eine historische Rede. Niemand weiß, worüber.'], [30, 'Fast nichts gesagt. Die Fachwelt ist beeindruckt.'], [70, 'Zwischendurch war etwas zu verstehen. Das üben wir noch.'], [100, 'Die Rede enthielt Aussagen. Das Publikum ist ratlos.']];
export const verdictOf = (content: number): string => VERDICTS.find(([most]) => content <= most)![1];

export type Phase = 'walk' | 'ask' | 'speak' | 'claps' | 'rival' | 'end';
/** How a piece went: caught on the beat, caught, a fact that was said, a phrase that was missed, a fact that was let go. */
export type Mark = 'perfect' | 'good' | 'said' | 'missed' | 'passed';
export interface Phrase { readonly lane: number; /** seconds of the turn at which it is there */ readonly at: number; readonly text: string; readonly fact: boolean; mark: Mark | null }
export interface Turn { readonly q: Question; readonly all: readonly Phrase[]; /** seconds a piece is on its way */ readonly fly: number; /** what the other one says, and the applause for it */ readonly line: string; readonly claps: number }
/** Something of the speech as it was said. */
export interface Said { readonly text: string; readonly mark: Mark | 'filler' }

/** Seconds somebody may be too early or too late, and for a perfect one; seconds of the parts of a turn, and until the first piece is there. */
export const NEAR = 0.19, EXACT = 0.07; const WALK = 3.6, ASK = 1.1, CLAPS = 2, RIVAL_SAYS = 4.4, LEAD = 8 * BEAT, AFTER = 0.7;
/** In which beat which piece comes: each turn is a little faster. */
const STEPS = [[0, 2, 4, 6, 8, 10, 12, 14], [0, 2, 4, 5, 7, 8, 10, 12], [0, 1.5, 3, 4, 5.5, 7, 8, 9.5]] as const, FLY = [2.9, 2.6, 2.3] as const;
/** Applause in per cent, and what is left of what the speech says. */
const WORTH: Readonly<Record<Mark, readonly [claps: number, content: number]>> = { perfect: [5, -6], good: [3, -4], missed: [-2, 0], passed: [2, 0], said: [-12, 15] };
const clamp = (v: number) => Math.min(100, Math.max(0, v));

/** One duel, from the walk to the lectern to the verdict. */
export class Duel {
  phase: Phase = 'walk'; /** seconds of it */ t = 0; /** which question it is at */ turn = 0;
  /** applause in per cent for the player and the other one, and how much was said */ mine = 0; rival = 0; content = 100;
  readonly turns: readonly Turn[]; /** every answer as it was given */ readonly said: readonly Said[][];
  /** a part begins, or a piece has gone one way or the other */ on: ((what: { phase: Phase } | { phrase: Phrase }) => void) | null = null;
  private row = 0; /** what `next` was before */ private was = 0; private readonly fillers: string[];
  /** `rnd` gives numbers from 0 up to 1. */
  constructor(rnd: () => number = Math.random) {
    const some = <T>(all: readonly T[], n: number): T[] => { const left = [...all]; return Array.from({ length: n }, () => left.splice(Math.floor(rnd() * left.length), 1)[0]); };
    this.fillers = some(FILLERS, FILLERS.length); const lines = some(LINES, STEPS.length);
    this.turns = some(QUESTIONS, STEPS.length).map((q, i): Turn => {
      // a fact is never the first, and two of them never come one after the other
      const first = 1 + Math.floor(rnd() * 3), facts = [first, first + 2 + Math.floor(rnd() * (6 - first))], texts = [...q.parts]; facts.forEach((k, n) => texts.splice(k, 0, q.facts[n])); let was = -1;
      const all = texts.map((text, k): Phrase => { const lane = was < 0 ? Math.floor(rnd() * 3) : (was + 1 + Math.floor(rnd() * 2)) % 3; was = lane; return { lane, at: LEAD + STEPS[i][k] * BEAT, text, fact: facts.includes(k), mark: null }; });
      return { q, all, fly: FLY[i], line: lines[i], claps: 16 + Math.floor(rnd() * 7) };
    });
    this.said = this.turns.map(() => []);
  }
  get won(): boolean { return this.mine >= this.rival; }
  get now(): Turn { return this.turns[this.turn]; }
  /** `next`: seconds until the music begins its next bar, or null where there is none. */
  update(dt: number, next: number | null = null): void {
    const { phase } = this, bar = next !== null && next > this.was + BAR / 2; this.was = next ?? 0; if (phase === 'end') { this.t += dt; return; }
    // what is asked waits for the bar, and the speech stays with it
    if (phase === 'speak' && next !== null) { const off = BAR - next - (this.t % BAR), late = off - Math.round(off / BAR) * BAR; if (Math.abs(late) < 0.3) dt += late * Math.min(1, dt * 3); }
    this.t += Math.max(0, dt);
    if (phase === 'walk') { if (this.t > WALK) this.go('ask'); } else if (phase === 'ask') { if (this.t > ASK && (next === null || bar || this.t > ASK + BAR * 1.1)) { this.go('speak'); if (bar) this.t = BAR - next!; } }
    else if (phase === 'speak') {
      const { all } = this.now; for (const p of all) if (!p.mark && this.t > p.at + NEAR) this.mark(p, p.fact ? 'passed' : 'missed');
      if (this.t > all[all.length - 1].at + AFTER) this.go('claps');
    } else if (phase === 'claps') { if (this.t > CLAPS) this.go('rival'); }
    else if (this.t > RIVAL_SAYS) { if (this.turn < this.turns.length - 1) { this.turn++; this.go('ask'); } else this.go('end'); }
  }
  /** One of the three is pressed, `late` seconds after the last picture. Gives back what was there, or null: then somebody has said "äh" for nothing. */
  press(lane: number, late = 0): Phrase | null {
    if (this.phase !== 'speak') return null; const at = this.t + late, p = this.now.all.filter((o) => !o.mark && o.lane === lane && Math.abs(o.at - at) <= NEAR).sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0];
    if (!p) { this.row = 0; this.mine = clamp(this.mine - 1); return null; }
    this.mark(p, p.fact ? 'said' : Math.abs(p.at - at) <= EXACT ? 'perfect' : 'good'); return p;
  }
  private go(phase: Phase) { this.phase = phase; this.t = 0; if (phase === 'rival') this.rival = clamp(this.rival + this.now.claps); this.on?.({ phase }); }
  private mark(p: Phrase, mark: Mark) {
    p.mark = mark; const [claps, content] = WORTH[mark], said = this.said[this.turn]; this.mine = clamp(this.mine + claps); this.content = clamp(this.content + content);
    if (mark !== 'passed') said.push({ text: mark === 'missed' ? GAP : p.text, mark }); this.row = mark === 'perfect' ? this.row + 1 : mark === 'passed' ? this.row : 0;
    if (this.row === 3) { this.row = 0; const text = this.fillers.pop(); if (text) said.push({ text, mark: 'filler' }); }
    this.on?.({ phrase: p });
  }
}
