"""
Shapes for models that are built only in Blender, and the way they get into the game. A model sets KIND (what a corner is made of) and JOINTS (where a piece turns), builds its parts and packs them.

Places are those of the game: x to its left, y up, z ahead, in metres. Every moving part is a piece of its own around the place it turns at (JOINTS).
Every corner knows what it is made of or how it glows and how open to the sky it is (`_part`).
"""
import bpy, bmesh, json, math, random, struct
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

KIND, JOINTS, PARTS, LOOK = {}, {}, {}, {}
FINE = True
V = lambda p: Vector((p[0], -p[2], p[1]))


def done(bm, mat, move, uv=None, smooth=34):
    """`uv`: metres along the surface, for the engraving."""
    bm.normal_update(); lay = bm.loops.layers.uv.new('uv')
    for f in bm.faces:
        f.smooth = True
        for l in f.loops: c = l.vert.co; p = (c.x, c.z, -c.y); l[lay].uv = uv(p) if uv else (p[2], p[1])
    me = bpy.data.meshes.new(mat); bm.to_mesh(me); bm.free(); me.materials.append(LOOK[mat]); me.set_sharp_from_angle(angle=math.radians(smooth))
    a = me.attributes.new('kind', 'FLOAT', 'POINT'); a.data.foreach_set('value', [KIND[mat]] * len(me.vertices))
    o = bpy.data.objects.new(mat, me); bpy.context.scene.collection.objects.link(o); PARTS.setdefault(move, []).append(o)


def patch(f, u, v, mat, move, gap=.012, t=.03, n=(8, 8), by=.007, lift=0.0, uv=None, closed=False):
    """A plate that lies on the surface f(u, v) between two values of each, with a gap to its neighbours, `t` thick and with a round rim."""
    (u0, u1), (v0, v1) = u, v; e = 1e-4; mid = ((u0 + u1) / 2, (v0 + v1) / 2)
    if gap: du = gap * e / max(1e-9, (V(f(mid[0] + e, mid[1])) - V(f(*mid))).length); dv = gap * e / max(1e-9, (V(f(mid[0], mid[1] + e)) - V(f(*mid))).length); u0, u1, v0, v1 = u0 + du, u1 - du, v0 + dv, v1 - dv
    nu, nv = (max(2, round(k * (1 if FINE else .45))) for k in n); bm = bmesh.new(); top, low = [], []
    for i in range(nu + (0 if closed else 1)):
        a, b = [], []
        for j in range(nv + 1):
            x, y = u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv; p = V(f(x, y)); m = (V(f(x + e, y)) - V(f(x - e, y))).cross(V(f(x, y + e)) - V(f(x, y - e)))
            m = m.normalized() if m.length > 1e-12 else Vector((0, 0, 1)); a.append(bm.verts.new(p + m * lift)); b.append(bm.verts.new(p + m * (lift - t)))
        top.append(a); low.append(b)
    k = len(top); steps = range(k if closed else k - 1)
    for i in steps:
        for j in range(nv): q = (i + 1) % k; bm.faces.new((top[i][j], top[q][j], top[q][j + 1], top[i][j + 1]))
    if t:
        rim = []
        for i in steps:
            q = (i + 1) % k
            for j, s in ((0, 1), (nv, -1)): w = (top[i][j], low[i][j], low[q][j], top[q][j]); bm.faces.new(w if s > 0 else w[::-1]); rim.append(bm.edges.get((top[i][j], top[q][j])))
        if not closed:
            for j in range(nv):
                for i, s in ((0, -1), (nu, 1)): w = (top[i][j], low[i][j], low[i][j + 1], top[i][j + 1]); bm.faces.new(w if s > 0 else w[::-1]); rim.append(bm.edges.get((top[i][j], top[i][j + 1])))
        for w in [w for w in bm.verts if not w.link_faces]: bm.verts.remove(w)
        if by and FINE: bmesh.ops.bevel(bm, geom=rim, offset=by, segments=2, profile=.6, affect='EDGES', clamp_overlap=True)
    done(bm, mat, move, uv)


def spin(rows, mat, at, move, axis=(0, 1, 0), n=32, squash=(1, 1), uv=None):
    """Turned on a lathe around `axis`: (radius, how far along it)."""
    n = n if FINE else max(8, round(n * .45)); z = V(axis).normalized(); x = z.orthogonal().normalized() if abs(z.x) < .9 else Vector((0, 0, 1)); y = z.cross(x); o = V(at); bm = bmesh.new(); all_ = []
    for r, a in rows: all_.append([bm.verts.new(o + z * a + (x * math.cos(w) * squash[0] + y * math.sin(w) * squash[1]) * r) for w in ([2 * math.pi * i / n for i in range(n)] if r > 1e-6 else [0])])
    for a, b in zip(all_, all_[1:]):
        for i in range(n):
            f = [a[i % len(a)], a[(i + 1) % n % len(a)], b[(i + 1) % n % len(b)], b[i % len(b)]]; f = [w for j, w in enumerate(f) if w not in f[:j]]
            if len(f) > 2: bm.faces.new(f)
    done(bm, mat, move, uv)


def tube(path, radius, mat, move, n=12, uv=None):
    """A round bar along a path; `radius` may change along it."""
    n = n if FINE else 6; pts = [V(p) for p in path]; bm = bmesh.new(); rows = []; side = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); side = (side - d * side.dot(d)).normalized() if side else d.orthogonal().normalized(); up = d.cross(side); r = radius(i / (len(pts) - 1)) if callable(radius) else radius
        rows.append([bm.verts.new(p + (side * math.cos(2 * math.pi * k / n) + up * math.sin(2 * math.pi * k / n)) * r) for k in range(n)])
    for a, b in zip(rows, rows[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); done(bm, mat, move, uv)


def box(c, size, mat, move, by=.008, m=None, uv=None):
    """`m`: turns it, in the axes of the game."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(size[0], size[2], size[1]), verts=bm.verts)
    if by and FINE: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=by, segments=2, profile=.6, affect='EDGES', clamp_overlap=True)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(V(c)) @ (m or Matrix()), verts=bm.verts); done(bm, mat, move, uv)
turn = lambda a, axis: Matrix.Rotation(a, 4, V(axis))


# ---------- what it is made of, for the pictures of the model only ----------
def look(name, hue, rough, metal, glow=0):
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*hue, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; LOOK[name] = m
    if glow: b.inputs['Emission Color'].default_value = (*hue, 1); b.inputs['Emission Strength'].default_value = glow

S = lambda x, p: math.copysign(abs(x) ** p, x)


def pack(prefix):
    """Joins what moves together, with the place it turns at in its middle, and writes down how open every corner lies."""
    out = []
    for move, parts in PARTS.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in parts: o.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        if len(parts) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = prefix + move; out.append((move, o))
    verts, faces = [], []
    for _, o in out:
        b = len(verts); verts += [v.co.copy() for v in o.data.vertices]; faces += [[b + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(verts, faces); random.seed(5); rays = []
    while len(rays) < 40:
        r = Vector([random.uniform(-1, 1) for _ in range(3)])
        if .1 < r.length < 1: rays.append(r.normalized())
    for move, o in out:
        me = o.data; kind = [0.0] * len(me.vertices); me.attributes['kind'].data.foreach_get('value', kind); part = me.attributes.new('_part', 'FLOAT2', 'POINT'); vals = []
        for v, k in zip(me.vertices, kind):
            n = v.normal; p = v.co + n * .004; hit = w = 0
            for r in rays:
                r = r if r.dot(n) > 0 else -r; c = r.dot(n); w += c; h = tree.ray_cast(p, r, .5)
                if h[0]: hit += c * (1 - h[3] / .5) ** .5
            vals += [k, 1 - hit / w]
        part.data.foreach_set('vector', vals); me.attributes.remove(me.attributes['kind']); j = V(JOINTS.get(move, (0, 0, 0))); me.transform(Matrix.Translation(-j)); o.location = j
    tris = sum(len(p.vertices) - 2 for _, o in out for p in o.data.polygons); print('BUILT', prefix, tris, 'triangles', sum(len(o.data.vertices) for _, o in out), 'corners', [round(max(v.co[i] for _, o in out for v in [w for w in o.data.vertices]) , 2) for i in range(3)]); return [o for _, o in out]


LIGHTS = (((4, 4, 3), (1, .85, .7), 420, 3), ((-4, 5, 2), (.3, .7, 1), 420, 3), ((-2, 3, -5), (1, .3, .8), 420, 3), ((3, 3.5, -4), (.6, .8, 1), 300, 3))
def show(folder, pictures, lights=LIGHTS, aim=(0, 1.2, 0)):
    """Pictures of the model on a dark floor: a name, where the camera is, where it looks."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.render.resolution_x, sc.render.resolution_y = 1000, 800
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]; sc.cycles.device = 'GPU'
    w = bpy.data.worlds.new('w'); sc.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (.05, .06, .12, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.2
    me = bpy.data.meshes.new('floor'); me.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)]); f = bpy.data.objects.new('floor', me); sc.collection.objects.link(f); look('floor', (.03, .03, .04), .25, 0); me.materials.append(LOOK['floor'])
    for at, hue, power, size in lights:
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.size, l.color = power, size, hue; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = V(at); o.rotation_euler = (V(aim) - V(at)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 45
    for name, at, to in pictures:
        cam.location = V(at); cam.rotation_euler = (V(to) - V(at)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = str(folder / f'{name}.png'); bpy.ops.render.render(write_still=True)


def write(path, objects, unit=16000, grain=8192):
    """One glb with whole numbers in it: `unit` of them are a metre, so nothing may be further than 32767 / unit from its joint; `grain` of them are 1 in the picture coordinates."""
    data, views, accessors, meshes, nodes = bytearray(), [], [], [], []
    def put(a, size, target, **more):
        """One view and one accessor; every corner begins at a whole number of four bytes."""
        while len(data) % 4: data.append(0)
        views.append(dict(buffer=0, byteOffset=len(data), byteLength=a.nbytes, target=target, **({'byteStride': a.itemsize * a.shape[1]} if target == 34962 else {}))); data.extend(a.tobytes())
        accessors.append(dict(bufferView=len(views) - 1, componentType={'i2': 5122, 'i1': 5120, 'u1': 5121, 'u2': 5123}[a.dtype.str[1:]], count=len(a), type=size, **more)); return len(accessors) - 1
    for o in objects:
        me = o.data; me.calc_loop_triangles(); tri = np.array([t.loops[:] for t in me.loop_triangles]).ravel(); vert = np.array([l.vertex_index for l in me.loops])
        get = lambda src, key, k: (lambda a: (src.foreach_get(key, a), a.reshape(-1, k))[1])(np.zeros(len(src) * k, 'f'))
        turned = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
        co, no, uv, part = turned(get(me.vertices, 'co', 3))[vert] * unit, turned(get(me.corner_normals, 'vector', 3)) * 127, get(me.uv_layers['uv'].uv, 'vector', 2) * grain, get(me.attributes['_part'].data, 'vector', 2)[vert] * (1, 255)
        rows = np.concatenate([co, no, uv, part], 1).round().astype('i4'); kept, back = np.unique(rows[tri], axis=0, return_inverse=True); n = len(kept); assert n < 65536 and abs(kept[:, :3]).max() < 32768 and abs(kept[:, 6:8]).max() < 32768, (o.name, n, abs(kept[:, :3]).max(), abs(kept[:, 6:8]).max()); z = np.zeros((n, 1), 'i4')
        a = dict(POSITION=put(np.concatenate([kept[:, :3], z], 1).astype('<i2'), 'VEC3', 34962, min=kept[:, :3].min(0).tolist(), max=kept[:, :3].max(0).tolist()), NORMAL=put(np.concatenate([kept[:, 3:6], z], 1).astype('i1'), 'VEC3', 34962, normalized=True),
                 TEXCOORD_0=put(kept[:, 6:8].astype('<i2'), 'VEC2', 34962), _PART=put(np.concatenate([kept[:, 8:10], z, z], 1).astype('u1'), 'VEC4', 34962))
        meshes.append(dict(name=o.name, primitives=[dict(attributes=a, indices=put(back.ravel().astype('<u2')[:, None], 'SCALAR', 34963))])); j = JOINTS.get(o.name.split('_')[-1], (0, 0, 0)); nodes.append(dict(name=o.name, mesh=len(meshes) - 1, translation=list(j), scale=[1 / unit] * 3))
    while len(data) % 4: data.append(0)
    j = json.dumps(dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(data))]), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data)); print('WROTE', 28 + len(j) + len(data), sum(accessors[m['primitives'][0]['attributes']['POSITION']]['count'] for m in meshes))
