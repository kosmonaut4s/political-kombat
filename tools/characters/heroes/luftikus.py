"""Lutz Luftikus, the balloon clown of the permanent campaign: head and hands come from base.py, everything he wears is made and painted here.

    blender -b -P tools/characters/heroes/luftikus.py [-- look]     writes <work>/luftikus/luftikus_raw.glb; `look` renders it to <work>/luftikus/look-*.png

Everything is worked out in the space of the game (metres, y up, he looks along +z) and turned into Blender's only when a mesh is made.
Jacket, shirt, trousers and socks are the skin itself lifted outwards: they keep its weights, so no garment comes through another when he moves.
"""
import math, os, sys
from pathlib import Path
import bpy, bmesh
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get('PK_HEROES') or (HERE / '.work').read_text(encoding='utf-8').strip()) / 'luftikus'
TEX = WORK / 'tex'; (WORK / 'tmp').mkdir(exist_ok=True)
PI, TAU = math.pi, math.tau
V3 = lambda *a: np.array(a, float)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def smooth(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
def mix(a, b, k): k = np.asarray(k, float)[..., None]; return np.asarray(a, float) * (1 - k) + np.asarray(b, float) * k


# ---------------------------------------------------------------- pictures: arrays [row, column], row 0 at the bottom like v
def picture(name, a, data=False):
    a = np.atleast_3d(a); h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=a.shape[2] == 4)
    if data: im.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((h, w, 4), np.float32); rgba[..., :a.shape[2]] = np.clip(a, 0, 1)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = str(WORK / 'tmp' / f'{name}.png'); im.file_format = 'PNG'; im.save(); im.pack()
    return im


def pixels(path, size=None):
    im = bpy.data.images.load(str(path))
    if size and tuple(im.size) != (size, size): im.scale(size, size)
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)


def material(name, colour, rough=.6, alpha=None, two=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = not two; t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    c = t.nodes.new('ShaderNodeTexImage'); c.image = colour; t.links.new(c.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = 0
    if alpha: t.links.new(c.outputs[1], b.inputs['Alpha']); m.surface_render_method = 'BLENDED'
    return m


# ---------------------------------------------------------------- the body
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(WORK / 'base.glb'), bone_heuristic='BLENDER')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
BONES = [b.name for b in arm.data.bones]; NO = {b: i for i, b in enumerate(BONES)}
SWING = {'x_ballon_a': ('spine_03', [4, 0, 5, 3.6, 0]), 'x_ballon_a2': ('x_ballon_a', [5, 0, -6, 1.9, .3]), 'x_ballon_b': ('spine_03', [-3.5, 0, 4.5, 4.3, .4]),
         'x_ballon_b2': ('x_ballon_b', [6, 0, 5, 2.3, .8]), 'x_ballon_c': ('spine_03', [6, 0, 7, 2.4, .15])}
NAMES = BONES + list(SWING)
game = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
J = {b.name: game(np.array(arm.matrix_world @ b.head_local)) for b in arm.data.bones}


def read(o):
    """corners, triangles, the uv of every corner of a triangle, weights"""
    me = o.data; n = len(me.vertices); p = np.zeros(n * 3); me.vertices.foreach_get('co', p); me.calc_loop_triangles(); lt = me.loop_triangles
    tri, tl, uv = np.zeros(len(lt) * 3, int), np.zeros(len(lt) * 3, int), np.zeros(len(me.loops) * 2); lt.foreach_get('vertices', tri); lt.foreach_get('loops', tl); me.uv_layers[0].data.foreach_get('uv', uv)
    names = [g.name for g in o.vertex_groups]; w = np.zeros((n, len(BONES)))
    for v in me.vertices:
        for g in v.groups: w[v.index, NO[names[g.group]]] = g.weight
    return game(p.reshape(-1, 3)), tri.reshape(-1, 3), uv.reshape(-1, 2)[tl].reshape(-1, 3, 2), w


skin = bpy.data.objects['m_skin']
P0, T0, UV0, W0 = read(skin)
_, first, same = np.unique(np.round(P0, 5), axis=0, return_index=True, return_inverse=True); same = same.ravel()
P, W, T = P0[first], W0[first], same[T0]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]      # welded: the seams of the picture do not open
E = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0)


def normals(p, t):
    n = np.zeros_like(p); c = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], c)
    return unit(n)


def relax(x, times):
    for _ in range(times):
        s, c = np.zeros_like(x), np.zeros(len(x)); np.add.at(s, E[:, 0], x[E[:, 1]]); np.add.at(s, E[:, 1], x[E[:, 0]]); np.add.at(c, E[:, 0], 1); np.add.at(c, E[:, 1], 1)
        x = (x + s) / (c + 1)[:, None]
    return x


N = normals(P, T); NS = unit(relax(N, 12))                                   # where outside is, without the small folds of the body
part = lambda *k: W[:, [i for b, i in NO.items() if any(b.startswith(q) for q in k)]].sum(1)
ARM, HAND, LEG = part('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'), part('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'), part('thigh', 'calf', 'foot', 'ball')
X, Y, Z = P.T
def along(a, b, p): a, b = J[a], J[b]; return (p - a) @ (b - a) / ((b - a) @ (b - a))
fore = lambda p: np.where(p[:, 0] > 0, along('lowerarm_l', 'hand_l', p), along('lowerarm_r', 'hand_r', p))     # 0 at the elbow, 1 at the wrist
NECK, PEL, KNEE, ANKLE, TOP = J['neck_01'], J['pelvis'], J['calf_l'][1], J['foot_l'][1], P[:, 1].max()
WAIST, HEM_J, HEM_T, ZC, CUFF = J['spine_01'][1] + .05, PEL[1] - .11, KNEE - .42 * (KNEE - ANKLE), J['spine_02'][2], 1.08
collar = lambda p: NECK[1] + .03 - .5 * (p[:, 2] - NECK[2])                  # the edge of the shirt at the neck: high at the nape, low at the throat
edge = lambda y: np.interp(y, [HEM_J, J['spine_03'][1], NECK[1]], [.10, .085, .05])     # half of the open front of the jacket
print('heights', dict(top=round(TOP, 3), neck=round(NECK[1], 3), waist=round(WAIST, 3), hem=round(HEM_J, 3), knee=round(KNEE, 3), trousers=round(HEM_T, 3), ankle=round(ANKLE, 3)))

# the face: eyes, tip of the nose, mouth
ev = read(bpy.data.objects['m_eyes'])[0]; EL = ev[ev[:, 0] > 0].mean(0)
kb = skin.data.shape_keys.key_blocks
def key(k): a = np.zeros(len(P0) * 3); kb[k].data.foreach_get('co', a); return game(a.reshape(-1, 3))
OPEN = (key('open') - key(kb[0].name))[first]
mid = (np.abs(X) < .012) & (Y < EL[1] - .01) & (Y > EL[1] - .06) & (N[:, 2] > .3); NOSE = P[np.flatnonzero(mid)[np.argmax(Z[mid])]].copy()
low = np.flatnonzero((np.abs(X) < .004) & (OPEN[:, 1] < -.6 * np.abs(OPEN[:, 1]).max()) & (N[:, 2] > 0)); MOUTH = P[low[np.argmax(Y[low])]].copy()
print('face', np.round(EL, 3), np.round(NOSE, 3), np.round(MOUTH, 3))


# ---------------------------------------------------------------- meshes from arrays
def grid(nu, nv):
    i = (np.arange(nu - 1)[:, None] * nv + np.arange(nv - 1)[None]).ravel(); return np.concatenate([np.stack([i, i + 1, i + nv + 1], -1), np.stack([i, i + nv + 1, i + nv], -1)])


def cell(uv, box): x0, y0, x1, y1 = box; return (.03 + .94 * np.asarray(uv, float)) * [x1 - x0, y1 - y0] + [x0, y0]      # a little inside: the neighbour does not show at the seam
def bone(n, name): w = np.zeros((n, len(NAMES))); w[:, NAMES.index(name)] = 1; return w


class Pile:
    """Parts that share one mesh. The uv is kept for every corner of every triangle."""
    def __init__(s): s.p, s.t, s.uv, s.w, s.sw, s.n = [], [], [], [], [], 0
    def add(s, p, t, uv, w, sway=0., centre=None):
        p, t, uv = np.asarray(p, float).reshape(-1, 3), np.asarray(t).reshape(-1, 3), np.asarray(uv, float)
        if uv.ndim == 2: uv = uv[t]
        if centre is not None and (np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]) * (p[t].mean(1) - centre)).sum() < 0: t, uv = t[:, ::-1], uv[:, ::-1]
        s.p.append(p); s.t.append(t + s.n); s.uv.append(uv); s.w.append(np.pad(w, ((0, 0), (0, len(NAMES) - w.shape[1])))); s.sw.append(np.broadcast_to(sway, len(p))); s.n += len(p)
    def make(s, name, mat, sway=False):
        p, t, uv, w = np.concatenate(s.p), np.concatenate(s.t), np.concatenate(s.uv), np.concatenate(s.w)
        ok = np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1) > 1e-10; t, uv = t[ok], uv[ok]
        me = bpy.data.meshes.new(name); me.from_pydata(np.stack([p[:, 0], -p[:, 2], p[:, 1]], -1).tolist(), [], t.tolist())
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(t), bool)); me.materials.append(mat)
        if sway: me.attributes.new('_SWAY', 'FLOAT', 'POINT').data.foreach_set('value', np.concatenate(s.sw).astype(np.float32))
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = arm; o.modifiers.new('Armature', 'ARMATURE').object = arm
        top = np.argsort(-w, 1)[:, :4]; val = np.take_along_axis(w, top, 1); val /= val.sum(1, keepdims=True); groups = {}
        for i in range(len(p)):
            for b, x in zip(top[i], val[i]):
                if x > .004:
                    if b not in groups: groups[b] = o.vertex_groups.new(name=NAMES[b])
                    groups[b].add([i], float(x), 'REPLACE')
        print(name, len(p), 'corners', len(t), 'triangles'); return o


def layer(sel, push, *cuts):
    """The skin where `sel` holds, and one row of faces around it, lifted by `push` metres: a garment that moves exactly as the body does.
    A cut gives a number for every corner (places, corners of the skin); where it falls below 0 the cloth ends in a clean line: the corners
    just beyond slide back along an edge to where it is 0."""
    f = T[sel[T].any(1)]; used, t = np.unique(f, return_inverse=True); t = t.reshape(-1, 3); p = P[used] + NS[used] * np.broadcast_to(push, len(P))[used][:, None]
    for cut in cuts:
        s = cut(p, used); t = t[(s[t] > 0).any(1)]; i, j = np.concatenate([t[:, 0], t[:, 1], t[:, 2], t[:, 1], t[:, 2], t[:, 0]]), np.concatenate([t[:, 1], t[:, 2], t[:, 0], t[:, 0], t[:, 1], t[:, 2]])
        m = (s[i] < 0) & (s[j] > 0); i, j = i[m], j[m]; best = np.zeros(len(p)); np.maximum.at(best, i, s[j]); k = s[j] == best[i]; i, j = i[k], j[k]
        q = p.copy(); q[i] = p[j] + (p[i] - p[j]) * (s[j] / (s[j] - s[i]))[:, None]; p = q
    keep, t = np.unique(t, return_inverse=True); return p[keep], t.reshape(-1, 3), used[keep]


def around(p, t, o, axis, turns, per_m):
    """u = the angle around an axis, `turns` pictures to the turn, v = metres along it; for every corner of a face and without a jump inside one"""
    axis = unit(np.asarray(axis, float)); ref = unit(V3(0, 0, -1) + axis * axis[2]); q = p - o; h = q @ axis; r = q - h[:, None] * axis
    th = np.arctan2(r @ np.cross(axis, ref), r @ ref)[t]; th = th - TAU * np.round((th - th[:, :1]) / TAU)
    return np.stack([th / TAU * turns, h[t] * per_m], -1)


def ball(c, r, nu=9, nv=12, up=(0, 1, 0), lumps=0.):
    """A round thing: `r` is one number or one for x, y and z; `up` is where its pole points; u goes around, v from the pole down."""
    th, ph = np.linspace(0, PI, nu)[:, None], np.linspace(0, TAU, nv)[None]; d = np.stack([np.sin(th) * np.cos(ph), np.cos(th) + 0 * ph, np.sin(th) * np.sin(ph)], -1)
    d = d * (1 + lumps * np.sin(3 * ph + 5 * c[1] * 40) * np.sin(4 * th) ** 2)[..., None] * np.broadcast_to(r, 3)
    b = unit(np.asarray(up, float)); a = unit(np.cross(b, V3(0, 0, 1) if abs(b[2]) < .9 else V3(1, 0, 0))); e = np.cross(a, b)
    return (c + d[..., :1] * a + d[..., 1:2] * b + d[..., 2:] * e).reshape(-1, 3), grid(nu, nv), np.stack([ph / TAU + 0 * th, th / PI + 0 * ph], -1).reshape(-1, 2)


def tube(path, r, sides=4):
    path = np.asarray(path, float); d = unit(np.gradient(path, axis=0)); a = unit(np.cross(d, V3(1, 0, 0))); b = np.cross(d, a); ph = np.linspace(0, TAU, sides + 1)
    p = path[:, None] + r * (np.cos(ph)[None, :, None] * a[:, None] + np.sin(ph)[None, :, None] * b[:, None])
    return p.reshape(-1, 3), grid(len(path), sides + 1), np.stack(np.broadcast_arrays(np.linspace(0, 1, len(path))[:, None], ph[None] / TAU), -1).reshape(-1, 2)


def bezier(pts, n): pts = np.asarray(pts, float); t = np.linspace(0, 1, n)[:, None]; k = len(pts) - 1; return sum(math.comb(k, i) * (1 - t) ** (k - i) * t ** i * pts[i] for i in range(k + 1))


# ---------------------------------------------------------------- what he wears
suit, kram, air = Pile(), Pile(), Pile()
# cells of the picture `kram`: stripes run around the whole width, the rest has its own corner
V_TROUSERS, V_SOCKS, V_SHOES = (0, .25), (.25, .375), (.375, .5)
SHIRT, HAIR, NOSE_C, PETAL, GOLD = (0, .5, .5, 1), (.5, .5, .75, .75), (.5, .75, .75, 1), (.75, .5, 1, .75), (.75, .75, 1, 1)

# the jacket, far too large: wide at the hem, wide cuffs, open in front
arms = ARM > .5
sel = np.where(arms, fore(P) < CUFF, (Y > HEM_J) & (Y < collar(P) - .03)) & (HAND < .6)
push = np.where(arms, .024 + .014 * smooth(.2, 1, fore(P)), (.03 + .032 * smooth(WAIST + .08, HEM_J, Y) + .012 * part('clavicle')) * (1 - .55 * smooth(NECK[1] - .1, NECK[1] - .02, Y)))     # close to the shirt at the neck: nobody looks into the collar
p, t, used = layer(sel, push, lambda p, i: np.where(arms[i], CUFF - fore(p), 1), lambda p, i: np.where(arms[i], 1, p[:, 1] - HEM_J), lambda p, i: np.where(arms[i], 1, collar(p) - .03 - p[:, 1]),
                   lambda p, i: np.where(~arms[i] & (p[:, 2] > ZC), np.abs(p[:, 0]) - edge(p[:, 1]), 1)); a = arms[used]
uv = around(p, t, V3(0, 0, ZC), (0, 1, 0), 9, 1 / .13)
for s, m in ((1, 'l'), (-1, 'r')):
    k = a[t].mean(1) > .5; k &= p[t][:, :, 0].mean(1) * s > 0; uv[k] = around(p, t, J[f'upperarm_{m}'], J[f'hand_{m}'] - J[f'upperarm_{m}'], 4, 1 / .13)[k]
suit.add(p, t, uv, W[used], np.where(a, 0, .45 * smooth(WAIST, HEM_J, p[:, 1]) ** 1.3))
JP, JN, JW = p, normals(p, t), W[used]                                       # flower, buttons and the strings sit on it

# the shirt with the braces painted on
sel = (ARM < .6) & (Y > WAIST - .05) & (Y < collar(P))
p, t, used = layer(sel, .007, lambda p, i: collar(p) - p[:, 1])
kram.add(p, t, cell(np.clip(np.stack([.5 + p[:, 0] / .6, (p[:, 1] - WAIST + .06) / .75], -1), .01, .99), SHIRT), W[used])

# trousers on braces, too short and wide at the hem
sel = (ARM < .3) & (Y < WAIST) & (Y > HEM_T)
p, t, used = layer(sel, .02 + .016 * smooth(KNEE, HEM_T, Y) + .008 * smooth(WAIST - .1, WAIST, Y), lambda p, i: p[:, 1] - HEM_T, lambda p, i: WAIST - p[:, 1])
left = p[t][:, :, 0].mean(1) > 0; hip = J['thigh_l'] * [1, 0, 1]
uv = np.where(left[:, None, None], around(p, t, hip, (0, 1, 0), 2, 1), around(p, t, hip * [-1, 1, 1], (0, 1, 0), 2, 1))
uv[..., 1] = V_TROUSERS[0] + (.02 + .96 * (p[t][..., 1] - HEM_T) / (WAIST - HEM_T)) * (V_TROUSERS[1] - V_TROUSERS[0])
kram.add(p, t, uv, W[used])

# socks in rings
sel = (LEG > .5) & (Y < HEM_T + .05) & (Y > ANKLE - .03)
p, t, used = layer(sel, .005)
kram.add(p, t, np.stack([p[:, 1] / .18, np.full(len(p), sum(V_SOCKS) / 2)], -1), W[used])

# shoes, very large and round: a flat sole, a low heel and a ball of a cap
for m in 'lr':
    foot, toe = J[f'foot_{m}'], J[f'ball_{m}']; d = unit((toe - foot) * [1, 0, 1]); r = V3(d[2], 0, -d[0]); fv = P[part(f'foot_{m}', f'ball_{m}') > .5]
    s0, s1, side = (fv @ d).min() - .03, (fv @ d).max() + .13, np.median(fv @ r); a, b = np.linspace(0, 1, 22)[:, None], np.linspace(0, TAU, 15)[None]
    end = (1 - np.abs(2 * a - 1) ** 3.2) ** .5; wide = (.052 + .06 * smooth(.25, .72, a)) * end; high = ((ANKLE + .03) * smooth(.5, .16, a) + .125 * smooth(.16, .5, a)) * end ** .8
    p = d * (s0 + (s1 - s0) * a)[..., None] + r * (side + wide * np.cos(b))[..., None] + V3(0, 1, 0) * (high * np.clip((np.sin(b) + .55) / 1.55, 0, 1) ** .8)[..., None]
    at = ((toe @ d) - s0) / (s1 - s0); w = np.zeros((p.shape[0] * p.shape[1], len(NAMES))); k = np.broadcast_to(smooth(at - .05, at + .1, a), p.shape[:2]).ravel(); w[:, NO[f'ball_{m}']] = k; w[:, NO[f'foot_{m}']] = 1 - k
    uv = np.stack(np.broadcast_arrays(a, V_SHOES[0] + (V_SHOES[1] - V_SHOES[0]) * (.02 + .96 * b / TAU)), -1).reshape(-1, 2)
    kram.add(p, grid(22, 15), uv, w, centre=p.reshape(-1, 3).mean(0))

# the red nose
p, t, uv = ball(NOSE + V3(0, .004, -.004), .027, 10, 14); kram.add(p, t, cell(uv, NOSE_C), bone(len(p), 'head'), centre=p.mean(0))

# two tufts of orange hair around a bald top
head = (part('head') > .9) & (Y > EL[1] + .02); half = np.abs(X[head]).max(); hz = J['head'][2]
for s in (1, -1):
    for dx, dy, dz, r in ((.012, .035, -.005, .046), (.026, -.008, -.03, .042), (.008, .068, -.035, .038), (.02, .022, -.068, .042), (-.004, .082, .004, .032), (.022, -.04, -.062, .034), (.03, .03, -.035, .04)):
        c = V3(s * (half + dx), EL[1] + dy, hz + dz); p, t, uv = ball(c, r, 8, 11, lumps=.22); kram.add(p, t, cell(uv, HAIR), bone(len(p), 'head'), centre=c)

# a huge flower in the buttonhole, and two buttons as large as saucers
def spot(x, y):
    """the place on the front of the jacket nearest to x, y, and where outside is there"""
    i = np.argmin(np.hypot(JP[:, 0] - x, JP[:, 1] - y) + 9 * (JP[:, 2] < ZC)); return JP[i], JN[i], JW[i]
c, n, w = spot(.135, NECK[1] - .17); n = unit(n + V3(0, 0, .6)); e1 = unit(np.cross(V3(0, 1, 0), n)); e2 = np.cross(n, e1); c = c + n * .02
row = lambda w, k: np.tile(np.pad(w, (0, len(NAMES) - len(w))), (k, 1))
p, t, uv = ball(c + n * .006, V3(.027, .014, .027), 7, 12, up=n); kram.add(p, t, cell(uv, GOLD), row(w, len(p)), centre=c - n * .05)
for k in range(9):
    f = TAU * k / 9; e = np.cos(f) * e1 + np.sin(f) * e2; g = np.cross(n, e); s, q = np.linspace(0, 1, 6)[:, None], np.linspace(-1, 1, 5)[None]
    p = c + e * (.016 + .062 * s)[..., None] + g * (q * .024 * np.sin(PI * (.1 + .88 * s)) ** .7)[..., None] + n * (.004 + .012 * s * (1 - s) - .006 * q ** 2 + .002 * (k % 2))[..., None]
    kram.add(p, grid(6, 5), cell(np.stack(np.broadcast_arrays(s, (q + 1) / 2), -1).reshape(-1, 2), PETAL), row(w, 30), centre=c - n * .3)
for y in (WAIST + .07, WAIST - .05):
    c, n, w = spot(-.125, y); p, t, uv = ball(c + n * .004, V3(.024, .009, .024), 6, 12, up=n); kram.add(p, t, cell(uv, GOLD), row(w, len(p)), centre=c - n * .05)

# three balloons on strings, tied to the braces at the back: two full ones that bob, and one that has lost its air
i = np.argmin(np.hypot(JP[:, 0], JP[:, 1] - NECK[1] + .13) + 9 * (JP[:, 2] > ZC)); TIE, w = JP[i] * [0, 1, 1], JW[i]
p, t, uv = ball(TIE, .016, 6, 8); kram.add(p, t, cell(uv, NOSE_C), row(w, len(p)), centre=TIE)
KNOT = {}
for k, (name, knot, r) in enumerate((('x_ballon_a', V3(-.2, TOP + .3, TIE[2] - .26), .15), ('x_ballon_b', V3(.24, TOP + .12, TIE[2] - .36), .135))):
    box = (k / 4, 0, (k + 1) / 4, 1); KNOT[name + '2'] = knot
    p, t, uv = tube(bezier([TIE + V3(0, 0, .01), (TIE + knot) / 2 + V3(0, -.03, -.03), knot], 14), .0035); air.add(p, t, cell(uv * [.2, .2] + .4, (.75, 0, 1, 1)), bone(len(p), name), centre=None)
    p, t, uv = ball(V3(0, 0, 0), 1, 11, 16); egg = 1 - .2 * smooth(.1, -1, p[:, 1]); p = knot + p * [r, 1.18 * r, r] * np.stack([egg, np.ones(len(p)), egg], -1) + V3(0, 1.18 * r, 0)
    air.add(p, t, cell(uv, box), bone(len(p), name + '2'), centre=p.mean(0))
    p, t, uv = ball(knot - V3(0, .006, 0), V3(.013, .016, .013), 5, 8); air.add(p, t, cell(uv * [1, .2] + [0, .8], box), bone(len(p), name + '2'), centre=knot)
knot = TIE + V3(.2, -.2, -.09); box = (.5, 0, .75, 1)
p, t, uv = tube(bezier([TIE + V3(0, 0, .01), TIE + V3(.07, .05, -.07), TIE + V3(.19, -.02, -.1), knot], 14), .0035); air.add(p, t, cell(uv * [.2, .2] + .4, (.75, 0, 1, 1)), bone(len(p), 'x_ballon_c'))
p, t, uv = ball(V3(0, 0, 0), 1, 9, 14); wr = 1 + .16 * np.sin(7 * np.arctan2(p[:, 2], p[:, 0])) * (1 - p[:, 1] ** 2); p = knot + p * [.062, .088, .021] * np.stack([wr, np.ones(len(p)), wr], -1) - V3(-.012, .088, 0) + V3(.03, 0, 0) * (p[:, 1:2] < 0) * p[:, 1:2] ** 2
air.add(p, t, cell(uv, box), bone(len(p), 'x_ballon_c'), centre=p.mean(0))


# ---------------------------------------------------------------- painting
def checks(n=256):
    """the cloth of the jacket: it repeats in both directions"""
    v, u = (np.mgrid[0:n, 0:n] + .5) / n; band = lambda x: smooth(.06, .09, x) * smooth(.5, .47, x); bu, bv = band(u), band(v)
    c = mix(mix(rgb('#f0bd2c'), rgb('#7a3aa8'), .8 * np.maximum(bu, bv)), rgb('#4b1f7a'), bu * bv); line = lambda x: np.exp(-((x - .75) / .014) ** 2)
    return mix(c, rgb('#fff6e0'), .85 * np.maximum(line(u), line(v))) * (.94 + .06 * np.sin((u + v) * n * PI / 2))[..., None]


def things(n=512):
    v, u = (np.mgrid[0:n, 0:n] + .5) / n; c = np.zeros((n, n, 3)); box = lambda b: (u >= b[0]) & (u < b[2]) & (v >= b[1]) & (v < b[3]); loc = lambda b: ((u - b[0]) / (b[2] - b[0]), (v - b[1]) / (b[3] - b[1]))
    # trousers: stripes from the hem (below) to the waistband
    k = (u * 6) % 1; k = smooth(0, .05, k) * smooth(.5, .45, k); h = v / .25; q = mix(rgb('#0e5f73'), rgb('#1bb0a6'), k); q = mix(q, rgb('#0a3f52'), smooth(.9, .92, h)); q = mix(q, rgb('#ffd23a'), smooth(.035, .02, np.abs(h - .955)) * .9)
    c = np.where((v < .25)[..., None], q, c)
    k = (u * 4) % 1; k = smooth(0, .04, k) * smooth(.5, .46, k); c = np.where(((v >= .25) & (v < .375))[..., None], mix(rgb('#f4f1e8'), rgb('#e0312b'), k), c)
    # shoes: u from the heel to the cap, v around; the sole lies where the sine is low
    s = np.sin((v - .375) / .125 * TAU); q = mix(rgb('#d42a2a'), rgb('#f8c81e'), smooth(.6, .62, u)); q = mix(q, rgb('#fff8e6'), smooth(.012, .006, np.abs(u - .61))); q = mix(q, rgb('#f3ead2'), smooth(-.2, -.3, s)); q = mix(q, rgb('#5a3a22'), smooth(-.5, -.56, s))
    c = np.where(((v >= .375) & (v < .5))[..., None], q, c)
    # shirt: seen from the front, x from -0.3 to 0.3 m
    a, b = loc(SHIRT); x, y = (a - .5) * .6, b * .75; q = mix(rgb('#f3f0ea'), rgb('#dcd8cf'), smooth(.012, .009, np.abs(x)) * .6); q = mix(q, rgb('#5b6c8f'), smooth(.008, .0055, np.hypot(x, (y % .07) - .035)))
    q = mix(q, rgb('#d6252c'), smooth(.031, .027, np.abs(np.abs(x) - .068)) * smooth(.0, .01, y - .05)); q = mix(q, rgb('#ffd23a'), smooth(.016, .012, np.hypot(np.abs(x) - .068, y - .075)))
    c = np.where(box(SHIRT)[..., None], q, c)
    a, b = loc(HAIR); c = np.where(box(HAIR)[..., None], mix(rgb('#f6861c'), rgb('#c4500a'), .5 + .5 * np.sin(a * 60 + 3 * np.sin(b * 9))) * (1.08 - .3 * smooth(.45, 1, b))[..., None], c)
    a, b = loc(NOSE_C); q = mix(rgb('#e3202a'), rgb('#ffffff'), .8 * np.exp(-((a - .3) / .05) ** 2 - ((b - .3) / .08) ** 2)) * (1 - .28 * smooth(.5, 1, b))[..., None]; c = np.where(box(NOSE_C)[..., None], q, c)
    a, b = loc(PETAL); q = mix(rgb('#fffdf6'), rgb('#ffc3d8'), smooth(.45, 0, a)); q = mix(q, rgb('#d9cfe6'), smooth(.3, .47, np.abs(b - .5)) * .7); c = np.where(box(PETAL)[..., None], q, c)
    a, b = loc(GOLD); c = np.where(box(GOLD)[..., None], mix(rgb('#ffcc22'), rgb('#e07a00'), smooth(.25, .6, b)), c)
    return c


def bladders(n=256):
    v, u = (np.mgrid[0:n // 4, 0:n] + .5) / [[[n // 4]], [[n]]]; k = np.minimum((u * 4).astype(int), 3); a = u * 4 - k
    c = np.array([rgb('#19c0c9'), rgb('#ff5fa0'), rgb('#ff8a1e'), rgb('#ece9df')])[k]; shine = np.exp(-((a - .3) / .05) ** 2 - ((v - .28) / .07) ** 2) * (k < 2) * .75
    return mix(c * (1 - .25 * smooth(.5, 1, v) * (k < 3))[..., None], rgb('#ffffff'), shine)


def raster(uv, size):
    """for every texel the face it belongs to (-1: none) and where in it"""
    at = uv * size; who = np.full((size, size), -1); bar = np.zeros((size, size, 3), np.float32)
    for i, (a, b, c) in enumerate(at):
        x0, x1, y0, y1 = int(max(min(a[0], b[0], c[0]) - 1, 0)), int(min(max(a[0], b[0], c[0]) + 2, size)), int(max(min(a[1], b[1], c[1]) - 1, 0)), int(min(max(a[1], b[1], c[1]) + 2, size))
        d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if x1 <= x0 or y1 <= y0 or abs(d) < 1e-9: continue
        gx, gy = np.arange(x0, x1)[None] + .5 - a[0], np.arange(y0, y1)[:, None] + .5 - a[1]
        l1, l2 = (gx * (c[1] - a[1]) - gy * (c[0] - a[0])) / d, ((b[0] - a[0]) * gy - (b[1] - a[1]) * gx) / d; l0 = 1 - l1 - l2; e = -.6 / max(1., abs(d) ** .5)
        m = (l0 >= e) & (l1 >= e) & (l2 >= e); who[y0:y1, x0:x1][m] = i; bar[y0:y1, x0:x1][m] = np.stack([l0, l1, l2], -1)[m]
    return who, bar


# what is left of the skin: head, neck and hands; the hands wear white gloves and the face its paint
KEEP = (((Y > collar(P) - .035) & (ARM < .3)) | ((ARM > .5) & (fore(P) > .86)))[same]
SKIN_S = 2048; src = pixels(TEX / 'skin.jpg', SKIN_S)[..., :3]; kept = KEEP[T0].any(1); who, bar = raster(UV0[kept], SKIN_S); on = who >= 0; f = T0[kept][who[on]]
at = (P0[f] * bar[on][..., None]).sum(1); x, y, z = at.T; glove = (HAND[same][f].mean(1) > .5); c = src[on].astype(float)
ell = lambda dx, dy, rx, ry: smooth(1.1, .9, np.hypot(dx / rx, dy / ry)); front = smooth(EL[2] - .07, EL[2] - .04, z) * (y > NECK[1] + .04)
white = np.maximum(ell(x, y - MOUTH[1] + .003, .05, .033), np.maximum(ell(x - EL[0], y - EL[1] - .009, .02, .024), ell(x + EL[0], y - EL[1] - .009, .02, .024)))
bow = MOUTH[1] - .005 + 8.5 * x ** 2; smile = np.maximum(smooth(.0078, .0052, np.abs(y - bow)) * smooth(.046, .04, np.abs(x)), smooth(.0105, .008, np.hypot(np.abs(x) - .043, y - (MOUTH[1] - .005 + 8.5 * .043 ** 2))))
cheek = smooth(.019, .008, np.hypot(np.abs(x) - .06, y - MOUTH[1] - .03))
c = mix(c, rgb('#ff8094'), .7 * cheek * front); c = mix(c, rgb('#f7f5ef'), .96 * white * front); c = mix(c, rgb('#d81e2c'), smile * front)
c = np.where(glove[:, None], rgb('#f6f4ee') * (.8 + .2 * np.clip(c.mean(1, keepdims=True) / .55, 0, 1)), c)
img = np.zeros((SKIN_S, SKIN_S, 3)); img[on] = c; flat = c[~glove].mean(0)
for _ in range(8):                                                           # colours run over the edges of the islands; all the rest is one colour and costs nothing
    s, n = np.zeros_like(img), np.zeros(on.shape)
    for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): r = np.roll(on, d, ax); s += np.roll(img, d, ax) * r[..., None]; n += r
    m = ~on & (n > 0); img[m] = s[m] / n[m][:, None]; on = on | m
img[~on] = flat
M = {'skin': material('skin', picture('skin', img), .55), 'eyes': material('eyes', picture('eyes', pixels(TEX / 'eyes.png', 512)[..., :3]), .25), 'teeth': material('teeth', picture('teeth', pixels(TEX / 'teeth.jpg', 256)[..., :3]), .3),
     'brows': material('brows', picture('brows', pixels(TEX / 'brows.webp')), .6, True), 'lashes': material('lashes', picture('lashes', pixels(TEX / 'lashes.webp')), .6, True)}
print('pictures drawn')

# ---------------------------------------------------------------- putting him together
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT'); ref = arm.data.edit_bones['spine_03'].matrix.to_3x3()
for name, (parent, _) in SWING.items():
    at = KNOT.get(name, TIE); b = arm.data.edit_bones.new(name); b.head = (0, 0, 0); b.tail = (0, 0, .12); m = ref.to_4x4(); m.translation = Vector((at[0], -at[2], at[1])); b.matrix = m; b.parent = arm.data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for name, (_, swing) in SWING.items(): arm.pose.bones[name]['swing'] = [float(v) for v in swing]

suit.make('m_suit', material('suit', picture('suit', checks()), .85, two=True), True)
kram.make('m_kram', material('kram', picture('kram', things()), .7, two=True))
air.make('m_x_ballons', material('x_ballons', picture('x_ballons', bladders()), .3))
for name in ('skin', 'eyes', 'brows', 'lashes', 'teeth'): me = bpy.data.objects[f'm_{name}'].data; me.materials.clear(); me.materials.append(M[name])


def drop(o, doomed):
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[f for f in b.faces if doomed(f)], context='FACES'); b.to_mesh(o.data); b.free()


drop(skin, lambda f: not any(KEEP[v.index] for v in f.verts))
eyes = bpy.data.objects['m_eyes']; uvs = eyes.data.uv_layers[0].data; lens = {q.index for q in eyes.data.polygons if all(uvs[i].uv[0] > .86 and uvs[i].uv[1] < .14 for i in q.loop_indices)}; drop(eyes, lambda f: f.index in lens)
print('skin', len(skin.data.polygons), 'faces left')

for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(WORK / 'luftikus_raw.glb'), export_format='GLB', export_yup=True, export_extras=True, export_attributes=True, export_animations=False, export_morph=True, export_morph_normal=False,
                          export_image_format='WEBP', export_image_quality=82)
print('written', os.path.getsize(WORK / 'luftikus_raw.glb') // 1024, 'KB')

if 'look' in sys.argv:
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .4, .5, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
    for pos, col, e in (((2, -3, 2.6), (1, .95, .9), 220), ((-3, 1.5, 2.2), (.8, .9, 1), 160), ((2.6, 2.6, 2), (1, .9, .8), 200)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.color, l.size = e, col, 1.5; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; hy = float(EL[1])
    for name, at, to, lens, size in (('front', (0, -6.2, 1.25), (0, 0, 1.2), 62, (400, 620)), ('back', (1.6, 6, 1.6), (0, 0, 1.2), 62, (400, 620)), ('side', (6.2, -.6, 1.3), (0, 0, 1.2), 62, (400, 620)), ('face', (.2, -1.0, hy + .02), (0, 0, hy - .02), 85, (520, 520))):
        cam.location = at; cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens; sc.render.resolution_x, sc.render.resolution_y = size; sc.render.filepath = str(WORK / f'look-{name}.png'); bpy.ops.render.render(write_still=True)
