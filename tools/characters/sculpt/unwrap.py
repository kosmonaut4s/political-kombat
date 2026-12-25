"""Step 5: cuts the lips apart, adds mouth, teeth and articulated hands, and lays everything out in one texture.

Usage: unwrap.py <id> <m|f>
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import xatlas
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components, dijkstra
from cuffs import hem
from lib import WORK, Ray, bilinear, interp, normalize, vertex_normals

name, sex = sys.argv[1:3]
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json"))).get(name, {})
low = np.load(f"{WORK}/{name}_low.npz")
used, inv = np.unique(low["F"], return_inverse=True)
V, F = low["V"][used], inv.reshape(-1, 3)
full = np.load(f"{WORK}/{name}_mesh.npz")
keep = np.load(f"{WORK}/{name}_cut.npz")["keep"]
ray = Ray(full["V"], full["F"][keep])
rig = json.load(open(f"{WORK}/{name}_rig.json"))
m = json.load(open(f"{WORK}/{name}_measure.json"))
face = np.array(json.load(open(f"{WORK}/{name}_face.json")))[:, :3]
R = np.array(m["head"]["R"])          # columns: left, up, forward
O = np.array(m["head"]["eye"])
to_face = lambda p: (np.asarray(p) - O) @ R
from_face = lambda q: O + np.asarray(q) @ R.T
mm = m["head"]["scale"] / 10          # model units per real millimetre

# ---------------------------------------------------------------- lip line
UP = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]
LO = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]
line = to_face((face[UP] + face[LO]) / 2)
order = np.argsort(line[:, 0]); line = line[order]
xs = np.linspace(line[0, 0], line[-1, 0], 41)
y0 = np.interp(xs, line[:, 0], line[:, 1])
dy = np.linspace(-4, 4, 65) * mm
gx, gy = np.meshgrid(xs, dy, indexing="ij")
q = np.stack([gx, gy + y0[:, None], np.full(gx.shape, line[:, 2].max() + 30 * mm)], -1).reshape(-1, 3)
prim, a, b, t = ray.cast(from_face(q), np.tile(-R[:, 2], (len(q), 1)))
z = (q[:, 2] - t).reshape(gx.shape)
uv = interp(full["U"], full["I"][keep], prim, a, b)
lum = (bilinear(np.load(f"{WORK}/{name}_color.npy"), uv.astype(np.float64)) @ [0.3, 0.59, 0.11]).reshape(gx.shape)
# the line between the lips is a dark groove: deeper than the skin 2 mm above and below it
g = 16
pad = np.pad(z, ((0, 0), (g, g)), mode="edge"); groove = np.clip((pad[:, 2 * g:] + pad[:, :-2 * g]) / 2 - z, -1 * mm, 1.5 * mm) / mm
dark = (np.median(lum, 1, keepdims=True) - lum) / (lum.std(1, keepdims=True) + 1)
cost = -groove - 0.45 * dark + 0.12 * (dy / mm) ** 2 / 4
best = cost[0].copy(); back = np.zeros(cost.shape, int)
for i in range(1, len(xs)):
    step = best[None] + 0.02 * (np.arange(65)[:, None] - np.arange(65)[None]) ** 2
    back[i] = step.argmin(1); best = cost[i] + step.min(1)
k = [int(best.argmin())]
for i in range(len(xs) - 1, 0, -1): k.append(back[i][k[-1]])
ly = y0 + dy[np.array(k[::-1])]
ly = np.polyval(np.polyfit(xs, ly, 7), xs)
ys = np.interp(xs, xs, ly)
moved = np.abs(ly - y0).max() / mm

# ---- walk along the mesh edges and pull them onto the line
def surface(x, y):
    q = np.stack([x, y, np.full(len(x), line[:, 2].max() + 30 * mm)], 1)
    p, _, _, t = ray.cast(from_face(q), np.tile(-R[:, 2], (len(q), 1)))
    q[:, 2] -= t
    return q


def off(p):
    """Distance from the lip line, seen from the front."""
    return np.abs(p[:, 1] - np.interp(p[:, 0], xs, ly)) + np.maximum(0, np.abs(p[:, 0] - xs.mean()) - (xs[-1] - xs[0]) / 2)


def edges(f): return np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)


def refine(v, f, limit, longest):
    """Halves long edges around the lips so that the open mouth gets a round outline."""
    e = edges(f); q = to_face(v); c = (q[e[:, 0]] + q[e[:, 1]]) / 2
    e = e[(off(c) < limit) & (c[:, 2] > line[:, 2].min() - 12 * mm) & (np.linalg.norm(q[e[:, 0]] - q[e[:, 1]], axis=1) > longest)]
    k = {(a, b): len(v) + i for i, (a, b) in enumerate(e.tolist())}
    c = (q[e[:, 0]] + q[e[:, 1]]) / 2
    # new points follow the sculpted surface
    p = np.concatenate([surface(c[:, 0], c[:, 1])]); bad = np.abs(p[:, 2] - c[:, 2]) > 2.5 * mm; p[bad] = c[bad]
    out = []
    for t in f.tolist():
        h = [k.get((min(t[i], t[(i + 1) % 3]), max(t[i], t[(i + 1) % 3]))) for i in range(3)]; n = sum(x is not None for x in h)
        if n == 0: out.append(t); continue
        if n == 3: a, b, c2 = t; x, y, z2 = h; out += [[a, x, z2], [x, b, y], [z2, y, c2], [x, y, z2]]; continue
        i = next(i for i in range(3) if h[i] is not None and (n == 1 or h[(i + 2) % 3] is None)); a, b, c2 = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; x = h[i]
        if n == 1: out += [[a, x, c2], [x, b, c2]]
        else: y = h[(i + 1) % 3]; out += [[x, b, y], [a, x, y], [a, y, c2]]
    return np.vstack([v, from_face(p)]), np.array(out)


V, F = refine(V, F, 14 * mm, 3.2 * mm)
fv = to_face(V)
near = np.nonzero((np.abs(fv[:, 0]) < 60 * mm) & (np.abs(fv[:, 1] - ly.mean()) < 25 * mm) & (fv[:, 2] > line[:, 2].min() - 12 * mm))[0]
e = edges(F)
e = e[np.isin(e, near).all(1)]
w = np.linalg.norm(fv[e[:, 0]] - fv[e[:, 1]], axis=1) * (1 + ((off(fv[e[:, 0]]) + off(fv[e[:, 1]])) / (2.0 * mm)) ** 2)
G = coo_matrix((np.r_[w, w], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V), len(V))).tocsr()
ends = [near[np.argmin(np.linalg.norm(fv[near] - surface(xs[[i]], ly[[i]])[0], axis=1))] for i in (0, -1)]
_, pre = dijkstra(G, indices=ends[0], return_predecessors=True)
path = [ends[1]]
while path[-1] != ends[0]: path.append(pre[path[-1]])
path = np.array(path[::-1])
px = np.clip(fv[path, 0], xs[0], xs[-1]); px = np.maximum.accumulate(px + np.arange(len(px)) * 1e-7)
# even spacing keeps the opened mouth smooth
px = 0.5 * px + 0.5 * np.linspace(px[0], px[-1], len(px))
fv[path] = surface(px, np.interp(px, xs, ly))
ring = np.setdiff1d(np.unique(e[np.isin(e, path).any(1)]), path)
V = from_face(fv)
# flipped triangles next to the line are relaxed
A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V), len(V))).tocsr()
for _ in range(3): V[ring] = 0.6 * V[ring] + 0.4 * (A[ring] @ V) / np.asarray(A[ring].sum(1))
fv = to_face(V)

# ---- split the vertices of the path; triangles below the line get the copies
inner = path[1:-1]
pos_on = {v: i for i, v in enumerate(path)}
below = np.zeros(len(F), bool)
touch = np.nonzero(np.isin(F, inner).any(1))[0]
cen = fv[F].mean(1)
for v in inner:
    fan = touch[(F[touch] == v).any(1)]
    # triangles of the fan stay connected across every edge that is not part of the path
    lab = {f: f for f in fan}
    def find(x):
        while lab[x] != x: x = lab[x]
        return x
    for i, f in enumerate(fan):
        for h in fan[:i]:
            c = np.intersect1d(F[f], F[h]); c = c[c != v]
            if len(c) and not any(x in pos_on and abs(pos_on[x] - pos_on[v]) == 1 for x in c): lab[find(f)] = find(h)
    groups = {}
    for f in fan: groups.setdefault(find(f), []).append(f)
    yy = np.interp(cen[fan, 0], xs, ly)
    for gr in groups.values():
        d = np.mean(cen[gr, 1] - np.interp(cen[gr, 0], xs, ly))
        if d < 0: below[gr] = True
copy = np.arange(len(V)); low_id = np.arange(len(V), len(V) + len(inner)); copy[inner] = low_id
V = np.vstack([V, V[inner]])
F = F.copy(); F[below] = np.where(np.isin(F[below], inner), copy[F[below]], F[below])
upper = path; lower = np.r_[path[0], low_id, path[-1]]
fv = to_face(V)
nS = len(V); nF = len(F)
flips = int(((vertex_normals(V, F)[F].mean(1) * np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])).sum(1) < 0).sum())

# ---------------------------------------------------------------- mouth cavity and teeth, hidden behind the closed lips
n = len(path)
s = np.linspace(-1, 1, n); taper = np.sqrt(np.clip(1 - s ** 2, 0, 1))
base = fv[upper].copy(); base[:, 2] -= 0.4 * mm
depth = [0, 5, 16, 24, 16, 5, 0]; rise = [0, 1.0, 5.0, 0, -5.0, -1.0, 0]
rows = [base + np.stack([np.zeros(n), r * mm * taper, -d * mm * taper], 1) for d, r in zip(depth, rise)]
# the lips' own border vertices are repeated because they need different texture coordinates
mouth = np.concatenate(rows); mr = len(depth)
idx = np.arange(mr * n).reshape(mr, n)
qa, qb, qc, qd = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()
mf = np.concatenate([np.stack([qa, qd, qc], 1), np.stack([qa, qc, qb], 1)])
mu = np.stack([np.tile((s + 1) / 2, mr), np.repeat([0, 0.1, 0.3, 0.5, 0.7, 0.9, 1.0], n)], 1)
# teeth: a curved band behind the upper lip, bent like a dental arch
tn = 15; ts = np.linspace(-0.62, 0.62, tn); tx = np.interp(ts, s, base[:, 0]); mid = base[n // 2]
tz = np.interp(ts, s, base[:, 2]) - 5.5 * mm - 9 * mm * ts ** 2
ty = np.interp(ts, s, base[:, 1])
teeth = np.concatenate([np.stack([tx, ty + 6 * mm, tz - 1 * mm], 1), np.stack([tx, ty - 2.6 * mm * (1 - 0.25 * ts ** 2), tz], 1)])
ti = np.arange(2 * tn).reshape(2, tn)
qa, qb, qc, qd = ti[0, :-1], ti[0, 1:], ti[1, 1:], ti[1, :-1]
tf = np.concatenate([np.stack([qa, qd, qc], 1), np.stack([qa, qc, qb], 1)])
tu = np.stack([np.tile((ts + 1) / 2, 2), np.repeat([0.0, 1.0], tn)], 1)

# ---------------------------------------------------------------- hands of the generic body, in the pose of the sculpt
HH = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "hands.npz"))     # see hands.py
hp, hj, hw, hu, hi, jn = HH[f"{sex}_P"].astype(np.float64), HH[f"{sex}_J"], HH[f"{sex}_W"], HH[f"{sex}_U"], HH[f"{sex}_I"], HH[f"{sex}_names"].tolist()
jw = dict(zip(jn, HH[f"{sex}_at"]))
finger = lambda x, side: x.endswith("_" + side) and x.split("_")[0] in ("hand", "index", "middle", "ring", "pinky", "thumb")
bones = {b["name"]: b for b in rig["bones"]}
hands = {}
for side in "lr":
    fl = np.array([finger(x, side) for x in jn]); la = jn.index("lowerarm_" + side)
    wt = (hw * (fl[hj] | (hj == la))).sum(1)
    tri = hi[(wt[hi] > 0.5).all(1)]
    us, iv = np.unique(tri, return_inverse=True)
    rest = lambda x: np.array(bones[x]["rest"])
    scale = np.linalg.norm(rest("middle_01_" + side) - rest("hand_" + side)) / np.linalg.norm(jw["middle_01_" + side] - jw["hand_" + side])
    p = rest("hand_" + side) + (hp[us] - jw["hand_" + side]) * scale
    # bind pose: hand and fingers ride rigidly on the forearm
    B = np.array(bones["hand_" + side]["bind"]).reshape(4, 4).T
    p = (p - rest("hand_" + side)) @ B[:3, :3].T + B[:3, 3]
    p = p / rig["unit"] + [0, rig["ground"], 0]          # back to sculpt units like everything else here
    hands[side] = dict(V=p, F=iv.reshape(-1, 3), U=hu[us].astype(np.float64), J=np.array(jn)[hj[us]], W=hw[us])

# ---------------------------------------------------------------- lining: closes the sleeves around the wrists
def open_rings(f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); k = f.max() + 1
    b = e[~np.isin(e[:, 0] * k + e[:, 1], e[:, 1] * k + e[:, 0])]
    nxt = dict(zip(b[:, 0].tolist(), b[:, 1].tolist())); out = []
    while nxt:
        a, c = next(iter(nxt.items())); r = [a]; del nxt[a]
        while c in nxt and c != a: r.append(c); c2 = nxt[c]; del nxt[c]; c = c2
        out.append(np.array(r))
    return out


rings = open_rings(F)
cuff = {}
for side in "lr":
    wr, el = (np.array(m["joints"][k + side]) for k in ("wr_", "el_"))
    r = min((x for x in rings if len(x) > 20), key=lambda x: np.linalg.norm(V[x].mean(0) - wr))
    h = hands[side]["V"]; ax = normalize(wr - el)
    if opt.get("cuffs"): V, cuff[side] = hem(V, F, r, wr, el, h, mm, f"{name} {side}"); continue
    start = V[r]; t = (start - wr) @ ax
    # the wrist's own cross-section gives the centre and the size of the inner end
    at_ = t.mean() - 14 * mm; sl = h[np.abs((h - wr) @ ax - at_) < 9 * mm]
    if len(sl) < 8: sl = h[np.argsort(np.abs((h - wr) @ ax - at_))[:24]]
    c = sl.mean(0); c = wr + (c - wr) - ax * ((c - wr) @ ax)
    rad = np.linalg.norm(sl - wr - ((sl - wr) @ ax)[:, None] * ax - (c - wr), axis=1).mean()
    d = start - wr - t[:, None] * ax - (c - wr); ln = np.linalg.norm(d, axis=1, keepdims=True); d = d / ln
    rows = [start]
    for back_, k in ((5 * mm, 0.25), (14 * mm, 0.75), (20 * mm, 1.15)):
        rows.append(c + d * (ln * (1 - k) + np.minimum(ln, rad * 0.8) * k if k < 1 else np.minimum(ln, rad * 0.6)) + ax * (np.minimum(t, t.mean() + 3 * mm) - back_)[:, None])
    n_ = len(r); v_ = np.vstack(rows); i_ = np.arange(4 * n_).reshape(4, n_); f_ = []
    for a_, b_ in zip(i_[:-1], i_[1:]):
        a2, b2 = np.roll(a_, -1), np.roll(b_, -1); f_ += [np.stack([a2, a_, b_], 1), np.stack([a2, b_, b2], 1)]
    cuff[side] = dict(V=v_, F=np.concatenate(f_), U=np.stack([np.tile(np.arange(n_) / n_, 4), np.repeat([0, 0.3, 0.7, 1.0], n_)], 1))

# ---------------------------------------------------------------- texture layout
def adjacency(f, n):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    a = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    return ((a + a.T) > 0).astype(float)


A = adjacency(F, len(V)); Sm = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
P = V.copy()
for _ in range(3): P = 0.5 * P + 0.5 * (Sm @ P)     # folds would otherwise split the layout into hundreds of islands
at = xatlas.Atlas(); at.add_mesh(P.astype(np.float32), F.astype(np.uint32), vertex_normals(P, F).astype(np.float32))
co = xatlas.ChartOptions(); co.max_cost = 4; co.max_iterations = 3
at.generate(co, xatlas.PackOptions())
vm, fi, uv = at[0]; vm = vm.astype(np.int64); fi = fi.astype(np.int64); uv = uv.astype(np.float64) * [at.width, at.height]


def islands(f, n):
    _, l = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(n, n)), directed=False)
    return l


def areas(p, f):
    a, b = p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]
    if p.shape[1] == 2: return 0.5 * np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])
    return 0.5 * np.linalg.norm(np.cross(a, b), axis=1)


def fit_density(uv, f, p, dens):
    """Scales every island so that a metre of surface gets `dens` units of texture on average."""
    l = islands(f, len(uv)); lf = l[f[:, 0]]
    a3 = np.bincount(lf, areas(p, f) * dens[f].mean(1) ** 2, l.max() + 1); a2 = np.bincount(lf, areas(uv, f), l.max() + 1)
    return uv * np.sqrt(a3 / np.maximum(a2, 1e-12))[l][:, None]


x = V[vm]
q = to_face(x) / mm
facing = np.exp(-(((q[:, 0] / 75) ** 2 + ((q[:, 1] + 35) / 85) ** 2 + (np.minimum(q[:, 2] + 25, 0) / 45) ** 2) ** 2))
skull = np.clip(1.5 - np.linalg.norm(x - (np.array(m["head"]["ear"]) + R[:, 1] * 0.03), axis=1) / 0.14, 0, 1)
legs = np.clip((0.0 - x[:, 1]) / 0.25, 0, 1)
dens = 1 + 1.45 * facing + 0.45 * skull * (1 - facing) - 0.22 * legs
uv = fit_density(uv, fi, x, dens)
hl = hands["l"]
hd = fit_density(hl["U"], hl["F"], hl["V"], np.full(len(hl["V"]), 1.15))
unit = np.sqrt(areas(uv, fi).sum())
quad = lambda w, h: (np.array([[0, 0], [w, 0], [w, h], [0, h]], float) * unit, np.array([[0, 1, 2], [0, 2, 3]]))
extra = [quad(0.085, 0.05), quad(0.085, 0.022), quad(0.02, 0.02)]
if opt.get("cuffs"): extra = extra[:2] + [quad(0.085, 0.03)] * 2
po = xatlas.PackOptions(); po.resolution = 2048; po.padding = 5; po.bilinear = True; po.blockAlign = False
best = None
lo, hi_ = 900.0, 1900.0
for _ in range(8):                                   # largest density that still fits a square picture
    po.texels_per_unit = (lo + hi_) / 2
    pk = xatlas.Atlas()                              # one atlas cannot be packed twice, the library hangs
    for u, f in [(uv, fi), (hd, hl["F"])] + extra: pk.add_uv_mesh((u / unit).astype(np.float32), f.astype(np.uint32))
    pk.generate(xatlas.ChartOptions(), po)
    if pk.atlas_count == 1 and max(pk.width, pk.height) <= 2048: best = [pk.get_mesh(i) for i in range(2 + len(extra))]; size = (pk.width, pk.height); lo = po.texels_per_unit
    else: hi_ = po.texels_per_unit
out = {}
wh = np.array(size, float) / 2048
vb, fb, ub = best[0]; body = vm[vb.astype(np.int64)]
fb, ub = fb.astype(np.int64), ub.astype(np.float64) * wh
# xatlas does not place triangles of less than a square millimetre: their corners lie in different islands, and the bake would draw them as
# lines across the whole picture. They get corners of their own, all on the spot of their shortest side.
long_ = np.stack([np.linalg.norm(ub[fb[:, i]] - ub[fb[:, (i + 1) % 3]], axis=1) * 2048 for i in range(3)], 1); true_ = np.stack([np.linalg.norm(V[body][fb[:, i]] - V[body][fb[:, (i + 1) % 3]], axis=1) / mm for i in range(3)], 1)
stray = np.nonzero((long_.max(1) > 60) & (long_.max(1) > 8 * true_.max(1) * np.median(long_ / np.maximum(true_, 1e-6))))[0]
for t in stray:
    c = ub[fb[t, long_[t].argmin()]]; ub = np.vstack([ub, c, c + [0.3 / 2048, 0], c + [0, 0.3 / 2048]]); body = np.append(body, body[fb[t]]); fb[t] = np.arange(len(ub) - 3, len(ub))
if opt.get("cuffs"):                                                       # others get no place at all and would show the corner of the picture: they take the colour beside them
    lost = (np.abs(ub[fb]) * 2048 < 0.5).all((1, 2)); place = np.full((len(V), 2), np.nan); place[body[fb[~lost]]] = ub[fb[~lost]]
    for t in np.nonzero(lost)[0]:
        c = place[body[fb[t]]]; c = c[np.isfinite(c[:, 0])]
        if len(c): ub = np.vstack([ub, c[0], c[0] + [0.3 / 2048, 0], c[0] + [0, 0.3 / 2048]]); body = np.append(body, body[fb[t]]); fb[t] = np.arange(len(ub) - 3, len(ub))
out.update(body_src=body, body_F=fb, body_U=ub)
vh, fh, uh = best[1]; vh = vh.astype(np.int64)
hand_uv = uh.astype(np.float64) * wh
def rect(b, u):
    """Maps 0..1 coordinates into the packed rectangle, keeping its rotation."""
    v, _, r = b; r = r.astype(np.float64) * wh; c = np.zeros((4, 2)); c[v.astype(int)] = r
    return c[0] + u[:, :1] * (c[1] - c[0]) + u[:, 1:] * (c[3] - c[0])
out.update(mouth_V=from_face(mouth), mouth_F=mf, mouth_U=rect(best[2], mu), teeth_V=from_face(teeth), teeth_F=tf, teeth_U=rect(best[3], tu), teeth_rect=rect(best[3], np.array([[0, 0], [1, 0], [0, 1.0]])), mouth_rect=rect(best[2], np.array([[0, 0], [1, 0], [0, 1.0]])))
for side in "lr":
    c = cuff[side]; own = best[-1] if side == "r" else best[4]
    out.update({f"cuff_{side}_V": c["V"], f"cuff_{side}_F": c["F"], f"cuff_{side}_U": rect(own, c["U"])})
    if "N" in c: out.update({f"cuff_{side}_N": c["N"], f"cuff_{side}_edge": c["edge"], f"cuff_{side}_rect": rect(own, np.array([[0, 0], [1, 0], [0, 1.0]]))})
out["cuff_rect"] = rect(best[4], np.array([[0, 0], [1, 0], [0, 1.0]]))
for side in "lr":
    h = hands[side]
    # both hands share one texture; the generic body is symmetric, so vertices match by mirrored texture position
    if side == "l": src = vh
    else:
        a = hands["l"]; mir = lambda k: k
        from scipy.spatial import cKDTree
        restl = (a["V"] - a["V"].mean(0)); 
        # match through the rest geometry: mirror x of the original mesh
        Pl, Pr = (hp[np.unique(hi[((hw * (np.array([finger(x, s) for x in jn])[hj] | (hj == jn.index('lowerarm_' + s)))).sum(1)[hi] > 0.5).all(1)])] for s in "lr")
        d, near_ = cKDTree(Pr * [-1, 1, 1] + hu[np.isin(np.arange(len(hp)), [])].sum() * 0).query(Pl)
        # vertices on texture seams coincide in space, texture coordinates decide between them
        cand = cKDTree(Pr * [-1, 1, 1]).query(Pl, k=6)
        ul, ur = a["U"], h["U"]
        ofs = np.median(ur[near_] - ul, axis=0)
        pick = np.empty(len(Pl), int)
        for i in range(len(Pl)):
            c = cand[1][i][cand[0][i] < d[i] + 1e-4]
            pick[i] = c[0] if len(c) == 1 else c[np.argmin(np.abs(np.abs(ur[c] - 0.5) - np.abs(ul[i] - 0.5)).sum(1))]
        src = pick[vh]
        out["hand_mirror_err"] = d.max()
    tri = fh.astype(np.int64)
    if side == "r": tri = tri[:, [0, 2, 1]]
    out.update({f"hand_{side}_V": h["V"][src], f"hand_{side}_F": tri, f"hand_{side}_J": h["J"][src], f"hand_{side}_W": h["W"][src]})
out["hand_U"] = hand_uv; out["hand_srcU"] = hl["U"][vh]
np.savez(f"{WORK}/{name}_mesh2.npz", V=V, F=F, upper=upper, lower=lower, lip_x=xs, lip_y=ly, O=O, R=R, mm=mm, **out)
nb = len(body) + 2 * len(vh) + len(mouth) + len(teeth) + sum(len(c["V"]) for c in cuff.values()); nt = len(fb) + 2 * len(fh) + len(mf) + len(tf) + sum(len(c["F"]) for c in cuff.values())
if len(stray): print(f"{name:9s} {len(stray)} triangles without a place in the layout put next to their neighbours")
print(f"{name:9s} lip path {n} vertices, line moved up to {moved:.1f} mm, flipped {flips} | islands {islands(fi, len(vm)).max() + 1} | layout {size} at {lo:.0f} | vertices {nb} triangles {nt} | hand mirror error {out['hand_mirror_err']:.5f}")
