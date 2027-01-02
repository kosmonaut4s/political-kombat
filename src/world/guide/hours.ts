import type { Solid } from '../core/chunk';

/**
 * The consultation hour on the Gendarmenmarkt: ten people with ten small concerns, and three minutes. What somebody needs comes at the end of what they tell, and it lies on
 * the desk; some only want to be heard. Sending somebody on to room 12 is quickest, and in the end all of them are back. Places and rules only, no pictures.
 */
/** The middle of the desk, and where somebody looks who sits at it: towards the French cathedral. */
export const PLACE = { x: 922, z: 598, yaw: Math.PI } as const;
/** A place there: metres to the left of whoever sits at the desk, and ahead of them. */
export const placeAt = (side: number, ahead: number): { x: number; z: number } => { const c = Math.cos(PLACE.yaw), s = Math.sin(PLACE.yaw); return { x: PLACE.x + side * c + ahead * s, z: PLACE.z - side * s + ahead * c }; };
/** The chair, where somebody stands who is served, the door to room 12 with the way it looks, and where the job can be had. */
export const CHAIR = -0.86, FRONT = { side: -0.16, ahead: 1.12 } as const, DOOR = { side: -3.5, ahead: 4.1, turn: 2.45 } as const, TAKEN = { side: -3.1, ahead: -1.9 } as const;
/** Where the next ones wait, one behind the other. */
export const lineAt = (i: number): { side: number; ahead: number } => ({ side: 1.25 + 0.72 * i - 0.018 * i * i, ahead: 1.95 + 0.5 * i + 0.022 * i * i });
const box = (side: number, ahead: number, w: number, d: number, turn: number, base: number, top: number): Solid => ({ ring: [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => { const u = (a * w) / 2, v = (b * d) / 2, s = Math.sin(turn), c = Math.cos(turn), p = placeAt(side + u * c + v * s, ahead - u * s + v * c); return [p.x, p.z]; }), base, top, thin: true });
/** What somebody can run into, and what the passers-by walk around. */
export const FURNITURE = (y: number): Solid[] => [box(0, 0, 2.02, 0.96, 0, y - 0.5, y + 0.79), box(0, CHAIR, 0.6, 0.6, 0, y - 0.5, y + 1), box(DOOR.side, DOOR.ahead, 1.4, 0.5, DOOR.turn, y - 0.5, y + 2.4)];
export const KEPT = (y: number): Solid[] => [{ ring: Array.from({ length: 24 }, (_, i) => { const a = (Math.floor(i / 2) / 12) * Math.PI * 2, p = placeAt(1.6 + Math.sin(a) * 7, 3.2 + Math.cos(a) * 6); return i % 2 ? p.z : p.x; }), base: y - 0.5, top: y + 3 }];

/** What lies on the desk, from left to right, and what it is called. */
export const THINGS = ['can', 'wrench', 'cake', 'duck', 'horn', 'stamp'] as const; export type Thing = (typeof THINGS)[number];
export const NAMES: Readonly<Record<Thing, string>> = { can: 'Gießkanne', wrench: 'Werkzeug', cake: 'Torte', duck: 'Ente', horn: 'Megafon', stamp: 'Stempel' };
/** What somebody tells, the last sentence says it; and what they need, or nothing but somebody who listens. */
export interface Wish { readonly say: readonly string[]; readonly needs: Thing | null }
const wish = (needs: Thing | null, ...say: string[]): Wish => ({ say, needs });
export const WISHES: readonly Wish[] = [
  wish('can', 'Vor meinem Haus steht ein Baum.', 'Drei Ämter haben ihn gezählt.', 'Gegossen hat ihn keiner.'),
  wish('can', 'Mein Balkon ist jetzt amtlich Grünfläche.', 'Es gibt eine Urkunde und ein Schild.', 'Seitdem ist alles braun und hat Durst.'),
  wish('wrench', 'Auf der Bank vor meiner Tür saß ein Gutachter.', 'Jetzt wackelt auch das Gutachten.', 'Dabei ist nur eine Schraube locker.'),
  wish('wrench', 'Um mein Fahrrad steht seit März ein Bauzaun.', 'An den habe ich mich gewöhnt.', 'Ich müsste nur das Vorderrad festziehen.'),
  wish('cake', 'Ich warte heute genau zehn Jahre auf Antwort.', 'Ich bin gar nicht böse.', 'Ich finde nur, das gehört gefeiert.'),
  wish('cake', 'Meine Nachbarin wird heute hundert.', 'Das Glückwunschschreiben ist schon da.', 'Sie fragt, ob es auch etwas zum Anschneiden gibt.'),
  wish('duck', 'Das Schlagloch vor meinem Haus ist jetzt ein See.', 'Die ersten Angler waren schon da.', 'Meinen Kindern fehlt nur etwas, das schwimmt.'),
  wish('duck', 'Unser Brunnen läuft wieder, alle sind zufrieden.', 'Es gab sogar eine Einweihung.', 'Nur badet niemand darin, und das sieht traurig aus.'),
  wish('horn', 'Ich sage seit Jahren, was hier falsch läuft.', 'Immer höflich und mit Anlage.', 'Ich glaube, ich bin einfach zu leise.'),
  wish('horn', 'Mein Mann sitzt im Bürgerrat.', 'Er hat recht, sagt er.', 'Hinten im Saal hört es nur keiner.'),
  wish('stamp', 'Ich habe alles dabei, auch die Kopie der Kopie.', 'Genehmigt ist es auch.', 'Man sieht es dem Papier nur nicht an.'),
  wish('stamp', 'Mein Antrag ist fertig, der Antrag auf den Antrag auch.', 'Es fehlt keine Unterschrift.', 'Es muss nur noch einmal laut Rumms machen.'),
  wish(null, 'Ich brauche eigentlich gar nichts.', 'Aber hier fragt wenigstens jemand, wie es geht.', 'Das war schon alles.'),
  wish(null, 'Früher ging hier jemand ans Telefon.', 'Ich wollte nur sehen, ob es noch jemanden gibt.', 'Ah. Ja. Schön.'),
  wish(null, 'Ich will mich gar nicht beschweren.', 'Ich möchte nur einmal ausreden.', 'Danke. Das reicht mir.'),
  wish(null, 'Ich wollte mich bedanken.', 'Dafür gibt es leider kein Formular.', 'Darum sage ich es einfach so.'),
];
/** What they say when it was right, when it was not, when they were heard, when they are sent on, and when they are back from there. */
export const THANKS = ['Das war ja einfach.', 'Und ich muss nichts unterschreiben?', 'So schnell? Ist das erlaubt?', 'Dafür war ich in vier Ämtern.'] as const, WRONG = ['Schön. Aber was soll ich damit?', 'Haben Sie überhaupt zugehört?', 'Das nehme ich mit. Gebraucht hätte ich etwas anderes.'] as const;
export const HEARD = ['Danke fürs Zuhören.', 'Das hat gutgetan.', 'Mehr wollte ich gar nicht.'] as const, SENT = ['Zimmer 12. Ist gut.', 'Zimmer 12? Da komme ich gerade her.', 'Und die sind zuständig? Na dann.'] as const;
export const BACK = ['In Zimmer 12 saß niemand. Das Licht war an.', 'Zimmer 12 sagt, Zimmer 12 ist nicht zuständig.', 'Man hat mir eine Nummer gegeben. Es ist Ihre.', 'Zimmer 12 schickt mich zu Ihnen.', 'In Zimmer 12 gibt es nur eine Tür zu Zimmer 12.'] as const;
/** What becomes of so many that could be helped, from few to all. */
export const VERDICTS: readonly (readonly [most: number, says: string])[] = [[3, 'Die meisten sind jetzt Akten. Akten beschweren sich nicht.'], [6, 'Einige Anliegen sind erledigt. Die anderen sind in guten Händen, sagt Zimmer 12.'], [9, 'Fast alle gehen zufrieden nach Hause. Das fällt auf.'], [10, 'Zehn von zehn. Das Amt prüft, ob das zulässig ist.']];
export const verdictOf = (done: number): string => VERDICTS.find(([most]) => done <= most)![1];

/** The music, how many come, how many have to be helped, seconds for all of it, and seconds that a wrong thing costs. */
export const TRACK = 'hold', PEOPLE = 10, ENOUGH = 7, SECONDS = 180, FINE = 10;
/** The first look, all of them coming back; and for one of them: stepping up, and seconds for a letter the first time and the second, and for being heard once everything is said. */
export const RETURN = 3; const OPEN = 3.4, COMES = 1.5, LETTER = 0.062, AGAIN = 0.048, LISTEN = 1.3;
export type Phase = 'open' | 'serve' | 'back' | 'end';
export type Mark = 'solved' | 'heard' | 'sent';
export interface Visitor { readonly wish: Wish; /** what they say now, and seconds for it */ say: readonly string[]; long: number; mark: Mark | null; /** was in room 12 */ back: boolean; /** wrong things they were given */ wrong: number }
export type News = { phase: Phase } | { next: number } | { gave: Thing; right: boolean; who: number } | { heard: number } | { sent: number };

/** One consultation hour, from the first look to the end of work. */
export class Hours {
  phase: Phase = 'open'; /** seconds of it */ t = 0; /** seconds that are left */ left = SECONDS;
  readonly people: Visitor[]; /** who is still to come, the first one is at the desk */ line: number[]; /** seconds of the one at the desk: below 0 they are on their way */ at = -COMES;
  /** what was said last about somebody, and about whom */ word: { text: string; who: number; mark: Mark | 'wrong' } | null = null;
  on: ((what: News) => void) | null = null;
  constructor(private readonly rnd: () => number = Math.random) {
    const mix = <T>(all: readonly T[]): T[] => { const left = [...all]; return Array.from(all, () => left.splice(Math.floor(rnd() * left.length), 1)[0]); };
    // every thing is needed once, one of them twice, and three only want to talk
    const first = THINGS.map((k) => mix(WISHES.filter((w) => w.needs === k))), twice = Math.floor(rnd() * THINGS.length), most = [...first.map(([w]) => w), first[twice][1]], talks = mix(WISHES.filter((w) => !w.needs)).slice(0, PEOPLE - most.length);
    let all = mix([...most, ...talks]); for (let i = 0; i < 60 && (!all[0].needs || all.some((w, k) => k > 0 && w.needs === all[k - 1].needs)); i++) all = mix(all);
    this.people = all.map((w) => ({ wish: w, say: w.say, long: w.say.join(' ').length * LETTER, mark: null, back: false, wrong: 0 })); this.line = all.map((_, i) => i);
  }
  /** Who is at the desk. */
  get who(): Visitor | null { return this.line.length ? this.people[this.line[0]] : null; }
  get done(): number { return this.people.filter((p) => p.mark === 'solved' || p.mark === 'heard').length; }
  count(mark: Mark): number { return this.people.filter((p) => p.mark === mark).length; }
  get won(): boolean { return this.done >= ENOUGH; }
  /** Whether somebody stands at the desk who can be given something, and whether they can still be sent on. */
  get open(): boolean { return this.phase === 'serve' && this.at >= 0; }
  get passes(): boolean { return this.open && !this.who!.back; }
  /** How much of it is said, from 0 to 1. */
  get said(): number { const { who } = this; return who ? Math.min(1, Math.max(0, this.at) / who.long) : 1; }
  update(dt: number): void {
    this.t += dt; if (this.phase === 'end') return; if (this.phase === 'open') { if (this.t > OPEN) this.go('serve'); return; }
    this.left = Math.max(0, this.left - dt); if (!this.left) { this.go('end'); return; }
    if (this.phase === 'back') { if (this.t > RETURN) this.go('serve'); return; }
    const was = this.at, who = this.who!; this.at += dt; if (was < 0 && this.at >= 0) { this.word = null; this.on?.({ next: this.line[0] }); }
    if (!who.wish.needs && this.at > who.long + LISTEN) { const i = this.line[0]; this.leave('heard', this.one(HEARD)); this.on?.({ heard: i }); this.next(); }
  }
  /** Something from the desk for whoever stands there. */
  give(thing: Thing): boolean {
    if (!this.open) return false; const who = this.who!, i = this.line[0], right = who.wish.needs === thing;
    if (right) this.leave('solved', this.one(THANKS)); else { who.wrong++; this.left = Math.max(0.01, this.left - FINE); this.word = { text: this.one(WRONG), who: i, mark: 'wrong' }; }
    this.on?.({ gave: thing, right, who: i }); if (right) this.next(); return right;
  }
  /** To room 12. Whoever was there already cannot be sent there again: it is closed. */
  send(): boolean { if (!this.passes) return false; const i = this.line[0]; this.leave('sent', this.one(SENT)); this.on?.({ sent: i }); this.next(); return true; }
  private one(all: readonly string[]): string { return all[Math.floor(this.rnd() * all.length)]; }
  private leave(mark: Mark, text: string) { const i = this.line.shift()!; this.people[i].mark = mark; this.word = { text, who: i, mark }; this.at = -COMES; }
  private next() {
    if (this.line.length) return; const back = this.people.flatMap((p, i) => (p.mark === 'sent' ? [i] : [])); if (!back.length) { this.go('end'); return; }
    back.forEach((i, n) => { const p = this.people[i]; p.mark = null; p.back = true; p.say = [BACK[n % BACK.length], p.wish.say[p.wish.say.length - 1]]; p.long = p.say.join(' ').length * AGAIN; }); this.line = back; this.go('back');
  }
  private go(phase: Phase) { this.phase = phase; this.t = 0; if (phase !== 'end') this.at = -COMES; if (phase === 'back' || phase === 'end') this.word = null; this.on?.({ phase }); }
}
