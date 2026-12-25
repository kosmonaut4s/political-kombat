/**
 * The sixteen skills and ultimates of the supplied effect lab (version 5): ids, names, colours, timing and weight as delivered.
 * What they look like is painted in classics.ts, bund.ts and plenum.ts.
 */
export interface WorldMove {
  title: string;
  color: string;
  /** seconds of preparation, contact and fading away */
  start: number; contact: number; end: number;
  /** milliseconds the picture stands still at the contact, and how far the camera is thrown (metres) */
  stop: number; shake: number;
  note: string;
  ultimate: boolean;
}

export const WORLD_MOVES = {
  kanzlerblock: { title: 'Kanzlerblock', color: '#70ceff', start: 0.68, contact: 0.37, end: 0.53, stop: 42, shake: 0.019, ultimate: false, note: 'Ein Schild aus blauen Waben steht vor den Händen und wirft den Schlag als Druckwelle zurück.' },
  gruenerWirbel: { title: 'Grüner Wirbel', color: '#4defa0', start: 0.88, contact: 0.43, end: 0.64, stop: 64, shake: 0.042, ultimate: false, note: 'Der Wirbel wickelt sich um den Körper, löst sich und dreht den Gegner mit.' },
  schwarzfelsSchlag: { title: 'Schwarzfels-Schlag', color: '#ff7137', start: 0.72, contact: 0.41, end: 0.73, stop: 88, shake: 0.083, ultimate: false, note: 'Gestein sammelt sich an der Faust. Beim Treffer bricht der Boden auf.' },
  kanzlerKonter: { title: 'Kanzler-Konter', color: '#ffc454', start: 0.94, contact: 0.53, end: 0.92, stop: 116, shake: 0.108, ultimate: false, note: 'Ruhe bewahren, Schlag fangen, zurückgeben: Eine goldene Welle läuft durch die Arena.' },
  aktenlawine: { title: 'Aktenlawine', color: '#92dfff', start: 1.05, contact: 0.54, end: 0.85, stop: 55, shake: 0.034, ultimate: false, note: 'Vom Schreibtisch in die Arena: Ein Wirbel aus Eilanträgen platzt in einen Papierregen.' },
  schuldenbremse: { title: 'Schuldenbremse', color: '#ff7564', start: 0.82, contact: 0.48, end: 0.69, stop: 94, shake: 0.062, ultimate: false, note: 'Die Euro-Scheibe rastet ein. Zwei rote Bremsbacken fangen den Schlag ab.' },
  ampelkrise: { title: 'Ampelkrise', color: '#abf87c', start: 1.12, contact: 0.57, end: 0.74, stop: 62, shake: 0.048, ultimate: false, note: 'Rot, Gelb, Grün – drei Signale bündeln sich zu einem verzweigten Blitz.' },
  zweitstimme: { title: 'Zweitstimme', color: '#c0acff', start: 0.84, contact: 0.64, end: 0.68, stop: 74, shake: 0.055, ultimate: false, note: 'Ein Wahlzettel klappt auf. Zwei Lichtschläge setzen das Kreuz und lösen eine zweite Welle aus.' },
  torDerEinheit: { title: 'Tor der Einheit', color: '#ffcc73', start: 1.4, contact: 0.94, end: 1.28, stop: 125, shake: 0.105, ultimate: true, note: 'Sechs Säulen steigen auf. Das Tor entlädt sich in einer schwarz-rot-goldenen Bodenwelle.' },
  bundesadler: { title: 'Bundesadler', color: '#ff9569', start: 1.32, contact: 0.89, end: 1.13, stop: 109, shake: 0.096, ultimate: true, note: 'Ein Adler aus Licht entfaltet seine Schwingen und schleudert goldene Federn in die Arena.' },
  misstrauensvotum: { title: 'Misstrauensvotum', color: '#ff6469', start: 1.36, contact: 1.05, end: 1.03, stop: 90, shake: 0.075, ultimate: true, note: 'Die Anzeigetafel kippt ins Rote. Nein-Stimmen schlagen als glühende Meteore ein.' },
  bundestagsbeben: { title: 'Bundestagsbeben', color: '#84b1ff', start: 1.11, contact: 1.14, end: 1.03, stop: 125, shake: 0.14, ultimate: true, note: 'Ein Schlag reißt den Boden auf. Zwei Sitzreihen im Bundestagsblau heben aus dem Plenum ab.' },
  sondervermoegen: { title: 'Sondervermögen', color: '#f6cf68', start: 1.29, contact: 1.11, end: 1.18, stop: 73, shake: 0.048, ultimate: true, note: 'Goldmünzen und Milliarden-Scheine bilden einen Tornado und fliegen beim Treffer auseinander.' },
  koalitionsbruch: { title: 'Koalitionsbruch', color: '#75efb4', start: 1.28, contact: 1.04, end: 1.16, stop: 107, shake: 0.11, ultimate: true, note: 'Drei Energiesäulen prallen aufeinander. Rot, Gelb und Grün zerbrechen in leuchtende Splitter.' },
  neuwahlen: { title: 'Neuwahlen', color: '#75d8ff', start: 1.43, contact: 1.21, end: 1.16, stop: 84, shake: 0.056, ultimate: true, note: 'Die Wahlurne öffnet sich und zieht Stimmzettel in einen blauen Energietrichter.' },
  artikelEins: { title: 'Artikel 1', color: '#ffdf9c', start: 1.46, contact: 1.08, end: 1.3, stop: 72, shake: 0.027, ultimate: true, note: 'Das Grundgesetz schlägt auf. Eine goldene Schutzkuppel fängt den Angriff ab und wirft Lichtwellen zurück.' },
} as const satisfies Record<string, WorldMove>;

export type WorldMoveId = keyof typeof WORLD_MOVES;
export const WORLD_IDS = Object.keys(WORLD_MOVES) as WorldMoveId[];

/** Other prints and colours for figures who are not from the Bundestag. */
export type WorldStyle = 'deal' | 'landslide' | 'stage';

/** How an attack uses one of the sixteen. */
export interface WorldEffect {
  id: WorldMoveId;
  size?: number;
  style?: WorldStyle;
  /** it gathers at what strikes, for example the head of a hammer, instead of at the fist */
  tip?: boolean;
  /** metres it hangs above a projectile that slides over the ground */
  lift?: number;
  /** metres above the head at which it gathers, for things that would hide whoever holds them */
  over?: number;
}

/** Quality levels of the lab: share of the small parts and number of large layers. */
export const WORLD_QUALITY = { high: { density: 1, layers: 4 }, medium: { density: 0.61, layers: 3 }, low: { density: 0.3, layers: 2 } } as const;
export type WorldQuality = keyof typeof WORLD_QUALITY;
