"""Step 6: transfers colour, relief and roughness of the sculpt onto the reduced mesh.

Usage: bake.py <id> <m|f>
"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.sparse import coo_matrix, identity
from scipy.sparse.linalg import cg
from scipy.spatial import cKDTree
from lib import WORK, Ray, bilinear, interp, normalize, raster, vertex_normals

name, sex = sys.argv[1:3]
HERE = os.path.dirname(os.path.abspath(__file__))
SIZE = 2048
SS = 2
T0 = time.time()
log = lambda *a: print(f"  {time.time() - T0:5.1f}s", *a, flush=True)
d = np.load(f"{WORK}/{name}_mesh.npz")
P, Nh, Uh, I, Vh, Fh, W = (d[k] for k in ("P", "N", "U", "I", "V", "F", "W"))
keep = np.load(f"{WORK}/{name}_cut.npz")["keep"]
I = I[keep]
ray = Ray(Vh, Fh[keep])
low = np.load(f"{WORK}/{name}_mesh2.npz")
m = json.load(open(f"{WORK}/{name}_measure.json"))
cut = json.load(open(f"{WORK}/{name}_cut.json"))
color, relief, rough = (np.load(f"{WORK}/{name}_{k}.npy") for k in ("color", "normal", "rough"))
O, R, mm = low["O"], low["R"], float(low["mm"])
V, F = low["V"], low["F"]
Uh = Uh.astype(np.float64)


def frame(p, uv, f):
    """Tangent and bitangent as three.js derives them in the fragment shader (up to the shared scale)."""
    e1, e2 = p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]
    d1, d2 = uv[f[:, 1]] - uv[f[:, 0]], uv[f[:, 2]] - uv[f[:, 0]]
    return e1, e2, d1, d2


def tangents(fr, t, n):
    e1, e2, d1, d2 = (x[t] for x in fr)
    a, b = np.cross(e2, n), np.cross(n, e1)
    T = a * d1[:, :1] + b * d2[:, :1]; B = a * d1[:, 1:] + b * d2[:, 1:]
    s = 1 / np.sqrt(np.maximum(np.maximum((T * T).sum(1), (B * B).sum(1)), 1e-30))[:, None]
    return T * s, B * s


# ---------------------------------------------------------------- 1. level the colour across the borders of the source texture
used = np.unique(I); at = np.full(len(P), -1); at[used] = np.arange(len(used)); J = at[I]; n = len(used)
c0 = np.zeros((n, 3)); cnt = np.zeros(n)
cen = Uh[I].mean(1)
for k in range(3):
    for mix in (0.12, 0.35):
        c = bilinear(color, Uh[I[:, k]] * (1 - mix) + cen * mix)
        for ch in range(3): c0[:, ch] += np.bincount(J[:, k], c[:, ch], n)
        cnt += np.bincount(J[:, k], minlength=n)
c0 /= cnt[:, None]
e = np.concatenate([J[:, [0, 1]], J[:, [1, 2]], J[:, [2, 0]]])
order = np.argsort(W[used], kind="stable"); w = W[used][order]; same = np.nonzero(w[1:] == w[:-1])[0]
sa, sb = order[same], order[same + 1]
def lap(a, b, k): return coo_matrix((np.r_[np.full(len(a), k), np.full(len(a), k), np.full(len(a), -k), np.full(len(a), -k)], (np.r_[a, b, a, b], np.r_[a, b, b, a])), shape=(n, n)).tocsr()
mesh = lap(e[:, 0], e[:, 1], 1.0); adj = -(mesh - coo_matrix((mesh.diagonal(), (np.arange(n), np.arange(n))), shape=(n, n))).tocsr(); deg = np.maximum(np.asarray(adj.sum(1)).ravel(), 1)


def level(c, spread, keep_, iters):
    """Smallest smooth correction that makes both sides of every border agree; `keep_` limits how far it reaches."""
    d = c[sb] - c[sa]
    k = 40.0 * np.exp(-((np.linalg.norm(d, axis=1) / spread) ** 2)) if spread else np.full(len(sa), 40.0)
    K = coo_matrix((np.r_[k, k, -k, -k], (np.r_[sa, sb, sa, sb], np.r_[sa, sb, sb, sa])), shape=(n, n)).tocsr()
    A_ = mesh * 2.0 + K + identity(n) * keep_; D = 1 / A_.diagonal(); M_ = coo_matrix((D, (np.arange(n), np.arange(n))), shape=(n, n)).tocsr()
    return np.stack([cg(A_, np.bincount(sa, k * d[:, ch], n) - np.bincount(sb, k * d[:, ch], n), rtol=1e-2, maxiter=iters, M=M_)[0] for ch in range(3)], 1)


# different exposure of whole patches is balanced over centimetres, remaining edges only over a few millimetres
wide = c0.copy()
for _ in range(10): wide = 0.4 * wide + 0.6 * (adj @ wide) / deg[:, None]
g = level(wide, 30.0, 0.004, 120)
g += level(c0 + g, 0, 0.35, 60)
fix = np.zeros((len(P), 3), np.float32); fix[used] = g
log("levelled", len(sa), "border points, mean step", np.abs(c0[sa] - c0[sb]).mean().round(1), "->", np.abs(c0[sa] + g[sa] - c0[sb] - g[sb]).mean().round(1))

# ---------------------------------------------------------------- 2. rays from the reduced surface to the sculpt
src, bf, bu = low["body_src"], low["body_F"], low["body_U"]
lv = V[src]; ln = vertex_normals(V, F)[src]
idx, bc = raster(bu, bf, SIZE * SS, SIZE * SS)
yy, xx = np.nonzero(idx >= 0); tri = idx[yy, xx].astype(np.int64); u, v = bc[yy, xx].astype(np.float64).T
del bc
fr_l = frame(lv, bu, bf); fr_h = frame(P.astype(np.float64), Uh, I)
tree = cKDTree(Vh[np.unique(Fh[keep])]); vid = np.unique(Fh[keep]); first = np.full(len(Vh), -1); first[W[::-1]] = np.arange(len(W))[::-1]
nT = len(tri)
out_c = np.empty((nT, 3), np.float32); out_n = np.empty((nT, 3), np.float32); out_r = np.empty((nT, 2), np.float32); out_p = np.empty((nT, 3), np.float32); out_m = np.zeros((nT, 1), np.float32); out_w = np.zeros((nT, 1), np.float32)
FAR = 14 * mm
miss = 0
# surfaces that hair.py and arms.py put in have no source picture, they bring their own colour
pv, pf, sort, tone = Vh, np.zeros((0, 3), int), np.zeros(0, int), np.zeros((6, 0, 3))
for k in ("fill", "arms"):
    if not os.path.exists(f"{WORK}/{name}_{k}.npz"): continue
    x = np.load(f"{WORK}/{name}_{k}.npz"); c = np.zeros((6, len(x["V"]), 3)); c[slice(0, 4) if k == "fill" else slice(4, 6)] = x["color"]
    pf = np.vstack([pf, np.where(x["F"] >= len(Vh), x["F"] + len(pv) - len(Vh), x["F"])]); pv = np.vstack([pv, x["V"]]); sort = np.r_[sort, x["kind"]]; tone = np.concatenate([tone, c], 1)
patch_ = len(pf) > 0
if patch_: ray_p = Ray(pv, pf); pn = normalize(np.cross(pv[pf[:, 1]] - pv[pf[:, 0]], pv[pf[:, 2]] - pv[pf[:, 0]]))
for s in range(0, nT, 1500000):
    q = slice(s, s + 1500000); t, a, b = tri[q], u[q], v[q]
    p = interp(lv, bf, t, a, b); nn = normalize(interp(ln, bf, t, a, b))
    # direction of travel follows a smoothed normal, shading uses the exact one
    hit = np.full(len(t), -1); best = np.full(len(t), np.inf, np.float32); hu = np.zeros(len(t), np.float32); hv = np.zeros(len(t), np.float32)
    for sg in (-1, 1):
        start = p - nn * sg * 0.15 * mm
        pr, x, y, dist = ray.cast(start, nn * sg, np.full(len(t), FAR))
        ok = pr >= 0
        nh = np.zeros_like(p); nh[ok] = interp(Nh, I, pr[ok], x[ok], y[ok]); ok &= (nh * nn).sum(1) > 0.15
        ok &= dist < best
        hit[ok] = pr[ok]; best[ok] = dist[ok]; hu[ok] = x[ok]; hv[ok] = y[ok]
    bad = np.nonzero(hit < 0)[0]; miss += len(bad)
    good = np.nonzero(hit >= 0)[0]
    uvh = np.empty((len(t), 2)); nh = np.empty_like(p); cor = np.zeros((len(t), 3), np.float32)
    uvh[good] = interp(Uh, I, hit[good], hu[good], hv[good]); nh[good] = normalize(interp(Nh, I, hit[good], hu[good], hv[good])); cor[good] = interp(fix, I, hit[good], hu[good], hv[good])
    if len(bad):
        _, k = tree.query(p[bad], k=12); k = first[vid[k]]
        sc = (Nh[k] * nn[bad][:, None]).sum(2) - np.arange(12) * 0.02; k = k[np.arange(len(bad)), sc.argmax(1)]
        uvh[bad] = Uh[k]; nh[bad] = nn[bad]; cor[bad] = fix[k]; out_m[s + bad] = 1
    out_c[q] = np.clip(bilinear(color, uvh) + cor, 0, 255)
    out_r[q] = bilinear(rough, uvh)[:, 1:3]
    if patch_:
        own = np.zeros(len(t), bool)
        for sg in (-1, 1):
            pr, x, y, dist = ray_p.cast(p - nn * sg * 0.15 * mm, nn * sg, np.full(len(t), FAR))
            k = np.nonzero((pr >= 0) & (dist < best) & ((pn[np.maximum(pr, 0)] * nn).sum(1) > 0.15))[0]; f_ = pf[pr[k]]
            w_ = np.stack([1 - x[k] - y[k], x[k], y[k]], 1) * (f_ >= len(Vh)); sum_ = w_.sum(1); c_ = (tone[sort[pr[k]][:, None], np.maximum(f_ - len(Vh), 0)] * w_[..., None]).sum(1)
            ok = sum_ > 0.02; k = k[ok]; out_c[s + k] = c_[ok] / sum_[ok, None]; out_r[s + k] = [165, 0]; best[k] = dist[k]; own[k] = True; out_m[s + k] = 0; out_w[s + k, 0] = sort[pr[k]] >= 4
        good = np.nonzero((hit >= 0) & ~own)[0]; nh[own] = nn[own]
    tn = bilinear(relief, uvh) / 127.5 - 1
    if len(good):
        T, B = tangents(fr_h, hit[good], nh[good])
        x = tn[good]
        nh[good] = normalize(T * x[:, :1] - B * x[:, 1:2] + nh[good] * np.maximum(x[:, 2:], 0.05))
    # express the normal in the frame the game will rebuild from the reduced mesh
    T, B = tangents(fr_l, t, nn)
    z = np.maximum((nh * nn).sum(1), 0.05); pp = nh - (nh * nn).sum(1)[:, None] * nn
    tt, tb, bb = (T * T).sum(1), (T * B).sum(1), (B * B).sum(1); a1, a2 = (pp * T).sum(1), (pp * B).sum(1); det = np.maximum(tt * bb - tb * tb, 1e-9)
    out_n[q] = normalize(np.stack([(a1 * bb - a2 * tb) / det, (a2 * tt - a1 * tb) / det, z], 1))
    out_p[q] = p
log(f"baked {nT / 1e6:.1f}M samples, {miss / nT:.2%} without a direct hit")

# ---------------------------------------------------------------- 3. eyes: the painted ones are covered with lid skin, the game draws moving eyes
face = (np.array(json.load(open(f"{WORK}/{name}_face.json")))[:, :3] - O) @ R / mm
IDS = dict(r=([33, 246, 161, 160, 159, 158, 157, 173, 133], [33, 7, 163, 144, 145, 153, 154, 155, 133], 468), l=([263, 466, 388, 387, 386, 385, 384, 398, 362], [263, 249, 390, 373, 374, 380, 381, 382, 362], 473))
px = 0.12; WX, WY = 1100, 520
ex, ey = (face[33, 0] + face[263, 0]) / 2, (face[33, 1] + face[263, 1]) / 2
gx, gy = np.meshgrid(ex + (np.arange(WX) - WX / 2 + 0.5) * px, ey - (np.arange(WY) - WY / 2 + 0.5) * px)
zmax = max(face[k, 2] for k in IDS["l"][0] + IDS["r"][0]) + 25
q = np.stack([gx, gy, np.full(gx.shape, zmax)], -1).reshape(-1, 3) * mm
pr, a, b, t = ray.cast(O + q @ R.T, np.tile(-R[:, 2], (len(q), 1)))
view = np.clip(bilinear(color, interp(Uh, I, pr, a, b)) + interp(fix, I, pr, a, b), 0, 255).reshape(WY, WX, 3).astype(np.uint8)
depth = (zmax - t / mm).reshape(WY, WX)
eyes = {}
hole = np.zeros((WY, WX), bool)
for s, (up, lo, ir) in IDS.items():
    c = (face[up[0]] + face[up[-1]]) / 2; half = abs(face[up[0], 0] - face[up[-1], 0]) / 2
    sg = np.sign(face[up[0], 0] - face[up[-1], 0])                       # +1: the outer corner lies towards +x
    tilt = (face[up[0], 1] - face[up[-1], 1]) / (2 * half) * sg          # per unit of x
    fits = []
    for k in (up, lo):
        x = (face[k, 0] - c[0]) / half; y = (face[k, 1] - c[1]) / half - tilt * x
        base = 1 - x ** 2; G = np.stack([base, base * x, base * x * x], 1)
        fits.append(np.linalg.lstsq(G, y, rcond=None)[0])
    X, Y = (gx - c[0]) / half, (gy - c[1]) / half - tilt * (gx - c[0]) / half
    B = np.clip(1 - (X / 1.12) ** 2, 0, 1); yu = B * (fits[0][0] + fits[0][1] * X + fits[0][2] * X * X); yl = B * (fits[1][0] + fits[1][1] * X + fits[1][2] * X * X)
    hole |= (np.abs(X) < 1.12) & (Y < yu * 1.05 + 0.16) & (Y > yl * 1.05 - 0.13)
    iris = face[ir]; r = np.linalg.norm(face[ir + 1:ir + 5, :2] - iris[:2], axis=1).mean()
    ring = np.hypot(gx - iris[0], gy - iris[1]); ring = view[(ring > 0.45 * r) & (ring < 0.85 * r) & (gy < iris[1] + 0.2 * r)].astype(float)
    eyes[s] = dict(center=c.tolist(), half=float(half), tilt=float(tilt), upper=fits[0].tolist(), lower=fits[1].tolist(), iris=iris.tolist(), radius=float(r), color=np.median(ring, 0).tolist())
# left and right share one iris colour because the painted ones differ by accident
small = cv2.inpaint(cv2.resize(view, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA), cv2.resize(hole.astype(np.uint8), None, fx=0.5, fy=0.5, interpolation=cv2.INTER_NEAREST), 6, cv2.INPAINT_TELEA)
lid = cv2.GaussianBlur(cv2.resize(small, (WX, WY), interpolation=cv2.INTER_CUBIC).astype(np.float32), (0, 0), 5)
skin = np.median(view[(~hole) & ndimage.binary_dilation(hole, iterations=30)], 0)
lid = 0.65 * lid + 0.35 * skin
grain = view.astype(np.float32) - cv2.GaussianBlur(view.astype(np.float32), (0, 0), 6); lid += np.roll(grain, 170, 0) * 0.5
edge = cv2.GaussianBlur(ndimage.binary_dilation(hole, iterations=3).astype(np.float32), (0, 0), 3.5)
fp = (out_p - O) @ R / mm
sel = np.nonzero((np.abs(fp[:, 0] - ex) < WX * px / 2 - 1) & (np.abs(fp[:, 1] - ey) < WY * px / 2 - 1) & (fp[:, 2] > -60))[0]
uvq = np.stack([((fp[sel, 0] - ex) / px + WX / 2) / WX, ((ey - fp[sel, 1]) / px + WY / 2) / WY], 1).astype(np.float64)
near = bilinear(depth[..., None].astype(np.float32), uvq)[:, 0] - fp[sel, 2]
amount = bilinear(edge[..., None], uvq) * (np.abs(near) < 4)[:, None]
out_c[sel] = out_c[sel] * (1 - amount) + bilinear(lid.astype(np.float32), uvq) * amount
log("eyes", {k: (round(v["half"], 1), round(v["radius"], 1), [round(x) for x in v["color"]]) for k, v in eyes.items()})
Image.fromarray(np.concatenate([view, np.clip(view * (1 - edge[..., None]) + lid * edge[..., None], 0, 255).astype(np.uint8)], 0)).save(f"{WORK}/{name}_eyes.jpg", quality=88)

# ---------------------------------------------------------------- 4. average the samples into the final pictures
def gather(x):
    acc = np.zeros((SIZE * SIZE, x.shape[1]), np.float64); k = (yy // SS) * SIZE + xx // SS
    for ch in range(x.shape[1]): acc[:, ch] = np.bincount(k, x[:, ch], SIZE * SIZE)
    return acc.reshape(SIZE, SIZE, -1)
num = np.bincount((yy // SS) * SIZE + xx // SS, minlength=SIZE * SIZE).reshape(SIZE, SIZE); mask = num > 0
C, Nn, Ro, Pp, Lost, New = (gather(x) / np.maximum(num, 1)[..., None] for x in (out_c, out_n, out_r, out_p, out_m, out_w)); Nn = normalize(Nn)
del out_c, out_n, out_r, out_p, out_m, out_w, idx

# hairline cracks between patches of the source texture show up as thin bright lines on dark fabric
filled = C.copy(); f_ = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True); filled = C[f_[0], f_[1]].astype(np.float32)
lum_ = filled @ np.array([0.3, 0.59, 0.11], np.float32)
kern = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)); wide_ = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
crack = (lum_ - cv2.morphologyEx(lum_, cv2.MORPH_OPEN, kern) > 26) & (cv2.erode(cv2.medianBlur(np.clip(lum_, 0, 255).astype(np.uint8), 15), wide_) < 62) & (cv2.medianBlur(np.clip(lum_, 0, 255).astype(np.uint8), 15) < 62)
# elsewhere only lines that run exactly along such a border are taken out, wrinkles and strands stay
at_border = cKDTree(P[used][np.unique(np.r_[sa, sb])]).query(Pp[mask], distance_upper_bound=1.6 * mm)[0] < 1.6 * mm
m1 = np.zeros_like(mask); m1[mask] = at_border
dev = lum_ - cv2.medianBlur(np.clip(lum_, 0, 255).astype(np.uint8), 13); crack |= m1 & (dev > 14) & (cv2.morphologyEx(lum_, cv2.MORPH_OPEN, kern) < lum_ - 14)
crack = cv2.dilate(crack.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
if crack.any():
    med = np.stack([cv2.medianBlur(np.clip(filled[..., k], 0, 255).astype(np.uint8), 21) for k in range(3)], -1); C[crack] = med[crack]
log(f"cracks removed on {(crack & mask).sum()} texels")

# ---------------------------------------------------------------- 5. short-range occlusion keeps folds readable in flat light
ys, xs_ = np.nonzero(mask[::2, ::2]); pp = Pp[::2, ::2][ys, xs_]
ti, tb_ = raster(bu, bf, SIZE, SIZE); ti = ti[::2, ::2][ys, xs_]; tb_ = tb_[::2, ::2][ys, xs_]
have = ti >= 0; nn = np.zeros_like(pp); nn[have] = normalize(interp(ln, bf, ti[have], tb_[have, 0], tb_[have, 1])); have &= np.linalg.norm(nn, axis=1) > 0.5
rng = np.random.default_rng(1); RAYS = 28; REACH = 75 * mm
tx = normalize(np.cross(nn, np.where(np.abs(nn[:, 1:2]) < 0.9, [[0, 1.0, 0]], [[1.0, 0, 0]]))); ty = np.cross(nn, tx)
occ = np.zeros(len(pp)); sel = np.nonzero(have)[0]
for i in range(RAYS):
    a1 = (i + rng.random(len(sel))) / RAYS; ph = 2 * np.pi * rng.random(len(sel)); r_ = np.sqrt(a1)
    dr = tx[sel] * (r_ * np.cos(ph))[:, None] + ty[sel] * (r_ * np.sin(ph))[:, None] + nn[sel] * np.sqrt(1 - a1)[:, None]
    pr, _, _, t = ray.cast(pp[sel] + nn[sel] * 2.5 * mm, dr, np.full(len(sel), REACH))
    occ[sel] += np.where(pr >= 0, 1 - np.clip(t / REACH, 0, 1) ** 0.7, 0)
ao = np.ones((SIZE // 2, SIZE // 2), np.float32); wgt = np.zeros_like(ao); ao[ys[sel], xs_[sel]] = 1 - occ[sel] / RAYS; wgt[ys[sel], xs_[sel]] = 1
ao = cv2.GaussianBlur(ao * wgt, (0, 0), 1.2) / np.maximum(cv2.GaussianBlur(wgt, (0, 0), 1.2), 1e-3); ao = cv2.resize(ao, (SIZE, SIZE), interpolation=cv2.INTER_LINEAR)
log("occlusion", np.percentile(ao[mask], [2, 25, 50]).round(2))

# ---------------------------------------------------------------- frames of glasses are thin tubes; the source colours them with patches of skin
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json"))).get(name, {})
if opt.get("glasses"):
    fc = (pp - O) @ R / mm; k = np.nonzero(have & (np.abs(fc[:, 1] - 2) < 34) & (np.abs(fc[:, 0]) < 92) & (fc[:, 2] > -78))[0]
    fh_ = Fh[keep]; nf = normalize(np.cross(Vh[fh_[:, 1]] - Vh[fh_[:, 0]], Vh[fh_[:, 2]] - Vh[fh_[:, 0]]))
    thin = np.zeros(len(k))
    # a tube is met again within a few millimetres in every direction that leads into it
    for tilt_ in (0.0, 0.5, -0.5):
        dr = normalize(-nn[k] + tx[k] * tilt_); pr, _, _, t = ray.cast(pp[k] - nn[k] * 0.3 * mm, dr, np.full(len(k), 7 * mm)); thin += (pr >= 0) & ((nf[np.maximum(pr, 0)] * dr).sum(1) > 0.3)
    tube = np.zeros((SIZE // 2, SIZE // 2), np.float32); tube[ys[k], xs_[k]] = thin >= 2
    tube = cv2.morphologyEx(cv2.morphologyEx(tube, cv2.MORPH_CLOSE, np.ones((7, 7))), cv2.MORPH_OPEN, np.ones((3, 3)))
    tube = np.clip(cv2.resize(cv2.GaussianBlur(cv2.dilate(tube, np.ones((3, 3))), (0, 0), 0.8), (SIZE, SIZE)), 0, 1)[..., None]
    C = C * (1 - tube) + np.array(opt["glasses"]) * tube; Ro = Ro * (1 - tube) + np.array([70, 0]) * tube
    log("glasses", int((tube > 0.5).sum()), "texels")

# ---------------------------------------------------------------- 6. hands, mouth, teeth and sleeve lining
fold = lambda f, uv: raster(uv, f, SIZE, SIZE)
hidx, hb = fold(low["hand_l_F"], low["hand_U"]); hy, hx = np.nonzero(hidx >= 0)
su = interp(low["hand_srcU"], low["hand_l_F"], hidx[hy, hx].astype(np.int64), *hb[hy, hx].astype(np.float64).T)
skin_img = np.asarray(Image.open(f"{HERE}/hands_{sex}.webp").convert("RGB")); crop = np.load(f"{HERE}/hands.npz")[f"{sex}_crop"].astype(float)
hc = bilinear(skin_img, (su * crop[4:] - crop[:2]) / (crop[2:4] - crop[:2])); want = (np.array(cut["l"]["color"]) + np.array(cut["r"]["color"])) / 2 * 255
near_hand = np.median(hc, 0); C[hy, hx] = np.clip((hc / near_hand) ** 0.8 * want, 0, 255)
lum = hc @ [0.3, 0.59, 0.11]; flat = np.zeros((SIZE, SIZE), np.float32); flat[hy, hx] = lum - lum.mean(); flat = cv2.GaussianBlur(flat, (0, 0), 1.0) - cv2.GaussianBlur(flat, (0, 0), 6)
dx, dy_ = np.gradient(flat, axis=1), np.gradient(flat, axis=0); Nn[hy, hx] = normalize(np.stack([-dx[hy, hx] * 0.06, -dy_[hy, hx] * 0.06, np.ones(len(hy))], 1)); Ro[hy, hx] = [145, 0]; ao[hy, hx] = 1; mask[hy, hx] = True


def patch(rect, h, w, fn):
    """Fills a packed rectangle from a function of its own 0..1 coordinates."""
    o, a, b = rect; M_ = np.linalg.inv(np.stack([a - o, b - o], 1)); g1, g2 = np.meshgrid((np.arange(SIZE) + 0.5) / SIZE, (np.arange(SIZE) + 0.5) / SIZE)
    q = np.einsum("ij,hwj->hwi", M_, np.stack([g1, g2], -1) - o); pad = 0.12; k = np.nonzero((np.abs(q - 0.5) < 0.5 + pad).all(-1))
    c, r_ = fn(np.clip(q[k], 0, 1)); C[k] = c; Ro[k] = np.stack([r_, np.zeros_like(r_)], -1); Nn[k] = [0, 0, 1]; ao[k] = 1; mask[k] = True


def mouth(q):
    dark = np.sin(np.pi * q[:, 1]) ** 0.6; c = np.array([150, 62, 58]) * (1 - dark)[:, None] + np.array([34, 8, 9]) * dark[:, None]
    return c, np.full(len(q), 110.0)


def teeth(q):
    x = (q[:, 0] - 0.5) * 9.2; gap = np.abs(x - np.round(x)); shade = 1 - 0.45 * np.clip((0.5 - np.abs(gap - 0.5)) * 0, 0, 1)
    line = np.clip((np.abs((x + 0.5) % 1 - 0.5) - 0.0) / 0.09, 0, 1); gum = np.clip((0.30 - q[:, 1]) / 0.08, 0, 1)
    c = np.array([226, 214, 192]) * (0.62 + 0.38 * line)[:, None] * (1 - 0.35 * np.abs(q[:, 0] - 0.5) * 2)[:, None] * shade[:, None]
    return c * (1 - gum)[:, None] + np.array([168, 84, 80]) * gum[:, None], np.full(len(q), 70.0)


# lining takes the colour the sleeve has right at its end
border = V[np.unique(np.concatenate([low[f"cuff_{s}_V"][:0].astype(int).ravel() for s in "lr"]))] if False else np.vstack([low[f"cuff_{s}_V"][:len(low[f"cuff_{s}_V"]) // 4] for s in "lr"])
_, k = cKDTree(Pp[mask][::7]).query(border); cuff = np.median(C[mask][::7][k], 0)
patch(low["mouth_rect"], 0, 0, mouth); patch(low["teeth_rect"], 0, 0, teeth)
if "cuff_l_rect" in low.files:                       # bands of cuffs.py: cloth outside, dark inside; clean.py gives them the colour of their own sleeve
    for s in "lr": patch(low[f"cuff_{s}_rect"], 0, 0, lambda q: (cuff * (1 - 0.8 * np.clip((q[:, 1] - 0.56) / 0.4, 0, 1))[:, None], np.full(len(q), 220.0)))
else: patch(low["cuff_rect"], 0, 0, lambda q: (cuff * (0.8 - 0.66 * np.clip(q[:, 1], 0, 1) ** 0.6)[:, None], np.full(len(q), 220.0)))

# ---------------------------------------------------------------- 7. fill the space between the islands
fill = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
C, Nn, Ro, ao = C[fill[0], fill[1]], Nn[fill[0], fill[1]], Ro[fill[0], fill[1]], ao[fill[0], fill[1]]
np.savez(f"{WORK}/{name}_bake.npz", color=np.clip(C + 0.5, 0, 255).astype(np.uint8), normal=np.clip(Nn * 127.5 + 128, 0, 255).astype(np.uint8), rough=np.clip(Ro + 0.5, 0, 255).astype(np.uint8), ao=np.clip(ao * 255 + 0.5, 0, 255).astype(np.uint8), mask=mask, pos=Pp.astype(np.float32), lost=(Lost[..., 0] * 255).astype(np.uint8), new=(New[..., 0] * 255).astype(np.uint8))
json.dump(dict(eyes=eyes, cuff=cuff.tolist(), hand=want.tolist()), open(f"{WORK}/{name}_bake.json", "w"))
log(name, "done")
