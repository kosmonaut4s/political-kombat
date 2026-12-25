"""Step 10: clean borders between skin, shirt, jacket and tie.

The painted source textures fray where one material meets the next. A graph cut divides neck and chest into materials: colour
says what a spot probably is, short borders are cheap, and borders in the grooves of the sculpted cloth are almost free. Stray
strands take the colour of the material they lie on, and the new border gets the soft contact shadow of a real piece of cloth. Patterned ties are left alone; "edges": false in figures.json skips the step.
Usage: edges.py <id>
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
import maxflow
from scipy import ndimage
from scipy.sparse import coo_matrix, csr_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skimage.color import rgb2lab
from numba import njit
from lib import WORK, Ray, bilinear, interp, raster, vertex_normals

name = sys.argv[1]
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json"))).get(name, {})
b, c0, low, rig = np.load(f"{WORK}/{name}_bake.npz"), np.load(f"{WORK}/{name}_clean.npz"), np.load(f"{WORK}/{name}_mesh2.npz"), json.load(open(f"{WORK}/{name}_rig.json"))
if opt.get("edges") is False:
    np.savez(f"{WORK}/{name}_edges.npz", color=c0["color"], rough=c0["rough"]); print(f"{name:9s} borders kept"); sys.exit()
parts, sk = np.load(f"{WORK}/{name}_parts.npz"), np.load(f"{WORK}/{name}_skin.npz")
O, R, mm = low["O"], low["R"], float(low["mm"])
pos = b["pos"].astype(np.float64); mask = b["mask"] & (np.abs(pos).sum(-1) > 0); C = c0["color"].astype(np.float32); rough = c0["rough"].astype(np.float32); SIZE = mask.shape[0]
q = (pos - O) @ R / mm; X = (pos - [0, rig["ground"], 0]) * rig["unit"]
bone = {k["name"]: np.array(k["bind"]).reshape(4, 4).T for k in rig["bones"]}
S2, NK, HD = bone["spine_02"], bone["neck_01"], bone["head"]; loc = (X - S2[:3, 3]) @ S2[:3, :3]
axis = HD[:3, 3] - NK[:3, 3]; axis /= np.linalg.norm(axis); rel = X - NK[:3, 3]; along = rel @ axis; radial = np.linalg.norm(rel - along[..., None] * axis, axis=-1)
chest = (np.abs(loc[..., 0]) < 0.15) & (loc[..., 1] > -0.16) & (loc[..., 2] > 0.02) & (q[..., 1] < -95)
neck = (radial < 0.125) & (along > -0.09) & ((q[..., 1] < -78) | ((q[..., 2] < -55) & (q[..., 1] < -15) & (along < 0.085)))
zone = mask & (chest | neck)
# chin, jaw and beard follow the head almost entirely and stay as they are
idx, bc = raster(low["body_U"], low["body_F"], SIZE, SIZE); have = idx >= 0; tri = low["body_src"][low["body_F"][idx[have]]]; w2 = bc[have].astype(np.float64); w2 = np.concatenate([1 - w2.sum(1, keepdims=True), w2], 1)
jaw = np.zeros(mask.shape); jaw[have] = (sk["head"][tri] * w2).sum(1); head = mask & (jaw >= opt.get("jaw", 0.93)); zone &= ~head
if "mane" in sk.files and sk["mane"].any(): hang = np.zeros(mask.shape); hang[have] = (sk["mane"][tri] * w2).sum(1); zone &= ~(cv2.dilate((hang > 0.4).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)      # long hair in front of neck and collar
lab = rgb2lab(np.clip(C, 0, 255).astype(np.uint8))
if "nape" in opt:                                                          # hair that touches the collar (above this height behind the ears) is no material of this step
    tuft, coat = np.median(lab[mask & (np.abs(q[..., 0]) < 40) & (np.abs(q[..., 1] - 20) < 20) & (q[..., 2] < -130)], 0), np.median(lab[mask & (np.abs(loc[..., 1]) < 0.12) & (loc[..., 2] < -0.06) & (np.abs(loc[..., 0]) < 0.12)], 0)
    off = lambda c: np.linalg.norm((lab - c) * [0.5, 1, 1], axis=-1)
    zone &= ~((q[..., 1] > opt["nape"]) & (q[..., 2] < -50) & (cv2.medianBlur(((off(tuft) < 16) & (off(tuft) < off(coat))).astype(np.uint8), 9) > 0))

# ---------------------------------------------------------------- prototypes of the materials
def median(k): return np.median(lab[k], 0)
def named(c): return rgb2lab(np.array([[c]], np.uint8))[0, 0]
cheek = mask & (np.abs(np.abs(q[..., 0]) - 38) < 14) & (np.abs(q[..., 1] + 50) < 16) & (q[..., 2] > -40)
throat = mask & neck & (lab[..., 1] > 6) & (lab[..., 2] > 8) & (lab[..., 0] > 35)
skin = 0.5 * median(cheek) + 0.5 * median(throat) if throat.sum() > 400 else median(cheek)
back = mask & (np.abs(loc[..., 1]) < 0.12) & (loc[..., 2] < -0.06) & (np.abs(loc[..., 0]) < 0.12); jacket = median(back)
kinds = {"skin": skin, "jacket": jacket}
mid = mask & chest & (np.abs(loc[..., 0]) < 0.09) & (np.linalg.norm(lab - jacket, axis=-1) > 22) & (np.hypot(lab[..., 1], lab[..., 2]) < 9) & (lab[..., 0] > 55)
if opt.get("shirt"): kinds["shirt"] = named(opt["shirt"])
elif mid.sum() > 800: kinds["shirt"] = median(mid)
if "tie" in opt: kinds["tie"] = named(opt["tie"])
keys = list(kinds); weight = {"skin": [0.35, 1.2, 1.0], "shirt": [0.35, 1.3, 1.1], "jacket": [0.75, 0.8, 0.8], "tie": [0.35, 1, 1]}
P = np.nonzero(zone.ravel())[0]; L = lab.reshape(-1, 3)[P]; pts = X.reshape(-1, 3)[P]
# the normal of the triangle under a texel; differences between texels would jump at the borders of the charts
XV = (low["V"][low["body_src"]] - [0, rig["ground"], 0]) * rig["unit"]; FN = np.cross(XV[low["body_F"][:, 1]] - XV[low["body_F"][:, 0]], XV[low["body_F"][:, 2]] - XV[low["body_F"][:, 0]]); FN /= np.maximum(np.linalg.norm(FN, axis=1, keepdims=True), 1e-12)
nearest = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); N = FN[idx[nearest[0], nearest[1]]].reshape(-1, 3)[P]
if np.median(np.einsum("nc,nc->n", N, pts - pts.mean(0))) < 0: N = -N
D = np.stack([np.linalg.norm((L - kinds[k]) * weight[k], axis=1) for k in keys], 1)
if "strip" in opt and "tie" in kinds:                                     # a grey tie looks like a white shirt in the shade: it only counts along its own line (front view, mm)
    x0, y0, x1, y1, w_ = opt["strip"]; e_ = np.array([x1 - x0, y1 - y0], float); r_ = q.reshape(-1, 3)[P][:, :2] - [x0, y0]; t_ = np.clip(r_ @ e_ / (e_ @ e_), 0, 1)
    D[np.linalg.norm(r_ - t_[:, None] * e_, axis=1) > w_, keys.index("tie")] += 60
near = D.min(1); like = np.exp(-(D - near[:, None]) / 5.0); like /= like.sum(1, keepdims=True); like *= np.clip((46 - near) / 14, 0, 1)[:, None]

# only the surroundings of a border need work: cells of 7 mm whose neighbours hold more than one material
raw = np.where(like.sum(1) > 0.3, like.argmax(1), len(keys)); cell = np.floor((pts - pts.min(0)) / 0.007).astype(np.int64); dim = cell.max(0) + 1; flat = np.ravel_multi_index(cell.T, dim)
share = np.stack([np.bincount(flat[raw == j], minlength=dim.prod()) for j in range(len(keys) + 1)], -1).reshape(*dim, -1); share = np.stack([ndimage.uniform_filter(share[..., j].astype(np.float32), 5, mode="constant") for j in range(len(keys) + 1)], -1)
mixed = (share.sum(-1) - share[..., :-1].max(-1)) > 0.03 * np.maximum(share.sum(-1), 1e-6)
sel = mixed.ravel()[flat]; whole = P, like; P, L, pts, N, like, near = P[sel], L[sel], pts[sel], N[sel], like[sel], near[sel]

# ---------------------------------------------------------------- a thinned cloud of texels carries the labels
_, node = np.unique(np.round(pts / 0.0018).astype(np.int64), axis=0, return_index=True); node = np.sort(node); G, GN = pts[node], N[node]; tree = cKDTree(G)
def link(p, n, sigma, k, groove, GN=None):
    """Row-normalised weights from the points p to the cloud; grooves (concave folds) weaken the bond."""
    d, i = tree.query(p, k=k, distance_upper_bound=2.6 * sigma, workers=2); ok = np.isfinite(d); i = np.where(ok, i, 0); d = np.where(ok, d, 1)
    if GN is None: GN = globals()["GN"]
    dn = GN[i] - n[:, None]; bend = np.einsum("nkc,nkc->nk", dn, G[i] - p[:, None]) / np.maximum(d, 4e-4)
    w = np.where(ok, np.exp(-(d / sigma) ** 2 / 2), 0) * np.clip(np.einsum("nc,nkc->nk", n, GN[i]) * 1.6 + 0.3, 0, 1) * np.exp(-np.maximum(0, -bend) * groove)
    m = csr_matrix((w.ravel(), i.ravel(), np.arange(0, w.size + 1, k)), shape=(len(p), len(G))); s = np.asarray(m.sum(1)).ravel()
    return diags(1 / np.maximum(s, 1e-9)) @ m
near_node = tree.query(pts, workers=2)[1]; cnt = np.maximum(np.bincount(near_node, minlength=len(G)), 1); K = len(keys); I_ = np.arange(len(G))
data = np.stack([np.bincount(near_node, like[:, j], len(G)) / cnt for j in range(K)], 1); trust = data.sum(1)
protect = np.zeros(len(G), bool)
if opt.get("pattern"): t = keys.index("tie"); W = link(G, GN, 0.0045, 44, 2.2); protect = (W @ (W @ data[:, [t]]))[:, 0] > 0.16; data[protect] = np.eye(K)[t]
# grooves come from the full sculpt, not from the reduced mesh
hi = np.load(f"{WORK}/{name}_mesh.npz"); hv, hf = hi["V"].astype(np.float64), hi["F"]; hn = vertex_normals(hv, hf); hx = (hv - [0, rig["ground"], 0]) * rig["unit"]
box = ((hx > G.min(0) - 0.01) & (hx < G.max(0) + 0.01)).all(1); hx, hn = hx[box], hn[box]
if np.median(np.einsum("nc,nc->n", hn, hx - hx.mean(0))) < 0: hn = -hn
hd, hi_ = cKDTree(hx).query(G, k=6, workers=2); hw = np.exp(-(hd / 0.0012) ** 2 / 2) * np.clip(np.einsum("nkc,nc->nk", hn[hi_], GN) + 0.3, 0.02, 1); HN = np.einsum("nk,nkc->nc", hw, hn[hi_]); HN /= np.maximum(np.linalg.norm(HN, axis=1, keepdims=True), 1e-9)
d, i = tree.query(G, k=17, distance_upper_bound=0.0058, workers=2); a = np.repeat(I_, 16); d, i = d[:, 1:].ravel(), i[:, 1:].ravel(); ok = np.isfinite(d); a, i, d = a[ok], i[ok], d[ok]
lo, hi2 = np.minimum(a, i), np.maximum(a, i); _, u = np.unique(lo * len(G) + hi2, return_index=True); a, i, d = lo[u], hi2[u], d[u]
bend = np.einsum("nc,nc->n", HN[i] - HN[a], G[i] - G[a]) / np.maximum(d, 5e-4)
ew = np.exp(-(d / 0.0028) ** 2 / 2) * np.clip(np.einsum("nc,nc->n", GN[a], GN[i]) * 1.6 + 0.4, 0.02, 1) * np.maximum(np.exp(-np.maximum(0, -bend - 0.12) * opt.get("groove", 5.0)), 0.03)
unary = opt.get("trust", 0.45) * (1 - data) * np.clip(trust * 1.4, 0, 1)[:, None]
deep = (G - NK[:3, 3]) @ axis < -opt.get("neckline", 0.1); unary[deep, keys.index("skin")] += 3; data[deep, keys.index("skin")] = 0  # no skin on belly and chest
# "force" names a material for a spot (face frame, mm) and everything within reach that no groove separates from it
gq = q.reshape(-1, 3)[P][node]
if "top" in opt: t_ = gq[:, 1] > opt["top"]; unary[t_, keys.index("shirt")] += 3; data[t_, keys.index("shirt")] = 0                # a top without a collar ends below this height
for kind, x_, y_, z_, r_ in opt.get("force", []):
    inside = np.linalg.norm(gq - [x_, y_, z_], axis=1) < r_; ok = inside[a] & inside[i] & (bend > -0.35); _, comp = connected_components(coo_matrix((np.ones(ok.sum()), (a[ok], i[ok])), shape=(len(G), len(G))), directed=False)
    spot = comp == comp[np.argmin(np.linalg.norm(gq - [x_, y_, z_], axis=1))]; unary[spot] = 4 * (1 - np.eye(K)[keys.index(kind)]); print(f"  {kind}: {spot.sum()} nodes")
mine = data.argmax(1)
for sweep in range(4):
    before = mine.copy()
    for al in range(K):
        g = maxflow.Graph[float](len(G), len(a)); ids = g.add_nodes(len(G)); fixed = mine == al
        la, li = mine[a], mine[i]; A, B, Cc = ew * (la != li), ew * (la != al), ew * (li != al)  # stay/stay, stay/change, change/stay
        c1 = np.where(fixed, 1e9, unary[I_, mine]); c0_ = unary[:, al].copy()  # cost of staying, cost of changing to al
        lin = np.bincount(a, Cc - A, len(G)) + np.bincount(i, -Cc, len(G)); c0_ += np.maximum(lin, 0); c1 += np.maximum(-lin, 0)
        g.add_grid_tedges(ids, c0_, c1); g.add_edges(a, i, B + Cc - A, np.zeros(len(a))); g.maxflow(); mine = np.where(g.get_grid_segments(ids), al, mine)
    if (before == mine).all(): break

# short bumps vanish, long lines stay: every spot takes the majority of its surroundings, again and again; then specks join the material around them
smooth = link(G, HN, opt.get("smooth", 0.0042), 64, opt.get("snap", 3.0), HN)
for _ in range(opt.get("rounds", 14)):
    vote = (smooth @ np.eye(K)[mine]).argmax(1); vote = np.where(protect | (np.asarray(smooth.sum(1)).ravel() < 0.5), mine, vote)
    if (vote == mine).all(): break
    mine = vote
def tidy(mine):
    """Specks join the material around them."""
    for _ in range(2):
        same = mine[a] == mine[i]; _, comp = connected_components(coo_matrix((np.ones(same.sum()), (a[same], i[same])), shape=(len(G), len(G))), directed=False); small = (np.bincount(comp)[comp] < opt.get("speck", 60)) & ~protect
        vote = around @ (np.eye(K)[mine] * ~small[:, None]); mine = np.where(small & (vote.sum(1) > 0), vote.argmax(1), mine)      # a speck with nothing around it stays what it is
    return mine
around = link(G, GN, 0.0062, 60, 0); mine = tidy(mine)

# ---------------------------------------------------------------- the collar is a closed ring: two smooth lines around the neck, found on the unrolled surface
@njit(cache=True)
def path(cost, slope, lam):
    """Cheapest closed line through the columns of cost[row, column]; neighbouring columns differ by at most slope rows."""
    H, W = cost.shape; best = np.empty(W, np.int64); start = -1; total = 1e18
    for turn in range(2):
        acc = np.empty((H, W)); back = np.zeros((H, W), np.int64)
        for y in range(H): acc[y, 0] = cost[y, 0] + (0 if start < 0 else lam * abs(y - start) * 4)
        for x in range(1, W):
            for y in range(H):
                m = 1e18; at = y
                for k in range(max(0, y - slope), min(H, y + slope + 1)):
                    v = acc[k, x - 1] + lam * abs(k - y)
                    if v < m: m = v; at = k
                acc[y, x] = m + cost[y, x]; back[y, x] = at
        y = int(np.argmin(acc[:, W - 1])); 
        for x in range(W - 1, -1, -1):
            best[x] = y; y = back[y, x]
        start = (best[0] + best[W - 1]) // 2
    return best


if opt.get("ring", True):
    fwd = R[:, 2] - axis * (R[:, 2] @ axis); fwd /= np.linalg.norm(fwd); side = np.cross(axis, fwd); XL = (low["V"] - [0, rig["ground"], 0]) * rig["unit"]; src = low["body_src"]; BF = low["body_F"]; ray = Ray(XL[src], BF)
    CW, RH = 360, 170; top_h, step_h = 0.075, 0.001; tg = np.deg2rad(np.arange(CW) - 180.0); hg = top_h - np.arange(RH) * step_h; TT, HH = np.meshgrid(tg, hg)
    ro_ = NK[:3, 3] + HH[..., None] * axis; rd = np.cos(TT)[..., None] * fwd + np.sin(TT)[..., None] * side; pr, pu, pv, pt = ray.cast(ro_.reshape(-1, 3), rd.reshape(-1, 3)); hit = (pr >= 0) & (pt < 0.2)
    lt = np.zeros((SIZE * SIZE, K), np.float32); lt[whole[0]] = whole[1]; lt[P] = np.eye(K)[mine][near_node] * 0.35 + like * 0.65; seen = np.zeros((SIZE * SIZE, 1), np.float32); seen[whole[0]] = 1; chin = np.nonzero((head & (radial < 0.2)).ravel())[0]; lt[chin] = np.eye(K)[keys.index("skin")]; seen[chin] = 1; uvh = interp(low["body_U"], BF, pr[hit], pu[hit], pv[hit]).astype(np.float64)
    prob = np.zeros((RH * CW, K), np.float32); prob[hit] = bilinear(lt.reshape(SIZE, SIZE, K), uvh); known = np.zeros(RH * CW, np.float32); known[hit] = bilinear(seen.reshape(SIZE, SIZE, 1), uvh)[:, 0]
    prob, known = prob.reshape(RH, CW, K), known.reshape(RH, CW); rad = np.where(hit, pt, 0.2).reshape(RH, CW); front = np.abs(np.rad2deg(tg))
    ps, pj = prob[..., keys.index("skin")], prob[..., keys.index("jacket")]; pc = prob.sum(-1) - ps - pj
    # nothing known: above the ring is skin, below is jacket
    rows = np.arange(RH)[:, None]; mid_row = np.median(np.where((known > 0.5).any(0), (known > 0.5).argmax(0) + 14, 90)); un = known < 0.5; ps = np.where(un & (rows < mid_row), 1, ps); pj = np.where(un & (rows >= mid_row), 1, pj); pc = np.where(un, 0, pc)
    lift = np.zeros_like(rad); lift[2:-2] = np.clip((rad[4:] - rad[:-4]) / 0.003, 0, 1); miss = ndimage.binary_dilation(rad > 0.19, iterations=3); lift[miss] = 0
    def line(above_, below_, reward, limit=None):
        """Row of the border: everything over it belongs to above_, everything under it to below_."""
        up = np.cumsum(1 - above_, 0); dn = np.cumsum((1 - below_)[::-1], 0)[::-1]; c = np.concatenate([np.zeros((1, CW)), up[:-1]], 0) + dn - reward * lift
        if limit is not None: c = np.where(rows > limit[None], 1e6, c)
        y = path(c.astype(np.float64), 4, 0.8).astype(np.float64); w = np.exp(-(np.arange(-20, 21) / opt.get("calm", 5.5)) ** 2 / 2); w /= w.sum(); return np.convolve(np.r_[y[-20:], y, y[:20]], w, "valid")
    has = "shirt" in kinds
    low_line = line(np.maximum(ps, pc), pj, 5.0); high_line = line(ps, np.maximum(pj, pc), 5.0, np.maximum(low_line - opt.get("collar", 6), 2)) if has else low_line
    ks, kj, kc = keys.index("skin"), keys.index("jacket"), keys.index("shirt") if has else keys.index("jacket"); E = np.eye(K)
    def ring(p, field):
        """Sorts the points p by the two lines; hidden cloth (inside of the collar, under the lapel) keeps its field."""
        rn = p - NK[:3, 3]; ah = rn @ axis; flat_ = rn - ah[:, None] * axis; rr = np.linalg.norm(flat_, axis=1); an = np.rad2deg(np.arctan2(flat_ @ side, flat_ @ fwd)); cx = (an + 180) % 360; cy = (top_h - ah) / step_h
        ix, iy = np.round(cx).astype(int) % CW, np.round(cy).astype(int); seen_ = ndimage.map_coordinates(np.concatenate([rad, rad[:, :1]], 1), [np.clip(cy, 0, RH - 1), cx], order=1); vis = (iy >= 0) & (iy < RH) & (np.abs(seen_ - rr) < 0.0022); turn_ = np.arange(CW + 1)
        hl, ll = np.interp(cx, turn_, np.r_[high_line, high_line[0]]), np.interp(cx, turn_, np.r_[low_line, low_line[0]]); behind = np.clip((np.abs(an) - opt.get("lapel", 84)) / 6 + 0.5, 0, 1)[:, None]
        up_, mid_ = np.clip(hl - cy + 0.5, 0, 1)[:, None], np.clip(ll - cy + 0.5, 0, 1)[:, None]
        rest = field.copy(); rest[:, kc] += rest[:, ks]; rest[:, ks] = 0
        if has: rest = rest * (1 - behind) + (mid_ * E[kc] + (1 - mid_) * E[kj]) * behind
        return np.where(vis[:, None], up_ * E[ks] + (1 - up_) * rest, field)
    mine = tidy(np.where(protect, mine, ring(G, E[mine]).argmax(1)))
label = np.eye(K)[mine]

# ---------------------------------------------------------------- colours
fine = link(pts, N, 0.0014, 12, 0.5); field = link(pts, N, 0.0026, 30, 0.5) @ label; soft = np.exp(field * 14); soft /= soft.sum(1, keepdims=True); empty = (fine @ np.ones(len(G)) < 0.5) | (field.sum(1) < 0.5); soft[empty] = 0
if opt.get("ring", True): soft = np.where(empty[:, None], 0, ring(pts, soft))
soft[soft.sum(1) < 0.5] = 0; own = soft.argmax(1); vote = link(pts, N, 0.0045, 40, 0) @ label; lost = (vote[np.arange(len(P)), own] < 0.14) & (vote.sum(1) > 0.5) & ~empty; own = np.where(lost, vote.argmax(1), own); veil = np.zeros(len(P), bool); soft[lost] = np.eye(K)[own[lost]]
rgb, ro = C.reshape(-1, 3)[P], rough.reshape(-1, rough.shape[-1])[P]; new = np.zeros_like(rgb); nro = np.zeros_like(ro); tot = np.zeros(len(P))
border = 1 - (around @ label)[np.arange(len(G)), mine]; border = fine @ border  # 0 far away from every border
close = link(pts, N, 0.0055, 44, 0); part = np.sort(np.random.default_rng(1).choice(len(G), len(G) // 8, replace=False)); full = tree, G, GN
tree, G, GN = cKDTree(G[part]), G[part], GN[part]; wide = link(pts, N, 0.016, 50, 0) @ csr_matrix((np.ones(len(part)), (np.arange(len(part)), part)), shape=(len(part), len(full[1]))); tree, G, GN = full
for j, k in enumerate(keys):
    typical = np.exp(-(np.linalg.norm(L - kinds[k], axis=1) / (20 if k == "skin" else 13)) ** 2)  # shadows and mixtures say little about the colour
    pure = np.clip((like[:, j] - 0.86) / 0.1, 0, 1) * (own == j) * typical
    if pure.sum() < 150: continue
    val = np.concatenate([rgb * pure[:, None], ro * pure[:, None], pure[:, None]], 1); bucket = np.stack([np.bincount(near_node, val[:, c], len(G)) for c in range(val.shape[1])], 1)
    a, w = close @ bucket, wide @ bucket
    ka = np.clip(a[:, -1:] / 0.8, 0, 1); mean = ka * a[:, :-1] / np.maximum(a[:, -1:], 1e-6) + (1 - ka) * np.where(w[:, -1:] > 0.02, w[:, :-1] / np.maximum(w[:, -1:], 1e-6), np.r_[np.median(rgb[pure > 0.5], 0), np.median(ro[pure > 0.5], 0)])
    keep = (np.clip((like[:, j] - 0.6) / 0.32, 0, 1) * np.clip(typical * 3.2, 0, 1))[:, None]
    if k == "skin" and "veil" in opt:                                      # skin deep under a collar was never painted well: it takes the plain colour of the neck
        dim = b["ao"].reshape(-1)[P] / 255; veil = (own == j) & (dim < opt["veil"]); keep = keep * np.clip((dim - opt["veil"]) / 0.15 + 1, 0, 1)[:, None]; mean[veil] = np.maximum(mean[veil], 0.9 * np.r_[np.median(rgb[pure > 0.5], 0), np.zeros(ro.shape[1])])
    # soft shade of the old picture survives: brightness relative to the local mean, strongly limited
    share = soft[:, j]; new += share[:, None] * (rgb * keep + mean[:, :3] * (1 - keep)); nro += share[:, None] * (ro * keep + mean[:, 3:] * (1 - keep)); tot += share
# stains of another material: anywhere on shirt and tie, on skin and jacket only next to a border
below = (pts - NK[:3, 3]) @ axis < -opt.get("neckline", 0.1); shift = below & (own == keys.index("skin")); own[shift] = vote[shift][:, [j for j in range(K) if j != keys.index("skin")]].argmax(1) + 1; soft[shift] = np.eye(K)[own[shift]]
line_no = np.arange(len(P)); free = [keys.index(k) for k in ("shirt", "tie") if k in keys and not opt.get("pattern")]; hit_ = like[line_no, own] < 0.35
wrong = hit_ & ((np.isin(own, free) & (like.max(1) > 0.45)) | (~np.isin(own, [keys.index("tie")] if "tie" in keys else []) & ((wide @ label)[line_no, own] < 0.97)))
for k in opt.get("keep", []): wrong &= np.linalg.norm(q.reshape(-1, 3)[P] - k[:3], axis=1) > k[3]
act = (tot > 0.6) & ~(fine @ protect.astype(float) > 0.4) & ((border > 0.004) | wrong | veil) & ~((like.argmax(1) != own) & (like.max(1) > 0.6) & (vote[line_no, own] < 0.35)); new /= np.maximum(tot, 1e-6)[:, None]; nro /= np.maximum(tot, 1e-6)[:, None]
# contact shadow of the cloth that lies on top: shirt over skin, jacket over shirt, tie over shirt
order = {"skin": 0, "shirt": 1, "tie": 2, "jacket": 3}; rank = np.array([order[k] for k in keys]); above = np.stack([(rank > rank[j]).astype(float) for j in range(len(keys))], 0)
cover = np.einsum("nk,nk->n", link(pts, N, 0.0034, 26, 0) @ label, above[own]); new *= (1 - np.clip(cover * 0.8, 0, 0.28))[:, None]
fade = np.where(act, 1.0, 0.0)[:, None]; new = rgb * (1 - fade) + new * fade; nro = ro * (1 - fade) + nro * fade
out = C.reshape(-1, 3).copy(); out[P] = new; out = out.reshape(C.shape)
# single repainted texels at the borders of the charts take the median of their neighbours
calm = np.stack([cv2.medianBlur(np.clip(out[..., k], 0, 255).astype(np.uint8), 5) for k in range(3)], -1).astype(np.float32); lone = (np.abs(out - calm).max(-1) > 30) & (np.abs(out - C).max(-1) > 30); out[lone] = calm[lone]
r2 = rough.reshape(-1, rough.shape[-1]).copy(); r2[P] = nro; r2 = r2.reshape(rough.shape)
fill = ndimage.distance_transform_edt(~b["mask"], return_distances=False, return_indices=True); out, r2 = out[fill[0], fill[1]], r2[fill[0], fill[1]]
np.savez(f"{WORK}/{name}_edges.npz", color=np.clip(out + 0.5, 0, 255).astype(np.uint8), rough=np.clip(r2 + 0.5, 0, 255).astype(np.uint8))
print(f"{name:9s} " + ", ".join(f"{k} {kinds[k].round()} {int((own == j).sum())}" for j, k in enumerate(keys)) + f", {len(G)} nodes, changed {(np.abs(new - rgb).max(1) > 12).mean():.2f} of {len(P)}")
if os.environ.get("EDGE_DEBUG"):
    show = np.full((SIZE * SIZE, 3), 40, np.uint8); show[np.nonzero(zone.ravel())[0]] = 90; show[P] = np.array([[230, 150, 120], [40, 60, 160], [240, 240, 240], [220, 40, 40]], np.uint8)[own]; np.save(os.environ["EDGE_DEBUG"], show.reshape(SIZE, SIZE, 3))
