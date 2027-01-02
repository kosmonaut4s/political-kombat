import { BOARDS } from '../city/places';
import { quiet } from '../people/routes';
import { MARKS } from '../plan/marks';
import { COURT, Deal, type Signed, startsOf, TALKS } from './deal';
import { findWay, type Roll } from './way';

export type JobKind = 'parcel' | 'race' | 'sign' | 'lost' | 'rally' | 'drift' | 'taxi' | 'photo' | 'drone' | 'clues' | 'deal' | 'speech' | 'hours';
/** What somebody in the street wants done. `say` is how they ask for it. */
export const JOBS: Readonly<Record<JobKind, { name: string; say: string; /** what is said when it is done */ done?: string }>> = {
  parcel: { name: 'Eilpost', say: 'Dieses Päckchen muss sofort weg. Es liegt erst seit drei Legislaturperioden hier.' },
  race: { name: 'Amtsrallye', say: 'Sieben Schalter, einer nach dem anderen, und jeder schließt gleich. Der übliche Behördengang, nur schneller.' },
  sign: { name: 'Unterschriften', say: 'Acht Unterschriften fehlen noch. Wofür? Das steht auf Seite 400, die fehlt auch.' },
  lost: { name: 'Fundbüro', say: 'Hier in der Nähe ist ein Wahlversprechen verloren gegangen. Ich sage nur warm oder kalt.' },
  rally: { name: 'Dienstwagenrallye', say: 'Acht Tore auf der Straße. Nimm irgendein Fahrzeug, die Uhr läuft erst, wenn Du sitzt. Dienstlich, versteht sich.', done: 'Alle Tore geschafft. Das Fahrtenbuch schreibt sich von allein.' },
  drift: { name: 'Driftprüfung', say: 'Zeig dem Prüfer 120 Meter Drift. Nimm ein Fahrzeug und zieh in der Kurve die Handbremse.', done: 'Bestanden. Der Prüfer möchte jetzt bitte aussteigen.' },
  taxi: { name: 'Taxischein', say: 'Jemand wartet auf ein Taxi, und das bist jetzt Du. Nimm ein Fahrzeug und hol die Person ab.', done: 'Angekommen. Die Quittung kommt per Fax, das Trinkgeld im Herbst.' },
  photo: { name: 'Beweisfoto', say: 'Drei Orte, drei Fotos. Das Amt glaubt erst, dass es sie gibt, wenn sie abgeheftet sind.', done: 'Drei Fotos, ein Beweis: Berlin gibt es wirklich.' },
  drone: { name: 'Verdächtige Drohne', say: 'Da fliegt etwas Verdächtiges. Bleib dran, aber nicht zu nah, sonst merkt sie es.', done: 'Die Drohne liefert eine Wurst ins Ministerium. Auf dem Karton steht: Keine Wurst.' },
  clues: { name: 'Spurensuche', say: 'Drei Rätsel, drei berühmte Orte, kein Pfeil. Nur Du, Dein Kopf und die große Karte.', done: 'Die Spur endet hier. Am Ziel liegt ein Zettel: Gut gemacht, bitte alles zurücklegen.' },
  deal: { name: 'Koalitionsverhandlung', say: 'Drei Tische, ein Vertrag. Jede Unterschrift freut den einen und ärgert den nächsten. Gewonnen hat, wer alle drei gleich unzufrieden macht.', done: 'Einigung! Alle drei sind gleich unzufrieden. Das nennt man Kompromiss.' },
  speech: { name: 'Phrasen-Duell', say: 'Zwei Pulte, ein Publikum. Triff die leeren Phrasen im Takt. Alles, was man nachprüfen kann, lässt Du vorbei.' },
  hours: { name: 'Bürgersprechstunde', say: 'Zehn Leute, zehn kleine Anliegen, drei Minuten. Hör zu, hilf gleich, oder schick sie weiter. Weiterschicken geht am schnellsten.' },
};
/** What a passenger wants besides getting there; `ask` stands below the name of the job. */
export const WISHES = [
  { id: 'slow', say: 'Bitte nie schneller als 30. Mir wird sonst die Rente schlecht.', ask: 'Nicht schneller als 30' },
  { id: 'keep', say: 'Bloß nicht stehen bleiben! Wer bremst, wird befragt.', ask: 'Nicht stehen bleiben' },
  { id: 'drift', say: 'Einmal richtig driften, bitte. Ich war 40 Jahre im Archiv.', ask: 'Einmal driften' },
] as const;
/** What leads to a famous place without saying its name. */
export const RIDDLES: Readonly<Record<string, string>> = {
  gate: 'Vier Pferde fahren seit Jahrhunderten los und kommen nie an. Stell Dich darunter.', reichstag: 'Unter der Glaskuppel wird viel geredet. Sie ist trotzdem durchsichtig.',
  kanzleramt: 'Die Berliner nennen es Waschmaschine. Gewaschen wird hier in Unschuld.', potsdamer: 'Hier stand einst eine der ersten Ampeln Europas. Seitdem wartet man.',
  friedrichstrasse: 'Ein Bahnhof, an dem viele Tränen flossen. Heute meist wegen der Anschlüsse.', gendarmenmarkt: 'Zwei Dome und ein Konzerthaus stehen im Dreieck. Keiner gibt nach.',
  museumsinsel: 'Fünf Häuser voller alter Sachen, und ringsum fließt Wasser.', fernsehturm: 'Der höchste Berliner trägt eine Kugel und steht nie im Stau.',
  rathaus: 'Es ist rot, und zwar wegen der Ziegel. Drinnen wird die Stadt regiert.', alexanderplatz: 'Ein Zar gab den Namen. Alle sagen nur die Hälfte davon.',
  checkpoint: 'Ein kleines Häuschen mitten auf der Straße. Früher wichtig, heute sehr fotografiert.', 'hallesches-tor': 'Ein Tor ohne Tor, eine U-Bahn oben, ein Kanal unten.',
  oranienplatz: 'Hier war ein Kanal, jetzt ist hier Wiese. Such im Osten von Kreuzberg.', hauptbahnhof: 'Züge fahren hier oben, unten und manchmal auch ab.',
  siegessaeule: 'Eine goldene Dame steht auf 285 Stufen und hat den Verkehr im Blick.', bellevue: 'Im Schloss am Park wohnt das höchste Amt. Der Name heißt schöne Aussicht.',
  hkw: 'Eine Auster aus Beton liegt am Park. Perlen gibt es drinnen.', volksbuehne: 'Ein Theater im Nordosten, das dem Volk schon im Namen gehört.',
  charite: 'Ein Turm voller Betten. Sein Name ist französisch und heißt Nächstenliebe.', 'hackesche-hoefe': 'Acht Höfe hintereinander. Wer den ersten findet, hat noch sieben vor sich.',
};
export const JOB_KINDS = Object.keys(JOBS) as JobKind[];
/** What anybody in the street can want: not what takes place on one spot only. */
export const inStreet = (kind: JobKind): boolean => kind !== 'deal' && kind !== 'speech' && kind !== 'hours';

export interface Stop { readonly x: number; readonly z: number; /** the famous place that it is */ readonly id?: string }
export interface Plan { kind: JobKind; stops: Stop[]; seconds: number; /** what the passenger wants, as a number in WISHES */ wish?: number; /** how everybody feels at the start of each chapter of the treaty */ starts?: Deal['starts'] }

/** Metres between two places of the grid, what somebody runs in a second, and how far from a memorial everything stays. */
const GRID = 1.5, RUN = 5, CALM = 10;
/** Metres that somebody without practice drives in a second, and how much longer a street is than the straight line. */
const PACE = 5.5, BENT = 1.5;
/** Metres of drifting that the examiner wants to see, and seconds a job waits for somebody to find a vehicle. */
export const DRIFT = 120; const PATIENCE = 300;
/** Every place on the pavement, or for wheels on the road, that can be reached on foot within `most` metres, and how long the way there is. The way goes along the grid, so that the real one is up to a third shorter. */
export function reach(roll: Roll, x: number, z: number, most: number, want = 1): (Stop & { d: number })[] {
  const WIDE = 1024, HALF = WIDE / 2, seen = new Set([HALF * WIDE + HALF]), out: (Stop & { d: number })[] = [], n = Math.floor(most / GRID);
  let edge = [HALF * WIDE + HALF];
  for (let d = 1; d <= n && edge.length; d++) {
    const next: number[] = [];
    for (const k of edge) for (const step of [1, -1, WIDE, -WIDE]) {
      const q = k + step; if (seen.has(q)) continue; seen.add(q);
      const px = x + ((q % WIDE) - HALF) * GRID, pz = z + (Math.floor(q / WIDE) - HALF) * GRID, cost = roll(px, pz); if (cost === null) continue;
      next.push(q); if (cost === want && !quiet(px, pz, CALM)) out.push({ x: px, z: pz, d: d * GRID });
    }
    edge = next;
  }
  return out;
}

/** Every place in the middle of a street round about: a vehicle gets wherever somebody can walk who does not need a gap between two posts. */
const streets = (roll: Roll, x: number, z: number, most = 240) => reach(roll, x, z, most, 1.6).filter((s) => [2.5, -2.5].every((n) => roll(s.x + n, s.z) === 1.6 && roll(s.x, s.z + n) === 1.6));

/** Works out where to go and how much time there is for it, or null where there is no room for that. `rnd` gives numbers from 0 up to 1. */
export function plan(kind: JobKind, roll: Roll, x: number, z: number, rnd: () => number = Math.random): Plan | null {
  const pick = <T>(all: readonly T[]): T | undefined => all[Math.floor(rnd() * all.length)], far = (a: Stop, b: Stop) => Math.hypot(a.x - b.x, a.z - b.z);
  if (kind === 'parcel' || kind === 'lost') {
    const [from, to] = kind === 'parcel' ? [120, 200] : [50, 110], goal = pick(reach(roll, x, z, to).filter((s) => s.d >= from && far(s, { x, z }) > from / 2)); if (!goal) return null;
    return { kind, stops: [{ x: goal.x, z: goal.z }], seconds: Math.ceil(kind === 'parcel' ? 8 + (goal.d / RUN) * 1.15 : 120) };
  }
  // those are played where they are taken, see speech.ts and hours.ts
  if (kind === 'speech' || kind === 'hours') return null;
  if (kind === 'deal') return Math.hypot(COURT.x - x, COURT.z - z) < 40 ? { kind, stops: [], seconds: TALKS, starts: startsOf(rnd) } : null;
  if (kind === 'drift') { const road = pick(streets(roll, x, z, 180)); return road ? { kind, stops: [], seconds: 120 } : null; }
  if (kind === 'photo' || kind === 'clues') {
    if (roll(x, z) === null) return null;
    // the nearest ones that are not right here, one after the other
    const stops: Stop[] = []; let at: Stop = { x, z }, way = 0;
    while (stops.length < 3) { const s = pick(BOARDS.filter((b) => !b.calm && far(b, at) > 60 && far(b, { x, z }) > 60 && stops.every((o) => o.id !== b.id)).sort((a, b) => far(a, at) - far(b, at)).slice(0, kind === 'clues' ? 3 : 1))!; way += far(s, at); stops.push(at = { x: s.x, z: s.z, id: s.id }); }
    return { kind, stops, seconds: Math.min(840, Math.ceil((kind === 'clues' ? 150 : 45) + (way / RUN) * BENT)) };
  }
  if (kind === 'drone') {
    // it follows the way that somebody would walk who wants to get there, and never comes near a memorial
    const free: Roll = (a, b) => (quiet(a, b, CALM) ? null : roll(a, b)), goal = pick(reach(roll, x, z, 210).filter((s) => far(s, { x, z }) > 85 && far(s, { x, z }) < 108)); if (!goal) return null;
    const all = findWay(free, x, z, goal.x, goal.z); let step = all.next(); while (!step.done) step = all.next(); const line = step.value; if (!line || line.length < 8) return null;
    const stops: Stop[] = []; let long = 0; for (let i = 0; i < line.length; i += 2) { const s = { x: line[i], z: line[i + 1] }, last = stops.at(-1); if (!last && far(s, { x, z }) < 9) continue; /* not right above the head */ if (last) long += far(s, last); stops.push(s); }
    return { kind, stops, seconds: Math.ceil(30 + long / FLIES) };
  }
  const stops: Stop[] = []; let at: Stop = { x, z }, way = 0;
  if (kind === 'rally') {
    // from the middle of a square the first street may be far away
    const all = streets(roll, x, z), first = all.some((s) => far(s, at) > 45 && far(s, at) < 85) ? 85 : 200;
    for (let tries = 0; stops.length < 8; ) {
      const goal = pick(all.filter((s) => far(s, at) > 45 && far(s, at) < (stops.length ? 85 : first) && stops.every((o) => far(o, s) > 28)));
      if (!goal) { if (!stops.length || ++tries > 8) return null; stops.length = 0; at = { x, z }; way = 0; continue; }
      way += far(goal, at); stops.push(at = { x: goal.x, z: goal.z });
    }
    return { kind, stops, seconds: Math.ceil(15 + (way * BENT) / PACE) };
  }
  if (kind === 'taxi') {
    // both of them stand on the pavement, close to a road that leads from one to the other
    const all = streets(roll, x, z), kerb = (min: number, max: number) => { for (let i = 0; i < 40; i++) { const s = pick(all.filter((o) => far(o, at) > min && far(o, at) < max)); const stand = s && reach(roll, s.x, s.z, 9)[0]; if (stand) return { x: stand.x, z: stand.z }; } return null; };
    for (const [min, max] of [[30, 170], [100, 200]]) { const s = kerb(min, max); if (!s) return null; way += far(s, at); stops.push(at = s); }
    return { kind, stops, seconds: Math.ceil(35 + (way * BENT) / PACE), wish: Math.floor(rnd() * WISHES.length) };
  }
  // a race that has run into a dead end begins anew
  if (kind === 'race') for (let tries = 0; stops.length < 7; ) {
    const goal = pick(reach(roll, at.x, at.z, 60).filter((s) => s.d >= 30 && far(s, at) > 20 && stops.every((o) => far(o, s) > 18)));
    if (!goal) { if (!stops.length || ++tries > 5) return null; stops.length = 0; at = { x, z }; way = 0; continue; }
    stops.push(at = { x: goal.x, z: goal.z }); way += goal.d;
  } else {
    const all = reach(roll, x, z, 75).filter((s) => s.d > 12);
    for (let tries = 0; stops.length < 8 && tries < 400; tries++) { const s = pick(all); if (s && stops.every((o) => far(o, s) > 13)) stops.push({ x: s.x, z: s.z }); }
    if (stops.length < 8) return null;
    // always on to the nearest one, with a detour round corners
    const left = [...stops]; while (left.length) { left.sort((a, b) => far(a, at) - far(b, at)); const s = left.shift()!; way += far(s, at) * 1.6; at = s; }
  }
  return { kind, stops, seconds: Math.ceil(10 + (way / RUN) * 1.2) };
}

/** How it feels to be so many metres away from something that is lost. */
export const heat = (d: number): string => (d < 7 ? 'kochend heiß' : d < 16 ? 'heiß' : d < 30 ? 'warm' : d < 55 ? 'kühl' : 'eiskalt');

/** Metres from which a stop counts: on foot, on wheels, and at a famous place that has been guessed. */
export const TOUCH = 2.2; const WHEELS = 6.5, GUESSED = 9;
/** From how far away a place gets on a photo, metres a second of the drone, how near and how far one may be to it, and for how many seconds it does not matter. */
const SHOT = 45, FLIES = 3.3; export const NEAR = 5, FAR = 24, DOUBT = 6;
/** Stops that come one after the other. */
const ORDERED: readonly JobKind[] = ['race', 'rally', 'taxi', 'drone', 'clues'], DRIVEN: readonly JobKind[] = ['rally', 'drift', 'taxi'];
/** What somebody drives: metres a second, and whether it slides. */
export interface Drives { readonly speed: number; readonly drifts: boolean }
/** A job on its way. */
export class Job {
  readonly kind: JobKind; readonly all: number; readonly wish; /** the treaty, and how everybody feels about it */ readonly deal: Deal | null; left: Stop[]; time: number; state: 'on' | 'won' | 'lost' = 'on';
  /** it needs a vehicle, and nobody is in one yet */ waits: boolean;
  /** metres of drifting; seconds that the drone has been unhappy; the passenger complains just now */ drifted = 0; doubt = 0; cross = false;
  /** where the drone is, and where it looks to */ readonly fly = { x: 0, z: 0, turn: 0 };
  /** seconds without a vehicle, later with the passenger on board, who gives it a moment to start */ private idle = 0;
  constructor({ kind, stops, seconds, wish, starts }: Plan) { this.kind = kind; this.deal = starts ? new Deal(starts) : null; this.left = [...stops]; this.all = stops.length; this.time = seconds; this.waits = DRIVEN.includes(kind); this.wish = wish === undefined ? null : WISHES[wish]; if (kind === 'drone') Object.assign(this.fly, stops[0]); }
  /** What to go for now: where there is an order the next one, otherwise the nearest. */
  goal(x: number, z: number): Stop { const { left, kind } = this; return kind === 'drone' ? this.fly : ORDERED.includes(kind) ? left[0] : left.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)); }
  /** The same for maps and routes: nothing where it has to be found out. */
  leads(x: number, z: number): Stop | null { return this.left.length && this.kind !== 'lost' && this.kind !== 'clues' ? this.goal(x, z) : null; }
  /** The famous place that somebody has in the picture. `yaw`: where the camera looks to */
  sees(x: number, z: number, yaw: number): Stop | null {
    if (this.kind !== 'photo' || this.state !== 'on') return null;
    return this.left.find((s) => { const m = MARKS.find((e) => e.id === s.id)!; return Math.hypot(s.x - x, s.z - z) < SHOT && [m, s].some((o) => { const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz); return d > 1 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d > 0.85; }); }) ?? null;
  }
  /** It is in the file. */
  snap(s: Stop) { this.left = this.left.filter((o) => o !== s); if (!this.left.length) this.state = 'won'; }
  /** Somebody at one of the three tables is asked to sign. */
  sign(i: number): Signed { const how = this.deal!.sign(i); if (how === 'done') this.state = 'won'; return how; }
  /** True when a stop was reached. */
  update(dt: number, x: number, z: number, ride: Drives | null = null): boolean {
    if (this.state !== 'on') return false;
    if (this.waits) { if (ride) { this.waits = false; this.idle = 0; } else { if ((this.idle += dt) > PATIENCE) this.state = 'lost'; return false; } }
    const { kind, wish } = this; let hit = false, fast = 1;
    if (kind === 'drift') { if (ride?.drifts && (this.drifted += ride.speed * dt) >= DRIFT) this.state = 'won'; }
    else if (kind === 'drone') this.follow(dt, x, z);
    else if (kind !== 'photo' && kind !== 'deal') {
      const goal = this.goal(x, z), d = Math.hypot(goal.x - x, goal.z - z), aboard = kind === 'taxi' && this.left.length === 1;
      if (aboard) { this.idle += dt; if (ride?.drifts) this.drifted += ride.speed * dt; this.cross = !!ride && (wish!.id === 'slow' ? ride.speed > 8.6 : wish!.id === 'keep' && this.idle > 5 && ride.speed < 2 && d > 25); if (this.cross) fast = 3; }
      // a taxi has to stop, and the last wish is one that has to be granted
      hit = kind === 'taxi' ? !!ride && d < WHEELS && ride.speed < 2 && (!aboard || wish!.id !== 'drift' || this.drifted > 8) : kind === 'rally' ? !!ride && d < WHEELS : d < (kind === 'clues' ? GUESSED : TOUCH);
      if (hit) this.snap(goal);
    }
    if ((this.state as Job['state']) === 'on' && !hit && (this.time -= dt * fast) <= 0) { this.time = 0; this.state = 'lost'; }
    return hit;
  }
  private follow(dt: number, x: number, z: number) {
    const { fly } = this, d = Math.hypot(fly.x - x, fly.z - z); this.doubt = d < NEAR || d > FAR ? this.doubt + dt : Math.max(0, this.doubt - dt); if (this.doubt > DOUBT) { this.state = 'lost'; return; }
    // whoever comes too near makes it hurry, and it does not wait for anybody
    for (let go = FLIES * (d < NEAR ? 1.5 : 1) * dt; go > 0 && this.left.length; ) { const s = this.left[0], dx = s.x - fly.x, dz = s.z - fly.z, l = Math.hypot(dx, dz); if (l > 0.01) fly.turn = Math.atan2(dx, dz); if (l > go) { fly.x += (dx / l) * go; fly.z += (dz / l) * go; break; } fly.x = s.x; fly.z = s.z; go -= l; this.left.shift(); }
    if (!this.left.length) this.state = 'won';
  }
}
