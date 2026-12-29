"""Step 17: small repairs by hand on the finished figures: what is still seen from close by after all other steps, and what no rule finds. mend.json says for every figure where: each repair
looks at the figure from one side, without perspective and without the loose hair, and draws an outline or a line there, in millimetres from a point named in the file.

Usage: mend.py <id,id,...|all> [folder with models and pictures] [folder for the results]      (the figures of the game without them; steps 15e and 16 afterwards)
       mend.py show <id> <picture.png> <view as json> [folder with models and pictures] [name of a repair]   the same view with a grid, to find the numbers

A view: {"yaw": 0 from the front, 90 from the figure's left, "pitch": from above, "at": [x, y, z] in millimetres of the file, "mm": how wide}; "up": true shows neck and head looking straight
ahead as in the game, false as in the file; "look": [[x, y, z], [x, y, z]] turns neck and head by these degrees around these axes, so that a gap opens as in one of
their postures. A repair:
  "area"    outline of what may change; "soft" millimetres over which it fades out inside of it
  "line"    parts the area: `left` of it (seen along its points) lies one stuff, right of it the other; "a", "b": places in the view where both are clean, their colour says what is on the wrong side
  "band"    so many millimetres on both sides of the line are painted anew in any case; "far": how far a colour may be from that of its side before it counts as a stain
  "all"     everything in the area is painted anew, from what lies around it, or, with "like": [x, y], in the colour and relief around that place
  "tint"    how light the new colour is, as a share of that of the place in "like"
  "stain"   only what differs by so much from the calm colour around it
  "lean"    softens the relief in the area and nothing else: no fold leans the surface by more than so many degrees, small ones stay nearly as they are, colour and mask do not change
  "fold"    lightens the shadows painted into the folds of the area and nothing else: none is darker than this share of the colour around the area, nor of another colour
  "flat"    the surface itself becomes smooth in the area: corners and what they hang on go over evenly from rim to rim; "piece": [x, y] moves only the piece of
            cloth seen there, so that it comes up to the one it is sewn to; "fade" millimetres inside of the outline it goes over into what stays
  "rims"    false corrects the texels around the islands of this figure only next to what has been painted, a number also so many millimetres around that on the body, see rims(): everywhere, it puts a grey
            stripe onto the edge of Weidel's white collar and dark ones across Pistorius' white cuffs
  "crease"  how dark the line itself is, 0 to 1; "dark": true darkens what is painted beside it as well, like the shadow of the edge
Pictures are stored once, after all repairs, so nothing is lost by several steps. They start from the pictures of version 0.8.2 (commit 22292b5); running it over its own results changes little but
loses quality with every run.
"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.sparse import coo_matrix, diags, identity
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from skimage.color import rgb2lab
from chin import Face
from collar import LOOK, save
from glb import Glb, which
from lib import Ray, bilinear, normalize, raster

HERE = os.path.dirname(os.path.abspath(__file__)); ASSETS = os.path.join(HERE, '../../../public/assets')
SIZE = 2048
RIM = 2.2  # texels around an island that still show in its triangles: they have to be of its colour
GROW = 1.03  # so much larger than before may a picture become


class Skin:
    """body and face as one surface; every texel knows where it lies, in millimetres of the file and looking straight ahead"""
    def __init__(s, who, src):
        s.who = who; g = s.g = Glb(f'{src}/characters/{who}.glb'); s.f = Face(g); s.load(); U, T, n = [], [], 0
        for p, k in zip(s.f.parts, s.f.n): U.append(g.read(p['attributes']['TEXCOORD_0'])[:, :2].astype(float) / 65535); T.append(g.read(p['indices']).reshape(-1, 3).astype(int) + n); n += k
        s.U, s.T = np.concatenate(U), np.concatenate(T); s.raw = {q: np.asarray(Image.open(f'{src}/textures/sculpt_{who}_{q}.webp').convert('RGB')) for q in 'cnm'}
        s.im = {q: (v if len(v) == SIZE else cv2.resize(v, (SIZE,) * 2, interpolation=cv2.INTER_LINEAR)).astype(np.float32).copy() for q, v in s.raw.items()}; s.done = {q: np.zeros((SIZE, SIZE), bool) for q in 'cnm'}
        s.idx, b = raster(s.U, s.T, SIZE, SIZE); s.y, s.x = np.nonzero(s.idx >= 0); b = b[s.y, s.x].astype(float); s.b = np.concatenate([1 - b.sum(1, keepdims=True), b], 1); s.t = s.idx[s.y, s.x]; s.no = np.full((SIZE, SIZE), -1); s.no[s.y, s.x] = np.arange(len(s.y))
        s.isle = connected_components(coo_matrix((np.ones(2 * len(s.T)), (np.r_[s.T[:, 0], s.T[:, 1]], np.r_[s.T[:, 1], s.T[:, 2]])), shape=(len(s.U),) * 2), directed=False)[1]
    def load(s):
        f = s.f; look = LOOK.get(s.who) or s.straight(); s.poses = {False: None, True: look, **{p: p for p in getattr(s, 'poses', {}) if isinstance(p, tuple)}}; s.V, s.N, s.ray = {}, {}, {}; [s.pose(k, p) for k, p in s.poses.items()]
    def pose(s, k, look):
        f = s.f; V = s.V[k] = (f.V if look is None else f.turned(look)) * 1000; s.poses[k] = look; c = np.cross(V[f.F[:, 1]] - V[f.F[:, 0]], V[f.F[:, 2]] - V[f.F[:, 0]]); m = np.zeros_like(V); [np.add.at(m, f.F[:, i], c) for i in range(3)]; s.N[k] = normalize(m); s.ray[k] = Ray(V, f.F)
    def straight(s): return ((0, 0, 0), (0, 0, 0))
    def mix(s, a, k=slice(None)): return (a[s.f.F[s.t[k]]] * s.b[k][..., None]).sum(1)


class View:
    def __init__(s, k, v):
        a, p = np.radians(v['yaw']), np.radians(v.get('pitch', 0)); s.k, s.up = k, v.get('up', True)
        if 'look' in v: s.up = tuple(map(tuple, v['look'])); s.up in k.V or k.pose(s.up, s.up)
        s.out = np.array([np.sin(a) * np.cos(p), np.sin(p), np.cos(a) * np.cos(p)]); s.r = np.array([np.cos(a), 0, -np.sin(a)]); s.u = np.cross(s.out, s.r); s.at = np.array(v['at'], float); s.mm = v['mm']
    def flat(s, P): return np.stack([(P - s.at) @ s.r, (P - s.at) @ s.u], 1)
    def seen(s, P, N, slack=1.2):
        """which places nothing hides from this side; the inside of a cloth does not count"""
        o = P + s.out * 400; t = s.k.ray[s.up].cast(o, np.tile(-s.out, (len(P), 1)))[3]; return (np.abs(t - 400) < slack) & (N @ s.out > 0.05)
    def pixels(s, w):
        g = (np.arange(w) + 0.5) / w * s.mm - s.mm / 2; X, Y = np.meshgrid(g, -g); o = s.at + X[..., None] * s.r + Y[..., None] * s.u + s.out * 400; t, u, v, far = s.k.ray[s.up].cast(o.reshape(-1, 3), np.tile(-s.out, (w * w, 1))); return t, np.stack([1 - u - v, u, v], 1)


def inside(poly, q):
    """how many millimetres places lie within an outline"""
    c = np.float32(poly).reshape(-1, 1, 2); return np.array([cv2.pointPolygonTest(c, (float(a), float(b)), True) for a, b in q])


def smooth(line, step=0.5):
    """a soft curve through the points of a line"""
    p = np.array(line, float)
    if len(p) > 2:
        from scipy.interpolate import PchipInterpolator
        t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; p = PchipInterpolator(t, p)(np.linspace(0, t[-1], max(2, int(t[-1] / step))))
    return p


def beside(line, q):
    """how many millimetres places lie left of a line; it goes on straight at both ends"""
    p = smooth(line); e = lambda a, b: a + (a - b) / np.linalg.norm(a - b) * 200; p = np.concatenate([[e(p[0], p[1])], p, [e(p[-1], p[-2])]]); a, d = p[:-1], np.diff(p, axis=0); L = (d * d).sum(1); best = np.full(len(q), np.inf); out = np.zeros(len(q))
    for i in range(len(a)):
        w = q - a[i]; t = np.clip(w @ d[i] / L[i], 0, 1); m = np.linalg.norm(w - t[:, None] * d[i], axis=1); c = d[i, 0] * w[:, 1] - d[i, 1] * w[:, 0]; k = m < best - 1e-9; best[k] = m[k]; out[k] = np.where(c[k] >= 0, m[k], -m[k])
    return out


class Patch:
    """some texels, and which of them lie next to each other on the surface, across the borders of the islands too"""
    def __init__(s, k, i, up):
        s.k, s.i = k, i; F, b = k.f.F[k.t[i]], k.b[i]; s.P, s.Q, s.N = k.mix(k.V[up], i), k.mix(k.V[False], i), normalize(k.mix(k.N[False], i)); no = np.full(len(k.y), -1); no[i] = np.arange(len(i)); y, x = k.y[i], k.x[i]; e = []
        for dy, dx in ((0, 1), (1, 0)): j = k.no[np.minimum(y + dy, SIZE - 1), np.minimum(x + dx, SIZE - 1)]; j = np.where(j >= 0, no[j], -1); m = j >= 0; e.append(np.stack([np.nonzero(m)[0], j[m]], 1))
        e = np.concatenate(e); near = lambda e, mm: (np.linalg.norm(s.Q[e[:, 0]] - s.Q[e[:, 1]], axis=1) < mm) & ((s.N[e[:, 0]] * s.N[e[:, 1]]).sum(1) > -0.2); e = e[near(e, 6)]; rim = np.nonzero(np.bincount(e.ravel(), minlength=len(i)) < 4)[0]
        if len(rim): d, j = cKDTree(s.Q[rim]).query(s.Q[rim], min(7, len(rim)), distance_upper_bound=1.8); d, j = d.reshape(len(rim), -1), j.reshape(len(rim), -1); ok = np.isfinite(d); r = np.repeat(rim, ok.shape[1]).reshape(ok.shape); q = np.stack([r[ok], rim[j[ok]]], 1); q = q[q[:, 0] < q[:, 1]]; e = np.unique(np.concatenate([e, q[near(q, 1.8)]]), axis=0)
        s.e = e; s.w = 1 / np.maximum(np.linalg.norm(s.P[e[:, 0]] - s.P[e[:, 1]], axis=1), 0.25) ** 2
        # directions in which the relief leans the surface: islands lie turned to each other, so relief is painted in the space of the body
        V, U = k.V[False], k.U; T = k.T[k.t[i]]; e1, e2 = V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]; d1, d2 = U[T[:, 1]] - U[T[:, 0]], U[T[:, 2]] - U[T[:, 0]]; a, b = np.cross(e2, s.N), np.cross(s.N, e1)
        A, B = a * d1[:, :1] + b * d2[:, :1], a * d1[:, 1:] + b * d2[:, 1:]; m = 1 / np.sqrt(np.maximum(np.maximum((A * A).sum(1), (B * B).sum(1)), 1e-30))[:, None]; s.A, s.B = A * m, B * m
    def lap(s, ok=slice(None)):
        e, w, n = s.e[ok], s.w[ok], len(s.i); A = coo_matrix((np.r_[w, w], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); return (diags(np.asarray(A.sum(1)).ravel()) - A).tocsr()
    def soft(s, mm, L): lu = splu((identity(len(s.i)) + L * mm * mm / 4).tocsc()); return lambda v: lu.solve(lu.solve(np.asarray(v, float)))
    def grow(s, m, mm):
        if not m.any(): return m.copy()
        return np.isfinite(cKDTree(s.P[m]).query(s.P, distance_upper_bound=mm, workers=-1)[0])
    def get(s, q): v = s.k.im[q][s.k.y[s.i], s.k.x[s.i]].astype(float); return v if q != 'n' else s.A * (v[:, :1] / 127.5 - 1) + s.B * (v[:, 1:2] / 127.5 - 1)
    def put(s, q, v, share):
        k = s.k; y, x = k.y[s.i], k.x[s.i]; old = k.im[q][y, x].astype(float)
        if q == 'n':
            A, B = s.A, s.B; aa, ab, bb = (A * A).sum(1), (A * B).sum(1), (B * B).sum(1); za, zb = (v * A).sum(1), (v * B).sum(1); det = np.maximum(aa * bb - ab * ab, 1e-6); v = np.stack([(za * bb - zb * ab) / det, (zb * aa - za * ab) / det], 1); v *= np.minimum(1, 0.85 / np.maximum(np.linalg.norm(v, axis=1), 1e-9))[:, None]; v = (np.c_[v, np.sqrt(np.maximum(1 - (v ** 2).sum(1), 0.05))] + 1) * 127.5
        new = old + (v - old) * share[:, None]; m = share > 0.002; k.im[q][y[m], x[m]] = np.clip(new[m], 0, 255); k.done[q][y[m], x[m]] = True


def go_on(s, v, known, area, L, dark=False):
    """what is known goes on evenly over an area; pieces that touch nothing known take the mean of it"""
    area = area & ~known; k, r = np.nonzero(area)[0], np.nonzero(known)[0]; out = v.copy(); eps = 1e-4; usual = np.median(v[known], 0); K, R = L[k][:, k], L[k][:, r]
    # neighbours that are neither known nor asked for have no say; counted as black they darkened every seam between two stuffs
    if not dark: K = K - diags(np.asarray(K.sum(1)).ravel() + np.asarray(R.sum(1)).ravel())
    out[k] = splu((K + eps * identity(len(k))).tocsc()).solve(-(R @ v[r]) + eps * usual[None]); return out


def grain(k, p, area, donor, q):
    """the fine structure of clean stuff nearby, laid over an area that has been filled smoothly: for every island of the picture the donor is moved as a whole, so that its threads stay whole"""
    v = p.get(q); out = np.zeros_like(v); have = p.soft(2.0, p.lap()); fine = v - have(v * donor[:, None]) / np.maximum(have(donor.astype(float)), 1e-3)[:, None]; most = np.percentile(np.abs(fine[donor]), 97, axis=0); fine = np.clip(fine, -most, most); y, x = k.y[p.i], k.x[p.i]; no = np.full((SIZE, SIZE), -1); no[y, x] = np.arange(len(y)); todo = area.copy(); D = np.nonzero(donor)[0]; rng = np.random.default_rng(7)
    if not len(D): return out
    for _ in range(12):
        t = np.nonzero(todo)[0]
        if not len(t): break
        at = rng.choice(t); best = None
        for d in rng.choice(D, min(len(D), 60)):
            yy, xx = y[t] + y[d] - y[at], x[t] + x[d] - x[at]; ok = (yy >= 0) & (yy < SIZE) & (xx >= 0) & (xx < SIZE); j = np.where(ok, no[np.clip(yy, 0, SIZE - 1), np.clip(xx, 0, SIZE - 1)], -1); ok = (j >= 0) & donor[np.maximum(j, 0)]
            if best is None or ok.sum() > best[0]: best = ok.sum(), t[ok], j[ok]
        out[best[1]] = fine[best[2]]; todo[best[1]] = False
    return out


def repair(k, o, look=None):
    """one entry of mend.json"""
    view = View(k, o['view']); area = np.array(o['area'], float); span = np.abs(area).max() * 1.5 + 30; P = k.mix(k.V[view.up]); near = np.nonzero(np.linalg.norm(P - view.at, axis=1) < span)[0]; q = view.flat(P[near]); pad = 14; lo, hi = area.min(0) - pad, area.max(0) + pad
    i = near[((q > lo) & (q < hi)).all(1)]; N = normalize(k.mix(k.N[view.up], i)); i = i[view.seen(P[i], N, o.get('slack', 1.2))]
    # what lies just around a corner belongs to it as well: a groove behind a collar is seen as soon as somebody else looks at it
    p = Patch(k, i, view.up); q = view.flat(p.P); d = inside(area, q); cover = np.clip(d / max(o.get('soft', 2.0), 1e-3), 0, 1); within = d > 0; lab = rgb2lab(p.get('c')[None] / 255)[0]; n = len(i); L0 = p.lap(); weight = np.array([.6, 1.1, 1.1]); tone = lambda at: np.median(lab[np.linalg.norm(q - np.array(at), axis=1) < o.get('around', 4)], 0)
    if 'lean' in o:
        y, x = k.y[i], k.x[i]; a = k.im['n'][y, x] / 127.5 - 1; m = np.linalg.norm(a[:, :2], axis=1); m = np.maximum(m, 1e-6); now = np.arcsin(np.clip(m / np.maximum(np.linalg.norm(a, axis=1), 1e-6), 0, 1)); top = np.radians(o['lean']); then = now + (top * np.tanh(now / top) - now) * cover; xy = a[:, :2] * (np.sin(then) / m)[:, None]; bad = within
        k.im['n'][y[bad], x[bad]] = ((np.c_[xy, np.cos(then)] + 1) * 127.5)[bad]; k.done['n'][y[bad], x[bad]] = True
    elif 'fold' in o:
        v = p.get('c'); z = go_on(p, base(p, v, ~within, L0, 3.0), ~within, within, L0); m = v.mean(1) / np.maximum(z.mean(1), 1); least = o['fold']; new = z * np.where(m < least, least - 0.15 * (least - m), m)[:, None]; bad = within & (m < 1); p.put('c', new, np.where(bad, cover * np.clip((1 - m) / 0.25, 0, 1), 0))
    elif 'line' in o:
        u = beside(o['line'], q); side = u > 0; ref = [np.mean([tone(x) for x in o[s]], 0) for s in 'ab']; dist = np.stack([np.min([np.linalg.norm((lab - tone(x)) * weight, axis=1) for x in o[s]], 0) for s in 'ab'], 1); mine = np.where(side, dist[:, 0], dist[:, 1]); other = np.where(side, dist[:, 1], dist[:, 0]); bad = within & ((np.abs(u) < o.get('band', 1.5)) | (mine > np.minimum(o.get('far', 14), 99)) | (other < mine))
        bad = p.grow(bad, o.get('grow', 1.0)) & within; same = side[p.e[:, 0]] == side[p.e[:, 1]]; L = p.lap(same); wide = np.maximum(0.7, p.size(k) * 0.9) if hasattr(p, 'size') else 0.7; share = np.clip(0.5 + u / wide, 0, 1); sides = [(side, share), (~side, 1 - share)]
        for nm in 'cnm':
            v = p.get(nm); new = np.zeros_like(v)
            for si, (m, a) in enumerate(sides):
                known = m & ~bad & ((mine < o.get('far', 14)) | ~within); z = go_on(p, base(p, v, known, L, 3.0), known, bad | (a > 0.001) & within, L0 if not same.any() else p.lap(m[p.e].all(1) | (~m[p.e] & bad[p.e]).any(1)), o.get('dark', False) and nm == 'c'); g = grain(k, p, bad & m, known, nm)
                if nm == 'c': z = z * (1 - o.get('crease', 0.25) * np.exp(-np.abs(u) / 1.2))[:, None]
                new += (z + g) * a[:, None]
            p.put(nm, new, np.where(bad, cover, 0))
    else:
        if 'like' in o: known = (np.linalg.norm(q - np.array(o['like']), axis=1) < o.get('around', 8)); known &= ~within | o.get('own', True)
        else: known = ~within
        bad = within
        if 'stain' in o: f = p.soft(o.get('calm', 8), L0); med = f(lab); bad = p.grow(within & (np.linalg.norm((lab - med) * weight, axis=1) > o['stain']), o.get('grow', 1.2)) & within; known = ~bad
        for nm in 'cnm' if not o.get('only') else o['only']:
            v = p.get(nm); b0 = base(p, v, known, L0, 3.0)
            z = go_on(p, b0, known & (~within | ('stain' in o)), bad, L0) if 'like' not in o else np.tile(np.median(v[known], 0), (n, 1)) if nm != 'n' else np.zeros_like(v); z = z * o.get('tint', 1) if nm == 'c' else z; p.put(nm, z + grain(k, p, bad, known, nm), np.where(bad, cover if 'stain' not in o else np.minimum(1, cover * 2), 0))
    if look is not None: look.update(p=p, bad=bad)
    return int(bad.sum())


def base(p, v, known, L, mm): f = p.soft(mm, L); return f(v * known[:, None]) / np.maximum(f(known.astype(float)), 1e-3)[:, None]


def flat(k, o):
    """a crumpled place of the surface becomes smooth, together with what it hangs on"""
    f = k.f; view = View(k, o['view']); V = k.V[view.up]; near = np.nonzero(np.linalg.norm(V - view.at, axis=1) < np.abs(np.array(o['flat'])).max() * 1.5 + 60)[0]; d = np.full(len(V), -9.0); d[near] = inside(o['flat'], view.flat(V[near])); deep = (V - view.at) @ view.out; free = (d > 0) & (deep > o.get('deep', [-15, 15])[0]) & (deep < o.get('deep', [-15, 15])[1])
    if 'piece' in o:
        x, y = o['piece']; t = k.ray[view.up].cast((view.at + x * view.r + y * view.u + view.out * 400)[None], -view.out[None])[0][0]; mine = k.isle == k.isle[k.T[t, 0]]; free &= np.bincount(f.at[mine], minlength=len(V)) == np.bincount(f.at, minlength=len(V))
    e = np.unique(np.sort(np.concatenate([f.F[:, [0, 1]], f.F[:, [1, 2]], f.F[:, [2, 0]]]), 1), axis=0); n = len(V); A = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); L = (diags(np.asarray(A.sum(1)).ravel()) - A).tocsr(); L2 = (L @ L).tocsr() if o.get('round') else L; i, r = np.nonzero(free)[0], np.nonzero(~free)[0]; lu = splu(L2[i][:, i].tocsc()); old = f.V.copy()
    # smooth in the pose the repair looks at; back to the file by the shares, which become even as well
    W = f.W.copy(); W[i] = np.clip(splu(L[i][:, i].tocsc()).solve(-(L[i][:, r] @ W[r])), 0, None); W[i] /= W[i].sum(1, keepdims=True); f.V[i] = lu.solve(-(L2[i][:, r] @ f.V[r]))
    if 'fade' in o: s = np.clip(d[i] / o['fade'], 0, 1)[:, None]; s = s * s * (3 - 2 * s); f.V[i] = old[i] + (f.V[i] - old[i]) * s; W[i] = f.W[i] + (W[i] - f.W[i]) * s
    f.W = W; f.trunk = 1 - W[:, f.head] - W[:, f.neck]; k.moved = getattr(k, 'moved', np.zeros(n, bool)) | free; k.load(); return len(i), np.linalg.norm(f.V - old, axis=1).max() * 1000


def rims(k, everywhere=True):
    """Texels just outside of an island show in its triangles as well, and thin triangles own no texel at all. Where such a texel carries the colour of another island, a light or dark dot
    or line stands on the seam. It takes the colour of its own island."""
    was = None if everywhere is True else {q: (v.copy(), k.done[q].copy(), distance_transform_edt(~k.done[q]) < 4) for q, v in k.im.items()}
    n = SIZE; S = 4; best = np.full((n, n), 9.0, np.float32); want = np.full((n, n), -1); F = k.isle[k.T[:, 0]]; order = np.argsort(F, kind='stable'); cuts = np.searchsorted(F[order], np.unique(F)); own = np.full((n, n), -1); own[k.y, k.x] = F[k.t]; lost, told = 0, []; tree = cKDTree(k.mix(k.V[False]))
    for a, b in zip(cuts, np.r_[cuts[1:], len(F)]):
        q = k.U[k.T[order[a:b]]] * n; i = F[order[a]]; lo = np.maximum(np.floor(q.min((0, 1))).astype(int) - 6, 0); hi = np.minimum(np.ceil(q.max((0, 1))).astype(int) + 6, n); w, h = hi - lo; m = np.zeros((h * S, w * S), np.uint8); z = np.round((q - lo) * S - 0.5).astype(np.int32)
        for t in z: cv2.fillConvexPoly(m, t, 1); cv2.polylines(m, [t], True, 1)
        d = distance_transform_edt(m == 0).reshape(h, S, w, S)[:, S // 2, :, S // 2] / S; box = np.s_[lo[1]:hi[1], lo[0]:hi[0]]; mine = own[box] == i
        k_ = (d <= RIM) & (d < best[box]) & (own[box] < 0); best[box][k_] = d[k_]
        if mine.any(): iy, ix = distance_transform_edt(~mine, return_indices=True)[1]; want[box][k_] = ((iy + lo[1]) * n + ix + lo[0])[k_]
        else: lost += 1; j = tree.query(k.V[False][k.f.F[order[a:b]]].mean((0, 1)))[1]; want[box][k_] = k.y[j] * n + k.x[j]  # so thin that no texel lies in it: what lies next to it on the body
    # the outermost texels of an island that have been painted with what lies next to them in the picture: their colour is neither that further in nor that across the seam on the body
    depth = distance_transform_edt(own >= 0); i = np.nonzero(depth[k.y, k.x] < 1.6)[0]; P = k.mix(k.V[False]); isle = own[k.y, k.x]; d, j = tree.query(P[i], 40, distance_upper_bound=3.0, workers=-1); ok = np.isfinite(d); j = np.where(ok, j, 0)
    near = lambda m: np.where(m.any(1), j[np.arange(len(i)), m.argmax(1)], -1); inner = near(ok & (depth[k.y[j], k.x[j]] >= 1.9) & (isle[j] == isle[i][:, None])); across = near(ok & (isle[j] != isle[i][:, None]) & (depth[k.y[j], k.x[j]] >= 1.4))
    for q, v in k.im.items():
        c = v[k.y, k.x]; far = lambda a, b: np.where((a >= 0) & (b >= 0), np.abs(c[a] - c[b]).max(1), np.nan); a, b, both = far(i, inner), far(i, across), far(inner, across); m = (a > 40) & (b > 40) & (both < 0.6 * np.minimum(a, b)); m[np.isnan(both)] = False; v[k.y[i[m]], k.x[i[m]]] = c[inner[m]]; k.done[q][k.y[i[m]], k.x[i[m]]] = True; told.append(f'{q} {m.sum()} stained')
    y, x = np.nonzero(want >= 0); sy, sx = np.divmod(want[y, x], n)
    if was and everywhere is not False:
        P = k.mix(k.V[False]); done = np.any(list(k0 for _, k0, _ in was.values()), 0)[k.y, k.x]; close = cKDTree(P[done]).query(P, distance_upper_bound=everywhere, workers=-1)[0] < np.inf; round_ = np.zeros((n, n), bool); round_[k.y, k.x] = close; round_[y, x] = close[k.no[sy, sx]]
        was = {q: (v, d, by | round_) for q, (v, d, by) in was.items()}
    for q, v in k.im.items(): off = np.abs(v[y, x] - v[sy, sx]).max(1) > 12; v[y[off], x[off]] = v[sy[off], sx[off]]; k.done[q][y[off], x[off]] = True; told.append(f'{q} {off.sum()}')
    if was: [(k.im[q].__setitem__(~by, v[~by]), k.done[q].__setitem__(~by, d[~by])) for q, (v, d, by) in was.items()]; told = ['only near the painted places']
    return f'{len(y)} texels around the islands, of another colour: {", ".join(told)}' + (f', {lost} islands without a texel' if lost else '')


def store(k, src, out):
    told = []; g = k.g; os.makedirs(f'{out}/textures', exist_ok=True); os.makedirs(f'{out}/characters', exist_ok=True)
    for q, raw in k.raw.items():
        p, on = k.im[q], k.done[q]
        if len(raw) != SIZE: p = cv2.resize(p, raw.shape[1::-1], interpolation=cv2.INTER_AREA); on = cv2.resize(on.astype(np.float32), raw.shape[1::-1], interpolation=cv2.INTER_AREA) > 0
        if not on.any(): continue
        path = f'{out}/textures/sculpt_{k.who}_{q}.webp'; most = os.path.getsize(f'{src}/textures/sculpt_{k.who}_{q}.webp') * k.more; told.append(f'{q} quality {save(np.where(on[..., None], p, raw), path, most)}, {on.sum()} texels')
    if hasattr(k, 'moved'):
        f = k.f; f.store(); m = k.moved; N = k.N[False][f.at]; at = 0; touch = np.zeros(len(m), bool); touch[f.F[m[f.F].any(1)]] = True
        for p, n in zip(f.parts, f.n):
            a = p['attributes']; i = np.nonzero(m[f.at[at:at + n]])[0]; j = np.nonzero(touch[f.at[at:at + n]])[0]; P, M = g.read(a['POSITION']).copy(), g.read(a['NORMAL']).copy(); P[i, :3] = f.V[f.at[at + i]]; M[j, :3] = np.round(N[at + j] * 127); at += n; g.put(a['POSITION'], P); g.put(a['NORMAL'], M)
        g.save(f'{out}/characters/{k.who}.glb'); told.append(f'{m.sum()} corners moved')
    return '; '.join(told) or 'nothing to do'


def show(who, path, view, src, name=None, w=1000):
    """the view with a grid of 10 mm, coloured as in the pictures and with their relief"""
    k = Skin(who, src)
    if name: [step(k, o) for o in REPAIRS.get(who, []) if name == 'all' or o['name'] == name]
    v = View(k, view); t, b = v.pixels(w); hit = t >= 0; U = (k.U[k.T[np.maximum(t, 0)]] * b[..., None]).sum(1); c = bilinear(k.im['c'], U); N = normalize((k.N[v.up][k.f.F[np.maximum(t, 0)]] * b[..., None]).sum(1)); light = 0.45 + 0.6 * np.clip(N @ normalize(v.out + v.u * 0.6 - v.r * 0.4), 0, 1); r = bilinear(k.im['n'], U)[:, 2] / 255
    p = np.where(hit[:, None], c * (light * (0.4 + 0.6 * r))[:, None], 128).reshape(w, w, 3).clip(0, 255).astype(np.uint8).copy(); s = w / v.mm; h = int(v.mm / 20)
    for i in range(-h, h + 1): z = int(w / 2 + i * 10 * s); a = (255, 255, 0) if i % 5 == 0 else (90, 90, 90); [cv2.line(p, (z, y), (z, y + 5), a) for y in range(0, w, int(10 * s))]; cv2.putText(p, str(i * 10), (z + 2, 10), 0, 0.33, (255, 255, 0)); cv2.putText(p, str(i * 10), (0, w - z - 2), 0, 0.33, (255, 255, 0))
    for o in REPAIRS.get(who, []):
        if o.get('view') == view and name != 'all': [cv2.polylines(p, [np.int32([(w / 2 + x * s, w / 2 - y * s) for x, y in (o[q] if q != 'line' else smooth(o[q]))])], q != 'line', col) for q, col in (('area', (0, 255, 0)), ('line', (255, 0, 0)), ('flat', (0, 200, 255))) if q in o]
    Image.fromarray(p).save(path)


def step(k, o):
    if 'flat' in o: n, mm = flat(k, o); return f'{n} corners, by up to {mm:.1f} mm'
    return f'{repair(k, o)} texels'


REPAIRS = json.load(open(os.path.join(HERE, 'mend.json'))) if os.path.exists(os.path.join(HERE, 'mend.json')) else {}
if __name__ == '__main__':
    if sys.argv[1] == 'show': show(sys.argv[2], sys.argv[3], json.loads(sys.argv[4]), sys.argv[5] if len(sys.argv) > 5 else ASSETS, sys.argv[6] if len(sys.argv) > 6 else None); sys.exit()
    src = sys.argv[2] if len(sys.argv) > 2 else ASSETS; out = sys.argv[3] if len(sys.argv) > 3 else src
    for who in which(sys.argv[1], f'{src}/characters') if sys.argv[1] != 'all' else list(REPAIRS):
        t = time.time(); k = Skin(who, src); k.more = GROW; print(who); [print(f'  {o["name"]}: {step(k, o)}', flush=True) for o in REPAIRS[who]]; print('  rims:', rims(k, next((o['rims'] for o in REPAIRS[who] if 'rims' in o), True))); print('  ', store(k, src, out), f'{time.time() - t:.0f} s', flush=True)
