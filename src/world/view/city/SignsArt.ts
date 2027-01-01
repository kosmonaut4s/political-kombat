import { tr } from '@/i18n';
import { CanvasTexture, NoColorSpace, RepeatWrapping } from 'three';

/**
 * The writing on the signs, all on one canvas. It holds no colours but what shines: red is the first tube, green the second; a dark red letter is
 * broken. Blue says when: a share of it is the turn in which a tube lights up, as much as there is of the other marks a letter that flickers. The
 * colour comes from the sign, so one drawing serves in every hue.
 */
type Ctx = CanvasRenderingContext2D;
/** Place on the picture, in parts of it, and what it measures there. */
export interface Cell { u: number; v: number; du: number; dv: number; w: number; h: number }
export interface Art { texture: CanvasTexture; bands: (Cell & { look: number })[]; blades: Cell[]; notices: Cell[]; rings: Cell[]; panel: Cell; digits: Cell }
/** How a sign shines: tubes in front of dark metal, a lit box with dark letters, or lamps in a grid with running text. */
export const LOOK = { tube: 0, box: 1, lamps: 2 } as const;
/** Size of the canvas, before it is made smaller for weak devices, and the dark gap around each drawing that keeps its glow to itself. */
export const SHEET = { w: 2048, h: 4096 };
const GAP = 14, ONE = '#f00', TWO = '#0f0', FLICKER = '#f0f', BROKEN = '#300';
/** `t` from 0 to 1: a red tube that joins in at that moment, or a green one that a running light passes then. */
const joins = (t: number) => `rgb(255,0,${Math.round(255 * (0.1 + 0.7 * t))})`, passes = (t: number) => `rgb(0,255,${Math.round(255 * (0.1 + 0.7 * t))})`;

/** One stroke per tube on a grid of 4 by 6: pairs of x and y, strokes parted by blanks. Rounded they are neon, on the grid they are pixels. */
const GLYPHS: Record<string, string> = {
  A: '0602204246 0444', B: '003041423303 334445360600', C: '4130100105163645', D: '00204244260600', E: '40000646 0333', F: '400006 0333', G: '41301001051636454323', H: '0006 4046 0343', I: '0006', J: '3035261605', K: '0006 4003 0346', L: '000646',
  M: '0600224046', N: '06004640', O: '103041453616050110', P: '06003041423303', Q: '103041453616050110 2446', R: '06003041423303 1346', S: '413010010213334445361605', T: '0040 2026', U: '000516364540', V: '002640', W: '0016233640', X: '0046 4006', Y: '002340 2326', Z: '00400646',
  0: '103041453616050110', 1: '011016', 2: '01103041420646', 3: '01103041423313 334445361605', 4: '36300444', 5: '400002324345361605', 6: '4130100105163645443303', 7: '004016', 8: '103041423313020110 3344453616050413', 9: '0516364541301001021343',
  '-': '0333', '–': '0343', '.': '0606', ',': '1607', ':': '0202 0505', '!': '0004 0606', '?': '01103041422324 2626', '/': '0640', '+': '0343 2125', '%': '0640 0101 4545', '&': '4602011020310405162644', '(': '10010516', ')': '00111506', '·': '0303', '>': '013305', ' ': '',
  Б: '4000063645443303', Г: '400006', Д: '07064647 1611203036', Ж: '002340 062346 2026', З: '01103041423313 334445361605', И: '00064046', Л: '061511204046', П: '06004046', У: '00021343 4045361605', Ф: '113142433414030211 2026', Ц: '0006364647 3036', Ч: '00021343 4046',
  Ш: '00064640 2026', Щ: '0006465657 2026 4046', Ъ: '0010163645443313', Ы: '00062635342303 5056', Ь: '00063645443303', Э: '0110304145361605 2343', Ю: '304051554636252130 0006 0323', Я: '46401001021343 2306', '№': '06004640 5455',
};
/** Cyrillic capitals that look like Latin ones. */
for (const [cyrillic, latin] of 'АA ВB ЕE КK МM НH ОO РP СC ТT ХX'.split(' ')) GLYPHS[cyrillic] = GLYPHS[latin];
GLYPHS['—'] = GLYPHS['–'];
type Point = [number, number];
/** What stands above a letter or hangs from it, and the letter below. The hook of č and й rounds to the rows of a grid. */
const DOTS: Point[][] = [[[1, -2]], [[3, -2]]], HOOK: Point[][] = [[[1, -2.51], [2, -1.51], [3, -2.51]]], TAIL: Point[][] = [[[4, 6], [3, 7], [4, 7]]];
const MARKED: Record<string, [string, Point[][]]> = {
  Ä: ['A', DOTS], Ö: ['O', DOTS], Ü: ['U', DOTS], Ё: ['E', DOTS], Й: ['И', HOOK], Č: ['C', HOOK], Š: ['S', HOOK], Ž: ['Z', HOOK], Ė: ['E', [[[2, -2]]]], Ū: ['U', [[[1, -2], [3, -2]]]],
  Ą: ['A', TAIL], Ę: ['E', TAIL], Į: ['I', [[[0, 6], [0, 7], [1, 7]]]], Ų: ['U', [[[2, 6], [2, 7], [3, 7]]]],
};
/** Has something above its capitals, so they have to be smaller. */
const tall = (text: string) => /[ÄÖÜЁЙČŠŽĖŪ]/.test(text);
/** Whether tubes and lamps can write this, for the tests. */
export const canBend = (ch: string): boolean => ch in GLYPHS || ch in MARKED;
const strokes = (ch: string): Point[][] => (GLYPHS[MARKED[ch]?.[0] ?? ch] ?? GLYPHS['?']).split(' ').filter(Boolean).map((s) => Array.from({ length: s.length / 2 }, (_, i): Point => [Number(s[i * 2]), Number(s[i * 2 + 1])])).concat(MARKED[ch]?.[1] ?? []);
const span = (ch: string) => (ch === ' ' ? 2 : Math.max(...strokes(ch).flat().map((p) => p[0])));

/** Writes one letter whose lower left corner is at x and y; `cap` is the height of a capital. `wide` says how far it reaches. */
interface Face { wide(c: Ctx, ch: string, cap: number): number; put(c: Ctx, ch: string, x: number, y: number, cap: number, ink: string): void }
function bend(c: Ctx, ch: string, x: number, y: number, u: number) {
  c.beginPath();
  for (const s of strokes(ch)) {
    const n = s.length, at = (i: number): Point => [x + s[i][0] * u, y + (s[i][1] - 6) * u], closed = n > 2 && s[0][0] === s[n - 1][0] && s[0][1] === s[n - 1][1];
    const toward = (a: Point, b: Point): Point => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(0.5, (0.8 * u) / d); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    if (n === 1 || (n === 2 && !closed && s[0][0] === s[1][0] && s[0][1] === s[1][1])) { c.moveTo(...at(0)); c.lineTo(at(0)[0] + 0.01, at(0)[1]); continue; }
    if (closed) c.moveTo(...toward(at(0), at(1))); else c.moveTo(...at(0));
    for (let i = 1; i < n - (closed ? 0 : 1); i++) { const p = at(i), next = at(i === n - 1 ? 1 : i + 1); c.lineTo(...toward(p, at(i - 1))); c.quadraticCurveTo(...p, ...toward(p, next)); }
    if (!closed) c.lineTo(...at(n - 1));
  }
}
const line = (c: Ctx, width: number, ink: string) => { c.lineWidth = width; c.strokeStyle = ink; c.stroke(); };
const tubeWide = (_: Ctx, ch: string, cap: number) => ((span(ch) + 1.9) / 6) * cap;
const grid = (size: number, gap: number): Face => ({
  wide: (_, ch, cap) => ((span(ch) + 1 + gap) / 6.999) * cap,
  put(c, ch, x, y, cap, ink) {
    const u = cap / 6.999; c.fillStyle = ink;
    const dot = (px: number, py: number) => c.fillRect(x + (px + (1 - size) / 2) * u, y + (py - 7 + (1 - size) / 2) * u, u * size, u * size);
    for (const s of strokes(ch)) for (let i = 0; i < Math.max(1, s.length - 1); i++) { const a = s[i], b = s[i + 1] ?? a, n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1); for (let k = 0; k <= n; k++) dot(Math.round(a[0] + ((b[0] - a[0]) * k) / n), Math.round(a[1] + ((b[1] - a[1]) * k) / n)); }
  },
});
/** `high` is the height of a capital in parts of the size of the font. */
const type = (font: (px: number) => string, high: number, draw: (c: Ctx, ch: string, x: number, y: number, cap: number, w: number) => void): Face => {
  const wide = (c: Ctx, ch: string, cap: number) => { c.font = font(cap / high); return c.measureText(ch).width; };
  return { wide, put(c, ch, x, y, cap, ink) { const w = wide(c, ch, cap); c.fillStyle = c.strokeStyle = ink; draw(c, ch, x, y, cap, w); } };
};
const heavy = (px: number) => `900 ${px}px "Arial Black", Roboto, "Helvetica Neue", sans-serif`, narrow = (px: number) => `600 ${px}px "Barlow Condensed", "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
const FACES = {
  /** a single bent tube */
  tube: { wide: tubeWide, put(c, ch, x, y, cap, ink) { bend(c, ch, x, y, cap / 6); line(c, cap * 0.1, ink); } },
  /** a tube in a frame of the second colour */
  twin: { wide: (_, ch, cap) => ((span(ch) + 3.1) / 6) * cap, put(c, ch, x, y, cap, ink) { bend(c, ch, x + cap * 0.1, y, cap / 6); line(c, cap * 0.44, TWO); line(c, cap * 0.32, '#000'); line(c, cap * 0.1, ink); } },
  pixel: grid(0.86, 1),
  lamps: grid(1, 2),
  bold: type(heavy, 0.716, (c, ch, x, y) => c.fillText(ch, x, y)),
  /** the outline of heavy letters */
  edge: type(heavy, 0.716, (c, ch, x, y, cap) => { c.lineWidth = cap * 0.075; c.strokeText(ch, x, y); }),
  /** bridges only at the top and at the bottom, where a stencil needs them */
  stencil: type(heavy, 0.716, (c, ch, x, y, cap, w) => { c.fillText(ch, x, y); c.fillStyle = '#000'; if (w > cap * 0.6) for (const at of [1.02, 0.3]) c.fillRect(x + w / 2 - cap * 0.05, y - cap * at, cap * 0.1, cap * 0.33); }),
  script: type((px) => `700 ${px}px "Segoe Script", "SignPainter", "Snell Roundhand", "Dancing Script", "Brush Script MT", cursive`, 0.75, (c, ch, x, y) => c.fillText(ch, x, y)),
  small: type(narrow, 0.7, (c, ch, x, y) => c.fillText(ch, x, y)),
} satisfies Record<string, Face>;
type FaceId = keyof typeof FACES;

/** `^` before a letter: it flickers. `~`: it has gone out. `*` before the text: its letters light up one after the other. `»` is an arrow in a running light. */
function write(c: Ctx, face: Face, text: string, x: number, y: number, cap: number, ink: string, gap = 0): number {
  const slowly = text.startsWith('*'), all = [...text.replace(/[\^~*]/g, '')].length; let look = ink, n = 0, arrow = 0;
  for (let ch of text) {
    if (ch === '*') continue; if (ch === '^') { look = FLICKER; continue; } if (ch === '~') { look = BROKEN; continue; }
    if (ch === '»') { ch = '>'; look = passes((arrow++ % 4) / 4); } else if (slowly) look = joins(n / all);
    n++;
    if (ch !== ' ') face.put(c, ch, x, y, cap, look);
    x += face.wide(c, ch, cap) + gap; look = ink;
  }
  return x;
}
const length = (c: Ctx, face: Face, text: string, cap: number) => [...text.replace(/[\^~*]/g, '').replaceAll('»', '>')].reduce((s, ch) => s + face.wide(c, ch, cap), 0);

/** Drawn with a pen in a square of 24 by 24. */
const ICONS: Record<string, string> = {
  wurst: 'M2 8c0 10 11 14 18 9 3-2 1-6-2-5-5 2-10 0-10-5C8 3 2 4 2 8z M7 14l2-3 M11 17l1-4 M16 18v-4 M14 9l7-7 M17 9l5-5', beer: 'M5 8h10v13H5z M15 11h4v7h-4 M8.500 12v5 M11.500 12v5 M5 8C2 5 6 2 8 4c2-3 7-2 7 4', doener: 'M12 1v22 M5 4h14l-2 4 1 3-3 6h-6l-3-6 1-3z M7 8h10 M6.500 11.500h11 M8 14.500h8 M7 22h10',
  bear: 'M5 9a3 3 0 1 1 4-4c2-1 4-1 6 0a3 3 0 1 1 4 4c2 8-1 13-7 13S3 17 5 9z M9 11v.5 M15 11v.5 M10 17c1 1.500 3 1.500 4 0 M11 14h2v.5h-2z', stamp: 'M9 2h6v3l-1 6 6 2v4H4v-4l6-2-1-6z M4 21h16', law: 'M16 6c-1-4-8-4-8 0 0 5 9 3 9 8 0 3-5 4-6 1 M8 18c1 4 8 4 8 0 0-5-9-3-9-8 0-3 5-4 6-1',
  scooter: 'M5 17a2.500 2.500 0 1 0 .1 0z M19 17a2.500 2.500 0 1 0 .1 0z M7.500 19H16c0-4 2-6 2-6L15 2h-4', tower: 'M12 1v7 M12 8a3.200 3.200 0 1 0 .1 0z M8.900 11h6.200 M11 14.500L10 22 M13 14.500l1 7.500 M7 22h10', cup: 'M4 9h12v6c0 4-2 6-6 6s-6-2-6-6z M16 11h4v5h-4 M7 6c-1-2 1-2 0-4 M12 6c-1-2 1-2 0-4',
  brolly: 'M2 12C2 0 22 0 22 12c-2-2-5-2-7 0-1-2-5-2-6 0-2-2-5-2-7 0z M12 11v8c0 4-5 4-5 0', waves: 'M2 9c6-6 14-6 20 0 M5 13c4-4 10-4 14 0 M8.500 16.500c2-2 5-2 7 0 M12 20v.2', cone: 'M10.500 2h3L19 19H5z M2 21.500h20 M9 9h6 M7 14h10', key: 'M7 7a4.500 4.500 0 1 0 .1 0z M11.500 11.500H22v5 M18 11.500v3.500',
  chip: 'M6 6h12v12H6z M10 10h4v4h-4z M9 6V2 M15 6V2 M9 22v-4 M15 22v-4 M6 9H2 M6 15H2 M22 9h-4 M22 15h-4', bowl: 'M2 11h20c0 6-4 10-10 10S2 17 2 11z M7 8c-1-2 1-2 0-4 M12 8c-1-2 1-2 0-4 M15 10l6-8', pizza: 'M12 23L3 5c6-4 12-4 18 0z M5 9c5-2 9-2 14 0 M10 12v.2 M14 13v.2 M12 17v.2', shears: 'M6 3a3 3 0 1 0 .1 0z M6 15a3 3 0 1 0 .1 0z M8 8l14 9 M8 16L22 7',
  cross: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z', bottle: 'M10 1h4v7c3 2 3 3 3 5v10H7V13c0-2 0-3 3-5z M7 14h10 M7 19h10', eye: 'M1 12c5-9 17-9 22 0-5 9-17 9-22 0z M12 8.500a3.500 3.500 0 1 0 .1 0z', clock: 'M12 2a10 10 0 1 0 .1 0z M12 6v6l4 3', flower: 'M12 8a3 3 0 1 0 .1 0z M12 7.500c-5-8 5-8 0 0 M15.500 11c8-5 8 5 0 0 M12 14.500c5 8-5 8 0 0 M8.500 11c-8 5-8-5 0 0 M12 16v7',
  file: 'M5 2h10l4 4v16H5z M8 10h8 M8 14h8 M8 18h5', glass: 'M2 3h20L12 14z M12 14v7 M7 22h10 M8 8h8', record: 'M12 1a11 11 0 1 0 .1 0z M12 9a3 3 0 1 0 .1 0z M12 5a7 7 0 0 1 7 7', moon: 'M14 2a10 10 0 1 0 8 14A9 9 0 0 1 14 2z', fax: 'M3 10h18v11H3z M7 10V2h10v8 M7 14h5 M7 17h5 M17 14v3', arrow: 'M2 12h18 M13 4l8 8-8 8', coin: 'M12 2a10 10 0 1 0 .1 0z M16 8c-3-3-8-1-8 4s5 7 8 4 M6 10.500h6 M6 13.500h6',
};
/** What is filled up again and again: the inside of the glass, the cup, the bowl. */
const FILLS: Record<string, string> = {
  beer: 'M5 8h10v13H5z', bottle: 'M7 13c0-1 0-2 1-3h8c1 1 1 2 1 3v10H7z', cup: 'M4 9h12v6c0 4-2 6-6 6s-6-2-6-6z', glass: 'M5 6h14l-7 8z', bowl: 'M2 11h20c0 6-4 10-10 10S2 17 2 11z', coin: 'M12 2a10 10 0 1 0 .1 0z', record: 'M12 1a11 11 0 1 0 .1 0z', tower: 'M12 8a3.200 3.200 0 1 0 .1 0z',
};
function icon(c: Ctx, name: string, x: number, y: number, size: number, ink: string) {
  const path = new Path2D(ICONS[name]);
  c.save(); c.translate(x, y); c.scale(size / 24, size / 24);
  if (FILLS[name]) { const g = c.createLinearGradient(0, 22, 0, 6); g.addColorStop(0, joins(0)); g.addColorStop(1, joins(0.9)); c.fillStyle = g; c.fill(new Path2D(FILLS[name])); c.lineWidth = 4.6; c.strokeStyle = '#000'; c.stroke(path); }
  c.lineWidth = 2.1; c.strokeStyle = ink; c.stroke(path); c.restore();
}

/** What a house has at its corner: a word for the blade, its picture, and two shops that go with it: letters, name, second line. */
type Shop = [FaceId, string, string?];
const TRADES: [string, string, Shop, Shop][] = [
  ['CURRY', 'wurst', ['twin', 'CURRY 24/7'], ['bold', 'WURST-WENDE', 'JETZT 100 % KONZEPT']],
  ['SPÄTI', 'bottle', ['tube', 'SPÄTI 300^0'], ['script', 'Späti Unendlich', 'ÖFFNET SPÄTER, SCHLIESST NIE']],
  ['AMT', 'stamp', ['lamps', 'BÜRGERAMT +++ NÄCHSTER TERMIN: 14.03.2094 +++ BITTE PÜNKTLICH +++ '], ['stencil', 'AMT FÜR NEULAND', 'ANTRÄGE BITTE FAXEN']],
  ['KEBAP', 'doener', ['tube', '»» KEBAP KART^ELL'], ['bold', 'DÖNERPREISBREMSE', 'QUIETSCHT, WIRKT ABER NICHT']],
  ['BAR', 'glass', ['script', 'Zur stillen Reform'], ['edge', 'BAR ODER KARTE', 'NUR BAR. KEINE KARTE.']],
  ['BIER', 'beer', ['twin', '*STAMMTISCH 4.0'], ['script', 'Zum faulen Kompromiss', 'MEINUNG VOM FASS']],
  ['KAFFEE', 'cup', ['script', 'Kaffee & Koalition', 'GETRENNTE RECHNUNGEN'], ['tube', '*MILCHSCHAUMRAT', 'TAGT TÄGLICH']],
  ['ANTRAG', 'file', ['stencil', 'FORMULAR 27B/6', 'NUR MIT FORMULAR 27B/5'], ['pixel', 'ANTRAG AUF ANTRAG', 'DREIFACHER DURCHSCHLAG']],
  ['HOTEL', 'moon', ['tube', 'HOTEL WARTE~SCHLEIFE'], ['script', 'Hotel zur Vertagung', 'ZIMMER FREI AB NÄCHSTER WAHL']],
  ['ROLLER', 'scooter', ['edge', 'ROLLERFRIEDHOF', 'ABSTELLEN ERLAUBT, QUER AUCH'], ['lamps', 'FLUGTAXI > ABFLUG IN KÜRZE > SEIT 2019 > BITTE NEHMEN SIE DEN BUS > ']],
  ['WLAN', 'waves', ['tube', 'WLAN NUR FÜR MITGLIEDER'], ['bold', 'GLASFASER BALD!', 'SEIT 2009']],
  ['STEUER', 'coin', ['twin', 'STEUERPARA^DIES', '(GESCHLOSSEN)'], ['stencil', 'STEUERSAUNA', 'SCHWITZEN AB DEM ERSTEN EURO']],
  ['MUSEUM', 'cone', ['bold', 'SCHLAGLOCH-MUSEUM', 'EINTRITT AUF EIGENE GEFAHR'], ['pixel', 'FUNKTURM DER STILLE', 'DAUERAUSSTELLUNG FUNKLOCH']],
  ['KLUB', 'record', ['edge', 'TECHNOKRATIE', 'EINLASS NACH AKTENLAGE'], ['tube', '*KLUB DER ENTHALTUNG', 'HEUTE: EHER NICHT']],
  ['BÄR', 'bear', ['script', 'Zum müden Bären'], ['twin', 'BÄRENDIENST', 'FACHBETRIEB SEIT GESTERN']],
  ['FAX', 'fax', ['pixel', 'FAX-FACHGESCHÄFT', 'ZUKUNFT SEIT 1987'], ['stencil', 'DIGITALPAKT 9', 'WIR DRUCKEN DAS INTERNET AUS']],
  ['MIETE', 'key', ['lamps', '1 ZIMMER, KEIN BAD, KEIN ZIMMER > 1.900 KALT > 412 BEWERBER VOR IHNEN > '], ['edge', 'MIETE? GERN!', 'WOHNUNG LEIDER NICHT']],
  ['KI', 'chip', ['pixel', 'KI-SPRECHSTUNDE', 'DER NÄCHSTE HALLUZINIERT'], ['tube', 'ROBO-REFERENT', 'LIEST NICHT. NICKT.']],
  ['NUDEL', 'bowl', ['bold', 'RAMENGESETZ', 'MIT EI UND ANHANG 3'], ['tube', 'NUDELN & NOVELLEN']],
  ['PIZZA', 'pizza', ['twin', 'PIZZA PROPORZ', 'JEDER KRIEGT EIN STÜCK'], ['script', 'Pizza Paragraf']],
  ['FRISÖR', 'shears', ['edge', 'HAARSPALTEREI', 'SCHNITT NACH DIN'], ['pixel', 'SCHNITTSTELLE', 'WASCHEN, LEGEN, VERTAGEN']],
  ['HILFE', 'cross', ['tube', 'NACHTAPOTHE^KE', 'HILFT GEGEN SITZUNGEN'], ['bold', 'BERUHIGUNGSMITTEL', 'AUCH FÜR AUSSCHÜSSE']],
  ['SCHIRM', 'brolly', ['script', 'Rettungsschirme', 'NEU, GEBRAUCHT, ZU GROSS'], ['stencil', 'KRISENSTAB', 'TÄGLICH FRISCH EINBERUFEN']],
  ['PFAND', 'bottle', ['bold', 'PFANDBANK BERLIN', '8 CENT, MÜNDELSICHER'], ['pixel', 'LEERGUTBÖRSE', 'KURS HEUTE: LEER']],
  ['KIOSK', 'file', ['lamps', 'EIL: BAUSTELLE FEIERLICH ERÖFFNET +++ EIL: EILMELDUNG VERSPÄTET SICH +++ '], ['script', 'Kiosk der Meinungen', 'ZWEI ZUM PREIS VON DREI']],
  ['OPTIK', 'eye', ['edge', 'DURCHBLICK', 'BRILLEN FÜR UNTERAUSSCHÜSSE'], ['tube', 'WEITSICHT', 'REICHT BIS ZUR NÄCHSTEN WAHL']],
  ['UHREN', 'clock', ['twin', 'FÜNF VOR ZWÖLF', 'REPARATUR AUF ANTRAG'], ['pixel', 'ZEITUMSTELLUNG', 'WIRD SEIT 2018 ABGESCHAFFT']],
  ['TURM', 'tower', ['tube', 'SENDESCHLU~SS'], ['bold', 'TURMBLICK-IMBISS', 'BLICK 4,90 · TURM 7,50']],
  ['BLUMEN', 'flower', ['script', 'Blühende Behörden'], ['edge', 'BLUMEN & BUSSGELD', 'STRÄUSSE AB 35 EURO']],
  ['AKTEN', 'law', ['stencil', 'AKTENREINIGUNG', 'SCHWÄRZEN IN 24 STUNDEN'], ['tube', 'PARAGRAFENREITER', 'UNTERRICHT & VERLEIH']],
  ['LICHT', 'arrow', ['pixel', 'UMLEITUNG »»»»', 'SIE HABEN IHR ZIEL VERFEHLT'], ['twin', 'SCHILDER~WALD', 'WIR SCHILDERN ALLES']],
  ['24 H', 'cup', ['lamps', '24 STUNDEN GEÖFFNET > MO-FR 9 BIS 12 UHR > AUSSER MITTWOCH > UND FREITAG > '], ['bold', 'KANTINE KONSENS', 'EIN GERICHT, KEINE WAHL']],
  ['BROT', 'bowl', ['tube', '*KRUSTE & KRITIK'], ['bold', 'BACKSTAGE-BÄCKEREI', 'BRÖTCHEN NUR MIT TERMIN']],
  ['TAXI', 'arrow', ['tube', 'TAXI »»»»', 'RUFT ZURÜCK'], ['twin', '*WENDEKREIS', 'WIR KEHREN UM']],
  ['KINO', 'eye', ['twin', '*LICHTSPIELE', 'HEUTE: DER HAUSHALT, TEIL 9'], ['edge', 'ABSPANN', 'FÄNGT GLEICH AN']],
  ['SAUNA', 'waves', ['tube', '*DAMPFPLAUDEREI', 'AUFGUSS ALLE FÜNF MINUTEN'], ['script', 'Heiße Luft', 'FEINKOST & VERLEIH']],
  ['BUCH', 'law', ['pixel', 'KLEINGEDRUCKTES', 'ANTIQUARIAT FÜR FUSSNOTEN'], ['tube', '*ZWISCHENZEILEN']],
  ['TANZ', 'record', ['twin', '*EIERTANZ', 'KURSE FÜR ALLE EBENEN'], ['tube', 'WALZER RÜCK^WÄRTS']],
  ['LOTTO', 'coin', ['tube', '*NIETENPARADIES', 'JEDES LOS VERLIERT GERECHT'], ['bold', 'GLÜCK AUF ANTRAG', 'ZIEHUNG VERSCHOBEN']],
  ['EIS', 'glass', ['script', 'Eiszeit', 'KUGEL 3,80 · HALBE KUGEL 3,70'], ['tube', '*KALTE PROGRESSION']],
  ['LAMPE', 'moon', ['tube', '*LEUCHTENDES BEISPIEL', 'LAMPEN & LEITBILDER'], ['pixel', 'DUNKELKAMMER', 'ENERGIE SPAREN MIT STIL']],
  ['REISE', 'arrow', ['tube', '»»» WEIT WEG »»»', 'EINFACHE FAHRT, KEINE RÜCKFRAGEN'], ['script', 'Dienstreisen', 'ERGEBNISOFFEN UND MIT FRÜHSTÜCK']],
  ['MARKT', 'cup', ['tube', '*ALLES MUSS RAUS', 'AUSSER DER CHEF'], ['stencil', 'VORRATSKAMMER', 'NUDELN NUR GEGEN AUSWEIS']],
  ['IDEEN', 'chip', ['pixel', 'IDEENWERKSTATT', 'WEGEN IDEENMANGEL GESCHLOSSEN'], ['twin', '*GEISTESBLITZ', 'BLITZABLEITER IM ANGEBOT']],
  ['PARKEN', 'arrow', ['tube', 'PARKHAUS »»»', 'BESETZT SEIT 1994'], ['edge', 'LÜCKENSUCHER', 'WIR FINDEN AUCH KEINE']],
  ['SEKT', 'bottle', ['script', 'Richtfest', 'FEIERN VOR DER FERTIGSTELLUNG'], ['tube', '*PRICKELNDE BILANZ']],
  ['RUHE', 'moon', ['tube', '*NACHTRUHE', 'BITTE LEISE LEUCHTEN'], ['twin', 'SCHLAFMÜTZEN', 'AUCH FÜR GREMIEN']],
  ['RECHT', 'law', ['stencil', 'EINSPRUCHSVOLL', 'WIDERSPRÜCHE NACH MASS'], ['tube', '»»» ABLAGE P »»»', 'RUND UND GEDULDIG']],
];
/** How many trades there are. The sheet has a blade for each of them and two bands, the second names after all the first. */
export const KINDS = TRADES.length;

/** To be read from close by, beside the entrances. */
const NOTICES: [string, string, string][] = [
  ['WARTEZONE', 'Bitte ziehen Sie eine Nummer, um eine Nummer ziehen zu dürfen.', 'stamp'], ['ÖFFNUNGSZEIT', 'Montag 10:00 bis 10:15. Sonst nach Vereinbarung. Vereinbarungen nur montags.', 'clock'], ['VIDEO', 'Dieser Bereich wird gefilmt. Die Auswertung kommt per Post.', 'eye'],
  ['BAUSTELLE', 'Beginn: gestern. Ende: siehe Beginn. Wir bauen für Ihre Enkel.', 'cone'], ['PASSWORT', 'Das WLAN-Passwort erhalten Sie im Passwortamt, Zimmer 404.', 'waves'], ['ZUTRITT', 'Nur für Unbefugte mit gültigem Berechtigungsschein.', 'key'],
  ['GESUCHT', 'Fachkraft, 30 Jahre Erfahrung, höchstens 25 Jahre alt, für unbezahltes Praktikum.', 'file'], ['ZU MIETEN', 'Altbau, 9 m², Blick auf die Warteschlange. 1.900 € kalt. Sehr kalt.', 'moon'], ['FUNDBÜRO', 'Gefunden: Haushaltsloch. Abgabe nur gegen Eigentumsnachweis.', 'coin'],
  ['HINWEIS', 'Dieser Hinweis wurde geprüft, genehmigt und nicht verstanden.', 'law'],
];
/** Runs around the holograms; the order is that of the figures. */
const RINGS = ['BERLIN BRUMMT · ALLES WIRD GUT, NUR SPÄTER · BÄRENSTARK VERTAGT ·', 'SIE SIND DRAN, SOBALD SIE DRAN SIND · BITTE BLEIBEN SIE STEHEN ·', 'IHR ANLIEGEN IST UNS WICHTIG · IHR ANSPRECHPARTNER IST EINE ANSAGE ·', 'CURRYWURST IST SYSTEMRELEVANT · MIT ODER OHNE MEHRHEIT ·', 'EIL: LÖSUNG GEFUNDEN, PROBLEM GESUCHT · EIL: SITZUNG SITZT ·', 'DÖNER MIT ALLES · PREISBREMSE LEIDER OHNE SCHARF ·'];

/** The narrow letters come with the app, but only once somebody asks for them; before that they would be drawn in another font. */
export const lettersReady = (): Promise<unknown> => document.fonts.load(narrow(24));

/** Gives out room on a canvas: on the first shelf that is high enough and has some left, so large things have to come first, else on a new one below. */
export function shelves(W: number, H: number, gap: number): (w: number, h: number) => Cell & { x: number; y: number } {
  const all: { x: number; y: number; h: number }[] = []; let end = gap;
  return (w, h) => {
    let s = all.find((r) => r.h >= h && r.x + w + gap <= W);
    if (!s) { s = { x: gap, y: end, h }; all.push(s); end += h + gap; if (end > H || gap + w > W) throw new Error('Das Bild der Schilder ist zu klein.'); }
    const x = s.x, y = s.y; s.x += w + gap;
    return { x, y, w, h, u: x / W, v: 1 - (y + h) / H, du: w / W, dv: h / H };
  };
}

/** Draws everything once. `k` is the size of the canvas in parts of the largest. In a language with long words the names of the shops have to be shorter, so that all find room. */
export function drawArt(k: number, anisotropy: number): Art {
  for (let long = 8.4; ; long -= 0.8) try { return paint(k, anisotropy, long); } catch (e) { if (long < 6) throw e; }
}
function paint(k: number, anisotropy: number, long: number): Art {
  const el = document.createElement('canvas'), c = el.getContext('2d', { alpha: false })!, { w: W, h: H } = SHEET;
  el.width = W * k; el.height = H * k; c.scale(k, k); c.lineCap = c.lineJoin = 'round'; c.textBaseline = 'alphabetic';
  const room = shelves(W, H, GAP);
  const HIGH = 64;
  const bands = [2, 3].flatMap((i) => TRADES.map((t) => ({ sign: t[i] as Shop, pic: t[1] }))).map(({ sign: [id, german, more], pic }) => {
    const name = tr(german), sub = more && tr(more), face: Face = FACES[id];
    if (id === 'lamps') { // eleven lamps high, each four units of the canvas
      const u = 4, cap = u * 6.999, w = Math.round(length(c, face, name, cap) / u) * u, at = room(w, 11 * u);
      write(c, face, name, at.x + u / 2, at.y + 10 * u, cap, ONE); return { ...at, look: LOOK.lamps };
    }
    const box = id === 'bold', two = box ? ONE : TWO, over = tall(name) ? 1 : 0;
    const framed = id === 'twin' ? 0.07 : 0;
    let cap = sub ? HIGH * (0.5 - 0.06 * over - framed) : HIGH * (0.66 - 0.06 * over), low = HIGH * 0.24;
    const pad = HIGH + 14, most = HIGH * long - pad, wide = length(c, face, name, cap);
    if (wide > most) cap *= most / wide;
    const w1 = Math.min(wide, most); let w2 = sub ? length(c, FACES.small, sub, low) : 0;
    if (w2 > most) { low *= most / w2; w2 = most; }
    const w = Math.max(w1, w2), at = room(pad + w, HIGH), base = sub ? at.y + HIGH * (0.62 - framed * 0.8) : at.y + HIGH / 2 + cap * (0.5 + 0.12 * over);
    icon(c, pic, at.x + 2, at.y + 2, HIGH - 4, two);
    write(c, face, name, at.x + pad + (w - w1) / 2, base, cap, ONE);
    if (sub) write(c, FACES.small, sub, at.x + pad + (w - w2) / 2, at.y + HIGH - 1, low, two);
    return { ...at, look: box ? LOOK.box : LOOK.tube };
  });
  // short words stand letter by letter, long ones run down the wall
  const blades: Cell[] = [], plan = TRADES.map(([german], i) => {
    const word = tr(german), n = word.length, face: Face = [FACES.tube, FACES.twin, FACES.edge, FACES.pixel][i % 4], l = Math.min(330, length(c, face, word, 48));
    return { word, n, face, l, high: n > 5 ? 92 + l : 86 + n * 68 };
  }), blade = (i: number): Cell => {
    const { word, n, face, l, high } = plan[i], pic = TRADES[i][1], over = tall(word), wide = 80, at = room(wide, high);
    if (n > 5) {
      const cap = (48 * l) / length(c, face, word, 48);
      icon(c, pic, at.x + 4, at.y + 2, wide - 8, TWO); c.save(); c.translate(at.x + wide / 2 - cap / 2 - (over ? 6 : 0), at.y + wide + 12); c.rotate(Math.PI / 2); write(c, face, word, 0, 0, cap, ONE); c.restore();
      return at;
    }
    const cap = over ? 41 : 48, step = 68;
    icon(c, pic, at.x + 4, at.y + 2, wide - 8, TWO);
    [...word].forEach((ch, j) => face.put(c, ch, at.x + (wide - face.wide(c, ch, cap) + cap * 0.26) / 2, at.y + wide + 6 + j * step + (step + cap) / 2 + (over ? 8 : 3), cap, j === n - 1 && i % 5 === 3 ? FLICKER : ONE));
    return at;
  };
  // the highest first, so that all find room on the same shelves in every language
  for (const i of TRADES.map((_, k) => k).sort((p, q) => plan[q].high - plan[p].high)) blades[i] = blade(i);
  const notices = NOTICES.map(([head, text, pic]) => [tr(head), tr(text), pic]).map(([head, text, pic]) => {
    const at = room(186, 262), cap = Math.min(23, (23 * 170) / length(c, FACES.bold, head, 23));
    c.fillStyle = TWO; c.fillRect(at.x, at.y, at.w, 40); icon(c, pic, at.x + at.w / 2 - 22, at.y + 48, 44, ONE);
    write(c, FACES.bold, head, at.x + (at.w - length(c, FACES.bold, head, cap)) / 2, at.y + 20 + cap / 2, cap, '#ff0');
    // as large as the room below the picture allows
    let size = 38, lines: string[];
    do {
      c.font = narrow(--size); lines = [''];
      for (const word of text.split(' ')) { const l = lines[lines.length - 1], next = l ? `${l} ${word}` : word; if (l && c.measureText(next).width > at.w - 12) lines.push(word); else lines[lines.length - 1] = next; }
    } while (lines.length * size > 158 || lines.some((l) => c.measureText(l).width > at.w - 12));
    c.fillStyle = ONE; c.textAlign = 'center'; lines.forEach((l, i) => c.fillText(l, at.x + at.w / 2, at.y + 180 + (i + 0.8 - lines.length / 2) * size)); c.textAlign = 'left';
    return at;
  });
  // the rings take the whole width and close without a seam
  const rings = RINGS.map((r) => tr(r)).map((t, i) => {
    const face: Face = i % 2 ? FACES.pixel : FACES.bold, cap = 30, gap = (W - length(c, face, t, cap)) / t.length, { y } = room(W - 2 * GAP, 48); write(c, face, t, 0, y + 40, cap, ONE, gap);
    return { u: 0, v: 1 - (y + 48) / H, du: 1, dv: 48 / H, w: W, h: 48 };
  });
  const panel = room(420, 260), digits = room(500, 77);
  c.lineWidth = 3; c.strokeStyle = TWO; c.strokeRect(panel.x + 3, panel.y + 3, panel.w - 6, panel.h - 6);
  for (const [t, y, cap, ink] of [['SIE HABEN DIE NUMMER', 44, 24, TWO], ['AUFGERUFEN WIRD: 7', 226, 24, ONE], ['SCHALTER 1 (VON 1) MACHT PAUSE', 248, 13, TWO]] as const) write(c, FACES.small, tr(t), panel.x + (panel.w - length(c, FACES.small, tr(t), cap)) / 2, panel.y + y, cap, ink);
  for (let i = 0; i < 10; i++) FACES.small.put(c, String(i), digits.x + i * 50 + (50 - FACES.small.wide(c, String(i), 70)) / 2, digits.y + 74, 70, ONE);
  const texture = new CanvasTexture(el);
  texture.colorSpace = NoColorSpace; texture.anisotropy = anisotropy; texture.wrapS = RepeatWrapping;
  return { texture, bands, blades, notices, rings, panel, digits };
}
