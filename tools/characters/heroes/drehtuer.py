"""Direktor Drehtür, ringmaster of the revolving door: a red tailcoat with black lapels and two long tails, a striped waistcoat over a round belly,
a large bow tie, white gloves, a waxed moustache, a tall top hat and business cards in every pocket. Body, hair and shoes come from base.py;
coat, waistcoat, trousers, gloves, hat, moustache, bow tie, cards and all pictures are made here.

    blender -b --factory-startup -P tools/characters/heroes/drehtuer.py [-- look]    writes <work>/drehtuer/drehtuer_raw.glb; `look` renders look-*.png beside it

Worked out in the space of the game (metres, y up, he looks along +z). What he wears is his own skin, smoothed and lifted: it moves exactly as the body
does, and nothing can come through, because the skin below is taken away. The pictures are not baked: every corner knows where it is, so lapels,
stripes and buttons are functions of that place.
"""
import math, os, sys
from pathlib import Path
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get('PK_HEROES') or (HERE / '.work').read_text(encoding='utf-8').strip()) / 'drehtuer'
(WORK / 'tmp').mkdir(exist_ok=True)
rng = np.random.default_rng(2005); TAU, S = math.tau, 1024


def sm(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def blur(a, s): f = np.fft.fftfreq(a.shape[0]); return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * s) ** 2 * (f[:, None] ** 2 + f[None] ** 2))).real


def picture(name, a, data=False):
    a = np.atleast_3d(a); h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=a.shape[2] == 4)
    if data: im.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((h, w, 4), np.float32); rgba[..., :a.shape[2]] = np.clip(a, 0, 1)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = str(WORK / 'tmp' / f'{name}.png'); im.file_format = 'PNG'; im.save(); im.pack()
    return im


def load(name):
    im = bpy.data.images.load(str(WORK / 'tex' / name)); a = np.zeros(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4).astype(float)


def material(name, colour, rough=.6, metal=0., mr=None, alpha=None):
    """plain PBR in the form the exporter knows; seen from both sides, cards and tails are thin"""
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = False
    t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); link = t.links.new
    def tex(im): n = t.nodes.new('ShaderNodeTexImage'); n.image = im; return n
    if isinstance(colour, tuple): b.inputs['Base Color'].default_value = (*[c ** 2.2 for c in colour], 1)
    else:
        c = tex(picture(name, colour)); link(c.outputs[0], b.inputs['Base Color'])
        if alpha == 'MASK': r = t.nodes.new('ShaderNodeMath'); r.operation = 'ROUND'; link(c.outputs[1], r.inputs[0]); link(r.outputs[0], b.inputs['Alpha'])
        elif alpha: link(c.outputs[1], b.inputs['Alpha'])
    if mr is not None:
        s = t.nodes.new('ShaderNodeSeparateColor'); link(tex(picture(name + '_mr', mr, True)).outputs[0], s.inputs[0]); link(s.outputs[1], b.inputs['Roughness']); link(s.outputs[2], b.inputs['Metallic'])
    else: b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    return m


# ---------------------------------------------------------------- the body
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(WORK / 'base.glb'), bone_heuristic='BLENDER')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('m_')]: bpy.data.objects.remove(o)   # the shape the importer draws bones with
BONES = [b.name for b in arm.data.bones]; NO = {b: i for i, b in enumerate(BONES)}
NAMES = BONES + ['x_hat', 'x_tail_l', 'x_tail_r']; NB = len(NAMES)
game = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
J = {b.name: game(np.array(arm.matrix_world @ b.head_local)) for b in arm.data.bones}
def one(name): w = np.zeros(NB); w[NAMES.index(name)] = 1; return w
def cols(*k): return [i for b, i in NO.items() if any(b.startswith(q) for q in k)]
ARM_, HAND_ = cols('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'), cols('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')


def read(o):
    me = o.data; n = len(me.vertices); p = np.zeros(n * 3); me.vertices.foreach_get('co', p)
    me.calc_loop_triangles(); tri = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', tri)
    names = [g.name for g in o.vertex_groups]; w = np.zeros((n, NB))
    for v in me.vertices:
        for g in v.groups: w[v.index, NO[names[g.group]]] = g.weight
    return game(p.reshape(-1, 3)), tri.reshape(-1, 3), w


def weld(p, t, w):
    _, first, inv = np.unique(np.round(p, 5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); t = inv[t]
    return p[first], t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])], w[first]


def vnormals(p, t):
    n = np.zeros_like(p); c = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], c)
    return unit(n)


def smooth(p, t, times, keep):
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); e = np.unique(np.concatenate([e, e[:, ::-1]]), axis=0); cnt = np.maximum(np.bincount(e[:, 0], minlength=len(p)), 1)[:, None]
    for _ in range(times):
        m = np.zeros_like(p); np.add.at(m, e[:, 0], p[e[:, 1]]); p = p + (m / cnt - p) * (.5 * (1 - keep))[:, None]
    return p


skin = bpy.data.objects['m_skin']
P0, T0, W0 = read(skin); P, T, W = weld(P0, T0, W0)
ARMS, HANDS = W[:, ARM_].sum(1), W[:, HAND_].sum(1)
NECK = J['neck_01']
def collar(v): return NECK[1] - .022 - .25 * (v[..., 2] - NECK[2])            # where the clothes end at the neck: high at the nape, low at the throat
def bare(v): return np.maximum(np.minimum(v[..., 1] - collar(v), .078 - np.abs(v[..., 0])), v[..., 1] - NECK[1] - .015)   # above 0: neck and head. His shoulders are as high as his throat, so beside the neck the clothes begin at a width, not at a height
def edge(y): return np.interp(y, [.99, 1.10, 1.25, 1.40, 1.47], [.20, .135, .085, .055, .04])   # half of the open front of the coat: cut away towards the hips
def lapel(y): return np.interp(y, [1.13, 1.22, 1.375, 1.392, 1.47], [0, .045, .078, .048, .03])   # with a peak
def hem(x): return .995 + .5 * np.abs(np.abs(x) - .055)                          # the two points of the waistcoat

# cloth lies smooth where skin has muscles and a navel, and the belly is rounder than the body below it
PS = smooth(P, T, 12, np.clip(sm(.3, .6, HANDS) + sm(-.02, .01, bare(P)), 0, 1))
k = np.exp(-((PS[:, 1] - 1.10) / .12) ** 2) * np.exp(-(PS[:, 0] / .16) ** 2) * sm(-.03, .07, PS[:, 2]) * (1 - np.clip(ARMS * 2, 0, 1))
PS = PS + np.stack([PS[:, 0] * .10 * k, -.012 * k, .06 * k], -1); NS = vnormals(PS, T); DEEP = -bare(PS)


def shell(mask, off):
    """the faces of the skin whose corners are all in `mask`, lifted by `off`"""
    f = T[mask[T].all(1)]; used, inv = np.unique(f, return_inverse=True); off = np.broadcast_to(off, len(P))
    return dict(v=PS[used] + NS[used] * off[used, None], w=W[used].copy(), f=inv.reshape(-1, 3))


def clip(p, s):
    """keeps what has s > 0 and puts new corners on the line, so that a cut is clean"""
    s = np.where(np.abs(s) < 1e-6, 1e-6, s); f = p['f']; inside = s[f] > 0; c = inside.sum(1); NV, NW, known, nf = [], [], {}, []
    def mid(i, j):
        q = (min(i, j), max(i, j))
        if q not in known:
            t = s[q[0]] / (s[q[0]] - s[q[1]]); known[q] = len(p['v']) + len(NV); NV.append(p['v'][q[0]] * (1 - t) + p['v'][q[1]] * t); NW.append(p['w'][q[0]] * (1 - t) + p['w'][q[1]] * t)
        return known[q]
    for q in np.nonzero((c == 1) | (c == 2))[0]:
        i0 = int(np.argmax(inside[q])) if c[q] == 1 else int(np.argmin(inside[q])); i, j, l = f[q][[i0, (i0 + 1) % 3, (i0 + 2) % 3]]; m, o = mid(i, j), mid(i, l)
        nf += [(i, m, o)] if c[q] == 1 else [(m, j, l), (m, l, o)]
    v = np.concatenate([p['v'], NV]) if NV else p['v']; w = np.concatenate([p['w'], NW]) if NV else p['w']; f = np.concatenate([f[c == 3], np.array(nf, int).reshape(-1, 3)])
    used, inv = np.unique(f, return_inverse=True)
    return dict(v=v[used], w=w[used], f=inv.reshape(-1, 3))


def of(p, c): return p['w'][:, c].sum(1)
def join(*ps):
    o = np.cumsum([0] + [len(p['v']) for p in ps])
    return dict(v=np.concatenate([p['v'] for p in ps]), w=np.concatenate([p['w'] for p in ps]), f=np.concatenate([p['f'] + o[i] for i, p in enumerate(ps)]), uv=np.concatenate([p['uv'] for p in ps]))
def bvh(*ps): q = join(*[dict(p, uv=np.zeros((len(p['f']), 3, 2))) for p in ps]); return BVHTree.FromPolygons(q['v'].tolist(), q['f'].tolist())


# pieces of the one picture: x0, y0, x1, y1
FRONT, BACK, INNER, DARK, HAT, SHOE, BOW, CARD = (0, .5, .5, 1), (.5, .5, 1, 1), (0, 0, .5, .5), (.5, .25, .75, .5), (.75, .25, 1, .5), (.5, 0, .75, .25), (.75, .125, .875, .25), (.875, .125, 1, .25)
WHITE, LINING, WAX = (.75, 0, .8125, .125), (.8125, 0, .875, .125), (.875, 0, .9375, .125)
XS, YS, YB = (-.30, .30), (.95, 1.55), (.50, 1.55)                              # what the large pieces show of him


def planar(p, box, xs, ys, ax=0):
    c = p['v'][p['f']]; u = np.clip((c[..., ax] - xs[0]) / (xs[1] - xs[0]), .002, .998); v = np.clip((c[..., 1] - ys[0]) / (ys[1] - ys[0]), .002, .998)
    p['uv'] = np.stack([box[0] + u * (box[2] - box[0]), box[1] + v * (box[3] - box[1])], -1); return p
def plain(p, box): p['uv'] = np.broadcast_to([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], (len(p['f']), 3, 2)).copy(); return p
def facing(p): c = p['v'][p['f']]; return np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])[:, 2] > 0


# ---------------------------------------------------------------- what he wears
coat = shell((DEEP > -.04) & (HANDS < .8) & (PS[:, 1] > .93), (.0078 + .0062 * sm(.012, .035, DEEP) + .008 * sm(.03, .09, DEEP)) * (1 - .4 * ARMS))   # the collar lies on the shirt
coat = clip(coat, .45 - of(coat, HAND_)); v = coat['v']; coat = clip(coat, np.maximum(v[:, 1] - 1.0, of(coat, ARM_) - .5))
v = coat['v']; coat = clip(coat, -bare(v) - .012); v = coat['v']; coat = clip(coat, np.maximum(np.abs(v[:, 0]) - edge(v[:, 1]), .0 - v[:, 2]))
planar(coat, FRONT, XS, YS); back = ~facing(coat) | (of(coat, ARM_)[coat['f']].mean(1) > .5); coat['uv'][back] = planar(dict(coat), BACK, XS, YB)['uv'][back]
# sleeves: a black cuff at the wrist, the picture of the back has it in its lowest rows
cuff = (of(coat, HAND_)[coat['f']] > .12).all(1); coat['uv'][cuff] = plain(dict(coat), (BACK[0], BACK[1], BACK[2], BACK[1] + .02))['uv'][cuff]

inner = shell((DEEP > -.03) & (ARMS < .7) & (PS[:, 1] > .93), .006 + .006 * sm(.03, .10, DEEP))
v = inner['v']; inner = clip(inner, np.maximum(np.minimum(edge(v[:, 1]) + .05 - np.abs(v[:, 0]), v[:, 2] + .01), bare(v) + .05))    # the front, and a ring around the neck
v = inner['v']; inner = clip(inner, np.minimum(v[:, 1] - .965, .014 - bare(v))); planar(inner, INNER, XS, YS)

trou = shell((PS[:, 1] < 1.06) & (ARMS < .3), .011 + .009 * sm(J['calf_l'][1] + .12, J['calf_l'][1] - .2, PS[:, 1])); trou = clip(trou, 1.035 - trou['v'][:, 1]); planar(trou, DARK, XS, (.1, 1.05))
glove = shell((HANDS > .15) & (ARMS > .5), .0018); glove = clip(glove, of(glove, HAND_) - .3); plain(glove, WHITE)
shoes = bpy.data.objects['m_shoes']; q = weld(*read(shoes)); bpy.data.objects.remove(shoes); shoe = planar(dict(v=q[0], f=q[1], w=q[2]), SHOE, (-.08, .24), (0, .23), 2)
WORN = bvh(coat, inner, trou); near = KDTree(len(coat['v'])); [near.insert(q, i) for i, q in enumerate(coat['v'])]; near.balance()
def on(at, way):
    """where a ray meets what he wears, and how the cloth looks out there"""
    h = WORN.ray_cast(Vector(at), Vector(way), 3); return np.array(h[0]), np.array(h[1]) * (-1 if np.array(h[1]) @ np.array(way) > 0 else 1)
def held(at): return coat['w'][near.find(Vector(at))[1]]


def tube(line, r, sides=6, flat=1.):
    line = np.asarray(line, float); r = np.broadcast_to(r, len(line)); t = unit(np.gradient(line, axis=0)); a = unit(np.cross(t, [0, 0, 1.])); b = np.cross(t, a); th = np.arange(sides) / sides * TAU
    v = (line[:, None] + (a[:, None] * np.cos(th)[None, :, None] + b[:, None] * np.sin(th)[None, :, None] * flat) * r[:, None, None]).reshape(-1, 3)
    i = (np.arange(len(line) - 1)[:, None] * sides + np.arange(sides)[None]).ravel(); j = (np.arange(len(line) - 1)[:, None] * sides + (np.arange(sides)[None] + 1) % sides).ravel()
    return dict(v=v, f=np.concatenate([np.stack([i, j, j + sides], -1), np.stack([i, j + sides, i + sides], -1)]))


def card(at, out, lean, w, deep=.008, wide=.05, tall=.085):
    """a business card that comes out of the cloth at `at`"""
    out = unit(np.asarray(out, float)); up = np.array([math.sin(lean), math.cos(lean), 0.]); r = unit(np.cross(up, out)); up = np.cross(out, r); a, b = at - out * deep - up * .01, at + out * .014 + up * tall
    x0, y0, x1, y1 = CARD; q = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
    return dict(v=np.array([a - r * wide / 2, a + r * wide / 2, b + r * wide / 2, b - r * wide / 2]), f=np.array([[0, 1, 2], [0, 2, 3]]), uv=q[[[0, 1, 2], [0, 2, 3]]], w=np.tile(w, (4, 1)))


cards = []
for x, y, leans in ((.128, 1.335, (-.35, .05, .4)), (.082, 1.125, (-.25, .3)), (-.082, 1.125, (.25, -.3))):   # breast pocket, and both pockets of the waistcoat
    for i, lean in enumerate(leans): at, no = on((x + .012 * (i - 1), y, 1), (0, 0, -1)); cards.append(card(at, no, lean, held(at), deep=.006 - .003 * i))
for s in (1, -1):                                                              # and the pockets at the hips
    for i, lean in enumerate((-.3, .25)): at, no = on((s, 1.07, .035 + .02 * i), (-s, 0, 0)); cards.append(card(at, no, lean * s, held(at), deep=.006 - .003 * i))

# bow tie: two wings and a knot in front of the collar
at, no = on((0, collar(np.array([0, 0, .09])) - .004, 1), (0, 0, -1)); BOWAT = at + [0, 0, .016]; u = np.linspace(0, 1, 7); bow = []
for s in (1, -1): q = tube(BOWAT + np.stack([s * (.006 + .088 * u), .004 * np.sin(u * 3), -.022 * u ** 2], -1), .011 + .027 * u ** .8 - .006 * sm(.8, 1, u), 8, .3); bow.append(q)
bow.append(tube(BOWAT + np.stack([np.linspace(-.017, .017, 5), 0 * u[:5], 0 * u[:5] + .004], -1), [.006, .017, .019, .017, .006], 8, .75))
for q in bow: q['w'] = np.tile(held(at), (len(q['v']), 1)); planar(q, BOW, (BOWAT[0] - .1, BOWAT[0] + .1), (BOWAT[1] - .05, BOWAT[1] + .05))

suit = join(coat, inner, trou, glove, shoe, *cards, *bow)

# ---------------------------------------------------------------- the tails: two long ones, behind the legs
TOP, END = 1.03, J['calf_l'][1] + .07
def behind(x, y): h = WORN.ray_cast(Vector((x, y, -1)), Vector((0, 0, 1)), 2); return h[0][2] if h[0] is not None else np.nan
def tail(s):
    R, C = 11, 5; t = np.linspace(0, 1, R); c = np.linspace(0, 1, C); y = TOP - (TOP - END) * t; xi = .012 + .02 * t; xo = np.interp(t, [0, .45, .85, 1], [.17, .165, .125, .07]); x = s * (xi[:, None] + (xo - xi)[:, None] * c[None])
    zp = np.array([[behind(x[i, j], y[i]) for j in range(C)] for i in range(R)]); zr = np.minimum.accumulate(np.nanmin(np.where(np.isnan(zp), 9, zp), 1)); zp = np.where(np.isnan(zp), zr[:, None], zp)
    hang = sm(.0, .3, t)[:, None]; z = (zp * (1 - hang) + zr[:, None] * hang) - .006 - (.03 * t + .035 * t * t)[:, None]
    v = np.stack([x, np.broadcast_to(y[:, None], x.shape), z], -1).reshape(-1, 3); i = (np.arange(R - 1)[:, None] * C + np.arange(C - 1)[None]).ravel(); f = np.concatenate([np.stack([i, i + 1, i + C + 1], -1), np.stack([i, i + C + 1, i + C], -1)])[:, ::s]
    rim = np.concatenate([np.arange(C), np.arange(1, R) * C + C - 1, (R - 1) * C + np.arange(C - 2, -1, -1), np.arange(R - 2, 0, -1) * C]); n = len(v); a, b = rim, np.roll(rim, -1)
    root = np.array([held(q) for q in v[:C]]); w = np.tile(root, (R, 1)); k = np.repeat(sm(.0, .25, t), C)[:, None]; w = w * (1 - k) + one(f'x_tail_{"l" if s > 0 else "r"}') * k
    k = np.repeat(.38 * sm(.3, .85, t), C)[:, None]; w = w * (1 - k) + one(f'thigh_{"l" if s > 0 else "r"}') * k
    out = planar(dict(v=v, f=f, w=w), BACK, XS, YB); lining = plain(dict(v=v + [0, 0, .006], f=f[:, ::-1], w=w), LINING); side = planar(dict(v=np.concatenate([v, v + [0, 0, .006]]), f=np.concatenate([np.stack([a, b, b + n], -1), np.stack([a, b + n, a + n], -1)]), w=np.concatenate([w, w])), BACK, XS, YB)
    return join(out, lining, side), v[C // 2]
(tail_l, root_l), (tail_r, root_r) = tail(1), tail(-1); tails = join(tail_l, tail_r)

# ---------------------------------------------------------------- the hat, and what else sits on the head
hair = bpy.data.objects['m_hair']; PH = read(hair)[0]
band = np.concatenate([P[(P[:, 1] > 1.675) & (P[:, 1] < 1.705)], PH[(PH[:, 1] > 1.675) & (PH[:, 1] < 1.705)]])
HC = np.array([0, 1.69, (band[:, 2].min() + band[:, 2].max()) / 2]); RX, RZ = np.abs(band[:, 0]).max() + .008, (band[:, 2].max() - band[:, 2].min()) / 2 + .008
ax, az = math.radians(-5), math.radians(-5); TILT = np.array([[math.cos(az), -math.sin(az), 0], [math.sin(az), math.cos(az), 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, math.cos(ax), -math.sin(ax)], [0, math.sin(ax), math.cos(ax)]])
def worn(q): return q @ TILT.T + HC                                             # from the space of the hat to his head
HIGH, SEG = .235, 28
STRIPS = [[(0, HIGH + .006, .99), (.6, HIGH + .004, .99), (1.13, HIGH, .99)],                                             # the lid
          [(1.13, HIGH, .99), (1.04, HIGH * .7, .75), (.985, HIGH * .4, .5), (1.0, .04, .22)],                              # silk, a little waisted
          [(1.0, .04, .2), (1.005, .0, .02)],                                                                                # the ribbon
          [(1.0, .0, .99), (1.3, .001, .99), (1.52, .005, .99), (1.57, .002, .99), (1.5, -.007, .99), (1.0, -.009, .99), (.0, -.009, .99)]]   # the brim, closed below
th = np.pi + np.arange(SEG + 1) / SEG * TAU; hat = []
for strip in STRIPS:
    r, y, pv = (np.array(q)[:, None] for q in zip(*strip)); lift = .024 * np.sin(th[None]) ** 2 * np.clip((r - 1) / .5, 0, 1.1) ** 1.5 * (y > -.008)
    v = np.stack([r * RX * np.sin(th[None]), y + lift, r * RZ * np.cos(th[None])], -1); n = SEG + 1; i = (np.arange(len(strip) - 1)[:, None] * n + np.arange(SEG)[None]).ravel(); f = np.concatenate([np.stack([i, i + 1, i + n + 1], -1), np.stack([i, i + n + 1, i + n], -1)])
    uv = np.stack([HAT[0] + np.broadcast_to(.01 + .98 * np.arange(n) / SEG, v.shape[:2]) * (HAT[2] - HAT[0]), HAT[1] + np.broadcast_to(pv, v.shape[:2]) * (HAT[3] - HAT[1])], -1).reshape(-1, 2)
    hat.append(dict(v=worn(v.reshape(-1, 3)), f=f, uv=uv[f], w=np.tile(one('x_hat'), (len(strip) * n, 1))))
a = math.radians(48); q = card(np.array([1.01 * RX * math.sin(a), .03, 1.01 * RZ * math.cos(a)]), [math.sin(a), 0, math.cos(a)], -.25, one('x_hat'), deep=.0, tall=.075); q['v'] = worn(q['v']); hat.append(q)

# moustache: waxed, with the ends turned up
HEADS = BVHTree.FromPolygons(P.tolist(), T.tolist())
def face(x, y): h = HEADS.ray_cast(Vector((x, y, 1)), Vector((0, 0, -1)), 2); return h[0][2] if h[0] is not None else -1
tip = P[np.argmax(np.where((np.abs(P[:, 0]) < .01) & (P[:, 1] > NECK[1] + .03), P[:, 2], -9))]; LIP = tip[1] - .019; z0 = face(.012, LIP)
SHAPE = np.array([(.002, 0), (.018, -.004), (.036, -.008), (.054, -.007), (.07, .002), (.081, .016), (.083, .031), (.076, .042), (.066, .043), (.061, .036)])
u = np.linspace(0, 1, 28); k = np.linspace(0, 1, len(SHAPE)); mx, my = np.interp(u, k, SHAPE[:, 0]), np.interp(u, k, SHAPE[:, 1]); mr = .0095 * (1 - u) ** .65 + .0016
for s in (1, -1):
    z = np.maximum(np.array([face(s * a, LIP + b) for a, b in zip(mx, my)]) + mr * .7, z0 + .006 - .32 * mx)
    q = tube(np.stack([s * mx, LIP + my, z], -1), mr, 6, .85); q['w'] = np.tile(one('head'), (len(q['v']), 1)); hat.append(plain(q, WAX))
hat = join(*hat)

# ---------------------------------------------------------------- the pictures
C_, RO, ME = np.zeros((S, S, 3)), np.full((S, S), .82), np.zeros((S, S))
RED, BLACK, GOLD, CREAM, LINEN, TEAL, COAL = (.78, .06, .09), (.05, .05, .055), (.92, .68, .18), (.98, .93, .80), (.96, .96, .94), (.04, .58, .57), (.085, .085, .1)
def area(box, xs, ys):
    a, b, c, d = [int(round(q * S)) for q in box]; x = xs[0] + (np.arange(a, c) + .5 - a) / (c - a) * (xs[1] - xs[0]); y = ys[0] + (np.arange(b, d) + .5 - b) / (d - b) * (ys[1] - ys[0])
    return (slice(b, d), slice(a, c)), np.broadcast_to(x[None], (d - b, c - a)), np.broadcast_to(y[:, None], (d - b, c - a))
def put(z, col, k=1., rough=None, metal=None):
    k = np.broadcast_to(np.asarray(k, float), C_[z].shape[:2]); C_[z] = C_[z] * (1 - k[..., None]) + np.asarray(col) * k[..., None]
    if rough is not None: RO[z] = RO[z] * (1 - k) + rough * k
    if metal is not None: ME[z] = ME[z] * (1 - k) + metal * k
def disc(x, y, cx, cy, r, soft=.0015): return sm(r, r - soft, np.hypot(x - cx, y - cy))
def button(z, x, y, cx, cy, r=.011): put(z, (.35, .22, .03), disc(x, y, cx, cy, r + .002)); put(z, GOLD, disc(x, y, cx, cy, r), .3, .9); put(z, (1, .93, .6), disc(x, y, cx - r * .3, cy + r * .3, r * .35))

z, x, y = area(FRONT, XS, YS); d = np.abs(x) - edge(y); put(z, RED, 1, .78)
put(z, (.5, .03, .06), sm(.004, .001, np.abs(y - 1.33)) * (x > .105) * (x < .165))                            # the breast pocket
put(z, BLACK, (d < lapel(y)) * (y > 1.13), .38); put(z, (.6, .04, .07), sm(.0035, .001, np.abs(d - lapel(y))) * (y > 1.13) * (y < 1.46))
for s in (1, -1):
    for by in (1.105, 1.05): button(z, x, y, s * (edge(by) + .03), by)
z, x, y = area(BACK, XS, YB); put(z, RED, 1, .78); put(z, (.5, .03, .06), sm(.003, .001, np.abs(x)) * (y > 1.0))   # the seam down the back
for s in (1, -1): button(z, x, y, s * .045, 1.035, .012)
put(z, BLACK, y < YB[0] + .03, .4)                                                                              # the cuffs
z, x, y = area(INNER, XS, YS); vee = np.minimum(1.275 + 2.1 * np.abs(x), 1.40); wave = np.abs(((x / .028) % 1) - .5) * 2
put(z, CREAM, 1, .7); put(z, GOLD, sm(.42, .58, wave), .62); put(z, (.45, .28, .04), (np.abs(y - 1.125) < .005) * (np.abs(x) > .05) * (np.abs(x) < .115))   # its pockets
put(z, LINEN, y > vee, .6); put(z, (.45, .28, .04), sm(.005, .002, np.abs(y - vee)) * (y < 1.45)); put(z, (.8, .8, .78), (np.abs(x) < .0015) * (y > vee))
for by in (1.335, 1.375): put(z, BLACK, disc(x, y, 0, by, .005), .3)
for by in (1.235, 1.185, 1.135, 1.085, 1.04): put(z, (.3, .2, .03), disc(x, y, 0, by, .0115)); put(z, BLACK, disc(x, y, 0, by, .0095), .3); put(z, (.5, .5, .5), disc(x, y, -.003, by + .003, .003))
put(z, COAL, y < hem(x), .85)
z, x, y = area(DARK, XS, (.1, 1.05)); put(z, COAL, 1, .85); put(z, (.16, .16, .18), sm(.9, 1, np.abs(((x / .02) % 1) - .5) * 2) * .6)   # a fine chalk stripe
z, x, y = area(HAT, (0, 1), (0, 1)); streak = np.interp((x * 97) % 1, np.linspace(0, 1, 40), rng.random(40)); put(z, BLACK, 1, .3); put(z, (.16, .16, .18), streak * .5 * (y > .21)); put(z, RED, y < .21, .5); put(z, (.5, .03, .06), (y < .21) * (y > .185))
z, x, y = area(SHOE, (-.08, .24), (0, .23)); spat = (y > .05 + .9 * np.maximum(x - .03, 0)) * (y > .028 + .5 * np.maximum(-.02 - x, 0)); put(z, BLACK, 1, .22); put(z, LINEN, spat, .7)
for by in (.075, .105, .135): put(z, BLACK, disc(x, y, .02, by, .007) * spat, .3)
z, x, y = area(BOW, (-.1, .1), (-.05, .05)); put(z, TEAL, 1, .5); gx, gy = (x / .026) % 1 - .5, ((y + (np.floor(x / .026) % 2) * .013) / .026) % 1 - .5; put(z, LINEN, sm(.2, .15, np.hypot(gx, gy)))
z, x, y = area(CARD, (0, 1), (0, 1)); put(z, (.98, .98, .95), 1, .55); put(z, (.25, .25, .28), ((np.abs(y - .62) < .022) | (np.abs(y - .52) < .012) | (np.abs(y - .46) < .012)) * (x > .14) * (x < .78)); put(z, RED, (x > .14) * (x < .34) * (y > .72) * (y < .86)); put(z, GOLD, (y > .94))
for box, colour, rough in ((WHITE, LINEN, .65), (LINING, (.07, .06, .07), .5), (WAX, (.11, .075, .05), .3)): z, x, y = area(box, (0, 1), (0, 1)); put(z, colour, 1, rough)
weave = rng.random((S, S)); C_ *= (.95 + .1 * blur(weave, .7))[..., None]
M = {'frack': material('frack', np.clip(C_, 0, 1), mr=np.stack([np.ones((S, S)), np.clip(RO, .2, 1), ME], -1))}

# skin: only head and neck are left; the rest of the photograph is one colour, so that it costs nothing, and his cheeks and nose are rosy
a = load('skin.jpg')[..., :3]; n = a.shape[0]; uvs = np.zeros(len(skin.data.loops) * 2); skin.data.uv_layers[0].data.foreach_get('uv', uvs); uvs = uvs.reshape(-1, 2); loops = np.zeros(len(skin.data.loop_triangles) * 3, int); skin.data.loop_triangles.foreach_get('loops', loops)
tri_uv = uvs[loops].reshape(-1, 3, 2) * n; mid = P0[T0].mean(1); left = (bare(P0[T0]) > -.03).any(1)
def paint(tris, vals):
    out = np.zeros((n, n))
    for q, val in zip(tris, vals):
        x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 2, n)
        if x1 <= x0 or y1 <= y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); d = (q[1, 1] - q[2, 1]) * (q[0, 0] - q[2, 0]) + (q[2, 0] - q[1, 0]) * (q[0, 1] - q[2, 1])
        if abs(d) < 1e-9: continue
        k = ((q[1, 1] - q[2, 1]) * (gx - q[2, 0]) + (q[2, 0] - q[1, 0]) * (gy - q[2, 1])) / d; l = ((q[2, 1] - q[0, 1]) * (gx - q[2, 0]) + (q[0, 0] - q[2, 0]) * (gy - q[2, 1])) / d
        out[y0:y1, x0:x1] = np.maximum(out[y0:y1, x0:x1], ((k >= -.05) & (l >= -.05) & (k + l <= 1.05)) * val)
    return out
used = blur(paint(tri_uv[left], np.ones(left.sum())), 5) > .02
rosy = np.maximum(np.exp(-((np.abs(mid[:, 0]) - .054) ** 2 + (mid[:, 1] - (tip[1] - .006)) ** 2) / .019 ** 2), np.exp(-(mid[:, 0] ** 2 + (mid[:, 1] - tip[1]) ** 2 + (mid[:, 2] - tip[2]) ** 2) / .015 ** 2)) * (mid[:, 2] > tip[2] - .09)
rosy = np.clip(blur(paint(tri_uv[left & (rosy > .03)], rosy[left & (rosy > .03)]), 5), 0, 1)[..., None] * .5
a = a * (1 - rosy) + np.array((.82, .25, .22)) * rosy; a = np.where(used[..., None], a, a[used].mean(0))
M['skin'] = material('skin', np.clip(a, 0, 1), .55)
M['eyes'] = material('eyes', load('eyes.png')[::2, ::2, :3], .22)
for name, tint in (('brows', (.13, .09, .06)), ('lashes', (.1, .07, .05))): a = load(f'{name}.webp'); a[..., :3] = tint; M[name] = material(name, a[::2, ::2] if len(a) > 600 else a, .45, alpha='BLEND')
a = load('hair.webp'); a[..., :3] = a[..., :3].mean(-1, keepdims=True) * np.array((.34, .26, .21)) + np.array((.02, .015, .01)); M['hair'] = material('hair', a[::2, ::2] if len(a) > 600 else a, .5, alpha='MASK')
M['teeth'] = material('teeth', (.93, .9, .82), .3)
print('pictures drawn')


# ---------------------------------------------------------------- putting him together
def make(name, p, mat):
    """a skinned mesh from arrays; at most four bones for every corner"""
    pos, w = p['v'], p['w']; me = bpy.data.meshes.new(name); me.from_pydata(np.stack([pos[:, 0], -pos[:, 2], pos[:, 1]], -1).tolist(), [], p['f'].tolist())
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', p['uv'].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    top = np.argsort(-w, 1)[:, :4]; val = np.take_along_axis(w, top, 1); val /= val.sum(1, keepdims=True); groups = {}
    for i in range(len(pos)):
        for b, x in zip(top[i], val[i]):
            if x > .004: groups.setdefault(int(b), []).append((i, float(x)))
    for b, l in groups.items():
        g = o.vertex_groups.new(name=NAMES[b])
        for i, x in l: g.add([i], x, 'REPLACE')
    o.parent = arm; o.modifiers.new('Armature', 'ARMATURE').object = arm
    return o


bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT'); ref = arm.data.edit_bones['spine_03'].matrix.to_3x3()
def new_bone(name, parent, at):
    b = arm.data.edit_bones.new(name); b.head = (0, 0, 0); b.tail = (0, 0, .12); m = ref.to_4x4(); m.translation = Vector((at[0], -at[2], at[1])); b.matrix = m; b.parent = arm.data.edit_bones[parent]
new_bone('x_hat', 'head', HC); new_bone('x_tail_l', 'pelvis', root_l); new_bone('x_tail_r', 'pelvis', root_r)
bpy.ops.object.mode_set(mode='OBJECT')
arm.pose.bones['x_hat']['swing'] = [2.6, 0., 3.4, 1.7, .1]; arm.pose.bones['x_tail_l']['swing'] = [6., 0., 2.2, 2.3, 0.]; arm.pose.bones['x_tail_r']['swing'] = [6., 0., -2.2, 2.3, .42]

made = [make('m_frack', suit, M['frack']), make('m_x_hat', hat, M['frack']), make('m_x_tails', tails, M['frack'])]
for name in ('skin', 'eyes', 'brows', 'lashes', 'teeth', 'hair'):
    me = bpy.data.objects[f'm_{name}'].data; me.materials.clear(); me.materials.append(M[name])


def drop(o, doomed):
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[f for f in b.faces if doomed(f)], context='FACES'); b.to_mesh(o.data); b.free()
def under(p): q = (p - HC) @ TILT; return (q[:, 1] > .0) & ((q[:, 0] / RX) ** 2 + (q[:, 2] / RZ) ** 2 < 1.35)      # inside the hat
gone = (bare(P0) < .003) | (under(P0) & (((P0 - HC) @ TILT)[:, 1] > .012)); drop(skin, lambda f: all(gone[v.index] for v in f.verts))
eyes = bpy.data.objects['m_eyes']; uvs = eyes.data.uv_layers[0].data; lens = {p.index for p in eyes.data.polygons if all(uvs[i].uv[0] > .86 and uvs[i].uv[1] < .14 for i in p.loop_indices)}; drop(eyes, lambda f: f.index in lens)   # the glass before the eye
gone = under(PH); drop(hair, lambda f: all(gone[v.index] for v in f.verts))
for o in (skin, hair):
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); b.to_mesh(o.data); b.free()

# shade in the folds, as colour of the corners: under the brim, under the belly, between the tails
solid = [skin, *made]; vs, fs, base = [], [], 0
for o in solid:
    p = game(np.array([v.co for v in o.data.vertices])); o.data.calc_loop_triangles(); t = np.array([l.vertices[:] for l in o.data.loop_triangles]); vs.append(p); fs.append(t + base); base += len(p)
every = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(fs).tolist()); rays = unit(rng.standard_normal((10, 3)))
for o, p, t in zip(solid, vs, fs):
    t = t - t.min(); keys = {}; same = np.array([keys.setdefault(tuple(np.round(x, 5)), i) for i, x in enumerate(p)]); nn = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for i in range(3): np.add.at(nn, same[t[:, i]], f)
    nn = unit(nn[same]); light = np.zeros(len(p))
    for i in range(len(p)):
        if same[i] != i: continue
        s = 0.
        for r in rays:
            d = unit(r + nn[i] * 1.05); hit = every.ray_cast(Vector(p[i] + nn[i] * .016), Vector(d), .13)[3]; s += 1 if hit is None else hit / .13   # starts above the layer that lies on this one
        light[i] = s / len(rays)
    light = light[same]; k = sm(.08, .9, light)[:, None]; col = np.array([.46, .4, .42]) * (1 - k) + k
    at = o.data.color_attributes.new('Shade', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel()); o.data.color_attributes.active_color = at
    print(o.name, len(p), 'corners', len(t), 'triangles', 'light', round(float(light.mean()), 2))

for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(WORK / 'drehtuer_raw.glb'), export_format='GLB', export_yup=True, export_extras=True, export_attributes=True, export_animations=False, export_morph=True, export_morph_normal=False,
                          export_image_format='WEBP', export_image_quality=82, export_vertex_color='ACTIVE', export_influence_nb=4)
print('written', os.path.getsize(WORK / 'drehtuer_raw.glb') // 1024, 'KB')

if 'look' in sys.argv:
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'
    for m in M.values():                                                    # Blender does not multiply the shade by itself
        t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); l = b.inputs['Base Color'].links
        if l and m.name in ('frack', 'skin'):
            a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Shade'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; src = l[0].from_socket; t.links.new(src, x.inputs[6]); t.links.new(a.outputs[0], x.inputs[7]); t.links.new(x.outputs[2], b.inputs['Base Color'])
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.55, .6, .7, 1); bg.inputs[1].default_value = .7
    for pos, col, e in (((2.5, -3, 3), (1, .92, .85), 260), ((-3, 2.5, 2.4), (.7, .8, 1), 220), ((3, 2.5, 1.6), (1, .9, .8), 160)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.color, l.size = e, col, 1.2; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; sc.render.resolution_y = 760; sc.render.resolution_percentage = 100; sc.view_settings.view_transform = 'Standard'
    for name, at, to, lens, wide in (('front', (0, -5.2, 1.1), (0, 0, 1.0), 62, 520), ('back', (0, 5.2, 1.3), (0, 0, 1.0), 62, 520), ('side', (5.2, 0, 1.1), (0, 0, 1.0), 62, 520), ('three', (2.9, -4.2, 1.5), (0, 0, 1.02), 62, 520), ('face', (.3, -1.0, 1.66), (0, -.03, 1.64), 62, 640), ('neck', (.42, -.62, 1.78), (.06, -.02, 1.46), 62, 640)):
        cam.location = at; cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens; sc.render.resolution_x = wide; sc.render.filepath = str(WORK / f'look-{name}.png'); bpy.ops.render.render(write_still=True)
