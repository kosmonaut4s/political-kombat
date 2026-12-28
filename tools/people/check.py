"""
Looks at the finished files the way the game does: only <id>.glb, moves_<sex>.bin and src/world/people/cast.ts, and world = parent * local.

  blender --background --factory-startup --python tools/people/check.py -- numbers [m1 f1 ...]
  blender --background --factory-startup --python tools/people/check.py -- picture <file.png> <turn in degrees> <id>:<clip>:<seconds>[:far] ...
"""
import json, math, os, re, sys, tempfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); FILES = os.path.join(ROOT, 'public', 'assets', 'people')
WHAT, *REST = sys.argv[sys.argv.index('--') + 1:]
ts = open(os.path.join(ROOT, 'src', 'world', 'people', 'cast.ts'), encoding='utf8').read()
words = lambda name: re.findall(r"'([^']+)'", re.search(f'const {name}' + r'[^=]*= \[([^\]]*)\]', ts)[1])
CLIPS, BONES = words('CLIPS'), words('BONES'); PARENT = [int(n) for n in re.search(r'const PARENT[^=]*= \[([^\]]*)\]', ts)[1].split(',')]; RATE = int(re.search(r'const RATE = (\d+)', ts)[1])
CAST = re.findall(r"id: '(\w+)', sex: '(\w)'", ts)
MOVES = {s: [tuple(map(float, p)) for p in re.findall(r'\[([\d.]+), ([\d.]+)\]', re.search(rf'  {s}: moves\((.*)\)', ts)[1])] for s in 'fm'}

def bone(q, p):
    """4 x 4 from a rotation x, y, z, w and a place"""
    x, y, z, w = q; m = np.eye(4)
    m[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]; m[:3, 3] = p; return m

class Someone:
    def __init__(self, who):
        self.sex = dict(CAST)[who]; b = open(f'{FILES}/{who}.glb', 'rb').read(); n = int.from_bytes(b[12:16], 'little'); doc = json.loads(b[20:20 + n]); data = b[28 + n:]
        def get(i):
            a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; kind = {5120: 'i1', 5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]; per = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
            step = v.get('byteStride', per * np.dtype(kind).itemsize) // np.dtype(kind).itemsize; out = np.frombuffer(data, kind, step * a['count'], v['byteOffset']).reshape(-1, step)[:, :per]
            return out / np.iinfo(kind).max if a.get('normalized') else out
        skin = doc['skins'][0]; names = [doc['nodes'][j]['name'] for j in skin['joints']]; assert names == ['Bip01 ' + n for n in BONES], names
        for b, j in enumerate(skin['joints']):
            for c in doc['nodes'][j].get('children', []): assert PARENT[skin['joints'].index(c)] == b
        self.offset = [doc['nodes'][j]['translation'] for j in skin['joints']]; self.inverse = get(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
        self.mesh = {m['name']: (m['primitives'][0]['attributes'], get(m['primitives'][0]['indices']).reshape(-1, 3)) for m in doc['meshes']}
        a = self.mesh['near'][0]; self.at, self.uv, self.joint, self.weight, self.normal = (get(a[k]) for k in ('POSITION', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0', 'NORMAL'))
        v = doc['bufferViews'][doc['images'][0]['bufferView']]; self.webp = data[v['byteOffset']:v['byteOffset'] + v['byteLength']]
        self.raw = np.frombuffer(open(f'{FILES}/moves_{self.sex}.bin', 'rb').read(), '<i2').reshape(-1, len(BONES) * 4 + 3); assert len(self.raw) == sum(round(s * RATE) + 1 for s, _ in MOVES[self.sex])
    def world(self, clip, frame):
        i = CLIPS.index(clip); row = self.raw[sum(round(s * RATE) + 1 for s, _ in MOVES[self.sex][:i]) + frame]; hips = row[-3:] / 1000; out = []
        for b, p in enumerate(PARENT): m = bone(row[b * 4:b * 4 + 4] / 32767, self.offset[b] if p >= 0 else hips); out.append(out[p] @ m if p >= 0 else m)
        return np.array(out)
    def skin(self, world):
        m = world @ self.inverse; return sum(self.weight[:, k, None] * (np.einsum('nij,nj->ni', m[self.joint[:, k], :3, :3], self.at) + m[self.joint[:, k], :3, 3]) for k in range(4))
    def frames(self, clip): return round(MOVES[self.sex][CLIPS.index(clip)][0] * RATE)

def numbers(ids):
    B = {n: i for i, n in enumerate(BONES)}; bad = 0
    for who in ids:
        s = Someone(who); line = []
        for i, clip in enumerate(CLIPS):
            n = s.frames(clip); step = MOVES[s.sex][i][1] / n; low, slide = [], []; w = np.array([s.world(clip, f) for f in range(n + 1)]); p = w[:, :, :3, 3]
            # how suddenly a bone changes its way at the seam, next to the most sudden change within the clip
            turn = np.linalg.norm(np.roll(p[:n], -1, 0) - 2 * p[:n] + np.roll(p[:n], 1, 0), axis=2).max(1); seam = max(turn[0], turn[-1]) / turn[1:-1].max(); assert np.abs(w[0] - w[n]).max() < 1e-3
            up = p[:, B['Head'], 1] - p[:, B['Pelvis'], 1]
            if up.min() < 0.45: bad += 1; print('  !', who, clip, 'is not upright', up.min().round(2))
            if clip in ('idle', 'walk') and p[:, [B['L Hand'], B['R Hand']], 1].max() > p[:, B['L UpperArm'], 1].min() - 0.2: bad += 1; print('  !', who, clip, 'lifts a hand')
            for f in range(0, n, 1 if step else 5):
                low.append(s.skin(w[f])[:, 1].min())
                if step:  # how fast the foot that carries moves over the ground
                    toes = p[:, [B['L Toe0'], B['R Toe0']]]; k = toes[f, :, 1].argmin()
                    if toes[f, k, 1] < 0.012: slide.append((toes[(f + 1) % n, k, 2] - toes[f, k, 2] + step) * RATE)
            if (max(np.abs(low)) if clip != 'run' else -min(low)) > 0.03: bad += 1; print('  !', who, clip, 'leaves the ground', np.round([min(low), max(low)], 3))
            line.append(f'{clip} {min(low) * 100:.1f}..{max(low) * 100:.1f}' + (f' slides {np.median(slide):.2f} m/s' if step else '') + f' seam {seam:.1f}')
        print(who, '(lowest point in cm)', ' | '.join(line))
    print('all well' if not bad else f'{bad} faults')

def picture(file, turn, wanted):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; per = min(len(wanted), 9); rows = math.ceil(len(wanted) / per)
    for i, want in enumerate(wanted):
        who, clip, at, *far = want.split(':'); s = Someone(who); p = s.skin(s.world(clip, round(float(at) * RATE) % s.frames(clip))); tris = s.mesh['far' if far else 'near'][1]; a = math.radians(float(turn))
        p = np.stack([p[:, 0] * math.cos(a) + p[:, 2] * math.sin(a), p[:, 0] * math.sin(a) - p[:, 2] * math.cos(a), p[:, 1]], 1) + (i % per * 1.1, 0, -(i // per) * 2.15)
        me = bpy.data.meshes.new(want); me.from_pydata(p.tolist(), [], tris.tolist()); me.uv_layers.new().data.foreach_set('uv', (s.uv[tris.ravel()] * (1, -1) + (0, 1)).astype(np.float32).ravel()); me.shade_smooth()
        with tempfile.NamedTemporaryFile(suffix='.webp', delete=False) as t: t.write(s.webp)
        image = bpy.data.images.load(t.name); image.pack(); os.unlink(t.name)
        mat = bpy.data.materials.new(who); mat.use_nodes = True; tree = mat.node_tree; tex = tree.nodes.new('ShaderNodeTexImage'); tex.image = image; shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED'); shader.inputs['Roughness'].default_value = 0.8
        cut = tree.nodes.new('ShaderNodeMath'); cut.operation = 'GREATER_THAN'; tree.links.new(tex.outputs['Alpha'], cut.inputs[0]); tree.links.new(tex.outputs['Color'], shader.inputs['Base Color']); tree.links.new(cut.outputs[0], shader.inputs['Alpha'])
        me.materials.append(mat); scene.collection.objects.link(bpy.data.objects.new(want, me))
    for x, y, z, power in ((-3, -6, 5, 700), (8, -5, 4, 500), (4, 6, 5, 400)):
        lamp = bpy.data.lights.new('l', 'AREA'); lamp.energy = power * per / 4; lamp.size = 6; o = bpy.data.objects.new('l', lamp); o.location = (x + per / 3, y, z); from_ = o.location - __import__('mathutils').Vector((per * 0.5, 0, 0.5)); o.rotation_euler = from_.to_track_quat('Z', 'Y').to_euler(); scene.collection.objects.link(o)
    world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (0.25, 0.27, 0.32, 1)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; wide, high = per * 1.1, rows * 2.15; cam.ortho_scale = max(wide, high); o = bpy.data.objects.new('c', cam); o.location = ((per - 1) * 0.55, -20, 2.05 - high / 2); o.rotation_euler = (math.pi / 2, 0, 0); scene.collection.objects.link(o); scene.camera = o
    k = 1900 / max(wide, high); scene.render.resolution_x, scene.render.resolution_y = round(wide * k), round(high * k); scene.render.engine = 'BLENDER_EEVEE'; scene.eevee.taa_render_samples = 8; scene.view_settings.view_transform = 'Standard'; scene.render.filepath = os.path.abspath(file); bpy.ops.render.render(write_still=True)

if WHAT == 'numbers': numbers(REST or [w for w, _ in CAST])
else: picture(REST[0], REST[1], REST[2:])
