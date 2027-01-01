import { tr } from '@/i18n';
import { CanvasTexture, NoColorSpace, RedFormat, RepeatWrapping, Vector4 } from 'three';
import { shelves } from './SignsArt';

/**
 * What is written on the walls of lamps: every text on one canvas with a single channel, how much of a point is covered. The shows put it in its
 * place and give it colours. One point is about one lamp, so it need not be large.
 */
export const INK = { w: 2048, h: 896 };
type Font = 'heavy' | 'slant' | 'plain';
const FONT: Record<Font, string> = { heavy: '900 100px "Arial Black", Roboto, "Helvetica Neue", sans-serif', slant: 'italic 800 100px "Barlow Condensed", "Arial Narrow", "Roboto Condensed", Arial, sans-serif', plain: '600 100px "Barlow Condensed", "Arial Narrow", "Roboto Condensed", Arial, sans-serif' };
/** Name in the shader, font, width in points, lines. All lines of a text are drawn equally wide, as on a poster. */
const TEXTS: readonly (readonly [string, Font, number, string])[] = [
  // one of them after the other: the first is HEAD
  ['HEAD', 'heavy', 236, 'HAUSHALTSLOCH|STEHT JETZT UNTER|DENKMALSCHUTZ'], ['', 'heavy', 236, 'KOMMISSION|SUCHT|KOMMISSION'], ['', 'heavy', 236, 'S-BAHN PÜNKTLICH:|POLIZEI|ERMITTELT'], ['', 'heavy', 236, 'AMT DIGITAL!|FAX JETZT|IN FARBE'],
  ['', 'heavy', 236, 'SITZUNG|VERTAGT|SITZUNG'], ['', 'heavy', 236, 'BÄR ZIEHT|NUMMER 7|SEIT 1987'], ['', 'heavy', 236, 'MIETE STEIGT|AUS DEM|DIAGRAMM'], ['', 'heavy', 236, 'LOCH IM|HAUSHALT|VERMIETET'],
  ['PAPER', 'heavy', 300, 'BERLINER ABENDROT'], ['URGENT', 'heavy', 60, 'EIL'], ['OFFICE', 'heavy', 250, 'BÜRGERAMT MITTE'], ['YOURS', 'slant', 200, 'SIE HABEN DIE NUMMER'], ['SERVED', 'slant', 150, 'AUFGERUFEN WIRD: 7'], ['PATIENCE', 'slant', 250, 'RESTWARTEZEIT: 214 JAHRE'],
  ['SEEN', 'slant', 210, 'WIR SEHEN DAS.'], ['IDLE', 'slant', 210, 'WIR TUN NICHTS.'], ['CLAUSE', 'heavy', 150, '§'], ['RULE', 'slant', 240, 'ABSATZ 3 HEBT ABSATZ 2 AUF'],
  ['STAND', 'heavy', 250, 'SCHLANGESTEHEN'], ['PREMIUM', 'heavy', 190, 'PREMIUM'], ['LONGER', 'slant', 180, 'JETZT NOCH LÄNGER'], ['FEE', 'slant', 190, 'AB 9,99 € JE STUNDE'],
  ['TOMORROW', 'heavy', 180, 'MORGEN:'], ['SITE', 'heavy', 250, 'BAUSTELLE'], ['LATER', 'slant', 230, 'ÜBERMORGEN: UMLEITUNG'],
  ['SAUSAGE', 'heavy', 240, 'CURRYWURST'], ['COST', 'heavy', 150, '8,90 €'], ['RISE', 'slant', 90, '+4,2 %'], ['ADVICE', 'slant', 240, 'ANALYSTEN RATEN: MIT SCHARF'],
  ['DANCE', 'heavy', 250, 'TANZVERBOT VERTAGT'], ['PERMIT', 'heavy', 240, 'DIESE WAND|WARTET AUF|GENEHMIGUNG'], ['CHECK', 'heavy', 170, 'IN PRÜFUNG'], ['SINCE', 'slant', 180, 'SEIT 4.127 TAGEN'],
  // the words of the moving type: the first is LOUD
  ['LOUD', 'heavy', 250, 'SPÄTER'], ['', 'heavy', 250, 'BALD'], ['', 'heavy', 250, 'VIELLEICHT'], ['', 'heavy', 250, 'GLEICH'], ['', 'heavy', 250, 'IRGENDWANN'],
  ['CITY', 'slant', 250, 'BERLIN'], ['WAITS', 'slant', 230, 'SCHÖNER WARTEN'],
];
/** Trains, in columns: line, where to, remark. */
const TRAINS = [['S 7', 'NIRGENDWO', 'FÄLLT AUS'], ['U 5', 'BAUSTELLE', 'PÜNKTLICH?'], ['ICE', 'KOMPROMISS', '+ 95 MIN'], ['S 1', 'ÜBERMORGEN', 'HEUTE NICHT'], ['TXL', 'VERGANGENHEIT', 'ENTFÄLLT'], ['RE 2', 'NEULAND', 'KEIN NETZ'], ['BUS', 'ERSATZVERKEHR', 'FÜR ERSATZ'], ['U 0', 'IM KREIS', 'ABFAHRBEREIT']];
/** Runs through below the news and around the towers. */
const STRIPS = [
  '+++ EIL: BAUSTELLE BEKOMMT EIGENE BAUSTELLE +++ REGEN FÄLLT, ZUSTÄNDIGKEIT WIRD GEPRÜFT +++ SCHLAGLOCH EINGEMEINDET ',
  '+++ CURRYWURST AUF REKORDHOCH +++ BÜRGERAMT MELDET FREIEN TERMIN, WAR EIN VERSEHEN +++ BÄR VERLÄSST SITZUNG, ERGEBNIS BLEIBT GLEICH ',
  'BITTE BLEIBEN SIE STEHEN · ES GEHT GLEICH WEITER · DIESE ANSAGE ENDET NIE · NÄCHSTER HALT: ÜBERLEGUNG · AUSSTIEG IN FAHRTRICHTUNG RATLOS · ',
];
const SIGNS = '§%!?&€#+';
/** The bear as pixels: b his coat, l its light parts, d dark. He stands on one leg, turned over for the other, and squats in between. */
const BEAR = [
  ['....bb......bb....', '...bllb....bllb...', '...blbbbbbbbblb...', '....bbbbbbbbbb....', '....bddddddddb....', '....bdlddbdldb....', '.bb.bbbllllbbb....', 'bbb.bbllddllbb....', 'bbb..bbllllbb.....', '.bbb..bbbbbb......', '..bbbbbbbbbbbb....', '...bbbbllllbbbb...', '....bbbllllbbbbb..', '....bbllllllbb.bb.', '....bbllllllbb.bbb', '....bbbllllbbb..bb', '....bbbbbbbbbb....', '...bbbb....bbbb...', '..bbbb......bbb...', '..bbb.......bbbb..'],
  ['..................', '..................', '....bb......bb....', 'bb.bllb....bllb.bb', 'bb.blbbbbbbbblb.bb', 'bbb.bbbbbbbbbb.bbb', '.bb.bddddddddb.bb.', '.bbbbdlddbdldbbbb.', '..bbbbbllllbbbbb..', '...bbbllddllbbb...', '....bbbllllbbb....', '.....bbbbbbbb.....', '....bbbllllbbb....', '....bbllllllbb....', '....bbllllllbb....', '....bbbllllbbb....', '...bbbbbbbbbbbb...', '..bbbb......bbbb..', '..bbb........bbb..', '..bbbb......bbbb..'],
];
export const BEAR_SIZE = [BEAR[0][0].length, BEAR[0].length] as const, HEADS = 8, LOUDS = 5, RUNS = STRIPS.length, ROWS = TRAINS.length;

export interface Ink { texture: CanvasTexture; /** place of each text on the picture */ cells: Vector4[]; /** its width for a height of 1 */ wide: number[] }
const NAMES = [...TEXTS.map((t) => t[0]), 'BOARD', ...TRAINS.slice(1).map(() => ''), 'STRIP', ...STRIPS.slice(1).map(() => ''), 'MARKS', 'DIGITS', 'BRUIN', ''];
export const CELLS = NAMES.length;
/** The numbers of the texts for the shader. */
export const INK_GLSL = NAMES.flatMap((n, i) => (n ? [`const int ${n} = ${i};`] : [])).join(' ');

export const inkReady = (): Promise<unknown> => Promise.all(['slant', 'plain'].map((f) => document.fonts.load(FONT[f as Font])));

export function drawInk(anisotropy: number): Ink {
  const el = document.createElement('canvas'), c = el.getContext('2d', { alpha: false })!, room = shelves(INK.w, INK.h, 6), cells: Vector4[] = [], wide: number[] = [];
  el.width = INK.w; el.height = INK.h; c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
  type Place = ReturnType<typeof room>;
  const note = (p: Pick<Place, 'u' | 'v' | 'du' | 'dv' | 'w' | 'h'>) => { cells.push(new Vector4(p.u, p.v, p.du, p.dv)); wide.push(p.w / p.h); };
  /** The size of a line whose ink is `w` wide. */
  const measure = (font: Font, text: string, w: number) => { c.font = FONT[font]; const m = c.measureText(text), k = w / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight); return { text, k, left: m.actualBoundingBoxLeft * k, up: m.actualBoundingBoxAscent * k, h: (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * k }; };
  const put = (l: ReturnType<typeof measure>, x: number, y: number, squeeze = 1) => { c.save(); c.translate(x + l.left * squeeze, y + l.up); c.scale(l.k * squeeze, l.k); c.fillText(l.text, 0, 0); c.restore(); };
  const texts = TEXTS.map(([, font, w, text]) => tr(text).split('|').map((t) => measure(font, t, w))), order = texts.map((l, i) => ({ i, h: l.reduce((s, { h }) => s + h + 7, -7) })).sort((a, b) => b.h - a.h), places: Place[] = [];
  for (const { i, h } of order) { const p = places[i] = room(TEXTS[i][2], Math.ceil(h)); let y = p.y; c.font = FONT[TEXTS[i][1]]; for (const l of texts[i]) { put(l, p.x, y); y += l.h + 7; } }
  places.forEach(note);
  for (const cols of TRAINS) { const p = room(250, 20); c.font = FONT.plain; cols.map((t) => tr(t)).forEach((t, i) => { const l = measure('plain', t, 1), k = 20 / l.h, most = [34, 110, 84][i], w = Math.min(k, most); put(measure('plain', t, w), p.x + [0, 40, 164][i], p.y + (20 - measure('plain', t, w).h) / 2); }); note(p); }
  for (const t of STRIPS) { const l = measure('slant', tr(t), INK.w), p = room(INK.w - 12, Math.ceil(l.h)); put(l, 0, p.y); note({ ...p, u: 0, du: 1, w: INK.w }); }
  const marks = room(SIGNS.length * 32, 40), digits = room(480, 64), ink = (t: string, x: number, y: number, w: number, h: number) => { const l = measure('heavy', t, w - 4), k = Math.min(1, (h - 2) / l.h), m = measure('heavy', t, (w - 4) * k); put(m, x + (w - (w - 4) * k) / 2, y + (h - m.h) / 2); };
  [...SIGNS].forEach((t, i) => ink(t, marks.x + i * 32, marks.y, 32, 40)); note(marks);
  for (let i = 0; i < 10; i++) { const l = measure('heavy', '0', 40), d = String(i); if (d === '1') { const one = measure('heavy', d, l.k / measure('heavy', d, 1).k); put(one, digits.x + 48 + 10, digits.y + (64 - one.h) / 2); } else ink(d, digits.x + i * 48, digits.y, 48, 64); }
  note(digits);
  for (const rows of BEAR) { const p = room(BEAR_SIZE[0], BEAR_SIZE[1]); rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') { c.fillStyle = ch === 'l' ? '#fff' : ch === 'b' ? '#a0a0a0' : '#505050'; c.fillRect(p.x + x, p.y + y, 1, 1); } })); note(p); }
  const texture = new CanvasTexture(el); texture.format = RedFormat; texture.colorSpace = NoColorSpace; texture.anisotropy = anisotropy; texture.wrapS = RepeatWrapping;
  return { texture, cells, wide };
}
