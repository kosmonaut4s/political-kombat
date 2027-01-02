"""
Step 1 of 3, runs in Blender: takes the people and their moves out of the FBX files of Microsoft Rocketbox.

  blender --background --factory-startup --python tools/people/take.py -- <raw> <work> people [m1 f1 ...]
  blender --background --factory-startup --python tools/people/take.py -- <raw> <work> moves f|m
  blender --background --factory-startup --python tools/people/take.py -- <raw> <work> more f|m      only MORE, behind what is in <work>/moves_<sex>.bin, a copy of the file without them

`people` leaves the corners, triangles and bones of everybody in <work>/<id>.*, for thin.mjs and pack.py. `moves` writes public/assets/people/moves_<sex>.bin and
<work>/moves_<sex>.json with the lengths, which belong into src/world/people/cast.ts.
All Rocketbox people of one sex have the same bones, and so has the skeleton in the files of the moves. Only the arms rest differently there: so the place of every bone in space is
read for every moment, and the rotations relative to the parent are worked out from that.
"""
import json, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'public', 'assets', 'people')
RAW, WORK, WHAT, *REST = sys.argv[sys.argv.index('--') + 1:]
RATE, BLEND = 20, 5  # moments a second; so many of them lead from the end of a clip back to its beginning

CAST = {'m1': 'Male_Adult_07', 'f1': 'Female_Adult_09', 'm2': 'Business_Male_03', 'f2': 'Female_Adult_04', 'm3': 'Male_Adult_04', 'f3': 'Female_Adult_15', 'm4': 'Male_Adult_18',
        'f4': 'Business_Female_01', 'm5': 'Male_Adult_03', 'f5': 'Female_Adult_07', 'm6': 'Male_Adult_17', 'f6': 'Female_Adult_14', 'm7': 'Construction_Male_07',
        'm8': 'Male_Adult_01', 'f7': 'Female_Adult_01', 'm9': 'Male_Adult_06', 'f8': 'Female_Adult_05', 'm10': 'Male_Adult_10', 'f9': 'Female_Adult_12', 'm11': 'Male_Adult_13', 'f10': 'Female_Party_01', 'm12': 'Male_Adult_20', 'm13': 'Gardener_Male_01'}

# The bones that are left, with their parents. In the files the thighs hang on the spine and the collar bones on the neck, but they keep their distance to the hips and to the chest.
ARM = [('Clavicle', None), ('UpperArm', 'Clavicle'), ('Forearm', 'UpperArm'), ('Hand', 'Forearm'), ('Finger0', 'Hand'), ('Finger01', 'Finger0'), ('Finger1', 'Hand'), ('Finger11', 'Finger1'), ('Finger2', 'Hand'), ('Finger21', 'Finger2')]
LEG = [('Thigh', None), ('Calf', 'Thigh'), ('Foot', 'Calf'), ('Toe0', 'Foot')]
BONES = [('Pelvis', None), ('Spine', 'Pelvis'), ('Spine1', 'Spine'), ('Spine2', 'Spine1'), ('Neck', 'Spine2'), ('Head', 'Neck')]
BONES += [(f'{s} {b}', f'{s} {p}' if p else 'Spine2') for s in 'LR' for b, p in ARM] + [(f'{s} {b}', f'{s} {p}' if p else 'Pelvis') for s in 'LR' for b, p in LEG]
NAMES = [n for n, _ in BONES]; PARENT = [NAMES.index(p) if p else -1 for _, p in BONES]
# ring finger and little finger go with the middle one, the last joints with the ones before
SAME = {f'{s} Finger{a}': f'{s} Finger{b}' for s in 'LR' for a, b in {'02': '01', '12': '11', '22': '21', '3': '2', '31': '21', '32': '21', '4': '2', '41': '21', '42': '21'}.items()}
UP = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # Blender: z up, they look along -y. Game: y up, they look along +z

# where the three pictures are in the one of the file (1536 x 1024): left, top, width, height. pack.py puts them there.
SPOT = {'body': (0, 0, 2 / 3, 1), 'head': (2 / 3, 0, 1 / 3, 1 / 2), 'opacity': (2 / 3, 1 / 2, 1 / 3, 1 / 2), 'helmet': (2 / 3, 1 / 2, 1 / 3, 1 / 2)}

def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=path)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')

def place(m):
    """rotation and place in space, in the axes of the game and without the centimetres of the file"""
    m = np.array(m); return UP @ (m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0)), UP @ m[:3, 3]

def seen(at, tris, solid):
    """which of `tris` can be seen from outside, past `solid`, from at least one of 100 directions"""
    tree = BVHTree.FromPolygons(at.tolist(), solid.tolist()); k = np.arange(100) + 0.5; z, a = 1 - k / 50, k * 2.39996; r = np.sqrt(1 - z * z)
    ways = [Vector(w) for w in np.column_stack([r * np.cos(a), r * np.sin(a), z])]; middle = at[tris].mean(1)
    return np.array([any(tree.ray_cast(Vector(m) + w * 1e-4, w)[0] is None for w in ways) for m in middle])

def people(ids):
    for who in ids:
        arm = load(f'{RAW}/{CAST[who]}/{CAST[who]}.fbx'); ob = next(o for o in bpy.data.objects if o.type == 'MESH' and 'hipoly' in o.name); me = ob.data; me.calc_loop_triangles()
        bones = arm.data.bones; rest = [place(arm.matrix_world @ bones['Bip01 ' + n].matrix_local) for n in NAMES]
        def kept(name):
            name = name.removeprefix('Bip01 '); name = SAME.get(name, name)
            return NAMES.index(name) if name in NAMES else kept(bones['Bip01 ' + name].parent.name)
        to = [kept(g.name) for g in ob.vertex_groups]
        joint, weight = np.zeros((len(me.vertices), 4), np.uint8), np.zeros((len(me.vertices), 4), np.float32)
        for v in me.vertices:
            sums = {}
            for g in v.groups: sums[to[g.group]] = sums.get(to[g.group], 0) + g.weight
            most = sorted(sums.items(), key=lambda s: -s[1])[:4]; whole = sum(w for _, w in most)
            for i, (b, w) in enumerate(most): joint[v.index, i], weight[v.index, i] = b, w / whole
        def read(of, name, n, kind=np.float32): a = np.empty(len(of) * n, kind); of.foreach_get(name, a); return a.reshape(-1, n)
        world = np.array(ob.matrix_world); at = read(me.vertices, 'co', 3) @ world[:3, :3].T + world[:3, 3]
        corner, uv = read(me.loops, 'vertex_index', 1, np.int32)[:, 0], read(me.uv_layers[0].data, 'uv', 2)
        tris, mat = read(me.loop_triangles, 'loops', 3, np.int32), read(me.loop_triangles, 'material_index', 1, np.int32)[:, 0]
        normal = read(me.corner_normals, 'vector', 3); none = np.linalg.norm(normal, axis=1) < 0.5  # a few corners have none in the file: they take that of the nearest one
        if none.any(): normal[none] = normal[~none][((at[corner[none]][:, None] - at[corner[~none]]) ** 2).sum(-1).argmin(1)]
        normal = normal @ (world[:3, :3] / np.linalg.norm(world[:3, :3], axis=0)).T
        full = np.zeros((len(corner), 8), np.float32); full[:, :3] = at[corner] @ UP.T; full[:, 3:6] = normal @ UP.T
        for i, m in enumerate(me.materials):
            c = np.unique(tris[mat == i]); left, top, wide, high = SPOT[m.name.split('_')[1].split('.')[0]]
            full[c, 6] = left + np.clip(uv[c, 0], 0, 1) * wide; full[c, 7] = top + (1 - np.clip(uv[c, 1], 0, 1)) * high
        # The mouth stays shut and the eyes do not turn: what is behind them would only cost triangles, and turn up as dark spots in the coarse shape.
        of = lambda part: np.isin(mat, [i for i, m in enumerate(me.materials) if part in m.name]); show = np.ones(len(tris), bool); show[of('_head')] = seen(at, corner[tris[of('_head')]], corner[tris[~of('_opacity')]]); tris = tris[show]
        # corners that are the same in everything become one
        key = np.column_stack([corner, np.round(full[:, 3:6] * 100).astype(int), np.round(full[:, 6:] * 16384).astype(int)])
        _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
        full[first].tofile(f'{WORK}/{who}.corners.f32'); joint[corner[first]].tofile(f'{WORK}/{who}.joints.u8'); weight[corner[first]].tofile(f'{WORK}/{who}.weights.f32')
        back.reshape(-1)[tris].astype(np.uint32).tofile(f'{WORK}/{who}.all.u32')
        json.dump({'bones': NAMES, 'parent': PARENT, 'turn': [r.tolist() for r, _ in rest], 'place': [p.tolist() for _, p in rest], 'materials': [m.name for m in me.materials]}, open(f'{WORK}/{who}.json', 'w'))
        print(who, CAST[who], len(show), 'triangles', len(tris), 'to be seen', len(first), 'corners', 'height', round(float(full[:, 1].max()), 3), 'lowest', round(float(full[:, 1].min()), 3))

# clip: file, longest seconds (0: all of it). Whoever walks or runs goes by whole rounds.
CLIPS = [('walk', 'walk_neutral_01', 0), ('stroll', 'walk_stroll_01', 0), ('hurry', 'walk_fast_01', 0), ('run', 'run_neutral_01', 0), ('idle', 'idle_neutral_01', 12), ('wait', 'idle_waiting_01', 8), ('look', 'idle_look_around_01', 10),
         ('talk', 'gestic_talk_neutral_01', 14), ('listen', 'gestic_listen_neutral_01', 10), ('laugh', 'gestic_laugh_low', 8), ('phone', 'cell_phone_listen_01', 10), ('text', 'cell_phone_textmessage', 6), ('photo', 'take_picture', 10),
         ('cheer', 'cheer_01', 8), ('clap', 'claphands_01', 8), ('dance', 'dancing_neutral', 8), ('drink', 'drink_idle', 8), ('umbrella', 'umbrella_idle_01', 8)]
# What came later, see `more`: how somebody greets, shakes their head and scolds.
MORE = [('wave', 'wave_01', 0), ('deny', 'gestic_listen_deny_01', 5), ('scold', 'gestic_talk_angry_01', 7)]
GOING = ('walk', 'stroll', 'hurry', 'run')
LIVELY = ('wait', 'talk', 'laugh', 'cheer', 'clap', 'dance', 'drink', 'deny', 'scold')  # of these the piece in which most happens is taken, not only the one that closes best
# In the file the umbrella is in the left hand, and whoever waves does it with the right one, which here may hold an umbrella. The other way round: left and right change places, x turns over, and with it the third axis of every bone.
OTHER = [NAMES.index({'L': 'R', 'R': 'L'}.get(n[0], n[0]) + n[1:] if n[1] == ' ' else n) for n in NAMES]; ACROSS, AXIS = np.diag([-1, 1, 1]), np.diag([1, 1, -1])

def mix(a, b, s):
    """from the rotations a to b by s"""
    q = a + (b * np.sign((a * b).sum(-1, keepdims=True) + 1e-9) - a) * s; return q / np.linalg.norm(q, axis=-1, keepdims=True)

def moves(sex, clips, before=b''):
    out, info, usual = [], {}, None
    for clip, file, longest in clips:
        path = f'{RAW}/bewegungen/{sex}_{file}.max.fbx'; lent = not os.path.exists(path)
        arm = load(path.replace(f'/{sex}_', '/m_') if lent else path); scene = bpy.context.scene; start, end = arm.animation_data.action.frame_range
        length = (end - start) / scene.render.fps; steps = round(length * RATE)
        pose = [arm.pose.bones['Bip01 ' + n] for n in NAMES]; turn, spot = np.empty((steps + 1, len(NAMES), 4)), np.empty((steps + 1, len(NAMES), 3))
        for i in range(steps + 1):
            f = start + (end - start) * i / steps; scene.frame_set(int(f), subframe=f - int(f)); got = [place(arm.matrix_world @ b.matrix) for b in pose]
            if clip in ('umbrella', 'wave'): got = [(ACROSS @ got[o][0] @ AXIS, ACROSS @ got[o][1]) for o in OTHER]
            spot[i] = [p for _, p in got]
            for b, p in enumerate(PARENT):
                q = Matrix(got[p][0].T @ got[b][0] if p >= 0 else got[b][0]).to_quaternion(); turn[i, b] = (q.x, q.y, q.z, q.w)
        metres, hips = 0.0, spot[:, 0].copy()
        if clip in GOING:
            metres = float(np.hypot(*(hips[-1] - hips[0])[[0, 2]])); hips[:, [0, 2]] -= np.linspace(0, 1, steps + 1)[:, None] * (hips[-1] - hips[0])[[0, 2]]; a, n = 0, steps
        else:
            # the piece whose end fits its beginning best; a quarter of a second before it is needed for the way back
            n = min(steps - BLEND, longest * RATE or steps); best = (9e9, 0, 0); hands = spot[:, [NAMES.index('L Hand'), NAMES.index('R Hand')]]
            busy = np.linalg.norm(np.diff(hands, axis=0), axis=2).sum(1) * RATE + (np.maximum(hands[1:, :, 1] - spot[1:, NAMES.index('Head'), None, 1], 0).sum(1) * 8 if clip == 'cheer' else 0); busy = np.r_[0, np.cumsum(busy)] * (0.2 if clip in LIVELY else 0)
            for m in range(max(int(n * 0.8), 2 * BLEND), n + 1):
                for s in range(BLEND, steps - m + 1, 2):
                    off = (1 - np.abs((turn[s] * turn[s + m]).sum(-1))).sum() + 20 * ((hips[s] - hips[s + m]) ** 2).sum() - 0.0001 * m - (busy[s + m] - busy[s]) / m
                    if off < best[0]: best = (off, s, m)
            _, a, n = best
        for i in range(1, len(turn)): turn[i] *= np.sign((turn[i] * turn[i - 1]).sum(-1, keepdims=True) + 1e-9)
        gap = float(np.degrees(2 * np.arccos(np.clip(np.abs((turn[a] * turn[a + n]).sum(-1)), 0, 1))).max()), float(np.abs(hips[a] - hips[a + n]).max())
        t, h = turn[a:a + n + 1].copy(), hips[a:a + n + 1].copy()
        for i in range(BLEND + 1):
            s = i / BLEND; s = s * s * (3 - 2 * s); k = n - BLEND + i
            if clip in GOING: t[k], h[k] = mix(t[k], t[0], s), h[k] + (h[0] - h[k]) * s
            else: t[k], h[k] = mix(t[k], turn[a - BLEND + i], s), h[k] + (hips[a - BLEND + i] - h[k]) * s
        if usual is None: usual = t[0].copy()
        t *= np.sign((t[0] * usual).sum(-1, keepdims=True) + 1e-9)  # the same side of the sphere in all clips, so that two of them can be mixed
        middle = np.array([h[:, 0].mean(), 0, h[:, 2].mean()]); h -= middle
        if lent: h[:, 1] *= HIPS['f'] / HIPS['m']
        info[clip] = {'seconds': n / RATE, 'metres': round(metres, 3), 'frames': n + 1, 'from': round(a / RATE, 2), 'of': round(length, 2), 'gap': [round(g, 3) for g in gap], 'busy': round(float((busy[a + n] - busy[a]) / n), 3) if clip not in GOING else 0}
        if before and clip == 'walk': continue  # only for the side of the sphere
        for q, p in zip(t, h): out.append(np.round(q * 32767).astype('<i2').tobytes() + np.round(p * 1000).astype('<i2').tobytes())
        print(sex, clip, info[clip])
    os.makedirs(OUT, exist_ok=True); open(f'{OUT}/moves_{sex}.bin', 'wb').write(before + b''.join(out)); json.dump(info, open(f'{WORK}/moves_{sex}.json', 'w'), indent=1)
    print(sex, len(out), 'moments', round(sum(map(len, out)) / 1e6, 2), 'MB')

HIPS = {'f': 0.923, 'm': 0.895}  # height of the hips when they stand
if WHAT == 'people': people(REST or list(CAST))
elif WHAT == 'more': moves(REST[0], CLIPS[:1] + MORE, open(f'{WORK}/moves_{REST[0]}.bin', 'rb').read())
else: moves(REST[0], CLIPS + MORE)
