/**
 * Original compositions written for this project as plain data. Nothing is quoted from existing
 * music; harmony is given as chord symbols, melodies as `note:length` in sixteenths.
 *
 * Pattern letters, one per sixteenth: hits `X` accent, `x` normal, `o` ghost; chords `X`/`x` start,
 * `-` hold; arpeggios `0-9` chord tone, `l` leading tone below the root, `-` hold; `.` is a rest.
 * Bars are separated by `|` and repeat until the section is full. Short bars end with rests.
 */
import type { InstrumentId } from './instruments';

export type MusicId = 'menu' | 'select' | 'storm' | 'gate' | 'plenum' | 'chancellery' | 'studio' | 'press' | 'finisher' | 'victory' | 'story' | 'street' | 'boss' | 'crisis' | 'berlin';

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
/** The club under an orchestra: a straight kick and a bass that talks. The closer the fight, the more of it. */
const pulse = (sections: string, low: string, kick = 0.42, bass = 0.38): Part[] => [
  { inst: 'kickTech', kind: 'hit', gain: kick, play: all(sections, FOUR) },
  { inst: 'acid', kind: 'arp', at: low, gain: bass, pan: -0.12, send: 0.08, vel: '9548647594586475', play: all(sections, '0.00.0l0.03.0.2.|0.00.0l0.02.3.1.') },
  { inst: 'acid', kind: 'arp', at: low, gain: bass * 0.8, layer: 2, pan: 0.25, send: 0.15, vel: '4756495745764958', play: all(sections, '.3..3..5..3..2.3') },
  { inst: 'hatOpen', kind: 'hit', gain: 0.24, layer: 1, pan: 0.15, play: all(sections, '..x...x...x...x.') },
];

export const TRACKS: Record<MusicId, Track> = {
  // the capital at night, before the doors open: a calm pulse, cameras and a gavel for the beat, and a theme that wants to go somewhere
  menu: {
    title: 'Machtwechsel', bpm: 100, gain: 1, form: 'ABAC',
    chords: { A: 'Dm|Dm|Bb|Bb|F|F|C|A', B: 'Dm|Bb|F|C|Gm|Dm|Bb|A', C: 'Gm|Gm|Dm|Dm|Bb|C|A|A' },
    parts: [
      { inst: 'pad', kind: 'chord', at: 'A3', gain: 0.62, send: 0.5, play: all('ABC', HOLD) },
      { inst: 'pluck', kind: 'arp', at: 'A4', near: true, gain: 0.42, pan: 0.3, send: 0.55, vel: '8435743584357436', play: { A: '0..1..2..1..2.1.', B: '0121021201210212', C: '0...2...1...2...' } },
      { inst: 'sub', kind: 'arp', at: 'F1', gain: 0.3, play: { A: '0-------....0-..', B: '0-....0-..0-....', C: '0-----------....' } },
      { inst: 'reese', kind: 'arp', at: 'D1', gain: 0.24, play: { B: '0-----0-0-----0-', C: '0---------------' } },
      { inst: 'acid', kind: 'arp', at: 'D2', gain: 0.24, pan: -0.2, send: 0.2, vel: '7..5..6.4.5..6..', play: { A: '.|.|.|.|0..0..2...0..3..', B: '0..0..2.0.0..3..' } },
      { inst: 'kickTech', kind: 'hit', gain: 0.42, play: { A: '.|.|x.......x.......', B: 'x...x...x...x...', C: 'x...............' } },
      { inst: 'shutter', kind: 'hit', gain: 0.3, pan: 0.25, send: 0.25, play: { A: '....x.......x..o', B: '....x..o....x.o.', C: '............x..o' } },
      { inst: 'hat', kind: 'hit', gain: 0.4, pan: -0.25, play: { B: '..x...x...x...x.' } },
      { inst: 'gavel', kind: 'hit', gain: 0.34, send: 0.6, play: { A: 'x|.|.|.|x|.|.|............x.x.', B: 'x|.|.|.|x|.|.|........x...x.x.', C: 'x|.|.|.' } },
      { inst: 'lead', kind: 'line', gain: 0.4, send: 0.5, play: { B: 'D5:6 A4:2 D5:4 E5:4|F5:10 E5:2 D5:4|C5:6 A4:2 C5:4 F5:4|E5:12 C5:4|Bb4:6 G4:2 Bb4:4 D5:4|A4:12 F4:4|Bb4:4 D5:4 F5:8|E5:8 C#5:8' } },
      { inst: 'horn', kind: 'line', gain: 0.55, send: 0.6, play: { C: 'D4:8 G4:8|Bb4:12 A4:4|A4:8 F4:8|D4:16|F4:8 Bb4:8|G4:8 C5:8|C#5:16|A4:16' } },
      { inst: 'choir', kind: 'chord', at: 'A4', gain: 0.24, send: 0.7, play: { C: HOLD } },
      { inst: 'bell', kind: 'arp', at: 'D5', near: true, gain: 0.17, send: 0.8, play: { A: '......2.....1...|.', C: '......2.....1...' } },
      { inst: 'taiko', kind: 'hit', gain: 0.34, send: 0.4, play: { C: 'X.........x.x...|x' } },
      { inst: 'crash', kind: 'hit', gain: 0.26, send: 0.5, play: all('BC', FIRST_BEAT) },
      { inst: 'swell', kind: 'hit', gain: 0.2, send: 0.4, play: all('ABC', LAST_BAR) },
    ],
  },
  select: {
    title: 'Kandidatenkür', bpm: 110, gain: 1.17, form: 'AB',
    chords: { A: 'Em|Em|C|D|Em|Em|Am|B', B: 'C|D|Em|G|C|D|B|B' },
    parts: [
      { inst: 'kick', kind: 'hit', gain: 0.576, play: all('AB', 'x...x...x...x...') },
      { inst: 'clap', kind: 'hit', gain: 0.835, send: 0.25, play: all('AB', '....x.......x...') },
      { inst: 'hat', kind: 'hit', gain: 0.733, pan: 0.2, play: all('AB', '..x...x...x...x.') },
      { inst: 'shaker', kind: 'hit', gain: 0.152, pan: -0.3, play: all('AB', 'oxoxoxoxoxoxoxox') },
      { inst: 'bassSaw', kind: 'arp', at: 'C2', gain: 0.432, vel: '9..7..8.9..7..7.', play: all('AB', '0..0..0.0..0..2.') },
      { inst: 'pluck', kind: 'arp', at: 'B4', near: true, gain: 0.631, pan: 0.2, send: 0.4, vel: '9546745684567546', play: all('AB', '0121021201210212') },
      { inst: 'strings', kind: 'chord', at: 'E4', gain: 0.186, send: 0.5, play: all('AB', HOLD) },
      { inst: 'brass', kind: 'chord', at: 'E3', gain: 0.174, send: 0.35, play: { A: 'X-.x-...........|.' } },
      { inst: 'horn', kind: 'line', gain: 0.556, send: 0.5, play: { B: 'E4:6 G4:2 C5:8|D5:6 A4:2 F#4:8|G4:12 B4:4|D5:6 B4:2 G4:8|E4:6 G4:2 C5:8|D5:6 F#5:2 A5:8|F#5:8 D#5:8|B4:16' } },
      { inst: 'taiko', kind: 'hit', gain: 0.294, send: 0.3, play: all('AB', 'X|.|.|....x...x.x.xxxx') },
      { inst: 'crash', kind: 'hit', gain: 0.313, send: 0.4, play: { B: FIRST_BEAT } },
      { inst: 'swell', kind: 'hit', gain: 0.191, send: 0.3, play: { A: LAST_BAR } },
      ...pulse('AB', 'E2', 0.24, 0.3),
    ],
  },
  storm: {
    title: 'Sturm über dem Platz', bpm: 140, gain: 1, form: 'ACB',
    chords: { A: 'Cm|Cm|Ab|Bb|Cm|Eb|Fm|G', C: 'Cm|Cm|Ab|Bb|Cm|Eb|Fm|G', B: 'Ab|Bb|Cm|Cm|Ab|Fm|G|G' },
    parts: [
      { inst: 'taiko', kind: 'hit', gain: 0.38, send: 0.3, play: { ...all('AC', 'X..x..x.X..x..x.|X..x..x.X.x.xxxx'), B: 'X..x..x.X..x..x.|X..x..x.X..x..x.|X..x..x.X..x..x.|X..x..x.X.x.x.xx|X..x..x.X..x..x.|X..x..x.X..x..x.|X.x.X.x.X.x.X.x.|X.x.X.x.xxxxxxxx' } },
      { inst: 'boom', kind: 'hit', gain: 0.188, send: 0.2, play: all('ACB', 'X|.|.|.|X|.|.|.') },
      { inst: 'tom', kind: 'hit', gain: 0.291, layer: 1, pan: -0.35, send: 0.3, play: all('ACB', '..x..x..x...x.x.|..x..xx...x.x...') },
      { inst: 'anvil', kind: 'hit', gain: 0.295, layer: 1, pan: 0.3, send: 0.5, play: all('ACB', '....x.......x...') },
      { inst: 'march', kind: 'hit', gain: 0.302, layer: 2, pan: 0.15, send: 0.2, play: all('ACB', 'x.oxo.oxx.oxoxox') },
      { inst: 'shaker', kind: 'hit', gain: 0.136, layer: 2, pan: -0.2, play: all('ACB', 'xoxoxoxoxoxoxoxo') },
      { inst: 'strStac', kind: 'arp', at: 'C3', gain: 0.464, send: 0.25, vel: '9449449494494494', play: all('ACB', '0010201000102010') },
      { inst: 'strStac', kind: 'arp', at: 'G4', near: true, gain: 0.36, layer: 2, pan: 0.35, send: 0.35, vel: '9.5.7.5.9.5.7.5.', play: all('ACB', '2.1.0.1.2.1.0.1.') },
      { inst: 'sub', kind: 'arp', at: 'F1', gain: 0.246, play: all('ACB', '0--0--0-0--0--0-') },
      { inst: 'strings', kind: 'arp', at: 'C2', gain: 0.296, send: 0.25, play: all('ACB', '0-------0-------') },
      { inst: 'brass', kind: 'chord', at: 'G3', gain: 0.175, send: 0.4, play: { ...all('AC', 'X--...x--.......|.'), B: 'X-------x-------' } },
      { inst: 'horn', kind: 'line', gain: 0.529, send: 0.5, play: { C: 'G4:12 Eb4:4|C4:8 D4:4 Eb4:4|C5:12 Ab4:4|Bb4:8 F4:8|G4:12 Eb4:4|G4:8 Bb4:8|Ab4:8 C5:8|B4:16' } },
      { inst: 'brass', kind: 'line', gain: 0.516, send: 0.5, play: { B: 'C4:6 Eb4:2 Ab4:8|Bb4:6 Ab4:2 F4:8|G4:12 Eb4:4|C4:8 D4:4 Eb4:4|C4:6 Eb4:2 Ab4:8|C5:6 Bb4:2 Ab4:8|B4:8 G4:8|D4:8 G4:4 B4:4' } },
      { inst: 'choir', kind: 'chord', at: 'C5', gain: 0.249, send: 0.6, play: { B: HOLD } },
      { inst: 'choir', kind: 'chord', at: 'C5', gain: 0.198, layer: 2, send: 0.6, play: all('AC', HOLD) },
      { inst: 'crash', kind: 'hit', gain: 0.403, send: 0.4, play: all('ACB', FIRST_BEAT) },
      { inst: 'swell', kind: 'hit', gain: 0.227, send: 0.3, play: all('ACB', LAST_BAR) },
      ...pulse('ACB', 'C2'),
    ],
  },
  gate: {
    title: 'Quadriga', bpm: 126, gain: 1, form: 'ABC',
    chords: { A: 'F|Eb|Bb|F|F|Eb|Bb|C', B: 'Dm|Bb|F|C|Dm|Bb|Eb|C', C: 'Gm|Dm|Eb|Bb|Gm|Dm|Eb|C' },
    parts: [
      { inst: 'brass', kind: 'line', gain: 0.58, send: 0.5, play: {
        A: 'C4:3 F4:1 F4:4 A4:4 C5:4|Bb4:8 G4:8|F4:3 Bb4:1 Bb4:4 D5:4 Bb4:4|C5:12 A4:4|C4:3 F4:1 F4:4 A4:4 C5:4|Eb5:6 D5:2 Bb4:8|D5:6 C5:2 Bb4:4 D5:4|C5:8 G4:4 E4:4',
        B: 'A4:6 D5:2 D5:8|F4:6 Bb4:2 D5:8|C5:6 A4:2 F4:8|G4:8 E4:8|A4:6 D5:2 F5:8|F5:4 D5:4 Bb4:8|Eb5:6 D5:2 Bb4:4 G4:4|G4:8 C5:8' } },
      { inst: 'horn', kind: 'line', gain: 0.517, send: 0.5, play: { C: 'D4:8 G4:8|F4:12 D4:4|G4:8 Bb4:8|F4:12 D4:4|D4:8 G4:8|A4:12 F4:4|Bb4:8 G4:8|G4:8 E4:8' } },
      { inst: 'horn', kind: 'chord', at: 'A3', gain: 0.202, send: 0.45, play: { ...all('AB', 'x-----x-x-------'), C: '........x---x---' } },
      { inst: 'strings', kind: 'arp', at: 'Bb1', gain: 0.255, send: 0.25, play: all('ABC', '0-------0---2---') },
      { inst: 'sub', kind: 'arp', at: 'F1', gain: 0.215, play: all('ABC', '0-------0-------') },
      { inst: 'strStac', kind: 'arp', at: 'A3', near: true, gain: 0.462, send: 0.3, vel: '9.65.8.69.65.8.6'.replace(/\./g, '5'), play: all('ABC', '0.12.1.20.12.1.2') },
      { inst: 'strStac', kind: 'arp', at: 'F5', near: true, gain: 0.27, layer: 2, pan: 0.3, send: 0.4, vel: '8456745684567456', play: all('ABC', '0121012101210121') },
      { inst: 'taiko', kind: 'hit', gain: 0.375, send: 0.3, play: { ...all('AB', 'X.....x.X...x...|X.....x.X.x.x.xx'), C: 'X.........x.....|X.........x.x...|X.........x.....|X.........x.x...|X.........x.....|X.........x.x...|X...x...X...x...|X.x.X.x.X.xxxxxx' } },
      { inst: 'march', kind: 'hit', gain: 0.493, pan: 0.15, send: 0.25, play: { B: 'x..xx.x.x..xx.xx', C: 'o..oo.o.o..oo.oo' } },
      { inst: 'march', kind: 'hit', gain: 0.513, layer: 1, pan: -0.15, send: 0.25, play: { A: 'x..xx.x.x..xx.xx', ...all('BC', '..o..o.x..o..o.x') } },
      { inst: 'tom', kind: 'hit', gain: 0.284, layer: 1, pan: -0.3, send: 0.3, play: all('ABC', '....x.....x...x.') },
      { inst: 'choir', kind: 'chord', at: 'A4', gain: 0.25, send: 0.6, play: all('BC', HOLD) },
      { inst: 'choir', kind: 'chord', at: 'A4', gain: 0.197, layer: 2, send: 0.6, play: { A: HOLD } },
      { inst: 'crash', kind: 'hit', gain: 0.403, send: 0.4, play: all('ABC', 'x|.|.|.|x|.|.|.') },
      { inst: 'swell', kind: 'hit', gain: 0.222, send: 0.3, play: all('ABC', LAST_BAR) },
      ...pulse('ABC', 'C2', 0.38, 0.34),
    ],
  },
  plenum: {
    title: 'Zwischenruf', bpm: 132, gain: 1.22, form: 'ABC',
    chords: { A: 'Am|Am|F|E|Am|Am|Bb|E', B: 'Dm|Am|Bb|E|Dm|F|Bb|E', C: 'Am|Am|F|F|Am|Am|E|E' },
    parts: [
      { inst: 'pizz', kind: 'arp', at: 'A3', gain: 0.397, send: 0.35, pan: -0.15, vel: '9.659.7.9.659.7.', play: all('ABC', '0.0l0.2.0.0l0.1.') },
      { inst: 'strStac', kind: 'arp', at: 'E2', gain: 0.565, send: 0.25, vel: '9..7..8.9..7..8.', play: all('ABC', '0..0..0.0..0..0.') },
      { inst: 'rim', kind: 'hit', gain: 0.67, pan: 0.4, send: 0.3, play: all('ABC', 'x.o.x.o.x.o.x.o.') },
      { inst: 'taiko', kind: 'hit', gain: 0.361, send: 0.3, play: { ...all('AB', 'X.......x.....x.|X.......x..x..x.'), C: 'X|.|.|.|X|.|X...X...X...X...|X.x.X.x.X.xxxxxx' } },
      { inst: 'sub', kind: 'arp', at: 'E1', gain: 0.31, play: all('ABC', '0-----......0---') },
      { inst: 'strings', kind: 'chord', at: 'E4', gain: 0.146, send: 0.5, play: all('AC', HOLD) },
      { inst: 'strings', kind: 'chord', at: 'E4', gain: 0.239, send: 0.5, play: { B: HOLD } },
      { inst: 'horn', kind: 'line', gain: 0.527, send: 0.5, play: { B: 'D4:4 F4:4 A4:8|C5:8 A4:8|Bb4:6 A4:2 F4:8|G#4:8 B4:8|A4:4 F4:4 D4:8|C5:8 A4:8|D5:6 C5:2 Bb4:8|B4:8 G#4:4 E4:4' } },
      { inst: 'tom', kind: 'hit', gain: 0.284, layer: 1, pan: -0.3, send: 0.3, play: all('ABC', '......x...x...xx') },
      { inst: 'shaker', kind: 'hit', gain: 0.143, layer: 1, pan: 0.2, play: all('ABC', 'x.xox.xox.xox.xo') },
      { inst: 'strStac', kind: 'arp', at: 'A4', near: true, gain: 0.313, layer: 2, pan: 0.3, send: 0.35, vel: '8456845684568456', play: all('ABC', '0120012001200120') },
      { inst: 'brass', kind: 'chord', at: 'A3', gain: 0.157, layer: 2, send: 0.4, play: all('ABC', 'X-....X-........|....X-....x-....') },
      { inst: 'gavel', kind: 'hit', gain: 0.488, send: 0.45, pan: 0.1, play: { ...all('AB', '.|.|.|.|.|.|.|....X..X........'), C: '....X..X........|.|.|............X...|....X..X........|.|.|.' } },
      { inst: 'crash', kind: 'hit', gain: 0.331, send: 0.4, play: { B: FIRST_BEAT } },
      { inst: 'swell', kind: 'hit', gain: 0.2, send: 0.3, play: all('ABC', LAST_BAR) },
      ...pulse('ABC', 'E2', 0.34, 0.32),
    ],
  },
  chancellery: {
    title: 'Waschmaschine', bpm: 122, gain: 1, form: 'AAB',
    chords: { A: 'F#m|D|A|E|F#m|D|A|E', B: 'D|E|F#m|C#m|D|E|A|E' },
    parts: [
      { inst: 'kick', kind: 'hit', gain: 0.385, play: all('AB', 'X...X...X...X...') },
      { inst: 'clap', kind: 'hit', gain: 0.836, send: 0.25, play: all('AB', '....x.......x...') },
      { inst: 'hatOpen', kind: 'hit', gain: 0.394, pan: 0.15, play: all('AB', '..x...x...x...x.') },
      { inst: 'shaker', kind: 'hit', gain: 0.144, layer: 1, pan: -0.25, play: all('AB', 'oxoxoxoxoxoxoxox') },
      { inst: 'snare', kind: 'hit', gain: 0.339, send: 0.2, play: all('AB', '.|.|.|.|.|.|.|........x.x.xxxx') },
      { inst: 'taiko', kind: 'hit', gain: 0.282, layer: 1, send: 0.3, play: all('AB', 'x.....x...x.....') },
      { inst: 'bassSaw', kind: 'arp', at: 'E1', gain: 0.44, vel: '..97..97..97..98', play: all('AB', '..00..00..00..02') },
      { inst: 'sub', kind: 'arp', at: 'E1', gain: 0.333, play: all('AB', '..0-..0-..0-..0-') },
      { inst: 'pluck', kind: 'arp', at: 'F#4', near: true, gain: 0.762, send: 0.45, pan: 0.15, vel: '9547846594658465', play: all('AB', '0213021302130213') },
      { inst: 'strings', kind: 'chord', at: 'C#4', gain: 0.447, send: 0.4, play: all('AB', '.x--.x--.x--.x--') },
      { inst: 'bell', kind: 'arp', at: 'F#5', near: true, gain: 0.153, send: 0.7, play: { B: '0.....2.....1...' } },
      { inst: 'lead', kind: 'line', gain: 0.367, layer: 2, send: 0.4, play: {
        A: 'C#5:3 A4:3 F#4:4 A4:6|A4:3 F#4:3 D4:4 F#4:6|E4:3 A4:3 C#5:4 E5:6|B4:6 G#4:10|C#5:3 A4:3 F#4:4 A4:6|A4:3 F#4:3 D4:4 F#4:6|E4:3 A4:3 C#5:4 E5:6|B4:6 G#4:10',
        B: 'F#4:3 A4:3 D5:4 A4:6|G#4:3 B4:3 E5:4 B4:6|A4:3 C#5:3 F#5:4 C#5:6|G#4:3 C#5:3 E5:4 C#5:6|F#4:3 A4:3 D5:4 A4:6|G#4:3 B4:3 E5:4 B4:6|C#5:3 E5:3 A5:4 E5:6|B4:6 G#4:10' } },
      { inst: 'crash', kind: 'hit', gain: 0.339, send: 0.4, play: all('AB', FIRST_BEAT) },
      { inst: 'swell', kind: 'hit', gain: 0.2, send: 0.3, play: all('AB', LAST_BAR) },
      ...pulse('AB', 'E2', 0.24, 0.34),
    ],
  },
  studio: {
    title: 'Talk um halb elf', bpm: 108, swing: 0.16, gain: 1.17, form: 'ABAC',
    chords: { A: 'Em7|A7|Em7|A7|Em7|A7|Cmaj7|B7', B: 'Cmaj7|Bm7|Am7|B7|Cmaj7|Bm7|Am7|B7', C: 'Em7|Em7|A7|A7|Cmaj7|Cmaj7|Am7|B7' },
    parts: [
      { inst: 'kick', kind: 'hit', gain: 0.455, play: all('ABC', 'X..o..x.x.o.....') },
      { inst: 'snare', kind: 'hit', gain: 0.783, send: 0.12, play: all('ABC', '....X..o.o..X..o') },
      { inst: 'hat', kind: 'hit', gain: 0.562, pan: 0.25, play: all('ABC', 'xoxoxoxoxoxoxoxo') },
      { inst: 'hatOpen', kind: 'hit', gain: 0.312, pan: 0.25, play: all('ABC', '......x.......x.') },
      { inst: 'tom', kind: 'hit', gain: 0.172, layer: 1, pan: 0.35, send: 0.15, play: all('ABC', '..x..xx...x..x.x') },
      { inst: 'clap', kind: 'hit', gain: 0.584, layer: 2, send: 0.2, play: all('ABC', '....x.......x...') },
      { inst: 'funkBass', kind: 'line', gain: 0.422, play: {
        A: `${'E2:2 _:1 E2:1 G2:1 _:1 E2:2 D2:2 _:1 D2:1 E2:2 G2:1 G#2:1|A2:2 _:1 A2:1 C#3:1 _:1 A2:2 G2:2 _:1 G2:1 A2:1 _:1 F#2:1 F2:1|'.repeat(3)}C3:2 _:1 C3:1 E3:1 _:1 C3:2 G2:2 _:1 G2:1 A2:2 A#2:2|B2:2 _:1 B2:1 D#3:1 _:1 B2:2 A2:2 _:1 A2:1 F#2:2 D#2:2`,
        C: `${'E2:1 _:1 E2:1 G2:1 _:2 A2:1 G2:1 E2:2 _:2 D2:2 D#2:2|'.repeat(2)}${'A2:1 _:1 A2:1 C3:1 _:2 D3:1 C3:1 A2:2 _:2 G2:2 G#2:2|'.repeat(2)}${'C3:1 _:1 C3:1 E3:1 _:2 G2:1 A2:1 C3:2 _:2 B2:2 A2:2|'.repeat(2)}A2:1 _:1 A2:1 C3:1 _:2 E2:1 G2:1 A2:2 _:2 G2:2 A#2:2|B2:1 _:1 B2:1 D#3:1 _:2 F#2:1 A2:1 B2:2 _:2 A2:2 D#2:2`,
        B: 'C3:3 C3:1 E3:2 G2:2 C3:2 _:2 A2:2 A#2:2|B2:3 B2:1 D3:2 F#2:2 B2:2 _:2 A2:2 G#2:2|A2:3 A2:1 C3:2 E2:2 A2:2 _:2 G2:2 A#2:2|B2:3 B2:1 D#3:2 F#2:2 A2:2 _:2 F#2:2 D#2:2' } },
      { inst: 'clav', kind: 'chord', at: 'E4', gain: 0.557, pan: -0.35, play: { A: '..x..x.x..x..x..', B: '..x..x....x..x..', C: 'x..x..x...x..x..' } },
      { inst: 'epiano', kind: 'chord', at: 'B3', gain: 0.188, pan: 0.2, send: 0.2, play: all('ABC', 'x-----x---------') },
      { inst: 'brass', kind: 'chord', at: 'G4', gain: 0.292, send: 0.25, play: { A: '.|.|.|......x.x-......|.|.|.|x..x..x-........', B: 'x---------......|.', C: '.|....x..x........|.|....x..x........|.|....x..x........|x..x..x-........|x..x..x-....x.x.' } },
      { inst: 'lead', kind: 'line', gain: 0.351, layer: 2, send: 0.3, play: {
        A: `${'B4:2 D5:1 E5:3 D5:2 B4:2 A4:2 G4:4|A4:2 B4:1 C#5:3 B4:2 A4:2 G4:2 E4:4|'.repeat(3)}E5:4 D5:2 B4:2 G4:4 E4:4|D#5:4 B4:4 A4:4 F#4:4`,
        B: 'G4:4 B4:4 E5:8|D5:6 B4:2 F#4:8|E4:4 G4:4 C5:8|B4:6 A4:2 F#4:8|G4:4 B4:4 E5:8|F#5:6 D5:2 B4:8|C5:4 E5:4 G5:8|F#5:4 D#5:4 B4:8' } },
      { inst: 'crash', kind: 'hit', gain: 0.291, send: 0.3, play: all('ABC', FIRST_BEAT) },
      { inst: 'acid', kind: 'arp', at: 'E2', gain: 0.2, layer: 1, pan: 0.2, send: 0.1, vel: '9538647593586473', play: all('ABC', '..3..0..3.5..0.3') },
    ],
  },
  press: {
    title: 'Keine weiteren Fragen', bpm: 148, gain: 1.32, form: 'ABC',
    chords: { A: 'Gm|Gm|Eb|D|Gm|Cm|Eb|D', B: 'Cm|Gm|Ab|D|Cm|Gm|Ab|D', C: 'Gm|F|Eb|D|Gm|F|Eb|D' },
    parts: [
      { inst: 'shutter', kind: 'hit', gain: 0.753, pan: -0.5, send: 0.2, play: { A: 'x..x..x...x.x...', C: 'x.....x.........|..x...x...x.....', B: 'x..x..x...x.x...|x..x..x...x.x...|x..x..x...x.x...|x..x..x...x.x...|x..x..x...x.x...|x..x..x...x.x...|x..x..x...x.x...|x.xxx.xxxx.xxxxx' } },
      { inst: 'shutter', kind: 'hit', gain: 0.695, pan: 0.5, send: 0.2, play: all('ABC', '....x......x...x') },
      { inst: 'marimba', kind: 'arp', at: 'G4', near: true, gain: 0.383, send: 0.3, pan: 0.1, vel: '9.6.7.6.9.67.6.7', play: all('ABC', '0.2.1.2.0.12.1.2') },
      { inst: 'pizz', kind: 'arp', at: 'G2', gain: 0.506, send: 0.25, pan: -0.1, play: all('ABC', '0...0...0...0.2.') },
      { inst: 'rim', kind: 'hit', gain: 0.685, pan: 0.3, play: all('ABC', '..x...x...x...x.') },
      { inst: 'shaker', kind: 'hit', gain: 0.138, pan: -0.2, play: all('ABC', 'x.xox.xox.xox.xo') },
      { inst: 'taiko', kind: 'hit', gain: 0.355, send: 0.25, play: { A: 'X.......x..x....', C: 'X|.|X|........x.x.x.x.|X|.|X...X...X...X...|X.x.X.x.xxxxxxxx', B: 'X.......x..x....|X.......x..x..x.' } },
      { inst: 'sub', kind: 'arp', at: 'F1', gain: 0.327, play: all('ABC', '0-......0-..0-..') },
      { inst: 'horn', kind: 'line', gain: 0.539, send: 0.4, play: { B: `${'C5:2 Eb5:2 G5:4 Eb5:4 C5:4|Bb4:2 D5:2 G5:4 D5:4 Bb4:4|C5:4 Eb5:4 Ab5:8|F#5:4 D5:4 A4:8|'.repeat(2).slice(0, -1)}` } },
      { inst: 'strings', kind: 'chord', at: 'D4', gain: 0.213, send: 0.45, play: all('BC', HOLD) },
      { inst: 'strings', kind: 'chord', at: 'D4', gain: 0.173, layer: 1, send: 0.45, play: { A: HOLD } },
      { inst: 'tom', kind: 'hit', gain: 0.231, layer: 1, pan: -0.3, send: 0.2, play: all('ABC', '..x..x....x..xx.') },
      { inst: 'brass', kind: 'chord', at: 'G3', gain: 0.143, layer: 2, send: 0.35, play: all('ABC', 'X-......X-....x-') },
      { inst: 'march', kind: 'hit', gain: 0.261, layer: 2, pan: 0.2, send: 0.2, play: all('ABC', 'x.oxo.oxx.oxoxox') },
      { inst: 'swell', kind: 'hit', gain: 0.199, send: 0.3, play: all('ABC', LAST_BAR) },
      ...pulse('ABC', 'D2', 0.34, 0.3),
    ],
  },
  finisher: {
    title: 'Letztes Wort', bpm: 120, gain: 1.12, form: 'A',
    chords: { A: 'Cm|Cm,G|Ab|G|Cm|Cm,G|Fm|G' },
    parts: [
      { inst: 'boom', kind: 'hit', gain: 0.232, send: 0.2, play: { A: 'X|.' } },
      { inst: 'taiko', kind: 'hit', gain: 0.381, send: 0.35, play: { A: 'X...X...X...X...|X...X...X...X.xx|X...X.x.X...X.x.|X.x.X.x.X.xxxxxx' } },
      { inst: 'brass', kind: 'chord', at: 'C3', gain: 0.19, send: 0.45, play: { A: 'X-----------....|.|X-----------....|X-----------....' } },
      { inst: 'brass', kind: 'line', gain: 0.511, send: 0.5, play: { A: 'C4:16|Eb4:8 D4:8|C4:12 Eb4:4|D4:16|G4:16|Eb4:8 D4:8|F4:12 Ab4:4|G4:16' } },
      { inst: 'strStac', kind: 'arp', at: 'C3', gain: 0.517, send: 0.25, vel: '9556755695567556', play: { A: '0000000000000000' } },
      { inst: 'strStac', kind: 'arp', at: 'G4', near: true, gain: 0.381, pan: 0.3, send: 0.35, vel: '8.5.7.5.8.5.7.5.', play: { A: '0.1.0.1.2.1.0.1.' } },
      { inst: 'choir', kind: 'chord', at: 'G4', gain: 0.314, send: 0.6, play: { A: HOLD } },
      { inst: 'sub', kind: 'arp', at: 'F1', gain: 0.245, play: { A: '0-----------....' } },
      { inst: 'crash', kind: 'hit', gain: 0.47, send: 0.4, play: { A: 'x|.|.|.' } },
      { inst: 'swell', kind: 'hit', gain: 0.285, send: 0.3, play: { A: `.|.|.|${HOLD}` } },
      { inst: 'reese', kind: 'arp', at: 'C2', gain: 0.24, play: { A: '0---------------' } },
      { inst: 'kickTech', kind: 'hit', gain: 0.3, play: { A: 'X.......X.......|X...X...X.x.X.xx' } },
    ],
  },
  victory: {
    title: 'Mehrheit', bpm: 104, gain: 1.2, form: 'FL', loopFrom: 1,
    chords: { F: 'D|G|A|D', L: 'D|Bm|G|A|D|Bm|Em|A' },
    parts: [
      { inst: 'brass', kind: 'line', gain: 0.531, send: 0.5, play: { F: 'A4:2 A4:1 A4:1 D5:4 F#5:4 A5:4|G5:6 F#5:2 E5:4 D5:4|E5:4 C#5:4 E5:4 A5:4|F#5:12 _:4' } },
      { inst: 'horn', kind: 'chord', at: 'A3', gain: 0.181, send: 0.45, play: { F: 'X--.X---X-------|X---------------|X-------x-------|X-----------....' } },
      { inst: 'taiko', kind: 'hit', gain: 0.298, send: 0.35, play: { F: 'X.xxX...X...X...|X.......X.......|X...X...X.x.xxxx|X' } },
      { inst: 'crash', kind: 'hit', gain: 0.504, send: 0.4, play: { F: 'x|.|.|x', L: FIRST_BEAT.replace('x', 'o') } },
      { inst: 'march', kind: 'hit', gain: 0.389, send: 0.25, play: { F: 'x.xxx.x.x.x.x...|x.....x.x.....x.|x...x...x.x.xxxx|x' } },
      { inst: 'strings', kind: 'arp', at: 'A1', gain: 0.276, send: 0.25, play: all('FL', '0-------0-------') },
      { inst: 'strings', kind: 'chord', at: 'A4', gain: 0.2, send: 0.5, play: all('FL', HOLD) },
      { inst: 'piano', kind: 'arp', at: 'B2', gain: 0.318, send: 0.35, vel: '8.5.6.5.7.5.6.5.', play: { L: '0.2.3.2.4.2.3.2.' } },
      { inst: 'horn', kind: 'line', gain: 0.591, send: 0.5, play: { L: 'F#4:6 G4:2 A4:8|D5:8 B4:8|B4:6 A4:2 G4:8|A4:8 C#5:8|D5:6 C#5:2 A4:8|B4:8 D5:8|G4:6 A4:2 B4:8|A4:16' } },
      { inst: 'kick', kind: 'hit', gain: 0.284, play: { L: 'x.......x.......' } },
      { inst: 'shaker', kind: 'hit', gain: 0.156, pan: 0.2, play: { L: 'oxoxoxoxoxoxoxox' } },
      { inst: 'kickTech', kind: 'hit', gain: 0.22, play: { L: FOUR } },
      { inst: 'pluck', kind: 'arp', at: 'A4', near: true, gain: 0.3, pan: 0.25, send: 0.4, vel: '9546745684567546', play: { L: '0121021201210212' } },
    ],
  },
  story: {
    title: 'Protokoll', bpm: 74, gain: 0.92, form: 'AB',
    chords: { A: 'Am|F|C|G|Am|F|Dm|E', B: 'F|G|Em|Am|F|G|Esus4,E|Am' },
    parts: [
      { inst: 'piano', kind: 'arp', at: 'E2', gain: 0.322, send: 0.4, pan: -0.15, vel: '8.5.6.5.7.5.6.5.', play: all('AB', '0.2.3.2.4.2.3.2.') },
      { inst: 'piano', kind: 'line', gain: 0.697, send: 0.5, pan: 0.12, play: {
        A: 'E5:6 C5:2 A4:8|C5:6 A4:2 F4:8|G4:6 E4:2 C5:8|B4:8 D5:8|E5:6 C5:2 A4:8|F5:4 E5:2 C5:2 A4:8|A4:6 D5:2 F5:8|E5:8 B4:4 G#4:4',
        B: 'A4:4 C5:4 F5:8|D5:8 B4:8|G4:4 B4:4 E5:8|C5:8 A4:8|A4:4 C5:4 F5:8|G5:4 D5:4 B4:8|A4:8 G#4:8|A4:16' } },
      { inst: 'strings', kind: 'chord', at: 'E4', gain: 0.202, send: 0.6, play: { A: `.|.|.|.|${HOLD}`, B: HOLD } },
      { inst: 'strings', kind: 'arp', at: 'E2', gain: 0.303, send: 0.4, play: all('AB', '0---------------') },
      { inst: 'bell', kind: 'arp', at: 'A5', near: true, gain: 0.136, send: 0.8, play: { B: '........1.....2.' } },
    ],
  },

  // ------------------------------------------------ Berlin
  street: {
    title: 'Straßenwahlkampf', bpm: 136, gain: 1, form: 'ABCB',
    chords: { A: 'Dm|Dm|Bb|C|Dm|Dm|Gm|A', B: 'Dm|F|C|Gm|Dm|F|Bb|A', C: 'Gm|Gm|Bb|Bb|Dm|Dm|A|A' },
    parts: [
      { inst: 'kickTech', kind: 'hit', gain: 0.56, play: { ...all('AB', `${`${FOUR}|`.repeat(7)}X...X...X..xX.xx`), C: `X.......X.......|.|X.......X.......|.|${FOUR}|${FOUR}|X.x.X.x.X.x.X.x.|XxxxXxxxXxxxXxxx` } },
      { inst: 'clap', kind: 'hit', gain: 0.62, send: 0.25, play: { ...all('AB', '....x.......x...|....x.......x..o'), C: '....x.......x...' } },
      { inst: 'hatOpen', kind: 'hit', gain: 0.56, pan: 0.15, play: all('AB', '..x...x...x...x.') },
      { inst: 'hat', kind: 'hit', gain: 0.72, pan: -0.25, play: all('ABC', 'xoxxxoxxxoxxxoxo') },
      { inst: 'gavel', kind: 'hit', gain: 0.42, pan: 0.2, send: 0.4, play: { ...all('AB', '.|.|.|......x..x......|.|.|.|....X..X..X.....'), C: '....X..X........|.' } },
      { inst: 'acid', kind: 'arp', at: 'D2', gain: 0.4, send: 0.08, vel: '9458647594586479', play: { ...all('AB', '0.030.l0.0.30.2.|0.030.l0.3.50.3.'), C: '0..0..0...0..0..' } },
      { inst: 'reese', kind: 'arp', at: 'D1', gain: 0.27, play: { ...all('AB', '0-------0-----2-'), C: '0---------------' } },
      { inst: 'stab', kind: 'chord', at: 'A3', gain: 0.32, pan: -0.1, send: 0.35, play: { A: '...x..x.......x.|...x..x...x.....', B: 'x..x..x.........|......x...x..x..' } },
      { inst: 'lead', kind: 'line', gain: 0.36, send: 0.4, play: { B: 'A4:3 D5:3 F5:4 E5:2 D5:4|C5:3 F5:3 A5:4 G5:2 F5:4|G5:6 E5:2 C5:8|Bb4:3 D5:3 G5:4 F5:6|A4:3 D5:3 F5:4 E5:2 D5:4|C5:3 F5:3 A5:4 C6:6|Bb5:6 A5:2 F5:8|E5:8 C#5:8' } },
      { inst: 'horn', kind: 'line', gain: 0.4, send: 0.5, play: { C: 'D4:8 G4:8|Bb4:12 A4:4|F4:8 Bb4:8|D5:12 C5:4|A4:8 D5:8|F5:12 E5:4|E5:8 C#5:8|A4:16' } },
      { inst: 'choir', kind: 'chord', at: 'A4', gain: 0.2, send: 0.6, play: { C: HOLD } },
      { inst: 'pluck', kind: 'arp', at: 'A4', near: true, gain: 0.33, layer: 1, pan: 0.3, send: 0.4, vel: '9546745684567546', play: all('ABC', '0121021201210212') },
      { inst: 'taiko', kind: 'hit', gain: 0.3, layer: 1, send: 0.3, play: all('ABC', 'X.....x...x..x..|X.....x...x.x.xx') },
      { inst: 'brass', kind: 'chord', at: 'A3', gain: 0.16, layer: 2, send: 0.4, play: all('ABC', 'X-....X-......x-|....X-......X---') },
      { inst: 'march', kind: 'hit', gain: 0.26, layer: 2, pan: 0.2, send: 0.2, play: all('ABC', 'x.oxo.oxx.oxoxox') },
      { inst: 'crash', kind: 'hit', gain: 0.36, send: 0.4, play: all('ABC', FIRST_BEAT) },
      { inst: 'swell', kind: 'hit', gain: 0.22, send: 0.3, play: all('ABC', LAST_BAR) },
    ],
  },
  boss: {
    title: 'Maskenball', bpm: 148, gain: 0.84, form: 'ABAC',
    chords: { A: 'Em|Em|F|Em|Em|Em|F|B', B: 'Am|Em|F|B|Am|Em|F|B', C: 'Em|C|F|B|Em|C|F|B' },
    parts: [
      { inst: 'kickTech', kind: 'hit', gain: 0.58, play: all('ABC', `X..xX...X..xX...|X..xX...X..xX.x.|X..xX...X..xX...|X.x.X.x.X.xxXxXx`) },
      { inst: 'anvil', kind: 'hit', gain: 0.34, pan: 0.25, send: 0.5, play: all('ABC', '....X.......X..x') },
      { inst: 'taiko', kind: 'hit', gain: 0.36, send: 0.3, play: all('ABC', 'X..x..x.X..x..x.|X..x..x.X.x.xxxx') },
      { inst: 'hat', kind: 'hit', gain: 0.66, pan: -0.2, play: all('ABC', 'x.xxx.xxx.xxx.xx') },
      { inst: 'reese', kind: 'arp', at: 'E1', gain: 0.33, play: all('ABC', '0---0---0---0-l-') },
      { inst: 'acid', kind: 'arp', at: 'E2', gain: 0.38, send: 0.1, vel: '9549649594596495', play: all('ABC', '0l00300l00300l03') },
      { inst: 'choir', kind: 'chord', at: 'B4', gain: 0.26, send: 0.6, play: all('ABC', HOLD) },
      { inst: 'bell', kind: 'arp', at: 'E5', near: true, gain: 0.15, pan: 0.35, send: 0.8, play: { A: '0...........2...|....1...........' } },
      { inst: 'brass', kind: 'line', gain: 0.5, send: 0.45, play: {
        B: 'E4:4 A4:4 C5:8|B4:6 G4:2 E4:8|C5:4 A4:4 F4:8|D#4:8 F#4:8|E4:4 A4:4 C5:4 E5:4|B4:8 G4:8|A4:6 C5:2 F5:8|D#5:8 B4:8',
        C: 'E4:12 G4:4|E4:12 C4:4|F4:8 A4:8|B4:8 D#4:8|E4:4 G4:4 B4:8|C5:12 G4:4|A4:8 F4:8|B4:16' } },
      { inst: 'stab', kind: 'chord', at: 'B3', gain: 0.32, layer: 1, pan: -0.15, send: 0.3, play: all('ABC', 'x..x..x...x..x..') },
      { inst: 'strStac', kind: 'arp', at: 'B4', near: true, gain: 0.36, layer: 1, pan: 0.3, send: 0.35, vel: '8456745684567456', play: all('ABC', '0121012101210121') },
      { inst: 'lead', kind: 'arp', at: 'E4', near: true, gain: 0.2, layer: 2, send: 0.4, play: all('ABC', '0-1-2-1-0-1-2---') },
      { inst: 'march', kind: 'hit', gain: 0.3, layer: 2, pan: 0.15, send: 0.2, play: all('ABC', 'xoxxxoxxxoxxxxxx') },
      { inst: 'crash', kind: 'hit', gain: 0.42, send: 0.4, play: all('ABC', 'x|.|.|.|x|.|.|.') },
      { inst: 'swell', kind: 'hit', gain: 0.24, send: 0.3, play: all('ABC', LAST_BAR) },
    ],
  },
  // the world holds its breath: a clock, a siren far away, and nobody at the table wants to be the first to blink
  crisis: {
    title: 'Krisensitzung', bpm: 126, gain: 0.95, form: 'ABAC',
    chords: { A: 'Dm|Dm|Bb|Dm|Gm|Dm|Bb|A', B: 'Dm|Bb|Gm|A|Dm|F|Gm|A', C: 'Gm|Gm|Dm|Dm|Bb|Bb|A|A' },
    parts: [
      { inst: 'clock', kind: 'hit', gain: 0.5, pan: 0.3, send: 0.3, play: all('ABC', 'x...o...x...o...') },
      { inst: 'siren', kind: 'arp', at: 'D4', gain: 0.3, pan: -0.3, send: 0.9, play: { A: '0---------------|.', C: '0---------------' } },
      { inst: 'reese', kind: 'arp', at: 'D1', gain: 0.34, play: all('ABC', '0-----0-0-----l-') },
      { inst: 'kickTech', kind: 'hit', gain: 0.5, play: { A: 'X.....X...X.....', B: FOUR, C: 'X.......X.......|X.......X...X.X.' } },
      { inst: 'taiko', kind: 'hit', gain: 0.42, send: 0.35, play: { ...all('AB', 'X..x..x...x.x...|X..x..x...x.xxxx'), C: 'X.......x.......|X.......x...x.xx' } },
      { inst: 'march', kind: 'hit', gain: 0.4, pan: 0.15, send: 0.3, play: { B: 'x.xxx.x.x.xxx.xx', C: 'o.ooo.o.o.ooo.oo' } },
      { inst: 'strStac', kind: 'arp', at: 'D3', gain: 0.5, send: 0.3, vel: '9446944694469464', play: all('ABC', '00l0001000l00020') },
      { inst: 'brass', kind: 'chord', at: 'D3', gain: 0.2, send: 0.5, play: { A: 'X-----------....|.|X-----------....|X---....X---....' } },
      { inst: 'horn', kind: 'line', gain: 0.6, send: 0.55, play: { B: 'D4:12 Eb4:4|D4:8 Bb3:8|G4:12 A4:4|A4:8 C#4:8|D4:4 F4:4 A4:8|C5:12 A4:4|Bb4:8 G4:8|A4:16', C: 'D4:16|Eb4:8 D4:8|F4:16|D4:16|F4:8 D4:8|Bb4:16|A4:8 Bb4:8|C#5:16' } },
      { inst: 'choir', kind: 'chord', at: 'D4', gain: 0.32, send: 0.7, play: all('BC', HOLD) },
      { inst: 'acid', kind: 'arp', at: 'D2', gain: 0.3, layer: 1, pan: -0.15, send: 0.1, vel: '9457647594574867', play: all('ABC', '0.0l0.0.0.0l3.2.') },
      { inst: 'anvil', kind: 'hit', gain: 0.3, layer: 1, pan: 0.3, send: 0.6, play: all('ABC', '....x.......x...') },
      { inst: 'strStac', kind: 'arp', at: 'A4', near: true, gain: 0.36, layer: 2, pan: 0.3, send: 0.4, vel: '8456845684568456', play: all('ABC', '0120012001200120') },
      { inst: 'boom', kind: 'hit', gain: 0.3, send: 0.3, play: all('ABC', 'X|.|.|.') },
      { inst: 'crash', kind: 'hit', gain: 0.4, send: 0.5, play: all('BC', FIRST_BEAT) },
      { inst: 'swell', kind: 'hit', gain: 0.24, send: 0.4, play: all('ABC', LAST_BAR) },
    ],
  },
  // under the sounds of the city: it leaves room for them
  berlin: {
    title: 'Nachtlinie', bpm: 90, gain: 0.76, form: 'ABAC',
    chords: { A: 'Am7|Fmaj7|Cmaj7|Em7|Am7|Fmaj7|Dm|Em7', B: 'Fmaj7|G|Am7|Am7|Fmaj7|G|Cmaj7|Em7', C: 'Dm|Am7|Fmaj7|G|Dm|Am7|Fmaj7|Em7' },
    parts: [
      { inst: 'pad', kind: 'chord', at: 'C4', gain: 0.62, send: 0.5, play: all('ABC', HOLD) },
      { inst: 'sub', kind: 'arp', at: 'E1', gain: 0.24, play: all('ABC', '0-------....0---') },
      { inst: 'epiano', kind: 'arp', at: 'E4', near: true, gain: 0.26, pan: -0.25, send: 0.5, vel: '7565654556656545', play: all('ABC', '0.....1...2.....|..2.......1...0.') },
      { inst: 'pluck', kind: 'arp', at: 'C5', near: true, gain: 0.17, pan: 0.3, send: 0.6, vel: '6353635363536353', play: { B: '0.1.2.1.0.1.2.1.', C: '0.121.2.0.121.2.' } },
      // Morse: BERLIN
      { inst: 'blip', kind: 'arp', at: 'A5', gain: 0.045, pan: 0.45, send: 0.8, play: { A: '.|.|.|.|0--.0.0.0...0...|0.0--.0...0.0--.|0.0...0.0...0--.|0' } },
      { inst: 'kick', kind: 'hit', gain: 0.24, play: { B: 'x.......x.......', C: 'x.....o.x.......' } },
      { inst: 'rim', kind: 'hit', gain: 0.16, pan: 0.2, send: 0.4, play: all('BC', '....o.......o...') },
      { inst: 'shaker', kind: 'hit', gain: 0.08, pan: -0.3, play: all('BC', 'o.x.o.x.o.x.o.x.') },
      { inst: 'piano', kind: 'line', gain: 0.3, send: 0.6, pan: 0.1, play: { C: '_:4 A4:4 D5:4 F5:4|E5:8 C5:8|_:4 A4:4 C5:4 E5:4|D5:12 B4:4|_:4 A4:4 D5:4 F5:4|A5:6 G5:2 E5:8|_:4 C5:4 A4:8|B4:16' } },
    ],
  },
};
