import { metres, north } from '@/i18n';
import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDevice } from '@/app/device';
import { useT } from '@/hooks/useT';
import { hudName, getCharacter } from '@/game/characters/roster';
import { LEVELS, useGuide } from '@/store/guide';
import { useMapView } from '@/store/mapView';
import { useReach, useSigns } from '@/store/reach';
import { useScenes } from '@/store/scenes';
import { useSettings } from '@/store/settings';
import { MapFilter } from '@/components/world/MapFilter';
import { LifeBars, LifeStage } from '@/components/world-life/LifeBars';
import { useMine } from '@/store/life';
import { DISTRICTS, tally } from '@/world/city/life';
import { openSpots } from '@/world/view/Repairs';
import { NEW_PLACES, type NewPlace } from '@/world/city/news';
import type { Rival } from '@/world/fight/rivalList';
import type { Atlas } from '@/world/plan/Atlas';
import { face } from '@/world/plan/faces';
import { LargeMap } from '@/world/plan/LargeMap';
import { MapInput } from '@/world/plan/MapInput';
import { FEST_TEXTS } from '@/world/guide/fests';
import { STEPS, stepOf } from '@/world/guide/ladder';
import { ARROW, FEST_ICONS, LAYERS, LOCK, type Mark } from '@/world/plan/marks';
import { litOf } from '@/world/plan/walked';
import { roundLength, toScreen, toWorld } from '@/world/plan/sight';
import { blocksOf, heaps, room, shares, spread } from '@/world/plan/spread';
import type { Navi } from '@/world/view/Navi';
import type { WorldSession } from '@/world/WorldSession';

const KEYS = {
  plan: {
    keyboard: [['W A S D', 'Verschieben'], ['Mausrad', 'Zoom'], ['F', 'Filter'], ['M', 'Satellit'], ['P / Esc', 'Schließen']],
    gamepad: [['L', 'Verschieben'], ['LT / RT', 'Zoom'], ['A / ✕', 'Auswählen'], ['X / □', 'Route'], ['Y / △', 'Zu mir'], ['R3', 'Filter'], ['RB / R1', 'Satellit'], ['B / ○', 'Schließen']],
  },
  /** over the city itself, where one can go on walking */
  live: {
    keyboard: [['W A S D', 'Gehen, Fahren'], ['Ziehen, Pfeile', 'Verschieben'], ['Mausrad', 'Zoom'], ['F', 'Filter'], ['P', 'Karte'], ['M / Esc', 'Schließen']],
    gamepad: [['L', 'Gehen, Fahren'], ['R', 'Verschieben'], ['LT / RT', 'Zoom'], ['A / ✕', 'Auswählen'], ['X / □', 'Route'], ['Y / △', 'Zu mir'], ['R3', 'Filter'], ['RB / R1', 'Karte'], ['B / ○', 'Schließen']],
  },
} as const;
/** the two looks of the map */
const LOOKS = [
  [true, 'Satellit', 'M12 3v4M9.5 7h5v5h-5zM2 8h5v3H2zM17 8h5v3h-5zM12 12v3M8 21a4 4 0 0 1 8 0M5.5 21a6.5 6.5 0 0 1 13 0'],
  [false, 'Karte', 'M9 4 3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20'],
] as const;
const LEGEND = [['road', 'Straße'], ['water', 'Wasser'], ['green', 'Grünfläche'], ['house', 'Gebäude nach Höhe'], ['place', 'Bekannter Ort'], ['arena', 'Kampfarena']] as const;
/** Pixels from the middle within which a controller chooses a place, and pixels for a metre from which on one is really seen. */
const REACH = 110, CLOSE = 1.5, /** pixels a metre below which nobody asks what is broken */ FAR = 0.55;
/** Metres from the edge of the city that a taxi keeps. */
const EDGE = 25;
/** What opens at once for whoever comes there, and where the admin can go. */
const PLAIN: readonly Mark['layer'][] = ['places'], JUMPS: readonly Mark['layer'][] = [...PLAIN, 'still', 'arenas', 'roofs', 'stations'];

interface Props { /** the city itself is seen from above, and goes on; otherwise its plan, and the world stands still */ live: boolean; /** the other look; there is none without a plan */ onTurn?(): void; /** null while the plan is still on its way */ atlas: Atlas | null; world: WorldSession; where: string | null; /** who stands in the city and can be challenged */ rivals: readonly Rival[]; onClose(): void; /** the admin sees what the last update has changed, and goes there */ onVisit?(to: NewPlace): void; /** somebody sits down in a taxi and says where to */ fare?: { /** without one it is a place for a mission that is chosen */ price?: number; onGo(x: number, z: number, name: string): void }; /** shows the way through the city, once the plan is there */ navi: Navi | null; /** where a job, a mission or a robot leads to */ task(): { x: number; z: number } | null; /** for admins: puts the player there */ onJump?(place: string): void }

/** The large map over the world, as a plan or over the living city. What is drawn is in `LargeMap`; here are the places, which are buttons, and everything around them. */
export function WorldMap({ live, onTurn, atlas, world, where, rivals: everybody, onClose, onJump, onVisit, fare, navi, task }: Props) {
  const t = useT(), device = useDevice((s) => s.device), calm = useSettings((s) => s.graphics.reducedMotion), fictional = useSettings((s) => s.game.fictional), beaten = useScenes((s) => s.beaten), off = useMapView((s) => s.off), reach = useReach(), signs = useSigns(reach.signs), wins = useGuide((s) => s.arenas), medals = (m: Mark) => wins[m.id.slice('arena-'.length)]?.wins ?? 0;
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), places = useRef<HTMLDivElement>(null), people = useRef<HTMLDivElement>(null), me = useRef<HTMLDivElement>(null), scale = useRef<HTMLSpanElement>(null), map = useRef<LargeMap | null>(null), over = useRef<HTMLDivElement>(null), lies = useRef<HTMLDivElement>(null), hears = useRef<MapInput | null>(null), lives = useRef(live), [rose] = useState(live), own = useRef({ x: 0, z: 0 }), [filter, setFilter] = useState(false), flip = useCallback(() => setFilter((on) => !on), []);
  const rivals = useMemo(() => everybody.filter((r) => !off.includes(beaten.includes(r.id) ? 'beaten' : 'rivals')), [everybody, beaten, off]);
  // asked before anything of this is on the page, which takes the focus away from what lies below
  const [old] = useState(() => document.activeElement as HTMLElement | null), [at, setAt] = useState<Mark | null>(null), [look, setLook] = useState<NewPlace | null>(null), news = useRef<HTMLDivElement>(null), life = useMine(), told = useMemo(() => (off.includes('life') ? [] : life), [life, off]), mends = useMemo(() => openSpots(told).map((o) => o.spot), [told]), lamps = useMemo(() => told.flatMap((d) => DISTRICTS.find((e) => e.id === d.id)!.spots.filter((s) => d.lit[s.id])), [told]), broken = useRef<HTMLDivElement>(null), walked = useGuide((g) => g.walked), lit = useMemo(() => (off.includes('life') ? [] : litOf(walked)), [walked, off]), trod = useRef<HTMLDivElement>(null), [part, setPart] = useState<string | null>(null), /** new things that lie so close together that they have one sign: all of them, and those whose sign was pressed */ piles = useRef<number[][]>([]), [pile, setPile] = useState<number[] | null>(null), about = told.find((d) => d.id === part);
  /** where the taxi goes, or the way: any point of the map */
  const [goal, setGoal] = useState<{ x: number; z: number; name: string } | null>(null), pin = useRef<HTMLDivElement>(null), aim = useRef<((x: number, z: number) => void) | null>(null), going = useRef(goal);
  /** what happens in the city at the moment */
  const [event] = useState(() => { const s = world.fest?.state; return s ? { x: s.place.x, z: s.place.z, name: FEST_TEXTS[s.kind].name, icon: FEST_ICONS[s.kind] } : null; }), named = !off.includes('names'), fest = off.includes('fest') ? null : event, fresh = !!onVisit && !fare && !off.includes('news'), feast = useRef<HTMLButtonElement>(null);
  const go = () => { if (goal) fare?.onGo(goal.x, goal.z, goal.name); };
  useLayoutEffect(() => { going.current = goal ?? navi?.goal ?? null; aim.current = fare || navi ? (x, z) => { const a = atlas?.area; setAt(null); setLook(null); setGoal({ x: a ? Math.max(a.x0 + EDGE, Math.min(a.x1 - EDGE, x)) : x, z: a ? Math.max(a.z0 + EDGE, Math.min(a.z1 - EDGE, z)) : z, name: 'Dein Ziel' }); } : null; map.current?.onMove(); });
  /** the way to what has been chosen is shown before it is taken; and the one that is on */
  const [duty] = useState(task), way = useMemo(() => (navi && goal && !fare ? navi.plan(world.mover.x, world.mover.z, goal) : null), [navi, goal, fare, world]), on = navi?.goal ?? null;
  const point = (x: number, z: number, name: string) => { setAt(null); setLook(null); setGoal({ x, z, name }); map.current?.fly(x, z); };
  const lead = () => { if (!navi || fare) return; if (goal) { navi.start(goal, world.mover.x, world.mover.z); onClose(); } else navi.stop(); }, leading = useRef(lead);
  useLayoutEffect(() => { leading.current = lead; });
  /** what the world is told in every picture, and the way that is on, of which there is less with every step */
  const chart = useRef<WorldSession['chart']>(null), leads = useRef<Navi | null>(null);
  // a controller presses the button of the place it has chosen by choosing it again
  const again = useRef<(m: Mark) => boolean>(() => false);
  useLayoutEffect(() => { again.current = (m) => { if (fare) { if (m.id !== at?.id) return false; fare.onGo(m.x, m.z, m.title); return true; } if (m.id !== at?.id || !onJump || !JUMPS.includes(m.layer)) return false; onJump(m.id); return true; }; }, [at, onJump, fare]);
  /** what a controller can choose */
  const picks = useRef(signs); useLayoutEffect(() => { picks.current = signs; if (hears.current) hears.current.busy = filter; });
  // the panel has the keys; behind it the city goes on, and nobody walks
  useLayoutEffect(() => { if (!filter || !live) return; world.listen(false); return () => world.listen(true); }, [filter, live, world]);
  const visit = (p: NewPlace) => { setAt(null); setLook(p); setGoal({ x: p.x, z: p.z, name: p.title }); map.current?.fly(p.x, p.z, Math.max(CLOSE, map.current.now.zoom)); };
  const home = () => map.current?.home(), choose = (m: Mark) => { setAt(m); setLook(null); setGoal({ x: m.x, z: m.z, name: m.title }); map.current?.fly(m.x, m.z, Math.max(CLOSE, map.current.now.zoom)); };

  useEffect(() => {
    const el = box.current!, input = hears.current = new MapInput(el, {
      close: onClose, turn: () => onTurn?.(), tap: (px, py) => { const m = map.current; if (m && aim.current) aim.current(...toWorld(m.now, m.size, px, py)); else { setAt(null); setLook(null); } }, home: () => map.current?.home(), route: () => leading.current(), filter: flip,
      pick: () => {
        const m = map.current, near = m && picks.current.filter((_, i) => (places.current?.children[i] as HTMLElement | undefined)?.dataset.room !== '0').map(({ mark: p }) => ({ p, d: Math.hypot(p.x - m.now.x, p.z - m.now.z) * m.now.zoom })).filter((e) => e.d < REACH).sort((a, b) => a.d - b.d)[0]?.p;
        if (m && aim.current && !near) aim.current(m.now.x, m.now.z); else if (m && !(near && again.current(near))) { setAt(near ?? null); setLook(null); if (near) setGoal({ x: near.x, z: near.z, name: near.title }); }
      },
    });
    let last = performance.now(), raf = requestAnimationFrame(function loop(now) {
      raf = requestAnimationFrame(loop);
      input.map = map.current; input.poll(Math.max(0, Math.min(0.05, (now - last) / 1000))); last = now;
      // over the living city it is drawn along with that
      if (!input.live) map.current?.frame(now);
    });
    input.live = lives.current; el.focus({ preventScroll: true });
    return () => { cancelAnimationFrame(raf); input.dispose(); old?.focus({ preventScroll: true }); };
  }, [world, onClose, onTurn, old, flip]);

  // as a layout effect it ends together with the elements it moves; a plain one would let another picture come in between
  useLayoutEffect(() => {
    if (!atlas) return;
    const el = canvas.current!; own.current = { x: world.mover.x, z: world.mover.z };
    const m = map.current = new LargeMap(el, atlas, own.current.x, own.current.z, calm, !lives.current, lives.current ? el.clientHeight / 2 / world.around : undefined);
    const seen = new ResizeObserver(() => { if (el.clientWidth) m.resize(el.clientWidth, el.clientHeight); });
    seen.observe(el);
    // in the same picture as the city, so that nothing swims over it
    chart.current = (x, z, heading, goes) => {
      own.current.x = x; own.current.z = z; me.current!.firstElementChild!.setAttribute('style', `rotate: ${(Math.PI - heading).toFixed(3)}rad`); if (leads.current) m.lead(leads.current.route, leads.current.at);
      m.follow(x, z, goes); m.frame(performance.now()); return m.size.w === 1 ? null : { x: m.now.x, z: m.now.z, half: m.half };
    };
    return () => { seen.disconnect(); m.dispose(); map.current = chart.current = null; };
  }, [atlas, world, calm]);
  // what lies on it can change while somebody looks at it; the map itself stays where it is
  useLayoutEffect(() => {
    const m = map.current; if (!atlas || !m) return;
    const here = own.current, tags = [...places.current!.children] as HTMLElement[], faces = [...people.current!.children] as HTMLElement[];
    // both are read once: asking a page for sizes in every picture costs a lot
    const titles = tags.map((e) => { const { offsetWidth: w, offsetHeight: h } = e.lastElementChild as HTMLElement; return { w, h }; }), who = rivals.map((r, i) => ({ x: r.x, z: r.z, wide: (faces[i].lastElementChild as HTMLElement).offsetWidth }));
    /** the name of a place moves out of the way when somebody stands right where it is */
    const isUp = (p: Mark, zoom: number) => Math.abs(here.x - p.x) * zoom < 78 && (here.z - p.z) * zoom > 12 && (here.z - p.z) * zoom < 64;
    /** What is open comes first, and then as the filter lists it. */
    const order = signs.map((s, i) => ({ i, rank: LAYERS.indexOf(s.mark.layer) + (s.lock === undefined ? 0 : 100) })).sort((a, b) => a.rank - b.rank).map((o) => o.i), stars = [...news.current?.children ?? []] as HTMLElement[], calls = stars.map((e) => { const { offsetWidth: w, offsetHeight: h } = e.lastElementChild as HTMLElement; return { w, h }; });
    /** What belongs to the districts: how far they are, and what is broken there. A taxi does not ask for them. */
    const parts = [...broken.current?.children ?? []] as HTMLElement[], hearts = parts.length ? DISTRICTS.filter((d) => told.some((e) => e.id === d.id)).map((d, i) => ({ ...d.heart, h: parts[i].offsetHeight })) : [], tools = (parts.length ? mends : []).map((s) => ({ x: s.x, z: s.z, wide: 0 })), from = told.length + lamps.length;
    /** Where everything goes at this zoom: what happens now and the districts, the signs, what is broken, what is new and then the faces, each around what is there already. */
    const lay = (zoom: number) => {
      const tags = order.map((i) => ({ x: signs[i].mark.x, z: signs[i].mark.z, ...titles[i], up: isUp(signs[i].mark, zoom) })), arrow = { ...here, left: 16, right: 16, up: 16, down: 16 }, event = feast.current && fest ? [{ x: fest.x, z: fest.z, left: 24, right: 24, up: 24, down: 24 }] : [], share = shares(hearts, [arrow, ...event], zoom), fixed = [...event, ...share], fits = room(tags, zoom, fixed), blocks = [arrow, ...fixed];
      const block = ({ x, z, w, h, up }: { x: number; z: number; w: number; h: number; up?: boolean }, fit: number) => { if (fit) blocks.push({ x, z, left: 21, right: 21, up: 21, down: 21 }); if (fit === 2) blocks.push({ x, z, left: w / 2, right: w / 2, up: up ? 23 + h : 0, down: up ? 0 : 23 + h }); };
      tags.forEach((g, k) => block(g, fits[k]));
      const fixes = zoom < FAR ? [] : spread(tools, blocks, zoom); blocks.push(...blocksOf(tools.slice(0, fixes.length), fixes, zoom));
      const all = stars.length ? heaps(NEW_PLACES, zoom) : [], spots = spread(all.map(([k]) => ({ x: NEW_PLACES[k].x, z: NEW_PLACES[k].z, wide: 0 })), blocks, zoom), extra = all.map(([k, ...more], n) => ({ x: NEW_PLACES[k].x, z: NEW_PLACES[k].z, dx: spots[n].dx, dy: spots[n].dy, ...(more.length ? { w: 0, h: 0 } : calls[k]) })), own = room([...tags, ...extra], zoom, fixed).slice(tags.length);
      extra.forEach((g, n) => block({ ...g, x: g.x + g.dx / zoom, z: g.z + g.dy / zoom }, own[n]));
      return { share, fits, fixes, all, extra, own, blocks, faces: spread(who, blocks, zoom) };
    };
    m.rails = signs.some(({ mark }) => mark.layer === 'stations') ? () => world.time : null;
    m.dress(signs.map(({ mark: { title }, lock }) => ({ title, lock })), named, (zoom) => { const { blocks, faces } = lay(zoom); return [...blocks, ...blocksOf(who, faces, zoom)]; });
    let laid = 0, /** the view for which everything has its place */ base = m.now, large = m.size, stood = { x: NaN, z: NaN };
    m.onMove = () => {
      // Whoever only moves the map moves one thing: all signs lie on it, each at its place. Only another zoom gives every one of them a new place, or a way so long that the pixels get rough.
      const { now, size } = m, only = now.zoom === base.zoom && size === large && laid === now.zoom && Math.hypot(now.x - base.x, now.z - base.z) * now.zoom < 9000; if (!only) { base = now; large = size; }
      const [ox, oy] = toScreen(now, size, base.x, base.z); lies.current!.style.transform = `translate(${(ox - size.w / 2).toFixed(1)}px, ${(oy - size.h / 2).toFixed(1)}px)`;
      const goes = here.x !== stood.x || here.z !== stood.z; stood = { ...here };
      const put = (e: HTMLElement, x: number, z: number) => { const [px, py] = toScreen(base, size, x, z); e.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`; };
      if (goes || !only) put(me.current!, here.x, here.z);
      if (pin.current && going.current) put(pin.current, going.current.x, going.current.z);
      if (only) { if (goes) signs.forEach(({ mark: p }, i) => { tags[i].toggleAttribute('data-up', isUp(p, now.zoom)); }); return; }
      signs.forEach(({ mark: p }, i) => { put(tags[i], p.x, p.z); tags[i].toggleAttribute('data-up', isUp(p, m.now.zoom)); });
      NEW_PLACES.forEach((p, i) => { const e = news.current?.children[i]; if (e) put(e as HTMLElement, p.x, p.z); });
      lit.forEach((l, i) => { const e = trod.current?.children[i] as HTMLElement | undefined; if (e) { put(e, l.x, l.z); e.style.width = `${l.w * now.zoom}px`; e.style.height = `${l.h * now.zoom}px`; } });
      [...DISTRICTS.filter((d) => told.some((e) => e.id === d.id)).map((d) => d.heart), ...lamps, ...mends].forEach((p, i) => { const e = broken.current?.children[i]; if (e) put(e as HTMLElement, p.x, p.z); });
      if (feast.current && fest) put(feast.current, fest.x, fest.z);
      broken.current?.toggleAttribute('data-far', m.now.zoom < FAR);
      if (laid !== m.now.zoom) {
        const now = lay(laid = m.now.zoom), shift = (e: HTMLElement, dx: number, dy: number) => { e.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`; };
        now.faces.forEach(({ dx, dy, side }, i) => { shift(faces[i], dx, dy); faces[i].dataset.side = side ?? 'none'; });
        now.share.forEach(({ below }, i) => parts[i].toggleAttribute('data-below', below)); now.fixes.forEach(({ dx, dy }, i) => shift(parts[from + i], dx, dy));
        now.fits.forEach((fit, k) => { tags[order[k]].dataset.room = String(fit); });
        piles.current = now.all; for (const e of stars) e.dataset.room = '0';
        now.all.forEach(({ length: n, 0: k }, i) => { const e = stars[k], icon = e.firstElementChild as HTMLElement; e.dataset.room = String(now.own[i]); shift(e, now.extra[i].dx, now.extra[i].dy); if (n > 1) { icon.dataset.many = String(n); e.setAttribute('aria-label', t('{n} Neuheiten hier', { n })); } else { delete icon.dataset.many; e.removeAttribute('aria-label'); } });
      }
      rivals.forEach((r, i) => put(faces[i], r.x, r.z));
      const long = roundLength(m.now.zoom, 150), bar = scale.current!;
      bar.style.width = `${long * m.now.zoom}px`; bar.textContent = metres(long);
    };
    // before the first size is known nothing has a place
    if (m.size.w > 1) m.onMove();
    return () => { m.onMove = () => undefined; };
  }, [atlas, world, signs, named, rivals, calm, told, mends, lamps, lit, fest, fresh, t]);
  useLayoutEffect(() => { leads.current = way ? null : navi; map.current?.lead(way ?? navi?.route ?? null, way ? 0 : navi?.at); }, [way, navi, on, atlas, calm]);
  useLayoutEffect(() => {
    lives.current = live; if (hears.current) hears.current.live = live; map.current?.look(!live); over.current!.style.opacity = '';
    if (!live) return;
    // on the way up nothing is where it will be; a map that is not there yet has nothing to say
    world.chart = (...at) => { const { high } = world.camera; over.current!.style.opacity = high < 1 ? Math.max(0, high * 2.5 - 1.5).toFixed(2) : ''; return chart.current?.(...at) ?? null; };
    return () => { world.chart = null; };
  }, [live, world]);

  const shut = at ? reach.signs.find((s) => s.mark.id === at.id)?.lock : undefined;
  const start = way && <><p className="tabular-nums">{t(world.dials ? '{n} Meter zu fahren' : '{n} Meter zu gehen', { n: Math.round(way.length) })}</p><button type="button" className="btn btn-red mt-3 mr-3" data-testid="map-start" onClick={lead}>{t('Route starten')}{device === 'gamepad' && <kbd className="key ml-3">X / □</kbd>}</button></>;
  return (
    <div ref={box} className="map" data-live={live || undefined} data-rose={rose || undefined} role="dialog" aria-modal="true" aria-label={t('Karte')} tabIndex={-1} data-testid="world-map" data-ready={!!atlas}>
      <div ref={over} className="map-over"><canvas ref={canvas} className="map-ground" role="img" aria-label={t('Stadtplan von Berlin, Norden ist oben')} />
      {atlas ? <><div ref={lies} className="map-lies">
        {!fare && <div ref={trod} className="map-places" data-testid="map-walked" aria-hidden="true">{lit.map((l, i) => <i key={i} className="map-walk" ref={(el) => { el?.replaceChildren(l.canvas); }} />)}</div>}
        <div ref={people} className="map-places">{rivals.map((r) => <button key={r.id} type="button" className="map-rival" data-rival={r.id} onClick={() => point(r.x, r.z, hudName(getCharacter(r.id), fictional, t))} data-beaten={beaten.includes(r.id) || undefined}><i ref={(el) => { el?.replaceChildren(face(r.id, beaten.includes(r.id))); }} /><b>{hudName(getCharacter(r.id), fictional, t)}</b></button>)}</div>
        <div ref={places} className="map-places">
          {signs.map(({ mark: m, lock, done }) => (
            // whoever goes from place to place with the keyboard sees where they are
            <button key={m.id} type="button" className="map-place" data-layer={m.layer} data-calm={m.calm || undefined} data-arena={m.rule && lock === undefined ? String(medals(m)) : undefined} data-lock={lock} data-done={done || undefined} data-rail={m.rail || undefined} data-place={m.id} aria-label={lock === undefined ? undefined : `${t(m.title)}, ${t('ab {n} %', { n: lock })}`} aria-pressed={at?.id === m.id} onClick={() => choose(m)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) map.current?.fly(m.x, m.z); }}>
              <i><svg viewBox="0 0 24 24" aria-hidden="true"><path d={lock === undefined ? m.icon : LOCK} /></svg></i><span>{lock === undefined ? t(m.title) : t('ab {n} %', { n: lock })}</span>
            </button>
          ))}
        </div>
        {!!told.length && !fare && <div ref={broken} className="map-places map-life" data-testid="map-life">
          {told.map((d) => { const district = DISTRICTS.find((e) => e.id === d.id)!, { name, heart } = district, { round, n, of } = tally(district, d.lit); return <button key={d.id} type="button" className="map-part" data-stage={d.stage} style={{ '--share': `${(n / of) * 100}%` } as CSSProperties} aria-pressed={part === d.id} onClick={() => { setAt(null); setLook(null); setGoal(null); setPile(null); setPart(d.id); map.current?.fly(heart.x, heart.z, Math.max(1, map.current.now.zoom)); }}><b className="tabular-nums">{n}/{of}</b><span>{t(name)}{round > 1 && ` · ${t('Runde {n}', { n: round })}`}</span></button>; })}
          {lamps.map((s) => <i key={`an-${s.id}`} className="map-lit" data-lit={s.id} aria-hidden="true" />)}
          {mends.map((s) => <button key={s.id} type="button" className="map-mend" data-mend={s.id} aria-label={t(s.title)} title={t(s.title)} onClick={() => { setPart(null); point(s.x, s.z, s.title); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 6.500a5 5 0 0 1-6.700 5.900L7 19.700A2 2 0 1 1 4.300 17l7.300-7.300A5 5 0 0 1 17.500 3L14.600 6l.5 2.900 2.900.5z" /></svg></button>)}
        </div>}
        {fest && !fare && <div className="map-places"><button ref={feast} type="button" className="map-fest" data-testid="map-fest" aria-label={t(fest.name)} title={t(fest.name)} onClick={() => { setPart(null); point(fest.x, fest.z, fest.name); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path fillRule="evenodd" d={fest.icon} /></svg></button></div>}
        {fresh && <div ref={news} className="map-places">
          {NEW_PLACES.map((p, i) => (
            <button key={p.id} type="button" className="map-place" data-new={p.id} aria-pressed={look === p} onClick={() => { const all = piles.current.find(([k]) => k === i); if (all && all.length > 1) { setAt(null); setLook(null); setGoal(null); setPart(null); setPile(all); } else visit(p); }}>
              <i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.600 7 .8-5.200 4.800 1.400 7L12 17.700 5.800 21.200l1.400-7L2 9.400l7-.8z" /></svg></i><span>{t('NEU')}: {t(p.title)}</span>
            </button>
          ))}
        </div>}
        <div ref={me} className="map-me" aria-hidden="true"><svg viewBox="0 0 24 24" style={{ rotate: `${Math.PI - world.mover.heading}rad` }}><path d={ARROW} /></svg></div>
        {(goal ?? (!fare && on)) && <div ref={pin} className="map-goal" data-testid="map-goal" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 23C6 15 4 12 4 9a8 8 0 0 1 16 0c0 3-2 6-8 14z" /><circle cx="12" cy="9" r="3" /></svg></div>}</div>
        {device === 'gamepad' && <div className="map-aim" aria-hidden="true" />}
      </> : !live && <p className="map-wait title" role="status">{t('Die Karte wird geladen')}</p>}</div>
      <div className="map-shade" />

      <header className="map-head" style={{ '--share': `${reach.percent}%` } as CSSProperties}><p className="label">{t('Berlin')} · <span data-testid="map-reach">{t('{n} % geschafft', { n: reach.percent })}</span><span className="max-[620px]:hidden"> · {t(STEPS[stepOf(reach.percent)].name)}</span></p><h2 className="title">{where ?? t('Karte')}</h2></header>
      <div className="map-looks" role="group" aria-label={t('Ansicht')}><button type="button" className="label" aria-haspopup="dialog" aria-expanded={filter} data-testid="map-filters" data-some={off.length || undefined} onClick={flip}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18l-7 8.500V20l-4-2v-4.500z" /></svg>{t('Filter')}</button>{onTurn && LOOKS.map(([is, name, icon]) => <button key={name} type="button" className="label" aria-pressed={live === is} data-testid={is ? 'map-live' : 'map-plan'} onClick={() => { if (live !== is) onTurn(); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>{t(name)}</button>)}</div>
      {filter && <MapFilter reach={reach} admin={!!onVisit} onClose={flip} />}
      <button type="button" className="icon-btn map-close" data-sound="back" data-testid="map-close" aria-label={t('Schließen')} onClick={onClose}><svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M5 5 19 19 M19 5 5 19" /></svg></button>

      {fare && <section className="map-card" data-testid="map-fare" aria-live="polite">
        <div><h3 className="title">{t(goal ? goal.name : fare.price ? 'Wohin soll es gehen?' : 'Wo soll der Ort liegen?')}</h3><p>{!fare.price ? t(goal ? 'Nimm eine Straße oder einen Platz. Auf Dächern und im Wasser wird es für alle schwierig.' : 'Tippe auf die Karte oder wähle einen Ort.') : goal ? t('{n} Meter Luftlinie. Das Taxi landet so nah wie möglich.', { n: Math.round(Math.hypot(goal.x - world.mover.x, goal.z - world.mover.z)) }) : t('Tippe auf die Karte oder wähle einen Ort.')}</p>
          {goal && <button type="button" className="btn btn-red mt-3" data-testid="map-go" onClick={go}>{t(fare.price ? 'Losfliegen' : 'Ort hier setzen')}{!!fare.price && <b className="ml-3 text-gold tabular-nums">{fare.price} C</b>}{device === 'gamepad' && <kbd className="key ml-3">A / ✕</kbd>}</button>}</div>
      </section>}
      {at && !fare && <section className="map-card" data-calm={at.calm || undefined} data-testid="map-card" aria-live="polite">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={shut === undefined ? at.icon : LOCK} /></svg><div><h3 className="title">{t(at.title)}</h3>{shut !== undefined && <p className="text-gold" data-testid="map-locked">{t('Noch verschlossen. Ab {n} % Stadtfortschritt geht es hier los, Du hast {m} %.', { n: shut, m: reach.percent })}{PLAIN.includes(at.layer) && ` ${t('Wer trotzdem hingeht, schaltet es sofort frei.')}`}</p>}{shut === undefined && at.rule && <p className="text-gold">{t('Kampfarena')} · {t(at.rule)} · {medals(at) ? `${'🏅'.repeat(medals(at))} ` : ''}{t('{n} von {all} besiegt', { n: medals(at), all: LEVELS })}</p>}<p>{t(at.text)}</p>{start}{onJump && JUMPS.includes(at.layer) && <button type="button" className="btn mt-3" data-testid="map-jump" onClick={() => onJump(at.id)}>{t('Hinspringen')}{device === 'gamepad' && <kbd className="key ml-3">A / ✕</kbd>}</button>}</div>
      </section>}

      {about && !at && !look && !goal && !fare && <section className="map-card" data-testid="map-part" aria-live="polite"><div><h3 className="title">{t(DISTRICTS.find((d) => d.id === part)!.name)}</h3><LifeStage d={about} /><LifeBars d={about} /></div></section>}
      {pile && !at && !look && !goal && !fare && <section className="map-card" data-testid="map-pile" aria-live="polite"><div><h3 className="title">{t('{n} Neuheiten hier', { n: pile.length })}</h3><ul className="map-pile">{pile.map((k) => <li key={NEW_PLACES[k].id}><button type="button" onClick={() => visit(NEW_PLACES[k])}>{t(NEW_PLACES[k].title)}</button></li>)}</ul></div></section>}
      {look && onVisit && !fare && <section className="map-card" data-testid="map-news" aria-live="polite">
        <div><h3 className="title">{t(look.title)}</h3><p>{t(look.text)}</p><p>{t('Dort mit B bewerten oder eine Idee hinterlassen.')}</p>{start}<button type="button" className="btn mt-3" onClick={() => onVisit(look)}>{t('Hinspringen')}</button></div>
      </section>}

      {goal && !at && !look && !fare && start && <section className="map-card" data-testid="map-route" aria-live="polite"><div><h3 className="title">{t(goal.name)}</h3>{start}</div></section>}

      <div className="map-tools">
        <svg viewBox="0 0 48 48" className="map-north" role="img" aria-label={t('Norden ist oben')}><circle cx="24" cy="24" r="21" /><path d="M24 15l5 9.5h-10z" /><path d="M24 40l5-15.500h-10z" /><text x="24" y="12.500">{north()}</text></svg>
        <button type="button" className="icon-btn" aria-label={t('Vergrößern')} onClick={() => map.current?.zoom(1.7)}>+</button>
        <button type="button" className="icon-btn" aria-label={t('Verkleinern')} onClick={() => map.current?.zoom(1 / 1.7)}>−</button>
        {duty && navi && !fare && <button type="button" className="btn" data-testid="map-task" onClick={() => point(duty.x, duty.z, 'Dein Auftrag')}>{t('Zum Auftrag')}</button>}
        {on && !fare && <button type="button" className="btn" data-testid="map-stop" onClick={() => navi?.stop()}>{t('Route beenden')}{device === 'gamepad' && !goal && <kbd className="key ml-3">X / □</kbd>}</button>}
        <button type="button" className="btn" onClick={home}>{t('Zu mir')}</button>
      </div>
      <footer className="map-foot">
        <div><span ref={scale} className="map-scale" />
          {/* with fingers the stick is there */}
          {!(live && device === 'touch') && <ul className="map-legend label" aria-label={t('Legende')}>
            <li><svg viewBox="0 0 24 24" className="map-you"><path d={ARROW} /></svg>{t('Du')}</li>
            {rivals.length > 0 && <li><i data-what="rival" />{t('Gegner')}</li>}
            {rivals.length > 1 && <li><i data-what="beaten" />{t('Besiegt: {n} von {all}', { n: beaten.length, all: rivals.length })}</li>}
            {LEGEND.filter(([what]) => !live || what === 'place' || what === 'arena').map(([what, name]) => <li key={what}><i data-what={what} />{t(name)}</li>)}
          </ul>}
        </div>
        {device !== 'touch' && <ul className="map-keys">{KEYS[live ? 'live' : 'plan'][device].map(([key, does]) => <li key={does} className="label"><kbd className="key">{t(key)}</kbd>{t(does)}</li>)}</ul>}
      </footer>
    </div>
  );
}
