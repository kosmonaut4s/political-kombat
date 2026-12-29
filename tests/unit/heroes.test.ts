import { existsSync, readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { SCENE_ANIMS, sceneClip } from '@/game/animation/clips';
import { DANCES, STAND_IN } from '@/game/animation/life';
import { motion, motionLength, sampleMotion } from '@/game/animation/motion';
import { POSE_SIZE, sampleClip } from '@/game/animation/pose';
import { STANCES } from '@/game/animation/stances';
import { CharacterModel } from '@/game/characters/CharacterModel';
import { buildFighterDef } from '@/game/characters/derive';
import { type Hero, HEROES } from '@/game/characters/heroes';
import { STAT_BUDGET } from '@/game/characters/roster';
import { appearance, avatarConfig, DEFAULT_AVATAR, sanitizeAvatar, STORY_HERO } from '@/game/characters/storyAvatar';
import { MANNERS } from '@/game/cinematic/manners';
import { moveLength } from '@/game/combat/baseMoves';
import { LOOKS, lookOf } from '@/game/effects/skills/looks';
import { widthOf } from '@/game/engine/assets';
import { PROFILES } from '@/game/rendering/quality';
import { openFigure } from './figure';
import { readMotion } from './stage';

/** The finished heroes: what their entries say, and whether their models keep to the contract in CHARACTER_SYSTEM.md. */
const FINGERS = ['index', 'middle', 'pinky', 'ring', 'thumb'].flatMap((f) => [1, 2, 3].flatMap((k) => ['l', 'r'].map((s) => `${f}_0${k}_${s}`)));
const BONES = [...'Root pelvis thigh_l calf_l foot_l ball_l thigh_r calf_r foot_r ball_r spine_01 spine_02 spine_03 clavicle_l clavicle_r upperarm_l lowerarm_l hand_l upperarm_r lowerarm_r hand_r neck_01 head'.split(' '), ...FINGERS];
const each = HEROES.map((h) => [h.id, h] as const), figure = (h: Hero) => avatarConfig({ ...DEFAULT_AVATAR, hero: h.id }), pose = new Float32Array(POSE_SIZE);

interface Doc {
  nodes: { name: string; mesh?: number; skin?: number; children?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[]; extras?: { height?: number; swing?: number[] } }[];
  meshes: { extras?: { targetNames?: string[] }; primitives: { attributes: Record<string, number>; indices: number; material: number; extras?: { levels?: { indices: number; off: number }[] } }[] }[];
  materials: { alphaMode?: string; extensions?: { KHR_materials_emissive_strength?: { emissiveStrength: number } } }[];
  accessors: { bufferView: number; count: number; componentType: number }[]; bufferViews: { byteOffset: number; byteLength: number; byteStride?: number }[];
  images?: { bufferView: number; mimeType: string }[]; skins: { joints: number[] }[]; scenes: { extras?: { measures?: unknown } }[]; animations?: unknown;
}
function model(h: Hero) {
  const path = figure(h).model, url = new URL(`../../public/${path}`, import.meta.url);
  if (!existsSync(url)) throw new Error(`${path} is not there yet: python tools/characters/heroes/pack.py <raw.glb> public/${path}, then npm run assets:figures -- ${h.id}`);
  const glb = readFileSync(url), size = glb.readUInt32LE(12), doc = JSON.parse(glb.toString('utf8', 20, 20 + size)) as Doc;
  return { glb, doc, view: (i: number) => { const v = doc.bufferViews[i]; return glb.subarray(28 + size + v.byteOffset, 28 + size + v.byteOffset + v.byteLength); } };
}

beforeAll(() => { readMotion(); });

describe('heroes', () => {
  it('are different from each other', () => {
    expect(HEROES.length).toBeGreaterThanOrEqual(5);
    for (const k of ['id', 'name', 'tagline', 'description', 'accent'] as const) expect(new Set(HEROES.map((h) => h[k])).size, k).toBe(HEROES.length);
    expect(new Set(HEROES.flatMap((h) => h.specials.map((m) => m.name))).size).toBe(HEROES.length * 3);
    expect(HEROES.filter((h) => h.fantasy).length).toBeGreaterThanOrEqual(3);
    // the choice writes one kind above a card: who is of the circus is not of fantasy as well
    expect(HEROES.filter((h) => h.circus && h.fantasy).map((h) => h.id)).toEqual([]);
  });
  it('of the circus do not hold one arm out straight', () => {
    // CHARACTER_SYSTEM.md, the circus figures. Nothing they show does it, with the recordings or with what is drawn in their place: not their own gestures,
    // not what they show in place of the raised fist of every story hero, and not the winner of their finisher, who points when the floor opens
    for (const h of HEROES.filter((x) => x.circus)) {
      const c = figure(h), m = { ...MANNERS[c.id], ...c.manner };
      expect(c.manner, h.id).toBeDefined(); expect(h.finisher.kind, h.id).not.toBe('trapdoor');
      for (const g of [c.intro, c.victory, c.defeat, ...m.rest, ...m.fidget, ...m.present, m.taunt]) for (const shown of [g, STAND_IN[g] ?? g]) expect(['salute', 'fistup', 'point', 'wave'], `${h.id}: ${g}`).not.toContain(shown);
    }
  });
  it.each(each)('%s is complete and fair', (_id, h) => {
    expect(h.id).toMatch(/^[a-z]+$/);
    expect(Object.values(h.stats).reduce((a, b) => a + b, 0)).toBe(STAT_BUDGET);
    for (const v of Object.values(h.stats)) { expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(10); }
    expect(h.specials.map((m) => m.id)).toEqual(['sp0', 'sp1', 'sp2']);
    for (const c of [h.accent, h.accent2, h.finisher.color]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    for (const m of h.specials) { expect(lookOf(m)?.world ?? lookOf(m)?.hit, `${m.name}: nothing is seen at the contact`).toBeDefined(); expect(m.info).toBeTruthy(); expect(m.cost).toBeGreaterThan(0); expect(m.cost).toBeLessThanOrEqual(100); }
    expect(LOOKS[h.finisher.look]?.hit ?? LOOKS[h.finisher.look]?.world, h.finisher.name).toBeDefined();
    expect(STANCES[h.stance], h.stance).toBeDefined();
    for (const id of [h.intro, h.victory, h.defeat]) {
      expect(!!motion(id) || SCENE_ANIMS.includes(id) || id in DANCES, `gesture ${id}`).toBe(true);
      if (!(id in DANCES)) expect(SCENE_ANIMS, `${id} without the recordings`).toContain(STAND_IN[id] ?? id);
    }
    for (const m of Object.values(buildFighterDef(figure(h)).moves)) for (const hit of m.hits) expect(hit.at + hit.dur, m.id).toBeLessThanOrEqual(moveLength(m));
  });
});

describe('the abilities of the heroes', () => {
  // some looks are made for the last blow of a match and only begin with the contact
  it.each(each)('something is seen of everything %s does before it hits', (_id, h) => { expect(h.specials.filter((m) => { const l = lookOf(m)!; return !(l.world ?? l.cast ?? l.flight); }).map((m) => `${m.name}: the look ${m.look} only begins with the contact`)).toEqual([]); });
});

describe('a hero as the own figure', () => {
  it('is only taken when there is one of that name', () => {
    for (const h of HEROES) expect(sanitizeAvatar({ hero: h.id })).toEqual({ ...DEFAULT_AVATAR, hero: h.id });
    for (const hero of ['', 'nobody', '../baer', 'merz', 3, null, ['baer'], { id: 'baer' }]) expect(sanitizeAvatar({ hero })).toEqual(DEFAULT_AVATAR);
  });
  it('leaves everything as it was that was saved before there were heroes', () => {
    const old = { body: 'female', name: 'Die Stern', face: 2, hair: 4, hairColor: 3, skin: 2, cut: 1, outfitColor: 5 };
    expect(sanitizeAvatar(old)).toEqual(old); expect('hero' in sanitizeAvatar(old)).toBe(false);
    expect(avatarConfig(sanitizeAvatar(old)).model).toBe('assets/story/female-2.glb'); expect(appearance(sanitizeAvatar(old))).toBe('female:2:4:3:2:1:5');
    // and who goes back to their own figure finds it unchanged
    const { hero, ...own } = sanitizeAvatar({ ...old, hero: HEROES[0].id }); expect(hero).toBe(HEROES[0].id); expect(own).toEqual(old);
  });
  it('keeps its own materials when another quality level is chosen during a fight', async () => {
    const mats = { byName: {}, textures: [] }, m = Object.assign(Object.create(CharacterModel.prototype) as object, { config: figure(HEROES[0]), outfit: 0, mats }) as unknown as CharacterModel;
    const change = await m.change(PROFILES.LOW); change.wear(); change.drop();
    expect((m as unknown as { mats: unknown }).mats).toBe(mats);
  });
  it.each(each)('%s keeps the id that story, streets and films know', (id, h) => {
    expect(figure(h)).toMatchObject({ id: STORY_HERO, name: h.name, model: `assets/heroes/${id}.glb`, look: { own: true }, stats: h.stats, specials: h.specials });
    expect(appearance({ ...DEFAULT_AVATAR, hero: id })).not.toBe(appearance(DEFAULT_AVATAR));
  });
});

describe('the models of the heroes', () => {
  it.each(each)('%s has the skeleton of the game', (_id, h) => {
    const { doc } = model(h), names = doc.nodes.map((n) => n.name), [{ joints }] = doc.skins, extra = doc.nodes.slice(BONES.length, joints.length);
    expect(doc.skins).toHaveLength(1); expect(joints).toEqual(joints.map((_, i) => i)); expect(names.slice(0, BONES.length)).toEqual(BONES);
    // all movement starts from joints that are not turned
    for (const n of doc.nodes) expect(n.rotation ?? n.scale ?? n.matrix, n.name).toBeUndefined();
    for (const b of extra) { expect(b.name).toMatch(/^x_/); if (b.extras?.swing) { expect(b.extras.swing).toHaveLength(5); expect(b.extras.swing[3]).toBeGreaterThan(0); } }
    for (const n of doc.nodes.slice(0, BONES.length)) expect(n.extras?.swing, n.name).toBeUndefined();
    const height = doc.nodes.at(-1)!.extras!.height!; expect(height).toBeGreaterThan(1.4); expect(height).toBeLessThan(2.3);
  });
  it.each(each)('%s keeps to its budget and brings all its parts', (_id, h) => {
    const { glb, doc, view } = model(h), parts = doc.nodes.filter((n) => n.mesh !== undefined), forms = new Set(doc.meshes.flatMap((m) => m.extras?.targetNames ?? []));
    expect(glb.length).toBeLessThanOrEqual(3e6); expect(parts.length).toBeLessThanOrEqual(9); expect(doc.animations).toBeUndefined();
    expect(doc.meshes.reduce((n, m) => n + doc.accessors[m.primitives[0].indices].count / 3, 0)).toBeLessThanOrEqual(45_000);
    expect([...forms], 'forms of the face').toEqual(expect.arrayContaining(['blink', 'open'])); for (const f of forms) expect(['angry', 'pain', 'smile', 'blink', 'open']).toContain(f);
    expect(new Set(parts.map((n) => n.name)).size).toBe(parts.length);
    for (const n of parts) {
      const { primitives } = doc.meshes[n.mesh!], [{ attributes: a, material }] = primitives, look = doc.materials[material];
      expect(n.name).toMatch(/^m_\w+$/); expect(n.skin, n.name).toBe(0); expect(primitives, n.name).toHaveLength(1);
      expect(Object.keys(a), n.name).toEqual(expect.arrayContaining(['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0'])); expect(a.TANGENT, n.name).toBeUndefined();
      const w = view(doc.accessors[a.WEIGHTS_0].bufferView), j = view(doc.accessors[a.JOINTS_0].bufferView); let bad = 0;
      for (let i = 0; i < w.length; i += 4) if (w[i] + w[i + 1] + w[i + 2] + w[i + 3] !== 255) bad++;
      expect(bad, `${n.name}: corners whose weights do not add up`).toBe(0); expect(j.reduce((x, y) => Math.max(x, y), 0), n.name).toBeLessThan(doc.skins[0].joints.length);
      if (look.alphaMode === 'BLEND') expect(n.name).toMatch(/^m_(brows|lashes)/);
      for (const [k, v] of Object.entries(look.extensions ?? {})) { expect(k).toBe('KHR_materials_emissive_strength'); expect((v as { emissiveStrength: number }).emissiveStrength).toBeLessThanOrEqual(4); }
    }
    const wide = (doc.images ?? []).map((i) => { expect(i.mimeType).toBe('image/webp'); return widthOf(view(i.bufferView).subarray(0, 32)); });
    for (const w of wide) { expect(w).toBeGreaterThan(0); expect(w).toBeLessThanOrEqual(2048); } expect(wide.filter((w) => w > 1024).length, 'large pictures').toBeLessThanOrEqual(1);
  });
  it.each(each)('the file of %s holds what no device should have to work out (if not: npm run assets:figures)', (id, h) => {
    const { doc, view } = model(h); let whole = 0, coarse = 0;
    for (const { primitives: [p] } of doc.meshes) {
      const corners = doc.accessors[p.attributes.POSITION].count; expect(p.extras?.levels, id).toBeDefined();
      const counts = [p.indices, ...p.extras!.levels!.map((l) => l.indices)].map((i) => doc.accessors[i].count); whole += counts[0]; coarse += counts.at(-1)!;
      for (let i = 1; i < counts.length; i++) { expect(counts[i] % 3).toBe(0); expect(counts[i]).toBeLessThan(counts[i - 1] * 0.81); }
      for (const { indices, off } of p.extras!.levels!) { expect(off).toBeGreaterThan(0); const { componentType, bufferView } = doc.accessors[indices], b = view(bufferView), step = componentType === 5125 ? 4 : 2; for (let i = 0; i < b.length; i += step) if ((step === 4 ? b.readUInt32LE(i) : b.readUInt16LE(i)) >= corners) throw new Error(`${id}: a level uses a corner that is not there`); }
      const n = view(doc.accessors[p.attributes.NORMAL].bufferView); let short = 0;
      for (let i = 0; i < corners; i++) if (Math.hypot(n.readInt8(i * 4), n.readInt8(i * 4 + 1), n.readInt8(i * 4 + 2)) < 40) short++;
      expect(short, 'corners without a direction').toBe(0);
    }
    expect(coarse, 'triangles from across the square').toBeLessThan(whole * 0.5);
    const flat = (x: unknown): (number | string)[] => (typeof x === 'object' ? Object.values(x!).flatMap(flat) : [x as number]), kept = flat(doc.scenes[0].extras?.measures ?? {}), anew = flat(openFigure(figure(h), true).rig.measures);
    expect(kept.length, 'measures').toBe(anew.length); expect(kept.filter((k, i) => (typeof k === 'number' ? Math.abs(k - (anew[i] as number)) > 2e-6 : k !== anew[i]))).toEqual([]);
  });
  it.each(each)('%s stands and walks on the ground, with the hands outside of the body', (_id, h) => {
    model(h);
    const { rig, root, meshes } = openFigure(figure(h)), { pos, turn } = rig.joints, v = new Vector3(), wrong: string[] = [];
    // lowest point of both shoes as the movement knows them
    const sole = () => Math.min(...(['l', 'r'] as const).flatMap((s) => ([['foot', rig.limbs!.sole[s].foot], ['ball', rig.limbs!.sole[s].toe]] as const).flatMap(([b, l]) => l.map((x) => v.copy(x).applyQuaternion(turn.get(`${b}_${s}`)!).add(pos.get(`${b}_${s}`)!).y))));
    const check = (where: string, flies = false) => {
      const y = sole(); if (y < -0.025 || (!flies && y > 0.025)) wrong.push(`${where}: soles at ${(y * 100).toFixed(1)} cm`);
      for (const s of ['l', 'r']) { const deep = rig.trunk!.clear(rig.joint(`hand_${s}`), 0, v); if (deep > 0.05) wrong.push(`${where}: wrist ${s} ${(deep * 100).toFixed(1)} cm in the body`); }
    };
    const still = (where: string) => {
      rig.settle(); rig.apply(pose); check(where);
      // and as it is drawn: the skin itself, without wings and tails
      root.updateMatrixWorld(true); let low = Infinity;
      for (const m of meshes) if (!/^m_(x_|hair)/.test(m.name)) for (let i = 0; i < m.geometry.attributes.position.count; i++) low = Math.min(low, m.applyBoneTransform(i, v.fromBufferAttribute(m.geometry.attributes.position, i)).y);
      if (Math.abs(low) > 0.03) wrong.push(`${where}: the lowest point of the skin is at ${(low * 100).toFixed(1)} cm`);
    };
    sampleClip(pose, sceneClip('stand', h.stance), 0); still('standing');
    pose.set(STANCES[h.stance]); still('guard');
    // `brisk` and `run` are how the figure gets through Berlin, `level` is how it comes to a fight
    for (const [id, flies] of [['brisk', false], ['level', false], ['run', true]] as const) {
      const m = motion(id)!; rig.settle();
      for (let t = 0; t < motionLength(m); t += 1 / 60) { sampleMotion(pose, m, t); rig.apply(pose, 1 / 60); check(`${id} at ${t.toFixed(2)} s`, flies); }
    }
    expect(wrong).toEqual([]);
  });
});
