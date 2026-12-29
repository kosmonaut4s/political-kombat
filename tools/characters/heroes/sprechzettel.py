"""Pierrot Sprechzettel, the spokesman as a mime: blouse, trousers, ruff, skullcap, pompoms, the note and all pictures around the body of base.py.

    blender -b -P tools/characters/heroes/sprechzettel.py [-- look]     writes <work>/sprechzettel/sprechzettel_raw.glb; `look` renders it to <work>/sprechzettel/look-*.png

Everything is worked out in the space of the game (metres, y up, he looks along +z) and turned into Blender's only when a mesh is made.
The costume is white on white on purpose: where one layer of cloth goes through another when he moves, nobody sees it.
"""
import math, os, sys
from pathlib import Path
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get('PK_HEROES') or (HERE / '.work').read_text(encoding='utf-8').strip()) / 'sprechzettel'
rng = np.random.default_rng(1949)
PI, TAU = math.pi, math.tau
(WORK / 'tmp').mkdir(exist_ok=True)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


# ---------------------------------------------------------------- pictures: arrays [row, column], row 0 at the bottom like v
def noise(n, power):
    f = np.hypot(np.fft.fftfreq(n)[:, None] * n, np.fft.fftfreq(n)[None] * n); f[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) / f ** power).real
    return np.clip(.5 + (a - a.mean()) / (a.std() * 5), 0, 1)


def blur(a, s):
    f = np.exp(-2 * (PI * s) ** 2 * (np.fft.fftfreq(a.shape[0])[:, None] ** 2 + np.fft.fftfreq(a.shape[1])[None] ** 2))
    return np.fft.ifft2(np.fft.fft2(a) * f).real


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


def load(path, size):
    im = bpy.data.images.load(str(path)); im.scale(size, size)
    a = np.zeros(size * size * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    return a.reshape(size, size, 4).astype(float)


def material(name, colour, normal, rough, alpha=None, double=False):
    """plain PBR in the form the exporter knows; nothing here is metal and nothing glows"""
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = not double and alpha is None
    t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); link = t.links.new
    def tex(im):
        n = t.nodes.new('ShaderNodeTexImage'); n.image = im; return n
    if isinstance(colour, tuple): b.inputs['Base Color'].default_value = (*[c ** 2.2 for c in colour], 1)
    else:
        c = tex(picture(name, colour)); link(c.outputs[0], b.inputs['Base Color'])
        if alpha: link(c.outputs[1], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, 0.
    if normal is not None:
        n = t.nodes.new('ShaderNodeNormalMap'); link(tex(picture(name + '_n', normal, True)).outputs[0], n.inputs[1]); link(n.outputs[0], b.inputs['Normal'])
    return m


# ---------------------------------------------------------------- the body
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(WORK / 'base.glb'), bone_heuristic='BLENDER')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
BONES = [b.name for b in arm.data.bones]; NAMES = BONES + ['x_sleeve_l', 'x_sleeve_r']; NO = {b: i for i, b in enumerate(NAMES)}
game = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
J = {b.name: game(np.array(arm.matrix_world @ b.head_local)) for b in arm.data.bones}
NECK, PEL, FOOT = J['neck_01'], J['pelvis'], J['foot_l']


def read(o):
    me = o.data; n = len(me.vertices); p = np.zeros(n * 3); me.vertices.foreach_get('co', p)
    me.calc_loop_triangles(); tri = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', tri)
    names = [g.name for g in o.vertex_groups]; w = np.zeros((n, len(NAMES)))
    for v in me.vertices:
        for g in v.groups: w[v.index, NO[names[g.group]]] = g.weight
    return game(p.reshape(-1, 3)), tri.reshape(-1, 3), w / np.maximum(w.sum(1, keepdims=True), 1e-9)


def part(w, *k): return w[:, [i for b, i in NO.items() if any(b.startswith(q) for q in k)]].sum(1)
def bone(name, n=1): w = np.zeros((n, len(NAMES))); w[:, NO[name]] = 1; return w


def weld(p, t, w):
    """the skin comes in pieces along the seams of its picture"""
    _, first, back = np.unique(np.round(p, 5), axis=0, return_index=True, return_inverse=True); t = back.ravel()[t]
    return p[first], t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])], w[first]


def normals(p, t):
    n = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], f)
    return unit(n)


def tree(p, t): return BVHTree.FromPolygons(np.asarray(p).tolist(), np.asarray(t).tolist())


def nearer(p, w):
    """-> weights of a surface around every point"""
    kd = KDTree(len(p)); [kd.insert(q, i) for i, q in enumerate(p)]; kd.balance()
    def f(q):
        q = np.asarray(q, float).reshape(-1, 3); out = np.zeros((len(q), w.shape[1]))
        for i, x in enumerate(q):
            for _, j, d in kd.find_n(x, 6): out[i] += w[j] / (d + .004) ** 2
        return out / out.sum(1, keepdims=True)
    return f


def make(name, pos, faces, uv, w, mat, sway=None):
    """a skinned mesh from arrays; at most four bones for every corner"""
    me = bpy.data.meshes.new(name); me.from_pydata(np.stack([pos[:, 0], -pos[:, 2], pos[:, 1]], -1).tolist(), [], [list(map(int, f)) for f in faces])
    loops = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', loops)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[loops].astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if mat: me.materials.append(mat)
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


def thin(p, t, w, ratio):
    """cloth needs fewer corners than the skin it was taken from"""
    o = make('tmp', p, t, np.zeros((len(p), 2)), w, None); bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; bpy.ops.object.modifier_move_to_index(modifier='d', index=0); bpy.ops.object.modifier_apply(modifier='d')
    out = read(o); bpy.data.objects.remove(o); return out


class Pile:
    """Parts that share one mesh."""
    def __init__(s): s.p, s.f, s.uv, s.w, s.s, s.n = [], [], [], [], [], 0
    def add(s, p, f, uv, w, sway=0., out=None):
        """`out` says for every point where outside is; faces that look the other way are turned"""
        p = np.asarray(p, float).reshape(-1, 3); f = np.asarray(f)
        if out is not None and (np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]) * np.broadcast_to(np.asarray(out, float), p.shape)[f[:, 0]]).sum() < 0: f = f[:, ::-1]
        s.p.append(p); s.f += [[int(i) + s.n for i in q] for q in f]; s.uv.append(np.asarray(uv, float).reshape(-1, 2)); s.w.append(np.broadcast_to(w, (len(p), len(NAMES))))
        s.s.append(np.broadcast_to(sway, len(p)).astype(float)); s.n += len(p)
    def make(s, name, mat, sway=False): return make(name, np.concatenate(s.p), s.f, np.concatenate(s.uv), np.concatenate(s.w), mat, np.concatenate(s.s) if sway else None)


def quads(rows, cols):
    """faces of a grid whose points go row by row"""
    i = (np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)[None]).ravel(); return np.stack([i, i + 1, i + cols + 1, i + cols], -1)


def reach(tr, c, d, far=.6):
    """how far a surface is away from the points c in the directions d, looked at from outside; gaps are closed from their sides"""
    r = np.full(len(c), np.nan)
    for i in range(len(c)):
        h = tr.ray_cast(Vector(c[i] + d[i] * far), Vector(-d[i]), far)
        if h[0] is not None: r[i] = far - h[3]
    ok = ~np.isnan(r); return np.interp(np.arange(len(r)), np.flatnonzero(ok), r[ok], period=len(r))


def round_off(r, s=1.5):
    k = np.arange(-4, 5); g = np.exp(-.5 * (k / s) ** 2); g /= g.sum(); return sum(np.roll(r, int(i)) * x for i, x in zip(k, g))


skin = bpy.data.objects['m_skin']
P, T, W = read(skin)
me = skin.data; lt = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', lt); uvs = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uvs); UV = uvs.reshape(-1, 2)[lt].reshape(-1, 3, 2)
P0, T0, W0 = weld(P, T, W); N0 = normals(P0, T0); y0 = P0[:, 1]
hands0 = part(W0, 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'); arms0 = part(W0, 'upperarm', 'lowerarm') + hands0; legs0 = part(W0, 'thigh', 'calf'); feet0 = part(W0, 'foot', 'ball'); head0 = part(W0, 'head', 'neck')
eyes = game(np.array([v.co for v in bpy.data.objects['m_eyes'].data.vertices])); left = eyes[eyes[:, 0] > 0]; EX, EY, EZ = left[:, 0].mean(), left[:, 1].mean(), left[:, 2].max()
CROWN = y0.max(); HEADT = tree(P0, T0[(y0 > NECK[1] - .03)[T0].all(1)])
print('joints', {k: np.round(J[k], 3).tolist() for k in ('neck_01', 'head', 'pelvis', 'hand_l', 'foot_l')}, 'eye', round(EX, 3), round(EY, 3), round(EZ, 3), 'crown', round(CROWN, 3))

# ---------------------------------------------------------------- blouse and trousers: the skin, further out and without its muscles
HEM, TOP = FOOT[1] + .045, NECK[1] - .030
cover = (hands0 < .5) & (feet0 < .5) & (head0 < .6) & (y0 < TOP) & (y0 > HEM)
off = .030 * (1 - arms0 - legs0) * (1 - .6 * smooth(NECK[1] - .13, NECK[1] - .03, y0)) + .020 * arms0 + legs0 * (.022 + .048 * smooth(.95, HEM + .10, y0))       # close to the neck, or the ruff would lie on a rim
ts = T0[cover[T0].all(1)]; used = np.unique(ts); back = np.full(len(P0), -1); back[used] = np.arange(len(used)); ts = back[ts]
ps, ws, side = P0[used] + N0[used] * off[used][:, None], W0[used], np.sign(P0[used, 0])
e = np.concatenate([ts[:, [0, 1]], ts[:, [1, 2]], ts[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); deg = np.maximum(np.bincount(e[:, 0], minlength=len(ps)), 1)[:, None]
for _ in range(14):
    s = np.zeros_like(ps); np.add.at(s, e[:, 0], ps[e[:, 1]]); ps += .55 * (s / deg - ps)
ps += normals(ps, ts) * .008
leg = part(ws, 'thigh', 'calf') > .5; ps[leg, 0] = side[leg] * np.maximum(side[leg] * ps[leg, 0], .004)       # the two legs of the trousers meet in the middle and do not cross
ps, ts, ws = thin(ps, ts, ws, .5)
SHELL = tree(ps, ts); TRUNK = tree(ps, ts[(part(ws, 'upperarm', 'lowerarm', 'hand') < .4)[ts].all(1)]); near = nearer(ps, ws)
suit, frills = Pile(), Pile()
suit.add(ps, ts, np.stack([.5 + .9 * ps[:, 0] + .55 * ps[:, 2], .27 + .36 * ps[:, 1]], -1), ws)

# the hem of the blouse: it stands off the hips and swings
ZC, NC, NR = PEL[2] - .01, 48, 7; th = np.linspace(0, TAU, NC + 1); out = np.stack([np.sin(th), 0 * th, np.cos(th)], -1); rows = np.linspace(PEL[1] + .10, PEL[1] - .19, NR); rad = []
for k, y in enumerate(rows):
    hit = reach(TRUNK, np.stack([np.zeros(NC), np.full(NC, y), np.full(NC, ZC)], -1), out[:-1])
    rad.append(hit - .004 if k == 0 else round_off(np.maximum(hit + .012, rad[-1] + .013)))
rad = np.array(rad); rad = np.concatenate([rad, rad[:, :1]], 1); k = np.linspace(0, 1, NR)[:, None]
Q = np.stack([np.sin(th)[None] * rad, rows[:, None] - .007 * np.cos(8 * th)[None] * k ** 2, ZC + np.cos(th)[None] * rad], -1)
suit.add(Q, quads(NR, NC + 1), np.stack([np.broadcast_to(th / TAU * 4, (NR, NC + 1)), np.broadcast_to(.3 + .4 * k, (NR, NC + 1))], -1), .45 * bone('pelvis') + .55 * near(Q), np.broadcast_to(k ** 1.4, (NR, NC + 1)).ravel(), np.tile(out, (NR, 1)))


# ---------------------------------------------------------------- sleeves: far too long, their ends hang on bones that swing
def sleeve(m):
    A, E, Wr, K, T3, T2 = (J[f'{b}_{m}'] for b in ('upperarm', 'lowerarm', 'hand', 'middle_01', 'middle_03', 'middle_02'))
    F = T3 + (T3 - T2) * .9; End = F + unit(F - Wr) * .09
    def wt(**k):
        w = np.zeros(len(NAMES))
        for b, v in k.items(): w[NO[f'{b}_{m}']] = v
        return w
    ctrl = [(A + .30 * (E - A), .058, wt(upperarm=1)), (A + .70 * (E - A), .066, wt(upperarm=1)), (E, .072, wt(upperarm=.5, lowerarm=.5)), (E + .35 * (Wr - E), .076, wt(lowerarm=1)), (E + .75 * (Wr - E), .081, wt(lowerarm=1)),
            (Wr, .085, wt(lowerarm=.5, hand=.5)), (K, .089, wt(hand=1)), (F, .095, wt(hand=.4, x_sleeve=.6)), (End, .104, wt(x_sleeve=1))]
    C, R, Wt = (np.array([c[i] for c in ctrl], float) for i in range(3)); i = np.linspace(0, len(ctrl) - 1, 2 * len(ctrl) - 1); lo = np.minimum(i.astype(int), len(ctrl) - 2); f = (i - lo)[:, None]
    C, R, Wt = C[lo] * (1 - f) + C[lo + 1] * f, R[lo] * (1 - f[:, 0]) + R[lo + 1] * f[:, 0], Wt[lo] * (1 - f) + Wt[lo + 1] * f
    C[1:-1] = .25 * C[:-2] + .5 * C[1:-1] + .25 * C[2:]                                                          # no sharp bend at the elbow
    u = smooth(10, len(C) - 1, np.arange(len(C))); C[:, 1] -= .025 * u ** 2                                       # past the wrist the cloth gives in
    t = unit(np.gradient(C, axis=0)); e1 = unit(np.cross(t, [0, 0, 1.])); e2 = np.cross(t, e1); NS = 14; fi = np.linspace(0, TAU, NS + 1)
    ring = np.cos(fi)[None, :, None] * e1[:, None] + np.sin(fi)[None, :, None] * e2[:, None]
    p = C[:, None] + ring * (R[:, None] * (1 + .06 * u[:, None] * np.cos(4 * fi)[None]))[..., None]
    uv = np.stack([np.broadcast_to(fi / TAU * 2, p.shape[:2]), np.broadcast_to(.3 + .6 * np.linspace(0, 1, len(C))[:, None], p.shape[:2])], -1)
    frills.add(p, quads(len(C), NS + 1), uv, np.repeat(Wt, NS + 1, 0), 0., ring.reshape(-1, 3))
    return K


KNUCKLE = {m: sleeve(m) for m in 'lr'}

# ---------------------------------------------------------------- the ruff: two layers of soft pleats that lie on the shoulders
Y0 = NECK[1] + .02; sel = (np.abs(y0 - Y0) < .012) & (head0 > .3); NZ = (P0[sel, 2].min() + P0[sel, 2].max()) / 2


def ruff(scale, lift, droop, phase, up):
    NC, NR, M = 120, 6, 12; th = np.linspace(0, TAU, NC + 1); q = np.linspace(0, 1, NR)[:, None]; d = np.stack([np.sin(th), 0 * th, np.cos(th)], -1)
    inner = reach(HEADT, np.tile([0, Y0 + up, NZ], (NC, 1)), d[:-1], .3) + .004; inner = np.append(inner, inner[0])
    r = inner[None] + ((.155 + .045 * np.sin(th) ** 2) * scale - inner)[None] * q; y = Y0 + up - droop * q ** 1.5 + 0 * th[None]
    p = np.stack([np.sin(th)[None] * r, y, NZ + np.cos(th)[None] * r], -1)
    for i in np.ndindex(p.shape[:2]):
        h = SHELL.ray_cast(Vector((p[i][0], Y0 + .3, p[i][2])), Vector((0, -1, 0)), .6)
        if h[0] is not None: p[i][1] = max(p[i][1], h[0][1] + lift)
    for k in range(NR): p[k, :-1, 1] = round_off(p[k, :-1, 1], 3.); p[k, -1, 1] = p[k, 0, 1]                    # no step where the shoulders lift it
    p[..., 1] += .016 * q ** 1.3 * np.cos(M * th + phase)[None]
    uv = np.stack([np.broadcast_to(th / TAU * 6, p.shape[:2]), np.broadcast_to(.3 + .5 * q, p.shape[:2])], -1)
    frills.add(p, quads(NR, NC + 1), uv, .75 * bone('spine_03') + .25 * bone('neck_01'), 0., [0, 1., 0])


ruff(1., .008, .10, 0., 0.); ruff(.80, .026, .07, PI, .016)

# ---------------------------------------------------------------- the skullcap: black felt over the whole scalp
top = P0[(head0 > .9) & (y0 > EY + .05)]; HC = np.array([0, CROWN - .10, (top[:, 2].min() + top[:, 2].max()) / 2]); tilt = math.radians(24)
a, f, NA = np.array([0, math.cos(tilt), -math.sin(tilt)]), np.array([0, math.sin(tilt), math.cos(tilt)]), 28
ps_ = np.linspace(0, TAU, NA + 1)[None, :, None]; low = 82 + 4 * np.sin(ps_ / 2) ** 2 + 22 * np.sin(ps_ / 2) ** 8                       # high on the forehead, above the ears, down to the nape
fi = np.radians(np.array([.007, .116, .23, .35, .465, .58, .70, .81, .92, 1., 1.017])[:, None, None] * low)
d = np.cos(fi) * a + np.sin(fi) * (np.cos(ps_) * f + np.sin(ps_) * np.array([1., 0, 0])); cap = np.zeros_like(d)
for i in np.ndindex(d.shape[:2]):
    h = HEADT.ray_cast(Vector(HC + d[i] * .35), Vector(-d[i]), .35)
    cap[i] = (np.array(h[0]) if h[0] is not None else HC + d[i] * .1) + d[i] * (.0015 if i[0] == 10 else .010 if i[0] == 9 else .006)
BLACK = lambda u, v: np.stack([.02 + .21 * u, .02 + .21 * v], -1)
frills.add(cap, quads(11, NA + 1), BLACK(np.broadcast_to(ps_[..., 0] / TAU, d.shape[:2]), fi[..., 0] / 2), bone('head'), 0., d.reshape(-1, 3))


# ---------------------------------------------------------------- three pompoms and the note with the agreed wording
def front(x, y): h = SHELL.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1)), 1.2)[0]; return h[2] if h is not None else .1


def ball(c, r, uv, n=14, m=9):
    lat, lon = np.linspace(0, PI, m)[:, None], np.linspace(0, TAU, n + 1)[None]
    d = np.stack([np.sin(lat) * np.sin(lon), np.cos(lat) * np.ones_like(lon), np.sin(lat) * np.cos(lon)], -1)
    frills.add(c + d * r, quads(m, n + 1), uv(np.broadcast_to(lon / TAU, d.shape[:2]), np.broadcast_to(lat / PI, d.shape[:2])), near(c), 0., d.reshape(-1, 3))


POMS = [NECK[1] - .19, NECK[1] - .32, NECK[1] - .45]
for y in POMS: ball(np.array([0, y, front(0, y) + .02]), .037, BLACK)
NW, NH, turn = .085, .115, math.radians(-9); gx, gy = np.meshgrid(np.linspace(-.5, .5, 4), np.linspace(-.5, .5, 5))
X, Y = .10 + gx * NW * math.cos(turn) - gy * NH * math.sin(turn), POMS[0] - .045 + gx * NW * math.sin(turn) + gy * NH * math.cos(turn)
Z = np.array([[front(x, y) for x, y in zip(rx, ry)] for rx, ry in zip(X, Y)]) + .006 + .016 * np.clip(-gy * 2, 0, 1) ** 2
note = np.stack([X, Y, Z], -1); frills.add(note, quads(5, 4), np.stack([.27 + (gy + .5) * .46, .02 + (gx + .5) * .21], -1), near(note.reshape(-1, 3).mean(0)), 0., [0, 0, 1.])
ball(note[-1].mean(0) + [0, -.012, .004], .007, lambda u, v: np.stack([.79 + .17 * u, .04 + .17 * v], -1), 8, 5)

# ---------------------------------------------------------------- pictures
n = 512; V, U = np.mgrid[0:n, 0:n] / n; cloth = V > .25
h = 1.6 * np.sin(TAU * 9 * U + 1.5 * np.sin(TAU * 2 * V)) + .9 * np.sin(TAU * 22 * U + 2 * np.sin(TAU * 3 * V + 1)) + (noise(n, 1.6) - .5) * 4
c = mix(np.array((.93, .93, .91)) * np.ones((n, n, 1)), (.70, .73, .82), np.clip(.5 - h / 5, 0, 1) * .38)
felt = noise(n, 1.1); c[~cloth] = (.035, .035, .045); c[~cloth] += (felt[~cloth, None] - .5) * .03
pa, pb = (U - .27) / .46, (V - .02) / .21; paper = (pa > 0) & (pa < 1) & (pb > 0) & (pb < 1); c[paper] = (.97, .93, .74)
ink = (pa > .80) & (pa < .90) & (pb > .10) & (pb < .68)
for at, long in ((.66, .78), (.54, .70), (.42, .82), (.30, .55), (.18, .74)): ink |= (np.abs(pa - at) < .022) & (pb > .10) & (pb < .10 + long * .8)
c[paper & ink] = (.12, .12, .17); c[(U > .77) & (V < .25)] = (.85, .10, .12)
M = {'suit': material('suit', c, relief(np.where(cloth, h, (felt - .5) * 5 * ~paper), .55), .86, double=True)}

# the face: white make-up over the photograph, of which only the pores stay; thin high brows, one tear, a small dark mouth
n = 1024; photo = load(WORK / 'tex/skin.jpg', n)[..., :3]; lum = photo @ [.35, .5, .15]; fine = np.clip(lum / (blur(lum, 14) + 1e-3), .8, 1.1)
c = np.array((.95, .945, .925)) * (.58 + .42 * fine)[..., None]
head = (P[T][..., 1] > NECK[1] - .01).all(1); at = UV[head] * n; val = P[T][head]; pos = np.zeros((n, n, 3)); on = np.zeros((n, n), bool)
for (A, B, C), v in zip(at, val):
    x0, x1, y_, y1 = int(max(min(A[0], B[0], C[0]) - 1, 0)), int(min(max(A[0], B[0], C[0]) + 2, n)), int(max(min(A[1], B[1], C[1]) - 1, 0)), int(min(max(A[1], B[1], C[1]) + 2, n))
    d = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])
    if x1 <= x0 or y1 <= y_ or abs(d) < 1e-9: continue
    gx, gy = np.arange(x0, x1)[None] + .5 - A[0], np.arange(y_, y1)[:, None] + .5 - A[1]
    l1, l2 = (gx * (C[1] - A[1]) - gy * (C[0] - A[0])) / d, ((B[0] - A[0]) * gy - (B[1] - A[1]) * gx) / d; l0 = 1 - l1 - l2; lim = -.6 / max(1., abs(d) ** .5)
    m = (l0 >= lim) & (l1 >= lim) & (l2 >= lim); pos[y_:y1, x0:x1][m] = (l0[..., None] * v[0] + l1[..., None] * v[1] + l2[..., None] * v[2])[m]; on[y_:y1, x0:x1][m] = True
X, Y, Z = pos[..., 0], pos[..., 1], pos[..., 2]; face = on & (Z > EZ - .045)
red = photo[..., 0] - (photo[..., 1] + photo[..., 2]) / 2; lips = face & (np.abs(X) < .034) & (Y < EY - .045) & (Y > EY - .10); base = np.median(red[face])
c = mix(c, (.20, .05, .08), lips * smooth(base + .035, base + .10, red) * .92)
for s in (1, -1):
    c = mix(c, (.60, .61, .68), face * np.exp(-((X - s * EX) / .024) ** 2 - ((Y - EY) / .014) ** 2) * .30)
    t = (s * X - .012) / .040; yb = EY + .046 - .017 * t + .004 * np.sin(PI * np.clip(t, 0, 1)); wide = .0010 + .0015 * np.sin(PI * np.clip(t, 0, 1))
    c = mix(c, (.03, .03, .04), face * (t > 0) * (t < 1) * smooth(wide + .0007, wide - .0002, np.abs(Y - yb)))
x_, yt, yc, r = EX + .002, EY - .020, EY - .050, .0086
drop_ = np.minimum(np.hypot(X - x_, Y - yc) - r, np.where((Y < yt) & (Y > yc), np.abs(X - x_) - r * (yt - Y) / (yt - yc), 1))
c = mix(c, (.03, .03, .04), face * smooth(.0006, -.0003, drop_))
M['skin'] = material('skin', np.clip(c, 0, 1), None, .55)
M['eyes'] = material('eyes', load(WORK / 'tex/eyes.png', 256)[..., :3], None, .25)
a = load(WORK / 'tex/lashes.webp', 256); a[..., :3] = (.02, .02, .03); M['lashes'] = material('lashes', a, None, .8, alpha='BLEND')
M['teeth'] = material('teeth', (.93, .91, .86), None, .35); M['shoes'] = material('shoes', (.06, .06, .07), None, .42)
print('pictures drawn')

# ---------------------------------------------------------------- putting him together
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT'); ref = arm.data.edit_bones['spine_03'].matrix.to_3x3()
for m in 'lr':
    b = arm.data.edit_bones.new(f'x_sleeve_{m}'); b.head = (0, 0, 0); b.tail = (0, 0, .12); mt = ref.to_4x4(); at = KNUCKLE[m]; mt.translation = Vector((at[0], -at[2], at[1])); b.matrix = mt; b.parent = arm.data.edit_bones[f'hand_{m}']
bpy.ops.object.mode_set(mode='OBJECT')
for s, m in ((1, 'l'), (-1, 'r')): arm.pose.bones[f'x_sleeve_{m}']['swing'] = [9., 0., 7. * s, 2.1, 0. if s > 0 else .45]
made = [suit.make('m_suit', M['suit'], True), frills.make('m_x_frills', M['suit'])]
bpy.data.objects.remove(bpy.data.objects['m_brows'])                        # his brows are painted
for name in ('skin', 'eyes', 'lashes', 'teeth', 'shoes'):
    me = bpy.data.objects[f'm_{name}'].data; me.materials.clear(); me.materials.append(M[name])

# under the cloth there is no body: nothing can come through
keep = (part(W, 'head', 'neck') > .15) | (P[:, 1] > NECK[1] - .07) | (part(W, 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb') > .15) | (P[:, 1] < HEM + .07)
b = bmesh.new(); b.from_mesh(skin.data); bmesh.ops.delete(b, geom=[f for f in b.faces if not any(keep[v.index] for v in f.verts)], context='FACES'); b.to_mesh(skin.data); b.free()
for g in [g for g in skin.vertex_groups if g.name not in NO]: skin.vertex_groups.remove(g)
skin.data.polygons.foreach_set('use_smooth', np.ones(len(skin.data.polygons), bool))
# the lens in front of the iris was glass: without it the eye shows its colour
eye = bpy.data.objects['m_eyes']; uvl = eye.data.uv_layers[0].data; lens = {p.index for p in eye.data.polygons if all(uvl[i].uv[0] > .86 and uvl[i].uv[1] < .14 for i in p.loop_indices)}
b = bmesh.new(); b.from_mesh(eye.data); bmesh.ops.delete(b, geom=[f for f in b.faces if f.index in lens], context='FACES'); b.to_mesh(eye.data); b.free()

# shade in the folds, as colour of the corners
solid = [skin, *made]; got = [read(o)[:2] for o in solid]; base = np.cumsum([0] + [len(p) for p, _ in got])
every = tree(np.concatenate([p for p, _ in got]), np.concatenate([t + b for (_, t), b in zip(got, base)])); rays = unit(rng.standard_normal((14, 3)))
for o, (p, t) in zip(solid, got):
    keys = {}; same = np.array([keys.setdefault(tuple(np.round(x, 5)), i) for i, x in enumerate(p)]); nn = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(nn, same[t[:, k]], f)
    nn = unit(nn[same])
    if o is not skin: o.data.normals_split_custom_set_from_vertices(np.stack([nn[:, 0], -nn[:, 2], nn[:, 1]], -1).tolist())
    light = np.zeros(len(p))
    for i in range(len(p)):
        if same[i] != i: continue
        s = 0.
        for r in rays:
            d = r + nn[i] * 1.05; d /= np.linalg.norm(d); hit = every.ray_cast(Vector(p[i] + nn[i] * .003), Vector(d), .10)[3]; s += 1 if hit is None else hit / .10
        light[i] = s / len(rays)
    if o is not skin:                                                       # the cloth has few corners: one dark corner alone would stand out as a spike
        ed = same[np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]], t[:, [1, 0]], t[:, [2, 1]], t[:, [0, 2]]])]
        for _ in range(3):
            s_, c_ = np.zeros(len(p)), np.zeros(len(p)); np.add.at(s_, ed[:, 0], light[ed[:, 1]]); np.add.at(c_, ed[:, 0], 1); light = .45 * light + .55 * s_ / np.maximum(c_, 1)
    k = smooth(.10, .92, light[same])[:, None]; col = np.array([.50, .53, .64] if o is skin else [.60, .63, .73]) * (1 - k) + k
    at = o.data.color_attributes.new('Shade', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel()); o.data.color_attributes.active_color = at
    print(o.name, len(p), 'corners', len(t), 'triangles', 'light', round(float(light.mean()), 2))

for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(WORK / 'sprechzettel_raw.glb'), export_format='GLB', export_yup=True, export_extras=True, export_attributes=True, export_animations=False, export_morph=True, export_morph_normal=False,
                          export_image_format='WEBP', export_image_quality=82, export_vertex_color='ACTIVE', export_influence_nb=4)
print('written', os.path.getsize(WORK / 'sprechzettel_raw.glb') // 1024, 'KB')

if 'look' in sys.argv:
    sc = bpy.context.scene; sc.render.engine = next(e for e in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT') if e in {i.identifier for i in type(sc.render).bl_rna.properties['engine'].enum_items} or e == 'BLENDER_EEVEE')
    for m in M.values():                                                    # Blender does not multiply the shade by itself
        t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); l = b.inputs['Base Color'].links
        if l and m.name in ('suit', 'skin'):
            a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Shade'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; src = l[0].from_socket; t.links.new(src, x.inputs[6]); t.links.new(a.outputs[0], x.inputs[7]); t.links.new(x.outputs[2], b.inputs['Base Color'])
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.16, .17, .22, 1); bg.inputs[1].default_value = 1.
    for pos, col, e in (((2.5, -3, 3), (1, .92, .85), 260), ((-3, -2.5, 2.4), (.6, .75, 1), 160), ((3, 2.5, 1.6), (1, .8, .8), 200)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.color, l.size = e, col, 1.2; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; sc.render.resolution_y = 760; sc.view_settings.view_transform = 'Standard'
    for name, at, to, lens, wide in (('front', (0, -5.2, 1.1), (0, 0, 1.0), 62, 520), ('back', (0, 5.2, 1.3), (0, 0, 1.0), 62, 520), ('three', (3.0, -4.2, 1.5), (0, 0, 1.02), 62, 520), ('face', (.30, -.85, EY + .03), (0, -.03, EY - .03), 62, 620)):
        cam.location = at; cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens; sc.render.resolution_x = wide; sc.render.filepath = str(WORK / f'look-{name}.png'); bpy.ops.render.render(write_still=True)
