"""Closes holes in a triangle mesh so that the patch continues the surface around it."""
import numpy as np
from numba import njit
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree


def loops(f):
    """Open borders of the mesh as vertex rings."""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); n = f.max() + 1
    b = e[~np.isin(e[:, 0] * n + e[:, 1], e[:, 1] * n + e[:, 0])]
    nxt = {}
    for a, c in b.tolist(): nxt.setdefault(a, []).append(c)
    out = []
    while nxt:
        a = next(iter(nxt)); ring = [a]; c = nxt[a].pop()
        if not nxt[a]: del nxt[a]
        while c != a:
            if c in ring:                                    # a ring that touches itself is taken apart at that point
                i = ring.index(c); out.append(np.array(ring[i:])); ring = ring[:i]
            ring.append(c)
            if c not in nxt: break
            c, d = nxt[c].pop(), c
            if not nxt[d]: del nxt[d]
        out.append(np.array(ring))
    return [r for r in out if len(r) > 2]


@njit(cache=True)
def _least(p):
    """Triangulation of a ring with the smallest area (Barequet and Sharir), rows of vertex numbers."""
    n = len(p); A = np.full((n, n), np.inf); K = np.zeros((n, n), np.int64)
    for i in range(n - 1): A[i, i + 1] = 0
    for gap in range(2, n):
        for i in range(n - gap):
            k = i + gap
            for m in range(i + 1, k):
                u = p[m] - p[i]; v = p[k] - p[i]
                x = u[1] * v[2] - u[2] * v[1]; y = u[2] * v[0] - u[0] * v[2]; z = u[0] * v[1] - u[1] * v[0]
                a = A[i, m] + A[m, k] + np.sqrt(x * x + y * y + z * z)
                if a < A[i, k]: A[i, k] = a; K[i, k] = m
    out = []; todo = [(0, n - 1)]
    while todo:
        i, k = todo.pop()
        if k - i < 2: continue
        m = K[i, k]; out.append((i, m, k)); todo.append((i, m)); todo.append((m, k))
    return out


def close(v, f, ring, size):
    """Fills one ring. Edges of the patch are about `size` long. Returns the longer lists and the numbers of the new vertices."""
    t = np.array(_least(v[ring].astype(np.float64)))[:, ::-1]; t = ring[t]
    # the patch runs against the direction of the border
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); n0 = len(v)
    has = {(a, b) for a, b in e[np.isin(e, ring).all(1)].tolist()}
    if sum((a, b) in has for a, b in np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]).tolist()) > len(ring) / 2: t = t[:, ::-1]
    border = {tuple(sorted(x)) for x in zip(ring.tolist(), np.roll(ring, -1).tolist())}
    for _ in range(7):
        es = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0)
        es = es[[tuple(x) not in border for x in es.tolist()]]
        es = es[np.linalg.norm(v[es[:, 0]] - v[es[:, 1]], axis=1) > 1.6 * size]
        if not len(es): break
        k = {tuple(x): len(v) + i for i, x in enumerate(es.tolist())}; v = np.vstack([v, v[es].mean(1)]); new = []
        for a in t.tolist():
            h = [k.get((min(a[i], a[(i + 1) % 3]), max(a[i], a[(i + 1) % 3]))) for i in range(3)]; c = sum(x is not None for x in h)
            if c == 0: new.append(a); continue
            if c == 3: p, q, r = a; x, y, z = h; new += [[p, x, z], [x, q, y], [z, y, r], [x, y, z]]; continue
            i = next(i for i in range(3) if h[i] is not None and (c == 1 or h[(i + 2) % 3] is None)); p, q, r = a[i], a[(i + 1) % 3], a[(i + 2) % 3]; x = h[i]
            if c == 1: new += [[p, x, r], [x, q, r]]
            else: y = h[(i + 1) % 3]; new += [[x, q, y], [p, x, y], [p, y, r]]
        t = np.array(new)
        # long triangles from the ring would stay slivers: edges are flipped where that shortens them
        t = flip(v, t, border)
    f = np.vstack([f, t]); new = np.arange(n0, len(v))
    if len(new): v = fair(v, f, new)
    return v, f, new


def close_all(v, f, rings, reach):
    """Fills several rings of a large mesh. Only the triangles within `reach` of a ring are looked at."""
    if not rings: return v, f
    near = np.isfinite(cKDTree(v[np.concatenate(rings)]).query(v, distance_upper_bound=reach)[0]); g = f[near[f].all(1)]
    ids = np.unique(np.concatenate([g.ravel(), *rings])); at = np.full(len(v), -1); at[ids] = np.arange(len(ids)); lv, lf = v[ids], at[g]; n0, f0 = len(lv), len(lf)
    for r in rings: lv, lf, _ = close(lv, lf, at[r], np.median(np.linalg.norm(v[r] - v[np.roll(r, 1)], axis=1)))
    back = np.r_[ids, len(v) + np.arange(len(lv) - n0)]
    return np.vstack([v, lv[n0:]]), np.vstack([f, back[lf[f0:]]])


def flip(v, t, border):
    t = t.tolist()
    for _ in range(4):
        at, done = {}, 0
        for i, a in enumerate(t):
            for j in range(3): at[(a[j], a[(j + 1) % 3])] = (i, a[(j + 2) % 3])
        busy = set()
        for (a, b), (i, c) in list(at.items()):
            if a > b or (b, a) not in at or (a, b) in border: continue
            j, d = at[(b, a)]
            if i in busy or j in busy or c == d or (c, d) in at or (d, c) in at: continue
            if np.linalg.norm(v[a] - v[b]) <= np.linalg.norm(v[c] - v[d]) * 1.05: continue
            n1, n2 = np.cross(v[d] - v[c], v[b] - v[c]), np.cross(v[a] - v[c], v[d] - v[c])
            if n1 @ n2 <= 0: continue
            t[i], t[j] = [c, a, d], [d, b, c]; busy |= {i, j}; done += 1
        if not done: break
    return np.array(t)


def fair(v, f, free):
    """Moves the vertices `free` so that the curvature changes as little as possible (squared Laplacian)."""
    near = free
    for _ in range(3): near = np.unique(f[np.isin(f, near).any(1)])
    g = f[np.isin(f, near).any(1)]; ids = np.unique(g); at = np.full(len(v), -1); at[ids] = np.arange(len(ids)); g = at[g]; n = len(ids)
    e = np.concatenate([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]); A = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); A = (A > 0).astype(float)
    L = (diags(np.ones(n)) - diags(1 / np.asarray(A.sum(1)).ravel()) @ A).tocsr(); own = at[near]; B = (L[own].T @ L[own]).tocsr()
    k = np.zeros(n, bool); k[at[free]] = True; x = v[ids]; v = v.copy()
    v[free] = np.stack([spsolve((B[k][:, k] + 1e-10 * diags(np.ones(k.sum()))).tocsc(), -B[k][:, ~k] @ x[~k, c]) for c in range(3)], 1)
    return v
