"""Ignaz Glut, half man, half dragon: everything on top of the body that base.py makes.

    python tools/characters/heroes/base.py drache
    python tools/characters/heroes/drache.py <work>/drache/base.glb <work>/drache/drache_raw.glb [part of the full size of the pictures, for a quick look: 0.5]

Plain Python with numpy, scipy, numba and Pillow; Blender is not needed. All plates, spikes, horns and the tail are laid onto the surface of the body and
take weights and shape keys from the spot they sit on. The scales are drawn in 3D: every one is a small tilted shield on the surface, the pictures
are what the corners of the texture see of them.
"""
import io, json, struct, sys
import numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree

SRC, OUT, Q = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
FACES = ['angry', 'pain', 'smile', 'blink', 'open']
rng = np.random.default_rng(11)
V3 = lambda *a: np.array(a, float)
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)
def smooth(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * np.asarray(t)[..., None] if np.ndim(a) else a + (b - a) * t

# ---------------------------------------------------------------- the body
TYPE = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def read(path):
    raw = open(path, 'rb').read(); n = int.from_bytes(raw[12:16], 'little'); js = json.loads(raw[20:20 + n]); b = np.frombuffer(raw, 'u1', offset=28 + n)
    def part(view, off, t, n, k):
        v = js['bufferViews'][view]; size = t.itemsize * k
        return b[(v.get('byteOffset', 0) + off + np.arange(n) * v.get('byteStride', size))[:, None] + np.arange(size)].copy().view(t)
    def arr(i):
        a = js['accessors'][i]; t, k, n = np.dtype(TYPE[a['componentType']]), WIDE[a['type']], a['count']
        r = part(a['bufferView'], a.get('byteOffset', 0), t, n, k) if 'bufferView' in a else np.zeros((n, k), t)
        if 'sparse' in a:
            s = a['sparse']; i = part(s['indices']['bufferView'], 0, np.dtype(TYPE[s['indices']['componentType']]), s['count'], 1)[:, 0]
            r[i] = part(s['values']['bufferView'], 0, t, s['count'], k)
        return r / np.iinfo(t).max if a.get('normalized') else r
    m = {}
    for node in js['nodes']:
        if 'mesh' not in node: continue
        p = js['meshes'][node['mesh']]['primitives'][0]; at = p['attributes']
        m[node['name'][2:]] = dict(p=arr(at['POSITION']).astype(float), uv=arr(at['TEXCOORD_0']).astype(float), j=arr(at['JOINTS_0']).astype(int), w=arr(at['WEIGHTS_0']).astype(float),
                                   t=arr(p['indices']).reshape(-1, 3).astype(int), d=[arr(t['POSITION']).astype(float) for t in p.get('targets', [])])
    return js, m
js, base = read(SRC)
BONES = [n for n in js['nodes'] if 'mesh' not in n and 'extras' not in n]
NAME = {b['name']: i for i, b in enumerate(BONES)}
AT = np.zeros((len(BONES), 3)); PARENT = [-1] * len(BONES)
for i, b in enumerate(BONES):
    for c in b.get('children', []): PARENT[c] = i
for i, b in enumerate(BONES): AT[i] = V3(*b['translation']) + (AT[PARENT[i]] if PARENT[i] >= 0 else 0)
joint = lambda n: AT[NAME[n]]

def normals(p, t):
    n = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], f)
    return unit(n)
def top4(d): i = np.argsort(-d, 1)[:, :4]; w = np.take_along_axis(d, i, 1); return i, w / np.maximum(w.sum(1, keepdims=True), 1e-9)

skin = base['skin']
_, FIRST, WELD = np.unique(np.round(skin['p'] * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True); WELD = WELD.ravel()
P, F, D = skin['p'][FIRST].copy(), WELD[skin['t']], [d[FIRST] for d in skin['d']]
UV0 = skin['uv'][FIRST]
DENSE = np.zeros((len(P), len(BONES)))
for k in range(4): np.add.at(DENSE, (np.arange(len(P)), skin['j'][FIRST][:, k]), skin['w'][FIRST][:, k])
weight = lambda *names: DENSE[:, [NAME[n] for n in names]].sum(1)
both = lambda *names: weight(*[f'{n}_{s}' for n in names for s in 'lr'])
FINGER = [f'{f}_0{i}' for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3)]
HEAD, ARM, HAND = weight('head'), both('upperarm', 'lowerarm', 'hand', *FINGER), both('hand', *FINGER)
FORE, FOOT, LEG = both('lowerarm'), both('foot', 'ball'), both('thigh', 'calf', 'foot', 'ball')
N = normals(P, F)

# ---- the face: no longer human, but everything in it still moves
eye = base['eyes']['p']; EL = eye[eye[:, 0] > 0].mean(0); ER = EL * V3(-1, 1, 1)
front = smooth(.1, .5, N[:, 2]) * smooth(.4, .7, HEAD)
ax, X, Y = np.abs(P[:, 0]), P[:, 0], P[:, 1]
inside = (ax < .012) & (HEAD > .8) & (N[:, 2] > .3)
nose = np.where(inside & (Y < EL[1] - .012) & (Y > EL[1] - .055))[0]; NOSE = P[nose[np.argmax(P[nose, 2])]].copy()
lower = np.where((ax < .004) & (D[4][:, 1] < -.6 * np.abs(D[4][:, 1]).max()) & (N[:, 2] > 0))[0]; MOUTH = P[lower[np.argmax(P[lower, 1])]].copy()
def line(points, wide):  # nearness to a line on the front of the face, given as x (left half), y
    q = np.stack([ax, Y], 1); best = np.full(len(P), 9.0); pts = np.array(points, float)
    for a, b in zip(pts, pts[1:]):
        t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); best = np.minimum(best, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1))
    return np.exp(-(best / wide) ** 2)
ex, ey = EL[0], EL[1]
brow = line([(.012, ey + .012), (ex, ey + .021), (ex + .026, ey + .02), (ex + .042, ey + .034)], .0075) * front
cheek = line([(.026, ey - .024), (ex + .02, ey - .022), (ex + .042, ey - .008)], .009) * smooth(-.2, .3, N[:, 2]) * (HEAD > .5)
crest = line([(0, ey - .01), (0, ey + .11)], .0065) * smooth(-.3, .2, N[:, 2]) * (HEAD > .5)
snout = lambda q: .026 * np.exp(-np.abs(q[:, 0] / .034) ** 2.4 - np.abs((q[:, 1] - .45 * NOSE[1] - .55 * MOUTH[1]) / .037) ** 2.4)   # how far mouth and nose come forward
muzzle = snout(P) * smooth(MOUTH[2] - .06, MOUTH[2] - .02, P[:, 2]) * (HEAD > .5); sweep = .3 * np.maximum(Y - ey - .03, 0) * smooth(.3, .7, HEAD)
slits = np.exp(-((ax - .0095 - .4 * (Y - NOSE[1])) / .0028) ** 2 - ((Y - NOSE[1] - .002) / .009) ** 4) * (P[:, 2] > NOSE[2] - .03) * front
flat = np.exp(-(X / .016) ** 2 - ((Y - NOSE[1]) / .02) ** 2) * front
P += N * (brow * .012 + cheek * .0085 + crest * .004 - slits * .003)[:, None] + V3(0, 0, 1) * (brow * .004 + muzzle - flat * .010 - sweep)[:, None] - V3(0, 1, 0) * (brow * .003)[:, None]
P[:, 0] += np.sign(X) * flat * .0045
for q in (NOSE, MOUTH): q[2] = P[np.argmin(np.linalg.norm(P - V3(0, q[1], q[2]), axis=1)), 2]
E2 = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); E2 = np.concatenate([E2, E2[:, ::-1]])
A = coo_matrix((np.ones(len(E2)), (E2[:, 0], E2[:, 1])), (len(P), len(P))).tocsr(); A.data[:] = 1; A = A.multiply(1 / np.maximum(A.sum(1), 1)).tocsr()
base['teeth']['p'][:, 2] += snout(base['teeth']['p'])
ear = np.maximum(*[smooth(.062, .038, np.linalg.norm(UV0 - np.array([.846, v]), axis=1)) for v in (.375, .658)]) * (HEAD > .5)
for _ in range(90): P += ear[:, None] * (A @ P - P)
one_ = np.arange(len(skin['uv']))   # the folds of the ears are flat now and lie below the fins: a fan of triangles does
for v in (.375, .658): m = (np.linalg.norm(skin['uv'] - np.array([.846, v]), axis=1) < .036) & (HEAD[WELD] > .5); m = np.where(m)[0]; one_[m] = m[np.argmin(np.linalg.norm(skin['uv'][m] - np.array([.846, v]), axis=1))]
skin['t'] = one_[skin['t']]; skin['t'] = skin['t'][(skin['t'][:, 0] != skin['t'][:, 1]) & (skin['t'][:, 1] != skin['t'][:, 2]) & (skin['t'][:, 2] != skin['t'][:, 0])]; F = WELD[skin['t']]
N = normals(P, F)
def thin(region, gone):
    """Takes the shortest edges out, `gone` triangles in all; seams of the texture stay."""
    global F
    copies = np.bincount(WELD); t = skin['t']; start = len(t)
    for _ in range(12):
        if start - len(t) >= gone: break
        e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); e = np.concatenate([e, e[:, ::-1]]); a, b = WELD[e[:, 0]], WELD[e[:, 1]]; ok = (copies[b] == 1) & region[a] & region[b]; e, a, b = e[ok], a[ok], b[ok]
        cost = np.linalg.norm(P[a] - P[b], axis=1) * (1 + 7 * (1 - (N[a] * N[b]).sum(1))); at = [[] for _ in range(len(skin['uv']))]; to = np.arange(len(at)); busy = np.zeros(len(at), bool); left = (gone - (start - len(t))) // 2 + 1
        for k, x in enumerate(t): at[x[0]].append(k); at[x[1]].append(k); at[x[2]].append(k)
        for i in np.argsort(cost):
            keep, go = e[i]
            if left <= 0: break
            near = {int(x) for k in at[go] for x in t[k]}
            if busy[list(near)].any(): continue
            tri = t[[k for k in at[go] if keep not in t[k]]]; new = np.where(tri == go, keep, tri); n0, n1 = (np.cross(P[WELD[q[:, 1]]] - P[WELD[q[:, 0]]], P[WELD[q[:, 2]]] - P[WELD[q[:, 0]]]) for q in (tri, new))
            if ((n0 * n1).sum(1) < .5 * np.linalg.norm(n0, axis=1) * np.linalg.norm(n1, axis=1)).any(): continue
            to[go] = keep; busy[list(near)] = True; left -= 1
        t = to[t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]
    skin['t'] = t; F = WELD[t]
thin(HAND > .6, 2100); thin(FOOT > .6, 1500); thin((HEAD > .9) & (UV0[:, 0] > .755) & (UV0[:, 1] > .855), 300)
N = normals(P, F)

# ---------------------------------------------------------------- lying on the body
def closest(q, a, b, c):
    ab, ac, aq = b - a, c - a, q - a; dot = lambda u, v: (u * v).sum(-1)
    d00, d01, d11, d20, d21 = dot(ab, ab), dot(ab, ac), dot(ac, ac), dot(aq, ab), dot(aq, ac)
    den = np.maximum(d00 * d11 - d01 * d01, 1e-18); v, w = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den
    best = np.stack([1 - v - w, v, w], -1); cost = np.where((best >= 0).all(-1), ((best[..., :1] * a + best[..., 1:2] * b + best[..., 2:] * c - q) ** 2).sum(-1), 9e9)
    for p0, p1, i, k in ((a, b, 0, 1), (b, c, 1, 2), (c, a, 2, 0)):
        t = np.clip(dot(q - p0, p1 - p0) / np.maximum(dot(p1 - p0, p1 - p0), 1e-18), 0, 1); e = np.zeros_like(best); e[..., i], e[..., k] = 1 - t, t
        d = ((p0 + t[..., None] * (p1 - p0) - q) ** 2).sum(-1); nearer = d < cost
        cost = np.where(nearer, d, cost); best = np.where(nearer[..., None], e, best)
    return best, cost
class Skin:
    """the surface, or the part of it that belongs to `faces`"""
    def __init__(s, faces, p=None): s.p = P if p is None else p; s.n = normals(s.p, F); s.f = F[faces]; s.tree = cKDTree(s.p[s.f].mean(1))
    def near(s, q, k=14):
        q = np.asarray(q, float).reshape(-1, 3); i = s.tree.query(q, k=k)[1]; f = s.f[i]
        b, c = closest(q[:, None], *(s.p[f[..., m]] for m in range(3))); m = np.argmin(c, 1); r = np.arange(len(q))
        return Spot(f[r, m], b[r, m], s)
    def shoot(s, o, d, far=.35):
        """from `far` outside towards the points o, against the directions d"""
        o, d = np.broadcast_arrays(np.asarray(o, float).reshape(-1, 3), unit(np.asarray(d, float)).reshape(-1, 3)); t = np.full(len(o), far)
        for _ in range(16): q = o + d * t[:, None]; t = np.maximum(t - .97 * np.linalg.norm(s.near(q).p - q, axis=1), 0)
        return s.near(o + d * t[:, None])
class Spot:
    def __init__(s, f, b, of): s.f, s.b = f, b; s.p = (of.p[f] * b[..., None]).sum(1); s.n = unit((of.n[f] * b[..., None]).sum(1))
    def w(s): return (DENSE[s.f] * s.b[..., None]).sum(1)
    def d(s): return [(x[s.f] * s.b[..., None]).sum(1) for x in D]
of = lambda w, least=.5: (w[F].mean(1) > least)
ALL, TRUNK = Skin(np.ones(len(F), bool)), Skin(of(1 - ARM - LEG - HEAD, .45))
LIMB = {(k, s): Skin(of(weight(*[f'{n}_{s}' for n in names]), .3)) for s in 'lr' for k, names in {'arm': ('clavicle', 'upperarm', 'lowerarm', 'hand'), 'leg': ('thigh', 'calf', 'foot')}.items()}

class Mesh:
    def __init__(s): s.p, s.uv, s.w, s.d, s.t, s.n = [], [], [], [], [], 0
    def add(s, p, uv, w, t, d=None):
        s.p.append(p); s.uv.append(uv); s.w.append(w); s.t.append(np.asarray(t) + s.n); s.d.append(d if d is not None else [np.zeros_like(p)] * 5); s.n += len(p)
    def done(s): return dict(p=np.concatenate(s.p), uv=np.concatenate(s.uv), w=np.concatenate(s.w), t=np.concatenate(s.t), d=[np.concatenate([d[k] for d in s.d]) for k in range(5)])
def grid(nu, nv):
    i = (np.arange(nv)[:, None] * (nu + 1) + np.arange(nu)).ravel(); return np.concatenate([np.stack([i, i + 1, i + nu + 2], 1), np.stack([i, i + nu + 2, i + nu + 1], 1)])
plates, horn, tail, leather, metal = Mesh(), Mesh(), Mesh(), Mesh(), Mesh()

def shield(mesh, on, q, h, cell, thick=.004, deep=.003, w=None):
    """One plate: q = its corners (rows from the root to the tip) before they are laid onto the surface, h = height above it."""
    nv, nu = q.shape[0] - 1, q.shape[1] - 1; s = on.near(q); up = h.ravel()[:, None]
    a, b = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); x0, y0, x1, y1 = cell; m = .02
    uv = np.stack([x0 + (x1 - x0) * (m + (1 - 2 * m) * a.ravel()), y0 + (y1 - y0) * (m + (1 - 2 * m) * b.ravel())], 1)
    ring = np.concatenate([np.arange(nv + 1) * (nu + 1), nv * (nu + 1) + np.arange(1, nu + 1), np.arange(nv - 1, -1, -1) * (nu + 1) + nu])
    top, wall = s.p + s.n * up, s.p[ring] + s.n[ring] * np.minimum(up[ring] - thick, -deep); k, n = len(ring), len(top)
    r = np.arange(k - 1); t = np.concatenate([grid(nu, nv), np.stack([n + r, n + k + r + 1, n + r + 1], 1), np.stack([n + r, n + k + r, n + k + r + 1], 1)])
    pick = np.concatenate([np.arange(n), ring, ring]); W = s.w()[pick] if w is None else np.repeat(w[None], len(pick), 0)
    mesh.add(np.concatenate([top, top[ring], wall]), uv[pick], W, t, [d[pick] for d in s.d()])
def scale(mesh, on, c, n, f, wide, long, lift, cell, nu=4, nv=4, keel=.35, tip=.16, w=None):
    n = unit(n); f = unit(f - n * (f @ n)); side = np.cross(f, n); b = np.linspace(0, 1, nv + 1)[:, None]; a = np.linspace(-1, 1, nu + 1)[None]
    half = np.where(b < .4, .78 + .55 * b, np.sqrt(np.maximum(1 - ((b - .4) / .62) ** 2, 0)) * (1 - tip) + tip * .9) * wide / 2
    q = c + side * (a * half)[..., None] + f * ((b - .35) * long + 0 * a)[..., None]
    shield(mesh, on, q, (lift + .0015) * b ** .8 * (1 - keel * np.abs(a) ** 1.5) - .0015, cell, w=w)

def tube(mesh, path, radius, seg, box, w, flat=1.0, up=None, d=None, cap=True):
    """Horn, claw, spike or tail along `path`; `flat` = width over height, `up` = where its height points to."""
    path = np.asarray(path, float); n = len(path); t = unit(np.gradient(path, axis=0)); up = V3(0, 1, 0) if up is None else unit(up); r = np.asarray(radius, float) * np.ones(n)
    p, uv = [], []; u = None
    for i in range(n):
        u = up if u is None else u; u = u - t[i] * (u @ t[i]); u = unit(u); s = np.cross(t[i], u); g = np.linspace(0, 2 * np.pi, seg + 1)[:, None]
        p.append(path[i] + r[i] * (np.cos(g) * u + np.sin(g) * s * flat)); uv.append(np.stack([np.full(seg + 1, box[0] + (box[2] - box[0]) * i / (n - 1)), np.linspace(box[1], box[3], seg + 1)], 1))
    p, uv = np.concatenate(p), np.concatenate(uv); W = w if np.ndim(w) == 2 else np.repeat(w[None], n, 0)
    mesh.add(p, uv, np.repeat(W, seg + 1, 0), grid(seg, n - 1), None if d is None else [np.repeat(x[None], len(p), 0) for x in d])
def curve(points, n):
    """Catmull-Rom through the points, evenly spaced"""
    q = np.array(points, float); q = np.concatenate([[2 * q[0] - q[1]], q, [2 * q[-1] - q[-2]]]); out = []
    for a, b, c, d in zip(q, q[1:], q[2:], q[3:]):
        s = np.linspace(0, 1, 24, endpoint=False)[:, None]; out.append(.5 * (2 * b + (c - a) * s + (2 * a - 5 * b + 4 * c - d) * s ** 2 + (3 * b - a - 3 * c + d) * s ** 3))
    out = np.concatenate(out + [q[-2:-1]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]; g = np.linspace(0, s[-1], n)
    return np.stack([np.interp(g, s, out[:, k]) for k in range(3)], 1)
HORN = (.0, .0, 1.0, .5)
def spike(on, c, d, long, r, bend=V3(0, 0, 0), flat=.6, seg=5, rings=4, w=None, box=HORN, up=None):
    """A spike that grows out of the surface at the spot nearest to c"""
    s = on.near(c); o, n = s.p[0], s.n[0]; d = unit(d); g = np.linspace(0, 1, rings + 1)
    path = o - n * .006 + (d * long + n * .006) * g[:, None] + bend * long * (g ** 2)[:, None]
    tube(horn, path, r * np.r_[1.15, (1 - g[1:]) ** .8 + .02], seg, box, s.w()[0] if w is None else w, flat, up if up is not None else n, [x[0] for x in s.d()])

DARK = [(i / 4, j / 4, (i + 1) / 4, (j + 1) / 4) for j in (0, 1) for i in range(4)]            # cells of the picture of the plates
GOLD = [(i / 2, j / 4, (i + 1) / 2, (j + 1) / 4) for j in (2, 3) for i in range(2)]
HOT = [1, 0, .8, .2, 1, .5, 0, .9]                                                              # how much each of the dark ones glows at its root
dark = lambda first=False: DARK[(1, 3, 6)[rng.integers(3)] if first else rng.integers(8)]
gold = lambda: GOLD[rng.integers(4)]
WAIST = joint('pelvis')[1] + .075; HEM = joint('calf_l')[1] - .075
# ---- shoulders, forearms, shins, back
for s, sx in (('l', 1), ('r', -1)):
    arm, a, e, h = LIMB['arm', s], joint(f'upperarm_{s}'), joint(f'lowerarm_{s}'), joint(f'hand_{s}')
    def rows(on, a, b, out, table, far):
        u = unit(b - a); o = unit(out - u * (out @ u)); g = np.cross(u, o); g *= np.sign(g @ V3(0, 0, 1) or 1); L = np.linalg.norm(b - a)
        for t, angles, wide, long, lift in table:
            first = t == table[0][0]
            for deg in angles:
                r = np.radians(deg); d = o * np.cos(r) + g * np.sin(r); x = on.shoot(a + u * t * L, unit(d - u * max(0, .12 - t) * 3), far)
                scale(plates, on, x.p[0], x.n[0], u, wide, long, lift, dark(first), nv=3 if long < .08 else 4)
    rows(arm, a, e, V3(sx * .75, .65, -.1), [(-.12, (-50, 0, 50), .095, .1, .016), (.12, (-78, -26, 26, 78), .088, .1, .017), (.34, (-55, 0, 55), .08, .095, .015), (.55, (-28, 28), .07, .085, .012)], .2)
    back = np.cross(joint(f'index_01_{s}') - h, joint(f'pinky_01_{s}') - h); back *= np.sign(back @ V3(sx, 1, 0)); OUTER = unit(unit(back) + V3(sx * .6, 0, -.3))
    rows(arm, e, h, OUTER, [(t, (-52, 0, 52) if i % 2 == 0 else (-27, 27), .062 - .024 * t, .07 - .016 * t, .011) for i, t in enumerate((.2, .34, .48, .62, .76, .89))], .16)
    leg, k, f = LIMB['leg', s], joint(f'calf_{s}'), joint(f'foot_{s}')
    rows(leg, k, f, V3(sx * .12, 0, 1), [(t, (-58, 0, 58) if i % 2 == 0 else (-30, 30), .078 - .026 * t, .088 - .02 * t, .012) for i, t in enumerate((.27, .4, .53, .66, .79, .92))], .2)
    for t, long in ((.2, .05), (.4, .06), (.6, .05)):  # they grow back from the forearm
        o = arm.shoot(e + (h - e) * t, OUTER, .16); spike(arm, o.p[0], o.n[0] - unit(h - e) * .9, long, .0115, -unit(h - e) * .25)
    for t, deg, long in ((-.05, 0, .07), (.17, -20, .055), (.17, 24, .055)):
        u = unit(e - a); o = unit(V3(sx * .75, .65, -.1)); g = np.cross(u, o); r = np.radians(deg); x = arm.shoot(a + (e - a) * t, o * np.cos(r) + g * np.sin(r), .2)
        spike(arm, x.p[0] + x.n[0] * .008, x.n[0] + V3(0, .5, -.3), long, .015, V3(0, .3, -.2))
SPINE = [n for n in ('spine_01', 'spine_02', 'spine_03', 'neck_01')]
ys = np.arange(joint('neck_01')[1] + .035, WAIST + .02, -.05)
for i, y in enumerate(ys):
    for x, wide, lift, shift in ((.03, .068, .012, 0), (.092, .078, .010, .5), (.158, .07, .008, 1)):
        yy = y - .05 * shift
        if yy < WAIST + .01 or (x > .12 and (yy > ys[0] - .14 or yy < WAIST + .16)) or (x > .06 and yy > ys[0] - .06): continue
        for sx in (1, -1): o = TRUNK.shoot(V3(sx * x, yy, joint('spine_03')[2] + .02), V3(sx * x * 1.2, 0, -1)); scale(plates, TRUNK, o.p[0], o.n[0], V3(sx * .12, -1, 0), wide, .082, lift, dark(i < 2 + (x > .12) * 2), nv=3)
# ---- chest and belly
top, low = joint('clavicle_l')[1] - .012, WAIST + .012; rowsn = 10; dy = (top - low) / rowsn
for i in range(rowsn):
    y0 = top - dy * i; half = np.interp(i, [0, 1, 2, 3, 4, 6, 9], [.105, .15, .16, .15, .122, .108, .1])
    for x0, x1 in (((-half, -.003), (.003, half)) if i < 4 else ((-half, half),)):
        nu = 6 if i < 4 else 10; x = np.linspace(x1, x0, nu + 1)[None]; b = np.linspace(0, 1, 5)[:, None]; c = np.abs(x) / half
        y = y0 - dy * 1.42 * b * (1 - .5 * c ** 3) - .012 * (1 - c) * b; x = x * (1 - .06 * b)
        o = TRUNK.shoot(np.stack([x + 0 * b, y, 0 * x + 0 * b + .03], -1).reshape(-1, 3), V3(0, 0, 1)); shield(plates, TRUNK, o.p.reshape(5, nu + 1, 3), (.0125 * b ** .8 - .0005) * (1 - .3 * c ** 2), (lambda c: c if i else (c[0], c[1] + .13, c[2], c[3]))(GOLD[(i * 2 + (x0 > -.01)) % 4]))
neck0, neck1 = joint('neck_01') + V3(0, -.03, 0), joint('head') + V3(0, .005, .03); THROAT = Skin(of(weight('neck_01', 'head', 'spine_03'), .5))
for t in np.linspace(.8, 0, 7): o = THROAT.shoot(neck0 + (neck1 - neck0) * t, unit(V3(0, -.1 - .75 * t ** 2, 1)), .25); scale(plates, THROAT, o.p[0], o.n[0], V3(0, -1, .1 - .6 * t), .074 - .022 * t, .042, .0045, gold(), nu=6, nv=3, keel=.5, tip=.3)

# ---- head: horns, brows, crest, cheeks, fins
FACE = Skin(of(HEAD, .5)); hc = joint('head') + V3(0, .09, .025); CROWN = P[HEAD > .5][:, 1].max(); headw = np.eye(len(BONES))[NAME['head']]
for sx in (1, -1):
    o = FACE.shoot(hc, V3(sx * .5, 1, .42)); b0, n0 = o.p[0], o.n[0]
    path = curve([b0 - n0 * .014] + [b0 + V3(sx * x, y, z) for x, y, z in ((.02, .026, .002), (.056, .052, -.025), (.095, .085, -.08), (.114, .135, -.15), (.107, .2, -.2), (.086, .272, -.212))], 44)
    g = np.linspace(0, 1, 44); r = .0285 * (1 - g) ** .72 + .0012; saw = (g * 14) % 1; r = r * (1 + .13 * (1 - saw) * smooth(.92, .55, g)) * (1 + .2 * smooth(.07, 0, g))
    tube(horn, path, r, 12, HORN, headw, .84)
    for k, (x, y, z, w, l) in enumerate(((.013, .017, 0, .018, .022), (.028, .024, 0, .02, .024), (.043, .027, 0, .02, .025), (.056, .034, 0, .02, .026))):
        o = FACE.near(V3(sx * x, ey + y, NOSE[2] - .006 - k * .008)); scale(plates, FACE, o.p[0], o.n[0], V3(sx * .9, .55, -.4), w, l, .0055, dark(True), nv=3)
    for k, (x, y, z, long, r) in enumerate(((.03, -.082, .06, .02, .0065), (.052, -.066, .04, .03, .008), (.066, -.045, .018, .038, .009))):  # along the jaw
        spike(FACE, V3(sx * x, ey + y, EL[2] - .06 + z), V3(sx * .8, -.45, -.45), long, r, V3(0, .1, -.4))
    spike(FACE, V3(sx * (ex + .045), ey - .01, EL[2] - .03), V3(sx * .8, .05, -.7), .036, .009, V3(0, .15, -.2)); o = FACE.shoot(V3(sx * .017, MOUTH[1] + .003, MOUTH[2] - .05), V3(0, 0, 1), .15); tube(horn, o.p[0] + V3(0, .001, .0005) + V3(0, -1, .12) * .0135 * np.linspace(0, 1, 5)[:, None], [.0036, .0034, .0026, .0015, .0001], 6, (.7, 0, 1, .5), o.w()[0], .85, V3(0, 0, 1), [x[0] for x in o.d()]); spike(FACE, V3(sx * .012, MOUTH[1] - .05, NOSE[2]), V3(sx * .2, -.8, .5), .02, .007, V3(0, -.1, .3))
    # fin behind the jaw: rays with skin between them, two layers
    a = np.linspace(0, 1, 13)[None]; b = np.linspace(0, 1, 5)[:, None]; root = FACE.near(np.stack([sx * .09 + 0 * a[0], ey + .012 - .085 * a[0], EL[2] - .085 + .012 * a[0]], 1)); ray = np.abs(((a * 4) % 1) - .5) * 2
    out = unit(np.stack([sx * (.85 + 0 * a[0]), .42 - .95 * a[0], -.75 + .15 * a[0]], 1)); L = (.062 + .022 * np.sin(np.pi * a)) * (.7 + .3 * ray)
    q = (root.p - root.n * .004)[None] + out[None] * (L * b)[..., None] + V3(0, 0, -.012) * (b ** 2)[..., None]; nn = unit(np.cross(np.gradient(q, axis=1), np.gradient(q, axis=0))); wide = .0009 + .0022 * ray ** 4 * (1 - .75 * b)
    uv = np.stack([np.repeat(a, 5, 0), .52 + .46 * np.repeat(b, 13, 1)], -1).reshape(-1, 2); W = np.repeat(headw[None], 65, 0)
    for k in (1, -1): t = grid(12, 4); horn.add((q + nn * wide[..., None] * k).reshape(-1, 3), uv, W, t if k > 0 else t[:, ::-1])
for k, (y, w, l) in enumerate(((.022, .015, .02), (.038, .019, .025), (.056, .022, .028), (.076, .024, .03))):
    o = FACE.shoot(V3(0, ey + y - .012, hc[2]), V3(0, .15 + k * .13, 1)); scale(plates, FACE, o.p[0], o.n[0], V3(0, 1, -.2), w, l, .0055, dark(True), keel=.5)
for k, deg in enumerate((52, 72, 92, 112, 132, 152, 170)):
    r = np.radians(deg); d = V3(0, np.sin(r), np.cos(r)); o = FACE.shoot(hc, d); spike(FACE, o.p[0], o.n[0] + V3(0, .2, -.7), .034 + .014 * np.sin(np.pi * (k + 1) / 8), .0105, V3(0, 0, -.35), flat=.5)
for y in np.arange(joint('head')[1] + .02, WAIST + .02, -.052):
    o = ALL.shoot(V3(0, y, joint('spine_03')[2] + .03), V3(0, .1, -1)); spike(ALL, o.p[0] + o.n[0] * .004, o.n[0] + V3(0, -.35, 0), .042, .013, V3(0, -.35, 0), flat=.45)

# ---- claws
for s, sx in (('l', 1), ('r', -1)):
    for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        b = f'{f}_03_{s}'; own = P[DENSE[:, NAME[b]] > .6]; j = joint(b); u = unit(j - joint(f'{f}_02_{s}')); tip = j + u * (((own - j) @ u).max()); h = joint(f'hand_{s}')
        up = np.cross(joint(f'index_01_{s}') - h, joint(f'pinky_01_{s}') - h); up *= np.sign(up @ V3(sx, 1, 0)); up = unit(up - u * (up @ u)) if f != 'thumb' else unit(np.cross(u, V3(0, 0, 1)) * sx)
        g = np.linspace(0, 1, 6)[:, None]; r = .0062 if f != 'pinky' else .0054; path = tip - u * .013 + up * .0028 + u * .033 * g + up * (.004 * np.sin(np.pi * g) - .009 * g ** 2)
        tube(horn, path, r * np.r_[.75, 1.12, 1.02, .8, .5, .04], 6, (.05, 0, .8, .5), np.eye(len(BONES))[NAME[b]], 1.15, up)
    toes = P[(DENSE[:, NAME[f'ball_{s}']] > .8)]; toes = toes[toes[:, 1] < .05]; ball = joint(f'ball_{s}'); foot = np.eye(len(BONES))[NAME[f'ball_{s}']]
    xs = np.sort(np.abs(toes[toes[:, 2] > ball[2] + .02][:, 0])); lo, hi = xs[0], xs[-1]
    for k, (q, wide) in enumerate(((.15, .015), (.4, .0115), (.59, .0108), (.76, .0102), (.92, .0095))):
        x = lo + (hi - lo) * q; near = toes[np.abs(np.abs(toes[:, 0]) - x) < (hi - lo) * .08]; tip = near[np.argmax(near[:, 2])]; g = np.linspace(0, 1, 6)[:, None]
        path = V3(sx * x, max(tip[1], .013) + .004, tip[2] - .02) + V3(sx * .12 * (q - .3), 0, 1) * (.06 if k == 0 else .05) * g + V3(0, 1, 0) * (.006 * np.sin(np.pi * g * .9) - .012 * g ** 2)
        tube(horn, path, wide * np.r_[.8, 1.15, 1.05, .82, .52, .04], 6, (.05, 0, .8, .5), foot, 1.0)

# ---------------------------------------------------------------- the tail: six bones that swing by themselves
ROOT = joint('pelvis') + V3(0, .02, -.06)
way = curve([ROOT, V3(0, ROOT[1] - .015, -.2), V3(0, ROOT[1] - .1, -.4), V3(0, .66, -.6), V3(0, .42, -.74), V3(0, .235, -.89), V3(0, .15, -1.07), V3(0, .165, -1.22)], 46)
s = np.linspace(0, 1, 46); TAIL = [.06, .2, .36, .52, .68, .84]; swing = [[.4, 1.6, 0, 2.9, 0], [.6, 2.4, 0, 2.9, .88], [.8, 3.6, 0, 2.9, .76], [1, 5, 0, 2.9, .64], [1.2, 7, 0, 2.9, .52], [1.5, 9, 0, 2.9, .4]]
joints = [way[int(round(x * 45))] for x in TAIL]; W = np.zeros((46, len(BONES) + 6)); at = np.interp(s, [0, .06] + [x + .08 for x in TAIL[:-1]] + [.92], [0, .5] + [k + 1.5 for k in range(5)] + [6])
W[:, NAME['pelvis']] = np.clip(1 - at, 0, 1)
for k in range(6): W[:, len(BONES) + k] = np.clip(1 - np.abs(at - k - 1), 0, 1)
W /= W.sum(1, keepdims=True); r = np.interp(s, [0, .05, .15, .4, .7, .9, 1], [.098, .09, .076, .057, .034, .018, .006])
tube(tail, way, r, 16, (0, 0, 1, 1), W, .94); TS, TR = s, r
for m in (plates, horn, leather, metal): m.w = [np.pad(w, ((0, 0), (0, 6))) for w in m.w]
for i, x in enumerate(np.linspace(.07, .95, 22)):
    k = x * 45; c = np.stack([np.interp(k, np.arange(46), way[:, m]) for m in range(3)]); u = unit(way[min(45, int(k) + 1)] - way[int(k)]); up = unit(V3(0, 1, 0) - u * u[1]); rr = np.interp(x, s, r); w = np.array([np.interp(k, np.arange(46), W[:, m]) for m in range(W.shape[1])])
    long = np.interp(x, [0, .15, .6, 1], [.038, .055, .042, .028]); g = np.linspace(0, 1, 5)[:, None]
    tube(horn, c + up * (rr - .006) + (up * .8 + u * .65) * long * g + u * long * .35 * g ** 2, .3 * long * np.r_[1.1, (1 - g[1:, 0]) ** .8 + .02], 5, HORN, w, .45, up)
for d, long in ((V3(.75, .1, -.65), .075), (V3(-.75, .1, -.65), .075), (V3(0, .12, -1), .1), (V3(.6, .3, -.2), .045), (V3(-.6, .3, -.2), .045)):
    g = np.linspace(0, 1, 6)[:, None]; tube(horn, way[43 if abs(d[2]) < .3 else 44] + unit(d) * long * g, .011 * np.r_[.9, (1 - g[1:, 0]) ** .8 + .02], 6, HORN, W[45], .6)

# ---------------------------------------------------------------- trousers, belt, knees
WP = np.pad(DENSE, ((0, 0), (0, 6)))
loose = smooth(HEM - .02, HEM + .05, Y) * smooth(WAIST + .03, WAIST - .02, Y) * (ARM < .1) * (1 - HAND)
cloth = P + N * (.0075 + .006 * smooth(joint('calf_l')[1] + .3, joint('calf_l')[1], P[:, 1]))[:, None]
for _ in range(8): cloth += .5 * (loose > .02)[:, None] * (A @ cloth - cloth)
gap = ((cloth - P) * N).sum(1); cloth += N * np.maximum(.0065 - gap, 0)[:, None]
covered = lambda a, b: ((P[F][:, :, 1] < a) & (P[F][:, :, 1] > b)).all(1) & (ARM[F].max(1) < .1)
part = covered(WAIST + .012, HEM); BARE = ~covered(WAIST - .03, HEM + .03)
behind = (np.abs(P[:, 0]) < np.interp(P[:, 1], [WAIST + .04, top - .26, top - .2, top - .05], [.075, .085, .115, .115])) & (np.abs(P[:, 0]) > np.where(P[:, 1] > top - .215, .014, -1)) & (P[:, 1] < top - .035) & (P[:, 1] > WAIST) & (N[:, 2] > .2) & (ARM < .1); BARE &= ~behind[F].all(1)
used, tt = np.unique(F[part], return_inverse=True); tt = tt.reshape(-1, 3)
# the texture keeps the seams of the body: the corners of the picture, not of the surface
ct = skin['t'][part]; cu, ci = np.unique(ct, return_inverse=True); ci = ci.reshape(-1, 3); LEATHER = dict(p=cloth[WELD[cu]], uv=skin['uv'][cu], w=WP[WELD[cu]], t=ci)
u0 = LEATHER['uv'].min(0); u1 = LEATHER['uv'].max(0); LEATHER['uv'] = (LEATHER['uv'] - u0) / (u1 - u0) * V3(.985, .87)[:2] + V3(.007, .007)[:2]
edges = np.sort(np.concatenate([tt[:, [0, 1]], tt[:, [1, 2]], tt[:, [2, 0]]]), 1); e, cnt = np.unique(edges, axis=0, return_counts=True); rim = e[cnt == 1]
leather.add(LEATHER['p'], LEATHER['uv'], LEATHER['w'], LEATHER['t'])
rv = np.unique(rim); inn = cloth[used[rv]] - N[used[rv]] * .02; look = {v: i for i, v in enumerate(rv)}; k = len(rv)      # the hem turns inwards: no thin edge
r2 = np.array([[look[a], look[b]] for a, b in rim]); tri = np.concatenate([np.stack([r2[:, 0], r2[:, 1], r2[:, 1] + k], 1), np.stack([r2[:, 0], r2[:, 1] + k, r2[:, 0] + k], 1)])
leather.add(np.concatenate([cloth[used[rv]], inn]), np.full((2 * k, 2), .5) * V3(1, 1.95)[:2], np.concatenate([WP[used[rv]]] * 2), np.concatenate([tri, tri[:, ::-1]]))
DRESSED = Skin(of(1 - ARM - HEAD, .9), np.where((loose > 0)[:, None], cloth, P))
def belt(mesh, y0, y1, out, box, seg=56, tilt=0):
    g = np.linspace(0, 2 * np.pi, seg + 1); d = np.stack([np.sin(g), 0 * g, np.cos(g)], 1); mid = V3(0, 0, joint('pelvis')[2] + .012)
    ring = [DRESSED.shoot(mid + V3(0, y, 0) + V3(0, 1, 0) * (tilt * d[:, 2:]), d, .32) for y in (y0, y1)]; prof = [(0, -.006), (0, out * .7), (.12, out), (.88, out), (1, out * .7), (1, -.006)]
    q = np.stack([ring[0].p + (ring[1].p - ring[0].p) * t + d * o for t, o in prof]); u, v = np.meshgrid(np.linspace(box[0], box[2], seg + 1), np.linspace(box[1], box[3], 6))
    w = np.stack([ring[int(t > .5)].w() for t, _ in prof]); mesh.add(q.reshape(-1, 3), np.stack([u, v], -1).reshape(-1, 2), np.pad(w.reshape(-1, len(BONES)), ((0, 0), (0, 6))), grid(seg, 5)[:, ::-1])
belt(leather, WAIST + .024, WAIST - .034, .011, (.01, .9, .99, .995))
def metalplate(on, c, n, f, wide, long, lift, cell, **k): m = Mesh(); scale(m, on, c, n, f, wide, long, lift, cell, **k); m.w = [np.pad(w, ((0, 0), (0, 6))) for w in m.w]; o = m.done(); metal.add(o['p'], o['uv'], o['w'], o['t'])
o = DRESSED.shoot(V3(0, WAIST - .006, 0), V3(0, 0, 1)); metalplate(DRESSED, o.p[0], o.n[0], V3(0, -1, 0), .098, .1, .021, (0, 0, .5, .5), nu=8, nv=8, keel=.3, tip=.2)
for sx in (1, -1):
    for deg in (38, 66, 118, 146):
        r = np.radians(deg) * sx; o = DRESSED.shoot(V3(0, WAIST - .005, joint('pelvis')[2] + .012), V3(np.sin(r), 0, np.cos(r))); metalplate(DRESSED, o.p[0], o.n[0], V3(0, -1, 0), .034, .05, .017, (.5, 0, 1, .5), nu=4, nv=4, keel=.3)
    s = 'l' if sx > 0 else 'r'; leg = Skin(of(weight(f'thigh_{s}', f'calf_{s}'), .5), DRESSED.p); k = joint(f'calf_{s}')
    for y, wide, long, lift, cell in ((.075, .098, .08, .012, (.5, .5, 1, 1)), (-.062, .092, .09, .012, (.5, .5, 1, 1)), (.012, .118, .125, .024, (0, .5, .5, 1))):
        o = leg.shoot(k + V3(0, y, 0), V3(sx * .1, 0, 1), .25); metalplate(leg, o.p[0], o.n[0], V3(0, -1, 0), wide, long, lift, cell, nu=8, nv=6, keel=.4, tip=.25)
    # a cuff ends the leather below the knee, plates of metal hang from the belt over the thigh
    mid = k + (joint(f'foot_{s}') - k) * .16; g = np.linspace(0, 2 * np.pi, 25); d = np.stack([np.sin(g), 0 * g, np.cos(g)], 1); wide_ = [leg.shoot(V3(mid[0], y, mid[2]), d, .2) for y in (HEM + .036, HEM - .008)]; prof = [(0, -.004), (0, .005), (.15, .0085), (.85, .0085), (1, .005), (1, -.012)]
    q = np.stack([wide_[0].p + (wide_[1].p - wide_[0].p) * t + d * o_ for t, o_ in prof]); u, v = np.meshgrid(np.linspace(.01, .45, 25), np.linspace(.9, .995, 6)); w = np.stack([wide_[int(t > .5)].w() for t, _ in prof]).reshape(-1, len(BONES)); leather.add(q.reshape(-1, 3), np.stack([u, v], -1).reshape(-1, 2), np.pad(w, ((0, 0), (0, 6))), grid(24, 5)[:, ::-1])
    hip = Skin(of(1 - ARM - HEAD, .9) & (P[F][:, :, 0].mean(1) * sx > -.01), DRESSED.p)
    for i, (y, angles, wide, long, lift) in enumerate(((-.045, (52, 80, 108), .078, .1, .014), (-.115, (58, 86, 112), .076, .105, .013), (-.185, (74, 98), .07, .1, .011))):
        for deg in angles: r_ = np.radians(deg) * sx; o = hip.shoot(V3(sx * .04, WAIST + y, joint('pelvis')[2] + .01), V3(np.sin(r_), 0, np.cos(r_)), .3); metalplate(hip, o.p[0], o.n[0], V3(0, -1, 0), wide, long, lift, (.5, 0, 1, .5), nu=4, nv=3, keel=.3, tip=.3)
# the tail comes out of a sleeve of leather
o = DRESSED.shoot(ROOT + V3(0, -.03, 0), V3(0, -.1, -1), .3); k = int(np.argmin(np.abs(way[:, 2] - o.p[0, 2]))); at_k = np.r_[np.arange(k - 4, k + 3), k + 2.1, k + 2.05]
path = np.stack([np.interp(at_k, np.arange(46), way[:, m]) for m in range(3)], 1); path[-1] = path[-2] = path[-3] + (path[-3] - path[-4]) * .12; path[-1] -= (path[-3] - path[-4]) * .02
tube(leather, path, np.interp(at_k, np.arange(46), TR) * np.r_[1.3, 1.24, 1.17, 1.11, 1.075, 1.055, 1.05, 1.03, .97], 22, (.01, .905, .4, .99), np.stack([np.interp(at_k, np.arange(46), W[:, m]) for m in range(W.shape[1])], 1), .96)

# ---------------------------------------------------------------- painting
@njit
def raster(uv, tri, S):
    idx, bar = np.full((S, S), -1, np.int32), np.zeros((S, S, 3), np.float32)
    for t in range(len(tri)):
        x0, y0 = uv[tri[t, 0]] * S - .5; x1, y1 = uv[tri[t, 1]] * S - .5; x2, y2 = uv[tri[t, 2]] * S - .5
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12: continue
        for y in range(max(0, int(np.ceil(min(y0, y1, y2) - .7))), min(S - 1, int(np.floor(max(y0, y1, y2) + .7))) + 1):
            for x in range(max(0, int(np.ceil(min(x0, x1, x2) - .7))), min(S - 1, int(np.floor(max(x0, x1, x2) + .7))) + 1):
                a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / den; b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / den; c = 1 - a - b
                if min(a, b, c) > -.02 or (min(a, b, c) > -.25 and idx[y, x] < 0): idx[y, x] = t; bar[y, x, 0] = a; bar[y, x, 1] = b; bar[y, x, 2] = c
    return idx, bar
@njit
def rnd(i, j, k):
    n = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791); n = (n ^ (n >> 13)) * 1274126177
    return ((n ^ (n >> 16)) & 65535) / 65535.0
@njit(parallel=True)
def noise(p, f, octaves):
    out = np.zeros(len(p), np.float32)
    for q in prange(len(p)):
        s, amp, tot, v = f, 1.0, 0.0, 0.0
        for o in range(octaves):
            x, y, z = p[q, 0] * s + 37.1 * o, p[q, 1] * s + 11.7, p[q, 2] * s - 5.3 * o; i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); a, b, c = x - i, y - j, z - k
            a, b, c = a * a * (3 - 2 * a), b * b * (3 - 2 * b), c * c * (3 - 2 * c); e = 0.0
            for di in (0, 1):
                for dj in (0, 1):
                    for dk in (0, 1): e += rnd(i + di, j + dj, k + dk) * (a if di else 1 - a) * (b if dj else 1 - b) * (c if dk else 1 - c)
            v += amp * e; tot += amp; amp *= .5; s *= 2.03
        out[q] = v / tot
    return out
@njit
def darts(p, n, r, cell):
    lo = np.array([p[:, k].min() for k in range(3)]); dim = np.array([int((p[:, k].max() - lo[k]) / cell) + 3 for k in range(3)]); first = np.full(dim[0] * dim[1] * dim[2], -1, np.int32); nxt = np.full(len(p), -1, np.int32); keep = []
    for i in range(len(p)):
        a, b, c = int((p[i, 0] - lo[0]) / cell) + 1, int((p[i, 1] - lo[1]) / cell) + 1, int((p[i, 2] - lo[2]) / cell) + 1; ok = True
        for x in range(a - 1, a + 2):
            for y in range(b - 1, b + 2):
                for z in range(c - 1, c + 2):
                    j = first[(x * dim[1] + y) * dim[2] + z] if 0 <= x < dim[0] and 0 <= y < dim[1] and 0 <= z < dim[2] else -1
                    while j >= 0 and ok:
                        e = .5 * (r[i] + r[j])
                        if (p[i, 0] - p[j, 0]) ** 2 + (p[i, 1] - p[j, 1]) ** 2 + (p[i, 2] - p[j, 2]) ** 2 < e * e and n[i, 0] * n[j, 0] + n[i, 1] * n[j, 1] + n[i, 2] * n[j, 2] > 0: ok = False
                        j = nxt[j]
        if ok: q = (a * dim[1] + b) * dim[2] + c; nxt[i] = first[q]; first[q] = i; keep.append(i)
    return np.array(keep)
@njit(parallel=True, fastmath=True)
def shields(p, n, nb, C, CN, CF, CS, R, K):
    """height of the highest scale above every point, which one it is, where on it (0 root .. 1 tip) and how near to its edge"""
    m = len(p); H, T, E, I = np.zeros(m, np.float32), np.zeros(m, np.float32), np.ones(m, np.float32), np.full(m, -1, np.int32)
    for i in prange(m):
        best = 0.0
        for q in range(nb.shape[1]):
            j = nb[i, q]
            if n[i, 0] * CN[j, 0] + n[i, 1] * CN[j, 1] + n[i, 2] * CN[j, 2] < .1: continue
            x, y, z = p[i, 0] - C[j, 0], p[i, 1] - C[j, 1], p[i, 2] - C[j, 2]; a = abs(x * CS[j, 0] + y * CS[j, 1] + z * CS[j, 2]) / R[j]; b = (x * CF[j, 0] + y * CF[j, 1] + z * CF[j, 2]) / R[j]
            r = (a / .68) ** 2.2 + (abs(b) / (.88 if b > 0 else .74)) ** 2.2
            if r >= 1: continue
            t = (b + .74) / 1.62; d = np.sqrt(1 - r); h = R[j] * (.04 + (.10 + .17 * K[j]) * t + (.17 - .09 * K[j]) * d + .05 * K[j] * max(0.0, 1 - a / .16) * d)
            if h > best: best = h; H[i] = h; T[i] = t; E[i] = r; I[i] = j
    return H, T, E, I
def filled(img, have):
    i = distance_transform_edt(~have, return_distances=False, return_indices=True); return img[i[0], i[1]]
def small(a, k):
    return a if k == 1 else a.reshape(a.shape[0] // k, k, a.shape[1] // k, k, -1).mean((1, 3)).reshape(a.shape[0] // k, a.shape[1] // k, *a.shape[2:])
def bump(h, mu, mv):  # normal map of a height in metres; mu, mv: metres that one pixel covers
    hu, hv = np.gradient(h, axis=1) / mu, np.gradient(h, axis=0) / mv; k = np.maximum(1 / mu, 1 / mv); n = np.stack([-hu * mu * k, hv * mv * k, np.ones_like(h)], -1); return unit(n) * .5 + .5
rgb = lambda *c: np.array(c, float) / 255
def lava(e): e = np.clip(e, 0, 1)[..., None]; return np.concatenate([e ** .7, .30 * e ** 1.6, .035 * e ** 2.6], -1) * np.minimum(1, e * 3)
def picture(a, q, lossless=False):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')); f = io.BytesIO(); im.save(f, 'WEBP', quality=q, method=5, lossless=lossless); return f.getvalue()
MATS = {}
def material(name, colour, normal, rough, metalness, glow=None, power=1.0, q=84, qn=88, half=2, halfglow=2):
    rough, metalness = small(np.asarray(rough, float), half), small(np.asarray(metalness, float), half); glow = small(glow, halfglow) if glow is not None else None
    MATS[name] = dict(base=picture(colour, q), normal=picture(normal, qn) if normal is not None else None, orm=picture(np.stack([np.ones_like(rough), rough, metalness], -1), 80), glow=picture(glow, 80) if glow is not None else None, power=power)

# ---- skin
flow = np.zeros((len(BONES), 3))
for i, b in enumerate(BONES): kids = b.get('children', []); flow[i] = unit(AT[kids].mean(0) - AT[i]) if kids and not b['name'].startswith(('spine', 'pelvis', 'Root', 'neck')) else V3(0, -1, 0) if not kids and PARENT[i] < 0 or b['name'].startswith(('spine', 'pelvis', 'Root', 'neck')) else flow[PARENT[i]]
flow[NAME['clavicle_l']], flow[NAME['clavicle_r']] = unit(V3(.6, -.8, 0)), unit(V3(-.6, -.8, 0))
fl = DENSE @ flow; fl = np.where((HEAD > .3)[:, None], unit(P - NOSE - V3(0, 0, .03)) * HEAD[:, None] + fl * (1 - HEAD)[:, None], fl); fl = unit(fl - N * (fl * N).sum(1, keepdims=True))
near = np.min([np.linalg.norm(P - c, axis=1) for c in (EL, ER, MOUTH, NOSE)], 0); fingers = both(*FINGER)
gapw = np.interp(near, [.016, .05, .1], [.0042, .0062, .0095]) * HEAD + .0088 * weight('neck_01') + .0125 * weight('spine_01', 'spine_02', 'spine_03', 'pelvis') + .0115 * both('clavicle', 'upperarm') + .0098 * FORE + .006 * both('hand') + .0044 * fingers + .0105 * both('thigh', 'calf') + .008 * both('foot') + .0062 * both('ball')
gapw = gapw / np.maximum(DENSE.sum(1), .5); near_f = F[BARE]; area = .5 * np.linalg.norm(np.cross(P[near_f[:, 1]] - P[near_f[:, 0]], P[near_f[:, 2]] - P[near_f[:, 0]]), axis=1) / gapw[near_f].mean(1) ** 2
M = 420000; pick = rng.choice(len(near_f), M, p=area / area.sum()); u, v = np.sqrt(rng.random(M)), rng.random(M); bs = np.stack([1 - u, u * (1 - v), u * v], 1); at2 = lambda x: (x[near_f[pick]] * (bs[..., None] if x.ndim > 1 else bs)).sum(1)
sp, sn, sr = at2(P), unit(at2(N)), at2(gapw); keep = darts(sp, sn, sr, .0145)
for _ in range(2):  # evens the pattern out
    lab = cKDTree(np.c_[sp[keep], sn[keep] * .01]).query(np.c_[sp, sn * .01])[1]; c = np.stack([np.bincount(lab, sp[:, k], len(keep)) for k in range(3)], 1) / np.maximum(np.bincount(lab, minlength=len(keep)), 1)[:, None]; keep = np.unique(cKDTree(np.c_[sp, sn * .01]).query(np.c_[c, sn[keep] * .01])[1])
C, CN, R = sp[keep], sn[keep], sr[keep] * 1.09; CF = at2(fl)[keep]; CF = unit(CF - CN * (CF * CN).sum(1, keepdims=True)); CS = np.cross(CF, CN); K = 1 - np.clip(at2(HEAD)[keep] * 1.15 * smooth(.09, .05, at2(near)[keep]), 0, 1)
tone = rng.random(len(C)); big = noise(C, 5.5, 3); shades = np.clip(.06 + smooth(.25, -.5, CN[:, 2]) * .34 + smooth(-.1, .6, CN[:, 1]) * .15 + 1.9 * (big - .5) + .5 * (tone - .5), 0, 1); print('skin: scales', len(C))
crimson, coal, ember, bronze = rgb(188, 28, 22), rgb(34, 13, 16), rgb(232, 84, 40), rgb(186, 112, 58)
def headmap(q):  # the face large on the left, the inside of the mouth and the sockets small on the right
    u, v = q.T; cave, sock = v > .855, u < .2; return np.stack([np.where(cave, .83 + (u - .755) * .9, np.where(sock, .83 + u, (u - .636) * 2.24 + .004)), np.where(cave, .02 + (v - .855) * .9, np.where(sock, .3 + (v - .36), (v - .178) * 1.455 + .004))], 1)
bodymap = lambda q: np.stack([q[:, 0] * 1.29 + .004, np.interp(q[:, 1], [.018, .5, .69, .995], [.004, .6, .61, .997])], 1)
every = skin['t'][BARE]; um = skin['uv'][every].mean(1); ishead = ((um[:, 0] > .635) & (um[:, 1] < .86)) | ((um[:, 0] > .755) & (um[:, 1] > .855)) | ((um[:, 0] < .16) & (um[:, 1] > .36) & (um[:, 1] < .46)); ishead &= ARM[WELD[every]].max(1) < .1; SIZE = int(2048 * Q); NEWUV = skin['uv'].copy()
for part_, sel, to in (('skin', ishead, headmap), ('skin_body', ~ishead, bodymap)):
    st = every[sel]; NEWUV[np.unique(st)] = to(skin['uv'][np.unique(st)]); idx, bar = raster(NEWUV, st, SIZE); have = idx >= 0; f = st[idx[have]]; bb = bar[have].astype(float)
    at_ = lambda x: (x[WELD][f] * (bb[..., None] if x.ndim > 1 else bb)).sum(1)
    p, n = at_(P), unit(at_(N)); tu = P[WELD[st]]; uv3 = NEWUV[st]
    d1, d2, e1, e2 = tu[:, 1] - tu[:, 0], tu[:, 2] - tu[:, 0], uv3[:, 1] - uv3[:, 0], uv3[:, 2] - uv3[:, 0]; det = e1[:, 0] * e2[:, 1] - e2[:, 0] * e1[:, 1]; det = np.where(np.abs(det) < 1e-12, 1e-12, det)[:, None]
    Pu, Pv = (d1 * e2[:, 1:] - d2 * e1[:, 1:]) / det, (d2 * e1[:, :1] - d1 * e2[:, :1]) / det
    nb = cKDTree(C).query(p, k=9, workers=6)[1]; tri_ = idx[have]; lu, lv = np.linalg.norm(Pu, axis=1)[tri_], np.linalg.norm(Pv, axis=1)[tri_]; ar = np.linalg.norm(np.cross(Pu, Pv), axis=1)[tri_]
    H, T, E, I = shields(p, n, nb, C, CN, CF, CS, R, K); fine = lambda q: .00016 * noise(q, 900, 2); H = H + fine(p)
    eps = .0005; hu = (shields(p + (Pu[tri_] / lu[:, None]) * eps, n, nb, C, CN, CF, CS, R, K)[0] + fine(p + (Pu[tri_] / lu[:, None]) * eps) - H) / eps * lu; hv = (shields(p + (Pv[tri_] / lv[:, None]) * eps, n, nb, C, CN, CF, CS, R, K)[0] + fine(p + (Pv[tri_] / lv[:, None]) * eps) - H) / eps * lv
    most = np.maximum(lv / ar, lu / ar); nt = unit(np.stack([-np.clip(hu * most, -2.2, 2.2), np.clip(hv * most, -2.2, 2.2), np.ones(len(p))], 1)) * .5 + .5
    a = np.abs(p[:, 0]); face_, fore_, neck_ = at_(HEAD), at_(FORE), at_(weight('neck_01'))
    shade = np.where(I >= 0, shades[I], 1)
    col = mix(np.where((tone[I] > .5)[:, None], crimson, rgb(150, 17, 24)), coal, shade); pale = smooth(.3, .9, n[:, 2]) * smooth(.12, .05, a) * (1 - face_) * smooth(.2, .8, 1 - at_(ARM)) * .8 + face_ * smooth(-.1, -.75, n[:, 1]) * .8
    col = mix(col, mix(bronze, rgb(120, 58, 34), tone[I]), np.clip(pale, 0, 1)); col = mix(col, ember, .5 * smooth(.62, 1, E) * smooth(.35, .8, T) * (1 - .5 * shade)); col *= (.3 + .7 * smooth(.05, .42, T) * (I >= 0))[:, None]; col *= (.86 + .28 * noise(p, 260, 2))[:, None]
    rough = .36 + .14 * tone[I] + .32 * smooth(.35, .05, T) + .12 * (noise(p, 60, 2) - .5); shiny = .22 * smooth(.1, .4, T)
    def full(x): img = np.zeros((SIZE, SIZE) + x.shape[1:], np.float32); img[have] = x; return filled(img, have)
    hi = full(H); cav = (gaussian_filter(hi, 2.4 * Q) - hi)[have] / sr[keep][np.maximum(I, 0)]; crack = smooth(.016, .05, cav); col *= (1 - .45 * smooth(.004, .03, cav))[:, None]; patch = noise(p, 26, 3); patch = np.maximum(smooth(.5, .7, noise(p, 13, 3)), smooth(.05, .0, np.abs(noise(p, 11, 2) - .5)) * .9)
    heart = np.maximum.reduce([.8 * fore_ * smooth(.02, .1, 1 - at_(HAND)), neck_ * smooth(-.1, .5, n[:, 2]), smooth(.09, .03, a) * (at_(weight('spine_01', 'spine_02', 'spine_03')) > .4), .4 * at_(both('upperarm')), .5 * at_(both('calf', 'foot')), .8 * face_ * smooth(.05, .024, np.min([np.linalg.norm(p - c, axis=1) for c in (EL, ER)], 0))])
    glow = crack * heart * patch * 1.5
    # lids, nostrils and the inside of the mouth
    eyed = np.min([np.linalg.norm(p - c, axis=1) for c in (EL, ER)], 0); er = np.linalg.norm(eye[eye[:, 0] > 0] - EL, axis=1).max(); lid = smooth(er * 1.42, er * 1.12, eyed) * face_; col = mix(col, rgb(16, 7, 8), lid * .9)
    slit = np.exp(-((a - .0085 - .35 * (p[:, 1] - NOSE[1])) / .0021) ** 2 - ((p[:, 1] - NOSE[1] - .002) / .0085) ** 4) * (n[:, 2] > .1) * (face_ > .5) * (p[:, 2] > NOSE[2] - .03); col = mix(col, rgb(8, 3, 3), np.clip(slit * 1.3, 0, 1))
    UVP = (skin['uv'][f] * bb[..., None]).sum(1); mouth = (UVP[:, 0] > .755) & (UVP[:, 1] > .855); col[mouth] = rgb(70, 10, 10); glow[mouth] = .35 * patch[mouth] + .1; nt[mouth] = (.5, .5, 1); glow *= 1 - lid
    material(part_, small(full(col), 2), small(full(nt), 2), small(full(rough), 2), small(full(shiny), 2), small(lava(full(glow)), 2), 2.6, 84, 86, halfglow=1)

# ---- plates: 8 dark cells above, 4 of bronze below
S = int(1024 * Q); v, u = (np.mgrid[0:S, 0:S] + .5) / S; low_ = v > .5; cu, cv = np.where(low_, (u * 2) % 1, (u * 4) % 1), (v * 4) % 1; a, b = np.abs(cu * 2 - 1), cv; which = np.where(low_, 8 + (u * 2).astype(int) + 2 * (v * 4 - 2).astype(int), (u * 4).astype(int) + 4 * (v * 4).astype(int))
flat3 = np.stack([u, v, which * 3.7], -1).reshape(-1, 3); N1, N2, N3 = (noise(flat3, k, o).reshape(S, S) for k, o in ((9, 4), (60, 3), (200, 2)))
rings = .5 + .5 * np.sin((b + .3 * a ** 2 + .05 * N1) * np.where(low_, 38, 62)); keel = np.exp(-(a / .09) ** 2) * smooth(.05, .4, b); hgt = .0007 * rings * smooth(.98, .5, a) + .0016 * keel * ~low_ + .0016 * N1 + .0008 * N2 + .0003 * N3 - .004 * (np.maximum(smooth(.86, 1, a), smooth(.9, 1, b)))
cut = smooth(.60, .72, noise(np.stack([u * 7, v * 40, which * 1.3], -1).reshape(-1, 3), 3, 2).reshape(S, S)); hgt -= .0005 * cut
edge = np.maximum(smooth(.8, .97, a), smooth(.84, .97, b)) * smooth(.25, .6, N2 + .1); vary = np.array([.1, .45, .25, .6, .35, .05, .5, .3])[np.minimum(which, 7)]
red = mix(mix(np.broadcast_to(rgb(24, 9, 12), (S, S, 3)), rgb(182, 26, 22), smooth(.05, .85, b + .5 * (N1 - .5) - vary * .35)), rgb(222, 92, 46), .7 * edge); gol = mix(mix(np.broadcast_to(rgb(198, 128, 62), (S, S, 3)), rgb(96, 48, 24), smooth(.45, .75, N1) * .7 + .25 * (1 - rings)), rgb(250, 200, 120), .7 * edge)
colour = np.where(low_[..., None], gol, red) * (.35 + .65 * smooth(.15, .5, b))[..., None] * (.82 + .36 * N2)[..., None]
ro = np.where(low_, .3, .34) + .22 * (N2 - .3) + .12 * cut + .25 * smooth(.2, 0, b); me = np.where(low_, .82, .45) * smooth(0, .2, b)
gl = smooth(.49, .3, b + .24 * (N1 - .5)) * smooth(.33, .58, N1 + .3 * (N2 - .5)) * np.where(low_, 1.0, np.array(HOT)[np.minimum(which, 7)]); px = .09 / (S / 4)
material('plates', colour, bump(hgt, np.where(low_, .2 / (S / 2), px), px), ro, me, lava(gl), 3.4)

# ---- horn above, skin of the fins below
top_ = v < .5; g = noise(np.stack([u * 2, np.cos(v * 4 * np.pi), np.sin(v * 4 * np.pi)], -1).reshape(-1, 3) * V3(1, 3, 3), 5, 4).reshape(S, S); ring = (u * 14) % 1; hc_ = mix(mix(np.broadcast_to(rgb(66, 47, 40), (S, S, 3)), rgb(150, 114, 82), smooth(.05, .55, u)), rgb(236, 208, 158), smooth(.5, .95, u))
hc_ = hc_ * (.55 + .8 * g)[..., None] * (1 - .45 * smooth(.75, 1, ring) * smooth(.9, .5, u))[..., None]; ray = np.abs(((u * 4) % 1) - .5) * 2; bf = np.clip((v - .52) / .46, 0, 1); web = mix(mix(np.broadcast_to(rgb(150, 24, 18), (S, S, 3)), rgb(240, 120, 40), smooth(.2, 1, bf) * .8), rgb(40, 12, 14), smooth(.72, .92, ray)) * (.7 + .6 * N1)[..., None]
vein = np.exp(-((N1 - .5) / .02) ** 2) * ~top_; hh = np.where(top_, .0016 * g - .0008 * smooth(.7, 1, ring), .0016 * smooth(.6, 1, ray) + .0006 * vein)
material('x_horn', np.where(top_[..., None], hc_, web), small(bump(hh, np.where(top_, .42 / S, .09 / S), np.where(top_, .2 / S, .13 / S)), 2), np.where(top_, .38 + .3 * (g - .4), .42), np.where(top_, .12, .05), lava(np.where(top_, 0, .55 * smooth(.95, .3, ray) * smooth(1, .2, np.abs(bf - .5) * 2) * smooth(.3, .6, N1))), 1.8)

# ---- tail: scales in rows, broad plates of bronze below
LONG = np.linalg.norm(np.diff(way, axis=0), axis=1).sum(); ru = np.interp(u, TS, TR); COLS = 20; step = 2 * np.pi * ru / COLS; row = np.cumsum(LONG / S / (step * .62), axis=1); aro = np.abs(v - .5) * 2; best, tt_, ee, ww = np.zeros((S, S)), np.zeros((S, S)), np.ones((S, S)), np.zeros((S, S))
for k in range(-2, 3):
    rw = np.floor(row) + k; cc = v * COLS - .5 * (rw % 2); col_ = np.floor(cc + .5); x = np.abs(cc - col_); y_ = (row - rw) * .62; belly = aro < .27
    for wide in (False, True):
        aa = aro / .27 * .6 if wide else x; rr_ = (aa / .66) ** 2.2 + (np.abs(y_) / np.where(y_ > 0, .88, .74)) ** 2.2; ok = (rr_ < 1) & (belly == wide); t = (y_ + .74) / 1.62; h = step * (.04 + .27 * t + .08 * np.sqrt(np.maximum(1 - rr_, 0))) * ok
        m = h > best; best, tt_, ee = np.where(m, h, best), np.where(m, t, tt_), np.where(m, rr_, ee); ww = np.where(m, np.sin(rw * 12.9898 + (0 if wide else col_ % COLS) * 78.233) * 43758.5453 % 1, ww)
ring3 = np.stack([u * LONG, .06 * np.cos(v * 2 * np.pi), .06 * np.sin(v * 2 * np.pi)], -1).reshape(-1, 3); M1, M2 = noise(ring3, 7, 3).reshape(S, S), noise(ring3, 24, 3).reshape(S, S); up_ = smooth(.5, .95, aro); dk = np.clip(.02 + .5 * up_ + 1.5 * (M1 - .5) + .5 * (ww - .5), 0, 1)
tc = mix(mix(np.broadcast_to(crimson, (S, S, 3)), coal, dk), mix(np.broadcast_to(bronze, (S, S, 3)), rgb(110, 56, 30), ww * .7), smooth(.34, .24, aro)); tc = mix(tc, ember, .5 * smooth(.6, 1, ee) * smooth(.35, .8, tt_)) * (.35 + .65 * smooth(.45, .62, tt_))[..., None]
halve = lambda x: x.reshape(S // 2, 2, S, -1).mean(1)
material('x_tail', tc, halve(bump(best, np.full((S, S), LONG / S), 2 * np.pi * ru / S)), .36 + .14 * ww + .3 * smooth(.6, .46, tt_), .22 * smooth(.46, .6, tt_) + .3 * smooth(.34, .24, aro), lava(np.maximum(smooth(.6, .47, tt_) * smooth(.46, .62, M2) * smooth(.8, .1, u), smooth(.6, .47, tt_) * smooth(.80, .93, aro) * smooth(.3, .5, M2))), 3.0, halfglow=1)

# ---- leather
L_ = leather.done(); idx, bar = raster(L_['uv'], L_['t'], S); hv_ = idx >= 0; q = (L_['p'][L_['t'][idx[hv_]]] * bar[hv_][..., None]).sum(1); nn_ = normals(L_['p'], L_['t']); nq = unit((nn_[L_['t'][idx[hv_]]] * bar[hv_][..., None]).sum(1)); vv = np.broadcast_to(v, (S, S))[hv_]; uu_ = np.broadcast_to(u, (S, S))[hv_]; band = vv > .893
knee = joint('calf_l'); ky = np.exp(-((q[:, 1] - knee[1]) / .1) ** 2) + np.exp(-((q[:, 1] - joint('thigh_l')[1] + .03) / .09) ** 2) * .9; fold = 1 - np.abs(2 * noise(q * V3(.6, 2.6, .6) + .02 * noise(q, 30, 2)[:, None], 17, 3) - 1); legx = np.interp(q[:, 1], [joint('foot_l')[1], knee[1], joint('thigh_l')[1]], [joint('foot_l')[0], knee[0], joint('thigh_l')[0]]); legz = np.interp(q[:, 1], [joint('foot_l')[1], knee[1], joint('thigh_l')[1]], [joint('foot_l')[2], knee[2], joint('thigh_l')[2]])
seam = np.where(np.abs(q[:, 0]) > legx, np.abs(q[:, 2] - legz - .012), 9); groove = np.exp(-(seam / .0022) ** 2); stitch = np.exp(-((np.abs(seam) - .0062) / .0011) ** 2) * (np.sin(q[:, 1] * 900) > -.2); grain = noise(q, 420, 2); hl = .0045 * fold ** 2 * (.25 + ky) + .0005 * grain - .0016 * groove + .0009 * stitch
bs_ = np.exp(-((np.abs(vv - .9475) - .036) / .004) ** 2) * (np.sin(uu_ * 700) > -.3) * band; hl = np.where(band, .0005 * grain + .001 * bs_, hl); lc = mix(np.broadcast_to(rgb(86, 52, 40), (len(q), 3)), rgb(32, 20, 20), smooth(.3, .7, noise(q, 9, 4))) * (.75 + .6 * fold ** 3 * ky + .25 * grain)[:, None]
lc = mix(lc, rgb(150, 92, 52), np.clip(stitch * .8, 0, 1) * ~band); lc = np.where(band[:, None], mix(np.broadcast_to(rgb(112, 62, 34), (len(q), 3)), rgb(60, 32, 20), noise(q, 40, 3)) * (.7 + .5 * grain)[:, None], lc); lc = mix(lc, rgb(220, 170, 100), bs_ * .7); lr = .46 + .25 * (noise(q, 34, 3) - .5) - .14 * fold ** 3 * ky + .1 * grain
def fullL(x): img = np.zeros((S, S) + x.shape[1:], np.float32); img[hv_] = x; return filled(img, hv_)
material('suitless', fullL(lc), bump(fullL(hl), .00125 * 1024 / S, .00125 * 1024 / S), fullL(lr), np.zeros((S, S)))

# ---- metal
m_ = S // 2; v, u = (np.mgrid[0:m_, 0:m_] + .5) / m_; cu, cv = (u * 2) % 1, (v * 2) % 1; a, b = np.abs(cu * 2 - 1), cv; X_ = np.stack([u, v, 0 * u], -1).reshape(-1, 3); n1, n2 = noise(X_, 12, 4).reshape(m_, m_), noise(X_ * V3(1, 9, 1), 40, 2).reshape(m_, m_)
buckle = (u < .5) & (v < .5); kn = (u < .5) & (v > .5); gem = np.hypot(a, (b - .42) * 2.1); rimm = np.maximum(smooth(.78, .9, a), np.maximum(smooth(.82, .93, b), smooth(.1, .03, b))); hm = .0022 * rimm + .0005 * n1 - .0003 * smooth(.6, .7, n2) + np.where(buckle, .003 * smooth(.34, .24, gem) - .003 * np.exp(-((gem - .42) / .07) ** 2), 0) + np.where(kn, .003 * np.exp(-((a - .5 + .35 * b) / .07) ** 2) + .003 * np.exp(-(a / .06) ** 2), 0)
mc = mix(mix(np.broadcast_to(rgb(118, 108, 104), (m_, m_, 3)), rgb(52, 46, 48), smooth(.35, .7, n1)), rgb(214, 150, 78), np.clip(rimm + np.where(kn, np.exp(-(a / .07) ** 2), 0), 0, 1)); mc = np.where((buckle & (gem < .34))[..., None], rgb(120, 24, 8), mc)
material('metal', mc, bump(hm, .1 / (m_ / 2), .1 / (m_ / 2)), .3 + .22 * n1 + .1 * n2, np.where(buckle & (gem < .34), 0, .95), lava(np.where(buckle, smooth(.36, .1, gem) * (.45 + .8 * n1), 0)), 3.5)

# ---- eyes and teeth
ev = base['eyes']; side_ = np.where(ev['p'][:, :1] > 0, 1, 0); cen = np.where(side_, EL, ER); dirs = ev['p'] - cen; m_ = max(128, int(512 * Q)); idx, bar = raster(ev['uv'], ev['t'], m_); he = idx >= 0; d = unit((dirs[ev['t'][idx[he]]] * bar[he][..., None]).sum(1)); rad = np.hypot(d[:, 0], d[:, 1]) + (d[:, 2] < 0) * 2
an = np.arctan2(d[:, 1], d[:, 0]); fib = noise(np.stack([np.cos(an) * 3, np.sin(an) * 3, rad * .8], 1), 5, 3); IR = .56; sl = np.abs(d[:, 0]) / (.105 * np.sqrt(np.maximum(1 - (d[:, 1] / .5) ** 2, 1e-4))); pup = smooth(1.12, .88, sl) * (np.abs(d[:, 1]) < .5) * (d[:, 2] > 0); q = rad / IR
ec = mix(mix(np.broadcast_to(rgb(255, 196, 60), (len(d), 3)), rgb(226, 88, 12), smooth(.25, .85, q + .35 * (fib - .5))), rgb(30, 8, 5), smooth(.84, 1.02, q)); ec = mix(ec, rgb(4, 2, 2), pup); eg = ec * (smooth(1, .72, q) * (1 - pup) * (.55 + .8 * fib))[:, None]
def fullE(x): img = np.zeros((m_, m_) + x.shape[1:], np.float32); img[he] = x; return filled(img, he)
material('eyes', fullE(ec), None, np.full((m_, m_), .16), np.zeros((m_, m_)), fullE(eg) * rgb(255, 180, 80), 2.6, 90)
th = np.asarray(Image.open(SRC.replace('base.glb', 'tex/teeth.jpg')).convert('RGB').resize((256, 256), Image.LANCZOS)) / 255.; material('teeth', th * rgb(236, 214, 170), None, np.full((256, 256), .3), np.zeros((256, 256)))

# ---------------------------------------------------------------- the file
PAD6 = lambda w: np.pad(w, ((0, 0), (0, 6))) if w.shape[1] == len(BONES) else w
def compact(p, uv, w, t, d=None): k, i = np.unique(t, return_inverse=True); return dict(p=p[k], uv=uv[k], w=PAD6(w[k]), t=i.reshape(-1, 3), d=[x[k] for x in d] if d else None)
def own(m, keep=None): w = np.zeros((len(m['p']), len(BONES))); [np.add.at(w, (np.arange(len(w)), m['j'][:, k]), m['w'][:, k]) for k in range(4)]; return compact(m['p'], m['uv'], w, m['t'] if keep is None else m['t'][keep], m['d'])
parts = {'skin': compact(P[WELD], NEWUV, DENSE[WELD], every[ishead], [x[WELD] for x in D]) | {'n': N[WELD][np.unique(every[ishead])]}, 'skin_body': compact(P[WELD], NEWUV, DENSE[WELD], every[~ishead]) | {'n': N[WELD][np.unique(every[~ishead])]}, 'eyes': own(base['eyes'], (unit(dirs)[ev['t']][:, :, 2] > .2).any(1)), 'teeth': own(base['teeth'])}
for name, m in dict(plates=plates, x_horn=horn, x_tail=tail, suitless=leather, metal=metal).items(): o = m.done(); parts[name] = compact(o['p'], o['uv'], o['w'], o['t'], o['d'] if name in ('plates', 'x_horn') else None)
class File:
    def __init__(s): s.b, s.v, s.a = bytearray(), [], []
    def view(s, raw, target=None): s.b += b'\0' * (-len(s.b) % 4); s.v.append({'buffer': 0, 'byteOffset': len(s.b), 'byteLength': len(raw)} | ({'target': target} if target else {})); s.b += raw; return len(s.v) - 1
    def acc(s, a, kind, comp, target=None, box=False): a = np.ascontiguousarray(a); s.a.append({'bufferView': s.view(a.tobytes(), target), 'componentType': comp, 'count': len(a), 'type': kind} | ({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if box else {})); return len(s.a) - 1
g, images, textures, mats, meshes, count = File(), [], [], [], [], 0
nodes = [dict(name=b['name'], translation=b['translation']) | ({'children': list(b['children'])} if b.get('children') else {}) for b in BONES]; tailbones = []
for k in range(6):
    before = joint('pelvis') if k == 0 else joints[k - 1]; nodes.append({'name': f'x_tail_{k + 1}', 'translation': (joints[k] - before).tolist(), 'extras': {'swing': swing[k]}}); nodes[NAME['pelvis'] if k == 0 else len(nodes) - 2].setdefault('children', []).append(len(nodes) - 1)
def texture(raw): images.append({'bufferView': g.view(raw), 'mimeType': 'image/webp'}); textures.append({'extensions': {'EXT_texture_webp': {'source': len(images) - 1}}, 'sampler': 0}); return {'index': len(textures) - 1}
kids = [0]
for name, m in parts.items():
    p, t = m['p'].astype('<f4'), m['t']; i, w = top4(m['w']); n = m.get('n', normals(m['p'], t)); count += len(t); real = {'suitless': 'trousers'}.get(name, name)
    at = {'POSITION': g.acc(p, 'VEC3', 5126, 34962, True), 'NORMAL': g.acc(n.astype('<f4'), 'VEC3', 5126, 34962), 'TEXCOORD_0': g.acc(m['uv'].astype('<f4'), 'VEC2', 5126, 34962), 'JOINTS_0': g.acc(i.astype('<u2'), 'VEC4', 5123, 34962), 'WEIGHTS_0': g.acc(w.astype('<f4'), 'VEC4', 5126, 34962)}
    if name.startswith('x_'): at['_SWAY'] = g.acc(np.full(len(p), .025, '<f4'), 'SCALAR', 5126, 34962)   # just loose enough to lie down on the floor instead of going into it
    M_ = MATS[name]; mat = {'name': real, 'pbrMetallicRoughness': {'baseColorTexture': texture(M_['base']), 'metallicRoughnessTexture': texture(M_['orm']), 'metallicFactor': 1, 'roughnessFactor': 1}}
    if M_['normal']: mat['normalTexture'] = texture(M_['normal'])
    if M_['glow']: mat |= {'emissiveTexture': texture(M_['glow']), 'emissiveFactor': [1, 1, 1], 'extensions': {'KHR_materials_emissive_strength': {'emissiveStrength': M_['power']}}}
    pr = {'attributes': at, 'indices': g.acc(t.astype('<u4').ravel(), 'SCALAR', 5125, 34963), 'material': len(mats)}; me = {'name': real, 'primitives': [pr]}
    if m['d'] and max(np.abs(x).max() for x in m['d']) > 1e-5: pr['targets'] = [{'POSITION': g.acc(x.astype('<f4'), 'VEC3', 5126, 34962, True)} for x in m['d']]; me['extras'] = {'targetNames': FACES}
    mats.append(mat); meshes.append(me); nodes.append({'name': 'm_' + real, 'mesh': len(meshes) - 1, 'skin': 0}); kids.append(len(nodes) - 1); print(f'{real}: {len(t)} triangles, {len(p)} corners, pictures {[len(x) // 1024 for x in (M_["base"], M_["normal"] or b"", M_["orm"], M_["glow"] or b"")]} KB')
places = np.concatenate([AT, joints]); ibm = np.tile(np.eye(4), (len(places), 1, 1)); ibm[:, 3, :3] = -places
nodes.append({'name': 'drache', 'children': kids, 'extras': {'height': float(P[:, 1].max())}})
doc = {'asset': {'version': '2.0', 'generator': 'political-kombat drache.py'}, 'extensionsUsed': ['EXT_texture_webp', 'KHR_materials_emissive_strength'], 'extensionsRequired': ['EXT_texture_webp'], 'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes, 'meshes': meshes,
       'skins': [{'joints': list(range(len(places))), 'skeleton': 0, 'inverseBindMatrices': g.acc(ibm.reshape(-1, 16).astype('<f4'), 'MAT4', 5126)}], 'materials': mats, 'textures': textures, 'images': images, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'accessors': g.a, 'bufferViews': g.v, 'buffers': [{'byteLength': len(g.b) + -len(g.b) % 4}]}
jb = json.dumps(doc, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4); bb = bytes(g.b) + b'\0' * (-len(g.b) % 4)
open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(bb)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(bb), 0x004E4942) + bb)
print(f'{OUT}: {count} triangles, {(28 + len(jb) + len(bb)) // 1024} KB, height {P[:, 1].max():.2f} m')
