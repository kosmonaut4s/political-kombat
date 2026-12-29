"""Marionetta Linientreu, the marionette that cut her own strings: head, hands and the body under the dress come from base.py, the turned limbs
with their ball joints, the carved bob, the dress with its bow, the cut strings, the control cross and all pictures are made here.

    blender -b -P tools/characters/heroes/linientreu.py [-- look]     writes <work>/linientreu/linientreu_raw.glb; `look` renders it to <work>/linientreu/look-*.png

Everything is worked out in the space of the game (metres, y up, she looks along +z) and turned into Blender's only when a mesh is made.
"""
import math, os, sys
from pathlib import Path
import bmesh, bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get('PK_HEROES') or (HERE / '.work').read_text(encoding='utf-8').strip()) / 'linientreu'
(WORK / 'tmp').mkdir(exist_ok=True)
rng = np.random.default_rng(1949)
PI, TAU = math.pi, math.tau
PORCELAIN, CREAM, RED, TEAL, INK = (.97, .91, .86), (.95, .88, .79), (.80, .11, .20), (.06, .40, .44), (.15, .08, .07)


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


def mix(a, b, k): return np.asarray(a) * (1 - np.asarray(k)[..., None]) + np.asarray(b) * np.asarray(k)[..., None]


def picture(name, a):
    a = np.atleast_3d(a); h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=a.shape[2] == 4)
    rgba = np.ones((h, w, 4), np.float32); rgba[..., :a.shape[2]] = np.clip(a, 0, 1)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = str(WORK / 'tmp' / f'{name}.png'); im.file_format = 'PNG'; im.save(); im.pack()
    return im


def stroke(h, pts, width, height):
    """a line through points given in pixels"""
    H, W = h.shape; pts = np.asarray(pts, float)
    for i in range(len(pts) - 1):
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]; r = width + 1
        a, b, c, d = int(max(0, min(x0, x1) - r)), int(min(W, max(x0, x1) + r + 2)), int(max(0, min(y0, y1) - r)), int(min(H, max(y0, y1) + r + 2))
        if a >= b or c >= d or math.hypot(x1 - x0, y1 - y0) > 60: continue                       # the line would cross a seam of the picture
        X, Y = np.arange(a, b)[None], np.arange(c, d)[:, None]; dx, dy = x1 - x0, y1 - y0
        t = np.clip(((X - x0) * dx + (Y - y0) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
        h[c:d, a:b] = np.maximum(h[c:d, a:b], height * np.clip((1 - np.hypot(X - x0 - t * dx, Y - y0 - t * dy) / width) * 3, 0, 1))


def material(name, colour, rough, alpha=None, both=False):
    """plain PBR in the form the exporter knows: nothing shines by itself and nothing is of metal"""
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = not both and alpha is None
    t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    if isinstance(colour, tuple): b.inputs['Base Color'].default_value = (*[c ** 2.2 for c in colour], 1)
    else:
        c = t.nodes.new('ShaderNodeTexImage'); c.image = picture(name, colour); t.links.new(c.outputs[0], b.inputs['Base Color'])
        if alpha: t.links.new(c.outputs[1], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, 0
    return m


def photo(name, step=1):
    im = bpy.data.images.load(str(WORK / 'tex' / name)); a = np.zeros(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)[::step, ::step].astype(float)


# ---------------------------------------------------------------- the body
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(WORK / 'base.glb'), bone_heuristic='BLENDER')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
BONES = [b.name for b in arm.data.bones]; NO = {b: i for i, b in enumerate(BONES)}
NAMES = BONES + ['x_cross', 'x_string_hand_l', 'x_string_hand_r', 'x_string_knee_l', 'x_string_knee_r']
game = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
J = {b.name: game(np.array(arm.matrix_world @ b.head_local)) for b in arm.data.bones}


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
HANDS, FEET, HEAD = part('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'), part('foot', 'ball'), part('head', 'neck')
ARMS, LEGS = part('upperarm', 'lowerarm') + HANDS, part('thigh', 'calf') + FEET
keys = {}; same = np.array([keys.setdefault(tuple(np.round(x, 5)), i) for i, x in enumerate(P)])           # the same on both sides of a seam
N = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); [np.add.at(N, same[T[:, k]], f) for k in range(3)]
N = N[same]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def surface(mask): return BVHTree.FromPolygons(P.tolist(), T[mask[T].all(1)].tolist())


TORSO = surface((ARMS < .45) & (HEAD < .5))
every = KDTree(len(P)); [every.insert(p, i) for i, p in enumerate(P)]; every.balance()


def near(q):
    """weights of the body around every point"""
    q = np.asarray(q, float).reshape(-1, 3); out = np.zeros((len(q), len(BONES)))
    for i, p in enumerate(q):
        for _, j, d in every.find_n(p, 6): out[i] += W[j] / (d + .004) ** 2
    return out / out.sum(1, keepdims=True)


def bone(n, name): w = np.zeros((n, len(NAMES))); w[:, NAMES.index(name)] = 1; return w


def make(name, pos, faces, uv, w, mat):
    """a skinned mesh from arrays; at most four bones for every corner"""
    me = bpy.data.meshes.new(name); me.from_pydata(np.stack([pos[:, 0], -pos[:, 2], pos[:, 1]], -1).tolist(), [], [f for f in faces])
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
        s.p.append(p); s.f += [[int(i) + s.n for i in q] for q in f]; s.uv.append(np.broadcast_to(np.asarray(uv, float), (len(p), 2))); s.w.append(np.broadcast_to(w, (len(p), w.shape[-1]))); s.n += len(p)
    def make(s, name, mat): return make(name, np.concatenate(s.p), s.f, np.concatenate(s.uv), np.concatenate([np.pad(w, ((0, 0), (0, len(NAMES) - w.shape[1]))) for w in s.w]), mat)


def quads(rows, cols):
    i = (np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)[None]).ravel(); return np.stack([i, i + 1, i + cols + 1, i + cols], -1)


def reach(tree, c, d, far=.6):
    """how far the surface is away from the point c in the directions d, looked at from outside"""
    c, d = np.broadcast_arrays(np.asarray(c, float), np.asarray(d, float)); out = np.full(c.shape[:-1], np.nan)
    for i in np.ndindex(out.shape):
        h = tree.ray_cast(Vector(c[i] + d[i] * far), Vector(-d[i]), far)
        if h[0] is not None: out[i] = far - h[3]
    return out


def frame(d):
    d = np.asarray(d, float); d = d / np.linalg.norm(d); e = np.cross([0, 0, 1.], d)
    if np.linalg.norm(e) < 1e-3: e = np.array([1., 0, 0])
    e /= np.linalg.norm(e); return d, e, np.cross(d, e)


def ring(d, n):
    """directions around the axis d, as `lathe` goes round"""
    _, e, g = frame(d); ph = np.linspace(0, TAU, n + 1); return np.cos(ph)[:, None] * e + np.sin(ph)[:, None] * g


def lathe(pile, a, b, prof, w, cell, n=12, v=None):
    """turned on the axis from a to b: prof = [(how far along, radius or one radius for every direction)]; v = where in the cell every ring lies"""
    a, b = np.asarray(a, float), np.asarray(b, float); d = frame(b - a)[0]; L = np.linalg.norm(b - a); dirs = ring(b - a, n)
    t = np.array([q[0] for q in prof], float); r = np.stack([np.broadcast_to(np.asarray(q[1], float), n + 1) for q in prof])
    p = (a + d * (t * L)[:, None])[:, None] + r[..., None] * dirs[None]
    if v is None: s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(t) * L, np.diff(r.mean(1))))]); v = s / max(s[-1], 1e-9)
    u0, u1, v0, v1 = cell; uv = np.stack(np.broadcast_arrays((u0 + (u1 - u0) * np.linspace(0, 1, n + 1))[None], (v0 + (v1 - v0) * np.asarray(v, float))[:, None]), -1)
    q = p.reshape(-1, 3); pile.add(q, quads(len(t), n + 1), uv.reshape(-1, 2), w(p) if callable(w) else w if isinstance(w, np.ndarray) else bone(len(q), w), out=q - (a + b) / 2)
    return p


def ball(pile, c, r, w, cell, axis=(0, 1., 0), n=12, m=7):
    c = np.asarray(c, float); d = frame(axis)[0]; th = np.linspace(0, PI, m + 1)
    return lathe(pile, c - d * r, c + d * r, [((1 - math.cos(x)) / 2, r * math.sin(x)) for x in th], w, cell, n, th / PI)


def string(pile, pts, w, r=.0042):
    """a thread through the points; w is a bone or the weights of every point"""
    pts = np.asarray(pts, float); d = np.gradient(pts, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    e = np.array([1., 0, 0]) - d * d[:, :1]; e /= np.linalg.norm(e, axis=1, keepdims=True); g = np.cross(d, e); ph = np.linspace(0, TAU, 5)
    p = pts[:, None] + r * (np.cos(ph)[None, :, None] * e[:, None] + np.sin(ph)[None, :, None] * g[:, None]); u0, u1, v0, v1 = TWINE
    uv = np.stack(np.broadcast_arrays(np.linspace(u0, u1, 5)[None], np.linspace(v0, v1, len(pts))[:, None]), -1)
    pile.add(p.reshape(-1, 3), quads(len(pts), 5), uv.reshape(-1, 2), bone(len(pts) * 5, w) if isinstance(w, str) else np.repeat(w, 5, 0), out=p.reshape(-1, 3) - np.repeat(pts, 5, 0))


# ---------------------------------------------------------------- where everything is
E = read(bpy.data.objects['m_eyes'])[0]; EYE = np.array([np.abs(E[:, 0]).mean(), E[:, 1].mean(), E[:, 2].max()])
BROW, MOUTH = read(bpy.data.objects['m_brows'])[0][:, 1].mean(), read(bpy.data.objects['m_teeth'])[0][:, 1].mean()
hd = W[:, NO['head']] > .5; sk = hd & (P[:, 1] > BROW + .01); TOP, ZF, ZB = P[sk, 1].max(), P[sk, 2].max(), P[sk, 2].min()
CHIN = P[hd & (P[:, 2] > EYE[2] - .05), 1].min(); WIDE = np.abs(P[hd & (P[:, 1] > CHIN + .04), 0]).max()                    # with the ears
tor = (ARMS < .3) & (LEGS < .3); ys = np.linspace(J['pelvis'][1] + .03, J['spine_03'][1], 40)
WY = ys[int(np.argmin([np.abs(P[tor & (np.abs(P[:, 1] - y) < .012), 0]).max() for y in ys]))]                               # the waist
Z0 = P[tor & (np.abs(P[:, 1] - WY) < .012), 2].mean(); NECK = J['neck_01'].copy(); ring_ = (np.abs(P[:, 1] - CHIN + .024) < .012) & (np.abs(P[:, 0]) < .03); NECK[2] = (P[ring_, 2].min() + P[ring_, 2].max()) / 2   # the middle of the neck, not its joint
RHO = np.hypot(P[:, 0] - NECK[0], P[:, 2] - NECK[2])
YH = J['thigh_l'][1] - .42 * np.linalg.norm(J['calf_l'] - J['thigh_l'])                                                       # the hem
along = lambda a, b: (P - J[a]) @ (J[b] - J[a]) / ((J[b] - J[a]) @ (J[b] - J[a]))
print('crown', round(TOP, 3), 'brow', round(BROW, 3), 'eye', EYE.round(3), 'mouth', round(MOUTH, 3), 'chin', round(CHIN, 3), 'wide', round(WIDE, 3), 'waist', round(WY, 3), 'hem', round(YH, 3))
print({k: v.round(3).tolist() for k, v in J.items() if k in ('pelvis', 'spine_03', 'neck_01', 'head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'thigh_l', 'calf_l', 'foot_l')})

# ---------------------------------------------------------------- one picture for everything that is painted: stripes below, eight colours above
n = 512; Yg, Xg = (np.mgrid[0:n, 0:n] + .5) / n; c = np.zeros((n, n, 3)); grain = noise(n, 1.3)
c[:] = mix(np.array(CREAM) * np.ones((n, n, 1)), RED, (Xg * 16 % 1 < .5).astype(float)); c[Yg < .035] = TEAL; c[(Yg > .035) & (Yg < .05)] = CREAM       # the skirt, its hem at the bottom
K = np.minimum((Xg * 8).astype(int), 7); V = (Yg - .5) * 2; up = Yg >= .5
grainy = mix(np.array((.58, .38, .19)) * np.ones((n, n, 1)), (.74, .53, .30), smooth(.1, .9, .5 + .5 * np.sin(V * 34 + grain * 9))) * (.92 + .16 * grain)[..., None]      # rings, as the lathe leaves them
strand = blur(rng.random((1, n)).repeat(n, 0), 1.2); strand = (strand - strand.min()) / np.ptp(strand)
hair = mix(np.array((.035, .03, .04)) * np.ones((n, n, 1)), (.30, .27, .34), np.clip(strand * .55 + .9 * np.exp(-((V - .70) / .07) ** 2) * (.35 + .65 * strand), 0, 1))
for k, col in enumerate((mix(np.array(CREAM) * np.ones((n, n, 1)), RED, (np.abs(V - .5) < .07).astype(float)), grainy, hair, hair, RED, TEAL, (.97, .96, .93),
                         mix(mix(np.array((.84, .77, .62)) * np.ones((n, n, 1)), (.62, .54, .40), ((Xg * 64 + Yg * 96) % 1 < .35).astype(float)), (.86, .63, .20), (V > .5).astype(float)))):
    z = up & (K == k); c[z] = (col if isinstance(col, np.ndarray) else np.array(col) * np.ones((n, n, 1)))[z]
PAINT_M = material('paint', np.clip(c, 0, 1), .42, both=True)
cell = lambda i, j=None, v0=.5, v1=1.: (i / 8 + .014, (j or i + 1) / 8 - .014, v0 + .014, v1 - .014)
PAINT, BARE, HAIR, RASP, BOW, WHITE, TWINE, GOLD, STRIPE = cell(0), cell(1), cell(2, 4), cell(4), cell(5), cell(6), cell(7, None, .5, .75), cell(7, None, .75, 1.), (0., 1., .004, .496)
mid = lambda q: ((q[0] + q[1]) / 2, (q[2] + q[3]) / 2)
wood, dress, bits = Pile(), Pile(), Pile()

# ---------------------------------------------------------------- turned limbs: a ball in every joint, a bead with a red ring beside it
for s, m in ((1, 'l'), (-1, 'r')):
    sh, el, wr, hip, kn, an = (J[f'{b}_{m}'] for b in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot'))
    lathe(wood, sh, el, [(.12, .034), (.5, .036), (.82, .031), (.87, .037), (.92, .031), (.97, .022)], f'upperarm_{m}', PAINT, v=[.05, .15, .34, .5, .66, .8])
    ball(wood, el, .037, f'lowerarm_{m}', BARE, el - sh)
    lathe(wood, el, wr, [(.03, .022), (.08, .030), (.13, .036), (.18, .030), (.5, .030), (.82, .024), (.87, .029), (.92, .024), (.97, .018)], f'lowerarm_{m}', PAINT, v=[.8, .66, .5, .34, .15, .34, .5, .66, .8])
    ball(wood, wr, .029, f'hand_{m}', BARE, wr - el)
    lathe(wood, hip, kn, [(.27, .058), (.55, .057), (.82, .045), (.87, .052), (.92, .045), (.97, .03)], f'thigh_{m}', PAINT, 14, [.05, .15, .34, .5, .66, .8])
    ball(wood, kn, .052, f'calf_{m}', BARE, kn - hip, 14)
    lathe(wood, kn, an, [(.03, .03), (.08, .043), (.13, .050), (.18, .043), (.38, .046), (.62, .038), (.82, .029), (.87, .035), (.92, .029), (.98, .022)], f'calf_{m}', PAINT, 14, [.8, .66, .5, .34, .15, .15, .34, .5, .66, .8])
    ball(wood, an, .034, f'foot_{m}', BARE, an - kn)
    # the legs of the bloomers end in a rolled seam around the wood, the puffed sleeves in a cuff
    R = np.nan_to_num(reach(surface(part(f'thigh_{m}') > .35), hip + (kn - hip) * .33, ring(kn - hip, 14), .2), nan=.075)
    lathe(dress, hip, kn, [(.29, R + .003), (.33, R + .011), (.37, R + .004), (.38, R * .72)], near, WHITE, 14)
    ball(dress, sh + [s * .012, -.008, 0], .076, f'upperarm_{m}', (0., .5, .30, .46), el - sh, 16, 8)
    lathe(dress, sh, el, [(.27, .040), (.29, .048), (.34, .048), (.36, .040)], f'upperarm_{m}', BOW, 12)

# ---------------------------------------------------------------- the bob: carved in one piece, cut straight above the brows
C = np.array([0, BROW + .012, (ZF + ZB) / 2]); RX, RY, RZ = WIDE + .008, TOP - BROW + .002, (ZF - ZB) / 2 + .013
TIP = CHIN + .004; cols, rows = 48, 12; th = np.linspace(-PI, PI, cols + 1)                                                   # 0 is the front, the seam at the back
end = BROW + .017 + (TIP - BROW - .017) * smooth(math.radians(48), math.radians(60), np.abs(th))
a = (np.where(end >= C[1], np.arccos(np.clip((end - C[1]) / RY, -1, 1)), PI / 2 + (C[1] - end) / RY))[None] * np.linspace(0, 1, rows + 1)[:, None]
y = np.where(a <= PI / 2, C[1] + RY * np.cos(a), C[1] - (a - PI / 2) * RY); d = np.clip((C[1] - y) / (C[1] - TIP), 0, 1)
k = np.where(a <= PI / 2, np.sin(np.minimum(a, PI / 2)), 1 + .05 * np.sin(PI * d) - .09 * d ** 4)
p = np.stack([RX * k * np.sin(th)[None], y, C[2] + RZ * k * np.cos(th)[None]], -1); p = np.concatenate([p, (p[-1] * [.93, 1, .93] + [0, -.004, C[2] * .07])[None]])  # the cut edge has a thickness
u0, u1, v0, v1 = HAIR; uv = np.stack(np.broadcast_arrays(np.linspace(u0, u1, cols + 1)[None], (v0 + (v1 - v0) * np.append(np.linspace(0, .97, rows + 1), 1)[::-1])[:, None]), -1)
uv[..., 1] = v0 + (v1 - v0) * np.clip((p[..., 1] - TIP + .006) / (TOP + .02 - TIP), 0, 1)                                          # the shine lies level around the head
wood.add(p.reshape(-1, 3), quads(rows + 2, cols + 1), uv.reshape(-1, 2), bone(p.shape[0] * p.shape[1], 'head'), out=p.reshape(-1, 3) - (C - [0, .05, 0]))
BOB = lambda yy: np.array([0, yy, C[2] - RZ * (1 + .05 * math.sin(PI * (C[1] - yy) / (C[1] - TIP)) - .09 * ((C[1] - yy) / (C[1] - TIP)) ** 4)])   # its back below the widest ring

# ---------------------------------------------------------------- the dress: a bodice like a second skin, a stiff striped bell, collar, sash and buttons
bod = lambda margin: (ARMS < .5 - margin * 8) & (P[:, 1] > WY - .05 + margin) & ((RHO > .058 + margin) | (P[:, 1] < NECK[1] - .07)) & (LEGS < .3) & (HEAD < .5)
ft = T[bod(0)[T].all(1)]; ids = np.unique(ft); new = np.full(len(P), -1); new[ids] = np.arange(len(ids))
q = P[ids] + N[ids] * .007; e = new[ft]; flat = (smooth(WY + .09, WY + .13, q[:, 1]) * smooth(WY + .25, WY + .20, q[:, 1]) * smooth(.1, .5, N[ids][:, 2]))[:, None]
area = np.zeros(len(q)); np.add.at(area, e.ravel(), np.repeat(np.linalg.norm(np.cross(q[e[:, 1]] - q[e[:, 0]], q[e[:, 2]] - q[e[:, 0]]), axis=1), 3))
on = np.flatnonzero(flat[:, 0] > 0); k = np.exp(-((q[on, None] - q[None]) ** 2).sum(-1) / (2 * .024 ** 2)) * area[None]   # by distance and not by edges: the body is meshed finely where it is not even
q[on] += flat[on] * (k @ q / k.sum(1, keepdims=True) - q[on])                                                         # a turned chest: the front of the bodice is one even curve
dress.add(q, e, mid(RASP), W[ids])
t = np.linspace(-PI, PI, 49); lies = surface((ARMS < .45) & (P[:, 1] < CHIN - .01))                                           # the collar lies on shoulders and chest, its edge in scallops


def lay(r, x, off):
    h = lies.ray_cast(Vector((NECK[0] + r * math.sin(x) + 2e-4, CHIN - .012, NECK[2] + r * math.cos(x))), Vector((0, -1., 0)), .4)       # not exactly along the seam in her middle
    return None if h[0] is None or h[0][1] < NECK[1] - .14 or h[1][1] < -.1 else np.array(h[0]) + np.array(h[1]) * off     # else it fell into the neck


p = np.zeros((5, 49, 3))
for i, x in enumerate(t):
    far = .108 + .008 * math.cos(12 * x)
    while lay(far, x, 0) is None and far > .06: far *= .95                                                         # the chest is not as deep as the shoulders are wide
    if lay(far, x, 0) is None: sys.exit(f'the collar finds no shoulder at {math.degrees(x):.0f} degrees')
    close = far
    while close > .03 and lay(close - .003, x, 0) is not None: close -= .003                                       # as far in as there is a shoulder: there the neck begins
    for k, (r, off) in enumerate(((0, .009), (.2, .015), (.5, .016), (.8, .016), (1, .017))): p[k, i] = lay(far + (close - far) * r, x, off)
for k, w in ((4, (1, 2, 3, 2, 1)), (3, (1, 2, 3, 2, 1)), (2, (1, 2, 1))): q = sum(np.roll(p[k, :-1], j - len(w) // 2, 0) * w[j] for j in range(len(w))) / sum(w); p[k] = np.concatenate([q, q[:1]])   # an even edge around the neck
dress.add(p.reshape(-1, 3), quads(5, 49), mid(BOW), near(p), out=np.broadcast_to([0, 1., 0], (245, 3)))
a, b = np.array([0, WY, Z0]), np.array([0, YH, Z0]); cols, rows = 64, 8; ph = np.linspace(0, TAU, cols + 1); s = np.linspace(0, 1, rows); f = np.sin(s * PI / 2) ** .85
rw = np.nan_to_num(reach(TORSO, a, ring(b - a, cols)), nan=.13) + .012; hem = 1 / np.hypot(np.cos(ph) / .25, np.sin(ph) / .23)   # goes round from her left over the front


def hangs(p):
    """the waist as the body moves, the hem with the thighs: much in front, where the knees come up, little behind"""
    front = .22 + .56 * smooth(-.3, .5, np.sin(ph)); left = smooth(-.75, .75, np.cos(ph)); legs = np.zeros((cols + 1, len(BONES)))
    legs[:, NO['thigh_l']], legs[:, NO['thigh_r']], legs[:, NO['pelvis']] = left * front, (1 - left) * front, 1 - front
    k = (smooth(.05, 1, s) ** 1.2)[:, None, None]; return (near(p[0])[None] * (1 - k) + legs[None] * k).reshape(-1, len(BONES))


lathe(dress, a, b, [(s[i], rw * (1 - f[i]) + hem * f[i] * (1 + .045 * f[i] * np.cos(16 * ph - PI / 2))) for i in range(rows)], hangs, STRIPE, cols, 1 - s)
sash = ring([0, 1., 0], 32); rs = lambda y: np.nan_to_num(reach(TORSO, a + [0, y, 0], sash), nan=.13)
lathe(dress, a - [0, .008, 0], a + [0, .05, 0], [(0, rs(-.008) + .021), (.45, rs(.018) + .023), (1, rs(.05) + .011)], near, BOW, 32)
for yy in (WY + .07, WY + .125, WY + .18):
    q = np.array([0, yy, Z0 + reach(TORSO, [0, yy, Z0], [0, 0, 1.]) + .009]); ball(dress, q, .012, near(q), GOLD, (0, 0, 1.), 8, 4)

# ---------------------------------------------------------------- what is no part of the body: the bow, the cut strings and the cross they once hung from
back = float(reach(TORSO, a, [0, 0, -1.])); B = np.array([0, WY + .01, Z0 - back]); wb = near(B)
for s in (1, -1):
    u = np.linspace(0, 1, 17); x = s * (.02 + .20 * np.sin(PI * u)); z = -.06 - .042 * np.sin(TAU * u); hh = .012 + .064 * np.sin(PI * u) ** .55 * (1 - .5 * np.sin(PI * u) ** 8)
    p = np.stack([B + np.stack([x * (1.05 if k == 0 else 1), .32 * np.abs(x) + k * hh, z * (1.12 if k == 0 else 1)], -1) for k in (-1, 0, 1)])
    bits.add(p.reshape(-1, 3), quads(3, 17), mid(BOW), wb)
    u = np.linspace(0, 1, 6); gap = (np.interp(-PI / 2, ph - TAU, hem) - back) * np.sin(u * .7 * PI / 2) ** .85                     # how far the skirt stands out there
    z = -(.06 * (1 - u) ** 2 + (gap + .034) * (1 - (1 - u) ** 2))
    p = np.stack([B + np.stack([s * (.015 + .07 * u) + e, -.02 - .21 * u - .03 * (e * s > 0) * (u == 1), z], -1) for e in (-.028, .028)])
    bits.add(p.reshape(-1, 3), quads(2, 6), mid(BOW), wb)
ball(bits, B + [0, 0, -.06], .034, wb, BOW, (1., 0, 0), 10, 6)
PIVOT = {}
for s, m in ((1, 'l'), (-1, 'r')):
    wr, el, kn = J[f'hand_{m}'], J[f'lowerarm_{m}'], J[f'calf_{m}']; u = np.linspace(0, 1, 7)[:, None]
    lathe(bits, el, wr, [(.93, .028), (.955, .033), (.98, .028)], f'lowerarm_{m}', TWINE, 8)                                # tied around the wrist
    PIVOT[f'x_string_hand_{m}'] = (f'hand_{m}', wr + [0, -.03, 0]); string(bits, wr + [0, -.028, 0] + u * [s * .012, -.15, .01] + np.sin(u * 5) * [.006, 0, .004], f'x_string_hand_{m}')
    PIVOT[f'x_string_knee_{m}'] = (f'calf_{m}', kn + [0, .01, .05]); string(bits, kn + [0, .012, .05] + u * [s * .008, -.15, .012] + np.sin(u * 5) * [.005, 0, .003], f'x_string_knee_{m}')
    ball(bits, kn + [0, .014, .05], .009, f'calf_{m}', TWINE, n=6, m=4)
# from the crown over the bob and down her back hangs the thread with the cross
a = np.linspace(0, PI / 2, 8); over = np.stack([0 * a, C[1] + (RY + .004) * np.cos(a), C[2] - (RZ + .004) * np.sin(a)], -1); down = np.array([BOB(yy) - [0, 0, .005] for yy in np.linspace(C[1], TIP, 5)[1:]])
HOLD = np.array([.02, J['upperarm_l'][1], Z0 - float(reach(TORSO, [0, J['upperarm_l'][1] - .08, Z0], [0, 0, -1.])) - .045]); PIVOT['x_cross'] = ('spine_03', down[-1])
free = down[-1] + np.linspace(0, 1, 5)[1:, None] * (HOLD - down[-1]); pts = np.concatenate([[over[0] + [0, .02, .004]], over, down, free])
string(bits, pts, np.concatenate([bone(len(pts) - 4, 'head'), bone(4, 'x_cross')]))
ball(bits, over[0] + [0, .004, 0], .010, 'head', TWINE, n=6, m=4)
tilt = lambda v: np.array([v[0] * math.cos(.3) - v[1] * math.sin(.3), v[0] * math.sin(.3) + v[1] * math.cos(.3), v[2]]) + HOLD     # it hangs askew from its upper end
bar = lambda p0, p1: lathe(bits, tilt(p0), tilt(p1), [(0, 0), (0, .010), (1, .010), (1, 0)], 'x_cross', BARE, 6)
bar([0, 0, 0], [0, -.21, 0]); bar([-.11, -.07, -.004], [.11, -.07, -.004]); bar([-.06, -.16, .004], [.06, -.16, .004])
for q in ([-.103, -.07, -.004], [.103, -.07, -.004], [0, -.205, 0], [.055, -.16, .004]):                                 # what is left of the threads
    q = tilt(q); u = np.linspace(0, 1, 4)[:, None]; string(bits, q + u * [.006, -.035 - .05 * rng.random(), .0] + np.sin(u * 4) * [.004, 0, .003], 'x_cross', .0035)

# ---------------------------------------------------------------- the face: porcelain with round red cheeks, painted lashes and the two cuts of the jaw beside the mouth
a = photo('skin.jpg')[..., :3]; a = a.reshape(1024, 2, 1024, 2, 3).mean((1, 3)); n = 1024; Yg, Xg = (np.mgrid[0:n, 0:n] + .5) / n
lum = a @ [.35, .5, .15]; c = np.array(PORCELAIN) * (1 + .10 * np.clip((lum - blur(lum, 18)) * 2.2, -1, 1))[..., None]       # the photograph only lends its soft shadows
red = (a[..., 0] - (a[..., 1] + a[..., 2]) / 2) / (a[..., 0] + .05)
me = skin.data; LL = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', LL); LL = LL.reshape(-1, 3)
UV = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', UV); UV = UV.reshape(-1, 2); faces = np.flatnonzero(hd[T].all(1)); FACE = BVHTree.FromPolygons(P.tolist(), T[faces].tolist())


def seen(x, y):
    """where in the picture of the skin lies what one sees at this place of the face from the front"""
    hit = FACE.ray_cast(Vector((x, y, 1.)), Vector((0, 0, -1.)))
    if hit[0] is None: sys.exit(f'nothing of the face is at {x:.3f}, {y:.3f}')
    i = faces[hit[2]]; q0, q1, q2 = P[T[i]]; v0, v1, v2 = q1 - q0, q2 - q0, np.array(hit[0]) - q0
    den = (v0 @ v0) * (v1 @ v1) - (v0 @ v1) ** 2; v = ((v1 @ v1) * (v2 @ v0) - (v0 @ v1) * (v2 @ v1)) / den; w = ((v0 @ v0) * (v2 @ v1) - (v0 @ v1) * (v2 @ v0)) / den
    return UV[LL[i]].T @ [1 - v - w, v, w]


def patch(x, y, r):
    """the picture around a place of the face, measured in r: 0 in the middle; x to her left, y up"""
    o = seen(x, y); return np.stack([Xg - o[0], Yg - o[1]], -1) @ np.linalg.inv(np.stack([seen(x + .005, y) - o, seen(x, y + .005) - o], 1) * r / .005).T


# a small painted mouth, as dolls have it. The picture is cut between the lips, so each of them is painted from its own middle
q = patch(0, MOUTH + .004, .012); lips = smooth(1., .85, np.hypot((np.abs(q[..., 0]) - .40) / .60, (q[..., 1] + .10) / .50)) * (q[..., 1] > -.36)
q = patch(0, MOUTH - .0055, .012); lips = np.maximum(lips, smooth(1., .8, np.hypot(q[..., 0] / .78, q[..., 1] / .32))); c = mix(c, (.80, .08, .14), lips * .95)
for s in (1, -1): q = patch(s * (EYE[0] + .013), EYE[1] - .034, .0165); c = mix(c, (.90, .17, .22), smooth(1.05, .82, np.hypot(q[..., 0], q[..., 1])) * .9)
ink = np.zeros((n, n)); line = lambda pts, w: stroke(ink, np.array([seen(*q) for q in pts]) * n, w, 1.)
for s in (1, -1):
    for psi, l in ((14, .008), (38, .009), (62, .009), (86, .008), (-26, .006), (-52, .0065), (-78, .006)):
        o = np.array([s * (EYE[0] + .0175 * math.cos(math.radians(psi))), EYE[1] + .0115 * math.sin(math.radians(psi)) + .001]); d = np.array([s * math.cos(math.radians(psi * .8)), math.sin(math.radians(psi * .8))])
        line([o + d * l * u for u in np.linspace(0, 1, 4)], 1.9)
    line([(s * .0145, y) for y in np.linspace(MOUTH - .004, CHIN + .008, 7)], 2.0)
c = mix(c, INK, ink)
M = {'skin': material('skin', np.clip(c, 0, 1), .30), 'eyes': material('eyes', photo('eyes.png', 4)[..., :3], .22), 'teeth': material('teeth', (.97, .95, .90), .3), 'shoes': material('shoes', (.05, .04, .05), .22)}
for name in ('brows', 'lashes'): a = photo(f'{name}.webp', 2); a[..., :3] = INK; M[name] = material(name, a, .5, alpha='BLEND')
S = read(bpy.data.objects['m_shoes'])[0]                                                                                  # a golden stud on the strap of every shoe, where it closes
for s, m in ((1, 'l'), (-1, 'r')):
    q = S[S[:, 0] * s > 0]; q = q[q[:, 1] > q[:, 1].max() - .012]; q = q[np.argmax(q[:, 0] * s)]; ball(dress, q + [s * .002, -.004, 0], .011, f'foot_{m}', GOLD, (1., 0, 0), 8, 4)
print('pictures drawn')

# ---------------------------------------------------------------- putting her together
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT'); ref = arm.data.edit_bones['spine_03'].matrix.to_3x3()
for name, (parent, at) in PIVOT.items():
    b = arm.data.edit_bones.new(name); b.head = (0, 0, 0); b.tail = (0, 0, .12); m = ref.to_4x4(); m.translation = Vector((at[0], -at[2], at[1])); b.matrix = m; b.parent = arm.data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for i, name in enumerate(PIVOT): arm.pose.bones[name]['swing'] = [2., 0., 7., 1.9, .2] if name == 'x_cross' else [7., 0., 6. * (1 if name.endswith('l') else -1), 1.2 + .15 * (i % 2), .23 * i % 1]
# `m_body…`: the doubles that a figure leaves behind when it vanishes are drawn of meshes with this name (Ghosts.ts), and nothing else depends on it
made = [wood.make('m_body_wood', PAINT_M), dress.make('m_body_dress', PAINT_M), bits.make('m_x_bits', PAINT_M)]
for name in M: me = bpy.data.objects[f'm_{name}'].data; me.materials.clear(); me.materials.append(M[name])


def drop(o, doomed):
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[f for f in b.faces if doomed(f)], context='FACES'); b.to_mesh(o.data); b.free()


# under wood and cloth there is no body: the arms, the legs below the bloomers, the toes in the shoes, what the bodice and the bob cover
v = (P - C) / [RX - .012, RY - .012, RZ - .012]; scalp = hd & (P[:, 1] > BROW + .028) & ((v * v).sum(1) < 1.05)
gone = (ARMS - HANDS > .5) | (part('calf') > .5) | (part('ball') > .5) | bod(.012) | scalp
for m in 'lr': gone |= (part(f'thigh_{m}') > .5) & (along(f'thigh_{m}', f'calf_{m}') > .355)
drop(skin, lambda f: all(gone[v.index] for v in f.verts))
eyes = bpy.data.objects['m_eyes']; uvs = eyes.data.uv_layers[0].data; lens = {p.index for p in eyes.data.polygons if all(uvs[i].uv[0] > .86 and uvs[i].uv[1] < .14 for i in p.loop_indices)}; drop(eyes, lambda f: f.index in lens)

# shade in the folds, as colour of the corners
solid = [skin, bpy.data.objects['m_shoes'], *made]; vs, fs, base = [], [], 0
for o in solid:
    p, t = game(np.array([v.co for v in o.data.vertices])), np.array([l.vertices for l in (o.data.calc_loop_triangles() or o.data.loop_triangles)])
    vs.append(p); fs.append(t + base); base += len(p)
tree = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(fs).tolist()); rays = rng.standard_normal((12, 3)); rays /= np.linalg.norm(rays, axis=1, keepdims=True)
for o, p, t in zip(solid, vs, fs):
    t = t - t.min(); keys = {}; same = np.array([keys.setdefault(tuple(np.round(x, 5)), i) for i, x in enumerate(p)]); nn = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(nn, same[t[:, k]], f)
    nn = nn[same]; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
    if o in made: o.data.normals_split_custom_set_from_vertices(np.stack([nn[:, 0], -nn[:, 2], nn[:, 1]], -1).tolist())
    light = np.zeros(len(p))
    for i in range(len(p)):
        if same[i] != i: continue
        for r in rays:
            d = r + nn[i] * 1.05; d /= np.linalg.norm(d); hit = tree.ray_cast(Vector(p[i] + nn[i] * .003), Vector(d), .10)[3]; light[i] += (1 if hit is None else hit / .10) / len(rays)
    k = smooth(.10, .92, light[same])[:, None]; col = np.array([.42, .32, .30]) * (1 - k) + k
    at = o.data.color_attributes.new('Shade', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel()); o.data.color_attributes.active_color = at
    print(o.name, len(p), 'corners', len(t), 'triangles', 'light', round(float(light[same].mean()), 2))

for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(WORK / 'linientreu_raw.glb'), export_format='GLB', export_yup=True, export_extras=True, export_attributes=True, export_animations=False, export_morph=True, export_morph_normal=False,
                          export_image_format='WEBP', export_image_quality=82, export_vertex_color='ACTIVE', export_influence_nb=4)
print('written', os.path.getsize(WORK / 'linientreu_raw.glb') // 1024, 'KB')

if 'look' in sys.argv:
    sc = bpy.context.scene; sc.render.engine = next(e for e in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT') if e in {i.identifier for i in type(sc.render).bl_rna.properties['engine'].enum_items} or e == 'BLENDER_EEVEE')
    for m in (PAINT_M, M['skin'], M['shoes']):                              # Blender does not multiply the shade by itself
        t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); l = b.inputs['Base Color'].links
        if l: a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Shade'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; src = l[0].from_socket; t.links.new(src, x.inputs[6]); t.links.new(a.outputs[0], x.inputs[7]); t.links.new(x.outputs[2], b.inputs['Base Color'])
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; env = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(str(Path(bpy.utils.resource_path('LOCAL')) / 'datafiles/studiolights/world/city.exr')); bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); w.node_tree.links.new(env.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .7
    for pos, col, e in (((2.5, -3, 3), (1, .92, .85), 180), ((-3, 2.5, 2.4), (.6, .75, 1), 200)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.color, l.size = e, col, 1.2; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector((0, 0, 1.0)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; sc.render.resolution_y = 640; sc.view_settings.view_transform = 'Standard'
    for name, at, to, wide in (('front', (0, -4.6, 1.0), (0, 0, .84), 420), ('back', (0, 4.6, 1.2), (0, 0, .84), 420), ('three', (2.6, -3.7, 1.4), (0, 0, .86), 420), ('face', (.22, -.80, TOP - .06), (0, -.03, TOP - .11), 560)):
        cam.location = at; cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 62; sc.render.resolution_x = wide; sc.render.filepath = str(WORK / f'look-{name}.png'); bpy.ops.render.render(write_still=True)
