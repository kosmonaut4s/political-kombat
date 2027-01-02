import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARENAS } from '@/game/arenas';
import { buildFighterDef } from '@/game/characters/derive';
import { HEROES, heroConfig } from '@/game/characters/heroes';
import { BOSS_IDS, CHARACTER_IDS, ROSTER, STAT_BUDGET } from '@/game/characters/roster';
import { avatarConfig, BODIES, CUTS, DEFAULT_AVATAR, FACES, HAIR, SKIN_COLORS, STORY_HERO } from '@/game/characters/storyAvatar';
import { moveLength } from '@/game/combat/baseMoves';
import { STORY } from '@/game/modes/story';
import { widthOf } from '@/game/engine/assets';
import { BONES, CAST, CLIPS, MOVES } from '@/world/people/cast';
import { openFigure } from './figure';

const asset = (p: string) => new URL(`../../public/${p}`, import.meta.url);

describe('characters', () => {
  it('has fifteen different fighters, three of them bosses', () => {
    expect(ROSTER).toHaveLength(15);
    expect(new Set(ROSTER.map((c) => c.id)).size).toBe(15);
    expect(new Set(ROSTER.map((c) => c.alias)).size).toBe(15);
    expect(BOSS_IDS).toHaveLength(3);
  });
  it.each(ROSTER.map((c) => [c.id, c] as const))('%s is complete and fair', (id, c) => {
    // nobody gets more points than anybody else
    expect(Object.values(c.stats).reduce((a, b) => a + b, 0)).toBe(STAT_BUDGET);
    for (const v of Object.values(c.stats)) { expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(10); }
    expect(existsSync(asset(c.model))).toBe(true);
    expect(existsSync(asset(`assets/ui/portrait_${id}.webp`))).toBe(true);
    expect(c.specials.map((m) => m.id)).toEqual(['sp0', 'sp1', 'sp2']);
    expect(c.finishers.length).toBeGreaterThanOrEqual(2);
    expect(c.finishers.length).toBeLessThanOrEqual(3);
    expect(c.outfits.length).toBeGreaterThanOrEqual(3);
    expect(c.combos.length).toBeGreaterThanOrEqual(3);
  });
  it.each(ROSTER.map((c) => [c.id, c] as const))('the model of %s has all parts the game moves and draws', (id, c) => {
    const glb = readFileSync(asset(c.model)), gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh?: number }[]; meshes: { extras?: { targetNames?: string[] }; primitives: { indices: number }[] }[]; accessors: { count: number }[]; skins: { joints: number[] }[] };
    const parts = gltf.nodes.filter((n) => n.mesh !== undefined), face = parts.find((n) => n.name === 'm_face');
    expect(parts.map((n) => n.name)).toEqual(expect.arrayContaining(['m_body', 'm_face']));
    expect(gltf.meshes[face!.mesh!]!.extras?.targetNames).toEqual(['angry', 'pain', 'smile', 'open']);
    // glasses are a mesh of their own exactly where the roster gives them a colour
    expect(parts.some((n) => n.name === 'm_glasses')).toBe(typeof c.look.glasses === 'string');
    expect(gltf.skins[0]!.joints).toHaveLength(67);
    expect(gltf.meshes.reduce((n, m) => n + gltf.accessors[m.primitives[0]!.indices]!.count / 3, 0)).toBeLessThan(43000);
    for (const k of ['c', 'n', 'm']) expect(existsSync(asset(`assets/textures/sculpt_${id}_${k}.webp`)), k).toBe(true);
  });
  it.each(ROSTER.map((c) => [c.id, c] as const))('the file of %s holds what no device should have to work out (if not: npm run assets:figures)', (id, c) => {
    interface Doc { meshes: { primitives: { indices: number; attributes: Record<string, number>; extras?: { levels?: { indices: number; off: number }[] } }[] }[]; accessors: { bufferView: number; count: number; componentType: number }[]; bufferViews: { byteOffset: number; byteLength: number; byteStride?: number }[]; scenes: { extras: { measures?: unknown } }[] }
    const glb = readFileSync(asset(c.model)), size = glb.readUInt32LE(12), doc = JSON.parse(glb.toString('utf8', 20, 20 + size)) as Doc, view = (i: number) => { const v = doc.bufferViews[doc.accessors[i].bufferView]; return glb.subarray(28 + size + v.byteOffset, 28 + size + v.byteOffset + v.byteLength); };
    for (const { primitives: [p] } of doc.meshes) {
      const corners = doc.accessors[p.attributes.POSITION].count, levels = p.extras!.levels!, counts = [p.indices, ...levels.map((l) => l.indices)].map((i) => doc.accessors[i].count);
      expect(levels.length).toBeGreaterThan(1);
      for (let i = 1; i < counts.length; i++) { expect(counts[i] % 3).toBe(0); expect(counts[i]).toBeLessThan(counts[i - 1] * 0.81); }
      for (const { indices, off } of levels) { expect(off).toBeGreaterThan(0); const b = view(indices); for (let i = 0; i < b.length; i += 2) if (b.readUInt16LE(i) >= corners) throw new Error(`corner ${b.readUInt16LE(i)} of ${corners}`); }
      // a corner without a direction makes a black spot that comes and goes; a short one still has a direction
      const n = view(p.attributes.NORMAL), step = doc.bufferViews[doc.accessors[p.attributes.NORMAL].bufferView].byteStride ?? 4; let short = 0;
      for (let i = 0; i < corners; i++) if (Math.hypot(n.readInt8(i * step), n.readInt8(i * step + 1), n.readInt8(i * step + 2)) < 40) short++;
      expect(short, 'corners without a direction').toBe(0);
    }
    const flat = (x: unknown): (number | string)[] => (typeof x === 'object' ? Object.values(x!).flatMap(flat) : [x as number]), kept = flat(doc.scenes[0].extras.measures), anew = flat(openFigure(c, true).rig.measures);
    expect(kept.length, id).toBe(anew.length); expect(kept.filter((k, i) => (typeof k === 'number' ? Math.abs(k - (anew[i] as number)) > 2e-6 : k !== anew[i]))).toEqual([]);
  });
  it.each(ROSTER.map((c) => [c.id, c] as const))('%s has consistent moves', (_id, c) => {
    const def = buildFighterDef(c);
    for (const m of Object.values(def.moves)) {
      const len = moveLength(m);
      for (const h of m.hits) { expect(h.at + h.dur, m.id).toBeLessThanOrEqual(len); expect(h.box.x1).toBeGreaterThan(h.box.x0); expect(h.box.y1).toBeGreaterThan(h.box.y0); }
      if (m.projectile) expect(m.projectile.at).toBeLessThan(len);
      if (m.counterInto) expect(def.moves[m.counterInto], m.id).toBeDefined();
      // the fury of a boss comes from the rules, nobody pays for it or picks it from the move list
      if (m.kind === 'special' && m.id !== 'fury') { expect(m.cost).toBeGreaterThan(0); expect(m.cost).toBeLessThanOrEqual(100); expect(m.info).toBeTruthy(); }
    }
    for (const r of def.routes) { expect(r.name).toBeTruthy(); expect(r.seq.length).toBeGreaterThan(1); if (r.ender) expect(def.moves[r.ender.id]).toBeDefined(); }
  });
  it('does not put quotations into anyone’s mouth', () => {
    expect(ROSTER.flatMap((c) => [c.tagline, c.description]).join('\n')).not.toMatch(/[„“”«»"]/);
    // the narrator may read out signs, but nobody speaks
    for (const line of STORY.flatMap((s) => [...s.before, ...s.after])) expect(line).not.toMatch(/\b(sag|ruf|rief|mein|antwort|erklär|flüster|behaupt|versprich|versprach)\w*[^.!?]{0,60}[„"«»]/i);
  });
});

describe('arenas and story', () => {
  it('every arena has its picture and its own module', () => {
    expect(ARENAS).toHaveLength(6);
    for (const a of ARENAS) { expect(existsSync(asset(`assets/ui/arena_${a.id}.webp`)), a.id).toBe(true); expect(existsSync(new URL(`../../src/game/arenas/${a.id}.ts`, import.meta.url)), a.id).toBe(true); }
  });
  it('every chapter refers to existing characters and places', () => {
    for (const c of STORY) { expect(ROSTER.some((r) => r.id === c.opponent), c.opponent).toBe(true); expect(ARENAS.some((a) => a.id === c.arena), c.arena).toBe(true); expect(c.before.length).toBeGreaterThan(0); expect(c.after.length).toBeGreaterThan(0); }
  });
});

describe('assets', () => {
  const list = (dir: string): string[] => readdirSync(asset(dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? list(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  // Story-Editor-Assets liegen als Base64 unter brand/assets/** (Connector kann keine Binärdateien pushen)
  const brandList = (dir: string): string[] => readdirSync(new URL(`../../brand/${dir}`, import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? brandList(`${dir}/${e.name}`) : [`${dir}/${e.name.replace(/\.b64(\.\d{3})?$/, '')}`]));
  const files = [...new Set([...list('assets'), ...brandList('assets')])];
  const bytes = (f: string) => { if (existsSync(asset(f))) return readFileSync(asset(f)); const all = readdirSync(new URL(`../../brand/${f.split('/').slice(0, -1).join('/')}`, import.meta.url)).filter((n) => n.startsWith(`${f.split('/').at(-1)}.b64`)).sort(); const parts = all.some((n) => n.endsWith('.b64')) ? all.filter((n) => n.endsWith('.b64')) : all; return Buffer.from(parts.map((n) => readFileSync(new URL(`../../brand/${f.split('/').slice(0, -1).join('/')}/${n}`, import.meta.url), 'utf8')).join(''), 'base64'); };
  const avatarModels = BODIES.flatMap((body) => FACES.map((_, face) => avatarConfig({ ...DEFAULT_AVATAR, body, face }).model));
  const avatarTextures = new Set([
    'brow_eyebrow001', 'eye_brown', 'lashes', 'teeth', 'shoes', 'fabric_normal',
    ...BODIES.flatMap((body) => SKIN_COLORS.map((_, skin) => { const { look } = avatarConfig({ ...DEFAULT_AVATAR, body, skin }); return `skin_${'skin' in look ? look.skin : ''}`; })),
    ...HAIR.filter(Boolean).map((h) => `hair_${h}`),
    ...CUTS.flatMap((_, i) => ['suit_mask', 'suit_detail'].map((name) => `${name}${i ? `_${i}` : ''}`)),
  ].map((n) => `assets/textures/${n}.webp`));
  const rocketAsset = (f: string) => f.startsWith('assets/rocket/');
  const storyAsset = (f: string) => f.startsWith('assets/story/') || avatarTextures.has(f), cityAsset = (f: string) => /^assets\/(world|shops)\//.test(f), carAsset = (f: string) => f.startsWith('assets/cars/'), robotAsset = (f: string) => f.startsWith('assets/robot/'), signalAsset = (f: string) => f.startsWith('assets/signal/'), formAsset = (f: string) => f.startsWith('assets/form/'), clockAsset = (f: string) => f.startsWith('assets/worldclock/'), groundAsset = (f: string) => f.startsWith('assets/ground/'), taxiAsset = (f: string) => f.startsWith('assets/taxi/'), workersAsset = (f: string) => f.startsWith('assets/workers/'), dronesAsset = (f: string) => f.startsWith('assets/drones/'), houseAsset = (f: string) => f.startsWith('assets/houses/'), worksAsset = (f: string) => f.startsWith('assets/works/'), plazaAsset = (f: string) => f.startsWith('assets/plaza/'), festAsset = (f: string) => f.startsWith('assets/fest/'), voteAsset = (f: string) => f.startsWith('assets/vote/'), holeAsset = (f: string) => f.startsWith('assets/hole/'), dealAsset = (f: string) => f.startsWith('assets/deal/'), officeAsset = (f: string) => f.startsWith('assets/office/'), taleAsset = (f: string) => f.startsWith('assets/tale/'), nightAsset = (f: string) => f.startsWith('assets/night/'), posterAsset = (f: string) => f.startsWith('assets/posters/'), domesAsset = (f: string) => f.startsWith('assets/domes/'), fountainAsset = (f: string) => f.startsWith('assets/fountain/'), photoAsset = (f: string) => f.startsWith('assets/ui/berlin/'), underAsset = (f: string) => f.startsWith('assets/under/'), skyAsset = (f: string) => f.startsWith('assets/sky/'), peopleAsset = (f: string) => f.startsWith('assets/people/'), heroAsset = (f: string) => f.startsWith('assets/heroes/') || f.startsWith('assets/ui/hero_');
  it('every file is listed in the asset register', () => {
    const doc = readFileSync(new URL('../../ASSET_REGISTER.md', import.meta.url), 'utf8');
    const globs = [...doc.matchAll(/`(assets\/[^`]*\*[^`]*)`/g)].map(([, p]) => new RegExp(`^${p.replaceAll('.', '\\.').replaceAll('*', '[^/]*')}$`));
    const missing = files.filter((f) => !doc.includes(f) && !globs.some((p) => p.test(f)));
    expect(missing).toEqual([]);
  });
  it('a link to one of them knows the name it has in the finished game', () => { expect(readdirSync(new URL('../../src/', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && /(?:href|src)="assets\//.test(readFileSync(new URL(`../../src/${f.replaceAll('\\', '/')}`, import.meta.url), 'utf8')))).toEqual([]); });
  it('knows the width of every picture from its first bytes', () => {
    const wide = (f: string) => widthOf(bytes(f).subarray(0, 32));
    for (const f of files.filter((x) => x.endsWith('.webp') && x.startsWith('assets/textures/'))) expect(storyAsset(f) ? [64, 128, 256, 512, 1024, 2048] : [512, 1024, 2048], f).toContain(wide(f));
    expect(wide('assets/ui/portrait_merz.webp')).toBe(640);
    const head = (kind: string, at: number, bytes: number[]) => { const b = Buffer.alloc(32); b.write(`RIFF....WEBP${kind}`, 'latin1'); b.set(bytes, at); return widthOf(b); };
    expect([head('VP8 ', 26, [0, 4]), head('VP8L', 21, [255, 193, 255, 0]), head('VP8X', 24, [255, 7, 0]), head('ANIM', 24, [255, 7, 0])]).toEqual([1024, 512, 2048, 0]);
  });
  it('stays small enough for a phone connection', () => {
    const size = (l: string[]) => l.reduce((s, f) => s + bytes(f).length, 0) / 1e6;
    // everything together; a fight only loads its two figures and one arena. The last seven of them are sounds and coarser triangles, which every
    // phone had to work out for itself before, right when the menu was to move
    // 0.9.2: one more for the instruments of the new tunes; a file is only fetched for the tune that needs it
    // 0.20: three more for the recordings under the sounds (see below); a place or a car is only fetched once it is to be heard
    expect(size(files.filter((f) => !storyAsset(f) && !cityAsset(f) && !carAsset(f) && !robotAsset(f) && !taxiAsset(f) && !workersAsset(f) && !dronesAsset(f) && !worksAsset(f) && !plazaAsset(f) && !clockAsset(f) && !signalAsset(f) && !formAsset(f) && !groundAsset(f) && !festAsset(f) && !voteAsset(f) && !holeAsset(f) && !dealAsset(f) && !officeAsset(f) && !taleAsset(f) && !nightAsset(f) && !posterAsset(f) && !skyAsset(f) && !underAsset(f) && !domesAsset(f) && !fountainAsset(f) && !rocketAsset(f) && !houseAsset(f) && !photoAsset(f) && !peopleAsset(f) && !heroAsset(f)))).toBeLessThan(44);
    // the city is only loaded by whoever goes there, piece by piece around the player
    expect(size(files.filter(cityAsset))).toBeLessThan(27);
    // the vehicles: the cars in one file and one picture, tram and boats (0.18.0, some 1.2) in another; four more of our own (0.18.0) take 0.9;
    // where every tree and lamp of the larger city stands (0.18.0) takes 0.2, fetched as 0.15 once somebody is in the city
    expect(size(files.filter(carAsset))).toBeLessThan(4.9);
    // the delivery robot (0.19.0), one model and two pictures for all of them, fetched once somebody is in the city
    expect(files.filter(robotAsset).sort()).toEqual(['assets/robot/robot-n.webp', 'assets/robot/robot.glb', 'assets/robot/robot.webp']); expect(size(files.filter(robotAsset))).toBeLessThan(1.4);
    // the robot taxi (0.20.0), fetched once somebody is in the city; the version for close by is left out on low graphics
    expect(files.filter(taxiAsset).sort()).toEqual(['assets/taxi/taxi-near.bin', 'assets/taxi/taxi.bin']); expect(size(files.filter(taxiAsset))).toBeLessThan(1.1);
    // five kinds of robots at work (0.20.0): the shape and two pictures of each, and the megaphone of one of them, fetched once somebody is in the city
    expect(files.filter(workersAsset)).toHaveLength(17); expect(size(files.filter(workersAsset))).toBeLessThan(1.3);
    // the drones, their ports and the presents they bring: each of them is fetched when it is seen for the first time
    expect(files.filter(dronesAsset)).toHaveLength(57); expect(size(files.filter(dronesAsset))).toBeLessThan(2.9);
    // the building sites on Alexanderplatz (0.19.0), fetched by whoever comes near one that is still there
    expect(files.filter(worksAsset).sort()).toEqual(['assets/works/works-n.webp', 'assets/works/works.glb', 'assets/works/works.webp']); expect(size(files.filter(worksAsset))).toBeLessThan(1.9);
    // and what the square gets back there (0.20.0), fetched by whoever comes near
    expect(files.filter(plazaAsset).sort()).toEqual(['own-n.webp', 'own.webp', 'plaza.glb', 'raw-n.webp', 'raw.webp'].map((n) => `assets/plaza/${n}`)); expect(size(files.filter(plazaAsset))).toBeLessThan(5.4);
    // the old traffic light on Potsdamer Platz (0.20.0), fetched with the piece of the city it stands in
    expect(files.filter(signalAsset).sort()).toEqual(['assets/signal/signal-n.webp', 'assets/signal/signal.glb', 'assets/signal/signal.webp']); expect(size(files.filter(signalAsset))).toBeLessThan(1.9);
    // the monument to the unknown form (0.21.0), fetched once somebody comes near the Reichstag
    expect(files.filter(formAsset).sort()).toEqual(['assets/form/form-n.webp', 'assets/form/form.glb', 'assets/form/form.webp']); expect(size(files.filter(formAsset))).toBeLessThan(1.5);
    // the golden piggy bank and the rain of files (0.19.0), models without pictures, fetched by whoever is near when it happens
    expect(files.filter(festAsset)).toEqual(['assets/fest/bear.glb', 'assets/fest/files.glb', 'assets/fest/pig.glb']); expect(size(files.filter(festAsset))).toBeLessThan(4.7);
    // the ram and the door of the vote (0.20.0), fetched by whoever is near one; on LOW the small pictures of the door
    expect(files.filter(voteAsset).sort()).toEqual(['door-low.webp', 'door-n-low.webp', 'door-n.webp', 'door.glb', 'door.webp', 'ram.glb'].map((n) => `assets/vote/${n}`)); expect(size(files.filter(voteAsset))).toBeLessThan(3.2);
    // rocks, earth and gold of the hole in the budget (0.20.0), fetched by whoever is near it; on LOW the small pictures
    expect(files.filter(holeAsset).sort()).toEqual(['bar-low.webp', 'bar.webp', 'earth-n-low.webp', 'earth-n.webp', 'hole.glb', 'layers-low.webp', 'layers.webp', 'rock-low.webp', 'rock-n-low.webp', 'rock-n.webp', 'rock.webp', 'rubble-low.webp', 'rubble.webp'].map((n) => `assets/hole/${n}`)); expect(size(files.filter(holeAsset))).toBeLessThan(3);
    // tables, chandeliers, clock and books of the coalition talks (0.20.0), fetched by whoever comes near; on LOW the small pictures
    expect(files.filter(dealAsset).sort()).toEqual(['deal.glb', ...['book', 'chair', 'clock', 'lamp', 'table'].flatMap((n) => [`${n}-low.webp`, `${n}-n-low.webp`, `${n}-n.webp`, `${n}.webp`])].sort().map((n) => `assets/deal/${n}`)); expect(size(files.filter(dealAsset))).toBeLessThan(3);
    // candleholders, frame and horse of the appointments (0.20.0), fetched by whoever comes near; on LOW the small pictures
    expect(files.filter(officeAsset).sort()).toEqual(['office.glb', ...['frame', 'horse', 'lamp'].flatMap((n) => [`${n}-low.webp`, `${n}-n-low.webp`, `${n}-n.webp`, `${n}.webp`])].sort().map((n) => `assets/office/${n}`)); expect(size(files.filter(officeAsset))).toBeLessThan(2.6);
    // the three of the story of the light, fetched by whoever is near one of them. 1.6 until 0.19.0, when they had no pictures; since they are nearly real (0.20.0)
    // each has a finer model and three pictures. A machine loads either the large or the small ones, so 5.7 or 4.0 of it
    expect(files.filter(taleAsset).sort()).toEqual([...['briefcase', 'bureau', 'cabinet', 'clerk', 'counter', 'entry', 'fuse', 'lantern', 'lever', 'newsdesk', 'press', 'projector', 'revolving', 'room', 'rostrum', 'studio'].flatMap((n) => [`${n}.glb`, ...['', '-n', '-m'].flatMap((p) => [`${n}${p}.webp`, `${n}${p}-low.webp`])]), 'fuse-face.webp', 'lantern-face.webp'].map((n) => `assets/tale/${n}`).sort()); expect(size(files.filter(taleAsset))).toBeLessThan(30.7);
    // the rooms behind the glass of the chancellery (0.21.0), fetched by whoever comes near; on LOW and MEDIUM the small ones
    expect(files.filter(nightAsset).sort()).toEqual(['things-low.webp', 'things.webp', 'walls-low.webp', 'walls.webp'].map((n) => `assets/night/${n}`)); expect(size(files.filter(nightAsset))).toBeLessThan(1.1);
    // the smiling heads of the election posters and how deep they lie (0.21.0), fetched by whoever comes near; on LOW the small ones
    expect(files.filter(posterAsset).sort()).toEqual(['depth-low.webp', 'depth.webp', 'faces-low.webp', 'faces.webp'].map((n) => `assets/posters/${n}`)); expect(size(files.filter(posterAsset))).toBeLessThan(0.5);
    // the hover car with its inside (0.19.0), a model without a picture, fetched some seconds after the city is there
    expect(files.filter(skyAsset)).toEqual(['assets/sky/airship.glb', 'assets/sky/glider.glb']); expect(size(files.filter(skyAsset))).toBeLessThan(4.7);
    // the underground train and what stands on the platforms (0.19.0), models without pictures, fetched by whoever comes near a station
    expect(files.filter(underAsset)).toEqual(['assets/under/band.glb', 'assets/under/platform.glb', 'assets/under/train.glb']); expect(size(files.filter(underAsset))).toBeLessThan(4.7);
    // the city from above while it loads (0.19.0): one picture of all of it, and fine pieces for whoever comes near; how large each may be stands in loadingMap.test
    expect(files.filter(photoAsset)).toHaveLength(61); expect(size(files.filter(photoAsset))).toBeLessThan(6.5);
    // the figures on the houses of Gendarmenmarkt (0.19.0), fetched by whoever comes to the square; on LOW only the model and the small sheets, 2.4 of it
    expect(files.filter(domesAsset).sort()).toEqual(['assets/domes/figures.glb', ...['religion', 'virtue', 'muse', 'faith', 'seated'].flatMap((n) => [`assets/domes/${n}.webp`, `assets/domes/${n}-low.webp`])].sort()); expect(size(files.filter(domesAsset))).toBeLessThan(4.8);
    // the fountain on Alexanderplatz (0.19.0), fetched by whoever comes to the square; on LOW only the model and the two small sheets, 1.6 of it
    expect(files.filter(fountainAsset).sort()).toEqual(['band-fine.webp', 'band-low.webp', 'band.webp', 'fountain.glb', 'light-low.webp', 'light.webp'].map((n) => `assets/fountain/${n}`)); expect(size(files.filter(fountainAsset))).toBeLessThan(4.6);
    // the surfaces of all houses (0.20.0), one of the two pictures is fetched once somebody is in the city: the small one on a phone. And their doors, lamps, chimneys and machines: the models with a sheet of pictures
    expect(files.filter(houseAsset).sort()).toEqual(['parts-skin.webp', 'parts.bin', 'parts.webp', 'walls-s.webp', 'walls.webp'].map((n) => `assets/houses/${n}`)); expect(size(files.filter(houseAsset))).toBeLessThan(5.4); expect(size(files.filter((f) => f.startsWith('assets/houses/parts')))).toBeLessThan(1.4); expect(size(['assets/houses/walls-s.webp'])).toBeLessThan(0.8);
    // the surfaces of the ground (0.20.0), fetched with the city. HIGH and ULTRA take the fine ones, everything below the others
    const fine = ['cobble', 'mosaic', 'plate', 'tar'].map((n) => `assets/ground/${n}-fine.webp`), plain = ['cobble', 'grit', 'mosaic', 'plate', 'tar'].map((n) => `assets/ground/${n}.webp`);
    expect(files.filter(groundAsset).sort()).toEqual([...fine, ...plain].sort()); expect(size(fine)).toBeLessThan(2.8); expect(size(plain)).toBeLessThan(1.3);
    // the World Clock (0.20.0), fetched by whoever comes to the square; on LOW 3.1 of it
    expect(files.filter(clockAsset).sort()).toEqual(['clock.glb', 'figures.bin', 'light-low.webp', 'light.webp', 'names-low.webp', 'names.webp'].map((n) => `assets/worldclock/${n}`)); expect(size(files.filter(clockAsset))).toBeLessThan(4.2);
    // the space port (0.21.0): the site for whoever comes near it, each part only where it lies, the suit for whoever wears it
    expect(files.filter(rocketAsset).sort()).toEqual(['arm.glb', 'barrel.glb', 'barrier.glb', 'box.glb', 'capsule.glb', 'clouds.webp', 'crate.glb', 'dish.glb', 'engine.glb', 'gear.glb', 'hangar.glb', 'helmet.glb', 'oxygen.glb', 'panel.glb', 'pixel.json', 'port.glb', 'power.glb', 'pump.glb', 'rack.glb', 'rocket.glb', 'suit.glb', 'terminal.glb', 'tower.glb', 'truck.glb'].map((f) => `assets/rocket/${f}`)); expect(size(files.filter(rocketAsset))).toBeLessThan(19.5);
    // and so are those who walk there. A phone gets no higher than MEDIUM by itself, which only takes the first twelve; all of them are for HIGH and ULTRA
    const later = CAST.slice(12).map((p) => `assets/people/${p.id}.glb`);
    expect(size(files.filter((f) => peopleAsset(f) && !later.includes(f)))).toBeLessThan(7);
    expect(size(files.filter(peopleAsset))).toBeLessThan(10);
    // of the finished heroes only the one is loaded that somebody has chosen; their faces, some 60 kB each, come with the choice.
    // Made for eleven: the six of fantasy and cyber take about 17, a figure of the circus half as much as one of those
    expect(size(files.filter(heroAsset))).toBeLessThan(26);
    for (const f of files.filter(heroAsset)) expect(size([f]), f).toBeLessThanOrEqual(3);
    // The optional editor does not load all variants. Limit its total footprint and each selectable GLB.
    expect(size(files.filter(storyAsset))).toBeLessThan(15);
    for (const f of avatarModels) expect(size([f]), f).toBeLessThan(2.1);
    // 6.5 until 0.20. Recordings need more than computed noise: rain that was recorded does not come round after seven seconds, and it has more in it than one filter lets through
    expect(size(files.filter((f) => f.startsWith('assets/audio/')))).toBeLessThan(10);
    for (const c of ROSTER) expect(size(files.filter((f) => f === c.model || f.includes(`/sculpt_${c.id}_`))), c.id).toBeLessThan(2.3);
    expect(size(files.filter((f) => f.startsWith('assets/textures/env/')))).toBeLessThan(3);
  });
  it('contains no figure and no texture that the game does not use', () => {
    const look = ROSTER.map((c) => JSON.stringify(c.look)).join(), src = readdirSync(new URL('../../src/game', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(`../../src/game/${f}`, import.meta.url), 'utf8')).join();
    const used = (f: string) => { const n = f.split('/').at(-1)!.replace(/\.webp$/, ''), bare = n.replace(/^(skin|eye|brow|hair|x)_/, '').replace(/_[cmnr]$/, ''); return n.startsWith('sculpt_') ? ROSTER.some((c) => n.startsWith(`sculpt_${c.id}_`)) : look.includes(bare) || src.includes(n) || src.includes(bare); };
    expect(files.filter((f) => f.startsWith('assets/textures/') && !avatarTextures.has(f) && !used(f))).toEqual([]);
    for (const f of avatarTextures) expect(files, f).toContain(f);
    expect(files.filter((f) => f.endsWith('.glb') && !peopleAsset(f) && !carAsset(f) && !robotAsset(f) && !worksAsset(f) && !plazaAsset(f) && !festAsset(f) && !voteAsset(f) && !holeAsset(f) && !dealAsset(f) && !officeAsset(f) && !skyAsset(f) && !underAsset(f) && !taleAsset(f) && !nightAsset(f) && !domesAsset(f) && !fountainAsset(f) && !rocketAsset(f) && !signalAsset(f) && !formAsset(f) && !clockAsset(f)).sort()).toEqual([...ROSTER.map((c) => c.model), ...HEROES.map((h) => heroConfig(h).model), ...avatarModels, 'assets/characters/hands.glb'].sort());
  });
  it('has everybody of the city, and their moves as long as the game takes them for', () => {
    expect(files.filter(peopleAsset).sort()).toEqual(['LICENSE.txt', 'blows.bin', 'moves_f.bin', 'moves_m.bin', ...CAST.map((p) => `${p.id}.glb`)].map((f) => `assets/people/${f}`).sort());
    // a rotation of four numbers for every bone and the place of the hips, two bytes each
    for (const sex of ['f', 'm'] as const) expect(bytes(`assets/people/moves_${sex}.bin`).length, sex).toBe(CLIPS.reduce((s, c) => s + MOVES[sex][c].frames, 0) * (BONES.length * 8 + 6));
  });
  it('the server counts fights of every figure there is', () => {
    const known = /export const FIGHTERS = \[([^\]]+)\]/.exec(readFileSync(new URL('../../server/src/validate.js', import.meta.url), 'utf8'))![1];
    for (const id of [...CHARACTER_IDS, STORY_HERO]) expect(known, id).toContain(`'${id}'`);
  });
  it('the manifest points to existing icons', () => {
    const m = JSON.parse(readFileSync(asset('manifest.webmanifest'), 'utf8')) as { icons: { src: string; sizes: string }[] };
    expect(m.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    // logo and icons lie as text in brand/, the build makes the pictures from them
    const config = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');
    for (const i of m.icons) { const from = new RegExp(`'${i.src.slice(2)}': '(.+?)'`).exec(config); expect(from, i.src).not.toBeNull(); expect(existsSync(new URL(`../../${from![1]}`, import.meta.url)), i.src).toBe(true); }
  });
});
