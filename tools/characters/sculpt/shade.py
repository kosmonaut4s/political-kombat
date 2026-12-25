"""Helper of clean.py: takes the shadow of the arms out of the painted cloth.

The generated colours carry the darkness behind a bent arm. As soon as the arm moves away, a black patch stays on the jacket,
and the inner side of the sleeve stays black as well. In the pose of the sculpt rays are cast from the cloth: where many of them
meet another limb first (chest to arm, arm to trunk), the wide brightness of the cloth is raised to that of the open cloth. Folds,
seams and weave are fine detail and stay; where nothing but black is left, the weave comes from a clean piece of the back.
The occlusion that bake.py computed is cast anew for the same places, against their own limb only.
Switched on with "lift": true in figures.json; "lift": [[x, y, z, r], …] names spheres (face frame, mm) that keep their colour.
"cracks": [[azimuth, [x, y, x, y, …], radius], …] names thin dark lines where the arm touched the cloth; they are filled in colour, occlusion
and normal map (points in millimetres of the view from that side, eyes at 0/0, as in retouch.py).
"""
import cv2
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from lib import WORK, Ray, interp, normalize, raster, vertex_normals

REACH, RAYS = 0.42, 72                  # metres, rays per point
ramp = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
linear = lambda c: np.where(c <= 10.31, c / 3294.6, ((c / 255 + 0.055) / 1.055) ** 2.4)
gamma = lambda c: 255 * np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


def lift(name, color, ao, relief, every, mask, pos, unit, ref, keep, cracks, fresh_, note=print):
    """color: H x H x 3 (sRGB, 0..255); ao: occlusion (0..255); every: all used texels, mask: those with a position; pos: texel positions in sculpt units; ref: sRGB of the open cloth; fresh_: share of a texel that arms.py has put in. Returns colours, occlusion and normal map."""
    low, sk, coat = np.load(f"{WORK}/{name}_mesh2.npz"), np.load(f"{WORK}/{name}_skin.npz"), np.load(f"{WORK}/{name}_parts.npz")["coat"]
    V, src, F, U, H = low["V"], low["body_src"], low["body_F"], low["body_U"], len(mask)
    O, R, mm = low["O"], low["R"], float(low["mm"])
    # which limb a point belongs to: 0 trunk, 1 left arm, 2 right arm
    bones = [str(b) for b in sk["bones"]]; share = np.zeros((len(V), 3))
    for j in range(sk["J"].shape[1]):
        limb = np.array([(1 if b.endswith("_l") else 2) if any(k in b for k in ("upperarm", "elbow", "lowerarm", "hand")) else 0 for b in bones])[sk["J"][:, j]]
        np.add.at(share, (np.arange(len(V)), limb), sk["W"][:, j])
    limb = share.argmax(1); face_limb = np.where((limb[low["F"]] == limb[low["F"]][:, :1]).all(1), limb[low["F"]][:, 0], -1)
    solid, faces, owner, at = [V], [low["F"]], [face_limb], len(V)
    for i, s in ((1, "l"), (2, "r")):
        solid.append(low[f"hand_{s}_V"]); faces.append(low[f"hand_{s}_F"] + at); owner.append(np.full(len(low[f"hand_{s}_F"]), i)); at += len(low[f"hand_{s}_V"])
    ray, owner = Ray(np.concatenate(solid), np.concatenate(faces)), np.concatenate(owner)
    # share of the open half space that another limb covers
    N = vertex_normals(V, low["F"]); rng = np.random.default_rng(3); t1 = normalize(np.cross(N, np.where(np.abs(N[:, 1:2]) < 0.9, [[0, 1.0, 0]], [[1.0, 0, 0]]))); t2 = np.cross(N, t1); cover = np.zeros(len(V))
    for i in range(RAYS):
        a, ph = (i + rng.random(len(V))) / RAYS, 2 * np.pi * rng.random(len(V)); r = np.sqrt(a)
        d = t1 * (r * np.cos(ph))[:, None] + t2 * (r * np.sin(ph))[:, None] + N * np.sqrt(1 - a)[:, None]
        p, _, _, t = ray.cast(V + N * 3 * mm, d, np.full(len(V), REACH / unit)); o = np.where(p >= 0, owner[np.maximum(p, 0)], -1)
        cover += ((o >= 0) & (o != limb)) * (1 - np.clip(t * unit / REACH, 0, 1) ** 2)
    cover /= RAYS
    ti, tb = raster(U, F, H, H); have = (ti >= 0) & mask; tri = F[ti[have]]; w = tb[have]; w3 = np.stack([1 - w.sum(1), w[:, 0], w[:, 1]], 1)
    mix = lambda a: (a[src][tri] * (w3[..., None] if a.ndim == 2 else w3)).sum(1)
    cv, nn, lb = mix(cover), normalize(mix(N)), limb[src][tri[np.arange(len(tri)), w3.argmax(1)]]
    X = pos[have] * unit; lin = linear(color[have].astype(np.float64)); rl = linear(np.asarray(ref, np.float64)); s = lin @ rl / (rl @ rl)
    # cloth of the jacket, however dark it is; black trousers are none
    off = np.linalg.norm(lin - s[:, None] * rl, axis=1) / np.linalg.norm(rl); cloth = (off < 0.10 + 0.22 * s) & (s < 2.2) & (((pos[have] - O) @ R / mm)[:, 1] < -70) & (mix(coat.astype(np.float64)) > 0.5)
    # sides that arms.py has closed: whole triangles, and the painted shadow of the groove beside them fades into them
    face = ti[have]; put = (np.bincount(face, fresh_[have], len(F)) / np.maximum(np.bincount(face, minlength=len(F)), 1))[face] > 0.5; cloth |= put; blend = put.astype(np.float64)
    if put.any():
        k = np.nonzero(cloth & ~put)[0]; far_, i = cKDTree(X[put][::3]).query(X[k], distance_upper_bound=0.016); ok = np.isfinite(far_); ok[ok] = lb[put][::3][i[ok]] == lb[k[ok]]; blend[k[ok]] = 1 - ramp(far_[ok], 0.006, 0.015)
    for k in keep: cloth &= np.linalg.norm((pos[have] - O) @ R / mm - k[:3], axis=1) > k[3]
    # wide brightness: upper half of what lies around on the same limb and the same side
    def cells():
        key = np.concatenate([np.floor(X[cloth] / 0.005).astype(np.int64), (nn[cloth] > 0).astype(np.int64), lb[cloth][:, None]], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return first, inv.ravel(), np.bincount(inv.ravel())
    # cloth in the shade keeps its hue, a black top has none (nothing can be told where the picture is black altogether)
    first, inv, cnt = cells(); tone = np.stack([np.bincount(inv, lin[cloth][:, c]) / cnt for c in range(3)], 1); light = np.linalg.norm(tone, axis=1)
    other = (tone @ rl < 0.9 * light * np.linalg.norm(rl)) & (light > 0.003); cloth[np.nonzero(cloth)[0][other[inv]]] = False
    first, inv, cnt = cells()
    mean = lambda a: np.stack([np.bincount(inv, a[:, c]) / cnt for c in range(a.shape[1])], 1)
    P, Q, B, S = mean(X[cloth]), normalize(mean(nn[cloth])), lb[cloth][first], np.bincount(inv, s[cloth]) / cnt; tree = cKDTree(P)
    dist, idx = tree.query(P, k=48, distance_upper_bound=0.02); ok = np.isfinite(dist); i2 = np.where(ok, idx, 0); ok &= ((Q[i2] * Q[:, None]).sum(-1) > 0.3) & (B[i2] == B[:, None]); ok[:, 0], i2[:, 0] = True, np.arange(len(P))
    wide = np.nanpercentile(np.where(ok, S[i2], np.nan), 60, axis=1); assert np.isfinite(wide).all()
    ww = np.where(ok, np.exp(-((np.where(ok, dist, 0) / 0.008) ** 2)), 0); wide = (wide[i2] * ww).sum(1) / ww.sum(1)
    d2, i3 = tree.query(X, k=8, distance_upper_bound=0.02); g = np.isfinite(d2); i3 = np.where(g, i3, 0); ww = np.where(g & ((Q[i3] * nn[:, None]).sum(-1) > 0.2) & (B[i3] == lb[:, None]), 1 / (np.where(g, d2, 1) + 1e-3) ** 2, 0); tot = ww.sum(1)
    sl = np.where(tot > 0, (wide[i3] * ww).sum(1) / np.maximum(tot, 1e-12), 1.0); level = np.median(s[cloth & (cv < 0.02)]); part = cloth & (tot > 0)
    hit = np.where(part, ramp(cv, 0.02, 0.12), 0); goal = sl + hit * (np.maximum(sl, 0.94 * level) - sl); up = goal / np.maximum(sl, 1e-4)
    # weave of the open back for the places where nothing is left
    full = np.zeros((H, H), bool); full[have] = part & (cv < 0.01) & (lb == 0) & (np.abs(s / np.maximum(sl, 1e-3) - 1) < 0.6); full = ndimage.binary_closing(full, iterations=3); size = ndimage.distance_transform_cdt(full, metric="chessboard"); cy, cx = np.unravel_index(size.argmax(), size.shape); r = max(8, int(size[cy, cx]) - 2)
    ratio = np.ones((H, H, 3)); ratio[have] = np.clip(lin / np.maximum(sl[:, None] * rl, 1e-5), 0.3, 2.5); patch = ratio[cy - r:cy + r, cx - r:cx + r]; patch = patch / patch.mean((0, 1)); patch = np.concatenate([np.concatenate([patch, patch[:, ::-1]], 1), np.concatenate([patch[::-1], patch[::-1, ::-1]], 1)], 0)
    yy, xx = np.nonzero(have); weave = patch[yy % len(patch), xx % len(patch)]; trust = ramp(sl / level, 0.10, 0.34)[:, None]
    fresh = lin * up[:, None] * trust + rl * goal[:, None] * weave * (1 - trust)
    done = np.where((hit > 0)[:, None], fresh, lin)
    if put.any():
        # closed sides carry the shade of the cloth around them and its weave, no stronger than it is there
        own = part & (blend < 0.02); cell = np.bincount(inv, own[cloth], len(P)); ok = cell > 3; shade = np.stack([np.bincount(inv, (done[:, c] * own)[cloth], len(P)) for c in range(3)], 1)[ok] / cell[ok, None]; T_, B_ = cKDTree(P[ok]), B[ok]; k = np.nonzero(blend > 0)[0]
        d_, i = T_.query(X[k], k=260, distance_upper_bound=0.2); g = np.isfinite(d_); i = np.where(g, i, 0); w_ = np.where(g & (B_[i] == lb[k][:, None]), 1 / (np.where(g, d_, 1) + 0.01) ** 3, 0) + 1e-12; tint = (shade[i] * w_[..., None]).sum(1) / w_.sum(1, keepdims=True)
        side = own & (cKDTree(X[put][::9]).query(X, distance_upper_bound=0.06)[0] < 0.06); rough_ = np.log(np.clip(s[side] / np.maximum(sl[side], 1e-3), 0.3, 2.5)).std() / max(np.log(patch @ [0.3, 0.59, 0.11]).std(), 1e-3); weave_ = weave[k] ** min(rough_, 1.0); done[k] = done[k] * (1 - blend[k, None]) + tint * weave_ * blend[k, None]
        flat_ = relief[have].astype(np.float64); flat_ = flat_ * (1 - blend[:, None]) + np.array([127.5, 127.5, 255.0]) * blend[:, None]; relief = relief.copy(); relief[have] = np.clip(flat_ + 0.5, 0, 255).astype(np.uint8); note(f"{name:9s} closed sides: {put.mean() * 100:.1f} % of the texels, weave at {min(rough_, 1.0):.2f}")
    new = np.where(part[:, None], np.clip(gamma(done), 0, 255), color[have]); out = color.copy(); out[have] = new
    # occlusion without the other limbs, on every second texel as in bake.py
    half = np.zeros((H, H)); half[have] = np.where(cv > 0.005, lb + 1, 0); half = half[::2, ::2]; ny = np.zeros((H, H, 3)); ny[have] = nn; ny = ny[::2, ::2]; ph_ = pos[::2, ::2]; near = 75 * mm; fresh_ao = np.zeros(half.shape, np.float32); got = np.zeros_like(fresh_ao)
    allv, allf = np.concatenate(solid), np.concatenate(faces)
    for j in range(3):
        ys, xs = np.nonzero(half == j + 1)
        if not len(ys): continue
        own = Ray(allv, allf[(owner == j) | (owner < 0)]); o, d0 = ph_[ys, xs], ny[ys, xs]; a1 = normalize(np.cross(d0, np.where(np.abs(d0[:, 1:2]) < 0.9, [[0, 1.0, 0]], [[1.0, 0, 0]]))); a2 = np.cross(d0, a1); occ = np.zeros(len(o))
        for i in range(28):
            a, ph = (i + rng.random(len(o))) / 28, 2 * np.pi * rng.random(len(o)); r_ = np.sqrt(a)
            p, _, _, t = own.cast(o + d0 * 2.5 * mm, a1 * (r_ * np.cos(ph))[:, None] + a2 * (r_ * np.sin(ph))[:, None] + d0 * np.sqrt(1 - a)[:, None], np.full(len(o), near)); occ += np.where(p >= 0, 1 - np.clip(t / near, 0, 1) ** 0.7, 0)
        fresh_ao[ys, xs] = 1 - occ / 28; got[ys, xs] = 1
    big = lambda a: cv2.resize(cv2.GaussianBlur(a, (0, 0), 1.2), (H, H), interpolation=cv2.INTER_LINEAR)
    w2 = big(got); ao = np.where(w2 > 0.3, np.maximum(ao, 255 * big(fresh_ao * got) / np.maximum(w2, 1e-3)), ao)
    # cracks that figures.json names
    if cracks:
        _, (iy, ix) = ndimage.distance_transform_edt(~have, return_indices=True); pic = np.clip(out + 0.5, 0, 255).astype(np.uint8)[iy, ix]; grey = np.array([0.3, 0.59, 0.11]); middle = lambda im: np.stack([cv2.medianBlur(im[iy, ix][..., c], 17) for c in range(3)], -1).astype(np.float32)
        dark = 1 - (pic @ grey + 4) / (middle(pic) @ grey + 4); bend = np.linalg.norm(relief[iy, ix].astype(np.float32) - middle(relief), axis=-1) / 127.5; q = (pos - O) @ R / mm; nq = np.zeros((H, H, 3)); nq[have] = nn @ R; crack = np.zeros((H, H), bool); trunk = have.copy(); trunk[have] = lb == 0
        for az, pts, rad in cracks:
            a = np.radians(az); f, side = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)]); x, y = q @ side, q[..., 1]; pts = np.array(pts, float).reshape(-1, 2); far = np.full((H, H), 1e9)
            for A, B in zip(pts[:-1], pts[1:]): e = B - A; t = np.clip(((x - A[0]) * e[0] + (y - A[1]) * e[1]) / (e @ e), 0, 1); far = np.minimum(far, np.hypot(x - A[0] - t * e[0], y - A[1] - t * e[1]))
            zone = trunk & (far < rad) & (nq @ f > 0.3)
            if zone.any(): zone &= q @ f > np.percentile((q @ f)[zone], 90) - 60; crack |= zone & ((dark > 0.04) | (bend > 0.07) | (far < rad * 0.5))
        # filled from the cloth around it in space, not in the picture, where the neighbour may be another garment
        wide = (cv2.dilate(crack.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) & trunk; cy, cx = np.nonzero(wide); fy, fx = np.nonzero(trunk & ~wide & (dark < 0.12)); tree = cKDTree(pos[fy, fx]); d_, i_ = tree.query(pos[cy, cx], k=40, distance_upper_bound=12 * mm); ok = np.isfinite(d_); i_ = np.where(ok, i_, 0)
        ww = np.where(ok & ((nq[fy[i_], fx[i_]] * nq[cy, cx][:, None]).sum(-1) > 0.4), np.exp(-((np.where(ok, d_, 0) / (4 * mm)) ** 2)) + 1e-6, 0); tot = ww.sum(1); k = tot > 0; cy, cx, i_, ww = cy[k], cx[k], i_[k], (ww[k] / tot[k][:, None])[..., None]
        fresh, fresh_ao, soft = out.copy(), ao.copy(), np.zeros((H, H), np.float32); grain = out - np.stack([cv2.GaussianBlur(out[..., c].astype(np.float32), (0, 0), 3.0) for c in range(3)], -1); fresh[cy, cx] = np.clip((out[fy[i_], fx[i_]] * ww).sum(1) + 0.7 * grain[fy[i_[:, 0]], fx[i_[:, 0]]], 0, 255); fresh_ao[cy, cx] = (ao[fy[i_], fx[i_]] * ww[..., 0]).sum(1); soft[cy, cx] = 1
        soft = soft[..., None]; out = out * (1 - soft) + fresh * soft; ao = np.where(soft[..., 0] > 0, np.maximum(ao, fresh_ao), ao); free = (have & ~wide).astype(np.float32); seen = cv2.GaussianBlur(free, (0, 0), 3.0)[..., None]
        flat = np.where(seen > 0.15, cv2.GaussianBlur((relief.astype(np.float32) - 127.5) * free[..., None], (0, 0), 3.0) / np.maximum(seen, 1e-4) + 127.5, [127.5, 127.5, 254.0]); relief = np.clip(relief * (1 - soft) + flat * soft, 0, 255).astype(np.uint8)
        note(f"{name:9s} cracks filled: {int(crack.sum())} texels")
    note(f"{name:9s} shadow of the arms: {(part & (up > 1.15)).mean() * 100:.1f} % of the texels raised, up to x{np.percentile(up[part], 99.5):.1f}, {(part & (up > 1.15) & (trust[:, 0] < 0.5)).mean() * 100:.1f} % rewoven from a patch of {2 * r} px, open cloth at {level:.2f}")
    # rims and the space between the islands follow the nearest texel of the surface, otherwise the old shadow stands along every border (hands and caps stay)
    good = have | (every & (ndimage.distance_transform_edt(~have) > 3)); _, (iy, ix) = ndimage.distance_transform_edt(~good, return_indices=True)
    return out[iy, ix], np.clip(ao + 0.5, 0, 255).astype(np.uint8)[iy, ix], relief[iy, ix]
