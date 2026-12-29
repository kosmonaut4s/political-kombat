"""Step 15i: single spots that no rule of the steps before finds, each named by hand in touchup.json: stains and torn edges around the knot of a tie, a spot of light on a belt, what is left
of a crack. The figure stands upright and is seen from a direction of your choice, without perspective. There the borders are drawn as lines, in millimetres from the joint of the neck,
and what lies inside is drawn anew from clean cloth or skin around it. Only what is seen from there changes.

Usage: touchup.py <id,id,...|all> [folder with models and pictures] [folder for the results]      (the figures of the game without them; step 16 afterwards, if the mesh changed)
       touchup.py show <id> <yaw> <pitch> <left> <right> <below> <above> <mm per pixel> <picture.png> [folder]      the view with its scale, to read the lines off
Only once for every figure: what it has written is no starting point for it.

In touchup.json a figure has a list of steps, done in this order. `from` is the direction the camera looks from, yaw (0 is in front, 90 at the left hand of the figure) and pitch.
  even    outline: triangles inside with texels longer than `long` mm get a place of their own in the picture, with even texels
  smooth  outline: folds of the mesh inside are ironed out, `times` times
  paint   list of [what, outline, options]; what: skin, shirt, coat, tie: from here on that is seen; fill: the same as around it. What comes later lies on top and throws a little shadow on
          what is below. Options: known: outline of clean cloth or skin to take the colour from, else everything of that kind around it; mirror: ['right', x], ['left', x] or
          ['above', y]: beyond this line a tie takes its pattern from the other side of it; shade: how dark the shadow of the edge is; soft: millimetres over which the edge passes
"""
import json, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import cv2
import numpy as np
from numba import njit
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.sparse import coo_matrix, diags, identity
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from skimage.color import rgb2lab
from chin import Face
from collar import save
from cracks import taken
from glb import Glb, bind, which
from lib import bilinear, cover, normalize, raster
from neckline import GAP, SIZES, Skin, cut, frames, lay_out

ASSETS = os.path.join(HERE, '../../../public/assets'); MARKS = os.path.join(HERE, 'touchup.json')
FINE = 0.25   # millimetres of a pixel of the view
DEEP = 4      # a place counts as seen if it is no more than so many millimetres behind what is seen there: the inside of a small fold belongs to it
ROUND = 30    # so many millimetres around the outlines are looked at for clean cloth
SHADE = {'skin': 0, 'fill': 0, 'shirt': 0.24, 'coat': 0.30, 'tie': 0.18}
KIND = {'coat': (255, 0), 'tie': (0, 255)}  # red and blue of the mask


@njit(cache=True)
def draw(px, py, z, F, h, w):
    """which triangle is seen in a view without perspective, where in it, and how near"""
    near, tri, b = np.full((h, w), -1e9), np.full((h, w), -1, np.int64), np.zeros((h, w, 3))
    for t in range(len(F)):
        i, j, k = F[t]; ax, ay, bx, by, cx, cy = px[i], py[i], px[j], py[j], px[k], py[k]; det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(det) < 1e-12: continue
        for y in range(max(0, int(np.ceil(min(ay, by, cy) - .5))), min(h - 1, int(np.floor(max(ay, by, cy) - .5))) + 1):
            for x in range(max(0, int(np.ceil(min(ax, bx, cx) - .5))), min(w - 1, int(np.floor(max(ax, bx, cx) - .5))) + 1):
                u = ((x + .5 - ax) * (cy - ay) - (cx - ax) * (y + .5 - ay)) / det; v = ((bx - ax) * (y + .5 - ay) - (x + .5 - ax) * (by - ay)) / det
                if u < -1e-6 or v < -1e-6 or u + v > 1 + 1e-6: continue
                q = z[i] * (1 - u - v) + z[j] * u + z[k] * v
                if q > near[y, x]: near[y, x] = q; tri[y, x] = t; b[y, x, 0] = 1 - u - v; b[y, x, 1] = u; b[y, x, 2] = v
    return tri, b, near


def axes(yaw, pitch):
    """to the right on the picture, up, and towards the camera"""
    y, p = np.radians([yaw, pitch]); d = np.array([np.sin(y) * np.cos(p), np.sin(p), np.cos(y) * np.cos(p)]); r = np.array([np.cos(y), 0, -np.sin(y)]); return r, np.cross(d, r), d


class Figure:
    def __init__(s, who, src):
        s.who, s.src = who, src; s.g = Glb(f'{src}/characters/{who}.glb'); s.f = Face(s.g); s.raw = {q: np.asarray(Image.open(f'{src}/textures/sculpt_{who}_{q}.webp').convert('RGB')) for q in 'cnm'}; s.size = n = len(s.raw['c'])
        s.im = {q: (v if len(v) == n else cv2.resize(v, (n, n), interpolation=cv2.INTER_LINEAR)).astype(np.float32) for q, v in s.raw.items()}; s.k = Skin(who, s.f); s.dirty = np.zeros((n, n), bool)
        s.base = len(s.k.U); s.moved = np.zeros(len(s.k.Q), bool); s.before = s.flat(s.k.Q); s.extra = np.zeros(0, int); s.place = np.zeros((0, 2))
        s.other = np.zeros((n, n), bool)  # glasses and hair of their own have their place in the same picture
        for p in (p for m in s.g.js['meshes'] for p in m['primitives'] if p not in s.f.parts and 'TEXCOORD_0' in p['attributes']): s.other |= cover(s.g.read(p['attributes']['TEXCOORD_0'])[:, :2].astype(float) / 65535, s.g.read(p['indices']).reshape(-1, 3).astype(int), n, n) > 0

    def flat(s, P):
        """the normal of every corner by the triangles around it"""
        F = s.f.F; m = np.zeros((len(P), 3)); c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); [np.add.at(m, F[:, i], c) for i in range(3)]; return normalize(m)

    def look(s, way, box, res=FINE):
        """what is seen: triangle, place in it, nearness; and how a place on the body comes into the view"""
        r, u, d = axes(*way); V = s.k.V[s.k.at] - s.k.o; x0, x1, y0, y1 = box; w, h = int(round((x1 - x0) / res)), int(round((y1 - y0) / res)); return draw((V @ r - x0) / res, (y1 - V @ u) / res, V @ d, s.k.T, h, w)

    def even(s, way, line, long=1.6):
        """a place of its own in the picture for the triangles inside the outline"""
        line = np.array(line, float); lo, hi = line.min(0) - 5, line.max(0) + 5; box = lo[0], hi[0], lo[1], hi[1]; tri, _, _ = s.look(way, box); k = s.k; m = inside(line, box, tri.shape) > 0; n = np.bincount(tri[m & (tri >= 0)], minlength=len(k.T)); size = s.size
        before = k.length(size); pick = np.nonzero((n > 0) & (n > 0.5 * np.bincount(tri[tri >= 0], minlength=len(k.T))) & (before > long))[0]
        rest = np.ones(len(k.T), bool); rest[pick] = False; full = cv2.dilate(((cover(k.U, k.T[rest], size, size) > 0) | s.other).astype(np.uint8), np.ones((2 * GAP + 1,) * 2, np.uint8)); full[:GAP] = full[-GAP:] = 1; full[:, :GAP] = full[:, -GAP:] = 1
        I, spot, flat, isle = lay_out(k, pick, (pick >= k.body).astype(int))
        for scale in SIZES:
            uv = cut(k, pick, full, flat, isle, scale, size)
            if uv is not None: break
        else: raise SystemExit(f'{s.who}: no room in the picture')
        old = k.U.copy(), k.T.copy(); base = len(k.U); extra = np.zeros(len(spot), int); extra[I.ravel()] = k.T[pick].ravel(); uv = np.round(uv * 65535) / 65535; k.U = np.concatenate([k.U, uv]); k.at = np.concatenate([k.at, spot]); k.T = k.T.copy(); k.T[pick] = I + base
        root = np.concatenate([np.arange(s.base), s.extra]); s.extra = np.concatenate([s.extra, root[extra]]); s.place = np.concatenate([s.place, uv])
        # every texel of the new islands shows what was there before; the relief turns with them
        idx, b = raster(k.U, k.T[pick], size, size); y, x = np.nonzero(idx >= 0); b = b[y, x].astype(float); b = np.concatenate([1 - b.sum(1, keepdims=True), b], 1); t = pick[idx[y, x]]; from_ = (old[0][old[1][t]] * b[..., None]).sum(1); N = normalize((k.N['file'][k.at[k.T[t]]] * b[..., None]).sum(1)); Q = k.Q[k.at]
        A, B = frames(Q[:base], old[0], old[1], N, t); r = bilinear(s.im['n'], from_) / 127.5 - 1; lean = A * r[:, :1] + B * r[:, 1:2]; A, B = frames(Q, k.U, k.T, N, t); z = np.stack([(lean * A).sum(1), (lean * B).sum(1), np.maximum(r[:, 2], 0.2)], 1)
        for q in 'cm': s.im[q][y, x] = bilinear(s.im[q].copy(), from_)
        s.im['n'][y, x] = (normalize(z) + 1) * 127.5; s.dirty[y, x] = True; return f'{len(pick)} triangles in {isle.max() + 1} islands with {scale} mm per texel instead of up to {before[pick].max():.1f}'

    def smooth(s, way, line, times=10, hold=()):
        """irons out the folds of the mesh inside the outline: upright, every corner goes towards the middle of its neighbours"""
        k = s.k; line = np.array(line, float); lo, hi = line.min(0) - 5, line.max(0) + 5; box = lo[0], hi[0], lo[1], hi[1]; tri, _, near = s.look(way, box); r, u, d = axes(*way); V = k.V.copy(); p = V - k.o; x, y = (p @ r - box[0]) / FINE, (box[3] - p @ u) / FINE; i, j = np.clip(np.int64(y), 0, tri.shape[0] - 1), np.clip(np.int64(x), 0, tri.shape[1] - 1)
        far = inside(line, box, tri.shape); on = (x >= 0) & (y >= 0) & (x < tri.shape[1]) & (y < tri.shape[0]); mean = cv2.dilate(near.astype(np.float32), np.ones((9, 9), np.uint8)); w = np.where(on & (p @ d > near[i, j] - 6), np.clip(far[i, j] / 4, 0, 1), 0)
        for z in hold: w = np.where(on, w * np.clip(-inside(np.array(z, float), box, tri.shape)[i, j] / 2, 0, 1), w)
        F = s.f.F; e = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0); n = len(V); A = coo_matrix((np.ones(len(e)), e.T), shape=(n, n)); A = (A + A.T).tocsr(); deg = np.asarray(A.sum(1)).ravel()
        for t in range(2 * times): m = A @ V / np.maximum(deg, 1)[:, None] - V; V = V + w[:, None] * (0.5 if t % 2 == 0 else -0.52) * m  # out and back again: irons without shrinking
        s.move(V); return f'{int((w > 0).sum())} corners moved by up to {np.linalg.norm(V - p - k.o, axis=1).max():.1f} mm'

    def move(s, V):
        """other places for corners, given upright"""
        k, f = s.k, s.f; from_ = V - k.V; on = np.abs(from_).max(1) > 1e-6
        from scipy.spatial.transform import Rotation
        from collar import LOOK
        n, h = (Rotation.from_rotvec(np.radians(np.array(x, float))).as_matrix() for x in LOOK.get(s.who, ((0, 0, 0),) * 2)); M = f.trunk[:, None, None] * np.eye(3) + f.W[:, f.neck, None, None] * n + f.W[:, f.head, None, None] * h
        k.Q[on] += np.linalg.solve(M[on], from_[on][..., None])[..., 0]; k.V = V; s.moved |= on
        for q, P in (('file', k.Q), ('up', k.V)): k.N[q] = s.flat(P)

    def texels(s, way, box):
        """the texels that are seen, where they lie in the view, and which of them lie next to each other on the body"""
        k, n = s.k, s.size; tri, _, near = s.look(way, box); some = np.unique(tri[tri >= 0]); idx, b = raster(k.U, k.T[some], n, n); y, x = np.nonzero(idx >= 0); b = b[y, x].astype(float); b = np.concatenate([1 - b.sum(1, keepdims=True), b], 1); t = some[idx[y, x]]; a = k.at[k.T[t]]; mix = lambda v: (v[a] * b[..., None]).sum(1)
        P = mix(k.V) - k.o; r, u, d = axes(*way); at = np.stack([(P @ r - box[0]) / FINE - .5, (box[3] - P @ u) / FINE - .5], 1); h, w = tri.shape; i, j = np.round(at[:, 1]).astype(int), np.round(at[:, 0]).astype(int); ok = (i >= 0) & (j >= 0) & (i < h) & (j < w)
        deep = cv2.erode(np.where(near < -1e8, 1e9, near).astype(np.float32), np.ones((3, 3), np.uint8)); ok &= P @ d > deep[np.clip(i, 0, h - 1), np.clip(j, 0, w - 1)] - DEEP; o = {}
        for q, v in dict(y=y, x=x, t=t, P=P, at=at, n0=normalize(mix(k.N['file'])), N=normalize(mix(k.N['up']))).items(): o[q] = v[ok]
        y, x, P = o['y'], o['x'], o['P']; no = np.full((n, n), -1); no[y, x] = np.arange(len(y)); e = np.concatenate([np.stack([no[:, :-1].ravel(), no[:, 1:].ravel()], 1), np.stack([no[:-1].ravel(), no[1:].ravel()], 1)]); e = e[(e >= 0).all(1)]; e = e[np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) < 6]
        rim = np.nonzero(np.bincount(e.ravel(), minlength=len(P)) < 4)[0]; dist, i = cKDTree(P[rim]).query(P[rim], 7, distance_upper_bound=1.8, workers=-1); ok = np.isfinite(dist); r = np.repeat(rim, 7).reshape(-1, 7); q = np.stack([r[ok], rim[i[ok]]], 1); q = q[q[:, 0] < q[:, 1]]
        # islands with texels so long that nothing lies near enough are tied to what is nearest, or nothing would tell them their colour
        e = np.concatenate([e, q]); _, l = connected_components(coo_matrix((np.ones(len(e)), e.T), shape=(len(P),) * 2), directed=False); size = np.bincount(l)
        for c in np.argsort(-size)[1:]:
            i, j = np.nonzero(l == c)[0], np.nonzero(l != c)[0]
            if len(i) < 3: continue
            dist, k_ = cKDTree(P[j]).query(P[i], distance_upper_bound=9, workers=-1); ok = np.nonzero(np.isfinite(dist))[0]; ok = ok[np.argsort(dist[ok])][:max(6, len(i) // 6)]; e = np.concatenate([e, np.stack([i[ok], j[k_[ok]]], 1)])
        o['e'] = np.unique(e, axis=0); return o

    def paint(s, way, marks):
        k = s.k; marks = [(m[0], np.array(m[1], float), m[2] if len(m) > 2 else {}) for m in marks]; pts = np.concatenate([m[1] for m in marks] + [np.array(m[2]['known'], float) for m in marks if 'known' in m[2]]); lo, hi = pts.min(0) - ROUND, pts.max(0) + ROUND; box = lo[0], hi[0], lo[1], hi[1]
        o = s.texels(way, box); y, x, e, at = o['y'], o['x'], o['e'], o['at']; n = len(y); shape = int(round((hi[1] - lo[1]) / FINE)), int(round((hi[0] - lo[0]) / FINE)); pick = lambda v: sample(v, at)
        c, m = s.im['c'][y, x].astype(float), s.im['m'][y, x].astype(float); A, B = frames(k.Q[k.at], k.U, k.T, o['n0'], o['t']); r = s.im['n'][y, x] / 127.5 - 1; lean = A * r[:, :1] + B * r[:, 1:2]
        lab = rgb2lab(c[None] / 255)[0]; L, a, b_ = lab.T; coat, tie = m[:, 0] / 255, m[:, 2] / 255; far = np.linalg.norm(o['P'][e[:, 0]] - o['P'][e[:, 1]], axis=1); long = np.zeros(n); np.maximum.at(long, e[:, 0], np.minimum(far, 3)); np.maximum.at(long, e[:, 1], np.minimum(far, 3))
        looks = {'skin': (a > 5) & (b_ > 6) & (coat < 0.2) & (tie < 0.2), 'shirt': (L > 62) & (np.hypot(a, b_) < 9) & (coat < 0.5) & (tie < 0.2), 'coat': coat > 0.9, 'tie': tie > 0.7, 'fill': np.ones(n, bool)}
        d = [pick(inside(l, box, shape)) for _, l, _ in marks]; free = np.max(d, 0) < -np.maximum(0.8, long); alpha = [np.clip(0.5 + q / np.maximum(z.get('soft', 0.6), 1.2 * long), 0, 1) for q, (_, _, z) in zip(d, marks)]
        w = 1 / np.maximum(far, 0.25) ** 2; M = coo_matrix((np.concatenate([-w, -w]), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); M = (diags(-np.asarray(M.sum(1)).ravel()) + M).tocsr()
        near = splu((identity(n) + 3.0 ** 2 * M).tocsc()); soft = splu((identity(n) + 1.5 ** 2 * M).tocsc()); mild = lambda v, g: soft.solve(v * g[:, None]) / np.maximum(soft.solve(g.astype(float)), 1e-3)[:, None]
        new = {'c': c.copy(), 'n': lean.copy(), 'm': m.copy()}; total = np.zeros(n); slope = lambda v: grow(o, v)
        for (what, line, z), q, al in zip(marks, d, alpha):
            known = looks[what] & (pick(inside(np.array(z['known'], float), box, shape)) > 0 if 'known' in z else free); area = al > 0.001
            if not area.any() or not known.any(): raise SystemExit(f'{s.who}: nothing to paint or nothing known for {what} {line[0]}')
            shade, cast, rim = z.get('shade', SHADE[what]), np.zeros(n), 0
            # no shadow and no rim where the outline runs through cloth of the same kind
            if shade: beside = (q < -0.3) & (q > -3); g = near.solve(np.stack([beside & looks[what], beside], 1).astype(float)); shade = shade * (1 - np.clip(1.6 * g[:, 0] / np.maximum(g[:, 1], 1e-4) - 0.3, 0, 1)); cast = shade * np.exp(-np.maximum(-q, 0) / 1.4); new['c'] *= (1 - cast * (q < 1))[:, None]; rim = shade / SHADE[what]
            for p, v in (('c', c), ('n', lean), ('m', m)):
                usual = np.zeros(3) if p == 'n' else np.median(v[known], 0); base = mild(v, known); f = go_on(o, w, base, known, np.max(d, 0) > -4, usual, 3e-3 if p == 'n' else 2e-4)
                if p == 'c':
                    f = f + grain(c - base, known, at, box, shape, None) * area[:, None]
                    if 'mirror' in z: f = np.where(area[:, None], grain(c, known, at, box, shape, z['mirror']), f)
                    if 'fill' != what and SHADE[what]: f = f * (1 - 0.10 * rim * np.exp(-np.maximum(q, 0) / 0.9))[:, None]
                if p == 'n' and SHADE[what]: f = f - slope(q) * (0.55 * rim * np.exp(-np.maximum(q, 0) / 0.9))[:, None]
                if p == 'm' and what in KIND: f[:, 0], f[:, 2] = KIND[what]
                new[p] += (f - new[p]) * al[:, None]
            total = np.maximum(total, al); total = np.maximum(total, cast > 0.01)
            for other in looks: looks[other] = looks[other] & (al < 0.3) | ((al > 0.7) if other in (what, 'fill') else False)
        on = total > 0; y, x = y[on], x[on]; A, B, z = A[on], B[on], new['n'][on]; aa, ab, bb = (A * A).sum(1), (A * B).sum(1), (B * B).sum(1); za, zb = (z * A).sum(1), (z * B).sum(1); det = np.maximum(aa * bb - ab * ab, 1e-6); u, v = (za * bb - zb * ab) / det, (zb * aa - za * ab) / det; g = np.minimum(1, 0.8 / np.maximum(np.hypot(u, v), 1e-9)); nz = np.sqrt(np.maximum(1 - (u * g) ** 2 - (v * g) ** 2, 0.04))
        s.im['n'][y, x] = (np.stack([u * g, v * g, nz], 1) + 1) * 127.5; s.im['c'][y, x], s.im['m'][y, x] = new['c'][on], new['m'][on]; s.dirty[y, x] = True; return f'{int((total > 0.5).sum())} texels drawn anew'

    def gutters(s):
        """what no triangle uses shines in from the side: there the colour of the border goes on. Says where anything has changed"""
        n = s.size; used = (cover(s.k.U, s.k.T, n, n) > 0) | s.other; dist, (iy, ix) = distance_transform_edt(~used, return_indices=True); m = ~used & (dist < 14) & s.dirty[iy, ix]
        for p in s.im.values(): p[m] = p[iy[m], ix[m]]
        return s.dirty | m

    def store(s, out):
        k, f, g, n = s.k, s.f, s.g, s.size; os.makedirs(f'{out}/textures', exist_ok=True); os.makedirs(f'{out}/characters', exist_ok=True); told = []
        fill = s.gutters()
        for q, v in s.raw.items():
            p = s.im[q]
            if len(v) != n: p = cv2.resize(p, v.shape[1::-1], interpolation=cv2.INTER_AREA); w = cv2.resize(fill.astype(np.float32), v.shape[1::-1], interpolation=cv2.INTER_AREA)[..., None]; p = np.where(w > 0, p, v)
            path = f'{out}/textures/sculpt_{s.who}_{q}.webp'; most = os.path.getsize(f'{s.src}/textures/sculpt_{s.who}_{q}.webp'); told.append(f'{q} {save(p, path, most * 1.02)}')
        for p, lo, n0, tris in zip(f.parts, (0, f.n[0]), f.n, (k.T[:k.body], k.T[k.body:])):
            at = p['attributes']; own = k.at[lo:lo + n0]; mv = s.moved[own]
            if s.moved.any():
                near = np.zeros(len(k.Q), bool); near[f.F[s.moved[f.F].any(1)]] = True; near = near[own]; P = g.read(at['POSITION']).copy(); P[mv, :3] = k.Q[own[mv]] / 1000; g.put(at['POSITION'], P); N = g.read(at['NORMAL']).copy()
                # where collar and lapel share corners the normal in the file is not the mean of the triangles: it turns as far as they do, or the lapel beside a mended collar shines
                N[near, :3] = np.round(turned(normalize(N[near, :3].astype(float)), s.before[own[near]], k.N['file'][own[near]]) * 127); g.put(at['NORMAL'], N)
            mine = np.nonzero((s.extra >= lo) & (s.extra < lo + n0))[0]
            if not len(mine): continue
            src_ = s.extra[mine] - lo; sway = g.sway(at, n0)
            for q, i in at.items():
                if q not in ('TEXCOORD_0', '_SWAY'): z = g.read(i); g.put(i, np.concatenate([z, z[src_]]))
            g.put(at['TEXCOORD_0'], np.concatenate([g.read(at['TEXCOORD_0']), np.round(s.place[mine] * 65535).astype('<u2')]))
            if sway is not None: g.put_sway(at, np.concatenate([sway, sway[src_]]))
            for i in {i for x in p.get('targets', []) for i in x.values()}: g.lengthen(i, src_)
            new_at = np.full(len(s.extra), -1); new_at[mine] = np.arange(len(mine)) + n0; T = tris.copy(); fresh = T >= s.base; T[~fresh] -= lo; T[fresh] = new_at[T[fresh] - s.base]; assert T.min() >= 0; g.put(p['indices'], T.reshape(-1, 1).astype(g.read(p['indices']).dtype))
        if s.moved.any() or len(s.extra): g.save(f'{out}/characters/{s.who}.glb')
        return 'quality ' + ', '.join(told)


def turned(n, a, b):
    """n after the smallest turn that takes a to b"""
    v, c = np.cross(a, b), (a * b).sum(1, keepdims=True); return normalize(n * c + np.cross(v, n) + v * (v * n).sum(1, keepdims=True) / np.maximum(1 + c, 1e-3))


def sample(v, at):
    """a picture of the view at places given in pixels"""
    h, w = v.shape[:2]; q = np.stack([np.clip(at[:, 0], 0, w - 1.01) + .5, np.clip(at[:, 1], 0, h - 1.01) + .5], 1) / (w, h); r = bilinear(v.reshape(h, w, -1), q); return r[:, 0] if v.ndim == 2 else r


def inside(line, box, shape):
    """millimetres that every pixel of the view lies inside of an outline, negative outside of it"""
    p = np.stack([(line[:, 0] - box[0]) / FINE, (box[3] - line[:, 1]) / FINE], 1); m = np.zeros(shape, np.uint8); cv2.fillPoly(m, [np.int32(np.round((p - .5) * 16))], 1, cv2.LINE_8, 4); return (distance_transform_edt(m) - distance_transform_edt(1 - m)) * FINE


def go_on(o, w, v, known, area, usual, eps):
    """what is known goes on evenly over an area; far from everything known it becomes what is usual"""
    area = area & ~known; on = area | known; e = o['e']; g = on[e].all(1) & area[e].any(1); (i, j), w, n = e[g].T, w[g], len(v); M = coo_matrix((np.r_[-w, -w, w, w], (np.r_[i, j, i, j], np.r_[j, i, i, j])), shape=(n, n)).tocsr()
    k, r = np.nonzero(area)[0], np.nonzero(known)[0]; out = v.copy(); out[k] = splu((M[k][:, k] + eps * identity(len(k))).tocsc()).solve(-(M[k][:, r] @ v[r]) + eps * usual[None]); return out


def grow(o, v):
    """direction on the body in which a value grows"""
    i, j = o['e'].T; d = o['P'][j] - o['P'][i]; g = np.zeros((len(v), 3)); w = ((v[j] - v[i]) / np.maximum((d * d).sum(1), 0.06))[:, None] * d; np.add.at(g, i, w); np.add.at(g, j, w); return normalize(g)


def grain(fine, known, at, box, shape, mirror):
    """the weave of the clean cloth, mirrored at its edge into the area; with `mirror` the whole pattern from the other side of a line"""
    v = np.zeros(shape + (4,), np.float32); i, j = np.clip(np.round(at[:, 1]).astype(int), 0, shape[0] - 1), np.clip(np.round(at[:, 0]).astype(int), 0, shape[1] - 1)
    put = known if mirror is None else np.ones(len(at), bool); np.add.at(v, (i[put], j[put]), np.concatenate([fine[put], np.ones((put.sum(), 1))], 1)); hit = v[..., 3] > 0; v[hit] /= v[hit][:, 3:]; dist, (iy, ix) = distance_transform_edt(~hit, return_indices=True); v = np.where((dist < 8)[..., None], v[iy, ix], 0); v = cv2.GaussianBlur(v, (0, 0), 1.4) if mirror else v
    if mirror is not None:
        side, m = mirror; up = side == 'above'; line = ((box[3] - m) if up else (m - box[0])) / FINE - .5; q = at.copy(); a = q[:, int(up)]; over = a > line if side == 'right' else a < line; q[:, int(up)] = np.where(over, 2 * line - a, a)
    else: _, (iy, ix) = distance_transform_edt(~hit, return_indices=True); q = np.stack([2 * ix[i, j] - at[:, 0], 2 * iy[i, j] - at[:, 1]], 1)
    out = sample(v, q); return out[:, :3] * (out[:, 3:] > 0.5)


def show(who, way, box, res, path, src):
    s = Figure(who, src); k = s.k; tri, b, _ = s.look(way, box, res); hit = tri >= 0; t = k.T[tri[hit]]; b = b[hit]; uv = (k.U[t] * b[..., None]).sum(1); N = normalize((k.N['up'][k.at[t]] * b[..., None]).sum(1)); c = bilinear(s.im['c'], uv) / 255; r = bilinear(s.im['n'], uv) / 127.5 - 1; A, B = frames(k.V[k.at], k.U, k.T, N, tri[hit]); N = normalize(A * r[:, :1] + B * r[:, 1:2] + N * r[:, 2:])
    rr, u, d = axes(*way); L = normalize(0.5 * d + 0.6 * u - 0.45 * rr); pic = np.full(tri.shape + (3,), 120.0); pic[hit] = (c * (0.35 + 0.75 * np.clip(N @ L, 0, 1))[:, None]) ** 0.8 * 255; im = Image.fromarray(np.clip(pic, 0, 255).astype(np.uint8)); p = ImageDraw.Draw(im); step = 10 if res < 0.4 else 50
    for a in np.arange(np.ceil(box[0] / step) * step, box[1], step): x = (a - box[0]) / res; p.text((x + 1, 1), f'{a:g}', fill='red'); p.point([(x, y) for y in range(0, im.size[1], 4)], fill='red')
    for a in np.arange(np.ceil(box[2] / step) * step, box[3], step): y = (box[3] - a) / res; p.text((1, y - 5), f'{a:g}', fill='red'); p.point([(x, y) for x in range(0, im.size[0], 4)], fill='red')
    im.save(path); print(path, im.size)


def main(who, src, out, marks):
    t0 = time.time(); s = Figure(who, src); told = []
    for step in marks[who]:
        way = step['from']
        if 'even' in step: told.append(s.even(way, step['even'], step.get('long', 1.6)))
        if 'smooth' in step: told.append(s.smooth(way, step['smooth'], step.get('times', 10), step.get('hold', ())))
        if 'paint' in step: told.append(s.paint(way, step['paint']))
    print(f'{who}: {"; ".join(told + [s.store(out)])}, {time.time() - t0:.0f} s', flush=True)


if __name__ == '__main__':
    if sys.argv[1] == 'show': show(sys.argv[2], tuple(map(float, sys.argv[3:5])), tuple(map(float, sys.argv[5:9])), float(sys.argv[9]), sys.argv[10], sys.argv[11] if len(sys.argv) > 11 else ASSETS)
    else:
        src = sys.argv[2] if len(sys.argv) > 2 else ASSETS; out = sys.argv[3] if len(sys.argv) > 3 else src; marks = json.load(open(MARKS))
        for who in marks if sys.argv[1] == 'all' else sys.argv[1].split(','): main(who, src, out, marks)
