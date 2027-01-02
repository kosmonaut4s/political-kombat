"""Lathes, boxes, pipes and plates that lie on the areas of the picture of tools/rocket/hull.py. What is built gathers in V (corners), F (faces) and T (places in the picture, one for each corner of each face)."""
import bmesh, bpy, math, random
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

PI = math.pi
AREAS = {'booster': (4, 4, 442, 2040, 110.0), 'core': (454, 4, 934, 1876, 150.0), 'badge': (454, 1888, 934, 156, 150.0), 'plates': (1396, 4, 648, 640, 150.0), 'foil': (1396, 652, 648, 440, 150.0), 'steel': (1396, 1100, 648, 250, 150.0), 'red': (1396, 1358, 648, 190, 150.0),
         'grille': (1396, 1556, 648, 130, 150.0), 'hazard': (1396, 1694, 648, 64, 150.0), 'hose': (1396, 1766, 648, 64, 150.0), 'light': (1396, 1838, 648, 32, 150.0), 'boxes': (1396, 1878, 648, 166, 150.0)}
V, F, T = [], [], []
AT = [Matrix.Identity(4)]
def uv(area, x, z): l, t, w, h, d = AREAS[area]; return ((l + min(max(x * d, 1), w - 1)) / 2048, 1 - (t + h - min(max(z * d, 1), h - 1)) / 2048)
def size(area): _, _, w, h, d = AREAS[area]; return w / d, h / d
def face(pts, uvs): i = len(V); V.extend(AT[-1] @ Vector(p) for p in pts); F.append(tuple(range(i, i + len(pts)))); T.extend(uvs)
class at:
    """Everything inside is built around another place."""
    def __init__(s, *m): s.m = m
    def __enter__(s):
        k = AT[-1]
        for m in s.m: k = k @ m
        AT.append(k)
    def __exit__(s, *_): AT.pop()
def move(x, y, z): return Matrix.Translation((x, y, z))
def spin(a, axis='Z'): return Matrix.Rotation(a, 4, axis)

def lathe(profile, n, area, exact=False, a0=0., a1=2 * PI, z0=0., shift=0.):
    """Turns a line of (radius, height) around z. `exact`: the area goes round half of it, and its heights are the real ones."""
    W, H = size(area); long = [0]
    for (r, z), (q, y) in zip(profile, profile[1:]): long.append(long[-1] + math.hypot(q - r, y - z))
    fit = min(1, (H - shift) / max(1e-6, long[-1])); rim = max(r for r, _ in profile) * (a1 - a0) / n; run = max(1, int(W / rim)); thin = 1 if run > 1 or rim <= W else W / rim
    for i in range(n):
        a, b = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
        if exact: h = n // 2; u0, u1 = (i % h) / h * W, (i % h + 1) / h * W
        else: u0 = (i % run) * rim * thin; u1 = u0 + rim * thin
        for k in range(len(profile) - 1):
            (r, z), (q, y) = profile[k], profile[k + 1]; v0, v1 = (z - z0, y - z0) if exact else (shift + long[k] * fit, shift + long[k + 1] * fit); p = [(r * math.cos(a), r * math.sin(a), z), (r * math.cos(b), r * math.sin(b), z), (q * math.cos(b), q * math.sin(b), y), (q * math.cos(a), q * math.sin(a), y)]; t = [uv(area, u0, v0), uv(area, u1, v0), uv(area, u1, v1), uv(area, u0, v1)]
            if r < 1e-5: p, t = p[1:], t[1:]
            elif q < 1e-5: p, t = p[:3], t[:3]
            face(p, t)
def ring(r, z, high, out, n=48, area='steel'): e = min(.03, out * .5, high * .3); lathe([(r - .02, z), (r + out - e, z), (r + out, z + e), (r + out, z + high - e), (r + out - e, z + high), (r - .02, z + high)], n, area)
def bolts(r, z, n, s=.035, a0=0., a1=2 * PI):
    for i in range(n):
        with at(spin(a0 + (a1 - a0) * (i + .5) / n), move(r, 0, z), spin(PI / 2, 'Y')): lathe([(s, 0), (s, .022), (s * .6, .03), (0, .03)], 6, 'steel')
def box(x, y, z, w, d, h, area='plates', edge=.02, whole=False):
    """Around a middle, with edges cut off; every side takes its own piece of the area, or with `whole` the entire area on the front (+x)."""
    a, b, c = w / 2, d / 2, h / 2; e = min(edge, a * .6, b * .6, c * .6); W, H = size(area); o = Vector((x, y, z))
    for ax in range(3):
        for s in (-1, 1):
            i, j = (ax + 1) % 3, (ax + 2) % 3; half = (a, b, c); p = []
            for m, k in ((-1, -1), (1, -1), (1, 1), (-1, 1)): q = [0, 0, 0]; q[ax] = s * half[ax]; q[i] = m * (half[i] - e); q[j] = k * (half[j] - e); p.append(o + Vector(q))
            up = 1 if ax != 2 else 0; L = [(half[i], half[j]), (half[j], half[i])][0]; wide, tall = (2 * L[0], 2 * L[1]) if ax != 1 else (2 * L[1], 2 * L[0]); k = min(1, W / wide, H / tall); wide *= k; tall *= k; u, v = random.uniform(0, W - wide), random.uniform(0, H - tall)
            if whole and ax == 0: n = random.randrange(4); u, v, wide, tall = n * W / 4 + .03, .05, W / 4 - .06, H - .1
            t = [(u, v), (u + wide, v), (u + wide, v + tall), (u, v + tall)]; t = [t[0], t[3], t[2], t[1]] if ax == 1 else t; t = [uv(area, *q) for q in t]
            if s < 0: p.reverse(); t.reverse()
            face(p, t)
    spot = uv(area, W * .5, H * .5); tiny = lambda n: [uv(area, W * .45 + (q % 2) * e, H * .3 + (q // 2) * .1) for q in range(n)]
    for ax in range(3):
        i, j = (ax + 1) % 3, (ax + 2) % 3; half = (a, b, c)
        for s in (-1, 1):
            for m in (-1, 1):
                def P(k, which): q = [0, 0, 0]; q[ax] = k * (half[ax] - e); q[i] = s * (half[i] - (0 if which == 0 else e)); q[j] = m * (half[j] - (e if which == 0 else 0)); return o + Vector(q)
                p = [P(-1, 0), P(1, 0), P(1, 1), P(-1, 1)]; p = p if s * m < 0 else p[::-1]; face(p, tiny(4))
    for s in (-1, 1):
        for m in (-1, 1):
            for k in (-1, 1): p = [o + Vector((s * a, m * (b - e), k * (c - e))), o + Vector((s * (a - e), m * b, k * (c - e))), o + Vector((s * (a - e), m * (b - e), k * c))]; face(p if s * m * k > 0 else p[::-1], tiny(3))
def tube(path, r, area='hose', n=8, caps=True):
    path = [Vector(p) for p in path]; W, H = size(area); wide = min(H * .9, 2 * PI * r); dirs = [(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized() for i in range(len(path))]; side = dirs[0].orthogonal().normalized(); rows = []; u = 0
    for i, (p, t) in enumerate(zip(path, dirs)): side = (side - t * side.dot(t)).normalized(); up = t.cross(side); rows.append([p + (side * math.cos(a) + up * math.sin(a)) * r for a in (2 * PI * k / n for k in range(n))])
    for i in range(len(path) - 1):
        l = min(W * .98, (path[i + 1] - path[i]).length)
        if u + l > W: u = 0
        for k in range(n): q = (k + 1) % n; face([rows[i][k], rows[i][q], rows[i + 1][q], rows[i + 1][k]], [uv(area, u, k / n * wide), uv(area, u, (k + 1) / n * wide), uv(area, u + l, (k + 1) / n * wide), uv(area, u + l, k / n * wide)])
        u += l
    if caps: mid = [uv(area, .1 + .5 * r * math.cos(2 * PI * k / n), H / 2 + .5 * r * math.sin(2 * PI * k / n)) for k in range(n)]; face(rows[0][::-1], mid); face(rows[-1], mid)
def bend(pts, r=.12, n=4):
    """Rounds the corners of a path."""
    pts = [Vector(p) for p in pts]; out = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        k = min(r, (b - a).length * .45, (c - b).length * .45); p, q = b + (a - b).normalized() * k, b + (c - b).normalized() * k; out += [p.lerp(b, t).lerp(b.lerp(q, t), t) for t in (i / n for i in range(n + 1))]
    return out + [pts[-1]]
def slab(outline, thick, area='plates', edge=.02):
    """A flat shape in the x-z plane, `thick` along y, with its edge cut off. The outline runs against the clock seen from -y."""
    c = Vector((sum(p[0] for p in outline) / len(outline), 0, sum(p[1] for p in outline) / len(outline))); W, H = size(area); x0, z0 = min(p[0] for p in outline), min(p[1] for p in outline); k = min(1, W / (max(p[0] for p in outline) - x0), H / (max(p[1] for p in outline) - z0)); n = len(outline)
    out = [Vector((x, 0, z)) for x, z in outline]; inn = []
    for i in range(n): p, a, b = out[i], (out[i - 1] - out[i]).normalized(), (out[(i + 1) % n] - out[i]).normalized(); m = a + b; m = m.normalized() if m.length > 1e-4 else (c - p).normalized(); m = m if m.dot(c - p) > 0 else -m; inn.append(p + m * edge * 1.4)
    for s in (-1, 1):
        y = Vector((0, s * thick / 2, 0)); w = Vector((0, s * (thick / 2 - edge), 0)); p = [q + y for q in inn]; t = [uv(area, (q.x - x0) * k, (q.z - z0) * k) for q in inn]; face(p if s < 0 else p[::-1], t if s < 0 else t[::-1])
        for i in range(n): j = (i + 1) % n; q = [inn[i] + y, out[i] + w, out[j] + w, inn[j] + y]; z = [uv(area, .1, .1), uv(area, .1, .12), uv(area, .4, .12), uv(area, .4, .1)]; face(q if s < 0 else q[::-1], z)
    w = Vector((0, thick / 2 - edge, 0))
    for i in range(n): j = (i + 1) % n; l = min(W * .9, (out[j] - out[i]).length); face([out[i] - w, out[i] + w, out[j] + w, out[j] - w][::-1], [uv(area, 0, .05), uv(area, 0, .05 + thick), uv(area, l, .05 + thick), uv(area, l, .05)][::-1])
def bell(x, y, top, exit_, throat, long, n=40, ribs=3):
    """An engine: dome and pump above the throat, a bell with hoops, and its inside."""
    with at(move(x, y, top)):
        line = [(throat + (exit_ - throat) * math.sin(t / 9 * PI / 2) ** .8, -long * (t / 9) ** 1.12) for t in range(10)]; lathe([(r, z) for r, z in reversed(line)], n, 'steel'); inner = [(r - .035, z) for r, z in line]; lathe([(inner[0][0], inner[0][1])] + inner[1:] + [(exit_, -long)], n, 'steel')
        for k in range(ribs): i = 4 + k * 2; r, z = line[min(9, i)]; ring(r, z - (.0 if i < 9 else 0), .055, .035, n)
        ring(exit_ - .01, -long, .07, .04, n); lathe([(throat, 0), (throat * 1.25, .05), (throat * 1.5, .2), (throat * 1.4, .34), (throat * .5, .42)], 20, 'steel')
        for a in range(3):
            q = a * 2 * PI / 3 + .4; c, s = math.cos(q), math.sin(q); tube(bend([(exit_ * .97 * c, exit_ * .97 * s, -long + .18), (exit_ * 1.12 * c, exit_ * 1.12 * s, -long * .5), (throat * 1.9 * c, throat * 1.9 * s, .15), (throat * .8 * c, throat * .8 * s, .36)], .15), exit_ * .055, 'hose' if a else 'red', 6)
def mesh(name, faces, uvs):
    """A thing of its own out of some of the faces."""
    used = sorted({i for f in faces for i in f}); new = {i: k for k, i in enumerate(used)}; me = bpy.data.meshes.new(name); me.from_pydata([V[i][:] for i in used], [], [tuple(new[i] for i in f) for f in faces]); me.uv_layers.new(name='uv').data.foreach_set('uv', np.array(uvs, np.float32).ravel())
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.0005); bmesh.ops.dissolve_degenerate(b, dist=.0005, edges=b.edges); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(me); b.free(); me.validate(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.select_set(True); return o
def depth(parts, pts, tri):
    """How deep each corner lies between everything in `pts` and `tri`: rays into the half of space in front of it. It becomes the colour of the corners."""
    tree = BVHTree.FromPolygons(pts, tri, all_triangles=True); RAYS = [Vector((math.sqrt(q) * math.cos(i * 2.39996), math.sqrt(q) * math.sin(i * 2.39996), math.sqrt(1 - q))) for i in range(20) for q in ((i + .5) / 20,)]; FAR = 1.3
    for o in parts:
        me = o.data; k = np.ones((len(me.vertices), 4), np.float32)
        for v in me.vertices:
            m = v.normal.to_track_quat('Z', 'X').to_matrix(); start = v.co + v.normal * .012; lost = 0
            for r in RAYS:
                d = tree.ray_cast(start, m @ r, FAR)[3]
                if d is not None: lost += 1 - (d / FAR) ** .7
            k[v.index, :3] = max(0, 1 - lost / len(RAYS))
        ao = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); ao.data.foreach_set('color', k.ravel()); me.color_attributes.active_color = ao; me.color_attributes.render_color_index = 0; print('AO', o.name, k[:, 0].min(), k[:, 0].mean(), len(me.polygons), 'triangles', len(me.vertices), 'corners')
def pack(path, step=.001):
    """The same file with whole numbers in place of floats: places in steps of a millimetre, or larger ones for what is wider than 65 metres, directions in a byte, and no more corners than 16 bits can count."""
    import json, struct
    raw = open(path, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + n]); old = raw[28 + n:]; out = bytearray(); views, accs = [], []
    def read(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; return np.frombuffer(old, t, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    def view(b, **more): out.extend(b'\0' * (-len(out) % 4)); views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(b), **more}); out.extend(b); return len(views) - 1
    def put(a, kind, comp, **more): accs.append({'bufferView': view(a.tobytes(), target=34963 if kind == 'SCALAR' else 34962, **({} if kind == 'SCALAR' else {'byteStride': a.strides[0]})), 'componentType': comp, 'count': len(a), 'type': kind, **more}); return len(accs) - 1
    for m in j['meshes']:
        q = m['primitives'][0]; A = q['attributes']; P, N_, U, C_ = (read(A[k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0')); I = read(q['indices'])[:, 0]; assert len(P) < 65536, len(P)
        four = lambda a, t: np.c_[a, np.zeros(len(a))].astype(t); mm = four((P / step).round(), '<i2'); depth = C_[:, 0].astype(float) / (1 if C_.dtype.kind == 'f' else np.iinfo(C_.dtype).max)
        q['attributes'] = {'POSITION': put(mm, 'VEC3', 5122, min=[int(x) for x in mm[:, :3].min(0)], max=[int(x) for x in mm[:, :3].max(0)]), 'NORMAL': put(four((N_ * 127).round(), 'i1'), 'VEC3', 5120, normalized=True), 'TEXCOORD_0': put((U.clip(0, 1) * 65535).round().astype('<u2'), 'VEC2', 5123, normalized=True), 'COLOR_0': put(np.repeat((depth * 255).round()[:, None], 4, 1).astype('u1'), 'VEC4', 5121, normalized=True)}; q['indices'] = put(I.astype('<u2'), 'SCALAR', 5123)
    for i in j.get('images', []): v = j['bufferViews'][i['bufferView']]; i['bufferView'] = view(old[v['byteOffset']:v['byteOffset'] + v['byteLength']])
    for x in j['nodes']: x['scale'] = [step] * 3
    for k in ('extensionsUsed', 'extensionsRequired'): j[k] = [*j.get(k, []), 'KHR_mesh_quantization']
    out.extend(b'\0' * (-len(out) % 4)); j['accessors'], j['bufferViews'], j['buffers'] = accs, views, [{'byteLength': len(out)}]; t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4); open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(out)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
