"""
What the figures and the things of the story are built with: shapes, bones, and what things are made of. Only Blender; what `found` brings in was loaded, see ASSET_REGISTER.md.

Places are those of the game: x to its left, y up, z ahead, in metres. Every corner knows up to two bones that move it, what glows in it (GLOW), and
where it lies on itself in metres (`st`), for whatever is knitted, woven or stitched. A part with `twin` exists on the left only: its picture on the
sheet serves the right side too, see bake.py.
"""
import bpy, bmesh, math, random
from pathlib import Path
import numpy as np
from mathutils import Matrix, Vector

TAU = 2 * math.pi
GLOW = dict(none=0, eyeL=1, eyeR=2, flame=3, warm=4, cyan=5, voice=6, pane=7, wire=8, red=9, tint=10, slat=11, lampA=12, lampB=13)
PARTS, BONES, LOOK, ART = [], {}, {}, {}
V = lambda p: Vector((p[0], -p[2], p[1])); G = lambda v: (v[0], v[2], -v[1])


def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    PARTS.clear(); BONES.clear()


def bones(**all_):
    """name=(place, what it hangs on)"""
    BONES.update(all_)


def part(bm, mat, bone, glow='none', smooth=38, twin=False, by=None, art=None, ab=None, st=None, turn=True, flat=False, keep=False):
    """Finishes a part. `by(p)` gives (other bone, how much of it), or both bones before that; `art` lays a print of the sheet onto it, see `print_on`; `ab(p)` is a place on what glows; `flat`: `st` is already the way to lay it onto the sheet; `keep`: every edge is wanted."""
    if turn:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # of a shell with a hole Blender does not know which side is the outer one; the bake throws away what looks inwards. Black is what one looks into
        if mat != 'black' and len(bm.faces) > 24 and any(len(e.link_faces) < 2 for e in bm.edges):
            c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts); out = sum((f.calc_center_median() - c).normalized().dot(f.normal) * f.calc_area() for f in bm.faces) / sum(f.calc_area() for f in bm.faces)
            if out < -.004: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    # rows of faces in one plane are one face
    if glow in ('none', 'tint') and not by and not keep: bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.2), use_dissolve_boundaries=False, verts=bm.verts, edges=bm.edges, delimit={'NORMAL'})
    bm.normal_update(); L = bm.verts.layers; b0, b1, w = L.int.new('b0'), L.int.new('b1'), L.float.new('w'); g, t = bm.faces.layers.int.new('glow'), bm.faces.layers.int.new('twin'); UV = bm.loops.layers.uv; uv, own, long_ = UV.new('art'), UV.new('ab'), UV.get('st') or UV.new('st'); names = list(BONES); var, laid = bm.faces.layers.float.new('var'), bm.faces.layers.int.new('laid'); mine = random.random()
    for v in bm.verts:
        p = G(v.co); first, other, much = (bone, bone, 0) if not by else q if len(q := by(p)) == 3 else (bone, *q); v[b0], v[b1], v[w] = names.index(first), names.index(other), min(1, max(0, much))
    for f in bm.faces:
        f[g], f[t], f[var], f.smooth = GLOW[glow], int(twin), mine, True; mid = f.calc_center_median()
        for l in f.loops:
            p = G(l.vert.co); l[uv].uv = art(G(l.vert.co.lerp(mid, .002)), G(f.normal)) if art else (.0005, .0005); l[own].uv = ab(p) if ab else (0, 0)
            if st: l[long_].uv = st(p)
        q = [l[long_].uv for l in f.loops]; f[laid] = int(flat and abs(sum(a.cross(b) for a, b in zip(q, q[1:] + q[:1]))) > 1e-10)
    me = bpy.data.meshes.new(mat); bm.to_mesh(me); bm.free(); me.materials.append(LOOK[mat]); me.set_sharp_from_angle(angle=math.radians(smooth)); o = bpy.data.objects.new(mat, me); bpy.context.scene.collection.objects.link(o); PARTS.append(o); return o


def frame(axis, up=(0, 1, 0)):
    """Two directions across an axis: the second as far up as it goes."""
    d = Vector(axis).normalized(); u = Vector(up) - d * Vector(up).dot(d)
    if u.length < 1e-3: u = Vector((0, 0, 1)) - d * d.z
    if u.length < 1e-3: u = Vector((1, 0, 0))
    u.normalize(); return d, u.cross(d), u


def grid(rows, closed, caps=(False, False), st=None):
    """Skin over rows of places. `st[i][j]` in metres."""
    bm = bmesh.new(); long_ = bm.loops.layers.uv.new('st'); vs = []; n = len(rows[0])
    for r in rows: one = all((Vector(p) - Vector(r[0])).length < 1e-7 for p in r); a = bm.verts.new(V(r[0])) if one else None; vs.append([a or bm.verts.new(V(p)) for p in r])
    for i in range(len(rows) - 1):
        for j in range(n if closed else n - 1):
            k = (j + 1) % n; q = [(vs[i][j], i, j), (vs[i][k], i, j + 1), (vs[i + 1][k], i + 1, j + 1), (vs[i + 1][j], i + 1, j)]; q = [e for m, e in enumerate(q) if e[0] not in [x[0] for x in q[:m]]]
            if len(q) < 3: continue
            f = bm.faces.new([e[0] for e in q])
            if st:
                for l, e in zip(f.loops, q): l[long_].uv = st(e[1], e[2])
    for end, i in ((caps[0], 0), (caps[1], -1)):
        if end and vs[i][0] is not vs[i][1]: bm.faces.new(vs[i])
    return bm


def spin(profile, mat, at, bone, axis=(0, 1, 0), n=32, shape=None, up=(0, 0, 1), **k):
    """Turned on a lathe: (radius, how far along the axis). `shape(a, how far)` makes it other than round; a = 0 is `up`, a quarter on is to the left of it."""
    d, right, u = frame(axis, up); at = Vector(at); rows = []; far = [0]
    for (r0, a0), (r1, a1) in zip(profile, profile[1:]): far.append(far[-1] + math.hypot(r1 - r0, a1 - a0))
    for r, a in profile: rows.append([tuple(at + d * a + (u * math.cos(TAU * i / n) + right * math.sin(TAU * i / n)) * r * (shape(TAU * i / n, a) if shape else 1)) for i in range(n)])
    big = max(p[0] for p in profile); return part(grid(rows, True, st=lambda i, j: (TAU * big * j / n, far[i])), mat, bone, flat=min([r for r, _ in profile[1:-1]] or [0]) > .6 * big, **k)


def curve(pts, each):
    """Smooth through all places, so many steps from one to the next."""
    p = [Vector(q) for q in pts]; p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]; out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for s in range(each): t = s / each; out.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) / 2)
    return out + [p[-2]]


def tube(pts, r, mat, bone, n=10, each=4, flat=1.0, up=(0, 0, 1), caps=True, closed=False, shape=None, **k):
    """Along a line through these places. `r` a number or r(0..1); `flat` how high against how wide."""
    p = curve(pts, each) if each > 1 else [Vector(q) for q in pts]; rows = []; far = [0.0]; u = None
    for a, b in zip(p, p[1:]): far.append(far[-1] + (b - a).length)
    for i, q in enumerate(p):
        d = (p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]).normalized(); u = frame(d, tuple(u) if u else up)[2]; right = u.cross(d); f = far[i] / far[-1]; R = r(f) if callable(r) else r
        rows.append([tuple(q + (u * math.cos(TAU * j / n) * flat + right * math.sin(TAU * j / n)) * R * (shape(TAU * j / n, far[i]) if shape else 1)) for j in range(n)])
    big = max(r(i / 10) for i in range(11)) if callable(r) else r; return part(grid(rows, True, (caps, caps), st=lambda i, j: (TAU * big * j / n, far[i])), mat, bone, flat=True, **k)


def bevel(bm, edges, by, seg): bmesh.ops.bevel(bm, geom=list(edges), offset=by, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)


def box(c, size, mat, bone, by_=.002, seg=1, axis=(0, 0, 1), up=(0, 1, 0), taper=1.0, **k):
    """`axis` is where its front looks to; `taper` is how wide it is at the top."""
    d, right, u = frame(axis, up); bm = bmesh.new(); at = Vector(c); q = {}
    for x in (-.5, .5):
        for y in (-.5, .5):
            for z in (-.5, .5): q[x, y, z] = bm.verts.new(V(at + right * x * size[0] * (taper if y > 0 else 1) + u * y * size[1] + d * z * size[2]))
    for f in (((-.5, -.5, .5), (.5, -.5, .5), (.5, .5, .5), (-.5, .5, .5)), ((-.5, -.5, -.5), (-.5, .5, -.5), (.5, .5, -.5), (.5, -.5, -.5)), ((-.5, -.5, -.5), (-.5, -.5, .5), (-.5, .5, .5), (-.5, .5, -.5)), ((.5, -.5, -.5), (.5, .5, -.5), (.5, .5, .5), (.5, -.5, .5)), ((-.5, .5, -.5), (-.5, .5, .5), (.5, .5, .5), (.5, .5, -.5)), ((-.5, -.5, -.5), (.5, -.5, -.5), (.5, -.5, .5), (-.5, -.5, .5))): bm.faces.new([q[v] for v in f])
    if by_: bevel(bm, bm.edges, by_, seg)
    return part(bm, mat, bone, st=lambda p: ((Vector(p) - at).dot(right) + (Vector(p) - at).dot(d), (Vector(p) - at).dot(u)), **k)


def sheet(f, mat, bone, n=(12, 12), closed=False, t=0.0, edge=0.0, size=(1, 1), **k):
    """A surface f(u, v), as thick as `t` to the inside."""
    rows = [[f(j / n[0], i / n[1]) for j in range(n[0] if closed else n[0] + 1)] for i in range(n[1] + 1)]; bm = grid(rows, closed, st=lambda i, j: (size[0] * j / n[0], size[1] * i / n[1]))
    if t:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=t)
        if edge: bm.normal_update(); bevel(bm, [e for e in bm.edges if e.calc_face_angle(0) > 1], edge, 1)
    return part(bm, mat, bone, flat=not t and size != (1, 1), **k)


def rivet(at, r, mat, bone, axis=(0, 0, 1), hexa=False, **k):
    if hexa: spin([(r, -.2 * r), (r, .55 * r), (r * .84, .75 * r), (0, .75 * r)], mat, at, bone, axis=axis, n=6, smooth=25, **k)
    else: spin([(r * 1.05, -.2 * r), (r, .25 * r), (r * .72, .6 * r), (0, .75 * r)], mat, at, bone, axis=axis, n=10, **k)


def found(path, name, at, size, bone, tris, turn=0.0, only=None, cut=None, lie=None, first=False, mat=None, **k):
    """A model from elsewhere, standing at `at`, `size` metres at its widest, turned by `turn` to its left; without a `size` it stays as it is. `only`: the objects of it that are wanted; `cut(p)`: what of it is thrown away, in metres around `at`; `lie`: how it is turned before that; `first`: only what is made of its first material, `mat`: only what is made of the one with that number."""
    was = set(bpy.data.objects.keys()); bpy.ops.import_scene.gltf(filepath=str(path)); all_ = [o for o in bpy.data.objects if o.name not in was and o.type == 'MESH' and (not only or any(w in o.name for w in only))]
    for o in all_: o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix()
    bpy.ops.object.select_all(action='DESELECT')
    for o in all_: o.select_set(True)
    bpy.context.view_layer.objects.active = o = all_[0]; bpy.ops.object.join()
    if first: b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[f for f in b.faces if f.material_index], context='FACES'); b.to_mesh(o.data); b.free()
    if mat is not None:
        b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[f for f in b.faces if f.material_index != mat], context='FACES')
        for f in b.faces: f.material_index = 0
        b.to_mesh(o.data); b.free(); o.data.materials[0] = o.data.materials[mat]
    if lie: o.data.transform(lie)
    c = [v.co for v in o.data.vertices]; lo, hi = [Vector([f(v[i] for v in c) for i in range(3)]) for f in (min, max)]; much = size and size / max(hi - lo)
    if size: o.data.transform(Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(much, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))
    me = o.data
    if cut: b = bmesh.new(); b.from_mesh(me); bmesh.ops.delete(b, geom=[f for f in b.faces if cut(G(f.calc_center_median()))], context='FACES'); b.to_mesh(me); b.free()
    d = o.modifiers.new('few', 'DECIMATE'); d.ratio = min(1, tris / sum(len(p.vertices) - 2 for p in me.polygons)); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='few'); me = o.data
    for u in list(me.uv_layers)[1:]: me.uv_layers.remove(u)
    me.uv_layers[0].name = 'own'; m = me.materials[0]; m.name = name; N.tree = m.node_tree; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.name = 'Principled BSDF'; uv = node('UVMap', uv_map='own')
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE': N.tree.links.new(uv.outputs[0], n.inputs['Vector'])
    of = lambda key: N(b.inputs[key].links[0].from_socket) if b.inputs[key].links else b.inputs[key].default_value
    # it has stood here for as long as everything else: dirt in its corners
    hue = of('Base Color'); hue = mix(hue if isinstance(hue, N) else tuple(hue)[:3], (.018, .015, .012), min_(.7, hollow(.02) * 1.1)); feed(b.inputs['Base Color'], hue); LOOK[name] = surfaces(m, hue, of('Roughness'), of('Metallic'), b.inputs['Normal'].links[0].from_socket if b.inputs['Normal'].links else None)
    bm = bmesh.new(); bm.from_mesh(me)
    for v in bm.verts: v.co += V(at)
    for key in set(bpy.data.objects.keys()) - was: bpy.data.objects.remove(bpy.data.objects[key])
    return part(bm, name, bone, turn=False, keep=True, **k)


def studs(places, r, mat, bone, axis=(0, 0, 1), n=7, **k):
    """Rivets in rows: many, and so with few corners."""
    for p in places: spin([(r, -.1 * r), (r * .78, .42 * r), (0, .62 * r)], mat, p, bone, axis=axis, n=n, smooth=80, **k)
def rim(c, w, h, bar, deep, mat, bone, **k):
    """Four bars around an opening that looks to +z."""
    x, y, z = c
    for s in (1, -1): box((x, y + s * (h + bar) / 2, z), (w + 2 * bar, bar, deep), mat, bone, **k); box((x + s * (w + bar) / 2, y, z), (bar, h, deep), mat, bone, **k)
def insulator(at, high, r, bone, axis=(0, 1, 0), sheds=3, **k):
    """Glazed porcelain with sheds that the rain runs off, in an iron foot and under a steel cap."""
    p = [(r * .5, 0)]
    for i in range(sheds): a = high * i / sheds; b = high / sheds; p += [(r * .52, a + b * .12), (r * .98, a + b * .30), (r, a + b * .40), (r * .62, a + b * .66), (r * .50, a + b * .98)]
    spin(p, 'glaze', at, bone, axis=axis, n=20, smooth=60, **k); d = Vector(axis).normalized(); spin([(r * .62, -.10 * high), (r * .72, -.06 * high), (r * .60, .03 * high), (r * .4, .05 * high)], 'dark', at, bone, axis=axis, n=16, **k); spin([(r * .55, 0), (r * .55, .10 * high), (r * .34, .14 * high), (r * .2, .24 * high), (0, .25 * high)], 'steel', tuple(Vector(at) + d * high * .97), bone, axis=axis, n=16, **k)


def print_on(name, at, size, axis=(0, 0, 1), up=(0, 1, 0)):
    """The print `name` lies flat over what looks that way; everything that looks elsewhere has none."""
    d, right, u = frame(axis, up); at = Vector(at); x0, y0, x1, y1 = ART[name]
    def f(p, n):
        q = Vector(p) - at; a, b = q.dot(right) / size[0] + .5, q.dot(u) / size[1] + .5
        return (x0 + (x1 - x0) * min(1, max(0, a)), y1 + (y0 - y1) * (1 - min(1, max(0, b)))) if Vector(n).dot(d) > .5 else (.0005, .0005)
    return f


# ---------- what it is made of ----------
class N:
    """A value in a material, to be reckoned with like a number."""
    tree = None
    def __init__(s, sock): s.s = sock
    def __add__(a, b): return calc('ADD', a, b)
    def __radd__(a, b): return calc('ADD', b, a)
    def __sub__(a, b): return calc('SUBTRACT', a, b)
    def __rsub__(a, b): return calc('SUBTRACT', b, a)
    def __mul__(a, b): return calc('MULTIPLY', a, b)
    def __rmul__(a, b): return calc('MULTIPLY', b, a)
    def __truediv__(a, b): return calc('DIVIDE', a, b)


def node(kind, **k):
    o = N.tree.nodes.new('ShaderNode' + kind)
    for a, v in k.items(): setattr(o, a, v)
    return o
def feed(sock, x):
    if isinstance(x, N): N.tree.links.new(x.s, sock)
    else: sock.default_value = (*x, 1) if isinstance(x, tuple) and len(x) == 3 and len(sock.default_value) == 4 else x
def calc(op, *v):
    o = node('Math', operation=op)
    for i, x in enumerate(v): feed(o.inputs[i], x)
    return N(o.outputs[0])
sin_, abs_, fract, floor_ = [lambda x, op=op: calc(op, x) for op in ('SINE', 'ABSOLUTE', 'FRACT', 'FLOOR')]
min_, max_, pow_ = [lambda a, b, op=op: calc(op, a, b) for op in ('MINIMUM', 'MAXIMUM', 'POWER')]
def ramp(x, a, b): o = node('MapRange', interpolation_type='SMOOTHSTEP'); feed(o.inputs[0], x); o.inputs[1].default_value, o.inputs[2].default_value = a, b; return N(o.outputs[0])
def mix(a, b, f):
    if isinstance(a, tuple) or isinstance(b, tuple) or (isinstance(a, N) and a.s.type == 'RGBA'): o = node('Mix', data_type='RGBA'); feed(o.inputs[0], f); feed(o.inputs[6], a); feed(o.inputs[7], b); return N(o.outputs[2])
    return a * (1.0 - f) + b * f
def place(scale=(1, 1, 1), at=None): o = node('Mapping'); feed(o.inputs[0], at or N(node('NewGeometry').outputs['Position'])); o.inputs['Scale'].default_value = scale; return N(o.outputs[0])
def noise(scale, detail=4, rough=.6, at=None, stretch=(1, 1, 1)): o = node('TexNoise'); feed(o.inputs['Vector'], place(stretch, at)); o.inputs['Scale'].default_value, o.inputs['Detail'].default_value, o.inputs['Roughness'].default_value = scale, detail, rough; return N(o.outputs[0])
def cracks(scale, at=None): o = node('TexVoronoi', feature='DISTANCE_TO_EDGE'); feed(o.inputs['Vector'], at or place()); o.inputs['Scale'].default_value = scale; return N(o.outputs['Distance'])
def st(): o = node('SeparateXYZ'); N.tree.links.new(node('UVMap', uv_map='st').outputs[0], o.inputs[0]); return N(o.outputs[0]), N(o.outputs[1])
def var(): return N(node('Attribute', attribute_name='var').outputs['Fac'])
def edges(r=.004):
    """1 where something sticks out sharply, as it wears off there first."""
    b, g, d = node('Bevel', samples=8), node('NewGeometry'), node('VectorMath', operation='DOT_PRODUCT'); b.inputs['Radius'].default_value = r; N.tree.links.new(b.outputs[0], d.inputs[0]); N.tree.links.new(g.outputs['Normal'], d.inputs[1]); return ramp(1.0 - N(d.outputs['Value']), .006, .10) * (1.0 - hollow(r * 3))
def hollow(far=.04): o = node('AmbientOcclusion', samples=12); o.inputs['Distance'].default_value = far; return 1.0 - N(o.outputs['AO'])
def upward(): o = node('SeparateXYZ'); N.tree.links.new(node('NewGeometry').outputs['Normal'], o.inputs[0]); return N(o.outputs[2])
def height(): o = node('SeparateXYZ'); N.tree.links.new(node('NewGeometry').outputs['Position'], o.inputs[0]); return N(o.outputs[2])


PRINTS = {}
def stuff(name, make, prints=True):
    """`make()` gives colour, how rough, how much of a metal, and how high in metres. `prints`: 'worn' has lost some of its letters, 'whole' none."""
    m = bpy.data.materials.new(name); LOOK[name] = m; N.tree = m.node_tree; hue, rough, metal, high = make()
    if prints and PRINTS:
        uv = node('UVMap', uv_map='art'); a, h = node('TexImage', image=PRINTS['hue'], extension='EXTEND'), node('TexImage', image=PRINTS['high'], extension='EXTEND')
        for i in (a, h): N.tree.links.new(uv.outputs[0], i.inputs[0])
        worn = ramp(noise(70, 6, .7), .64, .56) if prints == 'worn' else 1.0; on = N(a.outputs['Alpha']) * worn; hue, rough, metal, high = mix(hue, N(a.outputs['Color']), on), mix(rough, .42, on), metal * (1.0 - on), high + N(h.outputs[0]) * .0012 - .0006
    b = m.node_tree.nodes['Principled BSDF']; bump = node('Bump'); bump.inputs['Distance'].default_value = 1; bump.inputs['Strength'].default_value = 1; feed(bump.inputs['Height'], high); up = bump.outputs[0]
    feed(b.inputs['Base Color'], hue); feed(b.inputs['Roughness'], rough); feed(b.inputs['Metallic'], metal); m.node_tree.links.new(up, b.inputs['Normal'])
    return surfaces(m, hue, rough, metal, up)
def surfaces(m, hue, rough, metal, up):
    """For the sheets: colour alone, metal and rough together, and plain white to catch the light on."""
    o = node('Emission'); o.name = 'HUE'; feed(o.inputs[0], hue); c = node('CombineColor'); feed(c.inputs[0], metal); feed(c.inputs[1], rough); o = node('Emission'); o.name = 'SURF'; m.node_tree.links.new(c.outputs[0], o.inputs[0]); o = node('BsdfDiffuse'); o.name = 'WHITE'; o.inputs[0].default_value = (.8, .8, .8, 1)
    if up: m.node_tree.links.new(up, o.inputs['Normal'])
    return m


def worn(hue, hue2, under, rough=.42, metal=0.0, wear=.8, rust=.6, grain=.00018, thick=.00035, scale=1.0, streak=.6):
    """Paint on metal that has stood outside for long: worn at the edges, chipped, with rust around it and dirt where nobody wipes. `under` is (colour, rough, metal)."""
    def make():
        e, fine, cloud = edges(), noise(95 * scale, 7, .72), noise(11 * scale, 5); dirt = hollow(.03); run = noise(34, 5, .6, stretch=(1, 1, .09))
        bare = min_(1.0, ramp(e * .55 + fine, .78 - .16 * wear, .84 - .16 * wear) + ramp(noise(38 * scale, 8, .8), .735 - .05 * wear, .75 - .05 * wear)); near = min_(1.0, ramp(e * .5 + fine, .66 - .14 * wear, .84 - .14 * wear) * .8 + ramp(run, .58, .74) * streak * ramp(cloud, .4, .6))
        c = mix(hue, hue2, ramp(cloud, .3, .7)); c = mix(c, (.115, .038, .010), near * rust * (1.0 - bare * .6)); c = mix(c, mix(under[0], (.13, .042, .012), ramp(fine, .5, .62) * rust), bare)
        c = mix(c, (.018, .016, .013), min_(.88, dirt * 1.5 * ramp(noise(30, 6), .28, .62))); dust = ramp(upward(), .5, .95) * ramp(noise(26, 7), .42, .7) * .4; c = mix(c, (.10, .09, .075), dust)
        r = mix(rough + (cloud - .5) * .24, .82, min_(1.0, near * rust + dust)); r = mix(r, under[1], bare * .8); return c, min_(.95, r + dirt * .25), mix(metal, under[2], bare) * (1.0 - near * rust * .5), noise(330, 3) * grain - bare * thick + noise(60, 2) * grain * 1.5
    return make


def bright(hue, dull, green=None, rough=.24, much=.5, brush=0.0):
    """Brass, copper, steel: bright where hands and weather rub it, dull below, and green in the corners."""
    def make():
        e, cloud, fine = edges(.003), noise(17, 6, .65), noise(120, 6, .7); d = hollow(.02); tarnish = min_(1.0, max_(0.0, ramp(cloud, .36, .66) * much + d * 1.1 - e * .7)); c = mix(hue, dull, tarnish); r = rough + tarnish * .34 + (fine - .5) * .16
        if green: g = min_(1.0, max_(0.0, d * 1.6 * ramp(noise(42, 6, .7), .38, .6) + ramp(noise(23, 7, .7), .66 - .16 * much, .80 - .16 * much) * much * .85 + ramp(noise(30, 5, .6, stretch=(1, 1, .1)), .54, .70) * max(0, much - .45) - e * .5)); c, r, m = mix(c, green, g * .85), mix(r, .86, g), 1.0 - g * .85
        else: m = 1.0 - tarnish * .15
        return mix(c, (.012, .010, .008), min_(.8, d * d * 1.8)), min_(.95, max_(.08, r)), m, (noise(240, 3) * .00005 if not brush else noise(300, 3, stretch=(1, 1, .02)) * .00005 * brush) - ramp(cracks(60), .012, .0) * .00004
    return make


def knit(hue, dark, gauge=.0062):
    """Wool, stitch by stitch: every one is a V."""
    def make():
        s, t = st(); x, y = s / gauge, t / (gauge * .78); a = fract(x); lean = abs_(a - .5) * 1.1; b = fract(y + lean); leg = sin_(fract(x * 2.0) * math.pi); row = sin_(b * math.pi); h = pow_(max_(0.0, leg), .55) * pow_(max_(0.0, row), .5); fuzz = noise(900, 3, .7)
        c = mix(dark, hue, ramp(h + (fuzz - .5) * .5, .15, .85)); c = mix(c, tuple(v * .55 for v in hue), ramp(noise(14, 5), .52, .75) * .6); c = mix(c, (.02, .016, .014), min_(.8, hollow(.03) * 1.1)); return c, .93, 0.0, h * .0016 + fuzz * .0005
    return make


def straw():
    s, t = st(); g = .0066; x, y = s / g, t / (g * 1.15); r = floor_(y); b = fract(y); a = fract(x + (b - .5) * (fract(r * .5) * 4.0 - 1.0) * 1.1); h = pow_(max_(0.0, sin_(a * math.pi)), .5) * pow_(max_(0.0, sin_(b * math.pi)), .6); tone = noise(1.0, 1, at=N(node('UVMap', uv_map='st').outputs[0]), stretch=(120, 150, 1)); split = noise(500, 4, stretch=(1, 1, .3))
    c = mix((.22, .12, .035), mix((.62, .42, .15), (.74, .56, .26), tone), ramp(h, .1, .7)); c = mix(c, (.10, .055, .02), ramp(noise(9, 6), .55, .75) * .7); return mix(c, (.03, .02, .012), min_(.7, hollow(.03))), .78, 0.0, h * .0013 + split * .0002


def leather(hue, dark, shine=.42):
    def make():
        e, cloud = edges(.005), noise(16, 6, .65); pores = ramp(cracks(420), .0, .16); fold = ramp(noise(38, 5, .62, stretch=(1, 1, 2.6)), .62, .50); rub = min_(1.0, e * 1.1 * ramp(noise(70, 6), .35, .6) + ramp(noise(33, 8, .75), .62, .70) * .7); c = mix(mix(hue, dark, ramp(cloud, .35, .7)), tuple(min(1, v * 2.3 + .02) for v in hue), rub * .75)
        c = mix(c, (.012, .010, .009), min_(.85, hollow(.03) * 1.3)); mud = ramp(height(), .075, .0) * ramp(noise(40, 7), .36, .6); return mix(c, (.085, .066, .048), mud * .8), mix(mix(shine, .7, rub), .92, mud), 0.0, pores * .00012 + fold * .0004 - rub * .0001
    return make


def china(tint=(.80, .775, .70), smoked=1.0):
    """Porcelain: a thick glaze with a net of hairline cracks, chipped to the raw body at the edges, brown where it got hot."""
    def make():
        e, d = edges(.006), hollow(.035); cloud = noise(7, 5); net = ramp(cracks(17), .010, .0) * ramp(noise(6, 4), .44, .6); net2 = ramp(cracks(38), .010, .0) * ramp(noise(9, 4), .54, .66); chip = min_(1.0, ramp(e * .5 + noise(60, 6, .7), .80, .83) + ramp(noise(21, 8, .75), .725, .735))
        c = mix(tint, tuple(v * .86 for v in tint), ramp(cloud, .35, .7)); c = mix(c, (.20, .13, .075), min_(1.0, net + net2 * .7) * .75); c = mix(c, (.36, .20, .09), ramp(noise(5, 6, .65), .60, .78) * .45); c = mix(c, mix((.55, .47, .36), (.30, .22, .15), noise(80, 5)), chip); run = ramp(noise(26, 5, .6, stretch=(1, 1, .08)), .56, .74) * .35
        soot = ramp(height(), .86, .765) * ramp(noise(19, 6, .7), .30, .66) * .8 * smoked; c = mix(mix(c, (.10, .07, .045), run), (.055, .034, .020), soot)
        c = mix(c, (.05, .036, .024), min_(.85, d * 1.2 * ramp(noise(26, 6), .25, .6)))
        return c, mix(mix(.10, .22, cloud), .8, min_(1.0, chip + run * .4 + soot * .5 + d * .3)), 0.0, noise(18, 2) * .0006 - chip * .0011 - net * .00012
    return make


def braid(hue, hue2, thick=.004):
    """The cloth around an old cable: threads that cross."""
    def make():
        s, t = st(); a, b = (s + t) / thick, (s - t) / thick; u, v = sin_(fract(a) * math.pi), sin_(fract(b) * math.pi); over = ramp(sin_(a * math.pi) * sin_(b * math.pi), -.1, .1); h = max_(u * over, v * (1.0 - over)); c = mix(hue, hue2, ramp(sin_(floor_(a) * 1.57), .2, .6)); c = mix(tuple(v_ * .2 for v_ in hue), c, ramp(h, .15, .7))
        return mix(c, (.015, .013, .012), min_(.85, hollow(.02) * 1.3 + ramp(noise(30, 5), .5, .7) * .4)), .8, 0.0, h * .0006
    return make


def soft(hue, rough=.6, grain=.0001, dust=.5):
    """Rubber, plastic, plain cloth."""
    def make():
        e = edges(.003); f = noise(60, 6, .7); d = ramp(f, .45, .7) * dust; c = mix(hue, tuple(min(1, v * 2 + .035) for v in hue), min_(1.0, e * .6 + d * .35)); return mix(c, (.01, .009, .008), min_(.8, hollow(.02) * 1.2)), min_(.95, rough + d * .2), 0.0, noise(700, 2) * grain
    return make


def wood():
    """Beech under old varnish, dark where hands have held it."""
    grain_ = noise(60, 6, .65, stretch=(1, 1, .12)); e = edges(.005); c = mix((.33, .135, .045), (.17, .060, .020), ramp(grain_, .35, .65)); c = mix(c, (.50, .29, .13), e * ramp(noise(50, 6), .4, .6) * .8); c = mix(c, (.05, .022, .010), ramp(noise(9, 5), .5, .75) * .7); return mix(c, (.02, .012, .008), min_(.8, hollow(.02) * 1.3)), .30 + e * .4, 0.0, grain_ * .0003


def timber(way, hue, dark):
    """Veneer under old varnish; `way` is where its grain runs: 0 across, 2 up."""
    def make():
        s = [1, 1, 1]; s[way] = .07; fine, wide = noise(95, 7, .7, stretch=s), noise(9, 4, .55, stretch=s); e = edges(.004); pore = ramp(noise(260, 3, .7, stretch=s), .60, .72); c = mix(hue, dark, ramp(wide + (fine - .5) * .5, .32, .68)); c = mix(c, tuple(v * .35 for v in dark), pore * .7); c = mix(c, tuple(min(1, v * 2.1) for v in hue), e * ramp(noise(50, 6), .36, .6) * .8)
        wet = ramp(height(), .50, .13) * ramp(noise(14, 6), .3, .62); c = mix(c, tuple(v * .3 for v in dark), wet * .7); return mix(c, (.014, .010, .007), min_(.85, hollow(.025) * 1.4)), min_(.9, .24 + e * .3 + wet * .4 + pore * .12 + (fine - .5) * .1), 0.0, (fine - .5) * .0002 - pore * .00012
    return make


def stone(hue, chips, rough=.3, scale=46):
    """Terrazzo: chips of stone in cement, ground and waxed, dull at the bottom where the mop ends."""
    def make():
        o = node('TexVoronoi', feature='F1'); feed(o.inputs['Vector'], place()); o.inputs['Scale'].default_value = scale; q = node('SeparateColor'); N.tree.links.new(o.outputs['Color'], q.inputs[0]); a, b = N(q.outputs[0]), N(q.outputs[1]); chip = ramp(N(o.outputs['Distance']), .42, .34) * ramp(a, .30, .34); c = mix(hue, mix(chips[0], chips[1], ramp(b, .4, .6)), chip)
        c = mix(c, (.014, .012, .010), min_(.85, hollow(.04) * 1.3 + ramp(noise(8, 6, .7), .5, .8) * .3)); e = edges(.006); gone = ramp(e * .5 + noise(50, 6, .7), .80, .84); return mix(c, hue, gone), min_(.95, rough + gone * .5 + ramp(noise(11, 5), .4, .7) * .3), 0.0, noise(200, 3) * .00008 - gone * .0012
    return make


def slate():
    """The board of an old switch: dark stone with pale veins, oiled by many sleeves."""
    vein = ramp(abs_(noise(3.4, 7, .6) - .5), .022, .0) * ramp(noise(5, 4), .42, .6); cloud = noise(6, 6, .6); c = mix((.016, .018, .022), (.034, .038, .043), ramp(cloud, .3, .7)); c = mix(c, (.26, .26, .25), vein * .5); return mix(c, (.008, .007, .006), min_(.85, hollow(.03) * 1.3)), .24 + (cloud - .5) * .3 + vein * .2, 0.0, noise(70, 5) * .00015 - vein * .0002


def pane():
    """Dirt on glass. How thick it lies goes to where metal would be: a pane has none."""
    f, h = noise(48, 7, .7), hollow(.02); run = ramp(noise(40, 5, .6, stretch=(1, 1, .05)), .52, .72); wipe = ramp(noise(7, 3), .36, .6); much = min_(.9, ramp(f, .42, .8) * .34 * wipe + run * .22 + h * .75 + .035); return mix((.42, .36, .26), (.10, .075, .045), h), .12 + much * .5, much, f * .00006


STUFF = dict(
    iron=worn((.018, .088, .064), (.010, .052, .042), ((.16, .15, .14), .42, 1.0), .38, wear=1.05, rust=.85, streak=.9), dark=worn((.030, .032, .036), (.018, .020, .024), ((.17, .165, .16), .38, 1.0), .46, metal=.35, wear=.7, rust=.45), enamel=worn((.76, .74, .67), (.66, .63, .55), ((.06, .045, .035), .7, .3), .2, wear=.55, rust=.8, thick=.0006, grain=.00005), lacquer=worn((.42, .022, .018), (.30, .014, .012), ((.16, .15, .14), .4, 1.0), .28, wear=.6, rust=.3),
    brass=bright((.83, .56, .20), (.26, .135, .040), (.10, .27, .20), .22, .42), copper=bright((.86, .41, .22), (.25, .085, .040), (.085, .30, .235), .24, .45), verdigris=bright((.40, .17, .085), (.115, .050, .030), (.105, .315, .25), .34, 1.0), steel=bright((.56, .57, .59), (.16, .15, .145), None, .24, .5, 1.0), bristle=soft((.10, .055, .028), .8),
    oak=timber(2, (.235, .098, .034), (.100, .038, .013)), plank=timber(0, (.235, .098, .034), (.100, .038, .013)), terrazzo=stone((.10, .096, .09), ((.30, .28, .25), (.026, .024, .024))), slate=slate, paint=worn((.72, .72, .70), (.58, .58, .57), ((.16, .15, .14), .42, 1.0), .34, wear=.5, rust=.35, streak=.5), zinc=bright((.40, .42, .44), (.17, .17, .18), None, .36, .6, .5), shield=worn((.76, .74, .67), (.66, .63, .55), ((.06, .045, .035), .7, .3), .2, wear=.35, rust=.8, thick=.0006, grain=.00005), lino=soft((.018, .060, .046), .34, .00005, .7), paper=soft((.66, .61, .49), .85, .00004, .2), glaze=china(smoked=0.0), bakelite=soft((.055, .020, .012), .22, 0, .25),
    wool=knit((.50, .022, .020), (.13, .006, .006)), straw=straw, ribbon=soft((.33, .012, .016), .55, .0002), silk=braid((.46, .016, .022), (.30, .010, .016), .0022), wax=soft((.36, .010, .012), .22, .0003, .1), boot=leather((.060, .030, .016), (.026, .014, .009)), hide=leather((.27, .115, .040), (.13, .050, .018), .38), rubber=soft((.016, .016, .018), .62, .0002), china=china(), raw=soft((.60, .55, .47), .8, .0003, .3), cable=braid((.055, .050, .048), (.30, .055, .030)), cord=braid((.20, .085, .025), (.45, .24, .07)), pane=pane, tweed=braid((.075, .070, .062), (.040, .040, .046), .0052), shirt=soft((.62, .60, .54), .85, .0002, .25), visor=worn((.012, .150, .075), (.008, .095, .050), ((.55, .40, .18), .3, 1.0), .12, wear=.4, rust=.2, grain=.00004), board=soft((.010, .055, .040), .4, .00005, .2), wood=wood, black=soft((.004, .004, .005), .3, 0, .1))


def make_stuff():
    for k, f in STUFF.items(): stuff(k, f, prints='whole' if k in ('paper', 'shield') else 'worn' if k in ('enamel', 'brass', 'board', 'china', 'hide', 'iron', 'dark', 'lacquer', 'steel', 'black', 'paint', 'oak', 'glaze') else '')
    # what glows is painted by the game
    for k, hue in (('light', (0, 0, 0)), ('lens', (.004, .005, .007))): stuff(k, lambda hue=hue: (hue, .06, 0.0, 0.0), False)
