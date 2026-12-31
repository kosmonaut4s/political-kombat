// The ways in to credits, shop, market, missions, events, reports and hiding, see docs/ECONOMY_API.md.
// Between reading the body and the answer nothing waits, so two requests can never get in between each other.
import { TooLong, caller, cors, createLimiter, json, readBody } from './feedback.js';
import { ITEMS, itemOf } from './catalog.js';
import { BANK, Ledger, Refused, purse } from './ledger.js';
import { Community, STATUSES } from './community.js';
import { Economy } from './economy.js';
import { Missions, TYPES } from './missions.js';
import { Arenas } from './arenas.js';
import { Revival } from './revival.js';

/** Credits the admin gives at once, at most. */
const GIFT_MOST = 100_000;
const PATHS = /^\/(?:wallet|jobs|shop|market|missions|events|community|arenas|life)(?:\/|$)|^\/admin\/(?:credits|ledger|reports|missions|offers|arenas|life)(?:\/|$)/;
const SWEEP_MS = 60_000, MAX_PAGE = 1000;
/** Without a line to the city: nobody is anywhere. */
const NOBODY = { at: () => null, who: () => null, refresh: () => {} };

/**
 * `town`: what the city knows. `at(profile)`: [x, z] or null; `who(profile, number)`: the profile with this number in the same city, or null;
 * `refresh(profile)`: who is hidden has changed. `profiles` null: the disk could not be used.
 */
export function createEconomyHandler({ profiles, authed, env = process.env, now = () => Date.now(), town = NOBODY, calm, random, onLife }) {
  const { limited } = createLimiter(now);
  const ledger = profiles && new Ledger(profiles), community = profiles && new Community(profiles), economy = profiles && new Economy(ledger), missions = profiles && new Missions(ledger, { calm, random }), arenas = profiles && new Arenas(ledger), life = profiles && new Revival(ledger, onLife);
  if (profiles) profiles.farewell = (id) => { const t = now(); missions.farewell(id, t); ledger.close(id, t); };

  /** Ends what is over. Its own transaction, so that a request that is refused does not take it back. */
  const sweep = (all = false) => {
    const t = now();
    if (all || economy.due(t) || missions.due(t)) ledger.tx(() => { economy.sweep(t); missions.sweep(t); if (all) ledger.sweep(t); });
  };
  const timer = profiles && setInterval(() => { try { sweep(true); } catch (e) { console.error('economy:', e.message); } }, SWEEP_MS);
  timer?.unref();

  /** Somebody by their nickname, or by the number they have in the city. */
  const someone = (me, b) => {
    const id = Number.isInteger(b.city) ? town.who(me.id, b.city) : typeof b.nick === 'string' ? profiles.byNick(b.nick.slice(0, 40))?.id : null, p = id && profiles.byId(id);
    if (!p) throw new Refused(404, 'player');
    return p;
  };
  /** What somebody reports, as it is at this moment. */
  const reported = (me, b) => {
    if (b.what === 'player') { const p = someone(me, b); return { target: p.id, about: p, content: '' }; }
    const mission = b.what === 'mission' ? missions.get(b.id) : null, offer = b.what === 'offer' && typeof b.id === 'string' ? economy.offerOf(b.id) : null, about = profiles.byId(mission?.creator ?? offer?.seller ?? '');
    if (!about || mission?.state === 'DRAFT') throw new Refused(404, 'target');
    return { target: b.id, about, content: mission ? `${mission.title}\n${mission.text}` : `${itemOf(offer.item)?.name}: ${offer.price}` };
  };
  const ACTS = {
    // the piggy bank is only paid by the server itself (handle.fest)
    '/wallet/claim': (me, b, t) => { if (b.kind === 'fest') throw new Refused(403, 'claim'); if (b.kind === 'set' && String(b.file).startsWith('licht-') && !life.whole(me.id, b.file.slice(6))) throw new Refused(409, 'light'); const out = economy.claim(me.id, b, t); if (b.won && b.kind === 'file') life.egg(me.id, b.file, t); if (b.won && b.kind === 'arena') life.here(me.id, 'arena', t, town.at(me.id), t); return out; },
    '/life/do': (me, b, t) => life.repair(me.id, b, town.at(me.id), t),
    '/wallet/spend': (me, b, t) => economy.spend(me.id, b.kind, t),
    '/jobs/start': (me, b, t) => economy.startJob(me.id, b.kind, t),
    '/jobs/done': (me, b, t) => { const out = economy.finishJob(me.id, b.id, t); life.here(me.id, 'job', b.id, town.at(me.id), t); return out; },
    '/shop/buy': (me, b, t) => economy.buy(me.id, b.item, t),
    '/shop/wear': (me, b) => economy.wear(me.id, b.kind, b.item ?? null),
    '/market/offer': (me, b, t) => economy.offer(me.id, b.item, b.price, t),
    '/market/buy': (me, b, t) => economy.trade(me.id, b.id, b.price, t),
    '/market/withdraw': (me, b, t) => economy.withdraw(me.id, b.id, t),
    '/missions/draft': (me, b, t) => ({ mission: missions.draft(me.id, b, t) }),
    '/missions/publish': (me, b, t) => ({ mission: missions.publish(me.id, b.id, t) }),
    '/missions/cancel': (me, b, t) => ({ mission: missions.cancel(me.id, b.id, t) }),
    '/missions/accept': (me, b, t) => ({ mission: missions.accept(me.id, b.id, town.at(me.id), t) }),
    '/missions/leave': (me, b, t) => missions.leave(me.id, b.id, t),
    '/missions/claim': (me, b, t) => missions.claim(me.id, b.id, t),
    '/missions/decide': (me, b, t) => ({ mission: missions.decide(me.id, b.id, b.nick, b.ok, t) }),
    '/missions/rate': (me, b, t) => missions.rate(me.id, b.id, b.stars, t),
    '/events/claim': (me, b, t) => economy.reward(me.id, b.week, t),
    '/arenas/buy': (me, b, t) => arenas.buy(me.id, b.arena, b.price, t),
    '/arenas/extend': (me, b, t) => arenas.extend(me.id, b.arena, b.price, t),
    '/arenas/enter': (me, b, t) => arenas.enter(me.id, b.arena, b.fee, t),
    '/community/report': (me, b, t) => {
      const { target, about, content } = reported(me, b), text = typeof b.text === 'string' ? b.text.replace(/[^\P{C}\n]/gu, '').trim().slice(0, 300) : '';
      if (about.id === me.id) throw new Refused(400, 'self');
      community.report(me.id, { what: b.what, target, about: about.nick, content, reason: b.reason, text }, t);
    },
    '/community/hide': (me, b, t) => { community.hide(me.id, someone(me, b).id, t); return { hidden: community.hidden(me.id) }; },
    '/community/unhide': (me, b) => { community.unhide(me.id, someone(me, b).id); return { hidden: community.hidden(me.id) }; },
  };

  handle.ledger = ledger; handle.economy = economy; handle.missions = missions; handle.community = community; handle.life = life;
  handle.ideas = (profile, most) => (economy ? economy.ideas(profile, most) : most);
  /** Whom somebody has hidden, for the city. */
  handle.hides = (profile) => community?.hides(profile) ?? new Set();
  /** `where`: [profile, x, z] of everybody with a line. Gives back [profile, message]. */
  handle.tick = (where) => {
    const t = now(), out = missions?.tick(where, t) ?? [], at = new Map(out.length ? where.map(([p, x, z]) => [p, [x, z]]) : []);
    for (const [profile, m] of out) if (m.state === 'REWARDED') life.here(profile, 'mission', m.id, at.get(profile), t);
    return out;
  };
  /** Somebody has helped to fill the piggy bank, and the server has seen it. Gives back what they get. */
  handle.fest = (profile) => {
    const p = profile && profiles?.byId(profile), t = now(); if (!p) return 0;
    try { return ledger.tx(() => { ledger.open(p, t); return economy.claim(p.id, { kind: 'fest', won: true }, t).moved; }); } catch (e) { if (!(e instanceof Refused)) console.error('fest:', e.message); return 0; }
  };
  /** Somebody has said what they think of a place; an idea at a place was built. */
  handle.voted = (profile, place, x, z) => life?.here(profile, 'vote', place, [x, z], now());
  handle.built = (profile, id, x, z) => life?.here(profile, 'idea', id, [x, z], now());
  handle.close = () => clearInterval(timer);
  return handle;

  async function handle(req, res, allowedOrigins) {
    const [url, query] = (req.url || '/').split('?');
    if (!PATHS.test(url)) return false;
    cors(req, res, allowedOrigins);
    try { await answer(req, res, allowedOrigins, url, new URLSearchParams(query)); } catch (e) {
      if (e instanceof Refused) json(res, e.code, { ok: false, error: e.error, ...e.more });
      else {
        if (!(e instanceof TooLong)) console.error('economy:', e.message);
        if (res.headersSent) res.end(); else { res.setHeader('connection', 'close'); json(res, e instanceof TooLong ? 413 : 500, { ok: false }); }
      }
    }
    return true;
  }

  async function answer(req, res, allowedOrigins, url, query) {
    const say = (more) => json(res, 200, { ok: true, ...more }), at = `${req.method} ${url}`;
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (req.headers.origin && allowedOrigins && !allowedOrigins.includes(req.headers.origin)) throw new Refused(403, 'origin');
    if (!ledger) throw new Refused(503, 'storage');
    const page = () => { const n = Number(query.get('page') ?? 0); if (!Number.isInteger(n) || n < 0 || n > MAX_PAGE) throw new Refused(400, 'page'); return n; };
    const before = () => { const v = query.get('before'); if (v === null) return undefined; const n = Number(v); if (!Number.isSafeInteger(n) || n < 1) throw new Refused(400, 'before'); return n; };
    const one = (name, all) => { const v = query.get(name); if (v !== null && !all.includes(v)) throw new Refused(400, name); return v; };

    if (url.startsWith('/admin/')) {
      if (!authed(req)) throw new Refused(401, 'login');
      const [, , part, id] = url.split('/'), b = req.method === 'PUT' ? await readBody(req) : null, t = now();
      sweep();
      if (at === 'GET /admin/reports') { say({ reports: community.reports() }); return; }
      if (part === 'reports' && id && req.method === 'PUT') {
        if (!community.answer(id, { status: STATUSES.includes(b?.status) ? b.status : null, note: typeof b?.note === 'string' ? b.note.slice(0, 500) : null })) throw new Refused(404, 'report');
        say(); return;
      }
      if (part === 'missions' && id && req.method === 'DELETE') { ledger.tx(() => missions.takeDown(id, t)); say(); return; }
      if (part === 'offers' && id && req.method === 'DELETE') { ledger.tx(() => economy.withdraw(null, id, t)); say(); return; }
      if (part === 'arenas' && id && req.method === 'DELETE') { ledger.tx(() => arenas.free(id)); say(); return; }
      if (at === 'PUT /admin/life') { say(life.put(b?.district, b?.points, t)); return; }
      if (at === 'PUT /admin/credits') {
        const p = typeof b?.nick === 'string' ? profiles.byNick(b.nick.slice(0, 40)) : null;
        if (!p) throw new Refused(404, 'player');
        if (!Number.isSafeInteger(b.amount) || b.amount < 1 || b.amount > GIFT_MOST) throw new Refused(400, 'amount');
        say(ledger.request(p.id, b.key, `${url} ${JSON.stringify(b)}`, t, () => { ledger.open(p, t); ledger.move(BANK, purse(p.id), b.amount, 'admin', t); return { credits: ledger.balance(purse(p.id)) }; })); return;
      }
      if (at === 'GET /admin/ledger') {
        const nick = query.get('nick');
        if (nick === null) { say({ wrong: ledger.audit() }); return; }
        const p = profiles.byNick(nick.slice(0, 40));
        if (!p) throw new Refused(404, 'player');
        say({ nick: p.nick, account: ledger.account(purse(p.id)) ?? null, ...ledger.history(p.id, before()) }); return;
      }
      throw new Refused(404, 'unknown');
    }

    if (limited(`all:${caller(req, env)}`, 3000)) throw new Refused(429, 'rate');
    const token = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization || '')?.[1];
    if (at === 'GET /shop' && !token) { say({ items: economy.shop() }); return; }
    if (at === 'GET /arenas' && !token) { say({ ...arenas.list(now()), mine: null }); return; }
    if (at === 'GET /life' && !(token && profiles.byToken(token))) { say({ districts: life.state() }); return; }
    if (!token || !profiles.byToken(token)) throw new Refused(401, 'token');
    const b = req.method === 'POST' ? await readBody(req) : null, me = profiles.byToken(token), t = now();
    // the profile may have gone while the body was on its way
    if (!me) throw new Refused(401, 'token');
    if (!ledger.account(purse(me.id))) ledger.tx(() => ledger.open(me, t));
    sweep();

    if (req.method === 'GET') {
      if (url === '/wallet') { say({ ...economy.wallet(me.id, t), reputation: missions.reputation(me.id) }); return; }
      if (url === '/wallet/history') { say(ledger.history(me.id, before())); return; }
      if (url === '/shop') { say({ items: economy.shop(), things: economy.things(me.id), offered: economy.mine(me.id).map((o) => o.item) }); return; }
      if (url === '/market') { say(economy.market(me.id, { kind: one('kind', ITEMS.map((i) => i.kind)), item: one('item', ITEMS.map((i) => i.id)), sort: one('sort', ['new', 'price']), page: page() }, t)); return; }
      if (url === '/market/mine') { say({ offers: economy.mine(me.id) }); return; }
      if (url === '/missions') { say(missions.list(me.id, { type: one('type', Object.keys(TYPES)), page: page() }, t)); return; }
      if (url === '/missions/mine') { say(missions.mine(me.id)); return; }
      if (url === '/events') { say({ now: economy.event(me.id, t), last: economy.event(me.id, t - 7 * 86_400_000) }); return; }
      if (url === '/arenas') { say({ ...arenas.list(t), mine: arenas.mine(me.id, t) }); return; }
      if (url === '/life') { say({ districts: life.view(me.id, t) }); return; }
      if (url === '/community/hidden') { say({ hidden: community.hidden(me.id) }); return; }
      throw new Refused(404, 'unknown');
    }

    const act = Object.hasOwn(ACTS, url) && req.method === 'POST' ? ACTS[url] : null;
    if (!act) throw new Refused(404, 'unknown');
    if (!b || Array.isArray(b)) throw new Refused(400, 'body');
    if (limited(`do:${me.id}`, 900)) throw new Refused(429, 'rate');
    const out = ledger.request(me.id, b.key, `${url} ${JSON.stringify(b)}`, t, () => act(me, b, t));
    if (url.endsWith('hide')) town.refresh(me.id);
    say({ ...out, wallet: economy.wallet(me.id, t) });
  }
}
