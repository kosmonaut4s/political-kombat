"""Kai 9: half man, half chrome. Run by Blender without a window, after `python tools/characters/heroes/base.py cyborg`:

    blender -b -P tools/characters/heroes/cyborg.py

The body, trousers, boots and hair come from <work>/cyborg/base.glb; everything else (machine arm, plates of the face, coat, top, lights and all
pictures) is made here. Writes <work>/cyborg/cyborg_raw.glb. All places are those of the game: metres, y up, the figure looks along +z.
"""
import math
from pathlib import Path
import bmesh, bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
ROOT = Path((HERE / '.work').read_text(encoding='utf-8').strip())
WORK = ROOT / 'cyborg'; TEX = WORK / 'tex'
KEYS = ('angry', 'pain', 'smile', 'blink', 'open')
rng = np.random.default_rng(9)

# ---------------------------------------------------------------- small helpers
V3 = lambda *a: np.array(a, float)
unit = lambda v: np.asarray(v, float) / max(1e-9, np.linalg.norm(v))
across = lambda v, a: unit(np.asarray(v, float) - np.dot(v, a) * np.asarray(a))      # the part of v at right angles to a
to_b = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
to_g = lambda p: np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)
def ramp(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def pixels(path):
    im = bpy.data.images.load(str(path)); w, h = im.size; a = np.empty(w * h * 4, 'f4'); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    return a.reshape(h, w, 4)                                                         # row 0 is v = 0
def picture(name, a, data=False):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=a.shape[2] == 4)
    if data: im.colorspace_settings.name = 'Non-Color'
    if a.shape[2] == 3: a = np.dstack([a, np.ones((h, w))])
    im.pixels.foreach_set(np.clip(a, 0, 1).astype('f4').ravel()); im.filepath_raw = str(TEX / f'k_{name}.png'); im.file_format = 'PNG'; im.save(); im.pack()
    return im
def halve(a):
    return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
def blur(a, s):
    """Gauss in the frequencies; pictures repeat at their edges."""
    fy, fx = np.fft.fftfreq(a.shape[0]), np.fft.rfftfreq(a.shape[1]); g = np.exp(-2 * (np.pi * s) ** 2 * (fy[:, None] ** 2 + fx[None] ** 2))
    return np.fft.irfft2(np.fft.rfft2(a, axes=(0, 1)) * (g if a.ndim == 2 else g[..., None]), a.shape[:2], axes=(0, 1))
def noise(h, w, sx, sy=None):
    """Even noise with a grain of sx by sy pixels, mean 0, spread 1."""
    n = rng.normal(size=(h, w)); fy, fx = np.fft.fftfreq(h), np.fft.rfftfreq(w); sy = sx if sy is None else sy
    n = np.fft.irfft2(np.fft.rfft2(n) * np.exp(-2 * np.pi ** 2 * ((sy * fy[:, None]) ** 2 + (sx * fx[None]) ** 2)), (h, w)); return n / n.std()
def bumps(h, k):
    """Normal map of a height map."""
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, -dy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5

# ---------------------------------------------------------------- the body from base.py
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(WORK / 'base.glb'), bone_heuristic='BLENDER')
O = {o.name: o for o in bpy.data.objects}
ARM = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for n in list(O):
    if O[n].type == 'MESH' and (not n.startswith('m_') or n in ('m_hair_b', 'm_hair_c', 'm_hair_d')): bpy.data.objects.remove(O.pop(n))
J = {b.name: to_g(np.array(ARM.matrix_world @ b.head_local)) for b in ARM.data.bones}
BONES = list(J)

def co(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return to_g(np.array([o.matrix_world @ Vector(p) for p in a.reshape(-1, 3)]))
def weights(o):
    name = [g.name for g in o.vertex_groups]; w = np.zeros((len(o.data.vertices), len(BONES)))
    for i, v in enumerate(o.data.vertices):
        for g in v.groups:
            if name[g.group] in J: w[i, BONES.index(name[g.group])] = g.weight
    return w / np.maximum(w.sum(1, keepdims=True), 1e-9)
def tree(p, f): return BVHTree.FromPolygons([Vector(q) for q in p], [list(map(int, t)) for t in f])
def hit(t, a, d, far=2.0):
    """First hit of a ray that comes from outside: from a + d * far back to a."""
    q, n, i, _ = t.ray_cast(Vector(a + d * far), Vector(-d), far); return (np.array(q), np.array(n), i) if q is not None else (None, None, None)
def near(t, p): q, n, i, d = t.find_nearest(Vector(p)); return np.array(q), np.array(n), i, d

SKIN = O['m_skin']; sp, sw = co(SKIN), weights(SKIN); sf = [tuple(p.vertices) for p in SKIN.data.polygons]; ST = tree(sp, sf)
sm = {k.name: to_g(np.array([k.data[i].co for i in range(len(sp))]) - np.array([SKIN.data.shape_keys.key_blocks[0].data[i].co for i in range(len(sp))])) for k in SKIN.data.shape_keys.key_blocks[1:]}
eye = co(O['m_eyes']); EYE = eye[eye[:, 0] < 0].mean(0)                                # middle of the right eye ball
YE, YM = EYE[1], co(O['m_teeth'])[:, 1].mean()                                       # height of eyes and mouth
CHIN = sp[(np.abs(sp[:, 0]) < .012) & (sp[:, 2] > J['head'][2] + .05) & (sp[:, 1] < YM) & (sp[:, 1] > YM - .09)][:, 1].min()
print('eye', EYE.round(3), 'mouth', round(YM, 3), 'chin', round(CHIN, 3), 'top', sp[:, 1].max().round(3))

# ---------------------------------------------------------------- collecting made parts
class Kit:
    """Corners, faces, picture places, bones and sway of a mesh in the making."""
    def __init__(s): s.v, s.f, s.uv, s.w, s.s, s.m, s.n = [], [], [], [], [], {k: [] for k in KEYS}, 0
    def add(s, v, f, uv, w, sway=0., morph=None):
        v = np.asarray(v, float).reshape(-1, 3); k = len(v)
        if isinstance(w, str): a = np.zeros(len(BONES)); a[BONES.index(w)] = 1; w = a[None]
        if len(w) == 1: w = np.tile(w, (k, 1))
        s.v.append(v); s.f += [tuple(int(i) + s.n for i in q) for q in f]; s.uv.append(np.asarray(uv, float).reshape(-1, 2)); s.w.append(w); s.s.append(np.broadcast_to(sway, k).astype(float))
        for q in KEYS: s.m[q].append(morph[q] if morph else np.zeros((k, 3)))
        s.n += k; return s
    def mesh(s, name, material, sharp=38, sway=False, morph=False, flip=False):
        v, uv, w, me = np.concatenate(s.v), np.concatenate(s.uv), np.concatenate(s.w), bpy.data.meshes.new(name)
        me.from_pydata(to_b(v).tolist(), [], s.f); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(material)
        l = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', l); me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[l].ravel())
        for b in BONES: o.vertex_groups.new(name=b)
        bm = bmesh.new(); bm.from_mesh(me); d = bm.verts.layers.deform.verify()
        top = np.argsort(-w, axis=1)[:, :4]
        for i, x in enumerate(bm.verts):
            t = [(int(k), float(w[i, k])) for k in top[i] if w[i, k] > .004]; q = sum(a for _, a in t)
            for k, a in t: x[d][k] = a / q
        for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp))
        for f in bm.faces: f.smooth = True
        bm.to_mesh(me); bm.free()
        if sway: me.attributes.new('_SWAY', 'FLOAT', 'POINT').data.foreach_set('value', np.concatenate(s.s))
        if morph:
            o.shape_key_add(name='Basis')
            for k in KEYS: o.shape_key_add(name=k, from_mix=False).data.foreach_set('co', to_b(v + np.concatenate(s.m[k])).ravel())
        dress(o); return o
def dress(o):
    if not any(m.type == 'ARMATURE' for m in o.modifiers): o.modifiers.new('a', 'ARMATURE').object = ARM
    o.parent = ARM.parent if ARM.parent else None

def grid(r, c, flip=False, ring=False, tri=False):
    """tri: triangles that are the same from both sides, for cloth and its lining."""
    if tri: return [t[::-1] if flip else t for a, b, d, e in grid(r, c, False, ring) for t in ((a, b, d), (a, d, e))]
    q = []
    for i in range(r - 1):
        for j in range(c if ring else c - 1):
            k = (j + 1) % c if ring else j + 1; a = (i * c + j, i * c + k, (i + 1) * c + k, (i + 1) * c + j); q.append(a[::-1] if flip else a)
    return q
class Tile:
    """A rectangle of the picture; what lies on it takes a piece as large as itself, so that brush marks keep their size."""
    def __init__(s, u0, v0, u1, v1, size): s.r, s.size = (u0, v0, u1, v1), size         # size: metres across the rectangle
    def __call__(s, a, b, turn=False):
        u0, v0, u1, v1 = s.r; a, b = np.asarray(a, float), np.asarray(b, float); m = .004
        if turn: a, b = b, a
        w, h = (u1 - u0 - 2 * m), (v1 - v0 - 2 * m); sa, sb = a.max() - a.min(), b.max() - b.min(); k = min(1 / s.size, 1 / max(sa, 1e-6), h / w / max(sb, 1e-6))
        ru, rv = rng.random() * max(0, 1 - sa * k), rng.random() * max(0, h / w - sb * k)
        return np.stack([u0 + m + w * (ru + (a - a.min()) * k), v0 + m + w * (rv + (b - b.min()) * k)], -1)
    def flat(s, n): u0, v0, u1, v1 = s.r; return np.tile([(u0 + u1) / 2, (v0 + v1) / 2], (n, 1))

def frame(a, ref): e = across(ref, a); return e, np.cross(a, e)
def tube(kit, path, r, tile, bone, seg=8, sway=0., cap=True, glow=False):
    """A round line along a path; `bone` is a name, or the weights of every point of the path."""
    p = np.asarray(path, float); n = len(p); t = np.gradient(p, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); r = np.broadcast_to(r, n)
    e = across([.3, .2, 1] if abs(t[0][2]) < .8 else [0, 1, 0], t[0]); a = np.linspace(0, 2 * np.pi, seg + 1); rows = []
    for i in range(n): e = across(e, t[i]); f = np.cross(t[i], e); rows.append(p[i] + r[i] * (np.cos(a)[:, None] * e + np.sin(a)[:, None] * f))
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; v = np.concatenate(rows)
    uv = tile.flat(len(v)) if glow else tile(np.tile(a * r.mean(), n), np.repeat(along, seg + 1))
    w = bone if isinstance(bone, str) else np.repeat(bone, seg + 1, 0); f = grid(n, seg + 1)
    if cap: f += [tuple(range(seg))[::-1], tuple((n - 1) * (seg + 1) + k for k in range(seg))]
    kit.add(v, f, uv, w, np.repeat(np.broadcast_to(sway, n), seg + 1))
def lathe(kit, at, axis, prof, tile, bone, seg=16, ref=(.31, .2, .93), cap=True, squash=1., glow=False):
    """Turned part: prof is a list of (way along the axis, radius)."""
    axis = unit(axis); e, g = frame(axis, ref); a = np.linspace(0, 2 * np.pi, seg + 1); c = np.cos(a)[:, None] * e + np.sin(a)[:, None] * g * squash
    v = np.concatenate([at + axis * t + r * c for t, r in prof]); d = np.r_[0, np.cumsum([math.dist(p, q) for p, q in zip(prof, prof[1:])])]
    uv = tile.flat(len(v)) if glow else tile(np.tile(a * max(r for _, r in prof) * .7, len(prof)), np.repeat(d, seg + 1)); f = grid(len(prof), seg + 1); n = len(prof)
    if cap: f += [tuple(range(seg))[::-1], tuple((n - 1) * (seg + 1) + k for k in range(seg))]
    kit.add(v, f, uv, bone)
def loft(kit, p0, p1, e, rows, tile, bone, seg=12, n=2.6):
    """A limb from p0 to p1: rows of (way 0..1, half width along e, half height); n = 2 round, larger = box with round edges."""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float); L = np.linalg.norm(p1 - p0); ax = (p1 - p0) / L; e, g = frame(ax, e); a = np.linspace(0, 2 * np.pi, seg + 1)
    c, s = np.cos(a), np.sin(a); c, s = np.sign(c) * np.abs(c) ** (2 / n), np.sign(s) * np.abs(s) ** (2 / n)
    v = np.concatenate([p0 + ax * L * t + np.outer(c * x, e) + np.outer(s * y, g) for t, x, y in rows]); m = len(rows)
    kit.add(v, grid(m, seg + 1) + [tuple(range(seg))[::-1], tuple((m - 1) * (seg + 1) + k for k in range(seg))], tile(np.tile(a * rows[m // 2][1], m), np.repeat([r[0] * L for r in rows], seg + 1)), bone)
def edged(n, c):
    """Places 0..1 of a row of n steps with two more at each end for a round edge of the share c, and how deep they lie."""
    return np.r_[0, c * .3, np.linspace(c, 1 - c, n + 1), 1 - c * .3, 1], np.r_[1, .3, np.zeros(n + 1), .3, 1]
def plate(kit, at, nu, nv, size, thick, tile, bone, edge=.0022, turn=False, morph=None, sway=0.):
    """A plate with round edges. at(u, v, deep) gives its points; size = its width and height in metres."""
    (a, da), (b, db) = edged(nu, min(.4, edge / size[0])), edged(nv, min(.4, edge / size[1])); u, v = np.tile(a, len(b)), np.repeat(b, len(a)); d = np.maximum(np.tile(da, len(b)), np.repeat(db, len(a))) * thick
    p = at(u, v, d); m = np.array([.5, .52, .5]); o = at(m, m[[0, 0, 1]], np.zeros(3)); low = at(m[:1], m[:1], np.array([thick]))[0]
    f = grid(len(b), len(a), np.dot(np.cross(o[1] - o[0], o[2] - o[0]), o[0] - low) < 0)
    kit.add(p, f, tile(u * size[0], v * size[1], turn), bone, sway, morph)
def shell(kit, p0, p1, ref, prof, arc, way, thick, tile, bone, nu=8, nv=6, squash=1., edge=.0022, turn=False):
    """A curved plate around the line p0-p1: prof(t) its radius, arc its angles from ref in degrees, way the part of the line it covers."""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float); L = np.linalg.norm(p1 - p0); ax = (p1 - p0) / L; e, g = frame(ax, ref); a0, a1 = map(math.radians, arc); t0, t1 = way
    def at(u, v, d):
        t, a = t0 + (t1 - t0) * v, a0 + (a1 - a0) * u; r = prof(t) - d
        return p0 + ax * (L * t)[:, None] + (np.cos(a) * r)[:, None] * e + (np.sin(a) * r * squash)[:, None] * g
    plate(kit, at, nu, nv, (prof((t0 + t1) / 2) * (a1 - a0), L * (t1 - t0)), thick, tile, bone, edge, turn)
def slab(kit, corners, n, thick, bulge, tile, bone, nu=2, nv=2, edge=.002, turn=False, morph=None):
    """A plate over four corners (u right, v up), raised along n and bulging in the middle."""
    a, b, c, d = map(np.asarray, corners); n = unit(n)
    def at(u, v, deep):
        u, v, deep = u[:, None], v[:, None], deep[:, None]
        return (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v + n * (thick - deep + bulge * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2))
    plate(kit, at, nu, nv, (np.linalg.norm(b - a), np.linalg.norm(d - a)), thick, tile, bone, edge, turn, morph)
profile = lambda *p: (lambda t: np.interp(t, [a for a, _ in p], [b for _, b in p]))
def soft(*p):
    """A smooth curve through the given points."""
    x, y = np.array(p, float).T; fine = np.linspace(x[0], x[-1], 60); z = np.interp(fine, x, y)
    for _ in range(14): z[1:-1] = (z[:-2] + 2 * z[1:-1] + z[2:]) / 4
    return lambda t: np.interp(t, fine, z)

# ---------------------------------------------------------------- the picture of the machine: which rectangle is what
CHROME, STEEL, RUBBER, BLUE, AMBER = Tile(0, 0, .5, .5, .16), Tile(.5, 0, 1, .25, .16), Tile(.5, .25, 1, .375, .10), Tile(.51, .385, .61, .49, 1), Tile(.635, .385, .735, .49, 1)
COPPER, EYEGLASS, FACE = Tile(.5, .5, .75, .75, .12), Tile(.75, .5, 1, .75, 1), Tile(0, .5, .5, 1, .22)
M = Kit()

# ---------------------------------------------------------------- the right arm
def machine_arm():
    U, E, W = J['upperarm_r'], J['lowerarm_r'], J['hand_r']; a1, a2 = unit(E - U), unit(W - E); L1, L2 = np.linalg.norm(E - U), np.linalg.norm(W - E)
    up, lo, hinge = 'upperarm_r', 'lowerarm_r', unit(np.cross(a1, a2)); out = across([-1, 1, .1], a1); fro = across([0, .2, 1], a1)
    # shoulder: a ball in a socket under a cap of two plates
    lathe(M, U - out * .012, out, [(-.05, .03), (-.03, .048), (0, .056), (.03, .046), (.045, .02)], STEEL, up, 16)
    cap = soft((0, .040), (.12, .060), (.35, .072), (.62, .070), (.85, .060), (1, .050))
    shell(M, U - a1 * .058, U + a1 * .088, out, cap, (-112, 112), (.02, .60), .005, CHROME, up, 12, 6, edge=.004)
    shell(M, U - a1 * .058, U + a1 * .088, out, lambda t: cap(t) + .003, (-86, 86), (.65, .98), .006, CHROME, up, 12, 3, edge=.003)
    shell(M, U - a1 * .058, U + a1 * .088, out, lambda t: cap(t) - .0015, (-104, 104), (.61, .64), .003, BLUE, up, 12, 1, edge=.001)
    for k in (-62, 0, 62): q = across(out * math.cos(math.radians(k)) + np.cross(a1, out) * math.sin(math.radians(k)), a1); lathe(M, U + a1 * .036 + q * .066, q, [(0, .006), (.0035, .006), (.0045, .0045), (.0045, .0025), (.003, .002)], COPPER, up, 8)
    # upper arm: core, two shells, pistons in the gaps
    tube(M, [U, U + a1 * L1 * .5, E], [.034, .031, .029], STEEL, up, 12)
    P = soft((.30, .050), (.45, .0565), (.62, .0555), (.80, .047), (.9, .043))
    for ref, arc, way in ((fro, (-66, 66), (.40, .79)), (-fro, (-66, 66), (.36, .74))): shell(M, U, E, ref, P, arc, way, .006, CHROME, up, 9, 5, edge=.003)
    for k, q in enumerate((np.cross(a1, fro), -np.cross(a1, fro))):
        for d in (-.012, .012):
            b = q * .041 + fro * d; tube(M, [U + a1 * L1 * .34 + b, U + a1 * L1 * .62 + b], .0085, STEEL, up, 8); tube(M, [U + a1 * L1 * .60 + b, U + a1 * L1 * .86 + b * .95], .0052, CHROME, up, 8)
            lathe(M, U + a1 * L1 * .615 + b, a1, [(-.006, .0085), (-.005, .0105), (.005, .0105), (.006, .0085)], COPPER, up, 8)
    lathe(M, U + a1 * L1 * .335, a1, [(-.012, .040), (-.011, .049), (-.004, .051), (.004, .051), (.011, .049), (.012, .040)], STEEL, up, 16)
    lathe(M, U + a1 * L1 * .83, a1, [(-.010, .036), (-.009, .046), (.008, .044), (.010, .034)], STEEL, up, 16); lathe(M, U + a1 * L1 * .83, a1, [(-.003, .044), (-.0025, .0468), (.0025, .0465), (.003, .044)], AMBER, up, 16, glow=True)
    # elbow: a hinge between two cheeks
    lathe(M, E, hinge, [(-.040, .020), (-.040, .031), (-.034, .034), (-.026, .034), (-.024, .029), (.024, .029), (.026, .034), (.034, .034), (.040, .031), (.040, .020)], STEEL, lo, 16)
    for s in (-1, 1):
        lathe(M, E + hinge * s * .040, hinge * s, [(0, .022), (.004, .022), (.006, .019), (.0045, .014), (.0045, .0)], CHROME, lo, 16, cap=False); lathe(M, E + hinge * s * .0425, hinge * s, [(0, .0165), (.0025, .0155), (.0025, .0125), (0, .0115)], BLUE, lo, 16, cap=False, glow=True)
        c = E + hinge * s * .037; w = across(np.cross(hinge, a1), hinge) * .017
        slab(M, [c - a1 * .066 - w, c - a1 * .066 + w, c + a1 * .004 + w * .8, c + a1 * .004 - w * .8][::s], hinge * s, .006, .001, STEEL, up, 1, 2)
    # lower arm: a long back plate, a belly plate, a strip of light between them
    back = across(-np.cross(hinge, a2), a2); back = back if np.dot(back, a1) > 0 else -back
    F = soft((.10, .046), (.25, .0545), (.42, .053), (.65, .043), (.86, .0345), (.95, .032))
    tube(M, [E, E + a2 * L2 * .5, W], [.030, .027, .021], STEEL, lo, 12)
    side = np.cross(a2, back)
    shell(M, E, W, back, F, (-74, 74), (.13, .50), .006, CHROME, lo, 9, 3, edge=.003); shell(M, E, W, back, F, (-70, 70), (.525, .86), .006, CHROME, lo, 9, 3, edge=.003)
    shell(M, E, W, -back, F, (-58, 58), (.24, .80), .006, CHROME, lo, 8, 5, edge=.003)
    shell(M, E, W, back, lambda t: F(t) + .0022, (-5, 5), (.18, .47), .004, BLUE, lo, 2, 4, edge=.001); shell(M, E, W, back, lambda t: F(t) + .0010, (-9, 9), (.165, .485), .003, STEEL, lo, 2, 4, edge=.001)
    for s in (-1, 1):
        b = side * s * .036; tube(M, [E + a2 * L2 * .15 + b, E + a2 * L2 * .52 + b * .98], .0085, STEEL, lo, 8); tube(M, [E + a2 * L2 * .5 + b * .98, E + a2 * L2 * .88 + b * .72], .005, CHROME, lo, 8)
        lathe(M, E + a2 * L2 * .515 + b * .98, a2, [(-.006, .0085), (-.005, .0105), (.005, .0105), (.006, .0085)], COPPER, lo, 8)
    lathe(M, E + a2 * L2 * .90, a2, [(-.012, .026), (-.011, .0345), (-.003, .0355), (.007, .034), (.009, .026)], STEEL, lo, 16); lathe(M, E + a2 * L2 * .90, a2, [(-.0025, .034), (-.002, .0366), (.002, .0364), (.0025, .034)], AMBER, lo, 16, glow=True)
    # cables over the elbow: they bend with it
    for k, (x, r) in enumerate(((-.022, .0062), (0, .0072), (.021, .0058))):
        A, B, bow = U + a1 * L1 * .74, E + a2 * L2 * .30, unit(-(a1 * -1 + a2)); o = across(a1 - a2, hinge); pts = []
        for t in np.linspace(0, 1, 11): c = A * (1 - t) ** 2 + 2 * t * (1 - t) * (E + o * .034) + B * t * t; pts.append(c + o * (.036 + .008 * math.sin(t * math.pi)) + hinge * x)
        w = np.zeros((11, len(BONES))); q = ramp(.2, .8, np.linspace(0, 1, 11)); w[:, BONES.index(up)] = 1 - q; w[:, BONES.index(lo)] = q; tube(M, pts, r, RUBBER, w, 6)
    machine_hand(W, a2)

def machine_hand(W, a2):
    root = {f: J[f'{f}_01_r'] for f in ('index', 'middle', 'ring', 'pinky')}; mid = (root['index'] + root['pinky'] + root['middle'] + root['ring']) / 4; ax = unit(mid - W); L = np.linalg.norm(mid - W)
    wide = across(root['index'] - root['pinky'], ax); dor = np.cross(wide, ax); dor = dor if np.dot(dor, J['middle_01_r'] - J['middle_03_r']) > 0 else -dor
    lathe(M, W, ax, [(-.02, .012), (-.014, .022), (0, .026), (.012, .022), (.018, .014)], STEEL, 'hand_r', 16); h = 'hand_r'
    loft(M, W + ax * .012, W + ax * (L - .006), wide, [(0, .020, .013), (.08, .026, .0155), (.45, .035, .0165), (.85, .0415, .014), (1, .039, .010)], STEEL, h, 18, 3)
    a, b = W + ax * .020, W + ax * (L - .010)
    slab(M, [a - wide * .023 + dor * .010, a + wide * .023 + dor * .010, b + wide * .038 + dor * .008, b - wide * .038 + dor * .008][::1], dor, .007, .005, CHROME, h, 4, 4, edge=.004)
    lathe(M, W + ax * L * .52 + dor * .0205, dor, [(0, .0135), (.003, .0125), (.003, .0095), (.001, .009)], STEEL, h, 16); lathe(M, W + ax * L * .52 + dor * .021, dor, [(0, .0092), (.0018, .0085), (.0018, .001)], BLUE, h, 14, glow=True)
    for f in (*root, 'thumb'):
        j = [J[f'{f}_0{k}_r'] for k in (1, 2, 3)]; mine = sw[:, BONES.index(f'{f}_03_r')] > .5; d = unit(j[2] - j[1]); tip = j[2] + d * (((sp[mine] - j[2]) @ d).max() - .001)
        j.append(tip); r = {'thumb': .0112, 'middle': .0094, 'index': .0093, 'ring': .0088, 'pinky': .0078}[f]
        top = dor if f != 'thumb' else across(dor * .5 + wide * .9, unit(j[2] - j[0]))
        for k in range(3):
            A, B, bone = j[k], j[k + 1], f'{f}_0{k + 1}_r'; ax1 = unit(B - A); l = np.linalg.norm(B - A); t = across(top, ax1); s = np.cross(t, ax1); q = r * (1, .93, .86)[k]; end = k == 2
            lathe(M, A - s * q * 1.02, s, [(0, q * .80), (.0016, q), (q * 2.04 - .0016, q), (q * 2.04, q * .80)], STEEL, bone, 8)
            loft(M, A, B, s, [(.10, q * .72, q * .72), (.22, q * .86, q * .84), (.78, q * .80, q * .78), (.93, q * .62, q * .6)] if not end else [(.10, q * .72, q * .72), (.3, q * .86, q * .84), (.75, q * .78, q * .74), (.94, q * .52, q * .5), (1, q * .2, q * .2)], STEEL if not end else RUBBER, bone, 8, 2.6)
            a, b = A + ax1 * max(q * .75, l * .16), B - ax1 * (l * .16 if not end else l * .10)
            slab(M, [a - s * q * .80 + t * q * .34, a + s * q * .80 + t * q * .34, b + s * q * (.74 if not end else .5) + t * q * (.30 if not end else .02), b - s * q * (.74 if not end else .5) + t * q * (.30 if not end else .02)], t, q * .62, q * .26, CHROME, bone, 1, 1, edge=.0014)

# ---------------------------------------------------------------- pictures
def material(name, base, orm=None, normal=None, glow=None, strength=1., alpha=None, both=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    def image(a, tag, data):
        n = t.nodes.new('ShaderNodeTexImage'); n.image = picture(f'{name}{tag}', a, data); return n
    n = image(base, '', False); t.links.new(n.outputs[0], b.inputs['Base Color'])
    if alpha: t.links.new(n.outputs[1], b.inputs['Alpha']); m.blend_method = 'CLIP' if alpha == 'MASK' else 'BLEND'
    if alpha == 'MASK':
        q = t.nodes.new('ShaderNodeMath'); q.operation = 'GREATER_THAN'; q.inputs[1].default_value = .42; t.links.new(n.outputs[1], q.inputs[0]); t.links.new(q.outputs[0], b.inputs['Alpha'])
    if orm is None: b.inputs['Roughness'].default_value = .6; b.inputs['Metallic'].default_value = 0
    elif np.isscalar(orm): b.inputs['Roughness'].default_value = orm; b.inputs['Metallic'].default_value = 0
    else: n = image(orm, '_orm', True); s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(n.outputs[0], s.inputs[0]); t.links.new(s.outputs[1], b.inputs['Roughness']); t.links.new(s.outputs[2], b.inputs['Metallic'])
    if normal is not None: n = image(normal, '_n', True); s = t.nodes.new('ShaderNodeNormalMap'); t.links.new(n.outputs[0], s.inputs[1]); t.links.new(s.outputs[0], b.inputs['Normal'])
    if glow is not None: n = image(glow, '_e', False); t.links.new(n.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = strength
    m.use_backface_culling = not both; return m

ICE, ORANGE = (.16, .62, 1.), (1., .34, .05)
def machine_pictures():
    N = 1024; base, rough, metal, h, glow = np.zeros((N, N, 3)), np.full((N, N), .3), np.ones((N, N)), np.zeros((N, N)), np.zeros((N, N, 3))
    def cut(t): u0, v0, u1, v1 = (int(round(x * N)) for x in t.r); return slice(v0, v1), slice(u0, u1)
    def metal_of(t, tone, r, brush, scratch=.5, spots=.4):
        w = cut(t); H, W = w[0].stop - w[0].start, w[1].stop - w[1].start; b, cloud = noise(H, W, 26, .55), noise(H, W, 34); fine = noise(H, W, .6)
        base[w] = np.array(tone) * (1 + .035 * b + .05 * cloud)[..., None]; rough[w] = r + .05 * b * brush + .055 * cloud + .02 * fine; h[w] += .10 * b * brush
        for _ in range(int(60 * scratch)):                                        # fine scratches
            x, y, a, l = rng.random() * W, rng.random() * H, rng.uniform(-.5, .5), rng.uniform(10, 60); q = np.arange(int(l)); i, j = (y + q * math.sin(a)).astype(int) % H, (x + q * math.cos(a)).astype(int) % W
            rough[w][i, j] += .12; base[w][i, j] *= 1.12; h[w][i, j] -= .22
        dirt = ramp(.9, 2.2, noise(H, W, 9) + .5 * noise(H, W, 3)) * spots; base[w] *= (1 - .45 * dirt)[..., None]; rough[w] += .22 * dirt
        return w, H, W
    # CHROME: bright, brushed, with engraved lines and small screws
    w, H, W = metal_of(CHROME, (.80, .83, .87), .24, 1.)
    line = np.zeros((H, W))
    for y in (.16, .37, .63, .82): line[int(y * H):int(y * H) + 2] = 1
    for x, y0, y1 in ((.22, .16, .37), (.71, .37, .63), (.46, .63, .82), (.86, 0, .16), (.12, .82, 1)): line[int(y0 * H):int(y1 * H), int(x * W):int(x * W) + 2] = 1
    yy, xx = np.mgrid[0:H, 0:W]
    for x, y in ((.05, .20), (.19, .20), (.25, .33), (.68, .41), (.74, .59), (.95, .41), (.43, .67), (.49, .78), (.90, .04), (.08, .86), (.60, .20), (.33, .59)):
        d = np.hypot(xx - x * W, yy - y * H); line = np.maximum(line, (np.abs(d - 5.2) < 1) * .9); h[w] += .5 * ramp(5, 3, d); line[(np.abs(yy - y * H) < 1) & (d < 3)] = .8
    base[w] *= (1 - .78 * line)[..., None]; rough[w] += .25 * line; h[w] -= 1.6 * blur(line, .6)
    # FACE: the same metal, finer
    w, H, W = metal_of(FACE, (.78, .81, .86), .235, .8, .7, .3)
    # STEEL: dark, turned
    w, H, W = metal_of(STEEL, (.115, .125, .145), .36, .7, .5, .5); g = (np.mgrid[0:H, 0:W][0] % 32 < 2) * 1.; base[w] *= (1 - .5 * g)[..., None]; h[w] -= 1.2 * g
    # RUBBER: ribbed
    w = cut(RUBBER); H, W = w[0].stop - w[0].start, w[1].stop - w[1].start; g = np.sin(np.mgrid[0:H, 0:W][0] * 2 * np.pi / 9); base[w] = np.array((.022, .024, .028)) * (1.3 + .5 * g)[..., None]; rough[w] = .62 + .05 * noise(H, W, 2); metal[w] = 0; h[w] += 1.3 * g
    w, H, W = metal_of(COPPER, (.86, .36, .10), .27, .6, .5, .5)
    for t, c in ((BLUE, ICE), (AMBER, ORANGE)): u0, v0, u1, v1 = t.r; w = cut(Tile(u0 - .012, v0 - .012, u1 + .012, v1 + .012, 1)); base[w] = np.array(c) * .25; metal[w] = 0; rough[w] = .3; glow[w] = c
    # EYEGLASS: the lens of the eye with its rings
    w = cut(EYEGLASS); H, W = w[0].stop - w[0].start, w[1].stop - w[1].start; yy, xx = np.mgrid[0:H, 0:W]; d, a = np.hypot(xx - W / 2 + .5, yy - H / 2 + .5) / (W / 2), np.arctan2(yy - H / 2 + .5, xx - W / 2 + .5)
    spokes = .72 + .28 * np.cos(a * 24); ring = lambda r, s: np.exp(-((d - r) / s) ** 2)
    e = 1.0 * ring(0, .17) + .95 * ring(.60, .05) + .30 * ramp(.62, .30, d) * ramp(.18, .3, d) * spokes + .55 * ring(.36, .025) + .25 * ring(.86, .03)
    base[w] = .015; metal[w] = 0; rough[w] = .12; glow[w] = e[..., None] * np.array(ICE) + (.85 * ring(0, .13))[..., None] * np.array((.75, .35, .1))
    return material('machine', np.clip(base, 0, 1), np.dstack([np.ones((N, N)), np.clip(rough, .18, .8), metal]), bumps(blur(h, .5), .55), np.clip(glow, 0, 1), 1.8)

# ---------------------------------------------------------------- coat, top, trousers, boots, hair
CLOTH = Kit()
WAIST, HEM, NECK = J['pelvis'][1] + .085, .47, J['neck_01'][1]
COAT_U, TOP_U, MOST_Y = (.0, .60), (.62, .98), NECK + .13
LED, LED2, BELT, LINING = Tile(.62, .90, .70, .96, 1), Tile(.74, .90, .82, .96, 1), Tile(.62, .80, .98, .88, .5), Tile(.86, .90, .985, .985, 1.4)
AXIS = V3(0, 0, J['spine_02'][2] + .012)
turn_of = lambda p: np.degrees(np.arctan2(p[..., 0], p[..., 2] - AXIS[2]))                  # 0 in front, 90 on the left, 180 behind
coat_uv = lambda ang, y: np.stack([COAT_U[0] + .008 + (COAT_U[1] - COAT_U[0] - .016) * np.abs(ang) / 180, (y - HEM) / (MOST_Y - HEM) * .98 + .01], -1)
top_uv = lambda ang, y: np.stack([TOP_U[0] + .008 + (TOP_U[1] - TOP_U[0] - .016) * np.abs(ang) / 180, .01 + (y - .98) / (NECK + .08 - .98) * .76], -1)

def body_part(cut, out, smooth, even):
    """A garment from the faces of the body: cut = planes (point, normal, what lies behind goes), out = how far it lies on the body."""
    bm = bmesh.new(); bm.from_mesh(SKIN.data); bm.transform(SKIN.matrix_world)
    for l in list(bm.verts.layers.shape): bm.verts.layers.shape.remove(l)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    far = [f for f in bm.faces if not (.9 < f.calc_center_median().z < NECK + .10)]; bmesh.ops.delete(bm, geom=far, context='FACES')
    for at, n in cut: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Vector(to_b(at)), plane_no=Vector(to_b(np.asarray(n, float))), clear_outer=True)
    seen, best = set(), []                                                            # only the piece that hangs together, no left over fingers
    for v in bm.verts:
        if v in seen: continue
        s, part = [v], []; seen.add(v)
        while s:
            x = s.pop(); part.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in seen: seen.add(y); s.append(y)
        if len(part) > len(best): best = part
    best = set(best); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in best], context='VERTS')
    bm.normal_update(); bm.verts.index_update(); d = bm.verts.layers.deform.active; names = [g.name for g in SKIN.vertex_groups]
    p, n = to_g(np.array([v.co for v in bm.verts])), to_g(np.array([v.normal for v in bm.verts])); w = np.zeros((len(p), len(BONES)))
    for i, v in enumerate(bm.verts):
        for k, x in v[d].items():
            if names[k] in J: w[i, BONES.index(names[k])] = x
    e = np.array([[a.index for a in q.verts] for q in bm.edges]); f = [[v.index for v in q.verts] for q in bm.faces]; rimmed = np.array([q.is_boundary for q in bm.edges]); edge = np.zeros(len(p), bool); edge[[v.index for v in bm.verts if v.is_boundary]] = True; bm.free()
    q = p + n * out
    for k in range(smooth):                                                            # the cloth goes straight over hollows and stays outside of the body
        s, c = np.zeros_like(q), np.zeros(len(q)); m = e if k % 2 else e
        for a, b in ((0, 1), (1, 0)): np.add.at(s, m[:, a], q[m[:, b]]); np.add.at(c, m[:, a], 1)
        t = s / c[:, None]; q = np.where(edge[:, None], q, q * .4 + t * .6); deep = ((q - p) * n).sum(1); q += n * np.maximum(even - deep, 0)[:, None]
    m = e[edge[e].all(1) & rimmed]
    for _ in range(10):                                                                # a cut edge runs smoothly
        s, c = np.zeros_like(q), np.zeros(len(q))
        for a, b in ((0, 1), (1, 0)): np.add.at(s, m[:, a], q[m[:, b]]); np.add.at(c, m[:, a], 1)
        k = c == 2; q[k] = q[k] * .5 + s[k] / c[k][:, None] * .5
    return q, f, w / np.maximum(w.sum(1, keepdims=True), 1e-9)

def triangles(f): return [t for q in f for t in ([q[0], q[k], q[k + 1]] for k in range(1, len(q) - 1))]
def ring_of(t, y, ang, far=.5, at=AXIS):
    a = math.radians(ang); d = V3(math.sin(a), 0, math.cos(a)); q, n, i = hit(t, V3(at[0], y, at[2]), d, far); return q, n, i

def calm(w):
    """The machine arm turns in its socket: the cloth stays with the trunk instead of following it like a wing."""
    u, c = BONES.index('upperarm_r'), BONES.index('clavicle_r'); w[:, c] += w[:, u] * .7; w[:, u] *= .3; return w

def clothes():
    arm = [(J[f'upperarm_{s}'] - V3(x * .010, 0, 0), unit([x * .975, .16, 0])) for s, x in (('l', 1), ('r', -1))]
    # the top
    q, f, w = body_part(arm + [(V3(0, NECK + .012, 0), unit([0, 1, .42])), (V3(0, WAIST - .07, 0), (0, -1, 0))], .0045, 3, .0035); a = turn_of(q); top = tree(q, triangles(f)); w = calm(w)
    f = [t for t in f if min(q[i, 1] for i in t) > WAIST - .05 and (min(abs(a[i]) for i in t) < 48 or min(q[i, 1] for i in t) > 1.37 and min(abs(a[i]) for i in t) < 122)]       # its back is under the coat
    for x in (1, -1): CLOTH.add(q, [t for t in f if sum(q[i, 0] for i in t) * x > 0], top_uv(a, q[:, 1]) + [.0006 * (x < 0), 0], w)     # the picture is mirrored: as two halves the middle line survives in the coarser levels
    # the coat: open in a long V down to the belt
    v0, v1 = V3(.052, NECK - .015, 0), V3(.026, WAIST + .02, 0); lean = unit(np.cross(v0 - v1, [0, 0, 1])); lean = lean if lean[0] < 0 else -lean
    q, f, w = body_part(arm + [(V3(0, NECK + .004, -.01), unit([0, 1, .55])), (V3(0, WAIST - .02, 0), (0, -1, 0))], .017, 12, .012); w = calm(w)
    bm = bmesh.new(); d = bm.verts.layers.deform.verify(); vs = [bm.verts.new(to_b(x)) for x in q]
    for i, x in enumerate(vs):
        for k in np.argsort(-w[i])[:4]:
            if w[i, k] > .004: x[d][int(k)] = float(w[i, k])
    for t in f: bm.faces.new([vs[i] for i in t])
    front = [t for t in bm.faces if t.calc_center_median().y < -AXIS[2]]
    for s in (1, -1):                                                                 # cut only in front
        front = [t for t in bm.faces if t.calc_center_median().y < -AXIS[2]]; g = list({v for t in front for v in t.verts}) + list({e for t in front for e in t.edges}) + front
        bmesh.ops.bisect_plane(bm, geom=g, plane_co=Vector(to_b(V3(v0[0] * s, v0[1], 0))), plane_no=Vector(to_b(V3(lean[0] * s, lean[1], 0))))
    def within(c): x = abs(c.x); y = c.z; return c.y < -AXIS[2] and x < v1[0] + (v0[0] - v1[0]) * (y - v1[1]) / (v0[1] - v1[1])
    bmesh.ops.delete(bm, geom=[t for t in bm.faces if within(t.calc_center_median())], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.verts.index_update(); q = to_g(np.array([v.co for v in bm.verts])); f = [[v.index for v in t.verts] for t in bm.faces]; w = np.zeros((len(q), len(BONES)))
    for i, v in enumerate(bm.verts):
        for k, x in v[d].items(): w[i, k] = x
    w /= w.sum(1, keepdims=True); rim = [[v.index for v in e.verts] for e in bm.edges if e.is_boundary]; bm.free()
    a = turn_of(q); CLOTH.add(q, f, coat_uv(a, q[:, 1]), w); coat = tree(q, triangles(f)); tri = np.array(triangles(f)); cw, cq = w, q
    def on_coat(p): c, n, i, _ = near(coat, p); return c, n, cw[tri[i]].mean(0)
    # piping along every edge, except where the belt lies
    nb = {}
    for x, y in rim: nb.setdefault(x, []).append(y); nb.setdefault(y, []).append(x)
    left = set(nb); lines = []
    while left:
        ends = [i for i in left if len([j for j in nb[i] if j in left]) == 1]; i = ends[0] if ends else next(iter(left)); path = [i]; left.discard(i)
        while True:
            go = [j for j in nb[path[-1]] if j in left]
            if not go: break
            path.append(go[0]); left.discard(go[0])
        if len(path) > 3 and path[0] in nb[path[-1]]: path.append(path[0])
        lines.append(path)
    for path in lines:
        p = q[path]
        if p[:, 1].max() < WAIST + .01: continue
        ok = ~((p[:, 1] > NECK - .055) & ((np.abs(p[:, 0]) > v0[0] + .004) | (p[:, 2] < 0)) & (np.abs(p[:, 0]) < .13)); runs = np.split(np.arange(len(p)), np.flatnonzero(np.diff(ok.astype(int))) + 1)
        for k in runs:                                                                 # the neck lies under the collar
            if ok[k[0]] and len(k) > 2: k = np.array([path[i] for i in k]); k = k[np.unique(np.r_[np.arange(0, len(k), 2), len(k) - 1])]; tube(CLOTH, q[k], .0045, BELT, cw[k], 5, cap=False)

    # the collar: high, open in front
    ang = np.linspace(-158, 158, 25) + 180; rows = []; base = V3(0, NECK - .01, J['neck_01'][2] - .004)
    for a in ang:
        r = math.radians(a); d = V3(math.sin(r), 0, math.cos(r)); back = .5 - .5 * math.cos(r); y = NECK - .034 + .040 * back; c, n, _ = ring_of(coat, y, a, .3, base)
        s, _, _ = ring_of(ST, NECK + .03, a, .3, base); r0 = np.dot(c - base, d) if c is not None else .09; r1 = np.dot(s - base, d) + .024; rows.append((d, y - .008, r0 - .002, r1, .052 + .030 * back))
    cols = []
    for d, y, r0, r1, hgt in rows: cols.append([V3(*(base + d * (r0 + (r1 - r0) * k + .010 * k * k))) * V3(1, 0, 1) + V3(0, y + hgt * t, 0) for t, k in ((0, 0), (.25, .55), (.6, .9), (1, 1))])
    g = np.array(cols).transpose(1, 0, 2); n = len(ang); p = g.reshape(-1, 3); W = np.zeros((len(p), len(BONES))); W[:, BONES.index('spine_03')] = np.repeat([1, .9, .7, .55], n); foot = []
    for k in range(n):                                                                 # a band exactly where the collar comes out of the coat
        for t in np.linspace(0, 2.4, 25):
            q = g[int(t), k] * (1 - t % 1) + g[int(t) + 1, k] * (t % 1); c, o, _, _ = near(coat, q)
            if np.dot(q - c, o) > .0012: break
        foot.append(q + unit((q - base) * V3(1, 0, 1)) * .0015)
    foot = np.array(foot)
    for _ in range(3): foot[1:-1] = (foot[:-2] + 2 * foot[1:-1] + foot[2:]) / 4
    tube(CLOTH, foot, .0062, BELT, W[:n] * .5 + W[n:2 * n] * .5, 5); W[:, BONES.index('neck_01')] = np.repeat([0, .1, .3, .45], n)
    CLOTH.add(p, grid(4, n, tri=True), coat_uv(150 - np.abs(np.tile(ang - 180, 4)) * .5, p[:, 1]), W); inn = np.array([unit((q - base) * V3(1, 0, 1)) for q in p]); deep = np.repeat([.0035, .0035, .0075, .0035], n); deep[(np.arange(4 * n) % n) % (n - 1) == 0] = .0035; CLOTH.add(p - inn * deep[:, None], grid(4, n, True, tri=True)[2 * (n - 1):], LINING(np.tile(np.radians(ang) * .1, 4), p[:, 1]), W)
    edge = np.concatenate([g[:, 0], g[-1, 1:-1], g[::-1, -1]]); we = np.zeros((len(edge), len(BONES))); k = ramp(edge[:, 1].min(), edge[:, 1].max(), edge[:, 1]) * .45; we[:, BONES.index('spine_03')] = 1 - k; we[:, BONES.index('neck_01')] = k
    tube(CLOTH, edge, .0027, LED, we, 5, glow=True)

    # the tails: two halves, open in front and split behind
    body = tree(np.concatenate([sp, co(O['m_pants'])]), sf + [tuple(np.array(p.vertices) + len(sp)) for p in O['m_pants'].data.polygons]); bw = np.concatenate([sw, weights(O['m_pants'])]); bt = sf + [tuple(np.array(p.vertices) + len(sp)) for p in O['m_pants'].data.polygons]
    for s, x in (('l', 1), ('r', -1)):
        A, Y = np.linspace(178.6, 34, 17), np.linspace(WAIST - .005, HEM, 13); P, WW, SW = np.zeros((len(Y), len(A), 3)), np.zeros((len(Y), len(A), len(BONES))), np.zeros((len(Y), len(A)))
        for i, a in enumerate(A):
            r = math.radians(a) * x; d = V3(math.sin(r), 0, math.cos(r)); r0 = 0
            for j, y in enumerate(Y):
                t = (Y[0] - y) / (Y[0] - Y[-1]); c, _, _ = ring_of(body, max(y, .60), a * x, .5); own = np.dot(c - AXIS, d) if c is not None else 0
                if j == 0: c2, _, _ = ring_of(coat, y + .012, a * x, .5); r0 = max(own + .010, np.dot(c2 - AXIS, d) - .003 if c2 is not None else 0); rr = r0
                else: rr = max(own + .016 + .012 * t, r0 + (.075 + .045 * math.sin(math.radians(a)) + .03 * (a > 150)) * t ** 1.15)
                fold = .011 * t * math.cos(math.radians(a) * 9 + .6 * x) + .006 * t * math.cos(math.radians(a) * 17 + 1.7)
                P[j, i] = V3(AXIS[0], y + .12 * t * ramp(80, 34, a), AXIS[2]) + d * (rr + fold); q0, _, k, _ = near(body, V3(*(P[0, i])))
                th = .66 * ramp(.03, .55, t); w = bw[list(bt[k])].mean(0); w = w / w.sum(); leg = w * (1 - th); leg[BONES.index(f'thigh_{s}')] += th
                kn = ramp(J[f'calf_{s}'][1] + .10, J[f'calf_{s}'][1] - .14, P[j, i, 1]) * .55; leg[BONES.index(f'calf_{s}')] += leg[BONES.index(f'thigh_{s}')] * kn; leg[BONES.index(f'thigh_{s}')] *= 1 - kn; WW[j, i] = leg; SW[j, i] = t ** 1.3
        n = len(A); p = P.reshape(-1, 3); CLOTH.add(p, grid(len(Y), n, x > 0, tri=True), coat_uv(np.tile(A, len(Y)), np.repeat(Y, n)), WW.reshape(-1, len(BONES)), SW.ravel())
        inn = np.array([unit((q - AXIS) * V3(1, 0, 1)) for q in p]); deep = np.full((len(Y), n), .011); deep[[0, -1]] = .0035; deep[:, [0, -1]] = .0035                                        # the coarser levels are off by up to 3.5 mm on each side
        CLOTH.add(p - inn * deep.reshape(-1, 1), grid(len(Y), n, x < 0, tri=True), LINING(np.tile(np.radians(A) * .2, len(Y)), p[:, 1]), WW.reshape(-1, len(BONES)), SW.ravel())
        edge = [(j, 0) for j in range(len(Y))] + [(len(Y) - 1, i) for i in range(1, n)] + [(j, n - 1) for j in range(len(Y) - 2, -1, -1)]; ei = tuple(np.array(edge).T)
        tube(CLOTH, P[ei], .0045, BELT, WW[ei], 5, SW[ei], cap=False)
        for i, tile, y0, y1 in ((n - 2, LED, 1, len(Y) - 1), (1, LED2, 2, len(Y) - 1)):    # seams of light beside the edges
            z = P[y0:y1, i] + np.array([unit(q * V3(1, 0, 1) - AXIS * V3(1, 0, 1)) for q in P[y0:y1, i]]) * .0042; tube(CLOTH, z, .0030, tile, WW[y0:y1, i], 5, SW[y0:y1, i], glow=True)

    # the belt over the join of coat, tails and trousers
    A = np.linspace(0, 360, 41); R = []
    for a in A: c, _, _ = ring_of(coat, WAIST + .015, a, .5); b, _, _ = ring_of(top, WAIST + .015, a, .5); d = V3(math.sin(math.radians(a)), 0, math.cos(math.radians(a))); R.append(max(np.dot(x - AXIS, d) for x in (c, b) if x is not None))
    R = np.array(R); R[-1] = R[0]
    for _ in range(3): R = np.maximum(R, (np.roll(R[:-1], 1) + R[:-1] * 2 + np.roll(R[:-1], -1))[list(range(40)) + [0]] / 4)
    rows = [(-.030, .001), (-.029, .007), (-.024, .009), (.020, .009), (.025, .007), (.026, .001)]; p = np.concatenate([[V3(math.sin(math.radians(a)) * (r + k), WAIST + y, AXIS[2] + math.cos(math.radians(a)) * (r + k)) for a, r in zip(A, R)] for y, k in rows])
    W = np.array([bw[list(bt[near(body, x)[2]])].mean(0) for x in p[:41]]); W /= W.sum(1, keepdims=True); CLOTH.add(p, grid(6, 41), BELT(np.tile(np.radians(A) * .15, 6), np.repeat([r[0] for r in rows], 41)), np.tile(W, (6, 1)))
    global on_back; on_back = lambda y, a=180: (*ring_of(coat, y, a, .5)[:2], on_coat(ring_of(coat, y, a, .5)[0])[2]); global BELT_R, BELT_W; BELT_R, BELT_W = R, W

def spine():
    """The column of light on the back, a buckle in front."""
    ys = np.linspace(NECK - .080, WAIST + .058, 10); at = [on_back(y) for y in np.linspace(ys[0] + .018, ys[-1] - .022, 19)]
    tube(M, [c + V3(0, 0, -.0035) for c, _, _ in at], .0058, BLUE, np.array([w for _, _, w in at]), 6, glow=True)
    for k, y in enumerate(ys):
        c, n, w = on_back(y); n = unit(n * V3(0, 1, 1)); n = n if n[2] < 0 else -n; up = across([0, 1, 0], n); s = 1 - .38 * k / 9
        def put(cs, thick, bulge, tile, nu, nv, edge): i = M.n; slab(M, cs, n, thick, bulge, tile, 'spine_03', nu, nv, edge); M.w[-1] = np.tile(w, (M.n - i, 1))
        for q in (-1, 1):                                                              # two wings beside the light, like a vertebra
            x = V3(q, 0, 0); put([c + x * .0085 - up * .0125, c + x * .034 * s + up * .004, c + x * .040 * s + up * .020, c + x * .0085 + up * .0085], .0140, .0, CHROME, 1, 1, .003)
        put([c - V3(.0085, 0, 0) - up * .0035, c + V3(.0085, 0, 0) - up * .0035, c + V3(.0085, 0, 0) + up * .0035, c - V3(.0085, 0, 0) + up * .0035], .0135, .001, STEEL, 1, 1, .0015)
    c = V3(0, WAIST - .002, AXIS[2] + BELT_R[0] + .008); i = M.n; z = V3(0, 0, 1); x = V3(1, 0, 0); y = V3(0, 1, 0)
    slab(M, [c - x * .034 - y * .024, c + x * .034 - y * .024, c + x * .034 + y * .024, c - x * .034 + y * .024], z, .009, .003, STEEL, 'pelvis', 4, 3, .004); slab(M, [c - x * .026 + z * .008 - y * .017, c - x * .004 + z * .008 - y * .017, c + x * .004 + z * .008 + y * .017, c - x * .026 + z * .008 + y * .017], z, .005, .001, CHROME, 'pelvis', 2, 2, .002)
    slab(M, [c + x * .004 + z * .008 - y * .017, c + x * .026 + z * .008 - y * .017, c + x * .026 + z * .008 + y * .017, c + x * .012 + z * .008 + y * .017], z, .004, .001, AMBER, 'pelvis', 2, 2, .002)
    M.w[-3] = np.tile(BELT_W[0], (len(M.v[-3]), 1)); M.w[-2] = np.tile(BELT_W[0], (len(M.v[-2]), 1)); M.w[-1] = np.tile(BELT_W[0], (len(M.v[-1]), 1))

def knees_and_wrist():
    pants = O['m_pants']; T = tree(co(pants), [tuple(p.vertices) for p in pants.data.polygons])
    for s in 'lr':
        K = J[f'calf_{s}']; ax = unit(J[f'foot_{s}'] - K); fro = across([(.12 if s == 'l' else -.12), 0, 1], ax); q, _, _ = hit(T, K, fro, .3); r0 = np.dot(q - K, fro) if q is not None else .07; b = f'calf_{s}'; p0, p1 = K - ax * .062, K + ax * .078
        shell(M, p0, p1, fro, soft((0, r0 + .001), (.25, r0 + .011), (.55, r0 + .012), (1, r0 - .002)), (-66, 66), (0, 1), .009, STEEL, b, 6, 4, edge=.004)
        shell(M, p0, p1, fro, soft((0, r0 + .006), (.3, r0 + .0205), (.55, r0 + .0205), (1, r0 + .006)), (-44, 44), (.10, .66), .009, CHROME, b, 6, 4, edge=.004); shell(M, p0, p1, fro, soft((0, r0 + .006), (.3, r0 + .0205), (.55, r0 + .0205), (1, r0 + .004)), (-38, 38), (.71, .95), .009, CHROME, b, 4, 1, edge=.003)
        shell(M, p0, p1, fro, soft((0, r0 + .006), (.3, r0 + .0195), (.55, r0 + .0195), (1, r0 + .004)), (-34, 34), (.672, .698), .006, AMBER, b, 4, 1, edge=.0008)
    E, W = J['lowerarm_l'], J['hand_l']; ax = unit(W - E); L = np.linalg.norm(W - E); e, g = frame(ax, (0, 1, 0)); A = np.linspace(0, 2 * np.pi, 21); R = []
    for t in (.70, .76, .82): R.append([max(.02, np.dot(hit(ST, E + ax * L * t, math.cos(a) * e + math.sin(a) * g, .1)[0] - E - ax * L * t, math.cos(a) * e + math.sin(a) * g)) for a in A[:-1]])
    R = np.array(R); R = np.concatenate([R, R[:, :1]], 1); rows = [(.70, 0, .000), (.705, 0, .0048), (.76, 1, .0058), (.815, 2, .0048), (.82, 2, .000)]; at = lambda t, k, h: np.array([E + ax * L * t + (r + h) * (math.cos(a) * e + math.sin(a) * g) for r, a in zip(R[k], A)])
    M.add(np.concatenate([at(*x) for x in rows]), grid(5, 21), RUBBER(np.tile(A * .035, 5), np.repeat([t * L for t, _, _ in rows], 21)), 'lowerarm_l'); k = int(np.argmax([np.dot(math.cos(a) * e + math.sin(a) * g, across([.3, 1, -.2], ax)) for a in A[:-1]])); o = math.cos(A[k]) * e + math.sin(A[k]) * g; x = np.cross(ax, o); c = E + ax * L * .76 + o * (R[1][k] + .004)
    slab(M, [c - x * .017 - ax * .021, c + x * .017 - ax * .021, c + x * .017 + ax * .021, c - x * .017 + ax * .021], o, .0055, .001, STEEL, 'lowerarm_l', 2, 2, .003); slab(M, [c + o * .005 - x * .012 - ax * .015, c + o * .005 + x * .012 - ax * .015, c + o * .005 + x * .012 + ax * .015, c + o * .005 - x * .012 + ax * .015], o, .0018, .0005, BLUE, 'lowerarm_l', 1, 1, .001)

def cloth_pictures():
    N = 1024; vv, uu = (np.mgrid[0:N, 0:N] + .5) / N; base, rough, metal, h, glow = np.zeros((N, N, 3)), np.full((N, N), .7), np.zeros((N, N)), np.zeros((N, N)), np.zeros((N, N, 3))
    coat = uu < .61; ang = (uu - .008) / (COAT_U[1] - .016) * 180; y = HEM + (vv - .01) / .98 * (MOST_Y - HEM)
    weave = np.sin(uu * N * 2 * np.pi / 3.1) * np.sin(vv * N * 2 * np.pi / 3.1); cloud, folds = noise(N, N, 40), noise(N, N, 9, 34)
    base[:] = np.array((.088, .112, .150)) * (1 + .10 * cloud + .10 * weave)[..., None]; rough[:] = .64 + .05 * cloud + .05 * noise(N, N, 2); h[:] = .16 * weave * (y < 1.38) + 2.2 * folds * ramp(1.35, .9, y)
    def seam(d, w=1.0, both=True): return np.exp(-(d / w) ** 2)
    px = (MOST_Y - HEM) / N; lines = np.zeros((N, N)); stitch = np.zeros((N, N))
    yoke = coat & (y > 1.395 - .0006 * np.abs(ang - 90)); base[yoke] = np.array((.036, .041, .052)) * (1 + .12 * cloud[yoke])[:, None]; rough[yoke] = .50 + .06 * cloud[yoke]      # shoulders of coated cloth
    for d, y0, y1 in ((ang - 62, 0, 1.40), (ang - 118, 0, 1.40), (ang - 152, 0, 1.40)): k = coat & (y > y0) & (y < y1); q = d * .0026 / px; lines = np.maximum(lines, seam(q, 1.3) * k); stitch = np.maximum(stitch, seam(np.abs(q) - 5, .9) * k * (np.sin(vv * N * 2 * np.pi / 7) > -.2))
    for yy in (1.395, 1.24, .60, HEM + .045): q = (y - yy + .0006 * np.abs(ang - 90) * (yy > 1.3)) / px; lines = np.maximum(lines, seam(q, 1.4) * coat); stitch = np.maximum(stitch, seam(np.abs(q) - 5, .9) * coat * (np.sin(uu * N * 2 * np.pi / 7) > -.2))
    # the top: padded panels
    top = uu > .615; a2 = (uu - TOP_U[0] - .008) / (TOP_U[1] - TOP_U[0] - .016) * 180; y2 = .98 + (vv - .01) / .76 * (NECK + .08 - .98); tt = top & (vv < .78)
    pad = np.zeros((N, N)); rows = ((1.05, 1.13), (1.14, 1.22), (1.23, 1.31), (1.32, 1.45))
    for r0, r1 in rows:
        for c0, c1 in ((3, 27), (30, 62), (66, 112), (116, 176)): k = np.minimum(np.minimum((a2 - c0) * .0026, (c1 - a2) * .0026), np.minimum(y2 - r0, r1 - y2) - .012 * np.abs((a2 - c0) / (c1 - c0) - .5) * 0); pad = np.maximum(pad, ramp(0, .010, k))
    pad *= tt; rib = np.sin(y2 * 2 * np.pi / .006) * tt * (1 - pad); base[tt] = np.array((.085, .095, .115)); base[tt] *= (.45 + .55 * pad[tt])[:, None] * (1 + .10 * cloud[tt] + .08 * weave[tt])[:, None]; rough[tt] = .52 - .10 * pad[tt] + .05 * cloud[tt]; h[tt] = 5 * pad[tt] + .7 * rib[tt] + .3 * weave[tt]
    base *= (1 - .75 * lines)[..., None]; h -= 2.2 * lines; base += .05 * stitch[..., None] * np.array((.8, .9, 1.)); h += .8 * stitch
    b = top & (vv > .79) & (vv < .89); base[b] = np.array((.020, .021, .026)) * (1 + .14 * cloud[b])[:, None]; rough[b] = .52 + .05 * noise(N, N, 3)[b]; h[b] = .12 * noise(N, N, 1.3)[b]
    k = (uu > .845) & (vv > .893); base[k] = np.array((.80, .30, .035)) * (1 + .10 * cloud[k] + .10 * weave[k])[:, None]; rough[k] = .55; h[k] = .3 * weave[k]
    for t, c in ((LED, ICE), (LED2, ORANGE)): u0, v0, u1, v1 = t.r; k = (uu > u0 - .015) & (uu < u1 + .015) & (vv > v0 - .008) & (vv < v1 + .02); base[k] = np.array(c) * .25; rough[k] = .3; glow[k] = c; h[k] = 0
    return material('coat', np.clip(base, 0, 1), np.dstack([np.ones((N, N)), np.clip(rough, .2, .95), metal]), bumps(blur(h, .55), .42), glow, 1.8, both=True)

def ready(name, new, mat, bm_job=None):
    o = O[name]; o.name = new; o.data.materials.clear(); o.data.materials.append(mat)
    if bm_job: bm = bmesh.new(); bm.from_mesh(o.data); bm_job(bm); bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons: p.use_smooth = True
    return o
def thin(o, share):
    """Fewer triangles, the seams of the picture stay."""
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = share; m.use_collapse_triangulate = True; o.modifiers.move(len(o.modifiers) - 1, 0); bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')

def legs_and_hair():
    a = halve(pixels(TEX / 'boots.png')); bad = (a[..., 0] - a[..., 2] > .18) & (a[..., 0] > .5); a[bad] = (.05, .05, .055, 1); n = halve(pixels(TEX / 'boots_normal.png'))[..., :3]; l = a[..., :3].mean(2)
    boots = ready('m_boots', 'm_boots', material('boots', np.clip(a[..., :3] * V3(.62, .66, .78) * (1 + .12 * noise(1024, 1024, 5))[..., None], 0, 1), np.dstack([np.ones_like(l), np.clip(.40 + .07 * noise(1024, 1024, 4) + .05 * noise(1024, 1024, 24), .2, .9), np.zeros_like(l)]), n)); thin(boots, .165)
    a = pixels(TEX / 'pants.webp')[..., :3]; l = a.mean(2); c = np.clip(l * 1.5, 0, 1); N = l.shape[0]; weave = np.sin(np.arange(N) * 2 * np.pi / 3.1)[None] * np.sin(np.arange(N) * 2 * np.pi / 3.1)[:, None]
    base = np.dstack([c * .62, c * .70, c * .92]) * 1.15 * (1 + .10 * weave)[..., None]; hh = blur(l, 1.2) * 60 + .18 * weave
    pants = ready('m_pants', 'm_pants', material('pants', np.clip(base, 0, 1), np.dstack([np.ones_like(l), np.clip(.66 + .05 * noise(N, N, 8), .3, .95), np.zeros_like(l)]), bumps(hh, .55)), cut_pants)
    m = pants.modifiers.new('s', 'SUBSURF'); m.levels = 1; pants.modifiers.move(len(pants.modifiers) - 1, 0); bpy.context.view_layer.objects.active = pants; bpy.ops.object.modifier_apply(modifier='s'); thin(pants, .62)
    a = pixels(TEX / 'hair.png'); l = a[..., :3].max(2); l = (l - l[a[..., 3] > .5].mean()) / l[a[..., 3] > .5].std(); t = np.clip(.055 + .030 * l, .008, .2); rgb = t[..., None] * V3(.95, .82, .74)
    hair = ready('m_hair', 'm_hair', material('hair', np.dstack([np.clip(rgb, 0, 1), a[..., 3]]), .56, bumps(l + .25 * noise(*l.shape, .7, 6), .30), alpha='MASK', both=True), cut_hair); return [boots, pants, hair]

def small_things():
    """Eyes, brows, lashes and teeth: only the left eye is one."""
    def left_only(bm):
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x < 0], context='VERTS')
    def ball(bm):
        left_only(bm); uv = bm.loops.layers.uv.active; bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(math.hypot(l[uv].uv.x - .934, l[uv].uv.y - .066) < .066 for l in f.loops)], context='FACES')
    e = pixels(TEX / 'eyes.png')[..., :3] * V3(.86, .92, 1.0); out = [ready('m_eyes', 'm_eyes', material('eyes', halve(e), .12), ball)]
    a, b = pixels(TEX / 'brows.webp'), pixels(TEX / 'lashes.webp')                      # one picture for both: brows below, lashes above
    while a.shape[1] > 512: a = halve(a)
    while b.shape[1] > 512: b = halve(b)
    a = np.dstack([np.full_like(a[..., :3], 1) * V3(.030, .022, .018) + a[..., :3] * .25, np.clip(a[..., 3] * 1.5, 0, 1)]); b = np.dstack([b[..., :3] * .3, b[..., 3]]); both = np.concatenate([a, b]); part = len(a) / len(both)
    for n, k0, k in (('m_brows', 0, part), ('m_lashes', part, 1 - part)):
        for l in O[n].data.uv_layers[0].data: l.uv[1] = k0 + k * min(max(l.uv[1], .002), .998)
    w = ready('m_brows', 'm_brows', material('brows', both, .7, alpha='BLEND', both=True), left_only); x = ready('m_lashes', 'm_lashes', w.data.materials[0], left_only); bpy.ops.object.select_all(action='DESELECT'); w.select_set(True); x.select_set(True); bpy.context.view_layer.objects.active = w; bpy.ops.object.join(); out.append(w)
    t = pixels(TEX / 'teeth.jpg')[..., :3]; 
    while t.shape[0] > 256: t = halve(t)
    out.append(ready('m_teeth', 'm_teeth', material('teeth', t, .3))); return out

# ---------------------------------------------------------------- the face
HZ = J['head'][2] - .004                                                               # the head stands around this line: turn 0 in front, 90 on its right
TURNS, HIGHS = np.arange(-180, 181, 3.), np.arange(CHIN - .02, YE + .108, .004)
EAR = V3(94, YE - .010)
def head_map():
    """How far the skin is from the middle line of the head, without ear and eye."""
    R = np.zeros((len(HIGHS), len(TURNS)))
    for i, y in enumerate(HIGHS):
        for j, a in enumerate(TURNS): r = math.radians(a); d = V3(-math.sin(r), 0, math.cos(r)); q, _, _ = hit(ST, V3(0, y, HZ), d, .3); R[i, j] = np.dot(q - V3(0, y, HZ), d) if q is not None else np.nan
    a, y = np.meshgrid(TURNS, HIGHS); hole = np.isnan(R) | ((a > 70) & (a < 124) & (np.abs(y - EAR[1]) < .043)) | ((a > 3) & (a < 32) & (np.abs(y - YE) < .016)); R[hole] = np.nanmean(R)
    for _ in range(600): t = (np.roll(R, 1, 0) + np.roll(R, -1, 0) + np.roll(R, 1, 1) + np.roll(R, -1, 1)) / 4; R[hole] = t[hole]
    for _ in range(2): R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4; R[:, 1:-1] = (R[:, :-2] + 2 * R[:, 1:-1] + R[:, 2:]) / 4
    return R
HEAD = head_map()
def on_head(a, y, h=0.):
    a, y = np.asarray(a, float), np.asarray(y, float); i, j = np.clip((y - HIGHS[0]) / .004, 0, len(HIGHS) - 1.001), np.clip((a + 180) / 3, 0, len(TURNS) - 1.001); k, l = i.astype(int), j.astype(int); u, v = i - k, j - l
    r = (HEAD[k, l] * (1 - u) + HEAD[k + 1, l] * u) * (1 - v) + (HEAD[k, l + 1] * (1 - u) + HEAD[k + 1, l + 1] * u) * v + h; t = np.radians(a); return np.stack([-r * np.sin(t), y, HZ + r * np.cos(t)], -1)
DEG = .00172                                                                           # metres of one degree on the head
# the plates: corners as (turn in degrees, height above the eyes)
PLATES = {
    'brow': [(6, .028), (25, .029), (41, .024), (45, .034), (42, .076), (12, .081)], 'temple': [(47, .032), (62, .026), (70, .036), (68, .075), (44, .077)], 'side': [(29, -.005), (61, -.012), (61, .023), (46, .029), (30, .021)],
    'over': [(72, .036), (124, .034), (128, .071), (70.5, .075)], 'behind': [(125, -.046), (150, -.050), (163, -.010), (160, .050), (131, .060), (126, .030)],
    'bone': [(13, -.031), (29, -.0105), (61, -.0155), (67, -.034), (41, -.047), (16, -.052)], 'cheek': [(20, -.056), (42, -.0505), (68, -.0375), (75, -.058), (61, -.081), (30, -.080)],
    'jaw': [(29, -.0835), (60, -.0845), (76, -.061), (86, -.072), (62, -.112), (36, -.128), (25, -.121)],
}
UNDER = [(38, -.058), (84, -.076), (150, -.058), (168, -.012), (165, .072), (40, .072)]                # bare metal between the plates
def away(poly, a, y):
    """Distance to a plate in metres, negative inside."""
    p = np.array(poly) * (DEG, 1); q = np.roll(p, -1, 0); turn = np.sign(sum(p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1])); d = np.full(np.shape(a), -9.)
    for (x0, y0), (x1, y1) in zip(p, q): l = math.hypot(x1 - x0, y1 - y0); d = np.maximum(d, turn * ((y1 - y0) * (a * DEG - x0) - (x1 - x0) * (y - YE - y0)) / l)
    return d
def jaw_moves(v, share):
    """The lower plates go down with the jaw, as one piece."""
    lower = (sp[:, 0] < -.03) & (sp[:, 0] > -.06) & (sp[:, 1] < YM - .02) & (sp[:, 1] > CHIN + .004) & (sp[:, 2] > HZ + .03); return {k: np.tile(sm[k][lower].mean(0) * share, (len(v), 1)) if k in ('open', 'pain', 'smile') else np.zeros((len(v), 3)) for k in KEYS}
SHARE = {'jaw': .9, 'cheek': .35}

def panel(kit, poly, rise, thick, tile, edge=.0016, share=0.):
    p = np.array(poly) * (DEG, 1); mid = p.mean(0); bm = bmesh.new(); lo, hi = p.min(0) - .001, p.max(0) + .001; nx, ny = (max(1, int(round(x / .0115))) for x in hi - lo)
    g = [[bm.verts.new((lo[0] + (hi[0] - lo[0]) * i / nx, lo[1] + (hi[1] - lo[1]) * j / ny, 0)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx): bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
    for a, b in zip(p, np.roll(p, -1, 0)):
        n = V3(b[1] - a[1], a[0] - b[0], 0); n = n if np.dot(n[:2], mid - a) < 0 else -n; bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=(*a, 0), plane_no=n, clear_outer=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0009)
    for t in (edge * .35, edge * .65): bmesh.ops.inset_region(bm, faces=bm.faces[:], thickness=t, use_boundary=True, use_even_offset=True)
    bm.verts.index_update(); q = np.array([v.co for v in bm.verts]); b0 = np.array([v.is_boundary for v in bm.verts]); b1 = np.array([not v.is_boundary and any(e.other_vert(v).is_boundary for e in v.link_edges) for v in bm.verts])
    f = [[v.index for v in t.verts][::-1] for t in bm.faces]; bm.free(); v = on_head(q[:, 0] / DEG, YE + q[:, 1], rise + thick - thick * (b0 * 1. + b1 * .25)); o = sum(np.dot(np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]]), v[t[0]] - V3(0, v[t[0]][1], HZ)) for t in f)
    if o < 0: f = [t[::-1] for t in f]
    kit.add(v, f, tile(q[:, 0], q[:, 1]), 'head', 0, jaw_moves(v, share) if share else None)

def face():
    for k, poly in PLATES.items(): panel(M, poly, .0008, .0042, FACE, share=SHARE.get(k, 0))
    # lines of light in the plates
    panel(M, [(47, -.0555), (49, -.0575), (66, -.0485), (65, -.0462)], .0035, .0022, BLUE, .0006, share=.35); panel(M, [(134, .012), (137, .010), (152, .010), (151, .013)], .0035, .0022, BLUE, .0006); panel(M, [(134, .002), (137, .000), (155, .000), (154, .003)], .0035, .0022, BLUE, .0006); panel(M, [(50, .050), (52, .047), (64, .047), (63, .050)], .0035, .0022, AMBER, .0006)
    for a, y in ((11, .064), (38, .064), (59, .019), (58, -.008), (62, -.037), (33, -.076), (32, -.089), (78, -.072), (75, .062), (148, -.044), (156, .045)):   # screws
        c = on_head(a, YE + y, .0046); n = unit(on_head(a, YE + y, .1) - c); i = M.n; lathe(M, c, n, [(0, .0021), (.0010, .0018), (.0005, .0008)], STEEL, 'head', 6)
        k = next((SHARE[q] for q in SHARE if away(PLATES[q], np.array(a * 1.), np.array(YE + y)) < 0), 0)
        if k: m = jaw_moves(M.v[-1], k); [M.m[q].__setitem__(-1, m[q]) for q in KEYS]
    # the eye: a ring, a dark well and a lens of light
    a = math.degrees(math.atan2(-EYE[0], .112)) + 1; c = on_head(a, YE + .001); n = unit(V3(-math.sin(math.radians(a)) * .8, 0, 1)); g = lathe
    g(M, c, n, [(-.016, .0225), (.0020, .0245), (.0058, .0232), (.0070, .0205), (.0062, .0185), (.0010, .0172), (-.0030, .0168)], CHROME, 'head', 24, cap=False); g(M, c, n, [(.0008, .0176), (.0020, .0174), (.0024, .0160), (.0012, .0150), (-.002, .0146)], STEEL, 'head', 24, cap=False)
    e, h = frame(n, (0, 1, 0)); t = np.linspace(0, 2 * np.pi, 25)[:-1]; rows = [(-.0022, .0150), (.0008, .0125), (.0026, .0085), (.0036, .0042), (.0039, .0006)]; v, uv = [], []; u0, v0, u1, v1 = EYEGLASS.r
    for d, r in rows: v += [c + n * d + r * (math.cos(x) * e + math.sin(x) * h) for x in t]; uv += [((u0 + u1) / 2 + (u1 - u0) * .48 * r / .0150 * math.cos(x), (v0 + v1) / 2 + (v1 - v0) * .48 * r / .0150 * math.sin(x)) for x in t]
    M.add(v, grid(5, 24, ring=True) + [tuple(4 * 24 + k for k in range(24))], uv, 'head')
    for k in range(3): x = math.radians(90 + 120 * k + 25); lathe(M, c + (math.cos(x) * e + math.sin(x) * h) * .0212 + n * .0060, n, [(0, .0018), (.0010, .0016), (.0012, .0010)], COPPER, 'head', 7)
    # where the ear was: a turned disc
    c = on_head(EAR[0], EAR[1]); n = unit(on_head(EAR[0], EAR[1], .1) - c)
    lathe(M, c, n, [(-.014, .0325), (.0045, .0325), (.0075, .0300), (.0075, .0245), (.0035, .0235), (.0035, .0140)], CHROME, 'head', 24, cap=False); lathe(M, c, n, [(.0030, .0236), (.0052, .0228), (.0052, .0205), (.0030, .0198)], BLUE, 'head', 24, cap=False, glow=True)
    lathe(M, c, n, [(.0028, .0206), (.0050, .0200), (.0052, .0150), (.0100, .0135), (.0115, .0110), (.0115, .0070), (.0085, .0062), (.0085, .0002)], STEEL, 'head', 24, cap=False); lathe(M, c, n, [(.0080, .0060), (.0100, .0055), (.0104, .0002)], AMBER, 'head', 14, cap=False, glow=True)
    # cables from the jaw into the collar, and the ring of light around the neck
    for k, (a0, a1, r) in enumerate(((66, 58, .0050), (84, 82, .0062), (106, 108, .0050))):
        pts, w = [], []
        for t in np.linspace(0, 1, 9):
            y = YE - .080 + .006 * k - t * (YE - .080 + .006 * k - NECK + .035); a = a0 + (a1 - a0) * t; d = V3(-math.sin(math.radians(a)), 0, math.cos(math.radians(a))); q, _, _ = hit(ST, V3(0, y, J['neck_01'][2] + (HZ - J['neck_01'][2]) * (1 - t)), d, .2); i = near(ST, q)[2]; pts.append(q + d * (.002 + r * .6 + .012 * math.sin(math.pi * t))); w.append(sw[list(sf[i])].mean(0))
        tube(M, pts, r, RUBBER, np.array(w), 6); lathe(M, pts[1], pts[1] - pts[0], [(-.005, r), (-.004, r + .002), (.004, r + .002), (.005, r)], COPPER, w[1][None], 10)
    y0, ring = NECK + .030, []
    for a in np.linspace(0, 360, 31)[:-1]: d = V3(math.sin(math.radians(a)), 0, math.cos(math.radians(a))); y = y0 - .020 * (.5 + .5 * d[2]); q, _, _ = hit(ST, V3(0, y, J['neck_01'][2]), d, .2); ring.append(q + d * .0065)
    ring = np.array(ring)
    for _ in range(4): ring = (np.roll(ring, 1, 0) + 2 * ring + np.roll(ring, -1, 0)) / 4
    mid = ring.mean(0); o = np.array([unit((q - mid) * V3(1, 0, 1)) for q in ring]); close = lambda q: np.concatenate([q, q[:2]])
    for off, h, r, tile in ((0, -.0038, .0050, CHROME), (.0010, .0032, .0040, BLUE)): tube(M, close(ring + o * off + V3(0, h, 0)), r, tile, 'neck_01', 5, cap=False, glow=tile is BLUE)

def skin():
    """The human half: what is hidden goes, the metal under the plates and the seam are painted on."""
    o = O['m_skin']; o.data.materials.clear(); ar = [BONES.index(b) for b in BONES if b.endswith('_l') and any(k in b for k in ('arm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]
    left = sw[:, ar].sum(1); turn = np.degrees(np.arctan2(-sp[:, 0], sp[:, 2] - HZ)); keep = ((left > .32) & (sp[:, 0] > .13)) | ((sp[:, 1] > NECK - .035) & (np.abs(sp[:, 0]) < .115))
    head = sp[:, 1] > CHIN - .02; r = np.hypot(sp[:, 0], sp[:, 2] - HZ); base = np.linalg.norm((on_head(turn, sp[:, 1]) - np.stack([0 * r, sp[:, 1], 0 * r + HZ], -1)), axis=1)
    flat = head & (turn > 64) & (turn < 132) & (np.abs(sp[:, 1] - EAR[1]) < .050) & (r > base + .0003); sp[flat] = on_head(turn[flat], sp[flat, 1], -.0010)
    gone = head & (np.hypot(sp[:, 0] - EYE[0], (sp[:, 1] - YE) * 1.1) < .0205) & (sp[:, 2] > HZ + .06)
    far = np.full(len(sp), 9.)
    for poly in PLATES.values(): far = np.minimum(far, away(poly, turn, sp[:, 1]))
    still = ramp(.012, .001, far) * head; jaw = jaw_moves(sp, 1.); low = ramp(YE - .045, YE - .085, sp[:, 1])
    under = ramp(.004, -.004, sp[:, 1] - (NECK + .010 - .42 * sp[:, 2])) * (np.abs(sp[:, 0]) < .115) * (left < .3); nn = np.empty(len(sp) * 3); o.data.vertices.foreach_get('normal', nn); sp[:] = sp - to_g(nn.reshape(-1, 3)) * (.0065 * under)[:, None]; o.data.vertices.foreach_set('co', to_b(sp).ravel()); o.data.shape_keys.key_blocks[0].data.foreach_set('co', to_b(sp).ravel())
    for k in KEYS: m = sm[k] * (1 - still)[:, None] + jaw[k] * (still * low * .9)[:, None]; o.data.shape_keys.key_blocks[k].data.foreach_set('co', to_b(sp + m).ravel())
    # where every point of the picture lies on the head
    N = 2048; P = np.full((N, N, 3), np.nan, 'f4'); uv = o.data.uv_layers[0].data
    for t in o.data.polygons:
        if not all(keep[i] for i in t.vertices): continue
        a, b, c = (np.array(uv[l].uv) * N - .5 for l in t.loop_indices); x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1; x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 2; x0, y0 = max(x0, 0), max(y0, 0); yy, xx = np.mgrid[y0:min(y1, N), x0:min(x1, N)]
        D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(D) < 1e-9: continue
        w1, w2 = ((xx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (yy - a[1])) / D, ((b[0] - a[0]) * (yy - a[1]) - (xx - a[0]) * (b[1] - a[1])) / D; w0 = 1 - w1 - w2; k = (w0 > -.06) & (w1 > -.06) & (w2 > -.06); p = sp[list(t.vertices)]; P[yy[k], xx[k]] = w0[k][:, None] * p[0] + w1[k][:, None] * p[1] + w2[k][:, None] * p[2]
    A = ROOT / 'packs/skins02/skins/mindfront_aksel_skin'; col, nor = pixels(A / 'Aksel_Skin_diffuse.png')[..., :3], pixels(A / 'Aksel_Skin_NRM.png')[..., :3]
    ok = ~np.isnan(P[..., 0]); Q = np.where(ok[..., None], P, 0)
    cv = np.array([uv[l].uv[1] for t in o.data.polygons for l in t.loop_indices if abs(sp[o.data.loops[l].vertex_index][0]) < 1e-4 and sp[o.data.loops[l].vertex_index][1] > YE - .05 and sp[o.data.loops[l].vertex_index][2] > HZ + .05]).mean()
    row = np.clip(np.round(2 * cv * N - 1 - np.arange(N)).astype(int), 0, N - 1); side = Q[..., 0] + EYE[0]; eyes = ramp(.043, .029, np.hypot(side * np.where(side > 0, 1.45, 1), Q[..., 1] - YE - .004)) * ramp(.002, .010, Q[..., 0]) * ok * (Q[..., 2] > HZ + .04); eyes = eyes[..., None]
    col = col * (1 - eyes) + col[row] * eyes; nor = nor * (1 - eyes) + (nor[row] * V3(1, -1, 1) + V3(0, 1, 0)) * eyes; a = np.degrees(np.arctan2(-Q[..., 0], Q[..., 2] - HZ)); y = Q[..., 1]; up = ok & (y > CHIN - .02) & (np.hypot(Q[..., 0], Q[..., 2]) < .2)
    d = np.full((N, N), 9.)
    for poly in (*PLATES.values(), UNDER, [(12, .066), (42, .066), (42, .10), (14, .10)]): d = np.where(up, np.minimum(d, away(poly, a, y)), 9)
    d = np.where(up, np.minimum(d, np.hypot((a - EAR[0]) * DEG, y - EAR[1]) - .030), d); d = np.where(up & (Q[..., 2] > HZ + .06), np.minimum(d, np.hypot(Q[..., 0] - EYE[0], y - YE) - .0225), d)
    wob = noise(N, N, 14) * .0009 + noise(N, N, 4) * .0004; met = ramp(.0036, .0026, d + wob); sore = ramp(.0105, .0036, d + wob * 2) * (1 - met); pore = noise(N, N, 1.1); mott = noise(N, N, 22); fine = noise(N, N, .7)
    col = col * V3(.90, .845, .82) * (1 + .022 * mott + .014 * pore)[..., None]
    lips = np.hypot(Q[..., 0] / .029, (y - YM + .001) / .0125); beard = up * ramp(.007, -.010, y - np.interp(np.abs(Q[..., 0]), [0, .018, .040, .056, .070, .080], [YE - .046, YE - .048, YE - .070, YE - .058, YE - .035, YE - .02])) * ramp(CHIN - .020, CHIN + .012, y) * ramp(1.0, 1.25, lips) * ramp(-.01, .02, Q[..., 2] - HZ); dots = ramp(.2, 1.7, noise(N, N, .62))
    col *= (1 - beard * (.20 + .20 * dots))[..., None] * (1 - beard[..., None] * V3(.10, .04, 0)); col = col * (1 - .42 * sore[..., None] * V3(.35, 1, 1)); dark = np.exp(-((d + wob - .0040) / .0009) ** 2) * up; col *= (1 - .75 * dark)[..., None]; col *= (1 - up * ramp(116, 134, np.abs(a)) * ramp(YE - .085, YE - .050, y) * (.72 + .16 * dots))[..., None]
    col = col * (1 - met[..., None]) + met[..., None] * V3(.075, .082, .095) * (1 + .2 * mott[..., None]); rough = .50 + .05 * mott + .05 * fine - .07 * up * ramp(.03, .0, np.abs(Q[..., 0])) * (y > YE - .03) + .06 * beard; rough = rough * (1 - met) + .36 * met
    n = (nor * 2 - 1) * np.where(up, .42, .85)[..., None] ** V3(1, 1, 0); b = bumps(.55 * pore * (1 - met) + .3 * dots * beard - 5 * blur(met, 1.5), .16) * 2 - 1; n = np.dstack([n[..., 0] + b[..., 0], n[..., 1] + b[..., 1], np.maximum(n[..., 2], .2) * b[..., 2]]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    hid = (far < -.007) | (sp[:, 1] > YE + .086) | (np.hypot((turn - EAR[0]) * DEG, sp[:, 1] - EAR[1]) < .028); gone = gone | hid & head
    o.data.materials.append(material('skin', np.clip(col, 0, 1), halve(np.dstack([np.ones((N, N)), np.clip(rough, .2, .9), met])), halve(n * .5 + .5)))
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(keep[v.index] for v in f.verts) or all(gone[v.index] for v in f.verts) or sum(bool(gone[v.index]) and not hid[v.index] for v in f.verts) > 1], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons: p.use_smooth = True
    return o

def cut_hair(bm):
    """A clean edge above the plates, nothing on the right side below it."""
    turn = lambda c: math.degrees(math.atan2(-c.x, -c.y - HZ)); right = lambda f: 26 < turn(f.calc_center_median()) < 172
    for y, a, b in ((YE + .064, 40, 172), (YE + .070, 8, 42)):
        g = [f for f in bm.faces if a - 14 < turn(f.calc_center_median()) < b]; g = g + list({e for f in g for e in f.edges}) + list({v for f in g for v in f.verts}); bmesh.ops.bisect_plane(bm, geom=g, plane_co=(0, 0, y), plane_no=(0, 0, 1))
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if a < turn(f.calc_center_median()) < b and f.calc_center_median().z < y], context='FACES')
def cut_pants(bm):
    """Into the boots they go, not over them."""
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, .30), plane_no=(0, 0, -1), clear_outer=True)

# ---------------------------------------------------------------- all together
def finish(meshes):
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in meshes: bpy.data.objects.remove(o)
    n = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons); print('triangles', n, {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes})
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=str(WORK / 'cyborg_raw.glb'), export_yup=True, export_extras=True, export_attributes=True, export_animations=False, export_morph=True, export_morph_normal=False, export_image_format='WEBP', export_image_quality=88, export_skins=True, export_def_bones=False)

machine_arm(); face(); clothes(); spine(); knees_and_wrist()
parts = [M.mesh('m_machine', machine_pictures(), morph=True), CLOTH.mesh('m_coat', cloth_pictures(), 50, sway=True), *legs_and_hair(), *small_things(), skin()]
finish(parts)
