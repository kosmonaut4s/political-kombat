"""Step 1b for a figure that was delivered without colours: paints colour and roughness (after refine.py).

Materials: paint_<id>.json names some areas of every material as seen from given directions. From there the materials spread over
the surface. Creases of the relief are expensive to cross, so they meet where the sculptor parted them.
Colours: every material has its own recipe (skin with redness, stubble and pores, hair and brows as strands along the relief, cloth with
weave, folds and seams), darkened where the figure shades itself. The delivered relief decides where beard, strands and creases are.
Usage: paint.py <id> [materials]          "materials" only shows the areas in signal colours
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from numba import njit, prange
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from lib import WORK, Ray, bilinear, interp, normalize, raster
from skimage.color import lab2rgb, rgb2lab

name = sys.argv[1]; only = "materials" in sys.argv[2:]
plan = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f"paint_{name}.json")))
d = np.load(f"{WORK}/{name}_mesh.npz"); V, F, U, I = d["V"].astype(np.float64), d["F"], d["U"].astype(np.float64), d["I"]; relief = np.load(f"{WORK}/{name}_normal.npy")
ground = V[:, 1].min(); mm = float(d["mm"]) if "mm" in d.files else (V[:, 1].max() - ground) / 1830; Q = (V - [0, ground, 0]) / mm          # millimetres above the floor
SIZE = 2048


def surface(size, pick=None):
    """Everything known about the texels of a picture of this size: texel, triangle, place, normal of the surface, normal with relief."""
    ti, bc = raster(U, I if pick is None else I[pick], size, size); ys, xs = np.nonzero(ti >= 0); t = ti[ys, xs].astype(np.int64); u, v = bc[ys, xs].astype(np.float64).T; del ti, bc
    if pick is not None: t = pick[t]
    if pick is not None: return ys, xs, interp(Q, F, t, u, v).astype(np.float32), normalize(interp(d["N"].astype(np.float64), I, t, u, v)).astype(np.float32), interp(U, I, t, u, v)
    pos = interp(Q, F, t, u, v); n = normalize(interp(d["N"].astype(np.float64), I, t, u, v)); c = I[t]
    e1, e2 = Q[F[t, 1]] - Q[F[t, 0]], Q[F[t, 2]] - Q[F[t, 0]]; d1, d2 = U[c[:, 1]] - U[c[:, 0]], U[c[:, 2]] - U[c[:, 0]]; a, b = np.cross(e2, n), np.cross(n, e1); T, B = a * d1[:, :1] + b * d2[:, :1], a * d1[:, 1:] + b * d2[:, 1:]
    s = 1 / np.sqrt(np.maximum(np.maximum((T * T).sum(1), (B * B).sum(1)), 1e-30))[:, None]; m = bilinear(relief, interp(U, I, t, u, v)) / 127.5 - 1; full = normalize(T * s * m[:, :1] - B * s * m[:, 1:2] + n * m[:, 2:])
    return ys, xs, t, pos.astype(np.float32), n.astype(np.float32), full.astype(np.float32)


ys, xs, tri, pos, flat, full = surface(SIZE); num = np.full((SIZE, SIZE), -1, np.int64); num[ys, xs] = np.arange(len(ys))

# ---------------------------------------------------------------- neighbours: in the picture, and across the borders of its charts
pairs = []
for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
    y2, x2 = ys + dy, xs + dx; ok = (y2 < SIZE) & (x2 >= 0) & (x2 < SIZE); i = np.nonzero(ok)[0]; j = num[y2[ok], x2[ok]]; k = j >= 0; i, j = i[k], j[k]; k = np.linalg.norm(pos[i] - pos[j], axis=1) < 3.0; pairs.append(np.stack([i[k], j[k]], 1))
deg = np.bincount(np.concatenate(pairs).ravel(), minlength=len(ys)); rim = np.nonzero(deg < 8)[0]
dist, j = cKDTree(pos[rim]).query(pos[rim], k=9, distance_upper_bound=1.9); i = np.repeat(np.arange(len(rim)), 9).reshape(dist.shape); ok = np.isfinite(dist) & (i < j); i, j = rim[i[ok]], rim[j[ok]]; k = ((flat[i] * flat[j]).sum(1) > -0.3) & (np.hypot(ys[i] - ys[j], xs[i] - xs[j]) > 1.6); pairs.append(np.stack([i[k], j[k]], 1))
i, j = np.concatenate(pairs).T; step = pos[j] - pos[i]; way = np.maximum(np.linalg.norm(step, axis=1), 0.15); bend = ((full[j] - full[i]) * step).sum(1) / np.maximum(way, 0.5) ** 2          # below zero: a crease
cost = way * (1 + 400 * np.clip(-bend - 0.10, 0, 1.0) ** 2); graph = coo_matrix((cost, (i, j)), shape=(len(ys), len(ys))).tocsr()

# ---------------------------------------------------------------- materials
kinds = []; ray = Ray(Q, F); seeds, seed_kind = [], []
def kind(k):
    if k not in kinds: kinds.append(k)
    return kinds.index(k)
def look(view, pts):
    """Texels that lie under the points of a view (way to the right through the origin, height)."""
    cx, cy, cz, az, el = plan["views"][view]; a, e = np.radians([az, el]); f = -np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)]); r = normalize(np.cross(f, [0, 1, 0])); u_ = np.cross(r, f); c = np.array([cx, cy, cz], float); pts = np.asarray(pts, float)
    o = c + (pts[:, :1] - (cx * np.cos(a) - cz * np.sin(a))) * r + (pts[:, 1:] - cy) * u_ - f * 3000; p, u, v, _ = ray.cast(o, np.tile(f, (len(o), 1))); k = p >= 0; q = interp(U, I, p[k], u[k], v[k]) * SIZE; n = num[np.clip(q[:, 1].astype(int), 0, SIZE - 1), np.clip(q[:, 0].astype(int), 0, SIZE - 1)]; return n[n >= 0]
def inside(poly, step=1.0):
    p = np.asarray(poly, float); lo, hi = p.min(0), p.max(0); g = np.stack(np.meshgrid(np.arange(lo[0], hi[0] + step, step), np.arange(lo[1], hi[1] + step, step)), -1).reshape(-1, 2); return g[np.array([cv2.pointPolygonTest(p.astype(np.float32), (float(x), float(y)), False) >= 0 for x, y in g])]
for k, view, poly in plan["seeds"]: n = np.unique(look(view, inside(poly, 1.0 if "front" not in view and "side" not in view and "behind" not in view else 4.0))); seeds.append(n); seed_kind.append(np.full(len(n), kind(k)))
for k, top in plan.get("below", []): n = np.nonzero(pos[:, 1] < top)[0][::7]; seeds.append(n); seed_kind.append(np.full(len(n), kind(k)))
seeds, seed_kind = np.concatenate(seeds), np.concatenate(seed_kind); double = np.full(len(ys), -1); double[seeds] = seed_kind; clash = (double[seeds] != seed_kind).sum()
far, _, src = dijkstra(graph, directed=False, indices=np.unique(seeds), min_only=True, return_predecessors=True); label = np.where(src >= 0, double[np.maximum(src, 0)], kinds.index("suit")); print(f"{name}: {len(ys)} texels, {len(cost)} links, {len(seeds)} seeds ({clash} contradict each other), unreached {(src < 0).sum()}; " + ", ".join(f"{k} {(label == n).mean():.1%}" for n, k in enumerate(kinds)))
# borders become smooth lines: every texel takes the majority of its surroundings, creases keep them apart
bond = np.exp(-(cost / 1.6) ** 2 / 2).astype(np.float32); bond = coo_matrix((np.r_[bond, bond, np.ones(len(ys), np.float32)], (np.r_[i, j, np.arange(len(ys))], np.r_[j, i, np.arange(len(ys))])), shape=(len(ys), len(ys))).tocsr(); bond = bond.multiply(1 / np.asarray(bond.sum(1))).tocsr().astype(np.float32)
for _ in range(3):
    vote = np.eye(len(kinds), dtype=np.float32)[label]
    for _ in range(7): vote = bond @ vote
    label = vote.argmax(1)
np.savez(f"{WORK}/{name}_paint.npz", ys=ys.astype(np.int16), xs=xs.astype(np.int16), label=label.astype(np.int8), kinds=np.array(kinds), pos=pos, flat=flat, full=full)
if only:
    tone = np.array([[230, 175, 150], [120, 85, 50], [60, 80, 150], [240, 240, 245], [230, 190, 40], [200, 60, 200], [90, 40, 30], [40, 160, 90]], float); pic = np.zeros((SIZE, SIZE, 3), np.uint8); pic[ys, xs] = tone[[["skin", "hair", "suit", "shirt", "tie", "watch", "shoe", "sock"].index(k) for k in kinds]][label]
    f = ndimage.distance_transform_edt(num < 0, return_distances=False, return_indices=True); np.save(f"{WORK}/{name}_color.npy", pic[f[0], f[1]]); sys.exit()

# ---------------------------------------------------------------- what the relief tells: self shadow, creases, strands, stubble
N_ = len(ys); near = np.exp(-(way / 1.6) ** 2 / 2).astype(np.float32); near = coo_matrix((np.r_[near, near, np.ones(N_, np.float32)], (np.r_[i, j, np.arange(N_)], np.r_[j, i, np.arange(N_)])), shape=(N_, N_)).tocsr(); near = near.multiply(1 / np.asarray(near.sum(1))).tocsr().astype(np.float32)
def smooth(a, n):
    """Blur over the surface, about 0.8 mm times the square root of n."""
    for _ in range(n): a = near @ a
    return a
def curve(n): return (np.bincount(i, b_ := ((n[j] - n[i]) * step).sum(1) / np.maximum(way, 0.5) ** 2, N_) + np.bincount(j, b_, N_)) / np.maximum(np.bincount(i, minlength=N_) + np.bincount(j, minlength=N_), 1)
def ramp(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
fine_, broad = smooth(curve(full).astype(np.float32), 1), smooth(curve(normalize(smooth(full, 14))).astype(np.float32), 3)          # positive on ridges, negative in creases
rng = np.random.default_rng(5); nv = normalize(np.stack([np.bincount(F.ravel(), np.repeat(np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]])[:, k], 3), len(Q)) for k in range(3)], 1)); t1 = normalize(np.cross(nv, np.where(np.abs(nv[:, :1]) < 0.8, [[1.0, 0, 0]], [[0, 1.0, 0]]))); t2 = np.cross(nv, t1); shut = np.zeros(len(Q)); RAYS, REACH = 36, 60.0          # short, so that no shadow of the arms stays on the trunk
for k in range(RAYS):
    r_, a_ = np.sqrt((k + rng.random(len(Q))) / RAYS), 2 * np.pi * (k * 0.618034 + rng.random(len(Q)) / 6); w_ = t1 * (r_ * np.cos(a_))[:, None] + t2 * (r_ * np.sin(a_))[:, None] + nv * np.sqrt(1 - r_ * r_)[:, None]
    p_, _, _, far_ = ray.cast(Q + nv * 0.8, w_, np.full(len(Q), REACH)); shut += np.where(p_ >= 0, 1 - np.minimum(far_, REACH) / REACH, 0) / RAYS
ti, bc = raster(U, I, SIZE, SIZE); open_ = smooth(1 - interp(shut[:, None], F, tri, *bc[ys, xs].astype(np.float64).T)[:, 0].astype(np.float32), 5); open_ = np.clip(open_ / np.percentile(open_, 80), 0, 1); del ti, bc

body = np.isin(label, [kinds.index("skin"), kinds.index("hair")]) & (pos[:, 1] > 1480); own = np.full(N_, -1); own[body] = np.arange(body.sum()); k = body[i] & body[j]; hi, hj, hs, hw = own[i[k]], own[j[k]], step[k] / way[k, None], way[k]; B_ = body.sum(); fb = full[body]
g_ = ((fb[hj] - fb[hi]) ** 2).sum(1) / hw ** 2; ten = np.stack([(np.bincount(hi, v_ := g_ * hs[:, a] * hs[:, b], B_) + np.bincount(hj, v_, B_)) for a, b in ((0, 0), (0, 1), (0, 2), (1, 1), (1, 2), (2, 2))], 1).astype(np.float32); nb = near[body][:, body]
for _ in range(30): ten = nb @ ten
ev, vec = np.linalg.eigh(ten[:, [0, 1, 2, 1, 3, 4, 2, 4, 5]].reshape(-1, 3, 3).astype(np.float64)); lay = normalize(np.cross(vec[:, :, 2], flat[body])); lay *= np.where(lay[:, 1:2] > 0, -1, 1)          # strands run at right angles to the strongest change, written so that they point down
calm = normalize(nb @ (nb @ (nb @ (nb @ (nb @ (nb @ (nb @ (nb @ fb)))))))); rough_ = ((fb - calm) ** 2).sum(1).astype(np.float32)
for _ in range(14): rough_ = nb @ rough_
rough_ = np.sqrt(rough_)
g2 = coo_matrix((hw, (hi, hj)), shape=(B_, B_)).tocsr(); hair_ = label[body] == kinds.index("hair"); edge = np.zeros(B_, bool); k = hair_[hi] != hair_[hj]; edge[hi[k]] = edge[hj[k]] = True; rim_ = dijkstra(g2, directed=False, indices=np.nonzero(edge)[0], min_only=True, limit=40); rim_ = np.where(hair_, 1, -1) * np.minimum(rim_, 40).astype(np.float32)          # millimetres into the hair (below zero: into the skin)
for _ in range(4): rim_ = nb @ rim_
print(f"  relief read, stubble roughness {np.percentile(rough_[~hair_], [50, 80, 95]).round(3)}")

# ---------------------------------------------------------------- maps that every finer picture reads
near_ = ndimage.distance_transform_edt(num < 0, return_distances=False, return_indices=True); near_ = num[near_[0], near_[1]]
def sheet(a, inside=None):
    a = np.asarray(a, np.float32).reshape(len(a), -1)
    if inside is not None: w_ = np.zeros((N_, a.shape[1]), np.float32); w_[inside] = a; a = w_
    return a[near_]
vote = np.eye(len(kinds), dtype=np.float32)[label]
for _ in range(4): vote = bond @ vote
share = sheet(vote); facts = sheet(np.stack([fine_, broad, open_], 1)); strand = sheet(np.concatenate([(lay[:, :, None] * lay[:, None, :]).reshape(-1, 9)[:, [0, 1, 2, 4, 5, 8]], rough_[:, None], rim_[:, None]], 1), body)


@njit(cache=True)
def _hash(x, y, z, s):
    h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) & 0xFFFFFFFF; h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF; h = ((h ^ (h >> 16)) * 2246822519) & 0xFFFFFFFF; return ((h ^ (h >> 13)) & 0xFFFFFF) / 16777215.0


@njit(parallel=True, cache=True)
def comb(p, d, cell, reach, steps, seed):
    """Noise in space, averaged along a direction: reach 0 gives grain, a long reach gives strands."""
    out = np.empty(len(p), np.float32)
    for q in prange(len(p)):
        s = 0.0; wsum = 0.0
        for k in range(-steps, steps + 1):
            t = reach * k / max(steps, 1); w = 1.0 - abs(k) / (steps + 1.0); x = (p[q, 0] + d[q, 0] * t) / cell + 4096.0; y = (p[q, 1] + d[q, 1] * t) / cell + 4096.0; z = (p[q, 2] + d[q, 2] * t) / cell + 4096.0; a = int(np.floor(x)); b = int(np.floor(y)); c = int(np.floor(z)); x -= a; y -= b; z -= c; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z); v = 0.0
            for m in range(8): v += _hash(a + (m & 1), b + ((m >> 1) & 1), c + (m >> 2), seed) * (x if m & 1 else 1 - x) * (y if m & 2 else 1 - y) * (z if m & 4 else 1 - z)
            s += v * w; wsum += w
        out[q] = s / wsum
    return out


def grain(p, cell, seed, d=None, reach=0.0, steps=0): x = comb(p.astype(np.float64), np.zeros((len(p), 3)) if d is None else d.astype(np.float64), cell, reach, steps, seed); return (x - x.mean()) / max(x.std(), 1e-6)
def hollow(poly, xy, pad=6.0):
    """Signed distance (inside above zero) to an outline drawn on the face from the front."""
    c = np.asarray(poly, np.float32); out = np.full(len(xy), -pad, np.float32); k = np.nonzero(((xy > c.min(0) - pad) & (xy < c.max(0) + pad)).all(1))[0]; e0, e1 = c, np.roll(c, -1, 0); x, y = xy[k, 0], xy[k, 1]; best = np.full(len(k), 1e9, np.float32); ins = np.zeros(len(k), bool)
    for (ax, ay), (bx, by) in zip(e0, e1):
        t = np.clip(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / max((bx - ax) ** 2 + (by - ay) ** 2, 1e-9), 0, 1); best = np.minimum(best, (x - ax - t * (bx - ax)) ** 2 + (y - ay - t * (by - ay)) ** 2); cr = (ay > y) != (by > y); ins ^= cr & (x < (bx - ax) * (y - ay) / (by - ay if by != ay else 1e-9) + ax)
    out[k] = np.sqrt(best) * np.where(ins, 1, -1); return out
def spot(view, x, y): return pos[look(view, [[x, y]])[0]]
rgb = lambda *c: np.array(c, np.float32)
TONES = [(spot(v_, x, y), r_, np.array(o_, np.float32)) for v_, x, y, r_, *o_ in plan["tones"]]; BUTTONS = [(spot(v_, x, y), r_) for v_, x, y, r_ in plan["buttons"]]; front = spot("head", -5, 1690)[2] - 75


def skin(p, n, f, s, d):
    lab = np.tile(rgb(76.5, 16.0, 21.0), (len(p), 1)); q = np.maximum(-f[:, 0], 0)
    for c, r_, o_ in TONES: lab += np.exp(-((p - c) ** 2).sum(1) / r_ ** 2)[:, None] * o_
    lab[:, 0] += 0.9 * grain(p, 11, 1) + 0.7 * grain(p, 2.6, 2) + 0.9 * grain(p, 0.55, 3); lab[:, 1] += 0.8 * grain(p, 9, 4) + 0.7 * grain(p, 2.2, 5); lab[:, 2] += 0.5 * grain(p, 14, 6)
    crease = ramp(0.05, 0.45, q); fold = np.clip(-f[:, 1], 0, 0.12) / 0.12; lab += (crease * 9 + fold * 3)[:, None] * rgb(-1, 0.25, 0.05)
    x, y, z = p.T; ro = 118 + 5 * grain(p, 3, 7) - 10 * np.exp(-((p - TONES[9][0]) ** 2).sum(1) / 900); face = (z > front) & (y > 1500)
    # stubble: where the sculptor roughened the skin of cheeks, chin and upper lip
    limit = np.where(z < TONES[12][0][2] + 45, 1676, np.where(z < front + 20, 1642, 1626)); beard = ramp(0.060, 0.125, s[:, 6]) * ramp(-3, 3, limit - y) * ramp(1535, 1549, y) * ramp(-54, -46, p[:, 2]) * ramp(-0.5, -3.0, s[:, 7])
    lips = ramp(-1.3, 0.9, np.where(face, hollow(plan["lips"], p[:, :2]), -9)); beard *= 1 - lips
    k = np.nonzero(beard > 0.01)[0]; b = beard[k]; down = normalize(d[k] * 0.6 + rgb(0, -0.8, 0.45)); lab[k] += (b * 0.8)[:, None] * rgb(-7, -4.5, -5); fur = 0.6 * grain(p[k], 0.42, 8, down, 1.5, 4) + 0.55 * grain(p[k], 0.8, 9, down, 2.4, 4) + 0.35 * np.clip(-f[k, 0] / 0.2, -1.5, 1.5); a = ramp(-0.1, 1.0, fur + 0.5 * (b - 0.6)) * b * 0.72; tone = rgb(45, 9, 18) + grain(p[k], 1.3, 10)[:, None] * rgb(8, 1, 3); lab[k] += a[:, None] * (tone - lab[k]); ro[k] += b * 28
    lab += lips[:, None] * 0.78 * (rgb(60, 24, 17) + grain(p, 1.1, 11)[:, None] * rgb(1.6, 0.5, 0.3) - lab); ro = ro - lips * 12
    # brows: strokes that rise near the nose and fall towards the temples
    for side, poly in enumerate(plan["brows"]):
        c = np.asarray(poly, float); m = np.where(face, hollow(poly, p[:, :2]), -9); k = np.nonzero(m > -5)[0]
        if not len(k): continue
        t = np.clip(np.abs(p[k, 0] - c[0, 0]) / np.ptp(c[:, 0]), 0, 1); a = np.radians(62 - 85 * t); sg = -1 if side == 0 else 1; w = normalize(np.stack([sg * np.cos(a), np.sin(a), -0.35 * np.cos(a)], 1)); g = 0.75 * grain(p[k], 0.42, 12, w, 3.2, 6) + 0.4 * grain(p[k], 1.0, 13, w, 3.6, 6)
        h = ramp(-1.6, 1.9, m[k] + 1.0 * g) * (0.88 - 0.25 * ramp(0.0, 0.18, 0.18 - t)); lab[k] += h[:, None] * (rgb(36, 8, 15) + g[:, None] * rgb(5, 0.8, 2) - lab[k]); ro[k] += 25 * h
    c_ = lab2rgb(lab[None].astype(np.float64))[0].astype(np.float32) * 255
    for e in plan["eyes"]:
        up, lo = np.asarray(e["upper"], float), np.asarray(e["lower"], float); m = np.where(face, hollow(np.vstack([up, lo[::-1][1:-1]]), p[:, :2]), -9); k = np.nonzero(m > -5)[0]
        if not len(k): continue
        xy = p[k, :2]; r_ = np.hypot(*(xy - e["iris"]).T); a = np.arctan2(*(xy - e["iris"]).T[::-1]); w = ramp(-0.35, 0.35, m[k]); top = np.interp(xy[:, 0], up[:, 0], up[:, 1]) - xy[:, 1]; low = xy[:, 1] - np.interp(xy[:, 0], lo[:, 0], lo[:, 1]); span = (xy[:, 0] > up[0, 0]) & (xy[:, 0] < up[-1, 0])
        ball = rgb(222, 212, 205) * (0.62 + 0.38 * ramp(0.0, 3.2, top))[:, None]; iris = rgb(118, 150, 178) * (0.78 + 0.16 * np.sin(a * 23 + 2 * np.sin(a * 7)) + 0.18 * ramp(2.4, 4.4, r_))[:, None]; iris += ramp(4.9, 5.9, r_)[:, None] * (rgb(52, 66, 84) - iris); iris += ramp(2.5, 2.0, r_)[:, None] * (rgb(14, 13, 15) - iris); ball += ramp(6.1, 5.7, r_)[:, None] * (iris * (0.7 + 0.3 * ramp(0.0, 3.0, top))[:, None] - ball)
        c_[k] += w[:, None] * (ball - c_[k]); lash = (np.exp(-((top + 0.5) / 0.85) ** 2) * 0.82 + np.exp(-((low + 0.4) / 0.7) ** 2) * 0.35) * span; c_[k] += np.minimum(lash, 0.85)[:, None] * (rgb(52, 36, 30) - c_[k]); ro[k] += w * (45 - ro[k])
    return c_ * (1 - (1 - f[:, 2:3]) * rgb(0.42, 0.58, 0.64)), ro


def locks(p, n, f, s, d):
    wide, thin = grain(p, 1.5, 21, d, 11, 8), grain(p, 0.42, 22, d, 7, 10); groove = np.clip(-f[:, 0] / 0.16, -1.6, 2.0); x = 0.55 * wide + 0.6 * thin - 0.75 * groove; side = ramp(1752, 1700, p[:, 1])
    lab = np.tile(rgb(39, 8.6, 18.8), (len(p), 1)) + np.clip(x, -2.4, 2.6)[:, None] * rgb(6.2, 0.5, 2.6) + side[:, None] * rgb(-3.0, -1.0, -3.0) + grain(p, 16, 23)[:, None] * rgb(1.5, 0.3, 0.8)
    return lab2rgb(lab[None].astype(np.float64))[0].astype(np.float32) * 255 * (1 - (1 - f[:, 2:3]) * 0.62), 158 - 8 * np.clip(x, -2, 2)


def cloth(p, n, f, base, weave, dark, folds, ro):
    tw = np.sin((p[:, 0] + p[:, 1] * 1.0 + p[:, 2]) * 2 * np.pi / 1.7); x = 1 + weave * (0.62 * grain(p, 0.6, 31) + 0.5 * tw * (0.6 + 0.4 * grain(p, 1.4, 34)) + 0.45 * grain(p, 24, 32) + 0.3 * grain(p, 5, 33)); x *= 1 - (1 - f[:, 2]) * dark; x *= np.clip(1 + folds * f[:, 1], 0.7, 1.16); x *= 1 - 0.5 * dark * ramp(0.10, 0.5, -f[:, 0]) + 0.10 * ramp(0.15, 0.6, f[:, 0])
    return base * x[:, None], np.full(len(p), ro, np.float32) + 5 * grain(p, 2, 35)


def suit(p, n, f, s, d):
    c, ro = cloth(p, n, f, rgb(34, 50, 86), 0.055, 0.66, 1.9, 166)
    for q, r_ in BUTTONS:
        far = np.linalg.norm(p - q, axis=1); k = np.nonzero(far < r_ * 0.98)[0]; c[k] = (rgb(27, 31, 44) * (0.85 + 0.5 * ramp(0.62, 0.86, far[k] / r_))[:, None]) * (1 - 0.5 * ramp(0.1, 0.5, -f[k, 0]))[:, None]; ro[k] = 92
    return c, ro
def shirt(p, n, f, s, d): return cloth(p, n, f, rgb(234, 236, 241), 0.012, 0.44, 0.9, 172)
def tie(p, n, f, s, d): return cloth(p, n, f, rgb(86, 108, 148), 0.05, 0.6, 1.4, 118)
def sock(p, n, f, s, d): return cloth(p, n, f, rgb(27, 31, 44), 0.06, 0.6, 1.0, 180)
def watch(p, n, f, s, d): c, ro = cloth(p, n, f, rgb(84, 87, 94), 0.03, 0.6, 1.0, 88); return c, ro
def shoe(p, n, f, s, d):
    c, ro = cloth(p, n, f, rgb(46, 32, 26), 0.03, 0.6, 1.0, 104); c *= (1 + 0.10 * grain(p, 9, 41) + 0.22 * ramp(0.06, 0.4, f[:, 0]))[:, None]; h = ramp(17, 13, p[:, 1])[:, None]; return c + h * (rgb(24, 22, 22) * (1 + 0.08 * grain(p, 1.2, 42))[:, None] - c), ro + h[:, 0] * 55
RECIPE = dict(skin=skin, hair=locks, suit=suit, shirt=shirt, tie=tie, watch=watch, shoe=shoe, sock=sock)


def paint(size, pick=None):
    """Colour and roughness for the texels of a picture of this size (only for some triangles, if given)."""
    if pick is None: y, x, _, p, n, _ = surface(size); uv = np.stack([(x + 0.5) / size, (y + 0.5) / size], 1)
    else: y, x, p, n, uv = surface(size, pick)
    w = bilinear(share, uv); f = bilinear(facts, uv); col, ro = np.zeros((len(y), 3), np.float32), np.zeros(len(y), np.float32); hs, sk = kinds.index("hair"), kinds.index("skin"); both = w[:, hs] + w[:, sk]; k = np.nonzero(both > 0.004)[0]; s = np.zeros((len(y), 8), np.float32); s[k] = bilinear(strand, uv[k]); d_ = np.zeros((len(y), 3), np.float32)
    if len(k):
        # one direction from the averaged tensor: its strongest axis, pointing down
        t = s[k][:, [0, 1, 2, 1, 3, 4, 2, 4, 5]].reshape(-1, 3, 3); a = np.tile(np.array([0.1, -1.0, 0.05], np.float32), (len(k), 1))
        for _ in range(24): a = normalize(np.einsum("nij,nj->ni", t, a) + 1e-6 * a)
        d_[k] = a * np.where(a[:, 1:2] > 0, -1, 1); g = grain(p[k], 0.5, 51, d_[k], 5, 8) * 0.8 + grain(p[k], 1.6, 52, d_[k], 7, 6) * 0.6; h = ramp(-1.1, 1.3, s[k, 7] + 1.25 * g) * (p[k, 1] > 1480); w[k, hs], w[k, sk] = both[k] * h, both[k] * (1 - h)
    w = w ** 5; w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    for m, kind_ in enumerate(kinds):
        k = np.nonzero(w[:, m] > 0.004)[0]
        if len(k): c, r_ = RECIPE[kind_](p[k], n[k], f[k], s[k], d_[k]); col[k] += w[k, m][:, None] * c; ro[k] += w[k, m] * r_
    return y, x, np.clip(col, 0, 255), np.clip(ro, 20, 240), w[:, kinds.index("watch")]


def spread(img, on, n=6):
    """Continues the colours a little beyond the charts, so that no background seeps in."""
    img = img * on[..., None]; on = on.astype(np.float32)
    for _ in range(n): a, b = cv2.blur(img, (3, 3)), cv2.blur(on, (3, 3)); new = (on == 0) & (b > 0); img[new] = a[new] / b[new][:, None]; on[new] = 1
    return img


y, x, c, r_, metal = paint(4096); img = np.zeros((4096, 4096, 3), np.float32); img[y, x] = c; on = np.zeros((4096, 4096), bool); on[y, x] = True; img = spread(img, on); ro = np.full((4096, 4096, 3), 150, np.float32); ro[..., 0] = 255; ro[..., 2] = 0; ro[y, x, 1] = r_; ro[y, x, 2] = metal * 170; ro = spread(ro, on); np.save(f"{WORK}/{name}_rough.npy", np.clip(ro, 0, 255).astype(np.uint8)); del ro
big = cv2.resize(img.astype(np.uint8), (8192, 8192), interpolation=cv2.INTER_LINEAR); del img
hit = np.zeros(len(I), bool); hit[tri[np.isin(label, [kinds.index("skin"), kinds.index("hair")])]] = True; pick = np.nonzero(hit | ((Q[F][:, :, 1].min(1) > 1470) & (np.abs(Q[F][:, :, 0].mean(1) + 5) < 110)))[0]
y, x, c, *_ = paint(8192, pick); x0, y0 = x.min(), y.min(); part = np.zeros((np.ptp(y) + 1, np.ptp(x) + 1, 3), np.float32); part[y - y0, x - x0] = c; on = np.zeros(part.shape[:2], bool); on[y - y0, x - x0] = True; part = spread(part, on, 4); k = part.any(2); big[y0:y0 + part.shape[0], x0:x0 + part.shape[1]][k] = np.clip(part[k], 0, 255).astype(np.uint8); np.save(f"{WORK}/{name}_color.npy", big)
print(f"  painted, {len(y) / 1e6:.1f}M fine texels on the head")
