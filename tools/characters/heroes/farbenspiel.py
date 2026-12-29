"""Fanny Farbenspiel, harlequin of the coalitions: a close costume of diamonds in red, yellow and green around the body of base.py, one black
patch, a ruff, a jester's cap whose two points hang on swing bones, soft pointed shoes and a painted half mask. All pictures are drawn here.

    blender -b -P tools/characters/heroes/farbenspiel.py [-- look]     writes <work>/farbenspiel/farbenspiel_raw.glb; `look` renders it to <work>/farbenspiel/look-*.png

Everything is worked out in the space of the game (metres, y up, she looks along +z) and turned into Blender's only when a mesh is made.
The costume is the skin of the body itself, lifted a little: it moves exactly as the body does and cannot come through itself.
"""
import math, os, sys
from pathlib import Path
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get('PK_HEROES') or (HERE / '.work').read_text(encoding='utf-8').strip()) / 'farbenspiel'
(WORK / 'tmp').mkdir(exist_ok=True)
rng = np.random.default_rng(2021)
PI, TAU = math.pi, math.tau


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


# ---------------------------------------------------------------- pictures: arrays [row, column], row 0 at the bottom like v
def noise(n, power):
    """seamless noise, 0..1; the higher the power, the larger the spots"""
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


def load(name):
    im = bpy.data.images.load(str(WORK / 'tex' / name)); a = np.zeros(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4).astype(float)


def material(name, colour, normal=None, rough=.7, metal=0., alpha=None, glow=0., both=False):
    """plain PBR in the form the exporter knows; `rough` and `metal` are arrays or numbers. What glows, glows in its own colours."""
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = alpha is None and not both
    t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); link = t.links.new
    def tex(im):
        n = t.nodes.new('ShaderNodeTexImage'); n.image = im; return n
    c = tex(picture(name, colour)); link(c.outputs[0], b.inputs['Base Color'])
    if alpha: link(c.outputs[1], b.inputs['Alpha'])
    if glow: link(c.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glow
    if isinstance(rough, np.ndarray):
        s = t.nodes.new('ShaderNodeSeparateColor'); link(tex(picture(name + '_mr', np.stack([np.ones_like(rough), rough, np.broadcast_to(metal, rough.shape)], -1), True)).outputs[0], s.inputs[0])
        link(s.outputs[1], b.inputs['Roughness']); link(s.outputs[2], b.inputs['Metallic'])
    else: b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    if normal is not None:
        n = t.nodes.new('ShaderNodeNormalMap'); link(tex(picture(name + '_n', normal, True)).outputs[0], n.inputs[1]); link(n.outputs[0], b.inputs['Normal'])
    return m


# ---------------------------------------------------------------- the body
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(WORK / 'base.glb'), bone_heuristic='BLENDER')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
BONES = [b.name for b in arm.data.bones]; NO = {b: i for i, b in enumerate(BONES)}
NAMES = BONES + ['x_point_l', 'x_tip_l', 'x_point_r', 'x_tip_r']
game = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
J = {b.name: game(np.array(arm.matrix_world @ b.head_local)) for b in arm.data.bones}
co = lambda o: game(np.array([v.co for v in o.data.vertices]))


def read(o):
    me = o.data; n = len(me.vertices); p = np.zeros(n * 3); me.vertices.foreach_get('co', p)
    me.calc_loop_triangles(); tri = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', tri)
    names = [g.name for g in o.vertex_groups]; w = np.zeros((n, len(BONES)))
    for v in me.vertices:
        for g in v.groups: w[v.index, NO[names[g.group]]] = g.weight
    return game(p.reshape(-1, 3)), tri.reshape(-1, 3), w


skin = bpy.data.objects['m_skin']
P, T, W = read(skin)
me = skin.data; lt = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', lt); uvs = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uvs)
TUV = uvs.reshape(-1, 2)[lt].reshape(-1, 3, 2)                                # where every corner of the skin lies in its picture
part = lambda *k: W[:, [i for b, i in NO.items() if any(b.startswith(q) for q in k)]].sum(1)
FING = ('index', 'middle', 'ring', 'pinky', 'thumb')
ARMW, HANDW, LEGW, FOOTW, NECKW = part('upperarm', 'lowerarm', 'hand', *FING), part('hand', *FING), part('thigh', 'calf', 'foot', 'ball'), part('foot', 'ball'), part('neck', 'head')
key = {}; same = np.array([key.setdefault(tuple(np.round(p, 5)), i) for i, p in enumerate(P)])
N = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); [np.add.at(N, same[T[:, k]], f) for k in range(3)]; N = unit(N[same])
every = KDTree(len(P)); [every.insert(p, i) for i, p in enumerate(P)]; every.balance()


def surface(mask): return BVHTree.FromPolygons(P.tolist(), T[mask[T].all(1)].tolist())


def near(q, mask=None):
    """weights of the body around every point"""
    tree = every
    if mask is not None:
        ids = np.flatnonzero(mask); tree = KDTree(len(ids)); [tree.insert(P[i], int(i)) for i in ids]; tree.balance()
    out = np.zeros((len(q), len(BONES)))
    for i, p in enumerate(q):
        for _, j, d in tree.find_n(p, 6): out[i] += W[j] / (d + .004) ** 2
    return out / out.sum(1, keepdims=True)


def bone(n, *names):
    w = np.zeros((n, len(NAMES)))
    for k in names: w[:, NAMES.index(k)] = 1 / len(names)
    return w


def make(name, pos, faces, uv, w, mat):
    """a skinned mesh from arrays; at most four bones for every corner"""
    me = bpy.data.meshes.new(name); me.from_pydata(np.stack([pos[:, 0], -pos[:, 2], pos[:, 1]], -1).tolist(), [], faces)
    loops = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', loops)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[loops].astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(mat)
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
    def __init__(s): s.p, s.f, s.uv, s.w, s.n = [], [], [], [], 0
    def add(s, p, f, uv, w, out=None):
        """`out` says for every point where outside is; faces that look the other way are turned"""
        p = np.asarray(p, float).reshape(-1, 3); f = np.asarray(f)
        if out is not None and (np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]) * np.asarray(out, float).reshape(-1, 3)[f[:, 0]]).sum() < 0: f = f[:, ::-1]
        s.p.append(p); s.f += (f + s.n).tolist(); s.uv.append(np.asarray(uv, float).reshape(-1, 2)); s.w.append(np.pad(w, ((0, 0), (0, len(NAMES) - w.shape[1])))); s.n += len(p)
    def make(s, name, mat): return make(name, np.concatenate(s.p), s.f, np.concatenate(s.uv), np.concatenate(s.w), mat)


def quads(rows, cols):
    """faces of a grid whose points go row by row"""
    i = (np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)[None]).ravel(); return np.stack([i, i + 1, i + cols + 1, i + cols], -1)


def gauss(a, s, axis, wrap):
    n = int(3 * s) + 1; k = np.exp(-.5 * (np.arange(-n, n + 1) / s) ** 2); k /= k.sum(); a = np.moveaxis(a, axis, 0)
    b = np.concatenate([a[-n:], a, a[:n]]) if wrap else np.concatenate([np.repeat(a[:1], n, 0), a, np.repeat(a[-1:], n, 0)])
    return np.moveaxis(sum(b[i:i + len(a)] * k[i] for i in range(2 * n + 1)), 0, axis)


def reach(tree, c, d, far):
    """how far the surface is away from the points c in the directions d, looked at from outside; `far` may differ from ray to ray"""
    c, d = np.broadcast_arrays(c, d); far = np.broadcast_to(far, c.shape[:-1]); out = np.full(c.shape[:-1], np.nan)
    for i in np.ndindex(out.shape):
        h = tree.ray_cast(Vector(c[i] + d[i] * far[i]), Vector(-d[i]), far[i])
        if h[0] is not None: out[i] = far[i] - h[3]
    return out


def mend(r):
    """rays that met nothing take what their neighbours found"""
    ok = ~np.isnan(r); return np.interp(np.arange(len(r)), np.flatnonzero(ok), r[ok], period=len(r)) if ok.any() else np.full(len(r), .03)


SW = {'red': 0, 'green': 1, 'yellow': 2, 'white': 3, 'gold': 4}                # plain cloth: a strip of the picture each
swatch = lambda name, n: np.tile([.875, (SW[name] + .5) / 16], (n, 1))
suit, cap = Pile(), Pile()

# ---------------------------------------------------------------- the costume: every limb gets its diamonds laid around it
bare = np.maximum(NECKW, HANDW)                                               # head, neck and hands stay skin
dressed = (bare < .5) & (FOOTW < .5)
LIFT = .0045 * smooth(.5, .2, bare)                                           # at the collar and the cuffs the cloth lies on the skin
waist, PAD = J['spine_01'][1], .07
HT, HL, HA, AT0, AT1 = .125, .13, .08, -.30, 1.05                             # height of a diamond on trunk, legs and arms; how much of the arm its strip holds
unwrap = lambda th: th + TAU * np.round((th[:, :1] - th) / TAU)               # no triangle reaches around a limb
V = np.concatenate([P + N * LIFT[:, None], P, W], 1)[T[dressed[T].all(1)]]    # every corner: where the cloth is, where the body is, what moves it
share = lambda *k: [6 + i for b, i in NO.items() if any(b.startswith(q) for q in k)]


def cut(tris, cols):
    """Parts the triangles where the share of some bones passes one half: along that line, not along the edges that happen to lie there."""
    k = tris[..., cols].sum(-1) - .5; up = k > 0; n = up.sum(1); a, b = [tris[n == 3]], [tris[n == 0]]
    for t, k, u in zip(tris[(n == 1) | (n == 2)], k[(n == 1) | (n == 2)], up[(n == 1) | (n == 2)]):
        i = int(np.flatnonzero(u == (u.sum() == 1))[0]); t, k = np.roll(t, -i, 0), np.roll(k, -i)                 # the corner that is alone on its side comes first
        on = lambda j: t[0] + (t[j] - t[0]) * k[0] / (k[0] - k[j]) if k[0] > 0 else t[j] + (t[0] - t[j]) * k[j] / (k[j] - k[0])
        m1, m2 = on(1), on(2); (a if k[0] > 0 else b).append(np.array([[t[0], m1, m2]])); (b if k[0] > 0 else a).append(np.array([[m1, t[1], t[2]], [m1, t[2], m2]]))
    return np.concatenate(a), np.concatenate(b)


def cloth(tris, box, th, v):
    """box = left, bottom, width, height of the strip in the picture; th around the limb, v from 0 to 1 along it"""
    u = unwrap(th) / TAU + .5; u = u if box[2] == 1 else PAD + u * (1 - 2 * PAD)
    suit.add(tris[..., :3], np.arange(tris.shape[0] * 3).reshape(-1, 3), np.stack([box[0] + u * box[2], box[1] + v * box[3]], -1), tris[..., 6:].reshape(-1, len(BONES)))


arms, rest = cut(V, share('upperarm', 'lowerarm', 'hand', *FING)); legs, trunk = cut(rest, share('thigh', 'calf', 'foot', 'ball'))
q = trunk[..., 3:6]; TY0, TY1 = q[..., 1].min() - .005, q[..., 1].max() + .005
tv = q.reshape(-1, 3); ys = np.linspace(TY0, TY1, 24); girth = gauss(np.array([[b[:, 2].min(), b[:, 2].max(), np.abs(b[:, 0]).max()] for b in (tv[np.abs(tv[:, 1] - y) < .03] for y in ys)]), 1.5, 0, False)


def round_trunk(q):
    """the angle around the trunk, so that a diamond is as wide at the side as in front: the mean of the angle seen from the middle and the one on an ellipse"""
    lo, hi, ax = (np.interp(q[..., 1], ys, girth[:, k]) for k in range(3)); z = q[..., 2] - (lo + hi) / 2
    return (np.arctan2(q[..., 0], z) + np.arctan2(q[..., 0] / ax, z / ((hi - lo) / 2))) / 2


cloth(trunk, (0, .5, 1, .5), round_trunk(q), (q[..., 1] - TY0) / (TY1 - TY0))
LY1 = legs[..., 4].max() + .005; AL = np.linalg.norm(J['hand_l'] - J['upperarm_l'])
for s, m in ((1, 'l'), (-1, 'r')):
    fl = legs[legs[..., 3].mean(1) * s > 0]; q = fl[..., 3:6]; a, b = J[f'thigh_{m}'], J[f'foot_{m}']; c = b + ((q[..., 1] - b[1]) / (a[1] - b[1]))[..., None] * (a - b)
    cloth(fl, (0, 0, .5, .5), np.arctan2((q[..., 0] - c[..., 0]) * s, q[..., 2] - c[..., 2]), q[..., 1] / LY1)
    fa = arms[arms[..., 3].mean(1) * s > 0]; q = fa[..., 3:6] - J[f'upperarm_{m}']; ax = unit(J[f'hand_{m}'] - J[f'upperarm_{m}']); t = q @ ax; r = q - t[..., None] * ax
    e2 = unit(np.array([0, 0, 1.]) - ax * ax[2]); e1 = np.cross(e2, ax) * s
    cloth(fa, (.5, 0, .25, .5), np.arctan2(r @ e1, r @ e2), (t / AL - AT0) / (AT1 - AT0))


def frill(c, up, e1, inner, wide, pleats, deep, w, layers=1):
    """pleated linen around a neck or a wrist: `inner` is the radius for every corner around"""
    e2 = np.cross(e1, up); cols = len(inner); ph = np.linspace(0, TAU, cols); rr = np.linspace(0, 1, 4)[:, None]
    for k in range(layers):
        rad = inner[None] + rr * (wide - .018 * k); h = .012 * (1 - k) - .012 * rr ** 2 + (deep * (.18 + .82 * rr)) * np.sin(pleats * ph + PI * k)[None]
        p = c + (np.cos(ph)[:, None] * e2 + np.sin(ph)[:, None] * e1)[None] * rad[..., None] + up * h[..., None]
        suit.add(p, quads(4, cols), swatch('white', 4 * cols), w(4 * cols))


def around(c, up, e1, pts, cols):
    """the widest reach of some points in every direction around an axis"""
    e2 = np.cross(e1, up); rel = pts - c; ang = np.arctan2(rel @ e1, rel @ e2); rad = np.hypot(rel @ e1, rel @ e2); ph = np.linspace(0, TAU, cols)
    r = np.array([rad[np.abs((ang - p + PI) % TAU - PI) < .4].max(initial=0) for p in ph]); r = np.where(r > 0, r, r.max()); r = gauss(r[:-1], cols / 40, 0, True)
    return np.append(r, r[0])


ring = P[(np.abs(NECKW - .5) < .25) & (P[:, 1] > J['spine_03'][1])]; C0 = ring.mean(0); up = np.linalg.svd(ring - C0)[2][2]; up = up * np.sign(up[1]); e1 = unit(np.cross(up, [0, 0, 1.]))
frill(C0, up, e1, around(C0, up, e1, ring, 133) + .004, .082, 22, .021, lambda n: bone(n, 'spine_03', 'neck_01'), 2)
for s, m in ((1, 'l'), (-1, 'r')):
    a, b = J[f'lowerarm_{m}'], J[f'hand_{m}']; ax = unit(b - a); c = b - ax * .012; e1 = unit(np.cross(ax, [0, 0, 1.]))
    wrist = P[(ARMW > .5) & (P[:, 0] * s > 0) & (np.abs((P - c) @ ax) < .012)]
    frill(c, ax, e1, around(c, ax, e1, wrist, 55) + .003, .026, 9, .009, lambda n, m=m: bone(n, f'lowerarm_{m}'))

# ---------------------------------------------------------------- shoes: soft, pointed, the point turned up; a shaft around the ankle takes the leg of the costume
for s, m in ((1, 'l'), (-1, 'r')):
    foot = part(f'foot_{m}', f'ball_{m}') > .5; Fp = P[foot]; lower = part(f'foot_{m}', f'ball_{m}', f'calf_{m}') > .5; tree = surface(lower); F = J[f'foot_{m}']
    fwd = unit((J[f'ball_{m}'] - F) * [1, 0, 1]); side = np.array([fwd[2], 0, -fwd[0]]); along = (Fp - F) @ fwd; a = np.linspace(0, TAU, 15); dirs = np.sin(a)[:, None] * side + np.cos(a)[:, None] * [0, 1., 0]
    far = np.where(dirs[:, 1] > .05, np.minimum(.2, .036 / np.maximum(dirs[:, 1], .05)), .2); rows, mids = [], []       # under the leg nothing is looked for above the instep
    for l in np.linspace(along.min() + .006, along.max() - .006, 9):
        w = (Fp[np.abs(along - l) < .012] - F) @ side; c = F * [1, 0, 1] + fwd * l + side * (w.min() + w.max()) / 2 + [0, .014, 0]
        p = c + dirs * (mend(reach(tree, c, dirs, far)) + .006)[:, None]; p[:, 1] = np.maximum(p[:, 1], -.003); rows.append(p); mids.append(c)
    last, c = rows[-1], rows[-1].mean(0); heel = rows[0].mean(0) - fwd * .008
    for k, d, h in ((.72, .030, .004), (.45, .060, .016), (.24, .085, .036), (.10, .100, .058), (0, .106, .072)): rows.append(c + (last - c) * k + fwd * d + [0, h, 0]); mids.append(c + fwd * d + [0, h, 0])
    rows = np.array([np.tile(heel, (15, 1))] + rows); mids = np.array([heel] + mids); tint = swatch('red' if s > 0 else 'green', 400)
    suit.add(rows, quads(len(rows), 15), tint[:rows.size // 3], near(rows.reshape(-1, 3), foot), out=rows - mids[:, None])
    hs = np.linspace(.03, F[1] + .04, 5); b = np.linspace(0, TAU, 17); out = np.stack([np.sin(b), 0 * b, np.cos(b)], -1)
    r = np.array([mend(reach(tree, np.array([F[0], h, F[2]]), out, .2)) for h in hs]); r = gauss(r[:, :-1], 1, 1, True); r = np.concatenate([r, r[:, :1]], 1) + .007
    p = np.stack([F[0] + out[:, 0] * r, hs[:, None] + 0 * r, F[2] + out[:, 2] * r], -1); suit.add(p, quads(5, 17), tint[:85], near(p.reshape(-1, 3), lower), out=np.broadcast_to(out, p.shape))

# ---------------------------------------------------------------- the cap: close around the skull, over the ears, down to the nape; two long points with bells
HEAD = NO['head']; on = W[:, HEAD] > .5; brow = co(bpy.data.objects['m_brows'])[:, 1].mean()
skull = P[on & (P[:, 1] > brow)]; zf, zb = skull[:, 2].max(), skull[:, 2].min()
MID = np.array([0, brow + .012, (zf + zb) / 2 - .008]); head = BVHTree.FromPolygons(P.tolist(), T[(W[T, HEAD] > .3).all(1)].tolist())
back = np.array([0, .30, -.954]); right = np.array([1., 0, 0]); over = np.cross(back, right); over = over if over[1] > 0 else -over
way = lambda a, q: np.cos(q)[..., None] * back + np.sin(q)[..., None] * (np.cos(a)[..., None] * over + np.sin(a)[..., None] * right)
HC = 49; ph = np.linspace(0, TAU, HC)                                         # 0 = over the crown to the brow, half a turn = down the nape
far = np.radians(np.interp(np.degrees(np.minimum(ph, TAU - ph)), [0, 30, 60, 90, 110, 130, 150, 180], [150, 146, 127, 110, 110, 106, 90, 74]))
rows = np.concatenate([[0], np.linspace(.08, 1, 12)]); D = way(ph[None], far[None] * rows[:, None])
R = reach(head, MID, D, .3); R = np.where(np.isnan(R), np.nanmean(R, 1, keepdims=True), R); R = np.where(np.isnan(R), np.nanmean(R), R)
widest = np.max([np.roll(R[:, :-1], k, 1) for k in (-1, 0, 1)], 0); R = np.maximum(R[:, :-1] + .004, gauss(gauss(widest, 1.1, 1, True), .8, 0, False) + .006); R[0] = R[0].mean(); R = np.concatenate([R, R[:, :1]], 1)
C = MID + D * R[..., None]
for lo, hi, k in ((0, 25, 'green'), (24, 49, 'red')):
    g = C[:, lo:hi]; cap.add(g, quads(len(rows), hi - lo), swatch(k, g.size // 3), bone(g.size // 3, 'head'), out=g - MID)
g = np.array([C[-2] + D[-2] * .002, (C[-2] + C[-1]) / 2 + D[-1] * .007, C[-1] + D[-1] * .007, C[-1] - D[-1] * .004])        # a rolled rim
cap.add(g, quads(4, HC), swatch('yellow', 4 * HC), bone(4 * HC, 'head'), out=g - MID)
bez = lambda p, t: p[0] * (1 - t[:, None]) ** 2 + 2 * p[1] * t[:, None] * (1 - t[:, None]) + p[2] * t[:, None] ** 2
JOINT = {}
for s, m in ((1, 'l'), (-1, 'r')):
    d0 = unit([s * .55, .80, -.10]); line = np.array([MID + d0 * (float(reach(head, MID, d0, .3)) - .02), MID + [s * .23, .29, -.03], MID + [s * .31, .03, 0]])
    t = np.linspace(0, 1, 15); c = bez(line, t); g = unit(np.gradient(c, axis=0)); x = unit(np.cross(g, [0, 0, 1.])); y = np.cross(g, x); a = np.linspace(0, TAU, 11)
    rad = np.interp(t, [0, .25, .6, 1], [.064, .046, .026, .011]); p = c[:, None] + (np.cos(a)[None, :, None] * x[:, None] + np.sin(a)[None, :, None] * y[:, None]) * rad[:, None, None]
    tt = np.repeat(t, 11); w = np.zeros((len(tt), len(NAMES))); w[:, HEAD] = 1 - smooth(.10, .40, tt); w[:, NAMES.index(f'x_tip_{m}')] = smooth(.50, .82, tt); w[:, NAMES.index(f'x_point_{m}')] = 1 - w.sum(1)
    cap.add(p, quads(15, 11), swatch('green' if s > 0 else 'red', len(tt)), w, out=p - c[:, None])
    lat = np.linspace(0, PI, 7)[:, None, None]; bell = c[-1] + g[-1] * .017 + .021 * (np.sin(lat) * (np.cos(a)[None, :, None] * x[-1] + np.sin(a)[None, :, None] * y[-1]) + np.cos(lat) * g[-1])
    cap.add(bell, quads(7, 11), swatch('gold', 77), bone(77, f'x_tip_{m}'), out=bell - (c[-1] + g[-1] * .017))
    JOINT[m] = bez(line, np.array([.22, .60]))

# ---------------------------------------------------------------- pictures
n = 1024; Vg, Ug = (np.mgrid[0:n, 0:n] + .5) / n; fine = noise(n, .6)
RED, YELLOW, GREEN, BLACK, THREAD, GAP = (.80, .07, .10), (.98, .79, .05), (.10, .55, .22), (.055, .055, .065), (.93, .89, .78), (.10, .08, .08)
TRI = np.array([RED, YELLOW, GREEN])
def dice(i, j): x = np.sin(i * 12.9898 + j * 78.233) * 43758.5453; return x - np.floor(x)


def motley(A, B, turn, first=0):
    """Diamonds: A counts them around the limb (`turn` to a whole turn), B up it. No two neighbours share a colour, and no seam quite closes."""
    a, b = A + B, A - B; ia, ib = np.floor(a), np.floor(b); k1, k2 = ia - ib, np.mod(ia, turn)                    # the same again after a whole turn
    fa, fb = a - ia + (dice(k1, k2) - .5) * .05, b - ib + (dice(k2, k1) - .5) * .05; gap = .025 + .06 * dice(k1 + 7, k2 + 3)
    ea, eb = np.minimum(fa, 1 - fa), np.minimum(fb, 1 - fb); e = np.minimum(ea, eb); whole = smooth(gap - .008, gap + .008, e)
    stitch = (np.mod(np.where(ea < eb, fb, fa) * 5, 1) < .24) & (e < gap + .05)                                    # large stitches hold what does not meet
    c = TRI[np.mod(ia + ib + np.floor(ib / 2) + first, 3).astype(int)] * (.80 + .20 * smooth(gap, gap + .16, e))[..., None]
    return mix(mix(GAP, c, whole), THREAD, stitch * .95), 2.2 * smooth(gap, gap + .14, e) * whole + 1.2 * stitch


B = (Vg - .5) * 2 * (TY1 - TY0) / HT; col, hgt = motley(Ug * 12, B, 12)
# the black patch: over one diamond and a bit of its neighbours, sewn on askew
A0, B0 = (.55 / TAU + .5) * 12, (waist + .045 - TY0) / HT; da, db = Ug * 12 + B - np.floor(A0 + B0) - .5, Ug * 12 - B - np.floor(A0 - B0) - .5
ra, rb = da * .985 + db * .17, db * .985 - da * .17; pm = np.maximum(np.abs(ra), np.abs(rb)); patch = smooth(.74, .70, pm)
sewn = (pm > .56) & (pm < .65) & (np.mod(np.where(np.abs(ra) > np.abs(rb), rb, ra) * 4.5 + .2, 1) < .58)
col = mix(mix(col, np.array(BLACK) * (.7 + .8 * fine)[..., None], patch), THREAD, sewn * 1.); hgt = hgt * (1 - patch) + 3.4 * patch + 1.4 * sewn
for zone, (c, h) in (((Vg < .5) & (Ug < .5), motley((Ug / .5 - PAD) / (1 - 2 * PAD) * 6, Vg / .5 * LY1 / HL, 6, 1)), ((Vg < .5) & (Ug >= .5), motley(((Ug - .5) / .25 - PAD) / (1 - 2 * PAD) * 6, (Vg / .5 * (AT1 - AT0) + AT0) * AL / HA, 6, 2))):
    col[zone], hgt[zone] = c[zone], h[zone]
plain = (Vg < .5) & (Ug >= .75); strip = np.clip(np.floor(Vg * 16), 0, 7).astype(int)
col[plain] = np.array([RED, GREEN, YELLOW, (.95, .94, .90), (.93, .68, .22), BLACK, BLACK, BLACK])[strip][plain]; hgt[plain] = 0
col *= (.90 + .20 * fine)[..., None]
half = lambda a: a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, *a.shape[2:]).mean((1, 3))
gold = (plain & (strip == SW['gold']))[::4, ::4]
M = {'motley': material('motley', np.clip(col, 0, 1), relief(half(hgt + fine * 1.2), 1.1), np.where(gold, .32, .80), np.where(gold, .92, 0.), glow=.10, both=True)}

# the face: every texel of the skin knows where on the head it lies, so the paint is a matter of place
a = load('skin.jpg')[..., :3]; n = a.shape[0]; eyes = co(bpy.data.objects['m_eyes']); ex, ey, ez = np.abs(eyes[:, 0]).mean(), eyes[:, 1].mean(), eyes[:, 2].max()
teeth = co(bpy.data.objects['m_teeth']); ym = teeth[:, 1].mean(); at = np.full((n, n, 3), np.nan)
PT = P[T]
for i in np.flatnonzero(on[T].all(1) & (PT[..., 2].min(1) > MID[2]) & (PT[..., 1].min(1) > ym - .06)):
    uv, p = TUV[i] * n - .5, PT[i]
    x0, x1, y0, y1 = int(max(0, uv[:, 0].min())), int(min(n - 1, uv[:, 0].max() + 1)), int(max(0, uv[:, 1].min())), int(min(n - 1, uv[:, 1].max() + 1)); d = (uv[1, 1] - uv[2, 1]) * (uv[0, 0] - uv[2, 0]) + (uv[2, 0] - uv[1, 0]) * (uv[0, 1] - uv[2, 1])
    if x1 < x0 or y1 < y0 or abs(d) < 1e-12: continue
    X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); l0 = ((uv[1, 1] - uv[2, 1]) * (X - uv[2, 0]) + (uv[2, 0] - uv[1, 0]) * (Y - uv[2, 1])) / d; l1 = ((uv[2, 1] - uv[0, 1]) * (X - uv[2, 0]) + (uv[0, 0] - uv[2, 0]) * (Y - uv[2, 1])) / d; l2 = 1 - l0 - l1
    k = (l0 >= -.05) & (l1 >= -.05) & (l2 >= -.05); at[Y[k], X[k]] = l0[k, None] * p[0] + l1[k, None] * p[1] + l2[k, None] * p[2]
X, Y, Z = np.nan_to_num(at[..., 0], nan=9), np.nan_to_num(at[..., 1], nan=9), np.nan_to_num(at[..., 2], nan=-9); dx, dy = np.abs(X) - ex, Y - ey
val = np.hypot(dx / .036, (dy - .006 - .24 * np.maximum(dx, 0)) / .024); val = np.minimum(val, np.where(np.abs(X) < ex, np.abs(dy - .005) / .014, 9))      # an almond around each eye, drawn up outside, joined over the nose
lum = a @ [.3, .5, .2]; grain = np.clip(lum / np.maximum(blur(lum, 6), .05), .8, 1.15)[..., None]
a = mix(a, np.array([.97, .96, .93]) * grain, smooth(1.05, .95, val) * .97); a = mix(a, (.07, .06, .08), smooth(.97, 1.03, val) * smooth(1.16, 1.09, val) * .9)
red = a[..., 0] - a[..., 1]; usual = np.median(red[(val > 1.4) & (X < 1)]); lips = smooth(1.1, .8, np.hypot(X / .030, (Y - ym) / .014)) * (Z > ez - .03) * smooth(usual + .03, usual + .08, red); a = mix(a, (.78, .05, .10), lips * .85)
a = mix(a, (.90, .16, .20), smooth(1, .7, np.hypot(dx - .012, dy + .045) / .0105) * (Z > ez - .04) * .8)                                                  # a dot of rouge on each cheek
M['skin'] = material('skin', np.clip(a, 0, 1), None, .55, 0.)
M['eyes'] = material('eyes', half(load('eyes.png')[..., :3]), None, .12, 0.)
b = load('brows.webp'); b[..., :3] = (.10, .07, .06); b[..., 3] = np.clip(b[..., 3] * 1.8, 0, 1); M['brows'] = material('brows', b, None, .7, 0., alpha='BLEND', both=True)
b = load('lashes.webp'); b[..., :3] = .02; M['lashes'] = material('lashes', b, None, .6, 0., alpha='BLEND', both=True)
M['teeth'] = material('teeth', load('teeth.jpg')[..., :3], None, .3, 0.)
print('pictures drawn')

# ---------------------------------------------------------------- putting her together
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT'); ref = arm.data.edit_bones['head'].matrix.to_3x3()
def new_bone(name, parent, at):
    b = arm.data.edit_bones.new(name); b.head = (0, 0, 0); b.tail = (0, 0, .08); m = ref.to_4x4(); m.translation = Vector((at[0], -at[2], at[1])); b.matrix = m; b.parent = arm.data.edit_bones[parent]
for m in 'lr': new_bone(f'x_point_{m}', 'head', JOINT[m][0]); new_bone(f'x_tip_{m}', f'x_point_{m}', JOINT[m][1])
bpy.ops.object.mode_set(mode='OBJECT')
for s, m in ((1, 'l'), (-1, 'r')): arm.pose.bones[f'x_point_{m}']['swing'] = [2.5, 0., 4. * s, 2.3, .0]; arm.pose.bones[f'x_tip_{m}']['swing'] = [4., 0., 7. * s, 2.3, .18]

made = [suit.make('m_suit', M['motley']), cap.make('m_x_cap', M['motley'])]
for name in ('skin', 'eyes', 'brows', 'lashes', 'teeth'):
    me = bpy.data.objects[f'm_{name}'].data; me.materials.clear(); me.materials.append(M[name])


def drop(o, doomed):
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[f for f in b.faces if doomed(f)], context='FACES'); b.to_mesh(o.data); b.free()


v = unit(P - MID); q = np.arccos(np.clip(v @ back, -1, 1)); a = np.arctan2(v @ right, v @ over) % TAU; scalp = on & (q < np.interp(a, ph, far) * .93)
gone = dressed | (FOOTW >= .5) | scalp; drop(skin, lambda f: all(gone[v.index] for v in f.verts))
for g in [g for g in skin.vertex_groups if g.name not in NO]: skin.vertex_groups.remove(g)
bpy.ops.object.select_all(action='DESELECT'); skin.select_set(True); bpy.context.view_layer.objects.active = skin
skin.data.polygons.foreach_set('use_smooth', np.ones(len(skin.data.polygons), bool))
if skin.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
eyes = bpy.data.objects['m_eyes']; uvs = eyes.data.uv_layers[0].data; lens = {p.index for p in eyes.data.polygons if all(uvs[i].uv[0] > .86 and uvs[i].uv[1] < .14 for i in p.loop_indices)}; drop(eyes, lambda f: f.index in lens)

# shade in the folds, as colour of the corners; and corners that lie in one place look the same way, so that no seam of the pattern shows as an edge
solid = [skin, *made]; vs, fs, base = [], [], 0
for o in solid:
    p, t = (read(o)[:2]) if o is skin else (co(o), np.array([l.vertices[:] for l in (o.data.calc_loop_triangles() or o.data.loop_triangles)]))
    vs.append(p); fs.append(t + base); base += len(p)
tree = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(fs).tolist()); rays = unit(rng.standard_normal((12, 3)))
for o, p, t in zip(solid, vs, fs):
    t = t - t.min(); keys = {}; same = np.array([keys.setdefault(tuple(np.round(x, 5)), i) for i, x in enumerate(p)]); nn = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(nn, same[t[:, k]], f)
    nn = unit(nn[same])
    if o is not skin: o.data.normals_split_custom_set_from_vertices(np.stack([nn[:, 0], -nn[:, 2], nn[:, 1]], -1).tolist())
    light = np.zeros(len(p))
    for i in range(len(p)):
        if same[i] != i: continue
        s = 0.
        for r in rays:
            d = unit(r + nn[i] * 1.05); hit = tree.ray_cast(Vector(p[i] + nn[i] * .003), Vector(d), .09)[3]; s += 1 if hit is None else hit / .09
        light[i] = s / len(rays)
    k = smooth(.10, .92, light[same])[:, None]; col = np.array([.30, .26, .30]) * (1 - k) + k
    at = o.data.color_attributes.new('Shade', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel()); o.data.color_attributes.active_color = at
    print(o.name, len(p), 'corners', len(t), 'triangles', 'light', round(float(light[same].mean()), 2))

for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(WORK / 'farbenspiel_raw.glb'), export_format='GLB', export_yup=True, export_extras=True, export_attributes=True, export_animations=False, export_morph=True, export_morph_normal=False,
                          export_image_format='WEBP', export_image_quality=82, export_vertex_color='ACTIVE', export_influence_nb=4)
print('written', os.path.getsize(WORK / 'farbenspiel_raw.glb') // 1024, 'KB')

if 'look' in sys.argv:
    sc = bpy.context.scene; sc.render.engine = next(e for e in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT') if e in {i.identifier for i in type(sc.render).bl_rna.properties['engine'].enum_items} or e == 'BLENDER_EEVEE')
    for m in (M['motley'], M['skin']):                                      # Blender does not multiply the shade by itself
        t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); src = b.inputs['Base Color'].links[0].from_socket
        a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Shade'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; t.links.new(src, x.inputs[6]); t.links.new(a.outputs[0], x.inputs[7]); t.links.new(x.outputs[2], b.inputs['Base Color'])
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.32, .34, .40, 1)
    for pos, tint, e in (((2.5, -3, 3), (1, .95, .9), 260), ((-3, 2.5, 2.4), (.8, .9, 1), 200), ((-2.5, -3, 1.2), (1, 1, 1), 120)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.color, l.size = e, tint, 1.5; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; sc.render.resolution_y = 760; sc.render.resolution_x = 460
    for name, at, to in (('front', (0, -4.4, 1.1), (0, 0, .95)), ('back', (1.6, 4.1, 1.3), (0, 0, .95)), ('face', (.22, -.95, 1.62), (0, -.03, 1.56))):
        cam.location = at; cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 62; sc.render.filepath = str(WORK / f'look-{name}.png'); bpy.ops.render.render(write_still=True)
