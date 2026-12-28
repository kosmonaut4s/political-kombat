"""Viktoria, the gilded goddess of victory: dress, armour, hair, wreath and wings around the body of base.py. All pictures are drawn here.

    blender -b -P tools/characters/heroes/viktoria.py [-- look]     writes <work>/viktoria/viktoria_raw.glb; `look` renders it to <work>/viktoria/look-*.png

Everything is worked out in the space of the game (metres, y up, she looks along +z) and turned into Blender's only when a mesh is made.
"""
import math, os, sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get('PK_HEROES') or (HERE / '.work').read_text(encoding='utf-8').strip()) / 'viktoria'
rng = np.random.default_rng(1873)
PI, TAU = math.pi, math.tau


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- pictures: arrays [row, column], row 0 at the bottom like v
def noise(n, power, m=None):
    """seamless noise, 0..1; the higher the power, the larger the spots"""
    m = m or n
    f = np.hypot(np.fft.fftfreq(m)[:, None] * m, np.fft.fftfreq(n)[None] * n); f[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(rng.standard_normal((m, n))) / f ** power).real
    return np.clip(.5 + (a - a.mean()) / (a.std() * 5), 0, 1)


def blur(a, s):
    f = np.exp(-2 * (PI * s) ** 2 * (np.fft.fftfreq(a.shape[0])[:, None] ** 2 + np.fft.fftfreq(a.shape[1])[None] ** 2))
    return np.fft.ifft2(np.fft.fft2(a) * f).real


def scratches(n, count, m=None):
    m = m or n; a = np.zeros((m, n))
    for _ in range(count):
        l = int(rng.integers(12, 90)); x, y, w = rng.random() * n, rng.random() * m, rng.random() * TAU; t = np.arange(l)
        a[(y + np.sin(w) * t).astype(int) % m, (x + np.cos(w) * t).astype(int) % n] = rng.random()
    return a


def relief(h, strength):
    """normal picture from heights in pixels"""
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 * strength, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 * strength
    l = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([.5 - dx / l / 2, .5 - dy / l / 2, .5 + .5 / l], -1)


def mix(a, b, k): return np.asarray(a) * (1 - np.asarray(k)[..., None]) + np.asarray(b) * np.asarray(k)[..., None]


def picture(name, a, data=False):
    a = np.atleast_3d(a); h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=a.shape[2] == 4)
    if data: im.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((h, w, 4), np.float32); rgba[..., :a.shape[2]] = np.clip(a, 0, 1)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = str(WORK / 'tmp' / f'{name}.png'); im.file_format = 'PNG'; im.save(); im.pack()
    return im


def stroke(h, pts, width, height, flat=False):
    """a raised line through points given in pixels"""
    H, W = h.shape; pts = np.asarray(pts, float); wid = np.broadcast_to(width, len(pts))
    for i in range(len(pts) - 1):
        (x0, y0), (x1, y1), r0, r1 = pts[i], pts[i + 1], wid[i], wid[i + 1]; r = max(r0, r1) + 1
        a, b, c, d = int(max(0, min(x0, x1) - r)), int(min(W, max(x0, x1) + r + 2)), int(max(0, min(y0, y1) - r)), int(min(H, max(y0, y1) + r + 2))
        if a >= b or c >= d: continue
        X, Y = np.arange(a, b)[None], np.arange(c, d)[:, None]; dx, dy = x1 - x0, y1 - y0
        t = np.clip(((X - x0) * dx + (Y - y0) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
        k = np.hypot(X - x0 - t * dx, Y - y0 - t * dy) / np.maximum(r0 + (r1 - r0) * t, .3)
        v = height * (np.clip((1 - k) * 4, 0, 1) if flat else np.sqrt(np.clip(1 - k * k, 0, 1)))
        h[c:d, a:b] = np.maximum(h[c:d, a:b], v)


def spiral(cx, cy, r, turns, start, hand=1):
    t = np.linspace(0, 1, 40); w = start + hand * t * turns * TAU
    return np.stack([cx + np.cos(w) * r * (1 - .85 * t), cy + np.sin(w) * r * (1 - .85 * t)], -1)


def leaf(h, x, y, w, l, b, height):
    t = np.linspace(0, 1, 7); stroke(h, np.stack([x + np.cos(w) * l * t, y + np.sin(w) * l * t], -1), .3 + b * np.sin(PI * t ** .8), height)


GOLD, PALE, DEEP, PATINA, GREEN = (1., .79, .40), (1., .88, .60), (.86, .55, .20), (.33, .27, .13), (.24, .33, .24)


def material(name, colour, normal, rough, metal, emit=None, strength=0., alpha=None, bump=1.):
    """plain PBR in the form the exporter knows; `rough` and `metal` are arrays or numbers"""
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = alpha is None and name not in ('dress', 'armor')    # the leaves of the laurel are thin
    t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); link = t.links.new
    def tex(im):
        n = t.nodes.new('ShaderNodeTexImage'); n.image = im; return n
    if isinstance(colour, tuple): b.inputs['Base Color'].default_value = (*[c ** 2.2 for c in colour], 1)
    else:
        c = tex(picture(name, colour) if isinstance(colour, np.ndarray) else colour); link(c.outputs[0], b.inputs['Base Color'])
        if alpha == 'MASK':
            r = t.nodes.new('ShaderNodeMath'); r.operation = 'ROUND'; link(c.outputs[1], r.inputs[0]); link(r.outputs[0], b.inputs['Alpha'])
        elif alpha: link(c.outputs[1], b.inputs['Alpha'])
    if isinstance(rough, np.ndarray):
        s = t.nodes.new('ShaderNodeSeparateColor'); link(tex(picture(name + '_mr', np.stack([np.ones_like(rough), rough, np.broadcast_to(metal, rough.shape)], -1), True)).outputs[0], s.inputs[0])
        link(s.outputs[1], b.inputs['Roughness']); link(s.outputs[2], b.inputs['Metallic'])
    else: b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    if normal is not None:
        n = t.nodes.new('ShaderNodeNormalMap'); n.inputs[0].default_value = bump; link(tex(picture(name + '_n', normal, True)).outputs[0], n.inputs[1]); link(n.outputs[0], b.inputs['Normal'])
    if isinstance(emit, tuple): b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = strength
    elif emit is not None: link(tex(picture(name + '_e', emit)).outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = strength
    return m


# ---------------------------------------------------------------- the body
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(WORK / 'base.glb'), bone_heuristic='BLENDER')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
BONES = [b.name for b in arm.data.bones]; NO = {b: i for i, b in enumerate(BONES)}
game = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
J = {b.name: game(np.array(arm.matrix_world @ b.head_local)) for b in arm.data.bones}
S = J['head'][1] / 1.655                                                    # her size against the one the numbers were made for


def read(o):
    me = o.data; n = len(me.vertices); p = np.zeros(n * 3); me.vertices.foreach_get('co', p)
    me.calc_loop_triangles(); tri = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', tri)
    names = [g.name for g in o.vertex_groups]; w = np.zeros((n, len(BONES)))
    for v in me.vertices:
        for g in v.groups: w[v.index, NO[names[g.group]]] = g.weight
    return game(p.reshape(-1, 3)), tri.reshape(-1, 3), w


skin = bpy.data.objects['m_skin']
P, T, W = read(skin)
part = lambda *k: W[:, [i for b, i in NO.items() if any(b.startswith(q) for q in k)]].sum(1)
ARMS = part('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')


def surface(mask):
    t = T[mask[T].all(1)]; return BVHTree.FromPolygons(P.tolist(), t.tolist())


TORSO = surface(ARMS < .45)
every = KDTree(len(P)); [every.insert(p, i) for i, p in enumerate(P)]; every.balance()


def near(q, mask=None):
    """weights of the body around every point"""
    tree = every
    if mask is not None:
        ids = np.flatnonzero(mask); tree = KDTree(len(ids)); [tree.insert(P[i], int(i)) for i in ids]; tree.balance()
    out = np.zeros((len(q), len(BONES)))
    for i, p in enumerate(q):
        for _, j, d in tree.find_n(p, 6): out[i] += W[j] / (d + .004) ** 2
    return out / out.sum(1, keepdims=True)


def bone(n, name): w = np.zeros((n, len(BONES))); w[:, NO[name]] = 1; return w


def make(name, pos, faces, uv, w, mat, sway=None, creases=None):
    """a skinned mesh from arrays; at most four bones for every corner"""
    me = bpy.data.meshes.new(name); me.from_pydata(np.stack([pos[:, 0], -pos[:, 2], pos[:, 1]], -1).tolist(), [], [f for f in faces])
    loops = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', loops)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[loops].astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(mat)
    if sway is not None: me.attributes.new('_SWAY', 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(sway, np.float32))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    top = np.argsort(-w, 1)[:, :4]; val = np.take_along_axis(w, top, 1); val /= val.sum(1, keepdims=True)
    groups = {}
    for i in range(len(pos)):
        for b, x in zip(top[i], val[i]):
            if x > .004: groups.setdefault(int(b), []).append((i, float(x)))
    for b, l in groups.items():
        g = o.vertex_groups.new(name=NAMES[b])
        for i, x in l: g.add([i], x, 'REPLACE')
    o.parent = arm; o.modifiers.new('Armature', 'ARMATURE').object = arm
    return o


class Pile:
    """Parts that share one mesh."""
    def __init__(s): s.p, s.f, s.uv, s.w, s.s, s.n = [], [], [], [], [], 0
    def add(s, p, f, uv, w, sway=0., out=None):
        """`out` says for every point where outside is; faces that look the other way are turned"""
        p = np.asarray(p, float).reshape(-1, 3); f = np.asarray(f)
        if out is not None and (np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]) * np.asarray(out, float).reshape(-1, 3)[f[:, 0]]).sum() < 0: f = f[:, ::-1]
        s.p.append(p); s.f += [[int(i) + s.n for i in q] for q in f]; s.uv.append(np.asarray(uv, float).reshape(-1, 2)); s.w.append(w)
        s.s.append(np.broadcast_to(sway, len(p))); s.n += len(p)
    def make(s, name, mat, sway=False): return make(name, np.concatenate(s.p), s.f, np.concatenate(s.uv), np.concatenate([np.pad(w, ((0, 0), (0, len(NAMES) - w.shape[1]))) for w in s.w]), mat, np.concatenate(s.s) if sway else None)


def quads(rows, cols, turn=False):
    """faces of a grid whose points go row by row; seen from where columns go to the right and rows go up"""
    i = (np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)[None]).ravel(); q = np.stack([i, i + 1, i + cols + 1, i + cols], -1)
    return q[:, ::-1] if turn else q


def gauss(a, s, axis, wrap):
    n = int(3 * s) + 1; k = np.exp(-.5 * (np.arange(-n, n + 1) / s) ** 2); k /= k.sum(); a = np.moveaxis(a, axis, 0)
    b = np.concatenate([a[-n:], a, a[:n]]) if wrap else np.concatenate([np.repeat(a[:1], n, 0), a, np.repeat(a[-1:], n, 0)])
    return np.moveaxis(sum(b[i:i + len(a)] * k[i] for i in range(2 * n + 1)), 0, axis)


def reach(tree, c, d, far=.6, miss=np.nan):
    """how far the surface is away from the points c in the directions d, looked at from outside"""
    c, d = np.broadcast_arrays(c, d); out = np.full(c.shape[:-1], miss)
    for i in np.ndindex(out.shape):
        h = tree.ray_cast(Vector(c[i] + d[i] * far), Vector(-d[i]), far)
        if h[0] is not None: out[i] = far - h[3]
    return out


NAMES = BONES + ['x_wing_l', 'x_wingtip_l', 'x_wing_r', 'x_wingtip_r']
Y = lambda name: J[name][1]
armor, dress, wings = Pile(), Pile(), Pile()

# ---------------------------------------------------------------- armour. Atlas: cuirass above, bracers and greaves in the middle, small things below
ZC, clav, waist = J['spine_02'][2], Y('clavicle_l'), Y('spine_01')
around = lambda th: np.stack([np.sin(th), np.zeros_like(th), np.cos(th)], -1)
RIM = [(.004, -.010), (-.006, -.001), (-.003, .006), (.009, .004)]   # up and out from the edge of a plate: a rolled border


def shell(at, w, u, v, pile, rows, low=RIM, high=RIM):
    """A plate around a limb. `at(t, up, out)` gives a row of points at the height t; the borders are rolled."""
    p, vv = [], []
    for k, (a, b) in enumerate(low): p.append(at(0, a, b)); vv.append(k / len(low) * .06)
    for t in rows: p.append(at(t, 0, 0)); vv.append(.06 + .88 * t)
    for k, (a, b) in enumerate(high[::-1]): p.append(at(1, -a, b)); vv.append(.94 + (k + 1) / len(high) * .06)
    p = np.array(p); n = p.shape[1]
    uv = np.stack(np.broadcast_arrays(np.linspace(*u, n)[None], (v[0] + np.array(vv) * (v[1] - v[0]))[:, None]), -1)
    pile.add(p, quads(len(p), n), uv, w(p.reshape(-1, 3)))
    return p


TH = np.linspace(-PI, PI, 65); D = around(TH); deg = np.degrees(np.abs(TH))
top = gauss(clav - np.interp(deg, [0, 14, 34, 52, 75, 95, 120, 150, 180], [.128, .112, .070, .074, .135, .160, .150, .135, .13]) * S, 1.2, 0, True)
bot = gauss(waist + np.interp(deg, [0, 12, 40, 90, 180], [-.05, -.042, .0, .008, .004]) * S, 1.0, 0, True)
tt = np.linspace(0, 1, 16)
high = bot + tt[:, None] * (top - bot)
r = reach(TORSO, np.stack([0 * high, high, 0 * high + ZC], -1), D[None])
r = np.where(np.isnan(r), np.nanmean(r, 1, keepdims=True), r)
wide = np.max([np.roll(r, k, 1) for k in range(-2, 3)], 0)
r = np.maximum(r + .004, gauss(gauss(wide, 1.4, 1, True), .9, 0, False) + .006)


def cuirass(t, up, out):
    y = bot + t * (top - bot); k = t * (len(tt) - 1); i = min(int(k), len(tt) - 2); q = r[i] * (1 - k + i) + r[i + 1] * (k - i) + out
    return np.stack([np.sin(TH) * q, y + up, ZC + np.cos(TH) * q], -1)


not_arm = ARMS < .3
shell(cuirass, lambda p: near(p, not_arm), (0, 1), (.5, 1), armor, tt[1:-1])


def girth(y, th, mask, half=.016):
    """how far the body goes at most in each direction at this height"""
    q = P[mask & (np.abs(P[:, 1] - y) < half)]
    return np.maximum((q[:, [0, 2]] - [0, ZC]) @ np.stack([np.sin(th), np.cos(th)]), 0).max(0)


def ring(path, normal, side, half, thick, u, v, w, pile, fine=True):
    """a band along a path: flat on the inside, slightly domed outside"""
    rows = [(-half, -.001, 0), (-half, thick * .7, .15), (0, thick, .5), (half, thick * .7, .85), (half, -.001, 1)] if fine else [(-half, -.001, 0), (0, thick, .5), (half, -.001, 1)]
    p = np.array([path + side * a + normal * b for a, b, _ in rows]); n = len(path)
    pile.add(p, quads(len(rows), n), np.stack(np.broadcast_arrays(np.linspace(*u, n)[None], (v[0] + np.array([k for *_, k in rows]) * (v[1] - v[0]))[:, None]), -1), w(p.reshape(-1, 3)), out=np.broadcast_to(normal, p.shape))


th = np.linspace(-PI, PI, 49); d = around(th); y = waist - .012 * S - .03 * S * np.exp(-(th / .5) ** 2)
hips = np.maximum(girth(waist - .01, th, not_arm), girth(waist + .012, th, not_arm))
path = np.stack([np.sin(th) * (hips + .012), y, ZC + np.cos(th) * (hips + .012)], -1)
ring(path, d, np.array([0, 1., 0]), .021 * S, .006, (0, 1), (.19, .25), lambda p: near(p, not_arm), armor)


def boss(c, n, up, r, h, w, cell, pile):
    """a round clasp with a picture on it"""
    n = np.asarray(n, float) / np.linalg.norm(n); x = np.cross(up, n); x /= np.linalg.norm(x); y = np.cross(n, x); a = np.linspace(0, TAU, 19)
    p, uv = [], []
    for k, z in ((1, -.004), (1.03, .4 * h), (.94, .8 * h), (.6, h), (.02, 1.15 * h)):
        o = np.cos(a)[:, None] * x + np.sin(a)[:, None] * y; p.append(c + o * r * k + n * z)
        uv.append(np.stack([cell[0] + cell[2] * .49 * min(k, 1) * np.cos(a), cell[1] + cell[2] * .49 * min(k, 1) * np.sin(a)], -1))
    p = np.concatenate(p); pile.add(p, quads(5, 19), np.concatenate(uv), w(p))


BOSS = (.0625, .0625, .125)
f = path[24]; boss(f + [0, 0, .004], (0, .05, 1), (0, 1, 0), .034 * S, .008, lambda p: near(p, not_arm), BOSS, armor)

for s, n in ((1, 'l'), (-1, 'r')):
    # bracers
    a, b = J[f'lowerarm_{n}'], J[f'hand_{n}']; ax = (b - a) / np.linalg.norm(b - a); x = np.cross([0, 1, 0], ax); x /= np.linalg.norm(x); z = np.cross(ax, x)
    th = np.linspace(-PI, PI, 21) * s; dirs = np.cos(th)[:, None] * z - np.sin(th)[:, None] * x * 1.
    arms = surface((ARMS > .5) & (P[:, 0] * s > 0)); t = np.linspace(0, 1, 7); k = .94 - .60 * t
    c = a + k[:, None] * (b - a); r = reach(arms, c[:, None], dirs[None], .16); r = np.where(np.isnan(r), np.nanmean(r), r); r = gauss(gauss(r, 1., 1, True), .7, 0, False)
    def bracer(q, up, out, r=r, a=a, b=b, ax=ax, dirs=dirs, t=t):
        rr = np.array([np.interp(q, t, r[:, i]) for i in range(r.shape[1])]) + .0045 + .007 * q ** 2 + out
        return a + (.94 - .60 * q) * (b - a) - ax * up + dirs * rr[:, None]
    order = shell(bracer, near, (0, .5), (.25, .5), armor, t[1:-1])
    # greaves, with a crest that covers the shin
    a, b = J[f'calf_{n}'], J[f'foot_{n}']; ax = (b - a) / np.linalg.norm(b - a); legs = surface((part('calf', 'foot', 'thigh') > .5) & (P[:, 0] * s > 0))
    th = np.linspace(-PI, PI, 25); dirs = around(th); hi, lo = .10 - .035 * np.cos(th) + .02 * np.cos(2 * th), .90 + .0 * th
    t = np.linspace(0, 1, 9); k = lo + t[:, None] * (hi - lo); c = a + k[..., None] * (b - a)
    r = reach(legs, c, dirs[None], .2); r = np.where(np.isnan(r), np.nanmean(r, 1, keepdims=True), r); r = gauss(gauss(r, .8, 1, True), .8, 0, False)
    def greave(q, up, out, r=r, a=a, b=b, hi=hi, lo=lo, dirs=dirs, t=t, th=th):
        rr = np.array([np.interp(q, t, r[:, i]) for i in range(r.shape[1])]) + .006 + .005 * np.exp(-(th / .22) ** 2) + .006 * smooth(.75, 1, q) + .004 * smooth(.2, 0, q) + out
        return a + (lo + q * (hi - lo))[:, None] * (b - a) + np.array([0, 1., 0]) * up + dirs * rr[:, None]
    shell(greave, near, (.5, 1), (.25, .5), armor, t[1:-1])
    # sandals: a thin sole around the foot and bands over it
    foot = (part(f'foot_{n}', f'ball_{n}') > .5); q = P[foot & (P[:, 1] < .035)][:, [0, 2]]; q = q[np.lexsort(q.T[::-1])]
    cross2 = lambda a, b: a[0] * b[1] - a[1] * b[0]
    def chain(l):
        h = []
        for e in l:
            while len(h) > 1 and cross2(h[-1] - h[-2], e - h[-2]) <= 0: h.pop()
            h.append(e)
        return h[:-1]
    hull = np.array(chain(q) + chain(q[::-1])); hull = np.concatenate([hull, hull[:1]]); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(hull, axis=0), axis=1))])
    e = np.linspace(0, l[-1], 29); o = np.stack([np.interp(e, l, hull[:, 0]), np.interp(e, l, hull[:, 1])], -1); m = (hull[:-1].min(0) + hull[:-1].max(0)) / 2
    o = gauss(o[:-1], .8, 0, True); o = np.concatenate([o, o[:1]]); out = (o - m) / np.linalg.norm(o - m, axis=1, keepdims=True)
    rows = [(o + out * .001, 0.), (o + out * .006, .0015), (o + out * .006, .010), (o + out * .002, .0125), (m + (o - m) * [.12, .7], .0125)]
    p = np.array([np.stack([a[:, 0], 0 * a[:, 0] + h, a[:, 1]], -1) for a, h in rows]); uv = np.stack(np.broadcast_arrays(np.linspace(.13, .5, 29)[None], np.array([.13, .14, .165, .175, .185])[:, None]), -1)
    armor.add(p, quads(5, 29), uv, near(p.reshape(-1, 3), foot), out=p - [m[0], .006, m[1]])
    feet = surface(part(f'foot_{n}', f'ball_{n}', f'calf_{n}') > .5); F, B = J[f'foot_{n}'], J[f'ball_{n}']
    for z, tilt, yaw in ((B[2] + .012, 0, 0), (F[2] + .72 * (B[2] - F[2]), .35, .5), (F[2] + .72 * (B[2] - F[2]), .35, -.5), (F[2] + .35 * (B[2] - F[2]), .5, 0)):
        th = np.linspace(-1.75, 1.75, 15); cx = np.interp(z, [F[2], B[2]], [F[0], B[0]]); c = np.array([cx, .018, z])
        side = np.array([math.sin(yaw), math.sin(tilt), math.cos(tilt)]); side /= np.linalg.norm(side); x = np.array([1., 0, 0]) - side * side[0]; x /= np.linalg.norm(x); up = np.cross(side, x)
        dirs = np.sin(th)[:, None] * x + np.cos(th)[:, None] * up; r = reach(feet, c, dirs, .14); ok = ~np.isnan(r)
        if ok.sum() < 5: continue
        r = np.interp(np.arange(15), np.flatnonzero(ok), r[ok]); path = c + dirs * (gauss(r[:, None], .7, 0, False) + .0015); path[:, 1] = np.maximum(path[:, 1], .004)
        ring(path, dirs, side, .008, .0042, (.13, .5), (.195, .245), lambda p: near(p, foot), armor, False)

# ---------------------------------------------------------------- dress: two pleated panels, a short fall of cloth over them, folds over the shoulders
PLEATS = 15
fold = lambda s, back: .5 + .5 * np.cos(PLEATS * PI * s + 1.1 * np.sin(5 * s + 2 * back) + .7 * np.sin(13 * s + back))
leg = ARMS < .2; hipY = Y('thigh_l')


def panel(back, y0, y1, rows, cols, gap, swing, extra):
    s = np.linspace(-1, 1, cols); g = fold(s, back)
    for_y, p, uv, ww, sw = np.linspace(0, 1, rows) ** 1.15, [], [], [], []
    for t in for_y:
        th = (PI if back else 0) + s * (PI / 2 + .02 - gap * smooth(.12, 1, t)); y = y0 + t * (y1 - y0)
        base = np.maximum(girth(max(y, hipY - .10), th, leg), girth(waist - .03, th, leg)); base = np.maximum(base, girth(y, th, leg)) if y > .3 else base
        rr = base + extra + (.008 + .035 * t) * S + (.002 + .020 * t ** .8) * g; yy = y + t * (.018 * (1 - g) + .055 * np.abs(s) ** 5) * S
        q = np.stack([np.sin(th) * rr, yy, ZC + np.cos(th) * rr], -1); p.append(q)
        uv.append(np.stack([.25 + .24 * s + .5 * back, np.full(cols, .005 + (1 - t) * abs(y1 - y0) / .56)], -1))
        k = smooth(hipY + .05, hipY - .17, y) * (.80 if back else .92); left = smooth(-.075, .075, q[:, 0]); w = np.zeros((cols, len(BONES)))
        w[:, NO['thigh_l']], w[:, NO['thigh_r']] = k * left, k * (1 - left); sp = .6 * smooth(waist - .07, waist, y); w[:, NO['spine_01']] = (1 - k) * sp; w[:, NO['pelvis']] = (1 - k) * (1 - sp)
        ww.append(w); sw.append(np.full(cols, swing * t ** 1.4))
    dress.add(np.array(p), quads(rows, cols), np.array(uv), np.concatenate(ww), np.concatenate(sw), out=np.array(p) * [1, 0, 1] - [0, 0, ZC])


hem = Y('calf_l') + .045 * S
for back in (0, 1): panel(back, waist - .01, hem, 10, 61, .30, .85, 0); panel(back, waist - .006, hipY - .045 * S, 5, 61, .10, .3, .010)

chest = surface((ARMS < .9) & (part('head') < .25))
for s in (1, -1):
    x = np.linspace(-1, 1, 13); ph = np.radians(np.linspace(6, 174, 19)); g = .5 + .5 * np.cos(x * PI * 3.5 + .4)
    xx = s * (.098 + .034 * x[None] * (1 - .42 * np.sin(ph)[:, None] ** 2)) * S; c = np.stack([xx, 0 * xx + clav - .115 * S, 0 * xx + ZC], -1); d = np.stack([0 * ph, np.sin(ph), np.cos(ph)], -1)[:, None]
    r = reach(chest, c, d, .4); r = np.stack([np.interp(ph, ph[~np.isnan(q)], q[~np.isnan(q)]) for q in r.T], 1); r = np.minimum(r, np.median(r, 1, keepdims=True) + .012); r = gauss(gauss(r, .8, 0, False), 1.2, 1, False) + .004 + .0075 * g * (1 - .3 * np.sin(ph)[:, None])
    p = c + d * r[..., None]; uv = np.stack(np.broadcast_arrays(.25 + .115 * x[None] * s, np.linspace(.35, .95, 19)[:, None]), -1); dress.add(p, quads(19, 13), uv, near(p.reshape(-1, 3)), out=np.broadcast_to(d, p.shape))
    i = 7; boss(p[i, 6] + d[i, 0] * .002, d[i, 0], (1, 0, 0), .021 * S, .006, near, BOSS, armor)

# what one sees below it when she kicks, and what nobody sees at all
low = lambda q: hipY - .075 + 2.6 * np.maximum(np.abs(q[:, 0]) - .02, 0) ** 1.35
brief = (P[:, 1] < waist + .02) & (P[:, 1] > low(P)) & leg
key = {}; same = np.array([key.setdefault(tuple(np.round(p, 5)), i) for i, p in enumerate(P)])
N = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); [np.add.at(N, same[T[:, k]], f) for k in range(3)]; N = N[same]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
t = T[brief[T].all(1)]; used = np.unique(t); new = np.full(len(P), -1); new[used] = np.arange(len(used))
dress.add(P[used] + N[used] * .004, new[t], np.full((len(used), 2), .5) + [.49, .3], W[used], .0)

# ---------------------------------------------------------------- hair: waves that run from the brow to a knot at the back, as a sculptor would cut them
HEAD = NO['head']; brow = read(bpy.data.objects['m_brows'])[0][:, 1].mean()
ear = np.zeros(len(P), bool); on = W[:, HEAD] > .5
skull = P[on & (P[:, 1] > brow)]; crown, zf, zb, xw = skull[:, 1].max(), skull[:, 2].max(), skull[:, 2].min(), np.percentile(np.abs(P[on & (P[:, 1] > brow + .03)][:, 0]), 100)
MID = np.array([0, brow + .012, (zf + zb) / 2 - .008]); head = BVHTree.FromPolygons(P.tolist(), T[(W[T, HEAD] > .3).all(1)].tolist())


def inside(d):
    h = head.ray_cast(Vector(MID), Vector(d), .3)
    return np.array(h[0]) if h[0] is not None else None


def hairy(p):
    """is there hair at this place of the skull? (natural hairlines as in build_characters.py)"""
    u, s, x = (p[1] - brow) / (crown - brow), (p[2] - (zf + zb) / 2) / ((zf - zb) / 2), abs(p[0]) / xw
    edge = np.interp(u, [-.4, 0, .2, .35, .5, .62], [.02, .16, .40, .60, .86, 1.3]); lo = np.interp(s, [-1, -.7, -.42, -.28, .02, .1, .3], [-.62, -.62, -.42, .02, .06, .02, -.1])
    return s < edge and u > lo


back = np.array([0, .30, -.954]); right = np.array([1., 0, 0]); over = np.cross(back, right); over = over if over[1] > 0 else -over
LOCKS, HC = 24, 97; ph = np.linspace(0, TAU, HC); far = np.zeros(HC)              # 0 = over the crown to the brow
way = lambda a, q: math.cos(q) * back + math.sin(q) * (math.cos(a) * over + math.sin(a) * right)
for i, a in enumerate(ph):
    q = 26
    while q < 150:
        p = inside(way(a, math.radians(q)))
        if p is None or not hairy(p): break
        q += 1.5
    far[i] = math.radians(q)
far = gauss(far[:-1], 1.6, 0, True); far = np.concatenate([far, far[:1]])
rows = np.concatenate([np.linspace(.10, .82, 13), [.89, .94, .975, 1.0, 1.012]]); body = np.concatenate([np.ones(13), [.95, .80, .52, .1, -.25]])
pos, uv = [], []
for t, thick in zip(rows, body):
    line = []
    for i, a in enumerate(ph):
        q = far[i] * t; lock = LOCKS / 2 * a + 1.5 * math.sin(6.5 * q * 1.25 + .9 * math.sin(3 * a)) + .8 * math.sin(3.1 * q + 2 * a)
        cut = abs(math.sin(lock)) ** .7; rim = 1 + .035 * (cut - .5) * (t > .9); d = way(a, q * rim); p = inside(d)
        if p is None: p = MID + d * .1
        part_line = math.exp(-(math.sin(a / 2) / .06) ** 2) * smooth(.35, .75, t)
        line.append(p + d * (thick * (.008 + .010 * cut + .004 * math.sin(lock * .5 + 1)) * (1 - .55 * part_line) - (.004 if t > 1 else 0)) * S)
        uv.append((a / TAU * 5, q * .75))
    pos.append(line)
pos = np.array(pos); pos[:, -1] = pos[:, 0]
hair = Pile(); hair.add(pos, quads(len(rows), HC), uv, bone(pos.shape[0] * HC, 'head'), out=pos - MID)
hairs = BVHTree.FromPolygons(pos.reshape(-1, 3).tolist(), quads(len(rows), HC).tolist())
# the knot: a ring of three twisted strands with a ball in it
c = np.array(inside(back)) + back * .022 * S; a, b = np.meshgrid(np.linspace(0, TAU, 37), np.linspace(0, TAU, 12)); rib = np.abs(np.cos(1.5 * b + 4 * a)) ** .6
rr = (.0165 + .006 * rib) * S; ringr = .027 * S; o = np.cos(a)[..., None] * right + np.sin(a)[..., None] * over
p = c + o * (ringr + np.cos(b) * rr)[..., None] + back * (np.sin(b) * rr * 1.1)[..., None]; hair.add(p, quads(12, 37), np.stack([b / TAU * 1.5 + a / TAU * 2, a / TAU * 2.2], -1), bone(p.size // 3, 'head'), out=p - c - o * ringr)
a, b = np.meshgrid(np.linspace(0, TAU, 17), np.linspace(.02, PI / 2, 6)); o = np.cos(a)[..., None] * right + np.sin(a)[..., None] * over
p = c + (o * np.sin(b)[..., None] + back * np.cos(b)[..., None]) * .026 * S * (1 + .08 * np.cos(5 * a + 6 * b))[..., None]; hair.add(p, quads(6, 17), np.stack([a / TAU * 2, b], -1), bone(p.size // 3, 'head'), out=p - c)

# laurel: two twigs from the knot to the brow
LEAF = (.125, .0, .25, .125)
def leaves(c, along, out, l, w, pile, weights, cell=LEAF, lift=.35):
    n = np.cross(along, out); n /= np.linalg.norm(n); t = np.linspace(0, 1, 5); wide = np.array([.12, .8, 1, .62, .03]) * w / 2; p, uv = [], []
    for k, x in enumerate(t):
        m = c + along * l * x + out * (lift * l * x * (1 - .45 * x)); p += [m - n * wide[k] + out * wide[k] * .35, m, m + n * wide[k] + out * wide[k] * .35]; uv += [(cell[0] + (cell[2] - cell[0]) * (.03 + .94 * x), cell[1] + (cell[3] - cell[1]) * v) for v in (.03, .5, .97)]
    pile.add(p, quads(5, 3), uv, weights(np.array(p)), out=np.broadcast_to(out, (15, 3)))


headbone = lambda p: bone(len(p), 'head')
for s in (1, -1):
    way2 = []
    for a in np.linspace(math.radians(172), math.radians(7), 40):
        e = math.radians(np.interp(math.degrees(a), [0, 40, 90, 140, 180], [37, 34, 30, 19, 12])); d = np.array([s * math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)]); h = [t.ray_cast(Vector(MID + d * .3), Vector(-d), .3)[3] for t in (hairs, head)]
        way2.append((MID + d * (.3 - min(x for x in h if x is not None) + .002), d))
    q = np.array([w[0] for w in way2]); o = np.array([w[1] for w in way2]); q = gauss(q, 1.5, 0, False)
    ring(q[::2], o[::2], np.array([0, 1., 0]), .0022, .003, (.13, .5), (.205, .225), headbone, armor, False)
    for i in range(1, 39, 2):
        g = q[min(i + 1, 39)] - q[i - 1]; g /= np.linalg.norm(g); side = np.cross(o[i], g); big = .8 + .35 * math.sin(PI * i / 40)
        for k, (turn, l) in enumerate(((.62, 1), (-.62, 1), (.0, .85))):
            if k == 2 and i % 4 == 1: continue
            v = g * math.cos(turn) + side * math.sin(turn); leaves(q[i] + o[i] * (.001 + .002 * (k == 2)), v, o[i], .037 * S * l * big, .0135 * S * big, armor, headbone, lift=.30 if k < 2 else .5)

# ---------------------------------------------------------------- wings, folded: the arm goes up to the wrist, everything else hangs from it
def bez(p, t): t = np.asarray(t, float)[..., None]; return p[0] * (1 - t) ** 2 + 2 * p[1] * t * (1 - t) + p[2] * t * t


def sheet(x, y):
    """depth of the closed wing: it stands off the back so that arms and dress swing in front of it"""
    return -(.235 + .15 * smooth(1.6, .95, y / S)) * S + .15 * (x / (.6 * S)) ** 2 * S


CELL = {'first': (.008, .245, 0, 1), 'second': (.255, .495, 0, 1), 'cover': (.505, .745, .5, 1), 'small': (.505, .745, 0, .5)}
arm_line = np.array([(.05, 1.335), (.105, 1.42), (.20, 1.535), (.30, 1.665), (.385, 1.80), (.455, 1.895), (.525, 1.93), (.583, 1.875), (.612, 1.76), (.618, 1.62)]) * S
l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(arm_line, axis=0), axis=1))]); l /= l[-1]
edge = lambda e: np.stack([np.interp(e, l, arm_line[:, 0]), np.interp(e, l, arm_line[:, 1])], -1)
WRIST = .62; rootz = -reach(TORSO, np.array([.05 * S, 1.335 * S, 0]), np.array([0, 0, -1.])) + .012


def spot(x, y, out):
    z = sheet(x, y); k = smooth(.17 * S, .04 * S, x) * smooth(1.05 * S, 1.30 * S, y)
    return np.stack([x, y, z * (1 - k) + (rootz - .02) * k - out], -1)


def feather(root, ctrl, tip, w, cell, stack, roll, n, e, s, cam=.16, face=1):
    """a strip of three points across; `stack` = how far it lies outside, `e` = where on the arm it grows"""
    t = np.linspace(0, 1, n); c = bez(np.array([root, ctrl, tip]), t); g = np.gradient(c, axis=0); g /= np.linalg.norm(g, axis=1, keepdims=True); side = np.stack([-g[:, 1], g[:, 0]], -1)
    side = side * np.sign((side @ [1, 0]).sum() or 1); p, uv = [], []; a, b, c0, d = CELL[cell]; wide = w / 2 * np.minimum(1, .45 + 2.2 * t)
    for k, q in ((-1, 0), (0, 1), (1, 0)):
        xy = c + side * (k * wide)[:, None]; out = stack + roll * k + cam * w * q * face + .010 * t ** 2 * face
        p.append(spot(xy[:, 0], xy[:, 1], out)); uv.append(np.stack([np.full(n, a + (b - a) * (k + 1) / 2), c0 + (d - c0) * (.004 + .992 * t)], -1))
    p, uv = np.stack(p, 1), np.stack(uv, 1); slide = (own.random() - .5) * .7 * t * (1 - t); uv[..., 1] = c0 + (d - c0) * (.004 + .992 * (t + slide))[:, None]; TONE.append(np.full(n * 3, .84 + .2 * own.random())); p[..., 0] = np.maximum(p[..., 0], .006) * s; tipw = float(smooth(WRIST - .16, WRIST + .10, e)); wt = np.zeros((n * 3, len(NAMES)))
    m = 'l' if s > 0 else 'r'; wt[:, NAMES.index(f'x_wing_{m}')] = 1 - tipw; wt[:, NAMES.index(f'x_wingtip_{m}')] = tipw
    wings.add(p, quads(n, 3, (s < 0) != (face < 0)), uv, wt, .021)
    return c, side * wide[:, None]


OUTER, TONE = {}, []
for s in (1, -1):
    jit, own = np.random.default_rng(7), np.random.default_rng(11)          # both wings alike
    for i in range(10):                                                     # primaries
        k = i / 9; root = edge(WRIST + .02 + .36 * k) + np.array([-.015, -.01]) * S; tip = np.array([.165 + .30 * k ** 1.1, .565 + .02 * math.sin(3 * k) + .24 * k ** 2.2]) * S
        ctrl = np.array([.36 + .27 * k, 1.20 + .10 * k]) * S; OUTER[s] = feather(root, ctrl, tip, .088 * S, 'first', .004 + .0024 * i, -.005, 11, .98, s, .09)
    for i in range(11):                                                     # secondaries
        k = i / 10; root = edge(.16 + .46 * k) + np.array([0, -.012]) * S; tip = np.array([.035 + .17 * k, .86 - .21 * k ** .8]) * S
        ctrl = np.array([.09 + .29 * k, 1.17 + .05 * k]) * S; feather(root, ctrl, tip, .083 * S, 'second', .005 + .0018 * i, -.005, 9, .16 + .46 * k, s, .09)
    for face, base in ((1, .028), (-1, -.003)):                              # coverts, outside and inside
        for num, lo, hi, long, wide, cell, off, n in ((13, .15, .97, .40, .080, 'cover', 0, 6), (15, .12, .98, .27, .066, 'cover', .006, 5), (17, .10, .99, .165, .052, 'small', .012, 4), (19, .07, 1., .095, .043, 'small', .018, 3)):
            if face < 0 and num in (15, 19): continue
            for i in range(num):
                e = lo + (hi - lo) * i / (num - 1); root = edge(e) + np.array([.004, (.006 if num > 15 else -.006) if face > 0 else -.016]) * S; turn = np.interp(e, [0, .5, .75, 1], [.12, .16, .02, -.20]) + jit.normal(0, .025); L = long * S * np.interp(e, [0, .3, .7, 1], [.72, 1, 1.04, .9]) * (1 + jit.normal(0, .03))
                v = np.array([-math.sin(turn), -math.cos(turn)]); tip = root + v * L; ctrl = (root + tip) / 2 + np.array([.035, 0]) * L
                feather(root, ctrl, tip, wide * S, cell, (base + off * face) * S + .0012 * (i % 2) * face, -.003 * face, n, e, s, .12, face)
    # the arm itself and the line of light along the outer edge
    e = np.linspace(0, 1, 22); xy = edge(e); c = spot(xy[:, 0], xy[:, 1], .012 * S); c[..., 2] = gauss(c[:, 2:3], 1.2, 0, False)[:, 0]; g = np.gradient(c, axis=0); g /= np.linalg.norm(g, axis=1, keepdims=True)
    x = np.cross(g, [0, 0, -1.]); x /= np.linalg.norm(x, axis=1, keepdims=True); y = np.cross(g, x); a = np.linspace(0, TAU, 10); rad = np.interp(e, [0, .1, .3, .6, .75, 1], [.030, .040, .032, .030, .024, .008]) * S
    p = c[:, None] + (np.cos(a)[None, :, None] * x[:, None] + np.sin(a)[None, :, None] * y[:, None]) * rad[:, None, None]; tipw = np.repeat(smooth(WRIST - .10, WRIST + .08, e), 10)
    def wing(tipw, s=s):
        w = np.zeros((len(tipw), len(NAMES))); m = 'l' if s > 0 else 'r'; w[:, NAMES.index(f'x_wing_{m}')] = 1 - tipw; w[:, NAMES.index(f'x_wingtip_{m}')] = tipw; return w
    f = quads(22, 10); q = p.reshape(-1, 3); away = np.cross(q[f[5][1]] - q[f[5][0]], q[f[5][3]] - q[f[5][0]]) @ (q[f[5][0]] - c[0]) > 0
    uv = np.stack(np.broadcast_arrays(np.linspace(.755, .945, 10)[None], np.linspace(.99, .01, 22)[:, None]), -1); wings.add(q * [s, 1, 1], f if away == (s > 0) else f[:, ::-1], uv, wing(tipw), .021); TONE.append(np.full(len(q), .95))
    out = np.stack([g[:, 1], -g[:, 0], 0 * e], -1); out *= np.sign((out * (c - c.mean(0))).sum(1, keepdims=True)); out = gauss(out, 1, 0, False); line = c + out * (rad * .9 + .003)[:, None] + [0, 0, -.004]
    oc, os_ = OUTER[s]; low_ = oc[4:-1] + os_[4:-1] * .80; low_ = spot(low_[:, 0], low_[:, 1], .024); line = np.concatenate([line[3:20], low_]); m = len(line)
    for _ in range(2): line[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
    g = np.gradient(line, axis=0); g /= np.linalg.norm(g, axis=1, keepdims=True); x = np.cross(g, [0, 0, 1.]); x /= np.linalg.norm(x, axis=1, keepdims=True); y = np.cross(g, x); rad = .0062 * S * np.sin(PI * np.linspace(.06, .97, m)) ** .5
    a = np.linspace(0, TAU, 5); p = (line[:, None] + (np.cos(a)[None, :, None] * x[:, None] + np.sin(a)[None, :, None] * y[:, None]) * rad[:, None, None]).reshape(-1, 3); f = quads(m, 5)
    away = np.cross(p[f[8][1]] - p[f[8][0]], p[f[8][3]] - p[f[8][0]]) @ (p[f[8][0]] - line[2]) > 0; ee = np.repeat(np.concatenate([e[3:20], np.ones(len(low_))]), 5)
    uv = np.stack(np.broadcast_arrays(np.full(5, .9727)[None], np.linspace(.02, .98, m)[:, None]), -1); wings.add(p * [s, 1, 1], f if away == (s > 0) else f[:, ::-1], uv, wing(smooth(WRIST - .10, WRIST + .08, ee)), .021); TONE.append(np.ones(len(p)))

# ---------------------------------------------------------------- pictures
def gild(h, ground, high, wear=1., n=1024, seed=0, m=None):
    """gold that has stood in the open for 150 years: bright where it is touched, brown and green where the rain stays"""
    m = m or h.shape[0]; n = h.shape[1]; hollow = np.clip((blur(h, 5) - h) * .30, 0, 1); up = smooth(.15, 2.2, h); spots, fine, lines = noise(n, 1.5, m), noise(n, .6, m), blur(scratches(n, int(n * m / 1900), m), .55)
    rust = np.clip(smooth(.50, .74, spots) * .38 * wear + hollow * 1.1, 0, 1)
    c = mix(ground, high, up) * (.90 + .16 * fine[..., None]); c = mix(c, mix(PATINA, GREEN, smooth(.4, .6, noise(n, 1.2, m))), rust); c = mix(c, PALE, np.clip(lines * 1.2, 0, .5))
    rough = np.clip(.37 - .14 * up + .22 * rust + .16 * (fine - .5) - lines * .18, .2, .7); metal = np.clip(.95 - .5 * rust, 0, 1)                 # a little less than metal: in the dark it would mirror nothing but the dark
    return c, rough, metal, h + lines * -.35 + (fine - .5) * .5


# armour
n = 1024; h = np.zeros((n, n)); e = np.zeros((n, n))
Yg, Xg = np.mgrid[0:n, 0:n].astype(float)
def beads(y, pitch, r, x0=0, x1=n):
    for x in np.arange(x0 + pitch / 2, x1, pitch): stroke(h, [(x, y), (x + .01, y)], r, r * .9)
def line(y, w, z, x0=0, x1=n): stroke(h, [(x0, y), (x1, y)], w, z, True)
sx, sy = 28., 20.; row = np.floor(Yg / sy); cx = (Xg + (row % 2) * sx / 2) % sx - sx / 2; yy = Yg - row * sy        # feathers of metal over the breast and the back
scale = np.zeros((n, n))
for k in (0, 1):
    u, v = (Xg + ((row + k) % 2) * sx / 2) % sx - sx / 2, yy + (1 - k) * sy * 0 + k * sy; d = np.hypot(u / (sx * .52), (v - sy * .95) / (sy * 1.05)); s_ = np.where(d < 1, 1.2 + 2.6 * d ** 2 - 1.0 * k * 0 - .10 * np.abs(u) * (np.abs(u) < 1.2) , 0); scale = np.where((d < 1) & (scale == 0), s_, scale)
upper = 742 + 26 * np.cos((Xg - 512) / 1024 * TAU * 1) ; bodyzone = (Yg > 545) & (Yg < 990)
h += np.where(bodyzone & (Yg > upper + 14), scale, 0)
def both(f):
    for s in (1, -1): f(lambda p, s=s: np.stack([512 + s * np.asarray(p)[..., 0], np.asarray(p)[..., 1]], -1), s)
curve = lambda pts: bez(np.array(pts, float), np.linspace(0, 1, 24))
sun = (512, 690)
for i in range(24):
    w = i * TAU / 24; a, b = 34, (84 if i % 2 == 0 else 60); stroke(h, [(sun[0] + np.cos(w) * a, sun[1] + np.sin(w) * a), (sun[0] + np.cos(w) * b, sun[1] + np.sin(w) * b)], np.array([4.6, .6]), 4)
stroke(h, [(sun[0], sun[1]), (sun[0] + .1, sun[1])], 25, 7)
def scrolls(q, s):
    for pts, r, turns, st, hand in (([(8, 560), (60, 580), (92, 622)], 27, 1.35, -.6, 1), ([(20, 600), (120, 560), (176, 640)], 36, 1.5, -.5, 1), ([(120, 575), (210, 560), (262, 650)], 32, 1.4, -.4, 1), ([(230, 575), (330, 560), (372, 650)], 34, 1.4, -.4, 1), ([(350, 575), (430, 560), (462, 640)], 28, 1.3, -.4, 1)):
        c = curve(pts); stroke(h, q(c), np.linspace(3, 4.4, 24), 4.5); end = c[-1]; sp = spiral(end[0] - r * math.cos(st), end[1] - r * math.sin(st), r, turns, st, hand); stroke(h, q(sp), np.linspace(4.4, 2.6, 40), 4.8); stroke(h, q(sp[-1:].repeat(2, 0) + [[0, 0], [.1, 0]]), 6.5, 5.5)
        for k in (5, 10, 15, 20):
            g = c[k] - c[k - 1]; w = math.atan2(g[1], g[0])
            for side in (.8, -.8): v = w + side; p = q(c[k]); v = v if s > 0 else PI - v; leaf(h, p[0], p[1], v, 20, 4.6, 3.8)
both(scrolls)
for y in (524, 1009): beads(y, 16, 5.6)
for y in (538, 994): line(y, 2.4, 3.4)
seam = lambda q, s: [stroke(e, q(np.array(c)), 1.7, 1) for c in (np.concatenate([[(0, 784)], curve([(14, 772), (86, 716), (150, 772)]), curve([(150, 772), (188, 806), (196, 984)])]), curve([(196, 850), (330, 730), (512, 760)]), [(0, 784), (0, 984)])]
both(seam)
# bracers and greaves
for x0 in (0, 512):
    for y in (262, 505): beads(y, 16, 5, x0, x0 + 512)
    for y in (276, 491): line(y, 2.2, 3.2, x0, x0 + 512)
for cx_ in (128, 384):
    stroke(h, [(cx_, 284), (cx_, 484)], 2.4, 3.6)
    for y in range(290, 470, 20):
        for w in (.75, PI - .75): leaf(h, cx_, y, w, 40, 8.5, 5)
for cx_ in (0, 256, 512):
    for y, r_, hd in ((330, 30, 1), (384, 24, -1), (438, 30, 1)): stroke(h, spiral(cx_, y, r_, 1.8, 0, hd), 3.2, 4)
for x in (192, 320): stroke(e, [(x, 290), (x, 478)], 1.5, 1)
stroke(h, [(768, 282), (768, 486)], np.array([7, 9]), 8)
for s in (1, -1):
    for y, r_ in ((318, 26), (376, 30), (438, 32)): stroke(h, spiral(768 + s * 58, y, r_, 1.7, PI / 2 if s > 0 else PI / 2, s), 3.4, 4.4); leaf(h, 768 + s * 22, y - 8, PI / 2 - s * .5, 34, 7, 4.6)
    for x in range(120, 256, 34):
        for y in range(296, 480, 30): leaf(h, 768 + s * x, y, PI / 2 - s * .25, 26, 6.5, 3.6)
    stroke(e, [(768 + s * 100, 288), (768 + s * 100, 480)], 1.5, 1)
# clasp, leaf, bands
for i in range(12): leaf(h, 64 + 20 * math.cos(i * TAU / 12), 64 + 20 * math.sin(i * TAU / 12), i * TAU / 12, 32, 6.5, 6)
stroke(h, [(64, 64), (64.1, 64)], 15, 9); a = np.linspace(0, TAU, 60); stroke(h, np.stack([64 + 58 * np.cos(a), 64 + 58 * np.sin(a)], -1), 4, 5)
stroke(h, [(132, 64), (250, 64)], np.array([3.4, 1.2]), 4)
for x in range(146, 236, 14):
    for s in (1, -1): stroke(h, [(x, 64), (x + 20, 64 + s * 46)], np.array([1.8, .5]), 1.6)
for y in (198, 252): line(y, 2.4, 3.2)
for x in range(-20, n + 30, 44): stroke(h, spiral(x, 224, 19, 1.6, PI, 1), np.linspace(3.6, 2.2, 40), 4.2); stroke(h, curve([(x - 19, 224), (x - 34, 206), (x - 46, 206)]), 3, 3.6)
c, rough, metal, hh = gild(h, (.70, .46, .16), (1., .84, .48))
sole = (Yg > 128) & (Yg < 192) & (Xg > 128) & (Xg < 516); c[sole] = np.array([.42, .24, .11]) * (.8 + .4 * noise(n, .8)[sole][:, None]); rough[sole], metal[sole] = .55, .25
green = ((Yg < 128) & (Xg > 128) & (Xg < 256)) * smooth(52, 18, np.abs(Yg - 64)) * .62; c = mix(c, (.50, .62, .28), green * (1 - .6 * smooth(1, 3, h)))
hot = np.clip(blur(e, 1.0), 0, 1); halo = np.clip(blur(e, 3.2) * 1.5, 0, 1); glow = np.array([1., .86, .66]) * (hot ** 1.5)[..., None] + np.array([1., .10, .48]) * (halo * .55)[..., None]
hh -= hot * 4; c = mix(c, (.95, .70, .62), hot)
M = {'armor': material('armor', np.clip(c, 0, 1), relief(hh, .62), rough, metal, np.clip(np.maximum(glow, c * .11), 0, 1), 4.)}

# cloth of gold
c = np.zeros((n, n, 3)); s = (np.linspace(0, 1, n // 2) - .5) / .48; v = np.linspace(0, 1, n)[:, None]
g = np.concatenate([fold(s, 0), fold(s, 1)])[None]; thread = blur(noise(n, .2), .8); a = noise(n, .5); a = np.fft.ifft2(np.fft.fft2(a) * np.exp(-(np.fft.fftfreq(n)[:, None] * 260) ** 2)).real; a = np.clip(.5 + (a - a.mean()) / (a.std() * 5), 0, 1)
deep = smooth(.55, .02, g) * smooth(1.02, .55, v) * .85 + .18 * smooth(.6, .3, a); band = smooth(.128, .122, v) * smooth(.012, .018, v) * np.ones((1, n))
h = np.zeros((n, n)); [stroke(h, [(0, y), (n, y)], 3, 3.4, True) for y in (14, 24, 112, 122)]
for x in range(-20, n + 40, 52): stroke(h, spiral(x, 68, 27, 1.7, PI, 1), np.linspace(4.6, 2.8, 40), 4); stroke(h, curve([(x - 27, 68), (x - 40, 40), (x - 54, 42)]), 3.4, 3.6); leaf(h, x - 22, 92, .9, 20, 4, 3.4)
c = mix(np.array((1., .84, .52)) * np.ones((n, n, 1)), (.48, .36, .14), deep); c = mix(c, np.array((.10, .34, .27)) * np.ones((n, n, 1)), band * .92); up = smooth(.3, 2, h); c = mix(c, PALE, up) * (.92 + .12 * thread[..., None])
rough = np.clip(.40 + .16 * deep + .12 * (thread - .5) - .14 * up + .1 * band * (1 - up), .22, .7); metal = np.clip(.70 - .30 * deep - .35 * band * (1 - up), 0, 1)
M['dress'] = material('dress', np.clip(c, 0, 1), relief(h + a * 9 + thread * .8, .5), rough, metal, (1., .66, .26), .028)

# hair: strands along v
n = 512; a = noise(n, .3); a = np.fft.ifft2(np.fft.fft2(a) * np.exp(-(np.fft.fftfreq(n)[:, None] * 190) ** 2)).real; a = (a - a.min()) / np.ptp(a); b = noise(n, 1.1); b = np.fft.ifft2(np.fft.fft2(b) * np.exp(-(np.fft.fftfreq(n)[:, None] * 120) ** 2)).real; b = (b - b.min()) / np.ptp(b); h = .6 * a + .4 * b; h = np.clip((h - h.mean()) / (h.std() * 4) + .5, 0, 1)
M['hair'] = material('hair', np.clip(mix(np.array((.50, .31, .10)) * np.ones((n, n, 1)), (1., .76, .36), smooth(.18, .72, h)), 0, 1), relief(h * 7, .8), np.clip(.46 - .2 * h, .24, .6), .93 * np.ones((n, n)), (1., .50, .10), .03)

# feathers
n = 1024; c, al, h, em, mr = np.zeros((n, n, 3)), np.zeros((n, n)), np.zeros((n, n)), np.zeros((n, n, 3)), np.full((n, n), .45)
def plume(x0, x1, y0, y1, quill, blunt, col, tips, splits, light):
    W_, H_ = x1 - x0, y1 - y0; t, s = (np.arange(H_)[:, None] + .5) / H_, ((np.arange(W_)[None] + .5) / W_ * 2 - 1); d = s - quill * (1 - .75 * t)
    prof = np.minimum(1, .30 + 1.6 * t ** .8) * np.sqrt(np.clip(1 - np.clip((t - blunt) / (1 - blunt), 0, 1) ** 2.2, 0, 1)); lim = np.where(d > 0, .97 - quill * (1 - .75 * t), .97 + quill * (1 - .75 * t)) * prof; k = np.abs(d) / np.maximum(lim, 1e-3)
    run = t * H_ - np.abs(d) * W_ / 2 * 1.15; lane = np.interp(run % 997, np.arange(997), rng.random(997)); slow = np.interp((run / 9) % 211, np.arange(211), gauss(rng.standard_normal(211), 1.2, 0, True)); slow = slow / slow.std()
    vane = smooth(1.02, .985, k); cut = np.zeros((H_, W_))
    for _ in range(splits):
        r0, side, dep, wd = rng.uniform(.25, .93) * H_, rng.choice([-1, 1]), rng.uniform(.6, .9), rng.uniform(2, 5); cut = np.maximum(cut, (np.sign(d) == side) * (np.abs(run - r0 + 60 * (1 - k)) < wd * smooth(dep, 1.05, k)))
    q = np.abs(d) * W_ / 2; shaft = np.clip(1 - q / (4.6 - 3.4 * t), 0, 1); A = np.maximum(vane * (1 - cut), (shaft > 0) * (t < .985))
    H = 1.5 * np.sin(run * .85) + 1.2 * slow + 1.1 * lane + 7 * (1 - k ** 2) + 5 * np.sqrt(shaft)
    m = np.clip(t + .10 * slow * .3, 0, 1); C = mix(np.array(col[0]) * np.ones((H_, W_, 1)), col[1], smooth(.25, .62, m)); C = mix(C, tips, smooth(.80, .97, m + .05 * k)); C = C * (.80 + .16 * lane + .10 * np.sin(run * .85) * .5 + .05 * slow)[..., None]; C = mix(C, np.array(col[0]) * .55, smooth(.80, 1.0, k) * .55); C = mix(C, (1., .93, .74), np.sqrt(shaft) * .8)
    z = (slice(y0, y1), slice(x0, x1)); c[z], al[z], h[z] = C, A, H; mr[z] = np.clip(.42 + .14 * (lane - .5) - .10 * np.sqrt(shaft), .25, .7)
    if light: g = np.clip(1.2 - np.abs(np.abs(d) - lim * .88) * W_ / 2 / 6, 0, 1) * (d < 0) * smooth(.30, .55, t) * smooth(.97, .90, t); em[z] = mix(np.array((1., .84, .62)) * np.ones((H_, W_, 1)), (1., .10, .50), smooth(.92, .62, t) * np.ones((1, W_))) * g[..., None] * light
plume(0, 256, 0, 1024, .30, .84, ((.80, .52, .17), (1., .82, .46)), (1., .94, .78), 9, .72)
plume(256, 512, 0, 1024, .12, .86, ((.78, .49, .15), (1., .77, .36)), (1., .91, .70), 6, .0)
plume(512, 768, 512, 1024, .06, .74, ((.70, .42, .11), (1., .70, .26)), (1., .88, .58), 4, .0)
plume(512, 768, 0, 512, .0, .62, ((.66, .38, .09), (.98, .64, .21)), (1., .85, .50), 2, .0)
z = (slice(0, 1024), slice(768, 976)); sx, sy = 34., 26.; yy, xx = np.mgrid[0:1024, 0:208].astype(float); sc = np.zeros((1024, 208)); row = np.floor(yy / sy)
for k in (0, 1): u, w = (xx + ((row + k) % 2) * sx / 2) % sx - sx / 2, yy - row * sy + k * sy; d = np.hypot(u / (sx * .55), (w - sy * 1.0) / (sy * 1.1)); sc = np.where((d < 1) & (sc == 0), 1 + 4 * d ** 2, sc)
h[z] = sc; al[z] = 1; c[z] = mix(np.array((.72, .46, .14)) * np.ones((1024, 208, 1)), (1., .76, .34), smooth(1, 5, sc)); al[:, 972:] = 1
z = (slice(0, 1024), slice(984, 1008)); em[z] = mix(np.array((1., .84, .64)) * np.ones((1024, 24, 1)), (1., .10, .48), smooth(.10, .55, np.linspace(0, 1, 1024))[:, None] * np.ones((1, 24))); c[z] = (.9, .6, .6)
# colour runs on under the cut edges, so that no dark seam appears in the distance
f = blur(al, 6) + 1e-3; c = mix(np.stack([blur(c[..., i] * al, 6) / f for i in range(3)], -1), c, al)
M['x_wings'] = material('x_wings', np.clip(np.concatenate([c, al[..., None]], -1), 0, 1), relief(h, .42), mr, np.full((n, n), .42), np.clip(np.maximum(em, c * .13), 0, 1), 4., 'MASK')

# skin: gilded; the photograph only lends its pores, lips and nails
im = bpy.data.images.load(str(WORK / 'tex/skin.jpg')); a = np.zeros(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4)[..., :3].astype(float); a = a.reshape(1024, 2, 1024, 2, 3).mean((1, 3)); n = 1024
lum = a @ [.35, .5, .15]; fine = np.clip((lum - blur(lum, 3)) * 6, -1, 1); mid = np.clip((lum - blur(lum, 26)) * 2.6, -1, 1)
c, rough, metal, hh = gild(np.full((n, n), 1.5), GOLD, (1., .77, .37), .75)
c = mix(c, (.52, .36, .14), np.clip(-mid * .9 - fine * .35, 0, .75)); c = mix(c, PALE, np.clip(mid, 0, .35)); rough = np.clip(rough + .02 - .12 * mid, .24, .62)
M['skin'] = material('skin', np.clip(c, 0, 1), relief((hh - 1.5) * .45 + fine * 1.1, .5), rough, metal, (1., .56, .13), .028)

# eyes: no pupil of flesh, but light behind amber
n = 512; Yg, Xg = np.mgrid[0:n, 0:n] / n; d = np.minimum(np.hypot(Xg - .706, Yg - .702), np.hypot(Xg - .291, Yg - .290)) / .115; w = np.arctan2(Yg - np.where(Xg + Yg > 1, .702, .290), Xg - np.where(Xg + Yg > 1, .706, .291)); ray = np.interp((w / TAU * 180) % 90, np.arange(91), np.append(rng.random(90), .5))
iris = smooth(1.03, .97, d); ringd = np.exp(-((d - 1.0) / .10) ** 2); pupil = smooth(.36, .28, d)
c = mix(np.array((1., .86, .62)) * np.ones((n, n, 1)), (.45, .27, .08), np.clip(ringd * .95, 0, 1)); em = mix(np.array((.27, .20, .12)) * np.ones((n, n, 1)), np.array((.62, .27, .05)) * (.45 + .55 * ray)[..., None], iris); em = mix(em, (.05, .02, .0), np.clip(ringd * 1.2, 0, 1)); em = mix(em, (1., .95, .84), pupil)
M['eyes'] = material('eyes', np.clip(c, 0, 1), None, .3, .5, np.clip(em, 0, 1), 1.9)
for name in ('brows', 'lashes'):
    im = bpy.data.images.load(str(WORK / f'tex/{name}.webp')); a = np.zeros(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4); a[..., :3] = (.40, .25, .08) if name == 'brows' else (.24, .15, .05); M[name] = material(name, a[::2, ::2] if len(a) > 600 else a, None, .42, .85, alpha='BLEND')
M['teeth'] = material('teeth', (.98, .88, .66), None, .3, .5)
print('pictures drawn')

# ---------------------------------------------------------------- putting her together
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT'); ref = arm.data.edit_bones['spine_03'].matrix.to_3x3()
def new_bone(name, parent, at):
    b = arm.data.edit_bones.new(name); b.head = (0, 0, 0); b.tail = (0, 0, .12); m = ref.to_4x4(); m.translation = Vector((at[0], -at[2], at[1])); b.matrix = m; b.parent = arm.data.edit_bones[parent]
root, tip = spot(*(np.array([v]) for v in arm_line[0]), 0)[0], spot(*(np.array([v]) for v in edge(WRIST)), 0)[0]
for s, m in ((1, 'l'), (-1, 'r')): new_bone(f'x_wing_{m}', 'spine_03', root * [s, 1, 1]); new_bone(f'x_wingtip_{m}', f'x_wing_{m}', tip * [s, 1, 1])
bpy.ops.object.mode_set(mode='OBJECT')
for s, m in ((1, 'l'), (-1, 'r')): arm.pose.bones[f'x_wing_{m}']['swing'] = [.9, 2.2 * s, .7 * s, 4.4, .0]; arm.pose.bones[f'x_wingtip_{m}']['swing'] = [1.2, 1.6 * s, 0., 4.4, .82]

made = [armor.make('m_armor', M['armor']), dress.make('m_dress', M['dress'], True), hair.make('m_hair', M['hair']), wings.make('m_x_wings', M['x_wings'], True)]
for name in ('skin', 'eyes', 'brows', 'lashes', 'teeth'):
    me = bpy.data.objects[f'm_{name}'].data; me.materials.clear(); me.materials.append(M[name])

import bmesh
def drop(o, doomed):
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[f for f in b.faces if doomed(f)], context='FACES'); b.to_mesh(o.data); b.free()
ang = np.arctan2(P[:, 0], P[:, 2] - ZC); lo_, hi_ = np.interp(ang, TH, bot), np.interp(ang, TH, top); plated = not_arm & (P[:, 1] > lo_ - .03) & (P[:, 1] < hi_ - .028 * S) & (part('neck', 'head') < .2)
v = P - MID; v /= np.linalg.norm(v, axis=1, keepdims=True); q = np.arccos(np.clip(v @ back, -1, 1)); a = np.arctan2(v @ right, v @ over) % TAU; scalp = on & (P[:, 1] > brow - .12) & (q < np.interp(a, ph, far) * .88)
def along(a, b): a, b = J[a], J[b]; return (P - a) @ (b - a) / ((b - a) @ (b - a))
for m in 'lr': plated |= ((ARMS > .5) & (P[:, 0] * (1 if m == 'l' else -1) > 0) & (along(f'lowerarm_{m}', f'hand_{m}') > .40) & (along(f'lowerarm_{m}', f'hand_{m}') < .88)) | ((part(f'calf_{m}', f'foot_{m}') > .5) & (along(f'calf_{m}', f'foot_{m}') > .20) & (along(f'calf_{m}', f'foot_{m}') < .85))
gone = plated | scalp | (brief & (P[:, 1] > low(P) + .02)); drop(skin, lambda f: all(gone[v.index] for v in f.verts))
# hands, feet and legs have more corners than anybody sees; the head keeps all of its own, and its faces
for g in [g for g in skin.vertex_groups if g.name not in NO]: skin.vertex_groups.remove(g)
bpy.ops.object.select_all(action='DESELECT'); limb = skin.copy(); limb.data = skin.data.copy(); bpy.context.scene.collection.objects.link(limb)
face_group = {g.index for g in skin.vertex_groups if g.name in ('head', 'neck_01')}; facial = {v.index for v in skin.data.vertices if sum(g.weight for g in v.groups if g.group in face_group) > .02}
drop(skin, lambda f: not any(v.index in facial for v in f.verts)); drop(limb, lambda f: any(v.index in facial for v in f.verts)); limb.shape_key_clear()
for o in (skin, limb):
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); b.to_mesh(o.data)
    if o is limb: rim_ = [v.index for v in b.verts if v.is_boundary]
    b.free()
g = limb.vertex_groups.new(name='thin'); far_ = {g_.index for g_ in limb.vertex_groups if any(k in g_.name for k in ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb', 'foot', 'ball', 'calf', 'lowerarm'))}; g.add([v.index for v in limb.data.vertices if sum(q.weight for q in v.groups if q.group in far_) > .97], 1, 'REPLACE'); g.add(rim_, 0, 'REPLACE'); bpy.context.view_layer.objects.active = limb; limb.select_set(True)
d = limb.modifiers.new('d', 'DECIMATE'); d.ratio = .70; d.vertex_group = 'thin'; bpy.ops.object.modifier_move_to_index(modifier='d', index=0); bpy.ops.object.modifier_apply(modifier='d'); limb.vertex_groups.remove(limb.vertex_groups['thin'])
skin.select_set(True); bpy.context.view_layer.objects.active = skin; bpy.ops.object.join(); b = bmesh.new(); b.from_mesh(skin.data); bmesh.ops.remove_doubles(b, verts=[v for v in b.verts if v.is_boundary], dist=2e-5); print('corners', 'open at the neck', sum(v.is_boundary and v.co.z > clav - .12 and abs(v.co.x) < .16 and v.co.z < clav + .12 for v in b.verts)); b.to_mesh(skin.data); b.free()
skin.data.polygons.foreach_set('use_smooth', np.ones(len(skin.data.polygons), bool))
if skin.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()

eyes = bpy.data.objects['m_eyes']; uvs = eyes.data.uv_layers[0].data; lens = {p.index for p in eyes.data.polygons if all(uvs[i].uv[0] > .86 and uvs[i].uv[1] < .14 for i in p.loop_indices)}; drop(eyes, lambda f: f.index in lens)

# shade in the folds, as colour of the corners: the pictures are shared between left and right and do not know what lies above them
solid = [skin, *made]; vs, fs, base = [], [], 0
for o in solid:
    p, t, _ = read(o) if o is skin else (game(np.array([v.co for v in o.data.vertices])), np.array([l.vertices for l in (o.data.calc_loop_triangles() or o.data.loop_triangles)]), 0)
    vs.append(p); fs.append(t + base); base += len(p)
tree = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(fs).tolist()); rays = rng.standard_normal((14, 3)); rays /= np.linalg.norm(rays, axis=1, keepdims=True)
for o, p, t in zip(solid, vs, fs):
    t = t - t.min(); keys = {}; same = np.array([keys.setdefault(tuple(np.round(x, 5)), i) for i, x in enumerate(p)]); nn = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(nn, same[t[:, k]], f)
    nn = nn[same]; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
    if o is not skin: o.data.normals_split_custom_set_from_vertices(np.stack([nn[:, 0], -nn[:, 2], nn[:, 1]], -1).tolist())
    reachs = .10 if o.name != 'm_x_wings' else .06; light = np.zeros(len(p))
    for i in range(len(p)):
        if same[i] != i: continue
        s = 0.
        for r in rays:
            d = r + nn[i] * 1.05; d /= np.linalg.norm(d); hit = tree.ray_cast(Vector(p[i] + nn[i] * .003), Vector(d), reachs)[3]; s += 1 if hit is None else hit / reachs
        light[i] = s / len(rays)
    light = light[same]; k = smooth(.10, .92, light)[:, None]; col = np.array([.34, .25, .14]) * (1 - k) + k
    if o.name == 'm_x_wings': col = col * np.concatenate(TONE)[:, None]
    at = o.data.color_attributes.new('Shade', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel()); o.data.color_attributes.active_color = at
    print(o.name, len(p), 'corners', len(t), 'triangles', 'light', round(float(light.mean()), 2))

for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(WORK / 'viktoria_raw.glb'), export_format='GLB', export_yup=True, export_extras=True, export_attributes=True, export_animations=False, export_morph=True, export_morph_normal=False,
                          export_image_format='WEBP', export_image_quality=82, export_vertex_color='ACTIVE', export_influence_nb=4)
print('written', os.path.getsize(WORK / 'viktoria_raw.glb') // 1024, 'KB')

if 'look' in sys.argv:
    sc = bpy.context.scene; sc.render.engine = next(e for e in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT') if e in {i.identifier for i in type(sc.render).bl_rna.properties['engine'].enum_items} or e == 'BLENDER_EEVEE')
    for m in M.values():                                                    # Blender does not multiply the shade by itself
        t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); l = b.inputs['Base Color'].links
        if l and m.name in ('armor', 'dress', 'hair', 'x_wings', 'skin'):
            a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Shade'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; src = l[0].from_socket; t.links.new(src, x.inputs[6]); t.links.new(a.outputs[0], x.inputs[7]); t.links.new(x.outputs[2], b.inputs['Base Color'])
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; env = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(str(Path(bpy.utils.resource_path('LOCAL')) / 'datafiles/studiolights/world/city.exr')); bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); w.node_tree.links.new(env.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .55
    for pos, col, e in (((2.5, -3, 3), (1, .85, .7), 160), ((-3, 2.5, 2.4), (.3, .6, 1), 220), ((3, 2.5, 1.6), (1, .25, .6), 180)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.color, l.size = e, col, 1.2; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; sc.render.resolution_y = 1000; sc.view_settings.view_transform = 'AgX'
    for name, at, to, lens, wide in (('front', (0, -4.6, 1.1), (0, 0, 1.0), 62, 760), ('back', (0, 4.6, 1.3), (0, 0, 1.0), 62, 760), ('side', (4.6, 0, 1.1), (0, 0, 1.0), 62, 760), ('three', (2.6, -3.7, 1.5), (0, 0, 1.02), 62, 760), ('face', (.28, -.78, 1.70), (0, -.03, 1.665), 62, 900)):
        cam.location = at; cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens; sc.render.resolution_x = wide; sc.render.filepath = str(WORK / f'look-{name}.png'); bpy.ops.render.render(write_still=True)
