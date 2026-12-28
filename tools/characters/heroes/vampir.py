"""Gräfin Nox: body, hair, gloves and boots come from base.py, the coat, waistcoat, jabot, silver and all pictures are made here.

    blender -b -P tools/characters/heroes/vampir.py [-- --look <folder>]

Everything is worked out in the space of the game (metres, y up, looks along +z) and turned for Blender at the very end. Pictures are not baked:
every texel knows its place on the figure (raster), so patterns, seams and dirt are functions of that place.
"""
import json, math, os, sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get('PK_HEROES') or (HERE / '.work').read_text(encoding='utf-8').strip()) / 'vampir'
TEX, S = WORK / 'tex', 1024
rng = np.random.default_rng(1742)


def st(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# ---------------------------------------------------------------- the body
raw = (WORK / 'base.glb').read_bytes(); n = int.from_bytes(raw[12:16], 'little'); doc, data = json.loads(raw[20:20 + n]), raw[28 + n:]


def acc(i):
    a = doc['accessors'][i]
    if 'bufferView' not in a:   # a shape key: only the corners that move are written down
        out, q = np.zeros((a['count'], 3)), a.get('sparse')
        if q: vi, vv = doc['bufferViews'][q['indices']['bufferView']], doc['bufferViews'][q['values']['bufferView']]; out[np.frombuffer(data, '<u2', q['count'], vi.get('byteOffset', 0))] = np.frombuffer(data, '<f4', q['count'] * 3, vv.get('byteOffset', 0)).reshape(-1, 3)
        return out
    v = doc['bufferViews'][a['bufferView']]
    return np.frombuffer(data, {5126: '<f4', 5121: 'u1', 5123: '<u2', 5125: '<u4'}[a['componentType']], a['count'] * {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1)


NODES = doc['nodes']; PARENT = {c: i for i, x in enumerate(NODES) for c in x.get('children', [])}
def place(i): return np.array(NODES[i].get('translation', [0, 0, 0]), float) + (place(PARENT[i]) if i in PARENT else 0)
JOINTS = doc['skins'][0]['joints']; NAMES = [NODES[i]['name'] for i in JOINTS]; NB = len(NAMES)
B = {NODES[i]['name']: place(i) for i in JOINTS}
def col(name): return NAMES.index(name)


def mesh_of(name):
    """Welded: v, f, uv of every corner of a face (v up), weights for all bones."""
    m = doc['meshes'][next(x['mesh'] for x in NODES if x.get('name') == 'm_' + name)]; p = m['primitives'][0]; a = p['attributes']
    v, uv, f = acc(a['POSITION']).astype(float), acc(a['TEXCOORD_0']).astype(float).copy(), acc(p['indices']).reshape(-1, 3).astype(int)
    uv[:, 1] = 1 - uv[:, 1]
    w = np.zeros((len(v), NB)); np.add.at(w, (np.arange(len(v))[:, None], acc(a['JOINTS_0']).astype(int)), acc(a['WEIGHTS_0']) / 255.0)
    _, first, inv = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    return dict(v=v[first], w=w[first], f=inv[f], uv=uv[f], keys={k: acc(t['POSITION'])[first] for k, t in zip(m.get('extras', {}).get('targetNames', []), p.get('targets', []))})


def normals(p):
    v, f = p['v'], p['f']; n = np.zeros_like(v); c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3): np.add.at(n, f[:, k], c)
    return unit(n)


def pick(p, faces):
    """Only these faces, without corners nobody uses."""
    f = p['f'][faces]; used, inv = np.unique(f, return_inverse=True)
    return dict(v=p['v'][used], w=p['w'][used], f=inv.reshape(-1, 3), uv=p['uv'][faces], reg=p['reg'][faces] if 'reg' in p else None, **({'a': p['a'][used]} if 'a' in p else {}))


def clip(p, s):
    """Keeps what has s >= 0 at its corners and puts new corners on the edge, so that a cut is a clean line."""
    s = np.where(np.abs(s) < 1e-6, 1e-6, s); f, uv = p['f'], p['uv']; inside = s[f] > 0; c = inside.sum(1)
    F, U, NV, NW, edge = [f[c == 3]], [uv[c == 3]], [], [], {}
    def mid(i, j):
        k = (min(i, j), max(i, j))
        if k not in edge:
            t = s[k[0]] / (s[k[0]] - s[k[1]]); edge[k] = len(p['v']) + len(NV)
            NV.append(p['v'][k[0]] * (1 - t) + p['v'][k[1]] * t); NW.append(p['w'][k[0]] * (1 - t) + p['w'][k[1]] * t)
        return edge[k]
    def cut(i, j, a, b): t = s[i] / (s[i] - s[j]); return a * (1 - t) + b * t
    nf, nu = [], []
    for q in np.nonzero((c == 1) | (c == 2))[0]:
        k = int(np.argmax(inside[q])) if c[q] == 1 else int(np.argmin(inside[q])); i, j, l = f[q][[k, (k + 1) % 3, (k + 2) % 3]]; a, b, d = uv[q][[k, (k + 1) % 3, (k + 2) % 3]]
        m, o, um, uo = mid(i, j), mid(i, l), cut(i, j, a, b), cut(i, l, a, d)
        if c[q] == 1: nf.append((i, m, o)); nu.append((a, um, uo))
        else: nf += [(m, j, l), (m, l, o)]; nu += [(um, b, d), (um, d, uo)]
    if nf: F.append(np.array(nf)); U.append(np.array(nu))
    q = dict(v=np.concatenate([p['v'], NV]) if NV else p['v'], w=np.concatenate([p['w'], NW]) if NV else p['w'], f=np.concatenate(F), uv=np.concatenate(U))
    return pick(q, np.arange(len(q['f'])))


def border(p):
    """Edges with one face, in the direction of that face."""
    f = p['f']; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); k = np.sort(e, 1); _, inv, cnt = np.unique(k, axis=0, return_inverse=True, return_counts=True)
    return e[cnt[inv.ravel()] == 1]


def relax(p, times, keep, least, body):
    """Cloth: smooths, but stays at least `least` outside of the body. `keep` (0..1) says how much a corner stays where it is."""
    v, f = p['v'], p['f']; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); b = border(p); b = np.concatenate([b, b[:, ::-1]])
    rim = np.zeros(len(v), bool); rim[b.ravel()] = True; e = np.concatenate([e[~rim[e[:, 0]]], b]); cnt = np.maximum(np.bincount(e[:, 0], minlength=len(v)), 1)[:, None]
    for i in range(times):
        m = np.zeros_like(v); np.add.at(m, e[:, 0], v[e[:, 1]]); v = v + (m / cnt - v) * (0.6 * (1 - keep) * (~rim | (i < 8)))[:, None]      # a border that is smoothed for long gets shorter
        if i % 4 == 3 or i == times - 1: v = outside(v, least, body)
    p['v'] = v
    return p


def outside(v, least, body):
    v = v.copy(); least = np.broadcast_to(least, len(v))
    for i, q in enumerate(v):
        at, no, _, _ = body.find_nearest(Vector(q))
        d = (q - np.array(at)) @ np.array(no)
        if d < least[i]: v[i] = q + np.array(no) * (least[i] - d)
    return v


def tree(*ps):
    v, f, o = [], [], 0
    for p in ps: v.append(p['v']); f.append(p['f'] + o); o += len(p['v'])
    return BVHTree.FromPolygons(np.concatenate(v).tolist(), np.concatenate(f).tolist())


def ray(t, o, d, far=2.0, away=0.0):
    hit = t.ray_cast(Vector(o), Vector(d), far)
    return None if hit[0] is None else np.array(hit[0]) + np.array(hit[1]) * away


class Near:
    """Weights of the nearest corner of a mesh."""
    def __init__(self, p):
        self.w = p['w']; self.k = KDTree(len(p['v']))
        for i, q in enumerate(p['v']): self.k.insert(Vector(q), i)
        self.k.balance()
    def __call__(self, v, n=4):
        out = np.zeros((len(v), NB))
        for i, q in enumerate(v):
            for _, j, d in self.k.find_n(Vector(q), n): out[i] += self.w[j] / (d + 0.004)
        return out / out.sum(1, keepdims=True)


def one(name, n):
    w = np.zeros((n, NB)); w[:, col(name)] = 1
    return w


def grid(P, w, rect, reg, flip=False, close=False):
    """A sheet from points P[row, column]; rect = (u0, v0, u1, v1) in the picture, v up. Columns run along u."""
    r, c = P.shape[:2]; i = (np.arange(r - 1)[:, None] * c + np.arange(c - 1)[None]).ravel()
    q = np.stack([i, i + 1, i + c + 1, i + c], 1); q = q[:, ::-1] if flip else q
    g = np.stack(np.meshgrid(np.linspace(rect[0], rect[2], c), np.linspace(rect[1], rect[3], r)), -1).reshape(-1, 2); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    return dict(v=P.reshape(-1, 3), w=w.reshape(-1, NB), f=f, uv=g[f], reg=np.full(len(f), reg))


def facing(p, want):
    """The coat is drawn from one side only: seen from outside its red lining is not there and cannot come through, however coarse the level is. So every sheet has to look the right way."""
    c = p['v'][p['f']]
    if (np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]) * want(c.mean(1))).sum() < 0: p['f'], p['uv'] = p['f'][:, ::-1], p['uv'][:, ::-1]
    return p


def around(z): return lambda c: (c - [0, 0, z]) * [1, 0, 1]
def inwards(z): return lambda c: (c - [0, 0, z]) * [-1, 0, -1]


def tube(line, w, r, rect, reg, sides=4):
    """A cord along a line of points."""
    n = len(line); t = unit(np.gradient(line, axis=0)); a = unit(np.cross(t, [0.3, 0.2, 1.0])); b = np.cross(t, a); an = np.linspace(0, 2 * np.pi, sides + 1)
    P = line[:, None] + (np.cos(an)[None, :, None] * a[:, None] + np.sin(an)[None, :, None] * b[:, None]) * np.broadcast_to(r, n)[:, None, None]
    g = grid(P, np.repeat(w[:, None], sides + 1, 1), rect, reg); o = (P - line[:, None]).reshape(-1, 3)[g['f']].mean(1)
    return facing(g, lambda c: o)


def join(*ps):
    o, v, w, f, uv, reg = 0, [], [], [], [], []
    for p in ps: v.append(p['v']); w.append(p['w']); f.append(p['f'] + o); uv.append(p['uv']); reg.append(p['reg']); o += len(p['v'])
    return dict(v=np.concatenate(v), w=np.concatenate(w), f=np.concatenate(f), uv=np.concatenate(uv), reg=np.concatenate(reg))


def tag(p, reg): p['reg'] = np.full(len(p['f']), reg); return p


def move_uv(p, box): x, y, w, h = box; p['uv'] = p['uv'] * [w, h] + [x, y]; return p


skin = mesh_of('skin'); SN = normals(skin); BODY = tree(skin); near_skin = Near(skin)
ARM = skin['w'][:, [i for i, x in enumerate(NAMES) if any(k in x for k in ('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]].sum(1)
NECK, PEL, KNEE = B['neck_01'], B['pelvis'], B['calf_l']
WAIST = B['spine_02'][1] - 0.012
def collar_line(v): return NECK[1] - 0.012 - 0.62 * (v[:, 2] - NECK[2])   # height of the neck opening: high at the back, low at the throat
def edge(y): return np.interp(y, [WAIST - 0.02, WAIST + 0.03, WAIST + 0.16, WAIST + 0.27, NECK[1] - 0.03], [0.046, 0.05, 0.078, 0.082, 0.06])   # half of the open front


def torso(off, faces):
    p = dict(v=skin['v'] + SN * np.broadcast_to(off, len(SN))[:, None], w=skin['w'], f=skin['f'], uv=skin['uv'])
    return p if faces is None else pick(p, faces)


# ---------------------------------------------------------------- the coat
COAT, SILK, PIPE, BAND = 0, 1, 2, 3           # what a face of the coat is made of
R_SKIRT, R_COLLAR, R_SILK, R_PIPE, R_BAND = (0.005, 0.005, 0.745, 0.52), (0.775, 0.585, 0.995, 0.995), (0.775, 0.2, 0.995, 0.565), (0.78, 0.13, 0.99, 0.18), (0.78, 0.02, 0.99, 0.11)
y, z, x = skin['v'][:, 1], skin['v'][:, 2], np.abs(skin['v'][:, 0])
fy = y[skin['f']].mean(1); fa = ARM[skin['f']].mean(1)
cv = torso(0.0125 + 0.006 * st(0.2, 0.9, ARM) * st(B['lowerarm_l'][1] + 0.05, B['hand_l'][1], y), (fa > 0.5) | (fy > WAIST - 0.03))
def arm_of(p): return p['w'][:, [i for i, q in enumerate(NAMES) if any(k in q for k in ('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]].sum(1)
cv = clip(cv, np.maximum(collar_line(cv['v']) - cv['v'][:, 1], np.abs(cv['v'][:, 0]) - 0.1))
cv = clip(cv, np.where(arm_of(cv) > 0.5, 1, cv['v'][:, 1] - WAIST))
def along_arm(v):
    """metres past the wrist, on either side"""
    m = v * [1, 1, 1]; m[:, 0] = np.abs(m[:, 0]); d = unit(B['hand_l'] - B['lowerarm_l'])
    return (m - B['hand_l']) @ d
cv = clip(cv, np.where(np.abs(cv['v'][:, 0]) > 0.2, -0.008 - along_arm(cv['v']), 1))
cv = clip(cv, np.where((cv['v'][:, 2] > 0.0) & (np.abs(cv['v'][:, 0]) < 0.13), np.abs(cv['v'][:, 0]) - edge(cv['v'][:, 1]), 1))
cv = relax(cv, 30, st(0.4, 0.9, arm_of(cv)) * 0.5, 0.0105, BODY)
tag(cv, COAT); upper = cv; UP = tree(upper); near_up = Near(upper)

hair, boots, gloves = mesh_of('hair'), mesh_of('boots'), mesh_of('gloves')
LEGS = tree(pick(skin, fa < 0.4), boots)
HEM = KNEE[1] - 0.17
ZC = PEL[2] - 0.035                                                         # the middle of the skirt seen from above
TH, TV = np.radians(np.arange(0, 181, 4)), np.linspace(0, 1, 27)
def level(t): return WAIST + 0.012 - (WAIST + 0.012 - HEM) * t
RAD = np.zeros((len(TV), len(TH)))
for a, t in enumerate(TV):
    for b, th in enumerate(TH):
        d = np.array([math.sin(th), 0, math.cos(th)]); c = np.array([0, level(t), ZC]); h = [ray(LEGS, c + d * 0.7, -d, 0.7), ray(LEGS, c + d * 0.7 * [-1, 1, 1], -d * [-1, 1, 1], 0.7)]
        RAD[a, b] = max([np.linalg.norm(q - c) for q in h if q is not None], default=0.05)
wide = np.stack([np.roll(np.pad(RAD, ((0, 0), (6, 6)), mode='reflect'), k, 1)[:, 6:-6] - abs(k) * 0.004 for k in range(-5, 6)]).max(0)
for a, t in enumerate(TV):
    fall = 0.011 + 0.010 * st(0, 0.2, t)
    wide[a] = np.maximum(wide[a] + fall, wide[a - 1] + (level(TV[a - 1]) - level(t)) * (0.10 + 0.13 * st(60, 180, np.degrees(TH))) if a else 0)
for _ in range(3): q = np.pad(wide, 1, mode='edge'); wide = np.maximum(wide * 0.4 + 0.6 * (q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) / 4, RAD + 0.009)


def skirt(th, t, out=0.0):
    """A point of the left half of the skirt: th = degrees from the front, t = 0 waist .. 1 hem."""
    th, t = np.broadcast_arrays(np.asarray(th, float), np.asarray(t, float)); a = np.clip(t * (len(TV) - 1), 0, len(TV) - 1.001); b = np.clip(np.abs(th) / 4, 0, len(TH) - 1.001); i, j = a.astype(int), b.astype(int); a, b = a - i, b - j
    r = (wide[i, j] * (1 - b) + wide[i, j + 1] * b) * (1 - a) + (wide[i + 1, j] * (1 - b) + wide[i + 1, j + 1] * b) * a
    r = r + 0.0115 * st(0.12, 1, t) * np.cos(np.radians(th) * 13 + 0.9 * np.sin(np.radians(th) * 3)) * st(20, 60, th) + out   # folds
    d = np.radians(th)
    return np.stack([np.sin(d) * r, level(t), ZC + np.cos(d) * r], -1)


def front(t): return 17 + 33 * st(0.0, 0.95, t) ** 0.8        # where the open front ends, in degrees
def back(t): return 181.5 - 11 * st(0.3, 1, t)                # and the split at the back
def drop(s): return 1 + 0.018 * np.cos(s * np.pi * 2 * 2.5) + 0.03 * st(0.7, 1, s)       # the hem runs in points like the edge of a wing


def skirt_w(P, th, t):
    """The leg takes the cloth along, less so at the back; at the waist it moves like the body."""
    n = th.size; w = np.zeros((n, NB)); th, t, Y = th.ravel(), t.ravel(), P.reshape(-1, 3)[:, 1]; k = st(90, 180, th)
    leg = st(0.03, 0.5, t) * (0.93 - 0.33 * k); calf = leg * st(KNEE[1] + 0.12, KNEE[1] - 0.2, Y) * (0.12 + 0.4 * k)
    w[:, col('thigh_l')] = leg - calf; w[:, col('calf_l')] = calf; w[:, col('pelvis')] = 1 - leg
    k = st(0.0, 0.14, t)[:, None]
    return w * k + near_up(P.reshape(-1, 3)) * (1 - k)


NC, NR = 35, 19; ODD = np.arange(0, NC, 2)
s_, t_ = np.meshgrid(np.linspace(0, 1, NC), np.linspace(0, 1, NR)); t_ = t_ * (1 + (drop(s_) - 1) * st(0.5, 1, t_)); th_ = front(t_) + (back(t_) - front(t_)) * s_
P = skirt(th_, np.minimum(t_, 1)); P[..., 1] -= np.maximum(t_ - 1, 0) * (WAIST - HEM); W = skirt_w(P, th_, np.minimum(t_, 1))
inner = P + np.stack([-np.sin(np.radians(th_)), 0 * th_, -np.cos(np.radians(th_))], -1) * 0.0055
half = [facing(grid(P, W, (R_SKIRT[0], R_SKIRT[3], R_SKIRT[2], R_SKIRT[1]), COAT), around(ZC)), facing(grid(inner[:, ODD], W.reshape(NR, NC, NB)[:, ODD], (R_SILK[0], R_SILK[3], R_SILK[2], R_SILK[1]), SILK), inwards(ZC))]
W2 = W.reshape(NR, NC, NB)
rim = np.concatenate([P[2:, 0], P[-1, 1:], P[2:-1, -1][::-1]]); rin = np.concatenate([inner[2:, 0], inner[-1, 1:], inner[2:-1, -1][::-1]]); rw = np.concatenate([W2[2:, 0], W2[-1, 1:], W2[2:-1, -1][::-1]])
half.append(tube((rim + rin) / 2, rw, 0.0036, R_PIPE, PIPE))


def turned(edge_deg, sign, t0, t1, width):
    """A corner of the skirt that is turned back and shows the silk: a frock coat of 1742 is worn like that."""
    a, t = np.meshgrid(np.linspace(0, 1, 6), np.linspace(t0, t1, 12)); w = width * ((t - t0) / (t1 - t0)) ** 0.8 + 0.004
    r = np.linalg.norm(skirt(edge_deg(t), t)[..., [0, 2]] - [0, ZC], axis=-1); th = edge_deg(t) + sign * np.degrees(a * w / r)
    Q = skirt(th, t, 0.0055 + 0.005 * np.sin(a * np.pi)); low = np.interp((th - front(1)) / (back(1) - front(1)), np.linspace(0, 1, 40), drop(np.linspace(0, 1, 40)) - 1) * st(0.5, 1, t); Q[..., 1] -= np.maximum(low, -0.02) * (WAIST - HEM) * (t > 0.97)
    q = skirt_w(Q, th, t)
    return [facing(grid(Q, q, (R_SILK[0], R_SILK[3], R_SILK[2], R_SILK[1]), SILK), around(ZC)), tube(Q[:, -1], q.reshape(12, 6, NB)[:, -1], 0.0030, R_PIPE, PIPE)]


half += turned(back, -1, 0.36, 0.985, 0.115) + turned(front, 1, 0.42, 0.985, 0.085)
half = join(*half)


def mirror(p):
    """The other side of the body: left bones become right ones."""
    m = [NAMES.index(q[:-2] + ('_r' if q.endswith('_l') else '_l')) if q.endswith(('_l', '_r')) else i for i, q in enumerate(NAMES)]
    return dict(v=p['v'] * [-1, 1, 1], w=p['w'][:, m], f=p['f'][:, ::-1], uv=p['uv'][:, ::-1], reg=p['reg'])


coat = [upper, half, mirror(half)]
ALL = tree(pick(upper, arm_of(upper)[upper['f']].mean(1) < 0.3), half, mirror(half))

# band around the waist: it hides the seam between body and skirt
an = np.radians(np.linspace(19, 180, 30)); rows = np.linspace(-0.021, 0.019, 4); Q = np.zeros((4, 30, 3))
for i, dy in enumerate(rows):
    r = []
    for a in an:
        d = np.array([math.sin(a), 0, math.cos(a)]); c = np.array([0, WAIST + dy, ZC]); r.append(max(np.linalg.norm(h - c) for h in (ray(ALL, [0, WAIST + dy + e, ZC] + d * 0.6, -d, 0.6) for e in (-0.006, 0, 0.006)) if h is not None) if any(ray(ALL, [0, WAIST + dy + e, ZC] + d * 0.6, -d, 0.6) is not None for e in (-0.006, 0, 0.006)) else r[-1] if r else 0.12)
    r = np.convolve(np.pad(r, 2, mode='edge'), np.ones(5) / 5, 'valid'); r = r + (0.0055 if 0 < i < 3 else 0.0015)
    Q[i] = np.stack([np.sin(an) * r, np.full(30, WAIST + dy), ZC + np.cos(an) * r], -1)
band = facing(grid(Q, near_up(Q.reshape(-1, 3)), R_BAND, BAND), around(ZC)); coat += [band, mirror(band)]

# lapels: the lining turned to the front, from the waist to the collar
rows = np.linspace(WAIST + 0.02, NECK[1] - 0.035, 15); Q = np.zeros((15, 6, 3)); k = np.linspace(0, 1, 15)
wl = np.interp(k, [0, 0.25, 0.7, 0.9, 1], [0.012, 0.034, 0.064, 0.058, 0.05])
for i, h in enumerate(rows):
    for j, a in enumerate(np.linspace(0, 1, 6)):
        px = edge(h) + 0.004 + wl[i] * a; q = ray(UP, [px, h, 0.6], [0, 0, -1], 0.6, 0.0055 + 0.003 * a + 0.004 * math.sin(a * math.pi)); q = Q[i - 1, j] + [0, rows[1] - rows[0], -0.01] if q is None else q
        Q[i, j] = q
    Q[i, 0] = [edge(h) - 0.004, h, Q[i, 1, 2] - 0.009]                      # around the edge of the coat
for _ in range(2): Q[1:-1, 1:] = Q[1:-1, 1:] * 0.5 + (Q[:-2, 1:] + Q[2:, 1:]) * 0.25
Q[:, 1:] = outside(Q[:, 1:].reshape(-1, 3), 0.0052, UP).reshape(15, 5, 3); q = near_up(Q.reshape(-1, 3)).reshape(15, 6, NB)
lap = join(facing(grid(Q, q, R_SILK, SILK), around(ZC)), tube(Q[:, -1], q[:, -1], 0.0028, R_PIPE, PIPE)); coat += [lap, mirror(lap)]
q = upper['v'][upper['f']]; qx, qy = np.abs(q[..., 0]), q[..., 1]
shown = pick(upper, ~((q[..., 2] > 0.02) & (qx < edge(qy) + 0.82 * np.interp(qy, rows, wl) - 0.002) & (qy > rows[0] + 0.012) & (qy < rows[-1] - 0.012)).all(1)); coat[0] = shown

# the collar: high at the back, with points beside the cheeks, its edge runs like the skin between the fingers of a wing
HEAD = tree(pick(skin, fy > NECK[1] + 0.02), hair); NZ = NECK[2] + 0.008
fi, tc = np.radians(np.linspace(0, 142, 29)), np.linspace(0, 1, 9)
high = np.interp(np.degrees(fi), [0, 40, 85, 108, 125, 142], [0.152, 0.150, 0.172, 0.150, 0.085, 0.03]) * (1 - 0.075 * np.abs(np.sin(np.degrees(fi) / 36 * math.pi)) ** 0.8 * (np.degrees(fi) < 108))
C, room = np.zeros((9, 29, 3)), np.zeros((9, 29))
for j, a in enumerate(fi):
    d = np.array([math.sin(a), 0, -math.cos(a)]); y0 = NECK[1] - 0.026 + 0.62 * 0.066 * math.cos(a)
    for i, t in enumerate(tc):
        c = np.array([0, y0 + high[j] * t, NZ]); h = ray(HEAD, c + d * 0.4, -d, 0.4); b = ray(BODY, c + d * 0.4, -d, 0.4) if t < 0.2 else None
        room[i, j] = max([np.linalg.norm(q - c) for q in (h, b) if q is not None] + [0.05]) + 0.014
        C[i, j] = [a, c[1], 0]
base_r = np.minimum(room[0], 0.105); need = np.maximum.accumulate(np.maximum(room, base_r[None] + tc[:, None] ** 1.4 * 0.055), 0); need = np.minimum(need, 0.19)
for _ in range(6): q = np.pad(need, 1, mode='edge'); q[1:-1, 0] = need[:, 1]; need = need * 0.5 + (q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) / 8
C = np.stack([np.sin(C[..., 0]) * need, C[..., 1], NZ - np.cos(C[..., 0]) * need], -1)
cw = near_up(C[0]); fixed = one('spine_03', 9 * 29).reshape(9, 29, NB) * 0.8 + one('neck_01', 9 * 29).reshape(9, 29, NB) * 0.2; k = st(0, 0.45, tc)[:, None, None]; cw = cw[None] * (1 - k) + fixed * k
ci = C - np.stack([np.sin(fi), 0 * fi, -np.cos(fi)], -1)[None] * 0.005
u0, v0, u1, v1 = R_COLLAR
def tall(P, w, reg, flip):
    g = grid(P, w, (0, 0, 1, 1), reg, flip); r = R_COLLAR if reg == COAT else R_SILK; g['uv'] = np.stack([r[0] + g['uv'][..., 1] * (r[2] - r[0]), r[1] + g['uv'][..., 0] * (r[3] - r[1])], -1); return g
top = np.concatenate([C[-1], C[-2::-1, -1]]) * 0.5 + np.concatenate([ci[-1], ci[-2::-1, -1]]) * 0.5
kr = join(facing(tall(C, cw, COAT, False), around(NZ)), facing(tall(ci, cw, SILK, True), inwards(NZ)), tube(top, np.concatenate([cw[-1], cw[-2::-1, -1]]), 0.0036, R_PIPE, PIPE)); coat += [kr, mirror(kr)]

# cuffs: wide, turned back, silk again
ex = unit(B['hand_l'] - B['lowerarm_l']); e1 = unit(np.cross(ex, [0, 0, 1.0])); e2 = np.cross(ex, e1); an = np.linspace(0, 2 * np.pi, 21)
def ring(s, extra, trees=None, ruffle=None):
    c = B['hand_l'] + ex * s; r = []
    for a in an[:-1]: d = e1 * math.cos(a) + e2 * math.sin(a); h = ray(trees or UP, c + d * 0.15, -d, 0.15); r.append(np.linalg.norm(h - c) if h is not None else 0.035)
    r = np.array(r); r = (np.roll(r, 1) + r * 2 + np.roll(r, -1)) / 4; r = np.append(r, r[0]) + extra + (0 if ruffle is None else ruffle)
    return c + (np.cos(an)[:, None] * e1 + np.sin(an)[:, None] * e2) * r[:, None]
Q = np.stack([ring(-0.010, 0.0025), ring(-0.0085, 0.010), ring(-0.05, 0.012), ring(-0.092, 0.017), ring(-0.094, 0.011), ring(-0.09, 0.001)])
cuff = join(facing(grid(Q, np.repeat(near_up(Q.mean(1))[:, None], 21, 1), R_SILK, SILK), lambda c: c - B['hand_l'] - ex * ((c - B['hand_l']) @ ex)[:, None]), tube(Q[3], np.repeat(near_up(Q[3].mean(0)[None]), 21, 0), 0.0028, R_PIPE, PIPE)); coat += [cuff, mirror(cuff)]
coat = join(*coat)

# ---------------------------------------------------------------- waistcoat, shirt, trousers, jabot
VEST, LINEN, PANTS = 0, 1, 2
V0 = NECK[1] - 0.185
fr = pick(dict(skin, reg=np.zeros(len(skin['f']))), (fa < 0.35) & (fy > PEL[1] - 0.09) & (fy < NECK[1] + 0.02)); FN = normals(fr)
vest = dict(fr, v=fr['v'] + FN * 0.0062); X = np.abs(vest['v'][:, 0])
vest = clip(vest, vest['v'][:, 2] - 0.0); X = np.abs(vest['v'][:, 0])
vest = clip(vest, X - np.maximum((vest['v'][:, 1] - V0) * 0.5, -1)); X = np.abs(vest['v'][:, 0])
vest = clip(vest, vest['v'][:, 1] - (PEL[1] + 0.012 - 0.055 * np.clip(1 - np.abs(X - 0.035) / 0.05, 0, 1)))
vest = clip(vest, 0.13 - np.abs(vest['v'][:, 0]))
vest = tag(relax(vest, 40, np.zeros(len(vest['v'])), 0.0058, BODY), VEST)
shirt = dict(fr, v=fr['v'] + FN * 0.0038); shirt = clip(shirt, shirt['v'][:, 2] - 0.0); shirt = clip(shirt, (shirt['v'][:, 1] - V0 + 0.02) * 0.5 + 0.012 - np.abs(shirt['v'][:, 0])); shirt = clip(shirt, collar_line(shirt['v']) + 0.012 - shirt['v'][:, 1])
R_LINEN = (0.775, 0.02, 0.995, 0.98)
shirt = tag(relax(shirt, 8, np.zeros(len(shirt['v'])), 0.0035, BODY), LINEN); shirt['uv'] = np.stack([0.885 + shirt['v'][shirt['f']][..., 0] * 0.8, 0.87 + (shirt['v'][shirt['f']][..., 1] - V0) * 0.5], -1)
BT = boots['v'][:, 1].max()
pants = torso(np.where(y > BT - 0.02, 0.0042, 0.0016), (fa < 0.3) & (fy < WAIST + 0.03) & (fy > BT - 0.09))
pants = clip(pants, WAIST + 0.012 - pants['v'][:, 1]); pants = clip(pants, pants['v'][:, 1] - BT + 0.06)
pants = tag(relax(pants, 10, 0.3 * np.ones(len(pants['v'])), np.where(pants['v'][:, 1] > BT, 0.0038, 0.0012), BODY), PANTS); pants['uv'] = pants['uv'] - [0, 0.13]

# high white stock around the neck, tied under the chin
an = np.linspace(0, 2 * np.pi, 33); Q = np.zeros((6, 33, 3))
for i, t in enumerate(np.linspace(0, 1, 6)):
    for j, a in enumerate(an):
        d = np.array([math.sin(a), 0, math.cos(a)]); c = np.array([0, NECK[1] - 0.012 - 0.62 * 0.06 * math.cos(a) + t * 0.052, NECK[2] + 0.004 + 0.012 * t]); h = ray(BODY, c + d * 0.2, -d, 0.2)
        r = np.linalg.norm(h - c) if h is not None else 0.06; Q[i, j] = c + d * (min(r, 0.085) + 0.0055 + 0.002 * math.sin(t * math.pi * 3))
stock = grid(Q, near_skin(Q.reshape(-1, 3)), (0.78, 0.86, 0.99, 0.98), LINEN)
RIB = 3; i = np.array([1.0, 1.15, 3.1, 3.25]); lo = i.astype(int); q = Q[lo] * (1 - (i - lo))[:, None, None] + Q[np.minimum(lo + 1, 5)] * (i - lo)[:, None, None]; mid = q.mean(1, keepdims=True); q = q + unit((q - mid) * [1, 0, 1]) * np.array([0.0005, 0.003, 0.003, 0.0005])[:, None, None]
ribbon = grid(q, near_skin(q.reshape(-1, 3)), (0.78, 0.005, 0.99, 0.045), RIB)
VT = tree(vest, shirt, stock, ribbon)
jab = []
for k, (y0, long, w0, w1, lift) in enumerate([(-0.052, 0.165, 0.030, 0.094, 0.008), (-0.050, 0.118, 0.030, 0.084, 0.016), (-0.047, 0.076, 0.028, 0.068, 0.024)]):
    u, t = np.meshgrid(np.linspace(-1, 1, 29), np.linspace(0, 1, 7)); Q = np.zeros((7, 29, 3)); yy = NECK[1] + y0 - long * t * (1 - 0.16 * np.abs(u) ** 2 + 0.05 * np.cos(u * math.pi * 5))
    xx = u * (w0 + (w1 - w0) * t ** 0.8) / 2
    for i in range(7):
        for j in range(29): h = ray(VT, [xx[i, j] * 0.6, yy[i, j], 0.6], [0, 0, -1]); Q[i, j] = [xx[i, j], yy[i, j], (h[2] if h is not None else NECK[2] + 0.07)]
    Q[..., 2] += lift * (0.35 + 0.65 * t) + 0.0065 * t ** 0.7 * np.cos(u * math.pi * 5 + k) * (0.5 + 0.5 * t) + 0.004
    jab.append(grid(Q, np.repeat(near_skin(Q[2:3, 14])[:, None], 7 * 29, 0).reshape(7, 29, NB), (0.78, 0.84 - 0.2 * k - 0.18, 0.99, 0.84 - 0.2 * k), LINEN, True))
# lace that comes out of the sleeves
an = np.linspace(0, 2 * np.pi, 41)
GL = tree(gloves); lace = np.stack([ring(-0.02, 0.004, GL), ring(0.0, 0.007, GL, 0.0025 * np.cos(an * 10)), ring(0.018, 0.012, GL, 0.006 * np.cos(an * 10))]); lw = np.repeat(near_skin(lace.mean(1))[:, None], 41, 1); lw[:] = one('lowerarm_l', 1)[0] * 0.8 + one('hand_l', 1)[0] * 0.2
lace = grid(lace, lw, (0.78, 0.13, 0.99, 0.22), LINEN, False)
dress = join(vest, shirt, pants, stock, ribbon, *jab, lace, mirror(lace))

# ---------------------------------------------------------------- boots, gloves, silver
BOOT, GLOVE, SILVER, RUBY = 0, 1, 2, 3
tag(boots, BOOT); boots['uv'] = boots['uv'] % 1.0001; move_uv(boots, (0, 0, 0.5, 1))
gloves = clip(gloves, along_arm(gloves['v']) + 0.035); tag(gloves, GLOVE); move_uv(gloves, (0.5, 0.5, 0.5, 0.5))
R_SILVER, R_RUBY = (0.52, 0.27, 0.98, 0.48), (0.52, 0.02, 0.74, 0.22)
def dome(at, no, r, w, rect=R_SILVER, reg=SILVER, sides=8, tall=0.5):
    no = unit(np.asarray(no, float)); a = unit(np.cross(no, [0.2, 1, 0.1])); b = np.cross(no, a); an = np.linspace(0, 2 * np.pi, sides + 1); P = []
    for rr, hh in ((1.0, -0.15), (0.94, 0.2), (0.7, 0.3), (0.0, tall)): P.append(at + (np.cos(an)[:, None] * a + np.sin(an)[:, None] * b) * r * rr + no * r * hh)
    return grid(np.array(P), np.repeat(w[None, None], 4 * (sides + 1), 0).reshape(4, sides + 1, NB), rect, reg)
def on(t, p, d, away=0.002): h = t.ray_cast(Vector(p), Vector(d), 2.0); return (np.array(h[0]) + np.array(h[1]) * away, np.array(h[1]) if np.array(h[1]) @ np.array(d) < 0 else -np.array(h[1]))
rows = np.linspace(WAIST + 0.02, NECK[1] - 0.035, 15); silver = []; ROUND = tree(pick(upper, arm_of(upper)[upper['f']].mean(1) < 0.3), half, mirror(half), band, mirror(band))
for k in range(6):
    at, no = on(VT, [0, V0 - 0.012 - k * (V0 - 0.012 - PEL[1] - 0.03) / 5, 0.6], [0, 0, -1]); silver.append(dome(at, no, 0.0075, near_skin(at[None])[0]))
OUT = tree(coat)
for h in (0.05, 0.10, 0.15):
    at, no = on(OUT, [edge(WAIST + h) + 0.5 * np.interp(WAIST + h, rows, wl), WAIST + h, 0.6], [0, 0, -1]); silver.append(dome(at, no, 0.0085, near_up(at[None])[0]))
for a, h in ((158, 0.0), (90, 0.0)): d = np.array([math.sin(math.radians(a)), 0, math.cos(math.radians(a))]); at, no = on(ROUND, np.array([0, WAIST + h, ZC]) + d * 0.6, -d); silver.append(dome(at, no, 0.0105, near_up(at[None])[0]))
for k in (-0.03, -0.05, -0.07): d = unit(e1 * -0.2 + np.array([0.4, 0.3, -0.2])); d = unit(d - ex * (d @ ex)); at, no = on(OUT, B['hand_l'] + ex * k + d * 0.2, -d); silver.append(dome(at, no, 0.0065, near_up(at[None])[0], sides=7))
Q = skirt(back(0.37) - 5.5, 0.37, 0.012); silver.append(dome(Q, [math.sin(math.radians(172)), 0, math.cos(math.radians(172))], 0.0105, skirt_w(Q[None], np.array([174.0]), np.array([0.37]))[0]))
silver = join(*silver); silver = join(silver, pick(mirror(silver), mirror(silver)['v'][mirror(silver)['f']][..., 0].mean(1) < -0.006))

# the brooch: a bat with a ruby in its body
BAT = np.array([(0, .30), (.045, .30), (.075, .42), (.11, .27), (.13, .16), (.30, .30), (.52, .36), (.74, .30), (1, .06), (.80, .04), (.70, -.12), (.52, -.04), (.40, -.22), (.24, -.12), (.12, -.30), (.05, -.36), (0, -.52)])
BAT_LOW = BAT[:7:-1].T; BAT = np.concatenate([BAT, (BAT * [-1, 1])[-2:0:-1]])
def bat(at, size, thick, w):
    n = len(BAT); c = np.array([0, 0.02]); v = []
    for k, d in ((1.0, 0.0), (1.0, 0.55), (0.82, 1.0)): v.append(np.column_stack([(c + (BAT - c) * k) * size, np.full(n, d * thick) - 0.10 * size * np.abs(BAT[:, 0]) ** 2]))
    v = np.concatenate(v + [[[0, 0.02 * size, thick * 1.5]]]) + at; f = []
    for r in range(2):
        for i in range(n): j = (i + 1) % n; f += [(r * n + i, r * n + n + i, r * n + n + j), (r * n + i, r * n + n + j, r * n + j)]
    f += [(2 * n + i, 3 * n, 2 * n + (i + 1) % n) for i in range(n)]; f = np.array(f); fl = (v[f] - at)[..., :2] / (2.2 * size) + 0.5
    return dict(v=v, f=f, w=np.repeat(w[None], len(v), 0), uv=fl * [R_SILVER[2] - R_SILVER[0], R_SILVER[3] - R_SILVER[1]] + R_SILVER[:2], reg=np.full(len(f), SILVER))
at, no = on(tree(ribbon), [0, ribbon["v"].reshape(4, 33, 3)[1:3, 0, 1].mean() - 0.001, 0.6], [0, 0, -1], 0.001); bw = near_skin(at[None])[0]
silver = join(silver, bat(at + [0, 0, 0.002], 0.043, 0.0055, bw), dome(at + [0, 0.001, 0.008], [0, 0, 1], 0.0095, bw, R_RUBY, RUBY, 10, 0.7))
comb = ray(tree(hair), B['head'] + [0, 0.125, -0.5], [0, 0, 1.0]); cw_ = one('head', 1)[0]; k = bat([0, 0, 0], 0.040, 0.005, cw_); k['v'] = k['v'] * [-1, 1, -1] + comb + [0, 0, -0.004]
silver = join(silver, k, dome(comb + [0, 0, -0.0085], [0, 0, -1], 0.0085, cw_, R_RUBY, RUBY, 8, 0.7))
leather = join(boots, gloves, silver)

# ---------------------------------------------------------------- pictures
def raster(p, extra, size=(S, S)):
    """For every texel: is it used, what is the face made of, and the values of `extra` (one row per corner of the mesh) there."""
    w, h = size; at = p['uv'] * [w, h]; who, bar = np.full((h, w), -1), np.zeros((h, w, 3))
    for i, (a, b, c) in enumerate(at):
        x0, x1, y0, y1 = int(max(min(a[0], b[0], c[0]) - 1, 0)), int(min(max(a[0], b[0], c[0]) + 2, w)), int(max(min(a[1], b[1], c[1]) - 1, 0)), int(min(max(a[1], b[1], c[1]) + 2, h))
        d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if x1 <= x0 or y1 <= y0 or abs(d) < 1e-9: continue
        gx, gy = np.arange(x0, x1)[None] + 0.5 - a[0], np.arange(y0, y1)[:, None] + 0.5 - a[1]
        l1, l2 = (gx * (c[1] - a[1]) - gy * (c[0] - a[0])) / d, ((b[0] - a[0]) * gy - (b[1] - a[1]) * gx) / d; l0 = 1 - l1 - l2; e = -0.6 / max(1.0, abs(d) ** 0.5)
        m = (l0 >= e) & (l1 >= e) & (l2 >= e); who[y0:y1, x0:x1][m] = i; bar[y0:y1, x0:x1][m] = np.stack([l0, l1, l2], -1)[m]
    f = p['f'][np.maximum(who, 0)]
    return who >= 0, p['reg'][np.maximum(who, 0)] * (who >= 0) - (who < 0), (extra[f] * bar[..., None]).sum(2)


def spread(used, maps, times=10):
    """Colours run over the edges of the islands, so that smaller versions of a picture show no seams."""
    a = np.concatenate([m.reshape(*used.shape, -1) for m in maps], -1); u = used.copy()
    for _ in range(times):
        s, c = np.zeros_like(a), np.zeros(u.shape)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): r = np.roll(u, d, ax); s += np.roll(a, d, ax) * r[..., None]; c += r
        m = ~u & (c > 0); a[m] = s[m] / c[m][:, None]; u |= m
    a[~u] = a[used].mean(0); out, o = [], 0
    for m in maps: k = m.reshape(*used.shape, -1).shape[-1]; out.append(a[..., o:o + k].reshape(m.shape)); o += k
    return out


def noise(size, beta, seed, stretch=(1, 1)):
    """Clouds of all sizes, tileable, mean 0, spread 1."""
    h, w = size; r = np.random.default_rng(seed); fx, fy = np.fft.fftfreq(w)[None] * w * stretch[0], np.fft.fftfreq(h)[:, None] * h * stretch[1]; q = np.hypot(fx, fy); q[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(r.normal(size=size)) / q ** beta).real
    return (a - a.mean()) / a.std()


def bump(h, k):
    gy, gx = np.gradient(h); n = unit(np.stack([-gx * k, -gy * k, np.ones_like(h)], -1))
    return n * 0.5 + 0.5


def mix(a, b, t): return a * (1 - t[..., None]) + np.asarray(b, float) * t[..., None]
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255


def picture(name, a, colour=True):
    a = np.clip(a, 0, 1); h, w = a.shape[:2]; a = np.concatenate([a, np.ones((h, w, 1))], -1) if a.shape[-1] == 3 else a
    im = bpy.data.images.new(name, w, h, alpha=True); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.pixels.foreach_set(a.astype('f4').ravel()); im.filepath_raw = str(WORK / f'{name}.png'); im.file_format = 'PNG'; im.save()
    return im


def load(path, size=None):
    im = bpy.data.images.load(str(path)); im.colorspace_settings.name = 'Non-Color'
    if size: im.scale(*size)
    a = np.empty(len(im.pixels), 'f4'); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], -1).astype(float); bpy.data.images.remove(im)
    return a


def shade(p, everything, rays=24, far=0.22):
    """How much of the sky every corner sees."""
    n = normals(p); r = np.random.default_rng(5); d = unit(r.normal(size=(rays, 3))); out = np.ones(len(p['v']))
    for i, (q, m) in enumerate(zip(p['v'], n)):
        o = Vector(q + m * 0.004); hit = 0; seen = 0
        for e in d:
            c = e @ m; e = e if c > 0 else -e; seen += abs(c)
            h = everything.ray_cast(o, Vector(e), far)
            if h[0] is not None: hit += abs(c) * (1 - h[3] / far)
        out[i] = 1 - hit / seen
    return out


EVERY = tree(coat, dress, leather, pick(skin, fy > NECK[1] - 0.02), hair)
def wings(px, py, size):
    """Small bats woven into the cloth, one row shifted against the next: 1 inside, soft edge."""
    qx, qy = px / size, py / (size * 0.72); row = np.floor(qy); qx = qx + 0.5 * (row % 2); fx, fy = (qx - np.floor(qx) - 0.5) * 2.5, (qy - row - 0.5) * 1.9; ax = np.abs(fx)
    hi, lo = np.interp(ax, *BAT[:9].T), np.interp(ax, *BAT_LOW)
    d = np.minimum(hi - fy, fy - lo); return st(-0.03, 0.05, d) * (ax < 1)


def stripes(px, py, size):
    """Fine double stripes with a wave in them, between the bats."""
    a = np.abs(((px + 0.0016 * np.sin(py * 2 * np.pi / 0.02)) / size) % 1 - 0.5) * size; return np.maximum(st(0.0011, 0.0004, a), st(0.0009, 0.0003, np.abs(a - 0.0032)))


# coat
pos = np.column_stack([coat['v'], shade(coat, EVERY)]); used, reg, A = raster(coat, pos); X, Y, Z, AO = np.moveaxis(A, -1, 0); reg = np.where(used, reg, -1)
fine, soft, grain = noise((S, S), 0.2, 1), noise((S, S), 1.6, 2), noise((S, S), 0.6, 3, (1, 6))
arm = np.abs(X) > 0.2; across = np.where(arm, (np.abs(X) - 0.2) * 1.4, np.where(np.abs(Z - ZC) > 0.75 * np.abs(X), X, np.sign(X) * (0.12 + np.abs(Z))))
def sleeve(X, Y, Z):
    """Along the arm and around it, in metres."""
    q = np.stack([np.abs(X), Y, Z], -1); a, b, c = B['upperarm_l'], B['lowerarm_l'], B['hand_l']; d1, d2 = unit(b - a), unit(c - b); s1, s2 = (q - a) @ d1, (q - b) @ d2; low = s2 > 0; d = np.where(low[..., None], d2, d1); o = np.where(low[..., None], q - b, q - a); o = o - d * (o * d).sum(-1, keepdims=True)
    e = unit(np.cross(d, [0, 0, 1.0])); f = np.cross(d, e); return np.where(low, np.linalg.norm(b - a) + s2, s1), np.arctan2((o * e).sum(-1), (o * f).sum(-1)) * 0.0541


skirted = (np.mgrid[0:S, 0:S][0] < 0.525 * S) & (np.mgrid[0:S, 0:S][1] < 0.75 * S); vv, uu = np.mgrid[0:S, 0:S] / S
across = np.where(skirted, uu / 0.745 * 0.62, across); up_ = np.where(skirted, (0.52 - vv) / 0.515 * (WAIST - HEM), Y); la, ra = sleeve(X, Y, Z); arm = arm & ~skirted & (uu < 0.76); across, up_ = np.where(arm, ra, across), np.where(arm, -la, up_)
pat = np.maximum(wings(across, up_, 0.085), stripes(across, up_, 0.0425) * 0.55) * (reg == COAT)
deep = np.where(skirted, 1.2 - st(0.0, 0.5, 0.52 - vv) * 1.0, 0.25); pat = pat * np.clip(1.15 - deep * 0.55, 0.35, 1)
col_ = np.zeros((S, S, 3)) + rgb('#17121d'); col_ = col_ * (1 + 0.16 * soft[..., None] * 0.5 + 0.1 * fine[..., None]); col_ = mix(col_, rgb('#3a2338'), pat * 0.9)
rough = 0.80 + 0.05 * soft - 0.42 * pat; metal = 0.25 * pat; height = pat * 1.6 + fine * 0.10 + soft * 0.4
hem = np.where(skirted, np.minimum(np.minimum(uu * 0.62 / 0.745, (0.745 - uu) * 0.62 / 0.745), vv * (WAIST - HEM) / 0.515), 1); line = st(0.0022, 0.0008, np.abs(hem - 0.014)) + st(0.0022, 0.0008, np.abs(hem - 0.021)); line = np.clip(line, 0, 1) * skirted
twig = skirted * st(0.0, 0.0012, 0.0022 - np.abs(hem - 0.036 - 0.007 * np.sin((uu * 0.62 / 0.745 + (0.52 - vv) * 1.35) * 2 * np.pi / 0.055))); line = np.maximum(line, twig * 0.9) * np.where(uu > 0.4, st(0.30, 0.36, 1 - vv / 0.52), st(0.0, 0.03, 1 - vv / 0.52))
collared = (uu > 0.77) & (vv > 0.58); cu, cv2 = (uu - R_COLLAR[0]) / (R_COLLAR[2] - R_COLLAR[0]), (vv - R_COLLAR[1]) / (R_COLLAR[3] - R_COLLAR[1])
ribs = np.min([np.abs(cv2 * 142 - q) for q in (0, 36, 72, 108)], 0); line = np.maximum(line, collared * (st(2.0, 0.7, ribs) * st(0.02, 0.2, cu) + st(0.03, 0.01, np.abs(cu - 0.9)) * (cv2 < 0.8)))
col_ = mix(col_, rgb('#a9a3b4'), line * 0.75); rough = rough * (1 - line) + 0.36 * line; metal = metal * (1 - line) + 0.45 * line; height = height + line * 1.5
silk = reg == SILK; fold = noise((S, S), 1.3, 8, (5, 1)); s_col = mix(np.zeros((S, S, 3)) + rgb('#a30b22'), rgb('#5a0412'), np.clip(0.4 - 0.35 * fold, 0, 1)); col_[silk] = s_col[silk]; rough[silk] = (0.36 + 0.07 * fold + 0.02 * fine)[silk]; metal[silk] = 0.12; height[silk] = (fold * 1.1 + grain * 0.12)[silk]
b = reg == BAND; bu = (vv - R_BAND[1]) / (R_BAND[3] - R_BAND[1]); q = np.clip(st(0.10, 0.04, np.abs(np.abs(bu - 0.5) - 0.33)), 0, 1); col_[b] = mix(np.zeros((S, S, 3)) + rgb('#1c1420'), rgb('#b9b4c4'), q)[b]; rough[b] = (0.4 - 0.08 * q)[b]; metal[b] = (0.9 * q)[b]; height[b] = (q * 2)[b]
ex, ey = X / 0.150, (Y - (NECK[1] - 0.158)) / 0.150; ax = np.abs(ex); hi, lo = np.interp(ax, *BAT[:9].T), np.interp(ax, *BAT_LOW)
sign = np.minimum(np.minimum(hi - ey, ey - lo) * 0.8, 1 - ax) * 0.150; sign = np.where((reg == COAT) & ~skirted & ~arm & (Z < NECK[2] - 0.01) & (uu < 0.76), sign, -1); rays = np.min([np.abs(ax - 0.30 - q * (0.30 - ey) - w) for q, w in ((0.1, 0), (0.45, 0.12), (0.9, 0.2))], 0) * 0.15   # a great bat between the shoulders: satin with a glowing outline
inside_, seam = st(-0.0008, 0.0008, sign), st(0.0021, 0.0011, np.abs(sign - 0.0012)); rib_ = st(0.0014, 0.0006, rays) * inside_
col_ = mix(col_, rgb('#4a0b1c'), inside_ * 0.85); rough = rough * (1 - inside_) + 0.40 * inside_; metal = metal * (1 - inside_); height = height * (1 - inside_) + inside_ * 1.2 + rib_ * 1.2; col_ = mix(col_, rgb('#a9a3b4'), rib_ * 0.7); emblem = np.maximum(seam, 0)
glow = np.zeros((S, S, 3)); p = reg == PIPE; col_[p] = rgb('#5a0410'); rough[p] = 0.4; metal[p] = 0; height[p] = 0; glow[p] = rgb('#ff0a1c')
AO = np.where(silk, 1.0, AO)            # many pieces share this part of the picture
col_ *= (0.45 + 0.55 * AO)[..., None]
col_, rough, metal, height, AO = spread(used, [col_, rough, metal, height, AO])
glow = np.maximum(np.where((uu > 0.77) & (vv > 0.115) & (vv < 0.195), 1.0, 0.0), emblem * used * 0.72)[..., None] * rgb('#ff0a1c')
COATS = dict(base=picture('coat', col_), orm=picture('coat_orm', np.stack([AO, np.clip(rough, 0.18, 1), metal], -1), False), normal=picture('coat_n', bump(height, 0.55), False), glow=picture('coat_glow', glow), power=1.9, one_sided=True)

# waistcoat, linen, trousers
pos = np.column_stack([dress['v'], shade(dress, EVERY)]); used, reg, A = raster(dress, pos); X, Y, Z, AO = np.moveaxis(A, -1, 0)
v_ = np.maximum(wings(X, Y, 0.05), stripes(X, Y, 0.025) * 0.8); col_ = mix(np.zeros((S, S, 3)) + rgb('#3d0713'), rgb('#8f7f8e'), v_ * 0.8); rough, metal, height = 0.62 - 0.26 * v_ + 0.03 * fine, 0.65 * v_, v_ * 1.7 + fine * 0.1
mid = st(0.0016, 0.0006, np.abs(np.abs(X) - 0.012)); col_ = mix(col_, rgb('#120308'), mid * 0.8)
l = reg == LINEN; pleat = noise((S, S), 1.2, 11, (6, 1)); col_[l] = (rgb('#e9e4ea') * (0.96 + 0.03 * pleat[..., None]))[l]; rough[l] = (0.72 + 0.04 * fine)[l]; metal[l] = 0; height[l] = (pleat * 0.9 + fine * 0.15)[l]
t = reg == PANTS; side = st(0.010, 0.006, np.abs(Z - (PEL[2] - 0.012 + (PEL[1] - Y) * 0.04))) * (np.abs(X) > np.interp(Y, [KNEE[1], PEL[1]], [KNEE[0], 0.12])); q = np.zeros((S, S, 3)) + rgb('#241c2b'); q = mix(q * (1 + 0.08 * fine[..., None] + 0.08 * soft[..., None]), rgb('#5b0c1c'), side); col_[t] = q[t]; rough[t] = (0.66 + 0.05 * soft - 0.3 * side)[t]; metal[t] = 0; height[t] = (fine * 0.15 + soft * 0.5 + side)[t]
q = reg == RIB; col_[q] = rgb('#120c14'); rough[q] = 0.42; metal[q] = 0; height[q] = 0
lace_ = l & (vv < 0.23) & (uu > 0.77); holes = np.sin(uu * S * 0.55) * np.sin(vv * S * 0.55); height[lace_] += holes[lace_] * 1.2; col_[lace_] *= (0.9 + 0.1 * holes[lace_])[:, None]
col_ *= (0.42 + 0.58 * AO)[..., None]
col_, rough, metal, height, AO = spread(used, [col_, rough, metal, height, AO])
DRESS = dict(base=picture('dress', col_), orm=picture('dress_orm', np.stack([AO, np.clip(rough, 0.2, 1), metal], -1), False), normal=picture('dress_n', bump(height, 0.55), False))

# leather and silver
pos = np.column_stack([leather['v'], shade(leather, EVERY)]); used, reg, A = raster(leather, pos); X, Y, Z, AO = np.moveaxis(A, -1, 0)
bt, bn = load(TEX / 'boots.png', (S // 2, S)), load(TEX / 'boots_normal.png', (S // 2, S)); col_ = np.zeros((S, S, 3)); nor = np.zeros((S, S, 3)) + [0.5, 0.5, 1.0]
g = bt[..., :3].mean(-1); worn = noise((S, S), 1.4, 21); hide = noise((S, S), 0.75, 22)
col_[:, :S // 2] = (0.35 + 2.1 * g[..., None]) * rgb('#2a2229'); nor[:, :S // 2] = bn[..., :3]
wine = np.zeros((S, S, 3)) + rgb('#5c0a1b'); wine *= (1 + 0.12 * worn[..., None] + 0.06 * hide[..., None]); q = (reg == GLOVE); col_[:, S // 2:] = wine[:, S // 2:]
rough = 0.36 + 0.07 * worn + 0.03 * hide; rough[:, :S // 2] += 0.02; metal = np.zeros((S, S)); hn = bump(hide * 0.5 + worn * 0.8, 0.5); nor[q] = hn[q]
m = (uu > 0.5) & (vv < 0.5) & (vv > 0.24); su = noise((S, S), 1.1, 23); col_[m] = (rgb('#c9c6d2') * (0.93 + 0.07 * su[..., None]))[m]; rough[m] = (0.27 + 0.05 * su)[m]; metal[m] = 1.0; nor[m] = bump(su, 0.35)[m]
r = (uu > 0.5) & (vv <= 0.24); col_[r] = rgb('#8a0014'); rough[r] = 0.2; metal[r] = 0; glow = np.where(r, 1.0, 0.0)[..., None] * rgb('#ff0a1c')
col_ *= (0.5 + 0.5 * AO)[..., None]
col_, rough, metal, nor, AO = spread(used, [col_, rough, metal, nor, AO])
LEATHER = dict(base=picture('leather', col_), orm=picture('leather_orm', np.stack([AO, np.clip(rough, 0.18, 1), metal], -1), False), normal=picture('leather_n', nor, False), glow=picture('leather_glow', glow), power=2.4)

# ---------------------------------------------------------------- the head
def sample(a, u, v):
    h, w = a.shape[:2]; x, y = np.clip(u * w - 0.5, 0, w - 1.001), np.clip(v * h - 0.5, 0, h - 1.001); i, j = x.astype(int), y.astype(int); x, y = (x - i)[..., None], (y - j)[..., None]
    return (a[j, i] * (1 - x) + a[j, i + 1] * x) * (1 - y) + (a[j + 1, i] * (1 - x) + a[j + 1, i + 1] * x) * y


def soften(a, r):
    fy_, fx_ = np.fft.fftfreq(a.shape[0])[:, None], np.fft.fftfreq(a.shape[1])[None]; return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (fx_ ** 2 + fy_ ** 2))).real


def only(p, faces):
    f = p['f'][faces]; used, inv = np.unique(f, return_inverse=True)
    return dict(v=p['v'][used], w=p['w'][used], f=inv.reshape(-1, 3), uv=p['uv'][faces], keys={k: d[used] for k, d in p['keys'].items()}, reg=np.zeros(len(f), int))


eyes, teeth, brows, lashes = (mesh_of(q) for q in ('eyes', 'teeth', 'brows', 'lashes'))
eyes = only(eyes, ~((eyes['uv'][..., 0].mean(1) > 0.86) & (eyes['uv'][..., 1].mean(1) < 0.14)))          # without the clear skin over the iris: nothing here is transparent
EYE = np.array([eyes['v'][eyes['v'][:, 0] > 0].mean(0), eyes['v'][eyes['v'][:, 0] < 0].mean(0)])
face = only(skin, (skin['v'][skin['f']][..., 1] > collar_line(skin['v'])[skin['f']] - 0.012).all(1) & (np.abs(skin['v'][skin['f']][..., 0]) < 0.12).all(1))
u, v = face['uv'][..., 0], face['uv'][..., 1]; odd = u.min(1) < 0.63; q = face['v'][face['f']]; throat = odd & (q[..., 1].mean(1) < B['head'][1] - 0.02); face['uv'] = np.stack([(u - 0.63) / 0.37, v / 0.84], -1); face['uv'][odd] = [(0.84 - 0.63) / 0.37, 0.07 / 0.84]
wa = np.arctan2(q[..., 0], q[..., 2] - NECK[2]); wa = np.where(np.ptp(wa, axis=1)[:, None] > 3, np.abs(wa), wa)
face['uv'][throat] = np.stack([(0.015 + (wa / math.pi + 1) / 2 * 0.095) / 0.37, (0.012 + (q[..., 1] - NECK[1] + 0.07) / 0.16 * 0.10) / 0.84], -1)[throat]
W_, H_ = 1024, 2048
used, _, A = raster(face, np.column_stack([face['v'], shade(face, EVERY, 32, 0.12)]), (W_, H_)); X, Y, Z, AO = np.moveaxis(A, -1, 0); V, U = np.mgrid[0:H_, 0:W_]; U, V = (U + 0.5) / W_ * 0.37 + 0.63, (V + 0.5) / H_ * 0.84
src = sample(load(TEX / 'skin.jpg'), U, V)[..., :3] * 0.7 + sample(load(HERE / os.path.relpath(WORK.parent / 'quellen/hgw/HumanGenWeb-a8ee33f/data/skins/middleage_caucasian_female.jpg', HERE)), U, V)[..., :3] * 0.3
L = src.mean(-1); big = soften(L, 45); red = src[..., 0] - src[..., 1]; red = red - soften(red, 60)
throat = (V < 0.13) & (U < 0.75); mouth = (V < 0.13) & ~throat; src[throat] = src[used & (V > 0.13)].mean(0)
c_ = np.zeros((H_, W_, 3)) + rgb('#cfc3ca'); c_ = c_ * (1 + 1.9 * (L - big) + 0.5 * (big - big[used].mean()))[..., None]; c_ = c_ + red[..., None] * np.array([0.55, -0.20, -0.04])
c_ = mix(c_, rgb('#8f8cae'), np.clip((1 - AO) * 0.75, 0, 0.6))
lip = st(0.030, 0.085, soften(src[..., 0] - src[..., 1], 1.5) - np.median((src[..., 0] - src[..., 1])[used])) * st(1.25, 0.9, ((U - 0.909) / 0.021) ** 2 + ((V - 0.483) / 0.027) ** 2)
c_ = mix(c_, rgb('#7c0a1e'), lip * 0.93) + ((L - big) * lip * 0.5)[..., None]
for ex_ in EYE:
    q = np.exp(-(((X - ex_[0] * 1.03) / 0.020) ** 2 + ((Y - ex_[1] - 0.0065) / 0.0095) ** 2)) * (Z > ex_[2] - 0.012); c_ = mix(c_, rgb('#3b0f22'), q * 0.62)
    q = np.exp(-(((X - ex_[0]) / 0.017) ** 2 + ((Y - ex_[1] + 0.012) / 0.006) ** 2)) * (Z > ex_[2] - 0.012); c_ = mix(c_, rgb('#8a6f92'), q * 0.35)
scalp = st(0.80, 0.70, U) * (V > 0.14); c_ = mix(c_, rgb('#1a161d'), scalp * 0.8)
c_[mouth] = (src * [0.24, 0.07, 0.09])[mouth]
pore = noise((H_, W_), 0.25, 31) * 0.5 + noise((H_, W_), 0.9, 32) * 0.5; sr = 0.47 + 0.05 * pore + 0.05 * noise((H_, W_), 1.8, 33) - 0.11 * lip; sr[mouth] = 0.6; AO[mouth] = 0.12       # no light of the sky reaches the inside of the mouth
sh = (L - soften(L, 12)) * 14 + pore * 0.35; c_, sr, sh, AO = spread(used, [c_, sr, sh, AO])
half_ = lambda a: (a[::2, :] + a[1::2, :]) / 2
SKIN = dict(base=picture('skin', c_), orm=picture('skin_orm', half_(np.stack([AO, sr, 0 * sr], -1)), False), normal=picture('skin_n', half_(bump(sh, 0.45)), False))

# eyes: the irises glow
a = load(TEX / 'eyes.png')[..., :3]; h, w = a.shape[:2]; V, U = np.mgrid[0:h, 0:w]; U, V = (U + 0.5) / w, (V + 0.5) / h; r = np.minimum(np.hypot(U - 0.706, V - 0.704), np.hypot(U - 0.292, V - 0.290)) / 0.114
iris = st(1.03, 0.95, r) * st(0.30, 0.38, r); g = a.mean(-1); fib = np.clip(g / 0.22, 0, 2.2); white = mix(a * [0.88, 0.86, 0.92], rgb('#8d4a55'), st(1.0, 2.3, r) * 0.25)
c_ = np.where(iris[..., None] > 0, iris[..., None] * (rgb('#a80818') * (0.25 + 0.75 * fib[..., None])) + (1 - iris[..., None]) * white * (r > 0.7)[..., None], white); c_ *= (1 - 0.75 * st(0.86, 0.97, r) * st(1.08, 1.0, r))[..., None]
ring = st(1.0, 0.72, r) * st(0.30, 0.50, r); glow = (iris * ring * (0.12 + 0.88 * np.clip(fib - 0.35, 0, 1.3)))[..., None] * rgb('#ff1420')
EYES = dict(base=picture('eyes', c_), glow=picture('eyes_glow', glow), power=1.15, rough=0.2)

# two fangs on the upper corner teeth; they follow the mouth like the tooth they stand on
up = teeth['keys']['open'][:, 1] > -0.004; teeth['v'][up] += [0, -0.0032, 0.003]          # the upper row stays where the lip opens, instead of hiding behind it
for q in teeth['keys'].values(): q[up] = 0
for sx in (1, -1):
    q = np.nonzero(up & (np.abs(teeth['v'][:len(up), 0] - sx * 0.0155) < 0.0022))[0]; i = q[np.argmin(teeth['v'][q, 1])]; at = np.array([sx * 0.0155, teeth['v'][i, 1], teeth['v'][q, 2].max() - 0.0022])
    an = np.linspace(0, 2 * np.pi, 8); P = np.array([at + np.column_stack([np.cos(an) * r, np.full(8, dy), np.sin(an) * r * 0.85 + dz]) for r, dy, dz in ((0.0034, 0.004, 0.0002), (0.0034, 0.0005, 0.0008), (0.0026, -0.003, 0.0010), (0.0014, -0.0060, 0.0006), (0.0, -0.0086, -0.0002))])
    g = grid(P, one('head', 40).reshape(5, 8, NB), (0.105, 0.86, 0.125, 0.88), 0, True); g['w'][:] = teeth['w'][i]; o = len(teeth['v'])
    teeth = dict(v=np.concatenate([teeth['v'], g['v']]), w=np.concatenate([teeth['w'], g['w']]), f=np.concatenate([teeth['f'], g['f'] + o]), uv=np.concatenate([teeth['uv'], g['uv']]), keys={k: np.concatenate([d, np.repeat(d[i][None], 40, 0)]) for k, d in teeth['keys'].items()})
a = load(TEX / 'teeth.jpg')[..., :3]; TEETH = dict(base=picture('teeth', a * [0.95, 0.94, 0.97]), rough=0.25)
for q in (face, lashes, brows): q['v'] = q['v'] + 0.17 * q['keys']['blink']; q['keys']['blink'] = 0.83 * q['keys']['blink']
# she smiles with her lips apart: one wants to see them
for q in (face, teeth, eyes, brows, lashes): q['keys']['smile'] = q['keys']['smile'] + 0.42 * q['keys']['open']
a = load(TEX / 'brows.webp'); a[..., :3] = rgb('#0e0a10'); a[..., 3] = np.clip(a[..., 3] * 1.35, 0, 1); BROWS = dict(base=picture('brows', a), rough=0.7, alpha='BLEND')
a = load(TEX / 'lashes.webp'); a[..., :3] = rgb('#070508'); a[..., 3] = np.clip(a[..., 3] * 1.3, 0, 1); LASHES = dict(base=picture('lashes', a), rough=0.6, alpha='BLEND')

# hair: black with a blue shine, and one strand that is silver since 1742
a, m = load(TEX / 'hair.png'), load(TEX / 'hair_normal.png'); g = a[..., :3].mean(-1); g = (g - g[a[..., 3] > 0.5].mean()) * 1.5 + 0.35; c_ = mix(np.zeros((S, S, 3)) + rgb('#0b0910'), rgb('#5d5a74'), np.clip(g, 0, 1) ** 1.6)
s0 = (slice(int(0.57 * S), int(0.97 * S)), slice(int(0.36 * S), int(0.80 * S))); hh, ww = s0[0].stop - s0[0].start, s0[1].stop - s0[1].start; hairs = noise((hh, ww), 0.7, 41, (1, 40)); e = np.abs(np.linspace(-1, 1, ww))[None]
c_[s0] = rgb('#b9bccd') * np.clip(0.66 + 0.26 * hairs[..., None], 0.12, 1.15); al = a[..., 3].copy(); al[s0] = np.clip(1.5 - st(0.40, 1.0, e + 0.24 * hairs) * 1.7, 0, 1); nn = m[..., :3].copy(); nn[s0] = bump(hairs, 0.8)
hr = np.clip(0.42 - 0.12 * g, 0.24, 0.6); hr[s0] = 0.32
HAIR = dict(base=picture('hair', np.concatenate([c_, al[..., None]], -1)), orm=picture('hair_orm', np.stack([np.ones((S, S)), hr, np.zeros((S, S)) + 0.1], -1), False), normal=picture('hair_n', nn, False), alpha='MASK')
HC, HT = B['head'] + [0, 0.085, 0.0], tree(hair)
def silver_strand(at, t, steps, wide_, way=1):
    """Follows the hair on its surface; v of the picture runs along every lock."""
    line, over = [], []
    for i in range(steps):
        q, _, fi_, _ = HT.find_nearest(Vector(at)); q = np.array(q); a_, b_, d_ = hair['v'][hair['f'][fi_]]; va, vb, vd = hair['uv'][fi_][:, 1]; no = unit(np.cross(b_ - a_, d_ - a_)); no = no if no @ (q - HC) > 0 else -no
        g_ = -np.linalg.pinv(np.array([b_ - a_, d_ - a_])) @ np.array([vb - va, vd - va]); g_ = unit(g_); t = unit(t * 0.65 + (g_ if g_ @ t > 0 and way else t) * 0.35); t = unit(t - no * (t @ no)); line.append(q); over.append(no); at = q + t * 0.0095 + no * 0.004
    line, o = np.array(line), np.array(over)
    for _ in range(4): line[1:-1] = line[1:-1] * 0.5 + (line[:-2] + line[2:]) * 0.25; o[1:-1] = unit(o[1:-1] * 0.5 + (o[:-2] + o[2:]) * 0.25)
    t = unit(np.gradient(line, axis=0)); si = unit(np.cross(t, o)); k = np.linspace(0, 1, steps); P = []
    for q in np.linspace(-1, 1, 5):
        row = line + si * (wide_ * q * np.interp(k, [0, 0.2, 0.7, 1], [0.12, 1, 0.9, 0.2]))[:, None]; row = np.array([h if (h := ray(HT, r_ + m_ * 0.03, -m_, 0.05)) is not None else r_ for r_, m_ in zip(row, o)])
        for _ in range(3): row[1:-1] = row[1:-1] * 0.5 + (row[:-2] + row[2:]) * 0.25
        P.append(row + o * (0.0050 - 0.0026 * abs(q)))
    return grid(np.stack(P, 1), one('head', steps * 5).reshape(steps, 5, NB), (0.37, 0.58, 0.79, 0.96), 0)
crown = ray(HT, HC + np.array([0.028, 0.10, 0.4]), [0, 0, -1.0], 0.5)
hair = join(tag(hair, 0), silver_strand(B['head'] + [-0.014, 0.142, 0.12], np.array([1.0, 0.1, 0.1]), 27, 0.0115), silver_strand(crown if crown is not None else HC + [0.028, 0.10, 0.05], np.array([0.1, 0.7, -0.6]), 22, 0.0125, 0))

# ---------------------------------------------------------------- Blender
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=str(WORK / 'base.glb'), bone_heuristic='BLENDER')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in list(bpy.data.objects):
    if o.type == 'MESH': bpy.data.objects.remove(o)
arm['height'] = float(face['v'][:, 1].max())


def material(name, base, orm=None, normal=None, glow=None, power=1.0, rough=0.5, alpha=None, one_sided=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = one_sided; t = m.node_tree; b = next(q for q in t.nodes if q.type == 'BSDF_PRINCIPLED')
    def tex(im): q = t.nodes.new('ShaderNodeTexImage'); q.image = im; return q
    c = tex(base); t.links.new(c.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = 0
    if alpha == 'BLEND': t.links.new(c.outputs[1], b.inputs['Alpha']); m.surface_render_method = 'BLENDED'
    if alpha == 'MASK': q = t.nodes.new('ShaderNodeMath'); q.operation = 'ROUND'; t.links.new(c.outputs[1], q.inputs[0]); t.links.new(q.outputs[0], b.inputs['Alpha'])
    if orm:
        q, s = tex(orm), t.nodes.new('ShaderNodeSeparateColor'); t.links.new(q.outputs[0], s.inputs[0]); t.links.new(s.outputs[1], b.inputs['Roughness']); t.links.new(s.outputs[2], b.inputs['Metallic'])
    if normal: q, s = tex(normal), t.nodes.new('ShaderNodeNormalMap'); t.links.new(q.outputs[0], s.inputs['Color']); t.links.new(s.outputs[0], b.inputs['Normal'])
    if glow: q = tex(glow); t.links.new(q.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = power
    return m


def build(name, p, mat, sway=None, sharp=None):
    v, f, uv = p['v'], p['f'], p['uv']; good = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) > 1e-10; f, uv = f[good], uv[good]
    me = bpy.data.meshes.new(name); me.from_pydata((v[:, [0, 2, 1]] * [1, -1, 1]).tolist(), [], f.tolist()); me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.astype('f4').ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    if sharp: me.set_sharp_from_angle(angle=math.radians(sharp))
    me.materials.append(material(name, **mat)); ob = bpy.data.objects.new('m_' + name, me); bpy.context.scene.collection.objects.link(ob); ob.parent = arm; ob.modifiers.new('Armature', 'ARMATURE').object = arm
    w = p['w']; top = np.argsort(-w, 1)[:, :4]; val = np.take_along_axis(w, top, 1); val = val / val.sum(1, keepdims=True); groups = [ob.vertex_groups.new(name=q) for q in NAMES]
    for i in range(len(v)):
        for b, q in zip(top[i], val[i]):
            if q > 0.004: groups[b].add([i], float(q), 'REPLACE')
    if sway is not None: me.attributes.new('_SWAY', 'FLOAT', 'POINT').data.foreach_set('value', sway.astype('f4'))
    if p.get('keys'):
        ob.shape_key_add(name='Basis')
        for k, d in p['keys'].items(): q = v + d; sk = ob.shape_key_add(name=k); sk.value = 0; sk.data.foreach_set('co', (q[:, [0, 2, 1]] * [1, -1, 1]).astype('f4').ravel())
    return len(f)


sway = np.zeros(len(coat['v'])); i = len(shown['v']); j = i + 2 * len(half['v']); sway[i:j] = np.clip((WAIST - 0.03 - coat['v'][i:j, 1]) / (WAIST - 0.03 - HEM), 0, 1) ** 1.35
count = {q[0]: build(*q) for q in (('skin', face, SKIN), ('eyes', eyes, EYES), ('brows', brows, BROWS), ('lashes', lashes, LASHES), ('teeth', teeth, TEETH), ('hair', hair, HAIR), ('coat', coat, COATS, sway), ('dress', dress, DRESS), ('leather', leather, LEATHER, None, 40))}
print('TRIANGLES', count, sum(count.values()))
bpy.ops.export_scene.gltf(filepath=str(WORK / 'vampir_raw.glb'), export_format='GLB', export_yup=True, export_extras=True, export_attributes=True, export_animations=False, export_morph=True, export_morph_normal=False, export_image_format='WEBP', export_image_quality=82)
print('SIZE', (WORK / 'vampir_raw.glb').stat().st_size)

# ---------------------------------------------------------------- pictures to look at
if '--look' in sys.argv:
    out = Path(sys.argv[sys.argv.index('--look') + 1]); out.mkdir(parents=True, exist_ok=True); sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.12, 0.2, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    def lamp(at, power, colour, size=1.5): d = bpy.data.lights.new('l', 'AREA'); d.energy, d.color, d.size = power, colour, size; o = bpy.data.objects.new('l', d); o.location = at; o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    lamp((1.8, -3, 2.6), 150, (1, 0.93, 0.85)); lamp((-3, 1.5, 2.2), 160, (0.35, 0.6, 1)); lamp((2.6, 2.6, 2.0), 150, (1, 0.35, 0.6)); lamp((-1.5, -3, 1), 25, (0.8, 0.85, 1))
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    hy = B['head'][1] + 0.06
    for name, at, to, lens, size in (('front', (0, -4.6, 1.15), (0, 0, 0.9), 78, (420, 700)), ('back', (0.7, 4.6, 1.5), (0, 0, 0.9), 78, (420, 700)), ('side', (4.6, -0.4, 1.2), (0, 0, 0.9), 78, (420, 700)), ('face', (0.22, -0.95, hy + 0.02), (0, -0.02, hy - 0.03), 85, (700, 700)), ('chest', (-0.5, -1.4, 1.45), (0, 0, 1.25), 70, (700, 700)), ('nape', (0.6, 1.5, 1.75), (0, 0, 1.42), 70, (700, 700))):
        cam.location = at; cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens; sc.render.resolution_x, sc.render.resolution_y = size; sc.render.filepath = str(out / f'{name}.png'); bpy.ops.render.render(write_still=True)
