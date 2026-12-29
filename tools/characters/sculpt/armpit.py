"""Step 15b: parts sleeve and jacket. The sculpts are one closed surface: below a raised arm the sleeve has grown together with the side of the jacket, and would pull
it along like a wing. The surface is cut along the crease from the armpit down, and both sides are closed with new cloth: the inner side of the sleeve and the
side of the jacket. Used by binding.py.

Usage, to look at it: armpit.py <id,id,...|all> <picture.jpg> [folder with the figures]   (old cloth grey, new cloth of the sleeve red, of the jacket blue)
"""
import hashlib, os, pickle, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: F401  (mathutils comes with it)
import cv2
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.sparse.linalg import splu
from scipy.spatial import Delaunay
import clay
from figure import Figure
from girdle import D, axis, new_bones
from glb import which
from lib import WORK, Ray, normalize, vertex_normals
from relax import Relaxed, relax, smooth
from sleeves import Cloth

cm = 0.01; PHI = np.arange(0, 360, 3.0) * D
TOP = 0.085  # so far below the shoulder joint sleeve and jacket part, for somebody of 1.75 m; with 12 cm the cloth between them was a wing under every raised arm
GRID = 0.0125  # how far the points of the new cloth lie apart


def loops(P, F, a, u, h):
    """the closed lines in which a plane across the arm cuts the figure"""
    d = (P - a) @ u - h; s = d > 0; m = (s[F].sum(1) > 0) & (s[F].sum(1) < 3); nxt = {}; at = {}
    for t in F[m]:
        q = []
        for i, j in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            if s[i] != s[j]: e = (min(i, j), max(i, j)); w = d[i] / (d[i] - d[j]); at[e] = P[i] * (1 - w) + P[j] * w; q.append((e, s[i]))
        if len(q) == 2: x, y = (q[0][0], q[1][0]) if q[0][1] else (q[1][0], q[0][0]); nxt.setdefault(x, []).append(y)
    out = []; todo = set(nxt)
    while todo:
        x = next(iter(todo)); way = [x]
        while True:
            todo.discard(x); y = next((y for y in nxt.get(x, []) if y in todo or y == way[0]), None)
            if y is None or y == way[0]: break
            way.append(y); x = y
        # a line that began on a sliver beside it comes back to its second or third point: closed all the same
        i = next((way.index(q) for q in nxt.get(x, []) if q in way[1:4]), 0) if y is None else 0
        if i: way, y = way[i:], way[i]
        out.append((np.array([at[e] for e in way]), y is not None))
    return out


def shape(p, fr):
    """area, length and middle of a closed line"""
    a, u, out, fw = fr; x, y = (p - a) @ out, (p - a) @ fw; x2, y2 = np.roll(x, -1), np.roll(y, -1); c = x * y2 - x2 * y; A = c.sum() / 2; L = np.hypot(x2 - x, y2 - y).sum()
    return A, L, ((x + x2) * c).sum() / 6 / A if abs(A) > 1e-9 else 0, ((y + y2) * c).sum() / 6 / A if abs(A) > 1e-9 else 0


def centre(P, F, fr, l1, k):
    """the middle line of the sleeve below the place where it leaves the jacket, and that place"""
    ts = np.arange(0.95 * l1, 0.05 * k, -0.005 * k); got = []
    for t in ts:
        best = None
        for p, closed in loops(P, F, fr[0], fr[1], t):
            if not closed or len(p) < 12: continue
            A, L, x, y = shape(p, fr)
            if L < 0.6 * k and L > 0.2 * k and np.hypot(x, y) < 0.06 * k and (best is None or L > best[1]): best = (A, L, x, y)
        if best is None: break
        got.append((t,) + best)
    g = np.array(got)
    # above, the line goes on beside the bone as it began
    line = lambda t: np.stack([np.interp(t, g[::-1, 0], gaussian_filter1d(g[::-1, i], 2, mode='nearest')) for i in (3, 4)], -1)
    return g[-1, 0], line, g


def stiffness(P, F):
    """cotangent weights and the share of the surface that belongs to every point"""
    I = np.concatenate([F[:, [0, 1, 2]], F[:, [1, 2, 0]], F[:, [2, 0, 1]]]); n = len(P); u, w = P[I[:, 0]] - P[I[:, 2]], P[I[:, 1]] - P[I[:, 2]]; cr = np.linalg.norm(np.cross(u, w), axis=1)
    c = np.clip((u * w).sum(1) / np.maximum(cr, 1e-12) / 2, 0.03, 6); W = coo_matrix((np.r_[c, c], (np.r_[I[:, 0], I[:, 1]], np.r_[I[:, 1], I[:, 0]])), shape=(n, n)).tocsr()
    ar = np.bincount(F.ravel(), np.repeat(np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) / 6, 3), n)
    return W, np.asarray(W.sum(1)).ravel(), np.maximum(ar, 1e-10)


def diffuse(P, F, X, length):
    """values on the surface, blurred over about that distance"""
    W, D_, ar = stiffness(P, F); return splu((diags(ar) + length ** 2 / 4 * (diags(D_) - W)).tocsc()).solve(diags(ar) @ X)


def field(P, F, fr, line, k, low=9.0):
    """above nought: sleeve; below: jacket. Behind the arm the sleeve looks towards the body and the jacket towards the arm; in the crease between them the cloth does neither"""
    a, u, out, fw = fr; t = (P - a) @ u; c = line(t); x = (P - a) @ out - c[:, 0]; y = (P - a) @ fw - c[:, 1]; phi = np.abs(np.arctan2(y, x)) / D
    N = normalize(diffuse(P, F, vertex_normals(P, F), 0.014 * k))
    return t, x, y, -(N @ out) + 1.5 * (1 - smooth((phi - 82) / 26)) + 1.6 * smooth((t - low - 0.002 * k) / (0.02 * k)) * (1 - smooth((phi - 122) / 22)) * (np.hypot(x, y) < 0.085 * k)


def ring(P, F, fr, line, ts, far=0.45):
    """distance of the cloth from the middle of the sleeve all around it"""
    a, u, out, fw = fr; c = line(ts); d = np.cos(PHI)[:, None] * out + np.sin(PHI)[:, None] * fw; o = (a + u * ts[:, None] + c[:, :1] * out + c[:, 1:] * fw)[:, None] + 0 * d[None]
    dd = np.tile(d, (len(ts), 1)); p, _, _, r = Ray(P, F).cast(o.reshape(-1, 3), dd, np.full(len(dd), far)); return np.where(p >= 0, r, np.nan).reshape(len(ts), -1)


class Mesh:
    """the corners of a figure and the points they stand on"""
    def copy(s): m = Mesh(); m.__dict__.update(s.__dict__); return m
    def faces(s): f = s.pt[s.F]; return f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    def first(s): v = np.zeros(len(s.P), int); v[s.pt[::-1]] = np.arange(len(s.pt))[::-1]; return v
    def weights(s): return s.W[s.first()]
    def share(s, side, aw):
        k = s.known.get(side); return aw if k is None else np.where(k[0] > 0, 1 - (1 - aw) * (1 - k[1]), np.where(k[0] < 0, aw * (1 - k[1]), aw))


def begin(f, o):
    """the relaxed figure as such a mesh"""
    m = Mesh(); m.sway = f.g.sway(f.g.body()['attributes'], len(f.V))
    m.uv, m.nold, m.W, m.pt, m.F = f.uv.copy(), f.N.copy(), f.dense(), f.back.copy(), f.F.copy()
    m.Q, m.P, m.R, m.new = o.Q.copy(), o.P.copy(), o.R.copy(), np.zeros(len(o.Q), int); m.known = {}; m.loose = np.zeros(len(o.Q), bool); return m


def split(m, g, near):
    """a line of points along g = 0; gives the sign of every triangle and which points lie on the line"""
    f = m.pt[m.F]; memo = {}; nv, np_ = len(m.pt), len(m.Q); addv = []; addp = []; pmemo = {}
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); cross = near[e[:, 0]] & near[e[:, 1]] & ((g[e[:, 0]] > 0) != (g[e[:, 1]] > 0)) & (e[:, 0] != e[:, 1])
    do = set(map(tuple, e[cross]))
    def mid(i, j):
        a, b = m.pt[i], m.pt[j]; key = (min(a, b), max(a, b))
        if key not in pmemo: w = np.clip(g[key[0]] / (g[key[0]] - g[key[1]]), 0.08, 0.92); pmemo[key] = np_ + len(addp); addp.append((key[0], key[1], w))
        v = (min(i, j), max(i, j))
        if v not in memo: w = addp[pmemo[key] - np_][2]; w = w if m.pt[v[0]] == key[0] else 1 - w; memo[v] = nv + len(addv); addv.append((v[0], v[1], w, pmemo[key]))
        return memo[v]
    out = []
    for k, t in enumerate(m.F):
        q = f[k]; c = [(min(q[a], q[b]), max(q[a], q[b])) in do for a, b in ((0, 1), (1, 2), (2, 0))]
        if not any(c): out.append(t); continue
        if sum(c) == 1:
            a = c.index(True); i, j, l = t[a], t[(a + 1) % 3], t[(a + 2) % 3]; x = mid(i, j); out += [[i, x, l], [x, j, l]]; continue
        a = c.index(False); i, j, l = t[a], t[(a + 1) % 3], t[(a + 2) % 3]; x, y = mid(j, l), mid(l, i); out += [[l, y, x], [i, j, x], [i, x, y]]  # l stands alone
    I, J, w = np.array([a[0] for a in addv], int), np.array([a[1] for a in addv], int), np.array([a[2] for a in addv])[:, None]
    mix = lambda X: np.concatenate([X, X[I] * (1 - w) + X[J] * w]) if X.ndim == 2 else np.concatenate([X, X[I] * (1 - w[:, 0]) + X[J] * w[:, 0]])
    I2, J2, w2 = np.array([a[0] for a in addp], int), np.array([a[1] for a in addp], int), np.array([a[2] for a in addp])[:, None]
    mp = lambda X: np.concatenate([X, X[I2] * (1 - w2) + X[J2] * w2]) if X.ndim == 2 else np.concatenate([X, X[I2] * (1 - w2[:, 0]) + X[J2] * w2[:, 0]])
    r = m.copy(); r.uv, r.nold, r.W = mix(m.uv), mix(m.nold), mix(m.W); r.sway = None if m.sway is None else mix(m.sway); r.pt = np.r_[m.pt, [a[3] for a in addv]].astype(int)
    r.F = np.array(out, int); r.Q, r.P = mp(m.Q), mp(m.P); r.R = np.concatenate([m.R, m.R[np.where(w2[:, 0] < 0.5, I2, J2)]]); r.new = np.r_[m.new, np.full(len(addp), 0)]
    r.loose = np.r_[m.loose, np.zeros(len(addp), bool)]; r.known = {q: (np.r_[v[0], np.zeros(len(addp))], np.r_[v[1], np.zeros(len(addp))]) for q, v in m.known.items()}
    on = np.zeros(len(r.Q), bool); on[np_:] = True; g2 = np.r_[g, np.zeros(len(addp))]; return r, g2, on


def chain(edges):
    """edges put in a row: lists of points"""
    nb = {}
    for a, b in edges: nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    out = []; seen = set()
    for start in sorted(nb, key=lambda a: len(nb[a])):
        if start in seen: continue
        way = [start]; seen.add(start)
        while True:
            n = [b for b in nb[way[-1]] if b not in seen]
            if not n: break
            way.append(n[0]); seen.add(n[0])
        out.append(way)
    return out


def inside(p, poly):
    """how far points lie inside a closed line"""
    c = poly.astype(np.float32).reshape(-1, 1, 2); return np.array([cv2.pointPolygonTest(c, (float(a), float(b)), True) for a, b in p])


def part(f, A, C, s, m):
    """cuts along the crease from the armpit down; the sleeve keeps the line, the jacket gets a copy of it"""
    k = f.height / 1.75; fr = axis(A, C, s); a, u, out, fw = fr; fl = m.pt[m.F]; ok = (fl[:, 0] != fl[:, 1]) & (fl[:, 1] != fl[:, 2]) & (fl[:, 0] != fl[:, 2])
    low, line, _ = centre(m.Q, fl[ok], fr, A[s]['l1'], k); top = TOP * k
    if low < top + 0.034 * k: print(f'  {f.who} {s}: parts at {low/k/cm:.1f} cm as it is'); return m, None
    t, x, y, g = field(m.Q, fl[ok], fr, line, k, low); near = (np.hypot(x, y) < 0.16 * k) & (t > top - 0.02 * k) & (t < min(low + 0.05 * k, 0.97 * A[s]['l1'])); m, g, on = split(m, g, near)
    fl = m.pt[m.F]; t = (m.Q - a) @ u; c = line(t); q = m.Q - a; phi = np.arctan2(q @ fw - c[:, 1], q @ out - c[:, 0]) % (2 * np.pi)
    sign = np.sign(np.where(np.abs(g[fl]).max(1) > 0, g[fl].sum(1), 0)); e = np.concatenate([fl[:, [0, 1]], fl[:, [1, 2]], fl[:, [2, 0]]]); owner = np.tile(np.arange(len(fl)), 3); sides = {}
    for (i, j), w in zip(np.sort(e, 1).tolist(), owner): sides.setdefault((i, j), []).append(w)
    # the way along the line from front to back; where it is broken it may follow other edges for a bit
    r = np.hypot(q @ out - c[:, 0], q @ fw - c[:, 1]); zone = (r < 0.17 * k) & (t > top - 0.01 * k) & (t < min(low + 0.07 * k, A[s]['l1']))
    es = np.array([ij for ij in sides if zone[ij[0]] and zone[ij[1]] and ij[0] != ij[1]]); ln = np.linalg.norm(m.Q[es[:, 0]] - m.Q[es[:, 1]], axis=1) + 1e-6
    cut = np.array([on[i] and on[j] and len(sides[i, j]) == 2 and sign[sides[i, j][0]] * sign[sides[i, j][1]] < 0 for i, j in es])
    G = coo_matrix((np.where(cut, ln, ln * 9), (es[:, 0], es[:, 1])), shape=(len(m.Q),) * 2).tocsr(); G = G.maximum(G.T)
    pts = np.unique(es[cut]); ends = []
    for lo, hi, sg in ((60, 165, 1), (195, 300, -1)):
        q_ = pts[(phi[pts] > lo * D) & (phi[pts] < hi * D)]; at_ = q_[np.abs(t[q_] - top) < 0.008 * k]
        ends.append(min(at_, key=lambda p: sg * phi[p]) if len(at_) else min(q_, key=lambda p: abs(t[p] - top)))
    dist, pre = dijkstra(G, directed=False, indices=ends[0], return_predecessors=True); way = [ends[1]]
    while way[-1] != ends[0]: way.append(pre[way[-1]])
    way = np.array(way[::-1]); L = np.linalg.norm(np.diff(m.Q[way], axis=0), axis=1).sum()
    hop = sum(np.linalg.norm(m.Q[i] - m.Q[j]) for i, j in zip(way[:-1], way[1:]) if not (on[i] and on[j]))
    print(f'  {f.who} {s}: grown together down to {low/k/cm:.1f} cm; cut of {L/k/cm:.0f} cm, {len(way)} points, from {phi[way[0]]/D:.0f} deg {t[way[0]]/k/cm:.1f} cm over {t[way].max()/k/cm:.1f} cm to {phi[way[-1]]/D:.0f} deg {t[way[-1]]/k/cm:.1f} cm; {hop/k/cm:.1f} cm across other edges')
    # which triangles beside the line are the jacket's: around every point of it the line divides the triangles in two
    along = {tuple(sorted(x)) for x in zip(way[:-1].tolist(), way[1:].tolist())}; fan = {int(w): [] for w in way[1:-1]}
    for n_, tr in enumerate(fl):
        for v in tr:
            if int(v) in fan: fan[int(v)].append(n_)
    body = set(); prev = None
    for a_, w in enumerate(way[1:-1].tolist()):
        T = set(fan[w]); parts = []
        while T:
            st = [T.pop()]; comp = set(st)
            while st:
                x_ = st.pop()
                for v in fl[x_]:
                    if v == w: continue
                    if tuple(sorted((int(v), w))) in along: continue
                    for y_ in sides[tuple(sorted((int(v), w)))]:
                        if y_ in T: T.discard(y_); comp.add(y_); st.append(y_)
            parts.append(comp)
        if len(parts) != 2: print('    a point with', len(parts), 'sides'); continue
        val = [sum(sign[x_] for x_ in p) for p in parts]; b_ = parts[int(np.argmin(val))]
        if prev is not None and len(b_ & prev) == 0 and len((parts[0] | parts[1]) - b_ & prev) > 0: b_ = (parts[0] if b_ is parts[1] else parts[1])
        prev = b_; body |= {(x_, w) for x_ in b_}
    m = m.copy(); np_ = len(m.Q); nv = len(m.pt); n = len(way); num = {int(w): np_ + i for i, w in enumerate(way[1:-1])}; m.Q = np.concatenate([m.Q, m.Q[way[1:-1]]])
    m.P = np.concatenate([m.P, m.P[way[1:-1]]]); m.R = np.concatenate([m.R, m.R[way[1:-1]]]); m.new = np.r_[m.new, np.zeros(n - 2, int)]; m.loose = np.r_[m.loose, np.zeros(n - 2, bool)]
    m.known = {q_: (np.r_[v[0], np.zeros(n - 2)], np.r_[v[1], np.zeros(n - 2)]) for q_, v in m.known.items()}
    F = m.F.copy(); memo = {}; src = []; pn = []
    for x_, w in body:
        for c_ in range(3):
            v = F[x_, c_]
            if v < nv and m.pt[v] == w:
                if v not in memo: memo[v] = nv + len(src); src.append(v); pn.append(num[w])
                F[x_, c_] = memo[v]
    m.F = F; m.uv, m.nold, m.W = (np.concatenate([X, X[src]]) for X in (m.uv, m.nold, m.W)); m.sway = None if m.sway is None else np.r_[m.sway, m.sway[src]]; m.pt = np.r_[m.pt, pn]
    copy = np.r_[way[0], np.arange(np_, np_ + n - 2), way[-1]]
    # what hangs on either side below the armpit
    fl = m.faces(); t = (m.Q - a) @ u; c = line(t); q = m.Q - a; r = np.hypot(q @ out - c[:, 0], q @ fw - c[:, 1]); zone = t > top + 0.002 * k; zone[way[[0, -1]]] = False
    z = fl[zone[fl].all(1)]; comp = connected_components(coo_matrix((np.ones(3 * len(z)), (z.ravel(), np.roll(z, 1, 1).ravel())), shape=(len(m.Q),) * 2), directed=False)[1]
    mid = way[n // 2]; arm, jacket = zone & (comp == comp[mid]), zone & (comp == comp[copy[n // 2]]) & (r < 0.2 * k) & (t < 1.05 * A[s]['l1'])
    if comp[mid] == comp[copy[n // 2]]: print('    sleeve and jacket still hang together')
    kn = np.zeros(len(m.Q)); kn[arm] = 1; kn[jacket] = -1; w_ = np.where(kn != 0, smooth((t - top) / (0.02 * k)), 0); m.known[s] = (kn, w_); d = distance(m.Q, fl, copy, 0.08 * k)
    m.loose = m.loose | (jacket & (d < 0.07 * k)) | np.isin(np.arange(len(m.Q)), way) | np.isin(np.arange(len(m.Q)), copy)
    return m, dict(s=s, top=top, way=way, copy=copy, fr=fr, low=low, k=k, arm=arm, jacket=jacket)


def flat(n, nt, length, width, deep, h):
    """triangles for a pocket: a round line with n corners as far apart as `length` says, closed by a straight one with nt corners between its ends"""
    th = np.linspace(0, np.pi, 2001); e = np.stack([width / 2 * (1 - np.cos(th)), deep * np.sin(th)], 1); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(e, axis=0), axis=1))]
    w = np.r_[0, np.cumsum(np.maximum(length, 0.15 * length.mean()))]; w = w / w[-1] * L[-1]; line = np.stack([np.interp(w, L, e[:, 0]), np.interp(w, L, e[:, 1])], 1)
    top = np.stack([np.linspace(0, width, nt + 2)[1:-1], np.zeros(nt)], 1)
    bd = np.concatenate([line, top[::-1]]); X, Y = np.meshgrid(np.arange(-h / 2, width + h, h), np.arange(h * 0.6, deep, h * 0.866)); X = X + (np.arange(X.shape[0]) % 2)[:, None] * h / 2
    g = np.stack([X.ravel(), Y.ravel()], 1); g = g[inside(g, bd) > 0.55 * h]; pts = np.concatenate([line, top, g]); ring = list(range(n)) + list(range(n + nt - 1, n - 1, -1))
    co, _, T, ov, _, _ = delaunay_2d_cdt([Vector(x) for x in pts], [], [ring], 1, 1e-9, True); assert len(co) == len(pts) and all(len(v) == 1 for v in ov)
    back = np.array([v[0] for v in ov]); return pts, back[np.array(T)]


def harmonic(xy, T, known, val):
    """the smoothest values between those that are known"""
    W, D_, _ = stiffness(np.c_[xy, np.zeros(len(xy))], T); L = (diags(D_) - W).tocsr(); i = np.nonzero(~known)[0]; c = np.nonzero(known)[0]; out = np.zeros((len(xy),) + val.shape[1:])
    out[c] = val[c]; out[i] = splu(L[i][:, i].tocsc()).solve(-(L[i][:, c] @ val[c])); return out


def even(P, F, free, times=2):
    """the smooth surface over a region between its borders"""
    X = P.copy(); i = np.nonzero(free)[0]; near = np.zeros(len(P), bool); near[i] = True
    for _ in range(2): near[F[near[F].any(1)]] = True
    sub = F[near[F].all(1)]
    for _ in range(times):
        W, D_, ar = stiffness(X, sub); L = diags(D_) - W; K = (L @ diags(1 / ar) @ L).tocsr(); o = np.nonzero(~free & near)[0]; X[i] = splu(K[i][:, i].tocsc()).solve(-(K[i][:, o] @ X[o]))
    return X


def distance(P, F, seeds, limit):
    """the way over the surface to the nearest of the seeds"""
    e0 = np.r_[F[:, 0], F[:, 1], F[:, 2]]; e1 = np.r_[F[:, 1], F[:, 2], F[:, 0]]; G = coo_matrix((np.linalg.norm(P[e0] - P[e1], axis=1) + 1e-9, (e0, e1)), shape=(len(P),) * 2).tocsr()
    G = G.maximum(G.T); return dijkstra(G, indices=seeds, min_only=True, limit=limit)


def fill(m, i):
    """closes both sides of the cut with new cloth: the inner side of the sleeve and the side of the jacket meet in the armpit"""
    way, copy, fr, k = i['way'], i['copy'], i['fr'], i['k']; a, u, out, fw = fr; n = len(way); np_ = len(m.Q); h = GRID * k
    line = lambda t: np.zeros((len(t), 2))  # by now the sleeve hangs around the bone
    pol = lambda X: (lambda q, t: (lambda c: np.stack([np.unwrap(np.arctan2(q @ fw - c[:, 1], q @ out - c[:, 0]) % (2 * np.pi)), t, np.hypot(q @ out - c[:, 0], q @ fw - c[:, 1])], 1))(line(t)))(X - a, (X - a) @ u)
    place = lambda x: a + u * x[:, 1:2] + out * (line(x[:, 1])[:, 0] + x[:, 2] * np.cos(x[:, 0]))[:, None] + fw * (line(x[:, 1])[:, 1] + x[:, 2] * np.sin(x[:, 0]))[:, None]
    x = pol(m.Q[way]); e0, e1 = x[0], x[-1]; ln = np.linalg.norm(np.diff(m.Q[way], axis=0), axis=1); wide = max(0.09 * k, abs(e1[0] - e0[0]) * 0.058 * k)
    deep = max(0.02 * k, (x[:, 1].max() - (e0[1] + e1[1]) / 2) * 0.9); nt = max(5, int(round(wide / h))); xy, T = flat(n, nt, ln, wide, deep, h); N = len(xy); inner = N - n - nt
    w = np.linspace(0, 1, nt + 2)[1:-1][:, None]; top = e0 * (1 - w) + e1 * w; top[:, 1] -= 0.012 * k * np.sin(np.pi * w[:, 0]); tube = place(top)
    chord = m.Q[way[0]] * (1 - w) + m.Q[way[-1]] * w - u * (0.012 * k * np.sin(np.pi * w)); pit = 0.62 * chord + 0.38 * tube
    ends = np.zeros(N, bool); ends[:n + nt] = True; val = np.zeros((N, 3)); val[:n] = x; val[n:n + nt] = top; r = place(harmonic(xy, T, ends, val)); d = xy[:, 1]
    g = smooth(1 - d / (0.03 * k)); off = np.stack([np.interp(xy[:, 0], xy[n:n + nt, 0], (pit - tube)[:, j]) for j in range(3)], 1); arm = r + off * g[:, None]
    val[:n] = m.Q[copy]; val[n:n + nt] = pit; side = harmonic(xy, T, ends, val)
    m = m.copy(); own = np.r_[way, np_ + np.arange(nt + inner)]; other = np.r_[copy, np_ + np.arange(nt), np_ + nt + inner + np.arange(inner)]; more = nt + 2 * inner
    grow = lambda X, v: np.concatenate([X, v])
    m.Q = grow(m.Q, np.concatenate([pit, arm[n + nt:], side[n + nt:]])); m.P = grow(m.P, np.full((more, 3), np.nan)); m.R = grow(m.R, np.repeat(np.eye(3)[None], more, 0))
    m.new = np.r_[m.new, np.full(nt, 3), np.full(inner, 1), np.full(inner, 2)]; m.loose = np.r_[m.loose, np.ones(more, bool)]
    m.known = {q: (np.r_[v[0], np.zeros(more)], np.r_[v[1], np.zeros(more)]) for q, v in m.known.items()}; kn, w_ = m.known[i['s']]; kn[own[n + nt:]] = 1; kn[other[n + nt:]] = -1
    tt = (m.Q - a) @ u; new = np.r_[own[n + nt:], other[n + nt:]]; w_[new] = smooth((tt[new] - i['top']) / (0.02 * k))
    i.update(xy=xy, T=T, own=own, other=other, n=n, nt=nt, pit=own[n:n + nt]); return m


def plain(f, m, line):
    """a plain spot in the picture of the figure that looks like the cloth along that line"""
    if not hasattr(f, 'cloth'): f.cloth = Cloth(f.who, f.uv[f.F])
    v = np.nonzero(np.isin(m.pt[:len(m.nold)], line) & (np.abs(m.nold).sum(1) > 0))[0]; c, q = f.cloth.seen(m.uv[v]); ok = np.maximum(q[:, 0], q[:, 2]) > 110
    c, q = (c[ok], q[ok]) if ok.mean() > 0.3 else (c, q); lum = c @ np.array([0.114, 0.587, 0.299]); ok = lum >= np.percentile(lum, 30)
    # as large as such a spot can be found: ten texels drawn out over a whole armpit have no weave any more and look like rubber
    c, q = np.median(c[ok], 0), np.median(q[ok], 0); best = None
    for h in (5, 10, 16, 24, 32, 44, 60):
        mid, half, near, _, bad = f.cloth.spot(c, q, h); limit = 2 * bad + 4 if best is None else limit
        if best is None or bad < limit and np.linalg.norm(near - c) < 3: best = mid, half
    return best


def join(m, i, spot):
    """corners and triangles of the new cloth, looking the right way"""
    a, u, out, fw = i['fr']; mid, half = spot; xy, T, n = i['xy'], i['T'], i['n']; lo, hi = xy.min(0), xy.max(0); wide = np.maximum(hi - lo, (hi - lo).max() / 1.6); uv = (xy - (lo + hi) / 2) / wide * 2 * half + mid; W = m.W; first = {}
    for v, p in enumerate(m.pt): first.setdefault(int(p), v)
    for pts, arm in ((i['own'], True), (i['other'], False)):
        nv = len(m.pt); m.uv = np.concatenate([m.uv, uv]); m.nold = np.concatenate([m.nold, np.zeros((len(pts), 3))]); m.sway = None if m.sway is None else np.r_[m.sway, np.zeros(len(pts))]
        m.pt = np.r_[m.pt, pts]
        # shares of the old bones: as on the line around
        rim = np.stack([W[first[int(p)]] for p in pts[:n]]); d = np.linalg.norm(m.Q[pts][:, None] - m.Q[pts[:n]][None], axis=2); q = 1 / np.maximum(d, 1e-4) ** 2
        m.W = np.concatenate([m.W, (q / q.sum(1, keepdims=True)) @ rim])
        P = m.Q[pts]; fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); c = P[T].mean(1) - a; d = (c @ out)[:, None] * out + (c @ fw)[:, None] * fw; look = (fn * d).sum()
        t = T if (look > 0) == arm else T[:, ::-1]; m.F = np.concatenate([m.F, t + nv])
    return m


def mend(m, f, A, C):
    """closes holes in the sleeves"""
    k = f.height / 1.75; fl = m.faces(); e = np.sort(np.concatenate([fl[:, [0, 1]], fl[:, [1, 2]], fl[:, [2, 0]]]), 1)
    u_, c = np.unique(e[:, 0].astype(np.int64) * 10 ** 6 + e[:, 1], return_counts=True); ed = np.stack([u_[c == 1] // 10 ** 6, u_[c == 1] % 10 ** 6], 1); done = []
    for w in chain(ed):
        p = m.Q[w]; L = np.linalg.norm(np.diff(np.r_[p, p[:1]], axis=0), axis=1); mid = p.mean(0); s = min('lr', key=lambda s: np.linalg.norm(mid - A[s]['a']))
        x = ((mid - A[s]['a']) @ C) * [A[s]['sg'], 1, 1] / k
        if len(w) < 6 or L.sum() < 0.04 * k or L.sum() > 0.3 * k or not (-0.32 < x[1] < 0.05 and -0.03 < x[0] < 0.2): continue
        th = 2 * np.pi * np.r_[0, np.cumsum(L)[:-1]] / L.sum(); rad = L.sum() / 2 / np.pi; h = GRID * k; xy = np.stack([np.cos(th), np.sin(th)], 1) * rad; G = np.arange(-rad, rad + h, h)
        X, Y = np.meshgrid(G, G * 0.866); X = X + (np.arange(len(G)) % 2)[:, None] * h / 2; g = np.stack([X.ravel(), Y.ravel()], 1); g = g[inside(g, xy) > 0.5 * h]
        g = g if len(g) else np.zeros((1, 2)); pts = np.concatenate([xy, g]); T = Delaunay(pts).simplices; n = len(w); a_, b_ = pts[T[:, 1]] - pts[T[:, 0]], pts[T[:, 2]] - pts[T[:, 0]]
        cr = a_[:, 0] * b_[:, 1] - a_[:, 1] * b_[:, 0]; T = np.where((cr < 0)[:, None], T[:, ::-1], T)[np.abs(cr) > 1e-12]
        kn = np.zeros(len(pts), bool); kn[:n] = True; val = np.zeros((len(pts), 3)); val[:n] = p; new = harmonic(pts, T, kn, val); np_ = len(m.Q); ids = np.r_[w, np_ + np.arange(len(g))]
        more = len(g); m = m.copy(); grow = lambda X, v: np.concatenate([X, v])
        m.Q = grow(m.Q, new[n:]); m.P = grow(m.P, np.full((more, 3), np.nan)); m.R = grow(m.R, np.repeat(np.eye(3)[None], more, 0)); m.new = np.r_[m.new, np.full(more, 1)]
        m.loose = np.r_[m.loose, np.zeros(more, bool)]; t = (new[n:] - A[s]['a']) @ A[s]['u']
        m.known = {q: (np.r_[v[0], np.full(more, 1.0 if q == s else 0)], np.r_[v[1], smooth((t - TOP * k) / (0.02 * k)) if q == s else np.zeros(more)]) for q, v in m.known.items()}
        first = {}
        for v, q in enumerate(m.pt): first.setdefault(int(q), v)
        rim = np.stack([m.W[first[int(q)]] for q in w]); d = np.linalg.norm(m.Q[ids][:, None] - p[None], axis=2); q = 1 / np.maximum(d, 1e-4) ** 2
        nv = len(m.pt); m.W = grow(m.W, (q / q.sum(1, keepdims=True)) @ rim); m.nold = grow(m.nold, np.zeros((len(ids), 3))); m.uv = grow(m.uv, (pts - pts.min(0)) / (2 * rad))
        m.sway = None if m.sway is None else np.r_[m.sway, np.zeros(len(ids))]; m.pt = np.r_[m.pt, ids]
        # as the triangles beside the hole are wound
        i, j = w[0], w[1]; same = ((fl == i) & (np.roll(fl, -1, 1) == j)).any(); q = T[((T == 0).any(1)) & ((T == 1).any(1))][0]; mine = ((q == 0) & (np.roll(q, -1) == 1)).any()
        T = T[:, ::-1] if same == mine else T; m.F = np.concatenate([m.F, T + nv]); done.append((s, ids, nv, len(ids), n))
        print(f'  {f.who} {s}: hole of {L.sum()/k/cm:.0f} cm closed at {(x*100).round().tolist()}')
        X = m.Q.copy(); free = np.zeros(len(X), bool); free[ids[n:]] = True; m.Q = even(X, m.faces(), free)
    return m, done


def smoothen(m, infos):
    """no edges where old and new cloth meet: the jacket goes round to its side, the sleeve round to its back"""
    fl = m.faces(); m = m.copy(); n = len(m.Q); X = m.Q; grow = lambda v: np.r_[v, np.zeros(n - len(v), bool)]
    for i in infos.values():
        k = i['k']; N = i['n']
        for pts, mine, far in ((i['other'], grow(i['jacket']), 0.035 * k), (i['own'], grow(i['arm']), 0.018 * k)):
            line = pts[1:N - 1]; d = distance(X, fl, pts[:N], far * 1.5); free = mine & (d < far); free[line] = True; free[pts[N + i['nt']:]] = True; free[pts[[0, N - 1]]] = False
            free[i['pit']] = False; X = even(X, fl, free)
    m.Q = X; return m


def tailored(f):
    """the relaxed figure with sleeves of its own; kept as long as the programs stay the same"""
    here = os.path.dirname(os.path.abspath(__file__)); data = lambda p: open(p, 'rb').read()
    key = hashlib.md5(b''.join(data(f'{here}/{p}.py') for p in ('relax', 'armpit', 'elastic', 'girdle')) + data(f.path)).hexdigest(); p = f'{WORK}/relaxed/{f.who}.pkl'; r = Relaxed()
    m = Mesh()
    if os.path.exists(p):
        with open(p, 'rb') as h: was, d = pickle.load(h)
        if was == key: r.__dict__.update(d); m.__dict__.update(r.mesh); r.mesh = m; return r
    o = relax(f); _, A, C = new_bones(f, o); m = begin(f, o); infos = {}
    for s in 'lr':
        m, i = part(f, A, C, s, m)
        if i is not None: infos[s] = i
    if infos:
        n = len(m.Q)
        for i in infos.values(): i['arm'], i['jacket'] = (np.r_[v, np.zeros(n - len(v), bool)] for v in (i['arm'], i['jacket']))
        o = relax(f, mesh=m); m.Q, m.R = o.Q, o.R
        for s, i in infos.items(): m = fill(m, i); m = join(m, i, plain(f, m, i['way']))
        m = smoothen(m, infos)
    m, holes = mend(m, f, A, C)
    for s, ids, nv, n, rim in holes: mid, half = plain(f, m, ids[:rim]); m.uv[nv:nv + n] = (m.uv[nv:nv + n] * 2 - 1) * half + mid
    r.T, r.info, r.infos, r.mesh = o.T, o.info, infos, m.__dict__; os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'wb') as h: pickle.dump((key, r.__dict__), h)
    r.mesh = m; return r


def pictures(who, path):
    """sleeve and jacket alone, all around the armpit"""
    f = Figure(who, path); r = tailored(f); m = r.mesh; _, A, C = new_bones(f, r); k = f.height / 1.75; fl = m.pt[m.F]; N = vertex_normals(m.Q, fl); rows = []; lab = []
    col = np.full((len(m.Q), 3), 0.85); col[m.new == 1] = [1, 0.75, 0.68]; col[m.new == 2] = [0.7, 0.8, 1]; col[m.new == 3] = [0.7, 1, 0.7]
    for s, i in r.infos.items():
        fr = axis(A, C, s); sg = A[s]['sg']; at = fr[0] + fr[1] * 0.16 * k; x = (m.Q - fr[0]) @ C * [sg, 1, 1]; near = np.linalg.norm(x[fl].mean(1) - [0, -0.17 * k, 0], axis=1) < 0.21 * k
        n = len(m.Q); grow = lambda v: np.r_[v, np.zeros(n - len(v), bool)]
        arm, jacket = grow(i['arm']), grow(i['jacket']); arm[i['own']] = True; jacket[i['other']] = True
        upper = ((m.Q - fr[0]) @ fr[1] < TOP * k) | np.isin(np.arange(n), np.r_[i['way'][[0, -1]], i['pit']])
        for lb, q in (('sleeve', near & (arm | upper)[fl].all(1) & ~(jacket & ~arm)[fl].any(1)), ('jacket', near & (jacket | upper)[fl].all(1) & ~(arm & ~jacket)[fl].any(1))):
            rows.append([clay.view((m.Q - at) @ C, fl[q], N @ C, col, (0, 0, 0), y * sg, 0, 0.4, 300, 300) for y in (0, -45, -90, -135, 180, 135, 60)]); lab.append(f'{who} {s} {lb}')
    return rows, lab


if __name__ == '__main__':
    folder = sys.argv[3] if len(sys.argv) > 3 else f'{WORK}/sleeves'; rows = []; lab = []
    for who in which(sys.argv[1], folder): a, b = pictures(who, f'{folder}/{who}.glb'); rows += a; lab += b
    if rows: clay.sheet(rows, sys.argv[2], lab)
