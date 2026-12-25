/** Input bitmask. One integer per player and frame is all the simulation ever reads. */
export const Btn = {
  LEFT: 1, RIGHT: 2, UP: 4, DOWN: 8,
  LP: 16, HP: 32, LK: 64, HK: 128,
  BLOCK: 256, DODGE: 512, SPECIAL: 1024, GRAB: 2048, SKIP: 4096,
} as const;
export type BtnName = keyof typeof Btn;

/** Tokens describe an input in a combo route: d = crouching, j = airborne, CT = successful counter, UL = ultimate. */
export type Token = 'LP' | 'HP' | 'LK' | 'HK' | 'dLP' | 'dHP' | 'dLK' | 'dHK' | 'jP' | 'jK' | 'SP' | 'GR' | 'CT' | 'UL';

export type HitLevel = 'high' | 'mid' | 'low' | 'overhead';
export type MoveKind = 'light' | 'heavy' | 'air' | 'special' | 'grab' | 'counter' | 'throw';
export type HitFx = 'light' | 'heavy' | 'energy' | 'fire' | 'wind' | 'shock' | 'metal';

/** Axis-aligned box in metres, relative to the fighter's feet, +x = towards the opponent. */
export interface Box { x0: number; x1: number; y0: number; y1: number }

export interface HitDef {
  /** first active frame, counted from the start of the move */
  at: number;
  /** number of active frames */
  dur: number;
  box: Box;
  dmg: number;
  level: HitLevel;
  hitstun: number;
  blockstun: number;
  push: number;
  pushBlock: number;
  /** vertical launch speed; > 0 knocks the victim into the air */
  launch?: number;
  knockdown?: boolean;
  /** hit-stop frames */
  stop: number;
  fx: HitFx;
  /** only follows when an earlier blow of the same attack has met somebody, hit or blocked */
  then?: boolean;
}

export type PropId =
  | 'raute' | 'soundwave' | 'spiral' | 'hammer' | 'pretzel' | 'mug' | 'stars' | 'chart' | 'passport' | 'files' | 'salt'
  | 'crate' | 'brake' | 'zero' | 'rock' | 'trafficlight' | 'turbine' | 'heatpump' | 'coin' | 'mic' | 'wave' | 'shield' | 'speech' | 'syringe'
  | 'barrier' | 'club' | 'goldbar' | 'puck' | 'stick' | 'longtable' | 'piano' | 'spotlight';

/** How an attack looks, see effects/skills/looks.ts. */
export type LookId =
  | 'block' | 'spiral' | 'rock' | 'riposte' | 'raute' | 'koalition' | 'zap' | 'urknall' | 'phoenix' | 'luecke'
  | 'still' | 'wumms' | 'schock' | 'ampel' | 'ansage' | 'wechsel' | 'splitter' | 'lichtschlag' | 'windstoss' | 'heiz'
  | 'boe' | 'klima' | 'bier' | 'brezn' | 'freistaat' | 'watschn' | 'donner' | 'freiheit' | 'sterne' | 'markt'
  | 'kalkuel' | 'licht' | 'kurs' | 'pass' | 'wende' | 'trampolin' | 'pendel' | 'eis' | 'bremse' | 'spur'
  | 'flucht' | 'digital' | 'marsch' | 'appell' | 'lieferung' | 'drill' | 'zeiten' | 'monolog' | 'abspaltung' | 'widerspruch'
  | 'zunder' | 'bruch' | 'pointe' | 'zwischenruf' | 'akten' | 'kreuz' | 'studien' | 'welle' | 'salz' | 'labor'
  | 'scheinwerfer' | 'tanz' | 'mikro' | 'takt' | 'tisch' | 'puck' | 'gurt' | 'judo' | 'zoll' | 'abschlag'
  | 'gold' | 'deal' | 'pumpe' | 'nullnummer' | 'fluegel' | 'ampelkrise' | 'zweitstimme'
  | 'torDerEinheit' | 'bundesadler' | 'misstrauensvotum' | 'bundestagsbeben' | 'sondervermoegen' | 'koalitionsbruch' | 'neuwahlen' | 'artikelEins'
  | 'grosseBuehne' | 'erdrutsch' | 'dealtornado';

export interface ProjectileDef {
  prop: PropId;
  /** spawn frame inside the move */
  at: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity?: number;
  /** spawn above the opponent instead of in front of the attacker */
  overTarget?: boolean;
  w: number;
  h: number;
  life: number;
  hit: Omit<HitDef, 'at' | 'dur' | 'box'>;
  /** number of times it can connect */
  hits?: number;
}

export interface MoveDef {
  id: string;
  name: string;
  kind: MoveKind;
  /** animation clip id */
  anim: string;
  startup: number;
  active: number;
  recovery: number;
  hits: HitDef[];
  crouch?: boolean;
  cost?: number;
  /** forward speed (m/frame) between two frames */
  drive?: { from: number; to: number; vx: number }[];
  /**
   * Leap: vertical and forward speed applied at a frame. `onto`: frames after which the flight is above an opponent who stands near enough;
   * `off`: speeds with which the attacker bounces off whoever they have landed on.
   */
  leap?: { at: number; vy: number; vx: number; onto?: number; off?: { vy: number; vx: number } };
  invuln?: [number, number];
  armor?: [number, number];
  projectile?: ProjectileDef;
  counterWindow?: [number, number];
  counterInto?: string;
  teleport?: { at: number; behind: number };
  heal?: { at: number; hp: number };
  buff?: { at: number; stat: 'attack' | 'defense'; frames: number };
  drain?: number;
  /** a ring runs over the ground with the first hit */
  shock?: boolean;
  /**
   * Ultimate: for this many frames after the start only the one who does it moves, everybody and everything else waits, the clock too.
   * It cannot be caught by a counter and goes through armour, but it can be blocked and dodged.
   */
  flash?: number;
  /** held prop shown by the renderer while the move runs */
  prop?: PropId;
  fx?: HitFx;
  /** effect the renderer binds to the attack; the simulation never reads it */
  look?: LookId;
  /** short explanation for move list and character sheet */
  info?: string;
}

export interface ComboRoute {
  id: string;
  name: string;
  seq: Token[];
  /** replaces the default move of the last token */
  ender?: MoveDef;
}

export type StateId =
  | 'IDLE' | 'WALKING' | 'RUNNING' | 'JUMPING' | 'CROUCHING' | 'BLOCKING' | 'DODGING' | 'ATTACKING'
  | 'HITSTUN' | 'BLOCKSTUN' | 'GRABBED' | 'LAUNCHED' | 'KNOCKDOWN' | 'GETTING_UP' | 'DIZZY' | 'VICTORY' | 'DEFEAT';

export interface FighterState {
  x: number; y: number; vx: number; vy: number;
  facing: 1 | -1;
  state: StateId;
  /** frames spent in the current state */
  sf: number;
  crouch: boolean;
  /** walk or dodge direction relative to facing */
  dir: -1 | 0 | 1;
  /**
   * Side step instead of a dodge along the line: -1 away from the camera, 1 towards it. Only a picture: the fight goes on along one
   * line, whoever steps aside keeps their place on it and cannot be hit for as long as in any other dodge.
   */
  side: -1 | 0 | 1;
  move: string | null;
  mf: number;
  /** 0 nothing yet, 1 hit, 2 blocked */
  contact: 0 | 1 | 2;
  contactAt: number;
  /** bitmask of hit definitions that already connected */
  hitMask: number;
  hp: number;
  maxHp: number;
  energy: number;
  stun: number;
  heavyHit: boolean;
  chain: string;
  chainTimer: number;
  comboHits: number;
  comboDmg: number;
  juggle: number;
  buffAtk: number;
  buffDef: number;
  /** boss rule: -1 the fury is still to come, > 0 frames of it left, 0 none */
  fury: number;
  /** landing lag */
  lag: number;
  prevInput: number;
  /** frames since each button was pressed, indexed by bit */
  buf: number[];
  /** the last press of the special button came together with the block button and asks for the ultimate */
  great: boolean;
  /** frames since the last forward tap, for the double-tap run */
  tapF: number;
  dash: boolean;
}

export interface Projectile {
  id: number; owner: 0 | 1; move: string;
  x: number; y: number; vx: number; vy: number;
  life: number; age: number; hitsLeft: number; cool: number; dir: 1 | -1;
}

export type Phase = 'intro' | 'announce' | 'fight' | 'ko' | 'finish' | 'finisher' | 'over';

export type SimEvent =
  | { t: 'hit'; by: 0 | 1; move: string; x: number; y: number; fx: HitFx; dmg: number; heavy: boolean; level: HitLevel; counter?: boolean }
  | { t: 'block'; by: 0 | 1; move: string; x: number; y: number; fx: HitFx }
  | { t: 'armor'; who: 0 | 1; x: number; y: number }
  | { t: 'whiff'; who: 0 | 1; heavy: boolean; kick: boolean }
  | { t: 'move'; who: 0 | 1; id: string }
  | { t: 'special'; who: 0 | 1; id: string }
  | { t: 'ultimate'; who: 0 | 1; id: string }
  | { t: 'combo'; who: 0 | 1; name: string }
  | { t: 'parry'; who: 0 | 1 }
  | { t: 'tech' }
  | { t: 'grab'; who: 0 | 1 }
  | { t: 'jump' | 'land' | 'fall' | 'dodge' | 'getup'; who: 0 | 1 }
  | { t: 'spawn'; id: number }
  | { t: 'expire'; id: number; x: number; y: number }
  | { t: 'heal' | 'buff' | 'teleport' | 'fury' | 'shock'; who: 0 | 1 }
  | { t: 'noenergy'; who: 0 | 1 }
  | { t: 'phase'; phase: Phase; round: number }
  | { t: 'ko'; who: 0 | 1; perfect: boolean }
  | { t: 'finisher'; by: 0 | 1; index: number };

export interface MatchState {
  frame: number;
  phase: Phase;
  /** frames spent in the current phase */
  pf: number;
  round: number;
  wins: [number, number];
  timer: number;
  freeze: number;
  /** frames in which only `flashBy` moves, because an ultimate has just begun */
  flash: number;
  flashBy: 0 | 1;
  f: [FighterState, FighterState];
  proj: Projectile[];
  nextId: number;
  /** -1 undecided, 0/1 player, 2 draw */
  winner: number;
  /** who took the last round (-1 = none/draw) */
  roundWinner: number;
  finisher: { by: 0 | 1; index: number } | null;
  events: SimEvent[];
}

export interface DerivedStats {
  maxHp: number; walk: number; back: number; run: number;
  dmgOut: number; dmgIn: number; energyGain: number;
  /** damage lost per further combo hit, and the lower limit of that scaling */
  decay: number; minScale: number;
  knockdown: number; getup: number; finishers: number;
}

export interface FighterDef { id: string; moves: Record<string, MoveDef>; routes: ComboRoute[]; stats: DerivedStats }

export interface TrainingRules { infiniteEnergy: boolean; regen: boolean }

export interface MatchRules {
  roundsToWin: number;
  /** seconds per round, 0 = no limit */
  time: number;
  finishers: boolean;
  /** starting health ratio per player (survival mode) */
  startHp?: [number, number];
  startEnergy?: number;
  /** who fights as a boss: more health and one fury per round */
  boss?: [boolean, boolean];
  training?: TrainingRules;
}

export interface SimEnv { def: [FighterDef, FighterDef]; rules: MatchRules }
