import { onRoof, ROOFS } from '../city/roofs';
import { PLACES, trackOf } from './fests';

/**
 * "Wer hat in Berlin das Licht ausgemacht?": a story in five chapters, for each player on their own. The last gas lantern of the city has seen who it was: the main fuse, which has
 * had enough after 140 years without a day off. One follows her footprints, which are only seen in the light of the lantern, catches her, gets the five stamps for her holiday, and
 * throws the switch on the roof. Everything here is plain numbers and words; view/Tale.ts shows it, and what somebody does is counted in the small classes below.
 */
export type Who = 'lantern' | 'fuse';
export interface Line { who: Who; text: string }
/** `talk`: what is said when the chapter begins, and `place` where it is played. */
export interface Chapter { name: string; goal: string; place: string; talk: readonly Line[]; /** said once, after the talk */ tip: string }
export const TALE = 'Wer hat in Berlin das Licht ausgemacht?';
export const TALKERS: Readonly<Record<Who, string>> = { lantern: 'Laterne Nummer 1826', fuse: 'Die Hauptsicherung' };
const L = (text: string): Line => ({ who: 'lantern', text }), F = (text: string): Line => ({ who: 'fuse', text });
export const CHAPTERS: readonly Chapter[] = [
  { name: 'Die letzte Laterne', goal: 'Triff die Gaslaterne', place: 'Potsdamer Platz', talk: [], tip: '' },
  {
    name: 'Spuren im Licht', goal: 'Folge den leuchtenden Spuren', place: 'Spuren im Licht',
    talk: [
      L('Erschrick nicht. Ich bin Laterne Nummer 1826. Das ist auch mein Baujahr.'), L('Ich brenne mit Gas, nicht mit Strom. Darum habe ich als Einzige gesehen, wer in Berlin das Licht ausgemacht hat.'),
      L('Sie lief auf zwei Federn davon, mit einem Koffer in der Hand. Ihre Spuren leuchten nur in meinem Licht.'), L('Geh Du vor, ich leuchte. Und keine Sorge, ich falle nicht auf. In Berlin bin ich nicht das Seltsamste auf der Straße.'),
    ], tip: 'Bleib bei den Spuren. Die Laterne läuft neben Dir und macht sie sichtbar.',
  },
  { name: 'Die Hauptsicherung', goal: 'Fang die Hauptsicherung', place: 'Leipziger Platz', talk: [], tip: 'Lädt sie sich auf, geh raus aus dem Kreis. Nach dem Knall ist sie müde, dann pack sie!' },
  {
    name: 'Der Urlaubsantrag', goal: 'Hol ihr fünf Stempel', place: 'Hinter dem Roten Rathaus',
    talk: [
      F('Na gut. Ihr habt mich. Ich bin nicht kaputt. Ich bin nur müde.'), F('Ich halte ganz Berlin zusammen. Jede Lampe, jede Reklame, jede Rolltreppe. Und niemand sagt Danke.'),
      L('Kind, ich leuchte seit zweihundert Jahren. Wenn man nicht mehr kann, stellt man einen Antrag.'), F('Habe ich! 1885. Er wird noch geprüft. Es fehlen fünf Stempel.'),
      L('Dann holen wir die jetzt. Das Amt hat heute draußen geöffnet, hinter dem Roten Rathaus. Geöffnet ist relativ.'),
    ], tip: 'Es hat immer nur ein Schalter offen. Lauf hin, bevor er wieder zumacht.',
  },
  {
    name: 'Licht an', goal: 'Leg den Hauptschalter um', place: 'Dach vom Club Überstunden',
    talk: [
      F('Genehmigt. Da steht wirklich: genehmigt. Mir wird ganz warm im Gewinde.'), L('Schön. Aber wer hält so lange das Licht?'),
      F('Dafür gibt es den Hauptschalter. Steht er auf Selbstbetrieb, läuft Berlin allein. Den hat nur nie jemand gefunden.'), F('Er steht auf dem Dach vom Club Überstunden. Der Letzte macht dort das Licht an. Das steht sogar am Haus.'),
    ], tip: 'Nimm am leuchtenden Eingang den Aufzug nach oben.',
  },
];
/** So many chapters, and the state of somebody who has done them all. */
export const LAST = CHAPTERS.length;
/** What is said at the end. */
export const END: readonly Line[] = [
  L('Da ist es wieder. Zweihundert Jahre, und es ist jedes Mal schön.'), F('Ich schicke Euch eine Karte. Vom Meer. Da gibt es keine Steckdosen.'),
  L('Am Potsdamer Platz bleibt es dunkel. Das ist kein Schalter, das ist ein Streit: Rot, Gelb und Grün sitzen in der Ampel und reden über den Haushalt. Geh hin, auf Dich hören sie vielleicht.'),
  L('Danach der Alexanderplatz. Du brauchst dort keinen Antrag. Lauf los, das Licht kommt hinterher.'), L('Wenn Du willst, komme ich mit Dir mit. Ich habe ja jetzt Zeit.'),
];
/** What the lantern says to somebody who asks for nothing special. */
export const SMALL_TALK: readonly string[] = [
  'Früher kam jeden Abend ein Mann mit einer Leiter und hat mich angezündet. Wir haben nie über Politik geredet. Das war die beste Beziehung meines Lebens.',
  'Die neuen Lampen haben einen Bewegungsmelder. Ich hatte immer Haltung.',
  'Man sagt, ich sei veraltet. Das hat man über das Fax auch gesagt, und das Amt hat noch siebenundvierzig.',
  'Ich war schon gegen den Ausbau, da wusste noch niemand, was gebaut wird.',
  'Wenn es dunkel wird, zeigt sich, wer leuchtet. Und wer nur eine Werbung war.',
];
/** What the fuse calls out when she is touched, and what is on the stamps. */
export const CRIES = ['Ich arbeite nicht mehr!', 'Seit 1885 kein freier Tag!', 'Na gut. Ich bin müde …'] as const;
export const STAMPS = [
  'Eingangsstempel. Er bestätigt, dass ein Stempel eingegangen ist.', 'Zuständigkeit geklärt. Zuständig ist Schalter 4. Schalter 4 sieht das anders.', 'Dringlichkeit eingestuft als: später.',
  'Vertretung geregelt. Es vertritt sie: eine Taschenlampe.', 'Genehmigt! Zwei Wochen, ab sofort. Der Resturlaub von 1886 ist leider verfallen.',
] as const;
export const LUNCH = 'Mittagspause! Ein anderer Schalter hat jetzt auf.';

/** Where the lantern waits. Yaw 0 looks to +z, a quarter turn to +x. */
export const START = { x: -205.5, z: 834, yaw: 0.6 };
/** The way of the footprints, x and z in turn, from the lantern to the power cabinet: over pavements and streets only. */
export const TRAIL: readonly number[] = [-205.5, 834, -202.5, 832.5, -186, 816.5, -182.2, 812, -181.5, 809, -181.5, 780.5, -180.8, 777.7, -178.5, 776, -157.5, 768.7, -154.5, 768.7, -151.5, 770.2, -147.8, 775.5, -109.5, 813.3, -106.5, 815, -96, 818.7, -93, 821, -85.7, 828.5, -84, 831.5, -71, 869, -70.3, 876.5, -69.2, 881, -68.8, 888.5, -67.3, 891.5, -63.4, 895.8, -62.9, 897, -63.4, 898, -70.5, 904.8, -82.5, 913.8, -85.5, 915.3, -106.5, 915.5, -112.3, 914.4, -113.3, 914.7, -115.7, 917.8, -117, 918.3, -130.5, 918.7, -135, 919.8, -140.8, 920.2, -141.8, 920.7, -143.8, 930.5, -144.2, 935, -145.7, 941, -150.8, 950, -151.1, 951.5, -150, 957.5, -150, 972.5, -152.8, 987.5, -153, 995, -151.5, 1004, -151.3, 1017.3, -150.8, 1018.3, -147, 1019.7, -142.5, 1022.8, -141, 1023.1, -139.5, 1022.8, -136.5, 1020.5, -121.7, 1005.5, -118.3, 999.5, -111.2, 993, -99.5, 990];
/** The power cabinet at its end, with its door to where the footprints come from. */
export const CABINET = { x: -96.6, z: 990, yaw: -Math.PI / 2 };
/** What she has lost on the way: metres along it, and what one reads there. */
export const CLUES = [
  { id: 'stundenzettel', far: 95, act: 'Stundenzettel lesen', title: 'Stundenzettel', text: 'Hauptsicherung, im Dienst seit 1885. Überstunden: 1.236.108. Ausgezahlt: 0. Unterschrift des Chefs: unleserlich.' },
  { id: 'antrag', far: 215, act: 'Urlaubsantrag lesen', title: 'Urlaubsantrag', text: 'Eingereicht 1885. Grund: müde. Vermerk vom Amt: wird geprüft. Neuer Vermerk, 1926: wird noch geprüft. Neuer Vermerk, heute: bitte noch einmal einreichen.' },
  { id: 'postkarte', far: 335, act: 'Postkarte lesen', title: 'Postkarte, nie abgeschickt', text: 'Liebe Kollegen im Kraftwerk! Ich fahre ans Meer. Sagt den Lampen bitte, dass es nicht an ihnen liegt. Eure Hauptsicherung' },
] as const;
/** The office under the open sky: its middle, and how far the counters stand from it. */
export const OFFICE = { x: 2168, z: 198, r: 13, desks: 6 } as const;
const CLUB = ROOFS.find((r) => r.id === 'ueberstunden')!;
/** The switch on the roof, at the rail that looks to the street, and where one stands before it. */
export const SWITCH = { ...onRoof(CLUB, 1.6, 6.2), y: CLUB.y + 0.15, yaw: CLUB.turn + Math.PI, roof: CLUB };
/** Metres in which one can do something with each of them. */
export const NEAR = { lantern: 2.6, clue: 2, cabinet: 3.7, switch: 2.4 } as const;

/** Metres around the lantern in which footprints are seen, between two of them, and from the trail within which somebody is on it. */
export const LIGHT = 14, PACE = 0.72; const ON = 7;
interface Line2 { long: number; at(s: number): { x: number; z: number; yaw: number } }
/** Places along the way of the footprints. */
export const TRACK: Line2 = (() => {
  const n = TRAIL.length / 2, far = [0]; for (let i = 1; i < n; i++) far.push(far[i - 1] + Math.hypot(TRAIL[i * 2] - TRAIL[i * 2 - 2], TRAIL[i * 2 + 1] - TRAIL[i * 2 - 1]));
  const long = far[n - 1];
  return { long, at(s) {
    const d = Math.max(0, Math.min(long, s)); let i = 1; while (i < n - 1 && far[i] < d) i++; const k = (d - far[i - 1]) / (far[i] - far[i - 1]), [ax, az, bx, bz] = [TRAIL[i * 2 - 2], TRAIL[i * 2 - 1], TRAIL[i * 2], TRAIL[i * 2 + 1]];
    return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, yaw: Math.atan2(bx - ax, bz - az) };
  } };
})();
/** How far along the footprints somebody has come. Whoever finds them again further on goes on from there. */
export class Trail {
  seen = 0;
  update(x: number, z: number): void { for (let s = this.seen + 1; s <= TRACK.long; s += 1) { const at = TRACK.at(s); if (Math.hypot(at.x - x, at.z - z) < ON) { if (s > this.seen) this.seen = s; } else if (s > this.seen + 60) break; } }
  /** Where to go next: a little ahead of where somebody is. */
  get next(): { x: number; z: number } { return TRACK.at(this.seen + 16); }
  get done(): boolean { return this.seen > TRACK.long - 6; }
}

/** Where the lantern walks: at the left of somebody, so that it does not stand between them and the camera; at their right where there is a wall, and in a narrow place where they have walked themselves. */
export function beside({ x, y, z, heading }: { x: number; y: number; z: number; heading: number }, sweep: (x: number, y: number, z: number, dx: number, dy: number, dz: number, most: number, r: number) => number): { x: number; z: number } {
  const c = Math.cos(heading), s = Math.sin(heading); for (const k of [1, -1]) if (sweep(x, y + 1, z, c * k, 0, -s * k, SIDE + 0.3, 0.35) > SIDE + 0.25) return { x: x + c * k * SIDE, z: z - s * k * SIDE };
  return { x, z };
}
export const SIDE = 1.3;

/** Metres around her in which it strikes when she lets go, and in which she is caught. */
export const SHOCK = 6.5, CATCH = 2.1;
/** She runs faster than anybody can, stands and charges, and is worn out after the bang: seconds of each, and metres a second. */
const RUNS = 3.4, CHARGES = 2.3, WORN = 4.2, FAST = 6.2, SLOW = 2.1, FLEES = 2.2;
export type Mood = 'run' | 'charge' | 'worn' | 'flee' | 'caught';
/** The chase on the square. It goes on as long as it takes: nobody loses here. */
export class Chase {
  private readonly track = trackOf(PLACES.find((p) => p.id === 'leipziger')!);
  mood: Mood = 'run'; /** seconds in this mood */ t = 0; hits = 0; s = 0; private dir = 1; speed = 0;
  /** in this step she has let go; `struck`: and the player was too near */
  bang = false; struck = false; /** in this step she was touched */ touched = false;
  constructor(x: number, z: number) { let best = Infinity; for (let s = 0; s < this.track.long; s += 1) { const a = this.track.at(s), d = Math.hypot(a.x - x, a.z - z); if (d < best) { best = d; this.s = s; } } }
  get at(): { x: number; z: number; yaw: number } { const a = this.track.at(this.s), b = this.track.at(this.s + this.dir * 0.6); return { ...a, yaw: Math.atan2(b.x - a.x, b.z - a.z) }; }
  private to(mood: Mood) { this.mood = mood; this.t = 0; }
  update(dt: number, me: { x: number; z: number } | null): void {
    this.bang = this.struck = this.touched = false; if (this.mood === 'caught') { this.t += dt; this.speed = 0; return; }
    const was = this.at, d = me ? Math.hypot(me.x - was.x, me.z - was.z) : Infinity;
    // she turns round when somebody stands in her way
    if (this.t === 0 && (this.mood === 'run' || this.mood === 'flee') && me) { const a = this.track.at(this.s + 4), b = this.track.at(this.s - 4), go = Math.hypot(a.x - me.x, a.z - me.z) >= Math.hypot(b.x - me.x, b.z - me.z) ? 1 : -1; this.dir = go; }
    this.t += dt; const want = this.mood === 'run' ? FAST : this.mood === 'flee' ? FAST + 1.5 : this.mood === 'worn' ? SLOW : 0; this.speed += (want - this.speed) * Math.min(1, dt * 7); this.s += this.dir * this.speed * dt;
    if (this.mood === 'charge') { if (this.t >= CHARGES) { this.bang = true; this.struck = d < SHOCK; this.to('worn'); } return; }
    if (d < CATCH && this.mood !== 'flee') {
      // whoever grabs her while she is full of power gets some of it
      if (this.mood === 'run') { this.struck = this.bang = true; this.to('flee'); return; }
      this.hits++; this.touched = true; this.to(this.hits >= CRIES.length ? 'caught' : 'flee'); return;
    }
    if (this.t >= (this.mood === 'run' ? RUNS : this.mood === 'flee' ? FLEES : WORN)) this.to(this.mood === 'worn' ? 'run' : 'charge');
  }
  /** 0 to 1: how near she is to letting go. */
  get power(): number { return this.mood === 'charge' ? Math.min(1, this.t / CHARGES) : 0; }
}

/** Metres to a counter in which one gets a stamp, seconds between two that open, and how long the first and the last one stay open. */
export const STAND = 1.7; const PAUSE = 1.1, OPEN = [9, 6.4] as const;
/** A place around the middle of the office: 0 to the north, on round over the east; `far` metres from the middle. */
export const deskAt = (i: number, far: number = OFFICE.r): { x: number; z: number; yaw: number } => { const a = (i / OFFICE.desks) * Math.PI * 2; return { x: OFFICE.x + Math.sin(a) * far, z: OFFICE.z - Math.cos(a) * far, yaw: Math.atan2(-Math.sin(a), Math.cos(a)) }; };
/** The counters: always one of them is open, and never the same again. */
export class Counters {
  stamps = 0; open = -1; /** seconds since it has opened, or until the next one does when none is open */ t = -2;
  got = false; missed = false; private last = 0; private n = 0;
  get stays(): number { return OPEN[0] + (OPEN[1] - OPEN[0]) * (this.stamps / (STAMPS.length - 1)); }
  update(dt: number, me: { x: number; z: number } | null): void {
    this.got = this.missed = false; if (this.stamps >= STAMPS.length) { this.open = -1; return; }
    this.t += dt; if (this.open < 0) { if (this.t < 0) return; this.n++; this.open = this.last = (this.last + 2 + ((this.n * 7 + 3) % 3)) % OFFICE.desks; this.t = 0; }
    const at = deskAt(this.open, OFFICE.r - 1.2);
    if (me && Math.hypot(me.x - at.x, me.z - at.z) < STAND) { this.stamps++; this.got = true; } else if (this.t > this.stays) this.missed = true; else return;
    this.open = -1; this.t = -PAUSE;
  }
}
/** A place where the player is wanted. `n`: chapters done. */
export function goalOfTale(n: number, trail: Trail | null): { x: number; z: number } | null {
  if (n === 0) return START; if (n === 1) return trail && !trail.done ? trail.next : CABINET; const p = PLACES.find((e) => e.id === 'leipziger')!;
  return n === 2 ? { x: p.x, z: p.z } : n === 3 ? { x: OFFICE.x, z: OFFICE.z } : n === 4 ? SWITCH.roof.foot : null;
}
