import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROTOCOL,
  RateLimiter,
  isOriginAllowed,
  isValidCode,
  normalizeCode,
  parseAllowedOrigins,
  sanitizeName,
  validateMessage,
} from '../src/validate.js';

const create = (overrides = {}) => ({
  t: 'create',
  name: 'Vyga',
  fighter: 'merz',
  outfit: 1,
  build: '0.5.4',
  protocol: PROTOCOL,
  ...overrides,
});

describe('sanitizeName', () => {
  it('trims and keeps a normal name', () => {
    assert.equal(sanitizeName('  Vyga  '), 'Vyga');
  });

  it('strips markup and control characters', () => {
    assert.equal(sanitizeName('<b>&Vyga</b>'), 'bVyga/b');
  });

  it('defaults to Spieler when empty after sanitizing', () => {
    assert.equal(sanitizeName(''), 'Spieler');
    assert.equal(sanitizeName('   '), 'Spieler');
    assert.equal(sanitizeName('<>&'), 'Spieler');
  });

  it('caps the length at 20 characters', () => {
    assert.equal(sanitizeName('x'.repeat(30)).length, 20);
  });

  it('returns null for non-strings', () => {
    assert.equal(sanitizeName(42), null);
    assert.equal(sanitizeName(undefined), null);
    assert.equal(sanitizeName(null), null);
  });
});

describe('room codes', () => {
  it('normalizes case, spaces and dashes', () => {
    assert.equal(normalizeCode('ab-cd 23'), 'ABCD23');
    assert.equal(normalizeCode(' AB CD23 '), 'ABCD23');
    assert.equal(normalizeCode(123456), null);
  });

  it('accepts only the unambiguous alphabet at length 6', () => {
    assert.equal(isValidCode('ABCD23'), true);
    assert.equal(isValidCode('ABCDE'), false); // too short
    assert.equal(isValidCode('ABCD234'), false); // too long
    assert.equal(isValidCode('ABCO23'), false); // O is not in the alphabet
    assert.equal(isValidCode('ABC023'), false); // 0 is not in the alphabet
    assert.equal(isValidCode('abcd23'), false); // must be normalized first
  });
});

describe('validateMessage create/join', () => {
  it('accepts a valid create and returns a clean copy', () => {
    const r = validateMessage(create({ extra: 'dropped' }));
    assert.equal(r.ok, true);
    assert.deepEqual(r.msg, {
      t: 'create', name: 'Vyga', fighter: 'merz', outfit: 1, build: '0.5.4', protocol: 2,
    });
  });

  it('rejects a wrong protocol with code version', () => {
    for (const protocol of [1, 3, '2', undefined]) {
      const r = validateMessage(create({ protocol }));
      assert.equal(r.ok, false);
      assert.equal(r.code, 'version');
    }
  });

  it('rejects bad fighter, outfit, build and non-string name', () => {
    for (const overrides of [
      { fighter: '' },
      { fighter: 'x'.repeat(25) },
      { fighter: 'bad name!' },
      { outfit: -1 },
      { outfit: 8 },
      { outfit: 1.5 },
      { build: '' },
      { build: 'x'.repeat(25) },
      { build: 'has space' },
      { name: 42 },
    ]) {
      const r = validateMessage(create(overrides));
      assert.equal(r.ok, false, JSON.stringify(overrides));
      assert.equal(r.code, 'bad-message');
    }
  });

  it('defaults an empty name instead of rejecting it', () => {
    const r = validateMessage(create({ name: '  ' }));
    assert.equal(r.ok, true);
    assert.equal(r.msg.name, 'Spieler');
  });

  it('normalizes the join code', () => {
    const r = validateMessage({ ...create(), t: 'join', code: 'ab-cd 23' });
    assert.equal(r.ok, true);
    assert.equal(r.msg.code, 'ABCD23');
  });

  it('rejects a non-string join code as bad-message', () => {
    const r = validateMessage({ ...create(), t: 'join', code: 123456 });
    assert.equal(r.ok, false);
    assert.equal(r.code, 'bad-message');
  });
});

describe('validateMessage lobby/fight messages', () => {
  it('validates pick and arena', () => {
    assert.equal(validateMessage({ t: 'pick', fighter: 'weidel', outfit: 7 }).ok, true);
    assert.equal(validateMessage({ t: 'pick', fighter: 'weidel', outfit: 8 }).ok, false);
    assert.equal(validateMessage({ t: 'arena', arena: 'bundestag' }).ok, true);
    assert.equal(validateMessage({ t: 'arena', arena: 'moon' }).ok, false);
    assert.equal(validateMessage({ t: 'arena', arena: 3 }).ok, false);
  });

  it('requires real booleans for ready and rematch', () => {
    assert.equal(validateMessage({ t: 'ready', ready: true }).ok, true);
    assert.equal(validateMessage({ t: 'ready', ready: 'yes' }).ok, false);
    assert.equal(validateMessage({ t: 'rematch', accept: false }).ok, true);
    assert.equal(validateMessage({ t: 'rematch', accept: 1 }).ok, false);
  });

  it('validates input bounds', () => {
    // 4112 = LP|SKIP (intro skip), 8191 = all 13 bits; 8192 is out of range.
    const good = { t: 'input', from: 0, masks: [0, 4112, 8191], ack: -1 };
    assert.equal(validateMessage(good).ok, true);
    assert.equal(validateMessage({ ...good, from: 108000, ack: 108000 }).ok, true);
    for (const badInput of [
      { ...good, from: -1 },
      { ...good, from: 108001 },
      { ...good, ack: -2 },
      { ...good, masks: [] },
      { ...good, masks: Array(13).fill(0) },
      { ...good, masks: [8192] },
      { ...good, masks: [-1] },
      { ...good, masks: [1.5] },
      { ...good, masks: 'x' },
    ]) {
      assert.equal(validateMessage(badInput).ok, false, JSON.stringify(badInput));
    }
  });

  it('validates check bounds', () => {
    assert.equal(validateMessage({ t: 'check', frame: 108000, hash: 0xffffffff }).ok, true);
    assert.equal(validateMessage({ t: 'check', frame: 0, hash: 0 }).ok, true);
    assert.equal(validateMessage({ t: 'check', frame: -1, hash: 0 }).ok, false);
    assert.equal(validateMessage({ t: 'check', frame: 0, hash: 0x100000000 }).ok, false);
    assert.equal(validateMessage({ t: 'check', frame: 0, hash: -1 }).ok, false);
  });

  it('validates leave and ping', () => {
    assert.deepEqual(validateMessage({ t: 'leave' }).msg, { t: 'leave' });
    assert.deepEqual(validateMessage({ t: 'ping', at: 123.5 }).msg, { t: 'ping', at: 123.5 });
    assert.equal(validateMessage({ t: 'ping', at: 'now' }).ok, false);
    assert.equal(validateMessage({ t: 'ping', at: Number.NaN }).ok, false);
    assert.equal(validateMessage({ t: 'ping' }).ok, false);
  });

  it('rejects unknown types and non-objects as bad-message', () => {
    for (const value of [{ t: 'nope' }, {}, null, 42, 'create', [1, 2], undefined]) {
      const r = validateMessage(value);
      assert.equal(r.ok, false);
      assert.equal(r.code, 'bad-message');
    }
  });
});

describe('origin check', () => {
  it('allows everything when no allowlist is configured', () => {
    assert.equal(isOriginAllowed('https://evil.example', null), true);
    assert.equal(isOriginAllowed(undefined, null), true);
    assert.equal(parseAllowedOrigins(undefined), null);
    assert.equal(parseAllowedOrigins(''), null);
  });

  it('matches exact origins only', () => {
    const allowed = parseAllowedOrigins('https://pk.pixelmine.online, https://example.com');
    assert.deepEqual(allowed, ['https://pk.pixelmine.online', 'https://example.com']);
    assert.equal(isOriginAllowed('https://pk.pixelmine.online', allowed), true);
    assert.equal(isOriginAllowed('https://evil.example', allowed), false);
    assert.equal(isOriginAllowed('http://pk.pixelmine.online', allowed), false);
  });

  it('rejects a missing origin unless explicitly allowed', () => {
    const allowed = ['https://pk.pixelmine.online'];
    assert.equal(isOriginAllowed(undefined, allowed, false), false);
    assert.equal(isOriginAllowed(undefined, allowed, true), true);
  });
});

describe('RateLimiter', () => {
  it('allows a burst up to capacity, then refuses', () => {
    const limiter = new RateLimiter(3, 1000);
    assert.equal(limiter.tryConsume(1000), true);
    assert.equal(limiter.tryConsume(1000), true);
    assert.equal(limiter.tryConsume(1000), true);
    assert.equal(limiter.tryConsume(1000), false);
  });

  it('refills over time, capped at capacity', () => {
    const limiter = new RateLimiter(10, 0);
    for (let i = 0; i < 10; i += 1) assert.equal(limiter.tryConsume(0), true);
    assert.equal(limiter.tryConsume(0), false);
    // Half a second later: 5 tokens back.
    for (let i = 0; i < 5; i += 1) assert.equal(limiter.tryConsume(500), true);
    assert.equal(limiter.tryConsume(500), false);
    // Long idle does not stockpile beyond capacity.
    for (let i = 0; i < 10; i += 1) assert.equal(limiter.tryConsume(60_000), true);
    assert.equal(limiter.tryConsume(60_000), false);
  });
});
