// Field-by-field validation of everything a client sends. The network is
// untrusted: validateMessage returns a clean copy containing only the known
// fields of a known message type, or an error describing why it was rejected.
import { EGGS } from './catalog.js';
import { DEEDS } from './daily.js';

export const PROTOCOL = 2;

export const ARENAS = [
  'regierungsviertel',
  'bundestag',
  'kanzleramt',
  'brandenburg',
  'tvstudio',
  'presse',
];
export const DEFAULT_ARENA = 'regierungsviertel';
/** Everybody the statistics count fights for: the roster of the game and the player's own figure of the story mode. */
export const FIGHTERS = [
  'merkel', 'scholz', 'merz', 'habeck', 'soeder', 'weidel', 'baerbock', 'lindner', 'pistorius', 'wagenknecht', 'gysi', 'lauterbach', 'zelensky', 'putin', 'trump', 'storyhero',
];

export const MAX_FRAME = 108000; // 30 minutes at 60 fps
export const MAX_MASKS = 12;
export const MAX_MASK = 8191; // 13 input bits: 12 buttons + SKIP (4096) for intro/finisher skip
export const MAX_PAYLOAD_BYTES = 1024;

const FIGHTER_RE = /^[\w-]{1,24}$/;
// Same "word" pattern the client uses for the build string
// (src/game/net/protocol.ts in the game repo).
const BUILD_RE = /^[\w.-]{1,24}$/;
// Room-code alphabet: no 0/O, 1/I/L, so codes survive being read aloud.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isBool = (v) => typeof v === 'boolean';

/**
 * Trims, strips markup characters (<>&) and control characters, caps the
 * length at 20, and falls back to "Spieler" when nothing is left.
 * Returns null when the value is not a string at all.
 */
export function sanitizeName(value) {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/[<>&\u0000-\u001f\u007f]/g, '').trim().slice(0, 20).trim();
  return cleaned.length > 0 ? cleaned : 'Spieler';
}

/** What nobody has to read over a stranger's head. shortcut: a short list that can be got round, to be replaced by reporting and blocking once people can talk to each other. */
const RUDE = /hitler|himmler|goebbels|siegheil|nsdap|holocaust|auschwitz|gaskammer|judensau|nigger|neger|kanake|faggot|schwuchtel|hurensohn|hurens|fotze|wichser|vergewaltig/;
/** As somebody reads it who does not look closely. */
const plain = (text) => text.normalize('NFKD').toLowerCase().replace(/[013457@$!]/g, (c) => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' })[c]);
/** A name that everybody in the city can read. */
export function publicName(value) {
  const name = sanitizeName(value);
  if (name === null) return null;
  const read = plain(name);
  return RUDE.test(read.replace(/[^a-z]/g, '')) || /(^|[^a-z])nazi/.test(read) || /1488|https?:|www\./i.test(name) ? 'Spieler' : name;
}

const LINK = /https?:|:\/\/|www\.|\b[\p{L}\d-]+\.(?:de|com|net|org|io|gg|me|ru|tv|info|app|link|xyz|eu|shop|to|ly|at|ch|dev|co|uk|pl|online|site|club)(?![\p{L}\d])|\bdiscord|\btelegram|\bwhatsapp|\S@\S+\.\S/iu;
/**
 * A longer text that everybody can read, or null when it is none, too long, has a link in it or something nobody has to read. Every word is looked at
 * by itself, since "eine Gerade" is harmless; letters that somebody has spread out are put together. Latin letters only, as in the names.
 */
export function publicText(value, most) {
  if (typeof value !== 'string' || value.length > most * 4) return null;
  const text = value.normalize('NFKC').replace(/\r/g, '').replace(/[^\P{C}\n]/gu, '').replace(/[<>]/g, '').replace(/\p{M}+/gu, '').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length > most || LINK.test(text.replace(/[\u3002\u2024\u00b7]/g, '.')) || /(?!\p{Script=Latin})\p{L}/u.test(text)) return null;
  const words = plain(text).replace(/\p{M}/gu, '').split(/\s+/).map((w) => w.replace(/[^a-z]/g, '')).filter(Boolean), spread = words.map((w) => (w.length < 3 ? w : ` ${w} `)).join('');
  return words.some((w) => RUDE.test(w) || w.startsWith('nazi')) || spread.split(' ').some((w) => RUDE.test(w)) || /1488/.test(text) ? null : text;
}

/** "ab-cd 23" -> "ABCD23". Returns null for non-strings. */
export function normalizeCode(value) {
  if (typeof value !== 'string') return null;
  return value.replace(/[\s-]/g, '').toUpperCase();
}

export function isValidCode(code) {
  return typeof code === 'string' && CODE_RE.test(code);
}

/** A car out of the traffic: 10 and more is its kind; then its number and the run of the traffic, instead of a place. */
const isCar = (take) => isInt(take[0], 10, 19) && isInt(take[1], 0, 999) && isInt(take[2], -1, 9);
/** Boats, trams and what flies high: their kind, and their number in the timetable of the game, where the three trams come first. */
const isHull = (take) => take.length === 2 && isInt(take[0], 0, 5) && (take[0] === 2 ? isInt(take[1], 0, 2) : take[0] < 2 ? isInt(take[1], 3, 63) : take[0] === 5 ? take[1] === 0 : isInt(take[1], 0, 1999));
/** What flies high over the city, by its kind (3 a hover car, 4 a drone, 5 the airship): metres a second, and how high it gets at most, with some air above the numbers of the game (play/soar.ts, play/drive.ts). */
export const SKIES = { 3: { speed: 52, high: 180 }, 4: { speed: 27, high: 130 }, 5: { speed: 26, high: 345 } };
/** How many somebody can take along: one behind whoever rides the motorcycle (3) or the hover bike (6), one beside the driver of every car but the racer and of the hover car, and in boats (0, 1), trams (2) and the airship (5) as many as BERTHS and LOUNGE in src/world/play/cabin.ts. */
export const seatsOf = (ride = 0) => (ride < 10 ? Number(ride === 3 || ride === 6) : (ride - 10) % 20 < 10 ? Number((ride - 10) % 20 !== 2) : { 0: 2, 1: 2, 2: 14, 3: 1, 5: 16 }[looseOf(ride)?.[0]] ?? 0);
/** Kind and number of what has a number of its own, out of the number of a ride; null for everything else. */
export const looseOf = (ride) => (ride >= 20 && (ride - 10) % 20 >= 10 ? [(ride - 10) % 20 - 10, Math.floor((ride - 10) / 20)] : null);
const fliesRight = (a) => { const s = SKIES[looseOf(a[6] ?? 0)?.[0]]; return !s || (a[1] <= s.high && a[4] <= s.speed); };
/** Where somebody in the city is: x, y, z, heading, speed, on the ground, and what they ride, if anything: below 10 from the kerb, else 10 + kind + 20 for each car before it; kinds 10 to 15 are boats, trams and what flies high, with their number there. */
const isPlace = (a) => Array.isArray(a) && (a.length === 6 || (a.length === 7 && isInt(a[6], 0, 20_009) && (a[6] < 10 || (a[6] - 10) % 20 < 10 || isHull(looseOf(a[6]) ?? []))) && fliesRight(a)) && a.every(Number.isFinite)
  && a.slice(0, 3).every((v) => Math.abs(v) <= 5000) && Math.abs(a[3]) <= 7 && a[4] >= 0 && a[4] <= 200 && (a[5] === 0 || a[5] === 1);
export const MAX_LOOK = 400;
/** Up to 44 people of 20 letters each, see people/share.ts of the game. The server only passes them on. */
const PEOPLE_RE = /^(?:[A-Za-z0-9+/]{20}){1,44}$/;
const LIFE_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const WORD_RE = /^[\w-]{0,24}$/;
const isWord = (v) => typeof v === 'string' && WORD_RE.test(v);
const isList = (v, n, most) => Array.isArray(v) && v.length === n && v.every((e) => typeof e === 'number' && Number.isFinite(e) && Math.abs(e) <= most);
const isScene = (v) => v === null || (Array.isArray(v) && v.length === 2 && isWord(v[0]) && isList([v[1]], 1, 9999));
const isTwo = (v, is) => Array.isArray(v) && v.length === 2 && v.every(is);
const isCoordinate = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 5000;

const bad = (message) => ({ ok: false, code: 'bad-message', message });
const ok = (msg) => ({ ok: true, msg });

// Shared by create/join. Returns { fields } or { error }.
function validatePlayerFields(m) {
  if (m.protocol !== PROTOCOL) {
    return {
      error: {
        ok: false,
        code: 'version',
        message: `Unsupported protocol version; server speaks ${PROTOCOL}.`,
      },
    };
  }
  const name = sanitizeName(m.name);
  if (name === null) return { error: bad('name must be a string') };
  if (typeof m.fighter !== 'string' || !FIGHTER_RE.test(m.fighter)) {
    return { error: bad('fighter must match ^[\\w-]{1,24}$') };
  }
  if (!isInt(m.outfit, 0, 7)) return { error: bad('outfit must be an integer 0..7') };
  if (typeof m.build !== 'string' || !BUILD_RE.test(m.build)) {
    return { error: bad('build must be a word of at most 24 characters') };
  }
  return { fields: { name, fighter: m.fighter, outfit: m.outfit, build: m.build, protocol: m.protocol } };
}

/**
 * Validates one already-parsed JSON value.
 * Returns { ok: true, msg } with a clean copy, or
 * { ok: false, code, message } where code is one of the protocol error codes.
 */
export function validateMessage(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return bad('message must be a JSON object');
  }
  const m = value;
  switch (m.t) {
    case 'create': {
      const { fields, error } = validatePlayerFields(m);
      return error ?? ok({ t: 'create', ...fields });
    }
    case 'join': {
      const { fields, error } = validatePlayerFields(m);
      if (error) return error;
      const code = normalizeCode(m.code);
      if (code === null || code.length > 32) return bad('code must be a string');
      // A malformed code is reported as room-not-found by the caller: from the
      // player's side, a mistyped code and an unknown code are the same thing.
      return ok({ t: 'join', code, ...fields });
    }
    case 'pick': {
      if (typeof m.fighter !== 'string' || !FIGHTER_RE.test(m.fighter)) {
        return bad('fighter must match ^[\\w-]{1,24}$');
      }
      if (!isInt(m.outfit, 0, 7)) return bad('outfit must be an integer 0..7');
      return ok({ t: 'pick', fighter: m.fighter, outfit: m.outfit });
    }
    case 'arena': {
      if (typeof m.arena !== 'string' || !ARENAS.includes(m.arena)) {
        return bad(`arena must be one of: ${ARENAS.join(', ')}`);
      }
      return ok({ t: 'arena', arena: m.arena });
    }
    case 'ready': {
      if (!isBool(m.ready)) return bad('ready must be a boolean');
      return ok({ t: 'ready', ready: m.ready });
    }
    case 'input': {
      if (!isInt(m.from, 0, MAX_FRAME)) return bad(`from must be an integer 0..${MAX_FRAME}`);
      if (!isInt(m.ack, -1, MAX_FRAME)) return bad(`ack must be an integer -1..${MAX_FRAME}`);
      if (!Array.isArray(m.masks) || m.masks.length < 1 || m.masks.length > MAX_MASKS) {
        return bad(`masks must be an array of 1..${MAX_MASKS} integers`);
      }
      if (!m.masks.every((v) => isInt(v, 0, MAX_MASK))) {
        return bad(`each mask must be an integer 0..${MAX_MASK}`);
      }
      return ok({ t: 'input', from: m.from, masks: [...m.masks], ack: m.ack });
    }
    case 'check': {
      if (!isInt(m.frame, 0, MAX_FRAME)) return bad(`frame must be an integer 0..${MAX_FRAME}`);
      if (!isInt(m.hash, 0, 0xffffffff)) return bad('hash must be a uint32');
      return ok({ t: 'check', frame: m.frame, hash: m.hash });
    }
    case 'rematch': {
      if (!isBool(m.accept)) return bad('accept must be a boolean');
      return ok({ t: 'rematch', accept: m.accept });
    }
    case 'city': {
      if (m.protocol !== PROTOCOL) return { ok: false, code: 'version', message: `Unsupported protocol version; server speaks ${PROTOCOL}.` };
      const name = publicName(m.name);
      if (name === null) return bad('name must be a string');
      // how somebody looks is only passed on; every client checks it before it uses it
      if (typeof m.look !== 'string' || m.look.length > MAX_LOOK) return bad(`look must be a string of at most ${MAX_LOOK} characters`);
      // versions before 0.9.2 do not say what they calculate with: they can walk with the others, but not fight them
      if (m.build !== undefined && (typeof m.build !== 'string' || !BUILD_RE.test(m.build))) return bad('build must be a word of at most 24 characters');
      // since 0.18.0: which part of the city somebody was in before, or whom they want to be with
      if (m.shard !== undefined && (typeof m.shard !== 'string' || !/^B\d{1,3}$/.test(m.shard))) return bad('shard must be the name of a part of the city');
      if (m.friend !== undefined && (typeof m.friend !== 'string' || m.friend.length > 40)) return bad('friend must be a nickname');
      return ok({ t: 'city', name, look: m.look, build: m.build ?? null, ...(m.shard !== undefined && { shard: m.shard }), ...(m.friend !== undefined && { friend: m.friend }) });
    }
    case 'duel': {
      if (!isInt(m.to, 1, Number.MAX_SAFE_INTEGER)) return bad('to must be the number of somebody in the city');
      if (!['ask', 'yes', 'no'].includes(m.say)) return bad('say must be ask, yes or no');
      if (m.say === 'no') return ok({ t: 'duel', to: m.to, say: 'no' });
      if (typeof m.look !== 'string' || m.look.length > MAX_LOOK) return bad(`look must be a string of at most ${MAX_LOOK} characters`);
      return ok({ t: 'duel', to: m.to, say: m.say, look: m.look });
    }
    case 'me':
      return m.token === null || (typeof m.token === 'string' && /^[\w-]{20,100}$/.test(m.token)) ? ok({ t: 'me', token: m.token }) : bad('token must be that of a profile, or null');
    case 'quit':
      return ok({ t: 'quit' });
    case 'life':
      return isCoordinate(m.x) && isCoordinate(m.z) && typeof m.all === 'string' && m.all.length <= 900 && LIFE_RE.test(m.all) ? ok({ t: 'life', x: m.x, z: m.z, all: m.all }) : bad('life must be x, z and creatures');
    case 'act':
      return m.act === null || (Array.isArray(m.act) && isWord(m.act[0]) && [3, 7].includes(m.act.length) && isList(m.act.slice(1), m.act.length - 1, 9999)) ? ok({ t: 'act', act: m.act }) : bad('act must be null or [clip, frame, runs, timing?]');
    case 'bout': {
      const { at, f, m: moves, s, foe, who } = m;
      if (at === null) return ok({ t: 'bout', at });
      return isList(at, 5, 5000) && isTwo(f, (r) => isList(r, 16, 9999)) && isTwo(moves, isWord) && isTwo(s, isScene) && (foe === undefined || (typeof foe === 'string' && foe.length <= 400)) && (who === undefined || isInt(who, 1, 1e9))
        ? ok({ t: 'bout', at, f, m: moves, s, ...(foe !== undefined && { foe }), ...(who !== undefined && { who }) }) : bad('bout must be at, f, m, s, foe? and who?');
    }
    case 'kerb': {
      const { take, leave } = m;
      if (Array.isArray(take)) return take.length === 3 && Number.isInteger(take[0]) && ([1, 2, 3, 6].includes(take[0]) || isCar(take)) && isCoordinate(take[1]) && isCoordinate(take[2]) ? ok({ t: 'kerb', take }) : bad('take must be kind, x and z');
      return leave === null || (Array.isArray(leave) && leave.length === 4 && leave.every(isCoordinate)) ? ok({ t: 'kerb', leave }) : bad('leave must be x, y, z and turn');
    }
    case 'egg':
      return typeof m.id === 'string' && Object.hasOwn(EGGS, m.id) ? ok({ t: 'egg', id: m.id }) : bad('id must be one of the odd things in the street');
    // since 0.19.0: the piggy bank of show `n` was touched, or its file number `file` was caught, or the door with that number taken
    case 'fest':
      return isInt(m.n, 0, 1e9) && (m.file === undefined || isInt(m.file, 0, 999)) ? ok({ t: 'fest', n: m.n, ...(m.file !== undefined && { file: m.file }) }) : bad('n must be the number of the show, file that of the file');
    // since 0.21.0: the player has done something that counts as a vote for the district they are in, and `what` it was for the news of the next day
    case 'tally': return m.what === undefined || DEEDS.includes(m.what) ? ok({ t: 'tally', ...(m.what !== undefined && { what: m.what }) }) : bad('what must be one of the deeds that are counted');
    // since 0.18.0: a boat or a tram
    case 'hull': {
      const { take, leave } = m;
      if (Array.isArray(take)) return isHull(take) ? ok({ t: 'hull', take }) : bad('take must be kind and number');
      return leave === null || (Array.isArray(leave) && leave.length === 4 && leave.every(isCoordinate)) ? ok({ t: 'hull', leave }) : bad('leave must be x, y, z and turn');
    }
    // since 0.18.0: rides along in the car of somebody else, by their public number, or no longer
    case 'with':
      return m.of === null || isInt(m.of, 1, 1e9) ? ok({ t: 'with', of: m.of }) : bad('of must be the number of somebody or null');
    case 'crowd':
      return isCoordinate(m.x) && isCoordinate(m.z) && typeof m.all === 'string' && PEOPLE_RE.test(m.all) ? ok({ t: 'crowd', x: m.x, z: m.z, all: m.all }) : bad('crowd must be x, z and people');
    case 'at':
      return isPlace(m.at) ? ok({ t: 'at', at: [...m.at] }) : bad('at must be [x, y, z, heading, speed, grounded, ride?]');
    case 'leave':
      return ok({ t: 'leave' });
    case 'ping': {
      if (typeof m.at !== 'number' || !Number.isFinite(m.at)) {
        return bad('at must be a finite number');
      }
      return ok({ t: 'ping', at: m.at });
    }
    default:
      return bad('unknown message type');
  }
}

/**
 * Origin check for the WebSocket upgrade.
 * allowedOrigins: array of exact origins, or null/empty to allow everything
 * (development default). A missing Origin (non-browser client) is only
 * allowed when an allowlist is set if allowNoOrigin is true.
 */
export function isOriginAllowed(origin, allowedOrigins, allowNoOrigin = false) {
  if (!allowedOrigins || allowedOrigins.length === 0) return true;
  if (!origin) return allowNoOrigin === true;
  return allowedOrigins.includes(origin);
}

export function parseAllowedOrigins(envValue) {
  if (!envValue) return null;
  const list = envValue.split(',').map((s) => s.trim()).filter(Boolean);
  return list.length > 0 ? list : null;
}

/**
 * Simple token bucket. Capacity equals the per-second rate, so a client may
 * burst up to one second's worth of messages but not sustain more.
 */
export class RateLimiter {
  constructor(perSecond, now = Date.now()) {
    this.capacity = perSecond;
    this.refillPerMs = perSecond / 1000;
    this.tokens = perSecond;
    this.lastRefill = now;
  }

  tryConsume(now = Date.now()) {
    const elapsed = Math.max(0, now - this.lastRefill);
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerMs);
    this.lastRefill = now;
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }
}
