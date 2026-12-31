"""
A person for a statue: the CC0 MakeHuman body of a hero of the game (src/game/characters/heroes), closed where the hero has clothes, on bones that
are turned towards what they should point at. Places are those of the game (x to her left, y up, z ahead, metres); `V` turns them into Blender's.
"""
import bpy, json, math, struct
import numpy as np
from collections import defaultdict
from mathutils import Matrix, Quaternion, Vector

V = lambda p: Vector((p[0], -p[2], p[1]))
KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read(path):
    """The meshes of a hero with their weights, and where the joints are."""
    b = open(path, 'rb').read(); l = struct.unpack('<I', b[12:16])[0]; doc = json.loads(b[20:20 + l]); raw = np.frombuffer(b, np.uint8, offset=28 + l)
    def get(i):
        a = doc['accessors'][i]; t = np.dtype(KIND[a['componentType']]); n = WIDE[a['type']]; row = t.itemsize * n; out = np.zeros((a['count'], n), t)
        if 'bufferView' in a: v = doc['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride', row); out = raw[(o + np.arange(a['count'])[:, None] * s + np.arange(row)[None])].copy().view(t).reshape(-1, n)
        if 'sparse' in a:
            s = a['sparse']; at = lambda k, kind, n: np.frombuffer(b, kind, s['count'] * n, 28 + l + doc['bufferViews'][s[k]['bufferView']].get('byteOffset', 0) + s[k].get('byteOffset', 0)); out[at('indices', KIND[s['indices']['componentType']], 1)] = at('values', t, n).reshape(-1, n)
        return out.astype(float) / ({5120: 127, 5121: 255, 5122: 32767, 5123: 65535}[a['componentType']] if a.get('normalized') else 1)
    nodes, skin = doc['nodes'], doc['skins'][0]; up = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; bones = [nodes[i]['name'] for i in skin['joints']]
    joint = dict(zip(bones, np.linalg.inv(get(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1))[:, :3, 3])); parent = {b: nodes[up[i]]['name'] if up.get(i) in skin['joints'] else None for b, i in zip(bones, skin['joints'])}
    mesh = {}
    for n in nodes:
        if 'mesh' not in n: continue
        m = doc['meshes'][n['mesh']]; p = m['primitives'][0]; a = p['attributes']; at = get(a['POSITION']); w = np.zeros((len(at), len(bones))); j, k = get(a['JOINTS_0']).astype(int), get(a['WEIGHTS_0'])
        for c in range(4): np.add.at(w, (np.arange(len(at)), j[:, c]), k[:, c])
        mesh[m['name']] = dict(p=at, f=get(p['indices']).astype(int).reshape(-1, 3), w=w, morph={q: get(t['POSITION']) for q, t in zip(m.get('extras', {}).get('targetNames', []), p.get('targets', []))})
    return bones, parent, joint, mesh


def weld(p, f, *more):
    """Corners at the same place become one."""
    key, ids = {}, [];
    for q in np.round(p, 5).tolist(): ids.append(key.setdefault(tuple(q), len(key)))
    ids = np.array(ids); first = np.zeros(len(key), int); first[ids[::-1]] = np.arange(len(p))[::-1]; f = ids[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return p[first], f, *(m[first] for m in more)


def rims(f):
    """The open edges, as groups of corners."""
    n = defaultdict(int)
    for t in f:
        for u, v in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): n[(min(u, v), max(u, v))] += 1
    near = defaultdict(list)
    for (u, v), k in n.items():
        if k == 1: near[u].append(v); near[v].append(u)
    out, seen = [], set()
    for v in list(near):
        if v in seen: continue
        todo, group = [v], []
        while todo:
            q = todo.pop()
            if q not in seen: seen.add(q); group.append(q); todo += near[q]
        out.append(np.array(group))
    return out


class Person:
    def __init__(s, path, blink=.25):
        s.bones, s.parent, s.joint, mesh = read(path); s.no = {b: i for i, b in enumerate(s.bones)}; skin = mesh['skin']
        p = skin['p'] + blink * skin['morph'].get('blink', 0); s.p, s.f, s.w = weld(p, skin['f'], skin['w']); s.eyes = mesh['eyes']; s.rest = {b: s.joint[b].copy() for b in s.bones}; s.turn = {}; s._close(); s._arm()

    def _close(s):
        """Bodies in the gaps: rings that go from one open edge to the other, a little way into both. And the crown of the head."""
        loops = rims(s.f); mid = np.array([s.p[l].mean(0) for l in loops]); find = lambda c: loops[int(np.argmin(np.linalg.norm(mid - np.array(c), axis=1)))]; s.fill = []
        def bridge(a, b, steps=8, n=28, into=.02, shrink=.985, waist=0):
            A, B = s.p[find(a)], s.p[find(b)]; ca, cb = A.mean(0), B.mean(0); d = (cb - ca) / np.linalg.norm(cb - ca); x = np.cross(d, [0, 0, 1.] if abs(d[2]) < .8 else [0, 1., 0]); x /= np.linalg.norm(x); y = np.cross(d, x)
            def radius(P, c):
                q = P - c; w = np.arctan2(q @ y, q @ x); r = np.hypot(q @ x, q @ y); o = np.argsort(w); w, r = w[o], r[o]; return np.interp(np.arange(n) / n * math.tau - math.pi, np.r_[w - math.tau, w, w + math.tau], np.r_[r, r, r])
            ra, rb = radius(A, ca), radius(B, cb); wa, wb = s.w[find(a)].mean(0), s.w[find(b)].mean(0); long = np.linalg.norm(cb - ca); pts, wts = [], []
            for k in range(steps + 1):
                t = -into / long + (1 + 2 * into / long) * k / steps; u = min(1, max(0, t)); q = np.arange(n) / n * math.tau - math.pi; r = (ra * (1 - u) + rb * u) * shrink * (1 - waist * math.sin(math.pi * u))
                pts += list(ca + (cb - ca) * t + np.cos(q)[:, None] * r[:, None] * x + np.sin(q)[:, None] * r[:, None] * y); wts += [wa * (1 - u) + wb * u] * n
            faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(steps) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(steps * n, steps * n + n))]
            s.fill.append((np.array(pts), faces, np.array(wts)))
        bridge((0, .967, 0), (0, 1.295, .08), 14, 40, .05, waist=.13)
        for e in (-1, 1): bridge((e * .413, 1.168, .1), (e * .463, 1.119, .165), 6, 20, .012, 1.0); bridge((e * .158, .398, .026), (e * .182, .153, .022), 8, 24)
        # the crown: a cap that goes on upwards from the open edge
        l = find((0, 1.71, .04)); c = np.array([0, 1.66, .035]); P = []; F = []; n = 28; m = 8; top = 1.806
        for j in range(m + 1):
            a = j / m * math.pi / 2
            for i in range(n): q = i / n * math.tau; P.append((math.cos(q) * .081 * math.cos(a) ** .62, c[1] + (top - c[1]) * math.sin(a), c[2] - .012 + math.sin(q) * .1 * math.cos(a) ** .62))
        F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m) for i in range(n)] + [tuple(range(n))[::-1]]; w = np.zeros((len(P), len(s.bones))); w[:, s.no['head']] = 1; s.fill.append((np.array(P), F, w))

    def _arm(s):
        s.arm = bpy.data.objects.new('bones', bpy.data.armatures.new('bones')); bpy.context.scene.collection.objects.link(s.arm); bpy.context.view_layer.objects.active = s.arm; bpy.ops.object.mode_set(mode='EDIT')
        for b in s.bones:
            e = s.arm.data.edit_bones.new(b); e.head = V(s.rest[b]); kids = [k for k in s.bones if s.parent[k] == b]; d = (V(s.rest[kids[0]]) - e.head) if kids else Vector((0, 0, .03)); e.tail = e.head + (d if d.length > .005 else Vector((0, 0, .03)))
        for b in s.bones:
            if s.parent[b]: s.arm.data.edit_bones[b].parent = s.arm.data.edit_bones[s.parent[b]]
        bpy.ops.object.mode_set(mode='OBJECT')

    # ---------------------------------------------------------------- the pose: how every bone is turned in the world, from its place at rest on
    def full(s, b):
        q = Quaternion()
        while b: q = s.turn.get(b, Quaternion()) @ q; b = s.parent[b]
        return q
    def by(s, b, **a):
        """Turned around the axes of the game: x nods, y looks around, z tilts (degrees)."""
        q = s.turn.get(b, Quaternion())
        for k, d in a.items(): q = Quaternion(V({'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[k]), math.radians(d)) @ q
        s.turn[b] = q
    def aim(s, b, to, tip=None, roll=0, own=None, side=None):
        """The bone points there. `own`, `side`: a direction of the body at rest (the palm) that then looks as near as possible to `side`."""
        tip = tip or next(k for k in s.bones if s.parent[k] == b); rest = (V(s.rest[tip]) - V(s.rest[b])).normalized(); to = V(to).normalized(); q = rest.rotation_difference(to)
        if own is not None:
            a = q @ V(own); a = (a - to * a.dot(to)).normalized(); c = V(side); c = (c - to * c.dot(to)).normalized(); q = Quaternion(to, math.atan2(a.cross(c).dot(to), a.dot(c))) @ q
        q = Quaternion(to, math.radians(roll)) @ q; s.turn[b] = s.full(s.parent[b]).inverted() @ q
    def palm(s, e):
        """Where the palm of a hand looks at rest."""
        r = s.rest; h = r['hand_' + e]; n = np.cross(r['index_01_' + e] - h, r['pinky_01_' + e] - h); n /= np.linalg.norm(n); return tuple(n * (1 if e == 'l' else -1) * PALM)
    def hand(s, e, to, face): s.aim('hand_' + e, to, 'middle_01_' + e, own=s.palm(e), side=face)
    def curl(s, e, finger, *deg, spread=0):
        """The three joints of a finger, bent towards the palm."""
        r = s.rest; across = V(r['index_01_' + e] - r['pinky_01_' + e]).normalized(); n = V(s.palm(e)).normalized()
        for k, d in enumerate(deg):
            b = f'{finger}_0{k + 1}_{e}'; axis = across
            if finger == 'thumb': t = (V(r['thumb_03_' + e]) - V(r['thumb_01_' + e])).normalized(); axis = t.cross(n).normalized() * -1; axis = -axis
            else: f = (V(r[f'{finger}_02_{e}']) - V(r[f'{finger}_01_{e}'])).normalized(); axis = f.cross(n).normalized()
            s.turn[b] = Quaternion(axis, math.radians(d)) @ (Quaternion(n, math.radians(spread)) if k == 0 else Quaternion())
    def at(s, b, p=None):
        """Where a joint is in the pose, or a point that goes with the bone."""
        m = s.arm.pose.bones[b].matrix @ s.arm.data.bones[b].matrix_local.inverted(); q = s.arm.matrix_world @ m @ V(s.rest[b] if p is None else p); return np.array((q.x, q.z, -q.y))
    def key(s, frame, k=1.0):
        for b in s.bones:
            pb = s.arm.pose.bones[b]; r = pb.bone.matrix_local.to_quaternion(); pb.rotation_mode = 'QUATERNION'; q = Quaternion().slerp(s.turn.get(b, Quaternion()), k); pb.rotation_quaternion = r.inverted() @ q @ r; pb.keyframe_insert('rotation_quaternion', frame=frame)
        lift = getattr(s, 'lift', (0, 0, 0)); pb = s.arm.pose.bones[s.bones[0]]; pb.location = pb.bone.matrix_local.to_quaternion().inverted() @ (V(lift) * k); pb.keyframe_insert('location', frame=frame)

    def mesh(s, name, p, f, w):
        """A mesh that follows the bones."""
        me = bpy.data.meshes.new(name); me.from_pydata([V(q) for q in p], [], [tuple(int(i) for i in t) for t in f]); me.shade_smooth(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        for b in range(w.shape[1]):
            ids = np.flatnonzero(w[:, b] > .002)
            if len(ids):
                g = o.vertex_groups.new(name=s.bones[b])
                for i in ids: g.add([int(i)], float(w[i, b]), 'REPLACE')
        o.modifiers.new('bones', 'ARMATURE').object = s.arm; return o
    def build(s):
        s.skin = s.mesh('skin', s.p, s.f, s.w); s.eye = s.mesh('eyes', *weld(s.eyes['p'], s.eyes['f'], s.eyes['w'])); s.fills = [s.mesh('fill', *x) for x in s.fill]; return s
    def solid(s, voxel=.011, grow=.004):
        """One closed body out of all of it, on the same bones: what the cloth falls on."""
        P = np.concatenate([s.p] + [x[0] for x in s.fill]); W = np.concatenate([s.w] + [x[2] for x in s.fill]); F, n = [tuple(t) for t in s.f], len(s.p)
        for x in s.fill: F += [tuple(i + n for i in t) for t in x[1]]; n += len(x[0])
        o = s.mesh('solid', P, F, W); o.modifiers.clear(); bpy.context.view_layer.objects.active = o; o.data.remesh_voxel_size = voxel; o.vertex_groups.clear()
        for x in list(bpy.context.selected_objects): x.select_set(False)
        o.select_set(True); bpy.ops.object.voxel_remesh(); me = o.data; q = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', q); q = q.reshape(-1, 3); q = np.stack([q[:, 0], q[:, 2], -q[:, 1]], -1); nor = np.zeros(len(q) * 3); me.vertices.foreach_get('normal', nor); nor = nor.reshape(-1, 3); nor = np.stack([nor[:, 0], nor[:, 2], -nor[:, 1]], -1)
        faces = [tuple(p.vertices) for p in me.polygons]; bpy.data.objects.remove(o); return s.mesh('solid', q + nor * grow, faces, s.near(q, P, W))
    @staticmethod
    def near(q, P, W, n=5):
        from mathutils.kdtree import KDTree
        t = KDTree(len(P)); [t.insert(p, i) for i, p in enumerate(P)]; t.balance(); out = np.zeros((len(q), W.shape[1]))
        for i, p in enumerate(q):
            for _, j, d in t.find_n(p, n): out[i] += W[j] / (d + .004) ** 2
        return out / out.sum(1, keepdims=True)
PALM = -1
