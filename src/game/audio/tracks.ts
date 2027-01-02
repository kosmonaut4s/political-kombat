/**
 * Original compositions written for this project as plain data. Nothing is quoted from existing
 * music; harmony is given as chord symbols, melodies as `note:length` in sixteenths.
 *
 * Pattern letters, one per sixteenth: hits `X` accent, `x` normal, `o` ghost; chords `X`/`x` start,
 * `-` hold; arpeggios `0-9` chord tone, `l` leading tone below the root, `-` hold; `.` is a rest.
 * Bars are separated by `|` and repeat until the section is full. Short bars end with rests.
 */
import type { InstrumentId } from './instruments';

export type MusicId = 'menu' | 'select' | 'storm' | 'gate' | 'plenum' | 'chancellery' | 'studio' | 'press' | 'finisher' | 'victory' | 'story' | 'street' | 'boss' | 'crisis' | 'berlin' | 'hold';

export interface Part {
  inst: InstrumentId;
  kind: 'hit' | 'chord' | 'arp' | 'line';
  gain: number;
  /** 0 always, 1 from medium, 2 from high intensity */
  layer?: 0 | 1 | 2;
  pan?: number;
  /** reverb send */
  send?: number;
  /** lowest root of an arpeggio, centre of a chord */
  at?: string;
  /** arpeggiate the voice-led chord instead of jumping with the root */
  near?: boolean;
  /** accents 0-9 per sixteenth */
  vel?: string;
  /** pattern per section */
  play: Record<string, string>;
}

export interface Track {
  title: string;
  bpm: number;
  /** delay of every second sixteenth, 0..0.33 */
  swing?: number;
  gain: number;
  form: string;
  /** index in `form` where the loop restarts */
  loopFrom?: number;
  chords: Record<string, string>;
  parts: Part[];
}

const all = (sections: string, pattern: string): Record<string, string> => Object.fromEntries([...sections].map((s) => [s, pattern]));
const HOLD = 'x---------------';
const LAST_BAR = `.|.|.|.|.|.|.|${HOLD}`;
const FIRST_BEAT = 'x|.|.|.|.|.|.|.';
const FOUR = 'X...X...X...X...';
const hit = (inst: InstrumentId, gain: number, play: Record<string, string>, o: Partial<Part> = {}): Part => ({ inst, kind: 'hit', gain, play, ...o });
/** Every piece breathes in before a new section and lands on it. */
const joints = (sections: string, landing: string, gain = 0.24): Part[] => [
  hit('riser', gain * 0.8, all(sections, LAST_BAR), { send: 0.3 }), hit('impact', gain * 1.5, all(landing, FIRST_BEAT), { send: 0.3 }), hit('crashNeo', gain * 1.2, all(landing, FIRST_BEAT), { send: 0.4 }),
];

export const TRACKS: Record<MusicId, Track> = {
  // ------------------------------------------------ menus: the same key and the same pulse, so that one passes into the other on a bar line
  // the government quarter at three in the morning, seen through wet glass: a pulse in the floor, a machine that hums, and a melody that is not in a hurry
  menu: {
    title: 'Machtwechsel', bpm: 100, gain: 1, form: 'ABAC',
    chords: { A: 'Cm|Cm|Ab|Ab|Fm|Fm|G|G', B: 'Cm|Ab|Eb|Bb|Cm|Ab|Fm|G', C: 'Ab|Bb|Cm|Cm|Ab|Bb|Gsus4|G' },
    parts: [
      { inst: 'padNeon', kind: 'chord', at: 'G3', gain: 0.6, send: 0.55, play: all('ABC', HOLD) },
      { inst: 'subDeep', kind: 'arp', at: 'F1', gain: 0.3, play: { A: '0-------....0-..', B: '0-----0-..0-....', C: '0---------------' } },
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.3, pan: -0.06, vel: '9.4.6.4.8.4.6.5.', play: { A: '.|.|0.0.0.0.0.0.0.0.|0.0.0.0.0.0.0.2.', B: '0.0.0.0.0.0.0.0.|0.0.0.0.0.0.3.2.', C: '0...0...0...0...' } },
      { inst: 'arpGlass', kind: 'arp', at: 'G4', near: true, gain: 0.26, pan: 0.3, send: 0.55, vel: '7345634573456345', play: { A: '0...1...2...1...|0...2...1...2.1.', B: '0120120120120121', C: '2...1...0...1...' } },
      hit('kickDeep', 0.34, { A: 'x.......|.|x.......|x.........x', C: 'x' }, { send: 0.15 }),
      hit('kickNeo', 0.36, { B: 'x...x...x...x...' }), hit('snareGate', 0.27, { B: '....x.......x...' }, { send: 0.45 }), hit('hatNeo', 0.34, { B: '..x...x...x...xo' }, { pan: -0.25 }),
      hit('gavel', 0.2, { A: 'x|.|.|.|x|.|.|............x.x.', C: 'x|.|.|.' }, { send: 0.7, pan: 0.15 }),
      hit('tear', 0.13, all('AB', '.|.|.|..........x.....'), { pan: 0.4, send: 0.4 }), hit('pipe', 0.12, { A: '......x.........|.|............x...|.' }, { pan: -0.45, send: 0.7 }),
      { inst: 'leadWave', kind: 'line', gain: 0.3, send: 0.55, play: { B: 'G4:6 Eb4:2 C5:8|Eb5:6 D5:2 C5:8|Bb4:6 G4:2 Eb5:8|D5:12 F5:4|G5:6 Eb5:2 C5:8|Eb5:4 C5:4 Ab4:8|F4:4 Ab4:4 C5:8|B4:12 _:4', C: 'C5:12 Eb5:4|D5:12 F5:4|Eb5:8 G5:8|G5:16|C5:12 Ab4:4|D5:12 Bb4:4|C5:16|B4:16' } },
      { inst: 'choirMachine', kind: 'chord', at: 'G3', gain: 0.24, send: 0.7, play: { C: HOLD } },
      { inst: 'bellDigital', kind: 'arp', at: 'C5', near: true, gain: 0.1, pan: -0.3, send: 0.9, play: { A: '......2.....1...|.', C: '......2.....1...' } },
      ...joints('ABC', 'BC', 0.2),
    ],
  },
  // the same night, but somebody has to be chosen
  select: {
    title: 'Kandidatenkür', bpm: 100, gain: 1.05, form: 'AB',
    chords: { A: 'Cm|Cm|Db|Db|Cm|Cm|Bb|G', B: 'Ab|Bb|Cm|Eb|Fm|Ab|G|G' },
    parts: [
      hit('kickNeo', 0.5, { A: 'X.....x.X.....x.', B: 'X.....x.X.x...x.' }), hit('snareGate', 0.38, all('AB', '....X.......X...|....X.......X..o'), { send: 0.35 }),
      hit('hatNeo', 0.46, all('AB', 'xoxoxoxoxoxoxoxo|xoxoxoxoxoxoxxxx'), { pan: 0.22 }), hit('pipe', 0.2, all('AB', '...x..x....x..x.'), { pan: -0.4, send: 0.4 }),
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.46, vel: '9468746894687469', play: all('AB', '0000000000000000|000000000000l000') },
      { inst: 'subDeep', kind: 'arp', at: 'F1', gain: 0.24, play: all('AB', '0-----0-0-----0-') },
      { inst: 'arpGlass', kind: 'arp', at: 'G4', near: true, gain: 0.33, pan: 0.25, send: 0.4, vel: '9536753695367536', play: all('AB', '0120312001203120') },
      { inst: 'stabNeo', kind: 'chord', at: 'G3', gain: 0.24, pan: -0.15, send: 0.4, play: { A: 'x..x..x.........|.', B: 'x..x..x.....x...' } },
      { inst: 'padNeon', kind: 'chord', at: 'G3', gain: 0.4, send: 0.5, play: all('AB', HOLD) },
      { inst: 'leadHard', kind: 'line', gain: 0.17, send: 0.45, play: { B: 'C5:6 Eb5:2 Ab4:8|D5:6 F5:2 Bb4:8|G5:8 Eb5:4 C5:4|Bb4:12 G4:4|Ab4:6 C5:2 F5:8|Eb5:6 C5:2 Ab4:8|B4:8 D5:8|G5:16' } },
      hit('tear', 0.2, { A: '.|.|.|............x...' }, { send: 0.3 }), ...joints('AB', 'B', 0.24),
    ],
  },

  // ------------------------------------------------ fights: every place a factory of its own
  // rain on the Reichstag: iron, four to the floor, and a bass that is struck by lightning
  storm: {
    title: 'Sturm über dem Platz', bpm: 140, gain: 1, form: 'ACB',
    chords: { A: 'Cm|Cm|Cm|Db|Cm|Cm|Ab|G', C: 'Cm|Ab|Bb|Cm|Cm|Ab|Fm|G', B: 'Fm|Fm|Cm|Cm|Ab|Ab|G|G' },
    parts: [
      hit('kickNeo', 0.62, { ...all('AC', `${FOUR}|${FOUR}|${FOUR}|X...X...X..xX.xx`), B: `${FOUR}|X.......X.......|${FOUR}|X...X...XxX.XxXx` }), hit('steelHit', 0.34, all('ACB', '....X.......X...|....X.......X..x'), { pan: 0.2, send: 0.35 }),
      hit('hatLong', 0.36, all('ACB', '..x...x...x...x.'), { pan: 0.2 }), hit('spark', 0.26, all('ACB', '...........x....|.'), { pan: -0.45, send: 0.4 }),
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.56, vel: '3978397839783979', play: all('ACB', '.000.000.000.00l|.000.000.003.020') },
      { inst: 'subDeep', kind: 'arp', at: 'F1', gain: 0.2, play: all('ACB', '..0-..0-..0-..0-') },
      { inst: 'stabNeo', kind: 'chord', at: 'G3', gain: 0.27, send: 0.35, play: { A: 'X.....X.........|.', C: 'X.....X...X.....', B: 'X..X..X..X..X...' } },
      { inst: 'leadHard', kind: 'line', gain: 0.26, send: 0.45, play: { C: 'G4:6 C5:2 Eb5:8|Eb5:6 D5:2 C5:8|D5:6 F5:2 Bb4:8|C5:12 _:4|G4:6 C5:2 Eb5:4 G5:4|Ab5:8 Eb5:8|F5:6 Ab5:2 C5:8|B4:8 D5:8', B: 'C5:3 F5:3 Ab5:10|G5:3 F5:3 C5:10|Eb5:3 G5:3 C6:10|Bb5:3 G5:3 Eb5:10|C5:3 Eb5:3 Ab5:10|G5:4 Eb5:4 C5:8|B4:4 D5:4 G5:8|F5:8 D5:8' } },
      { inst: 'choirMachine', kind: 'chord', at: 'G3', gain: 0.24, send: 0.6, play: { B: HOLD } },
      hit('tomNeo', 0.36, all('ACB', '..x..x..x...x.x.|..x..xx...x.x..x'), { layer: 1, pan: -0.35, send: 0.25 }), { inst: 'arpGlass', kind: 'arp', at: 'G4', near: true, gain: 0.3, layer: 1, pan: 0.35, send: 0.35, vel: '9546954695469546', play: all('ACB', '0120312001203120') },
      hit('hatNeo', 0.5, all('ACB', 'xoxxxoxxxoxxxoxx'), { layer: 2, pan: -0.2 }), { inst: 'bassGrowl', kind: 'arp', at: 'F1', gain: 0.24, layer: 2, play: all('ACB', '0-----0-0---0---') },
      ...joints('ACB', 'ACB'),
    ],
  },
  // the Brandenburg Gate at night: a hymn for machines
  gate: {
    title: 'Quadriga', bpm: 126, gain: 1, form: 'ABC',
    chords: { A: 'Dm|Dm|Bb|C|Dm|Dm|Gm|A', B: 'Dm|F|C|Bb|Dm|F|Gm|A', C: 'Bb|C|Dm|F|Bb|C|A|A' },
    parts: [
      hit('kickNeo', 0.6, all('ABC', `${FOUR}|${FOUR}|${FOUR}|X...X...X...X.xx`)), hit('clapNeo', 0.44, all('ABC', '....X.......X...'), { send: 0.3 }), hit('hatLong', 0.36, all('ABC', '..x...x...x...x.'), { pan: 0.18 }),
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.5, vel: '9.68.68.9.68.68.', play: all('ABC', '0.00.00.0.00.00.|0.00.00.0.02.03.') }, { inst: 'subDeep', kind: 'arp', at: 'F1', gain: 0.22, play: all('ABC', '0-------0-------') },
      { inst: 'leadWave', kind: 'line', gain: 0.4, send: 0.5, play: {
        B: 'D5:3 A4:1 D5:4 F5:4 A5:4|G5:6 F5:2 C5:8|E5:3 C5:1 E5:4 G5:4 E5:4|F5:12 D5:4|D5:3 A4:1 D5:4 F5:4 A5:4|C6:8 A5:8|Bb5:6 A5:2 G5:8|A5:8 E5:4 C#5:4',
        C: 'F5:12 D5:4|G5:12 E5:4|A5:8 F5:8|C5:12 F5:4|F5:12 D5:4|G5:8 E5:8|E5:8 C#5:8|A4:16' } },
      { inst: 'padNeon', kind: 'chord', at: 'A3', gain: 0.42, send: 0.5, play: all('ABC', HOLD) }, { inst: 'stabNeo', kind: 'chord', at: 'A3', gain: 0.24, pan: 0.12, send: 0.35, play: { A: '..x...x...x..x..', B: '..x...x...x...x.' } },
      { inst: 'arpGlass', kind: 'arp', at: 'A4', near: true, gain: 0.32, layer: 1, pan: 0.3, send: 0.4, vel: '9356935693569356', play: all('ABC', '0121032101210321') }, hit('tomNeo', 0.34, all('ABC', '......x...x..x..|......x..xx..x.x'), { layer: 1, pan: -0.3, send: 0.3 }),
      hit('steelHit', 0.28, all('ABC', '....x.......x.x.'), { layer: 2, pan: 0.25, send: 0.4 }), { inst: 'choirMachine', kind: 'chord', at: 'A3', gain: 0.24, layer: 2, send: 0.6, play: all('ABC', HOLD) }, hit('hatNeo', 0.46, all('ABC', 'xxoxxxoxxxoxxxox'), { layer: 2, pan: -0.25 }),
      ...joints('ABC', 'ABC'),
    ],
  },
  // the plenum: broken beats, interruptions, and the gavel that nobody listens to
  plenum: {
    title: 'Zwischenruf', bpm: 132, gain: 1.05, form: 'ABC',
    chords: { A: 'Gm|Gm|Gm|Ab|Gm|Gm|Eb|D', B: 'Gm|Bb|F|Eb|Gm|Bb|Ab|D', C: 'Eb|Eb|Cm|Cm|Gm|Gm|D|D' },
    parts: [
      hit('kickNeo', 0.62, { ...all('AB', 'X..x..X...X.....|X..x..X...X..x..'), C: 'X.........X.....|X..x......X...x.' }), hit('snareGate', 0.46, all('ABC', '....X.......X...|....X..o.o..X..o'), { send: 0.25 }),
      hit('hatNeo', 0.48, all('ABC', 'x.xox.xxx.xox.xx'), { pan: 0.2 }), hit('gavel', 0.42, all('ABC', '.|.|.|........X..X..X.|.|......X.......X.|.|X..X..X.........'), { send: 0.45, pan: -0.15 }),
      { inst: 'bassGrowl', kind: 'arp', at: 'F1', gain: 0.34, play: all('ABC', '0--0--0-..0-2---|0--0--0-..3-l---') }, { inst: 'bassPulse', kind: 'arp', at: 'F2', gain: 0.32, pan: 0.15, send: 0.1, vel: '9.7.8.79.7.8.7.9', play: all('ABC', '0.2.0.30.2.0.3.2') },
      { inst: 'stabNeo', kind: 'chord', at: 'Bb3', gain: 0.32, pan: -0.1, send: 0.3, play: { A: '...x......x.....|...x..x...x.....', B: '...x..x...x..x..' } },
      { inst: 'leadHard', kind: 'line', gain: 0.24, send: 0.4, play: { B: 'G4:2 Bb4:2 D5:4 _:2 D5:2 C5:4|D5:2 F5:2 Bb4:4 _:8|C5:2 A4:2 F5:4 _:2 F5:2 E5:4|G5:6 F5:2 Eb5:8|G4:2 Bb4:2 D5:4 _:2 D5:2 G5:4|F5:4 D5:4 Bb4:8|C5:4 Eb5:4 Ab5:8|F#5:8 D5:8', C: 'G5:12 Bb4:4|Eb5:8 D5:8|C5:12 G4:4|Eb5:8 C5:8|D5:12 G4:4|Bb4:8 D5:8|C5:8 A4:8|F#4:16' } },
      { inst: 'choirMachine', kind: 'chord', at: 'G3', gain: 0.26, send: 0.6, play: { C: HOLD } },
      hit('tear', 0.3, all('ABC', '......x.......x.|.'), { layer: 1, pan: 0.4, send: 0.2 }), { inst: 'arpGlass', kind: 'arp', at: 'G4', near: true, gain: 0.3, layer: 1, pan: 0.3, send: 0.35, vel: '9574957495749574', play: all('ABC', '0.12.0.12.0.1203') },
      hit('steelHit', 0.32, all('ABC', '..x...x..x....x.'), { layer: 2, pan: -0.3, send: 0.35 }), hit('tomNeo', 0.36, all('ABC', '.|x.x.x..x..x.xxxx'), { layer: 2, pan: 0.3, send: 0.25 }),
      ...joints('ABC', 'AC'),
    ],
  },
  // the chancellery: concrete, glass, and a corridor that never ends
  chancellery: {
    title: 'Waschmaschine', bpm: 122, gain: 1.05, form: 'ABC',
    chords: { A: 'Am|Am|Am|Am|F|F|Am|Am', B: 'Am|F|Dm|E|Am|F|G|E', C: 'Dm|Dm|Am|Am|F|F|E|E' },
    parts: [
      hit('kickNeo', 0.6, all('ABC', FOUR)), hit('pipe', 0.34, all('ABC', '..x..x....x..x..|..x..x..x.x....x'), { pan: -0.35, send: 0.45 }), hit('clapNeo', 0.36, all('ABC', '....x.......x...'), { send: 0.35 }), hit('hatLong', 0.32, all('ABC', '..x...x...x...x.'), { pan: 0.2 }),
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.54, vel: '.978.978.978.978', play: { A: '.0.0.00..0.0.02.', ...all('BC', '.0.0.00..0.3.02.') } }, { inst: 'subDeep', kind: 'arp', at: 'F1', gain: 0.24, play: all('ABC', '0---....0---....') },
      { inst: 'keysFm', kind: 'arp', at: 'A3', near: true, gain: 0.32, pan: 0.2, send: 0.5, vel: '8..6..7..6..5...', play: all('ABC', '0..1..2..1..3...') }, { inst: 'padNeon', kind: 'chord', at: 'A3', gain: 0.44, send: 0.55, play: all('BC', HOLD) },
      { inst: 'leadWave', kind: 'line', gain: 0.35, send: 0.55, play: { C: 'D5:8 F5:8|A5:12 G5:4|E5:8 A4:8|C5:12 B4:4|A4:8 C5:8|F5:12 E5:4|E5:8 G#4:8|B4:16' } }, { inst: 'bellDigital', kind: 'arp', at: 'A4', near: true, gain: 0.17, pan: -0.3, send: 0.8, play: { B: '......2.....0...|...1......2.....' } },
      { inst: 'stabNeo', kind: 'chord', at: 'A3', gain: 0.27, layer: 1, send: 0.35, play: all('ABC', '...x..x....x..x.') }, hit('hatNeo', 0.46, all('ABC', 'xxoxxxoxxxoxxxox'), { layer: 1, pan: -0.2 }),
      { inst: 'bassGrowl', kind: 'arp', at: 'F1', gain: 0.27, layer: 2, play: all('ABC', '0-----0---0-l---') }, hit('steelHit', 0.3, all('ABC', '....x..x....x...'), { layer: 2, pan: 0.3, send: 0.4 }),
      ...joints('ABC', 'BC'),
    ],
  },
  // the studio: electro with a wink, for people who smile while they strike
  studio: {
    title: 'Einschaltquote', bpm: 116, swing: 0.14, gain: 1.05, form: 'ABC',
    chords: { A: 'Fm7|Fm7|Bbm7|Bbm7|Dbmaj7|Dbmaj7|C7|C7', B: 'Dbmaj7|Eb|Fm7|Fm7|Dbmaj7|Eb|Gm7|C7', C: 'Bbm7|Eb|Fm7|Ab|Bbm7|Eb|C7|C7' },
    parts: [
      hit('kickNeo', 0.58, all('ABC', 'X.....x.X.x.....|X.....x.X.x...x.')), hit('clapNeo', 0.5, all('ABC', '....X.......X...|....X.......X..o'), { send: 0.25 }), hit('hatNeo', 0.48, all('ABC', 'xoxoxoxoxoxoxoxo'), { pan: 0.22 }),
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.54, vel: '9.45.7.6.8.55766', play: all('ABC', '0.00.3.0.0.2.0.3|0.00.3.0.0.5.32.') }, { inst: 'keysFm', kind: 'chord', at: 'C4', gain: 0.25, pan: -0.2, send: 0.35, play: all('ABC', '..x..x....x..x..|..x..x......x...') },
      { inst: 'leadHard', kind: 'line', gain: 0.19, send: 0.4, play: { B: 'F5:3 Ab5:3 F5:2 C5:8|Bb4:3 Eb5:3 G5:2 Eb5:8|C5:3 F5:3 Ab5:2 G5:8|_:16|F5:3 Ab5:3 C6:2 Ab5:8|G5:3 Eb5:3 Bb4:2 Eb5:8|D5:4 F5:4 Bb5:8|G5:8 E5:8' } }, { inst: 'leadWave', kind: 'line', gain: 0.32, send: 0.5, play: { C: 'Db5:6 F5:2 Bb4:8|G5:6 F5:2 Eb5:8|C5:6 Eb5:2 Ab5:8|C6:12 Ab5:4|F5:6 Db5:2 Bb4:8|G5:8 Bb5:8|E5:8 G5:8|C5:16' } },
      hit('tear', 0.24, all('ABC', '.|...............x|.|..........x..x..'), { pan: 0.4, send: 0.2 }), { inst: 'padNeon', kind: 'chord', at: 'C4', gain: 0.34, send: 0.5, play: all('BC', HOLD) },
      { inst: 'arpGlass', kind: 'arp', at: 'C5', near: true, gain: 0.28, layer: 1, pan: 0.3, send: 0.4, vel: '8.6.7.5.8.6.7.5.', play: all('ABC', '0.2.1.3.2.1.3.2.') }, hit('pipe', 0.32, all('ABC', '...x..x....x..x.'), { layer: 1, pan: -0.35, send: 0.3 }),
      { inst: 'stabNeo', kind: 'chord', at: 'C4', gain: 0.27, layer: 2, send: 0.3, play: all('ABC', 'x..x........x...') }, hit('tomNeo', 0.34, all('ABC', '.|......x.x.xx.x.x'), { layer: 2, pan: -0.25, send: 0.25 }),
      ...joints('ABC', 'BC', 0.2),
    ],
  },
  // the press conference: flashbulbs are the drummer
  press: {
    title: 'Keine weiteren Fragen', bpm: 148, gain: 1.05, form: 'ABC',
    chords: { A: 'Em|Em|Em|F|Em|Em|C|B', B: 'Am|Em|F|B|Am|Em|F|B', C: 'Em|D|C|B|Em|D|C|B' },
    parts: [
      hit('shutter', 0.72, { ...all('AC', 'x..x..x...x.x...|x..xx.x...x.xx..'), B: 'x..x..x...x.x...|x..x..x...x.x...|x..x..x...x.x...|x.xxx.xxxx.xxxxx' }, { pan: -0.45, send: 0.2 }), hit('shutter', 0.62, all('ABC', '....x......x...x'), { pan: 0.5, send: 0.2 }),
      hit('kickNeo', 0.58, { ...all('AB', 'X.....X...X.....|X.....X...X...X.'), C: FOUR }), hit('snareGate', 0.42, all('ABC', '........X.......|........X.....o.'), { send: 0.3 }), hit('hatNeo', 0.4, all('ABC', '..x...x...x...x.'), { pan: 0.2 }),
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.54, vel: '9558955895589558', play: all('ABC', '000l000300020003|000l00030002l0l0') }, { inst: 'keysFm', kind: 'arp', at: 'B3', near: true, gain: 0.27, pan: 0.15, send: 0.35, vel: '9.6.7.6.9.67.6.7', play: all('ABC', '0.2.1.2.0.12.1.2') },
      { inst: 'leadHard', kind: 'line', gain: 0.22, send: 0.4, play: { B: 'C5:2 E5:2 A5:4 E5:4 C5:4|B4:2 E5:2 G5:4 E5:4 B4:4|A4:4 C5:4 F5:8|D#5:4 B4:4 F#4:8|C5:2 E5:2 A5:4 E5:4 C5:4|B4:2 E5:2 G5:4 B5:8|A5:4 F5:4 C5:8|B4:8 D#5:8' } }, { inst: 'choirMachine', kind: 'chord', at: 'G3', gain: 0.22, send: 0.55, play: { C: HOLD } },
      hit('tomNeo', 0.34, all('ABC', '..x..x....x..xx.'), { layer: 1, pan: -0.3, send: 0.2 }), { inst: 'stabNeo', kind: 'chord', at: 'G3', gain: 0.27, layer: 1, send: 0.3, play: all('ABC', 'X.....X...X..X..') },
      hit('steelHit', 0.32, all('ABC', '....X.......X.x.'), { layer: 2, pan: 0.25, send: 0.35 }), { inst: 'bassGrowl', kind: 'arp', at: 'F1', gain: 0.24, layer: 2, play: all('ABC', '0-----0-0---0---') },
      ...joints('ABC', 'AC'),
    ],
  },
  // the street: hard, straight, no overtime
  street: {
    title: 'Straßenwahlkampf', bpm: 136, gain: 1, form: 'ABCB',
    chords: { A: 'Dm|Dm|Dm|Eb|Dm|Dm|Gm|A', B: 'Dm|Bb|Gm|A|Dm|Bb|C|A', C: 'Gm|Gm|Bb|Bb|Dm|Dm|A|A' },
    parts: [
      hit('kickNeo', 0.66, { ...all('AB', `${`${FOUR}|`.repeat(7)}X...X...X..xX.xx`), C: `X.......X.......|.|X.......X.......|.|${FOUR}|${FOUR}|X.x.X.x.X.x.X.x.|XxxxXxxxXxxxXxxx` }), hit('clapNeo', 0.46, all('ABC', '....X.......X...|....X.......X..o'), { send: 0.25 }),
      hit('hatLong', 0.38, all('AB', '..x...x...x...x.'), { pan: 0.18 }), hit('hatNeo', 0.46, all('ABC', 'xoxxxoxxxoxxxoxo'), { pan: -0.25 }), hit('gavel', 0.36, all('ABC', '.|.|.|......x..x......|.|.|.|....X..X..X.....'), { pan: 0.2, send: 0.4 }),
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.58, vel: '4978497849784979', play: { ...all('AB', '.00l.003.00l.020|.00l.003.050.32l'), C: '0..0..0...0..0..' } }, { inst: 'bassGrowl', kind: 'arp', at: 'F1', gain: 0.23, play: { B: '0-------0-----2-', C: '0---------------' } },
      { inst: 'stabNeo', kind: 'chord', at: 'A3', gain: 0.29, pan: -0.1, send: 0.3, play: { A: '...x..x.......x.|...x..x...x.....', B: 'x..x..x.........|......x...x..x..' } },
      { inst: 'leadHard', kind: 'line', gain: 0.24, send: 0.4, play: { B: 'D5:3 F5:3 A5:4 G5:2 F5:4|F5:3 D5:3 Bb4:10|G4:3 Bb4:3 D5:4 G5:6|E5:8 C#5:8|D5:3 F5:3 A5:4 C6:2 A5:4|Bb5:6 F5:2 D5:8|E5:4 G5:4 C5:8|C#5:8 E5:8' } }, { inst: 'choirMachine', kind: 'chord', at: 'A3', gain: 0.24, send: 0.6, play: { C: HOLD } },
      { inst: 'arpGlass', kind: 'arp', at: 'A4', near: true, gain: 0.3, layer: 1, pan: 0.3, send: 0.35, vel: '9546745684567546', play: all('ABC', '0132013201320132') }, hit('tomNeo', 0.36, all('ABC', '......x...x..x..|......x...x.x.xx'), { layer: 1, pan: -0.3, send: 0.25 }),
      hit('steelHit', 0.32, all('ABC', '....x..x....x...|....x..x..x.x..x'), { layer: 2, pan: 0.3, send: 0.35 }), hit('spark', 0.3, all('ABC', '..............x.|.'), { layer: 2, pan: -0.45, send: 0.3 }),
      ...joints('ABC', 'ABC'),
    ],
  },

  // ------------------------------------------------ bosses
  // somebody behind a mask: the semitone never lets go
  boss: {
    title: 'Maskenball', bpm: 150, gain: 0.95, form: 'ABAC',
    chords: { A: 'Em|Em|F|Em|Em|Em|F|Em', B: 'Am|Em|F|B|Am|Em|F|B', C: 'Em|C|F|B|Em|C|F|B' },
    parts: [
      hit('kickNeo', 0.66, all('ABC', 'X..xX...X..xX...|X..xX...X..xX.x.|X..xX...X..xX...|X.x.X.x.X.xxXxXx')), hit('steelHit', 0.4, all('ABC', '....X.......X..x|....X.......X.x.'), { pan: 0.2, send: 0.35 }), hit('hatNeo', 0.46, all('ABC', 'x.xxx.xxx.xxx.xx'), { pan: -0.2 }),
      { inst: 'bassGrowl', kind: 'arp', at: 'E1', gain: 0.38, play: all('ABC', '0---0---0---0-l-') }, { inst: 'bassPulse', kind: 'arp', at: 'E2', gain: 0.4, send: 0.08, vel: '9549649594596495', play: all('ABC', '0l00300l00300l03') },
      { inst: 'choirMachine', kind: 'chord', at: 'B3', gain: 0.32, send: 0.6, play: all('ABC', HOLD) }, { inst: 'bellDigital', kind: 'arp', at: 'E4', near: true, gain: 0.18, pan: 0.35, send: 0.8, play: { A: '0...........2...|....1...........' } },
      { inst: 'leadHard', kind: 'line', gain: 0.27, send: 0.45, play: { B: 'E5:4 C5:4 A4:8|B4:6 G4:2 E4:8|A4:4 C5:4 F5:8|F#5:8 D#5:8|E5:4 C5:4 A4:4 A5:4|G5:8 E5:8|F5:6 C5:2 A4:8|D#5:8 B4:8', C: 'E4:12 F4:4|E4:12 G4:4|F4:8 C5:8|B4:8 D#4:8|E5:12 F5:4|E5:12 C5:4|A4:8 F5:8|D#5:16' } },
      { inst: 'stabNeo', kind: 'chord', at: 'B3', gain: 0.29, layer: 1, pan: -0.15, send: 0.3, play: all('ABC', 'x..x..x...x..x..') }, hit('tomNeo', 0.42, all('ABC', 'x..x..x.x..x..x.|x..x..x.x.x.xxxx'), { layer: 1, pan: -0.25, send: 0.25 }),
      { inst: 'arpGlass', kind: 'arp', at: 'B4', near: true, gain: 0.3, layer: 2, pan: 0.3, send: 0.35, vel: '9456945694569456', play: all('ABC', '0123210301232103') }, hit('spark', 0.34, all('ABC', '......x.......x.'), { layer: 2, pan: 0.45, send: 0.35 }),
      ...joints('ABC', 'ABC', 0.28),
    ],
  },
  // the world holds its breath: a clock, a siren far away, and nobody at the table wants to be the first to blink
  crisis: {
    title: 'Krisensitzung', bpm: 128, gain: 0.95, form: 'ABAC',
    chords: { A: 'Dm|Dm|Eb|Dm|Dm|Dm|Bb|A', B: 'Dm|Bb|Gm|A|Dm|F|Eb|A', C: 'Gm|Gm|Dm|Dm|Bb|Bb|A|A' },
    parts: [
      hit('clock', 0.5, all('ABC', 'x...o...x...o...'), { pan: 0.3, send: 0.35 }), { inst: 'siren', kind: 'arp', at: 'D4', gain: 0.26, pan: -0.3, send: 0.9, play: { A: '0---------------|.', C: '0---------------' } },
      hit('kickDeep', 0.5, { A: 'X.........x.....|X', C: 'X.......X.......|X.......x...x.x.' }, { send: 0.2 }), hit('kickNeo', 0.64, { B: `${FOUR}|${FOUR}|${FOUR}|X...X...X.x.X.xx` }), hit('steelHit', 0.42, { A: '........X.......|........X.....x.', B: '....X.......X...', C: '........X.......' }, { pan: 0.15, send: 0.5 }),
      { inst: 'bassGrowl', kind: 'arp', at: 'D1', gain: 0.4, play: all('ABC', '0-----0-0-----l-') }, { inst: 'bassPulse', kind: 'arp', at: 'D2', gain: 0.42, pan: -0.1, send: 0.1, vel: '9446944694469446', play: all('ABC', '00l0001000l00020') },
      { inst: 'choirMachine', kind: 'chord', at: 'D4', gain: 0.34, send: 0.7, play: all('ABC', HOLD) },
      { inst: 'leadHard', kind: 'line', gain: 0.26, send: 0.5, play: { B: 'D5:12 Eb5:4|D5:8 Bb4:8|G4:12 A4:4|A4:8 C#5:8|D5:4 F5:4 A5:8|C6:12 A5:4|Bb5:8 G5:8|A5:16', C: 'D5:16|Eb5:8 D5:8|F5:16|D5:16|F5:8 D5:8|Bb4:16|A4:8 Bb4:8|C#5:16' } },
      hit('tomNeo', 0.42, all('ABC', 'X..x..x...x.x...|X..x..x...x.xxxx'), { layer: 1, pan: -0.3, send: 0.3 }), { inst: 'stabNeo', kind: 'chord', at: 'A3', gain: 0.29, layer: 1, send: 0.4, play: all('ABC', 'X.....X.........') },
      { inst: 'arpGlass', kind: 'arp', at: 'A4', near: true, gain: 0.31, layer: 2, pan: 0.3, send: 0.4, vel: '8456845684568456', play: all('ABC', '0120012001200120') }, hit('hatNeo', 0.48, all('ABC', 'xxoxxxoxxxoxxxox'), { layer: 2, pan: 0.2 }), hit('spark', 0.34, all('ABC', '.|..........x.....'), { layer: 2, pan: -0.45, send: 0.5 }),
      ...joints('ABC', 'ABC', 0.28),
    ],
  },
  finisher: {
    title: 'Letztes Wort', bpm: 120, gain: 1.1, form: 'A',
    chords: { A: 'Cm|Cm|Db|Db|Cm|Cm|Fm|G' },
    parts: [
      hit('impact', 0.5, { A: 'X|.' }, { send: 0.3 }), hit('kickNeo', 0.6, { A: 'X.......X.......|X.......X...X...|X...X...X...X...|X.x.X.x.XxXxXxXx' }), hit('steelHit', 0.4, { A: '....X.......X...' }, { send: 0.45, pan: 0.15 }),
      { inst: 'bassGrowl', kind: 'arp', at: 'F1', gain: 0.38, play: { A: '0---------------' } }, { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.46, vel: '9556755695567556', play: { A: '0000000000000000' } },
      { inst: 'choirMachine', kind: 'chord', at: 'G3', gain: 0.38, send: 0.6, play: { A: HOLD } }, { inst: 'stabNeo', kind: 'chord', at: 'G3', gain: 0.3, send: 0.45, play: { A: 'X...............|.|X.......|X.......X.......' } },
      { inst: 'leadWave', kind: 'line', gain: 0.4, send: 0.55, play: { A: 'C5:16|Eb5:8 D5:8|F5:12 Db5:4|Ab5:16|G5:16|Eb5:8 C5:8|F5:12 Ab5:4|G5:16' } }, { inst: 'arpGlass', kind: 'arp', at: 'G4', near: true, gain: 0.3, pan: 0.3, send: 0.35, vel: '8.5.7.5.8.5.7.5.', play: { A: '0.1.0.1.2.1.0.1.' } },
      hit('crashNeo', 0.36, { A: 'x|.|.|.' }, { send: 0.4 }), hit('riser', 0.26, { A: `.|.|.|${HOLD}` }, { send: 0.3 }),
    ],
  },
  victory: {
    title: 'Mehrheit', bpm: 104, gain: 1.05, form: 'FL', loopFrom: 1,
    chords: { F: 'C|F|G|C', L: 'Am|F|C|G|Am|F|Dm|G' },
    parts: [
      { inst: 'leadWave', kind: 'line', gain: 0.42, send: 0.5, play: { F: 'G4:2 G4:1 G4:1 C5:4 E5:4 G5:4|A5:6 G5:2 F5:4 C5:4|D5:4 B4:4 D5:4 G5:4|E5:12 _:4', L: 'E5:6 C5:2 A4:8|C5:6 A4:2 F5:8|E5:6 D5:2 C5:8|D5:12 B4:4|C5:6 E5:2 A5:8|G5:6 F5:2 C5:8|D5:4 F5:4 A5:8|G5:16' } },
      { inst: 'stabNeo', kind: 'chord', at: 'G3', gain: 0.32, send: 0.4, play: { F: 'X..XX...X...X...|X...........X...|X...X...X...X.X.|X', L: '..x...x...x...x.' } }, { inst: 'padNeon', kind: 'chord', at: 'G3', gain: 0.5, send: 0.5, play: all('FL', HOLD) },
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.46, vel: '8.6.7.6.8.6.7.6.', play: all('FL', '0.0.0.0.0.0.0.0.') }, { inst: 'subDeep', kind: 'arp', at: 'F1', gain: 0.24, play: all('FL', '0-------0-------') },
      hit('kickNeo', 0.46, { F: 'X...X...X...X...|X...X...X...X...|X...X...X.x.XxXx|X', L: FOUR }), hit('snareGate', 0.32, { L: '....x.......x...' }, { send: 0.45 }), hit('hatNeo', 0.4, { L: '..x...x...x...xo' }, { pan: 0.2 }), hit('crashNeo', 0.36, { F: 'x|.|.|x', L: FIRST_BEAT }, { send: 0.4 }), hit('impact', 0.4, { F: 'x|.|.|x' }, { send: 0.3 }),
      { inst: 'arpGlass', kind: 'arp', at: 'G4', near: true, gain: 0.28, pan: 0.25, send: 0.4, vel: '9546745684567546', play: { L: '0121021201210212' } },
    ],
  },

  // ------------------------------------------------ told slowly
  // the record of what happened. No beat: some of these scenes are solemn
  story: {
    title: 'Protokoll', bpm: 74, gain: 1.3, form: 'AB',
    chords: { A: 'Am|F|C|G|Am|F|Dm|E', B: 'F|G|Em|Am|F|G|Esus4,E|Am' },
    parts: [
      { inst: 'keysFm', kind: 'arp', at: 'F2', gain: 0.27, send: 0.5, pan: -0.15, vel: '8...6...7...5...', play: all('AB', '0...2...4...2...') },
      { inst: 'keysFm', kind: 'line', gain: 0.42, send: 0.6, pan: 0.12, play: {
        A: 'E5:6 C5:2 A4:8|C5:6 A4:2 F4:8|G4:6 E4:2 C5:8|B4:8 D5:8|E5:6 C5:2 A4:8|F5:4 E5:2 C5:2 A4:8|A4:6 D5:2 F5:8|E5:8 B4:4 G#4:4',
        B: 'A4:4 C5:4 F5:8|D5:8 B4:8|G4:4 B4:4 E5:8|C5:8 A4:8|A4:4 C5:4 F5:8|G5:4 D5:4 B4:8|A4:8 G#4:8|A4:16' } },
      { inst: 'padNeon', kind: 'chord', at: 'E4', gain: 0.5, send: 0.65, play: { A: `.|.|.|.|${HOLD}`, B: HOLD } }, { inst: 'subDeep', kind: 'arp', at: 'F1', gain: 0.2, play: all('AB', '0---------------') },
      { inst: 'bellDigital', kind: 'arp', at: 'A4', near: true, gain: 0.1, send: 0.9, play: { B: '........1.....2.' } },
    ],
  },
  // under the sounds of the city, and it leaves room for them. The livelier the street, the more of it: the second layer belongs to the boulevards, the third to the factories
  berlin: {
    title: 'Nachtlinie', bpm: 90, gain: 0.85, form: 'ABAC',
    chords: { A: 'Am7|Fmaj7|Cmaj7|Em7|Am7|Fmaj7|Dm7|Em7', B: 'Fmaj7|G|Am7|Am7|Fmaj7|G|Cmaj7|Em7', C: 'Dm7|Am7|Fmaj7|G|Dm7|Am7|Fmaj7|Em7' },
    parts: [
      { inst: 'padNeon', kind: 'chord', at: 'A3', gain: 0.6, send: 0.6, play: all('ABC', HOLD) }, { inst: 'subDeep', kind: 'arp', at: 'F1', gain: 0.22, play: all('ABC', '0-------....0---') },
      { inst: 'keysFm', kind: 'arp', at: 'E4', near: true, gain: 0.18, pan: -0.25, send: 0.6, vel: '7565654556656545', play: all('ABC', '0.....1...2.....|..2.......1...0.') },
      // Morse: BERLIN
      { inst: 'blip', kind: 'arp', at: 'A5', gain: 0.045, pan: 0.45, send: 0.8, play: { A: '.|.|.|.|0--.0.0.0...0...|0.0--.0...0.0--.|0.0...0.0...0--.|0' } },
      { inst: 'leadWave', kind: 'line', gain: 0.17, send: 0.7, pan: 0.1, play: { C: '_:4 A4:4 D5:4 F5:4|E5:8 C5:8|_:4 A4:4 C5:4 E5:4|D5:12 B4:4|_:4 A4:4 D5:4 F5:4|A5:6 G5:2 E5:8|_:4 C5:4 A4:8|B4:16' } },
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.24, layer: 1, vel: '8.4.6.4.7.4.6.5.', play: all('ABC', '0.0.0.0.0.0.0.0.') }, hit('kickNeo', 0.26, all('ABC', 'x.......x.......'), { layer: 1 }), hit('snareGate', 0.17, all('ABC', '....x.......x...'), { layer: 1, send: 0.6 }), hit('hatNeo', 0.22, all('ABC', '..x...x...x...xo'), { layer: 1, pan: -0.3 }),
      { inst: 'arpGlass', kind: 'arp', at: 'A4', near: true, gain: 0.14, layer: 1, pan: 0.3, send: 0.6, vel: '6353635363536353', play: all('ABC', '0.1.2.1.0.1.2.3.') },
      hit('pipe', 0.2, all('ABC', '...x......x..x..'), { layer: 2, pan: -0.4, send: 0.6 }), hit('steelHit', 0.16, all('ABC', '....x.......x...'), { layer: 2, pan: 0.3, send: 0.6 }), hit('tear', 0.1, all('ABC', '.|............x...'), { layer: 2, pan: 0.45, send: 0.5 }),
    ],
  },
  // what an office plays on the phone while nobody answers: a bossa nova that is friendly and leads nowhere
  hold: {
    title: 'Warteschleife', bpm: 132, gain: 0.8, form: 'AABA',
    chords: { A: 'Cmaj7|Cmaj7|Dm7|G7|Cmaj7|Am7|Dm7|G7', B: 'Fmaj7|Fm|Em7|Am7|Dm7|G7|Cmaj7|G7' },
    parts: [
      { inst: 'keysFm', kind: 'chord', at: 'G4', gain: 0.24, pan: -0.2, send: 0.4, play: all('AB', 'x.....x...x.....|..x...x.....x...') }, { inst: 'padNeon', kind: 'chord', at: 'A3', gain: 0.2, send: 0.5, play: all('AB', HOLD) },
      { inst: 'bassPulse', kind: 'arp', at: 'F1', gain: 0.27, vel: '9.....6.8.....6.', play: all('AB', '0.....2.2.....0.') }, { inst: 'subDeep', kind: 'arp', at: 'F1', gain: 0.16, play: all('AB', '0-----..0-----..') },
      hit('clapNeo', 0.08, all('AB', 'x.....x.....x...|....x.....x.....'), { pan: 0.25, send: 0.3 }), hit('hatNeo', 0.16, all('AB', 'x.x.x.x.x.x.x.x.'), { pan: -0.3 }), hit('kickDeep', 0.16, all('AB', 'x.....x.x.....x.')), hit('clock', 0.14, all('AB', 'x.......x.......'), { pan: 0.5, send: 0.3 }),
      { inst: 'bellDigital', kind: 'line', gain: 0.15, pan: 0.15, send: 0.5, play: { A: 'E5:4 G5:2 B5:6 A5:4|G5:10 _:6|F5:4 A5:2 C6:6 B5:4|A5:10 _:6|G5:4 E5:2 B4:6 D5:4|C5:10 _:6|A4:4 D5:2 F5:6 E5:4|D5:12 _:4', B: 'A5:6 C6:6 A5:4|Ab5:12 F5:4|G5:6 B5:6 G5:4|E5:12 _:4|F5:4 A5:4 C6:4 A5:4|B5:6 A5:6 F5:4|E5:12 _:4|_:16' } },
      // and again and again somebody stamps something
      hit('gavel', 0.12, all('AB', '.|.|.|............x...|.|.|.|........x...x...'), { pan: -0.4, send: 0.5 }),
    ],
  },
};
