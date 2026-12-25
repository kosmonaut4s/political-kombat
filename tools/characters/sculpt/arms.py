"""Step 3e: frees the arms from the trunk.

The sculpt is one closed skin. Where an upper arm lies against the jacket the generator has drawn no surface at all: the skin runs from the
sleeve straight on to the ribs, and as soon as the arm is raised a web of cloth spans from the elbow to the waist. A graph cut finds the
groove between arm and trunk. Below the armpit both sides are taken apart along it, the fillet goes, and arm and trunk are closed separately
over a curve that runs through the armpit.
Usage: arms.py <id>          (after fit.mjs, before reduce.py)
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import maxflow
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree
from holes import close, fair, loops
from lib import WORK, Ray, bilinear, normalize, vertex_normals

name = sys.argv[1]
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json"))).get(name, {}).get("free", {})
d = np.load(f"{WORK}/{name}_mesh.npz"); V, F, W = d["V"].astype(np.float64), d["F"], d["W"]; N = vertex_normals(V, F)
rig = json.load(open(f"{WORK}/{name}_rig.json")); unit = rig["unit"]; at = {b["name"]: np.array(b["bind"]).reshape(4, 4).T[:3, 3] for b in rig["bones"]}
X = (V - [0, rig["ground"], 0]) * unit; big = rig["height"] / 1.75; cm = 0.01 * big
PIT = opt.get("pit", 11.5) * cm                                                                  # below the shoulder joint: here the sleeve stays sewn on
HINTS = opt.get("hints", [])                                                                      # [side, "arm" or "trunk", [x, y, z, azimuth, elevation], outline]: what a view shows inside an outline, millimetres above the floor
FILLET, RISE = opt.get("fillet", 0.9) * cm, opt.get("rise", 0.25)                                 # width of the strip that goes with the seam; height of the curve through the armpit
EVEN = opt.get("even", 0.8) * cm                                                                  # so much of the cloth along the seam is evened out with the patch: what is left of the fillet would stand off as a ledge
gone = np.zeros(len(F), bool); before = f"{WORK}/{name}_drop.npy"
if os.path.exists(before): gone |= np.load(before)
first_ = np.full(len(V), -1); first_[W[::-1]] = np.arange(len(W))[::-1]; paint = np.load(f"{WORK}/{name}_color.npy"); tone = {}
whole_ = None; drop = np.zeros(len(F), bool); kind = []; pits = []; side_of = np.zeros(len(V), np.int8)
spine = np.stack([at[k] for k in ("pelvis", "spine_01", "spine_02", "spine_03", "neck_01")])
middle = lambda y: np.stack([np.interp(y, spine[:, 1], spine[:, k]) for k in range(3)], 1)


def along(p, s):
    """Way along the arm from the shoulder and the foot point on its bones."""
    best = np.full(len(p), np.inf); foot = np.zeros((len(p), 3)); t = np.zeros(len(p)); off = 0.0
    for a, b in ((at[f"upperarm_{s}"], at[f"lowerarm_{s}"]), (at[f"lowerarm_{s}"], at[f"hand_{s}"])):
        ln = np.linalg.norm(b - a); u = (b - a) / ln; k = (p - a) @ u; c = a + np.clip(k, 0, ln)[:, None] * u; r = np.linalg.norm(p - c, axis=1); m = r < best
        best[m], foot[m], t[m] = r[m], c[m], off + (np.clip(k, 0, ln) if off else np.minimum(k, ln))[m]; off += ln
    return t, best, foot


def sleeve(s, solid):
    """Middle and radius of the sleeve. The bone lies closer to one side of the cloth, so circles are laid through what is seen from inside."""
    ts, mids, rad = [], [], []; off = 0.0
    for a, b in ((at[f"upperarm_{s}"], at[f"lowerarm_{s}"]), (at[f"lowerarm_{s}"], at[f"hand_{s}"])):
        ln = np.linalg.norm(b - a); u = (b - a) / ln
        for k in np.linspace(0.45, 0.92, 9) if not off else np.linspace(0.12, 0.8, 9):
            o = a + u * ln * k; w = o - middle(o[None, 1])[0]; w[1] = 0; w = normalize(w); w = normalize(w - (w @ u) * u); v = np.cross(u, w); ph = np.radians(np.arange(-180, 180, 5)); dr = np.cos(ph)[:, None] * w + np.sin(ph)[:, None] * v
            h, _, _, t = solid.cast(np.tile(o, (len(ph), 1)), dr, np.full(len(ph), 12 * cm)); t = np.where(h >= 0, t, 9.0); go = []
            for sg in (1, -1):                                                               # from the outer side both ways, until the surface runs away
                last = np.median(t[34:39])
                for j in range(0 if sg > 0 else 1, 30):
                    x = t[(36 + sg * j) % 72]
                    if x > 1.35 * last or x > 9.5 * cm: break
                    go.append((36 + sg * j) % 72); last = 0.6 * last + 0.4 * x
            if len(go) < 16: continue
            q = np.stack([np.cos(ph[go]), np.sin(ph[go])], 1) * t[go][:, None]; M = np.c_[2 * q, np.ones(len(q))]; x = np.linalg.lstsq(M, (q ** 2).sum(1), rcond=None)[0]; ts.append(off + ln * k); mids.append(x[0] * w + x[1] * v); rad.append(np.sqrt(x[2] + x[0] ** 2 + x[1] ** 2))
        off += ln
    ts, mids, rad = np.array(ts), np.array(mids), np.array(rad); ok = np.abs(rad - np.median(rad)) < 0.5 * np.median(rad)
    if os.environ.get("LOOK"): print("  radius", " ".join(f"{a * 100:.0f}:{b * 100:.1f}/{np.linalg.norm(c) * 100:.1f}{'' if d else '!'}" for a, b, c, d in zip(ts, rad, mids, ok)))
    line = lambda y, x: np.stack([np.interp(x, ts[ok], np.convolve(np.pad(z[ok], 1, "edge"), [0.25, 0.5, 0.25], "valid")) for z in np.atleast_2d(y.T)], -1)
    return lambda t: (line(mids, t), line(rad[:, None], t)[..., 0])


for s in "lr":
    t_, best, foot = along(X, s); upper = np.linalg.norm(at[f"lowerarm_{s}"] - at[f"upperarm_{s}"])
    ids = np.nonzero((best < 19 * cm) & (X[:, 1] < at["neck_01"][1]))[0]; loc = np.full(len(V), -1); loc[ids] = np.arange(len(ids)); inside = (loc[F] >= 0).all(1) & ~gone; g = loc[F[inside]]; n = len(ids)
    mid_, size = sleeve(s, Ray(X[ids], g))(t_[ids]); p, nr, t, c = X[ids], N[ids], t_[ids], foot[ids] + mid_; r = np.linalg.norm(p - c, axis=1)
    e = np.unique(np.sort(np.concatenate([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0); A = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); S = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    soft = nr.copy()
    for _ in range(3): soft = normalize(0.5 * soft + 0.5 * (S @ soft))
    out = c - middle(c[:, 1]); out[:, 1] = 0; out = normalize(out); ray = (p - c) / np.maximum(r, 1e-6)[:, None]; away = (ray * soft).sum(1)
    # ---- what is arm: its outer side for certain, the middle of the trunk for certain not; in between the border looks for a groove
    sure = (t > 0.35 * upper) & ((ray * out).sum(1) > 0.45) & (away > 0.45) & (r < 1.6 * size); mid = p - middle(p[:, 1]); lateral = (mid * out).sum(1)
    trunk = (lateral < 7 * cm) & (r > 1.5 * size) | (t < -2 * cm) | (r > 2.6 * size)
    cost = np.clip(away, -1, 1) * np.clip((1.3 * size - r) / (0.25 * size), 0, 1) * 1.2 - np.clip((r - 1.15 * size) / (0.3 * size), 0, 1) * 1.0; cost[sure] = 60; cost[trunk & ~sure] = -60
    for _, what, (cx, cy, cz, az, el), poly in [h for h in HINTS if h[0] == s]:
        a, b = np.radians([az, el]); fw = -np.array([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)]); rt = normalize(np.cross(fw, [0, 1, 0])); q = p * 1000 - [cx, cy, cz]; xy = np.stack([q @ rt + cx * np.cos(a) - cz * np.sin(a), q @ np.cross(rt, fw) + cy], 1).astype(np.float32); poly = np.array(poly, np.float32)
        k = np.nonzero(((xy > poly.min(0)) & (xy < poly.max(0))).all(1))[0]; k = k[[cv2.pointPolygonTest(poly, (float(x), float(y)), False) >= 0 for x, y in xy[k]]]; whole_ = whole_ or Ray(X, F[~gone]); k = k[whole_.cast(p[k] - fw * 0.002, np.tile(-fw, (len(k), 1)))[0] < 0]; cost[k] = 60 if what == "arm" else -60
    u = p[e[:, 1]] - p[e[:, 0]]; ln = np.linalg.norm(u, axis=1); groove = np.clip(((soft[e[:, 0]] - soft[e[:, 1]]) * u).sum(1) / np.maximum(ln, 1e-9), -1, 1)
    w = 6.0 / (1 + np.exp(12 * (groove - 0.16))) + 0.15
    G = maxflow.Graph[float](n, len(e)); G.add_nodes(n); G.add_edges(e[:, 0].astype(np.int64), e[:, 1].astype(np.int64), w, w); G.add_grid_tedges(np.arange(n), np.maximum(cost, 0), np.maximum(-cost, 0)); G.maxflow(); arm = ~G.get_grid_segments(np.arange(n))
    for want in (True, False):                                                               # islands join what surrounds them
        k = np.nonzero(arm == want)[0]; _, l = connected_components(A[k][:, k], directed=False); touch = np.bincount(l, (A @ (arm != want).astype(float))[k]) > 0; arm[k[(np.bincount(l)[l] < 4000) & (touch[l] | want)]] = not want
    mixed = arm[g].any(1) & ~arm[g].all(1); line = np.unique(g[mixed]); print(f"{name} {s}: sleeve radius {size.min() * 100:.1f} to {size.max() * 100:.1f} cm, {int(arm.sum())} of {n} points are arm, border {len(line)} points from {t[line].min() * 100:.1f} to {t[line].max() * 100:.1f} cm below the shoulder (elbow {upper * 100:.1f})")
    side_of[ids[arm]] = 1 if s == "l" else 2
    rgb = bilinear(paint, d["U"][first_[ids[sure]]].astype(np.float64)); lum = rgb @ [0.3, 0.59, 0.11]; tone[s] = np.median(rgb[lum >= np.percentile(lum, 60)], 0).tolist()
    # ---- the seam below the armpit: only the piece around the shoulder is opened, the wrist belongs to reduce.py
    mt = t[g].max(1); seam = mixed & (mt > PIT) & (mt < upper + 0.5 * (t.max() - upper))
    _, l = connected_components(coo_matrix((np.ones(2 * seam.sum()), (np.r_[g[seam][:, 0], g[seam][:, 1]], np.r_[g[seam][:, 1], g[seam][:, 2]])), shape=(n, n)), directed=False); l = l[g[seam][:, 0]]
    fine = np.bincount(l) >= 60; first = np.full(len(fine), np.inf); np.minimum.at(first, l, mt[seam]); fine &= first < upper          # a wide cuff is no seam
    seam[np.nonzero(seam)[0][~fine[l]]] = False; print("  seam", [(int(c), round(float(a) * 100, 1), round(float(mt[seam].max()) * 100, 1)) for c, a, ok_ in zip(np.bincount(l), first, fine) if ok_])
    # the fillet goes with it, close to the armpit less and less of it
    ew = np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1) + 1e-9; way = dijkstra(coo_matrix((ew, (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(), directed=False, indices=np.unique(g[seam]), min_only=True, limit=2 * cm)
    wide = FILLET * np.clip((t - PIT) / (4 * cm), 0, 1); cutv = (way < wide) & (t > PIT); taken = cutv[g].any(1) | seam; whole = np.nonzero(inside)[0]; drop[whole[taken]] = True
if os.environ.get("LOOK"): np.savez(f"{WORK}/{name}_armlook.npz", side=side_of)

# ---------------------------------------------------------------- close both sides
near = np.zeros(len(V), bool); near[np.unique(F[drop])] = True; hop = np.isfinite(cKDTree(V[near]).query(V, distance_upper_bound=4 * cm / unit)[0]); f = F[~drop & ~gone & hop[F].all(1)]; f0 = len(f); v = V.copy(); step = 4 * cm / 10 / unit
outer = set(np.unique(F[hop[F].any(1) & ~hop[F].all(1)]).tolist()); lost = set(np.unique(F[gone]).tolist()) if gone.any() else set()
for ring in loops(f):
    k = np.array([x in outer or x in lost for x in ring.tolist()]); hem = ring; flat = []
    if k.mean() > 0.2 or not near[ring].any(): continue
    h = side_of[ring] > 0; turn = np.nonzero(h != np.roll(h, 1))[0]; print(f"  ring of {len(ring)} points, {len(turn)} changes, {h.mean():.0%} arm")
    if len(turn) == 0: parts = [ring]
    else:
        # from the front of the armpit down, around the arm and up to its back: the two longest pieces are the sides, what is left of short changes joins them
        while len(turn) > 2:
            ln = np.diff(np.r_[turn, turn[0] + len(ring)]); i = ln.argmin(); a, c = turn[i], ln[i]; h[(a + np.arange(c)) % len(ring)] ^= True; turn = np.nonzero(h != np.roll(h, 1))[0]
        ring = np.roll(ring, -turn[0]); h = np.roll(h, -turn[0]); k = turn[1] - turn[0]; pit = [None, None]; parts = []
        # the curve through the armpit rises towards the shoulder; both patches share it
        a, b = v[ring[k - 1]] * 0.5 + v[ring[k]] * 0.5, v[ring[-1]] * 0.5 + v[ring[0]] * 0.5; s = "l" if side_of[ring][h].max() == 1 else "r"; S_ = at[f"upperarm_{s}"] / unit + [0, rig["ground"], 0]; up = S_ - (a + b) / 2; up = up - (up @ normalize(b - a)) * normalize(b - a)
        steps = max(4, int(np.linalg.norm(b - a) / step)); x = np.arange(1, steps)[:, None] / steps; arch = a + (b - a) * x + up * RISE * 4 * x * (1 - x); new = np.arange(len(v), len(v) + steps - 1); v = np.vstack([v, arch]); pits.append(arch); parts = [np.r_[ring[:k], new], np.r_[ring[k:], new[::-1]]]
        print(f"  armpit {np.linalg.norm(b - a) * unit * 100:.1f} cm wide")
    for r in parts:
        own = side_of[r[r < len(V)]].max() > 0; c = len(f); v, f, new = close(v, f, r, step); kind += [5 if own else 4] * (len(f) - c); flat.append(new); print(f"  {'arm' if own else 'trunk'} closed with {len(r)} border points and {len(new)} inside")
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); way = dijkstra(coo_matrix((np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1) + 1e-9, (e[:, 0], e[:, 1])), shape=(len(v), len(v))).tocsr(), directed=False, indices=hem, min_only=True, limit=EVEN / unit)
    band = np.nonzero(np.isfinite(way[:len(V)]))[0]; band = band[~np.isin(band, list(outer))]; was = v[band]; v = fair(v, f, np.r_[band, np.concatenate(flat)]); print(f"  {len(band)} points along the seam evened out by up to {np.linalg.norm(v[band] - was, axis=1).max() * unit * 1000:.1f} mm")
moved = np.nonzero((v[:len(V)] != V).any(1))[0]
np.savez(f"{WORK}/{name}_arms.npz", drop=drop, moved=moved, place=v[moved], pit=np.vstack(pits) if pits else np.zeros((0, 3)), V=v[len(V):], F=f[f0:], kind=np.array(kind, int), side=side_of, color=np.mean([tone["l"], tone["r"]], 0))
print(f"{name}: {int(drop.sum())} triangles taken out, {len(f) - f0} put in, cloth {np.mean([tone['l'], tone['r']], 0).round()}")
