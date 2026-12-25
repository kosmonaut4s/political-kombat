"""Step 6b: removes what the source picture painted onto the skin although it is no part of it.

The colours of the sculpts were painted from photographs of the figure as a whole. Where glasses, earrings or strands lay in front of the
skin, their lines are still on it after the objects themselves have been taken out. The head is looked at from several sides, foreign lines are
found by their distance from the colours around them, filled from the surrounding skin (its colour from the edge of the gap, its pores mirrored
at that edge) and written back to the texels that face the viewer.

Lines next to the glasses are found by themselves (<id>_frame.npz from glasses.py). Everything else is listed in figures.json:
  "retouch": [[azimuth, elevation, [x, y, x, y, ...], radius, kind], ...]
      the points of a stroke in millimetres of that view, kind "patch" (all of it) or how far a colour has to
      stand out to be taken away; a negative number takes only what is darker than its surroundings; a colour
      [r, g, b] paints the stroke, but nothing that lies more than 5 mm in front of it or behind it
Usage: retouch.py <id> [-v]      keeps the untouched picture as <id>_bake0.npz
"""
import json, os, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2, numpy as np
from scipy import ndimage
from skimage.color import rgb2lab
from skimage.filters import apply_hysteresis_threshold
from lib import WORK, Ray, bilinear, interp, normalize, vertex_normals

cv2.setNumThreads(1)
name, debug = sys.argv[1], "-v" in sys.argv
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json"))).get(name, {})
path = f"{WORK}/{name}_bake.npz"; first = f"{WORK}/{name}_bake0.npz"
if not os.path.exists(first) or os.path.getmtime(f"{WORK}/{name}_bake.json") > os.path.getmtime(first): shutil.copy(path, first)
bake = dict(np.load(first)); low = np.load(f"{WORK}/{name}_mesh2.npz"); R, O, mm = low["R"], low["O"], float(low["mm"])
V = (low["V"][low["body_src"]] - O) @ R / mm; F = low["body_F"]; U = low["body_U"]; N = (vertex_normals(low["V"], low["F"]) @ R)[low["body_src"]]
face = (np.array(json.load(open(f"{WORK}/{name}_face.json")))[:, :3] - O) @ R / mm
ray = Ray(V, F); SIZE = bake["color"].shape[0]; C = bake["color"].astype(np.float32); Ro = bake["rough"].astype(np.float32); lost = bake["lost"].astype(np.float32)[..., None]
Y, X = np.nonzero(bake["mask"]); P = (bake["pos"][Y, X].astype(np.float64) - O) @ R / mm; k = np.nonzero((np.abs(P[:, 0]) < 150) & (P[:, 1] > -420) & (P[:, 1] < 150) & (np.linalg.norm(P, axis=1) > 1e-3))[0]; Y, X, P = Y[k], X[k], P[k]
PX = 0.2; W, H = 1150, 1300; ROW0 = 480                                                         # picture: 230 x 260 mm, the eyes on row ROW0; `down` moves it to the chest
frame = f"{WORK}/{name}_frame.npz"; wire = {k: v for k, v in np.load(frame).items() if k != "radius"} if os.path.exists(frame) else {}
BROW = ([70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]); LIDS = ([33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249])
strip = []; total = 0


def camera(az, el):
    a, e = np.radians([az, el]); f = -np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)]); r = normalize(np.cross(f, [0, 1.0, 0])); return r, np.cross(r, f), f


def spot(p, r, u): return np.stack([W / 2 + p @ r / PX, ROW0 - p @ u / PX], -1)


def fill(img, hole, inside, wide):
    """Colour from the edge of the gap, structure mirrored at that edge."""
    H, W = hole.shape
    out = img.copy(); _, (iy, ix) = ndimage.distance_transform_edt(~inside | hole, return_indices=True); out[~inside] = img[iy[~inside], ix[~inside]]
    g, w = np.where(hole[..., None], 0, out), (~hole).astype(np.float32); base = np.zeros_like(out); todo = np.ones(hole.shape, bool)
    for s in (wide, wide * 2, wide * 4, wide * 9):                                              # the narrowest average that has seen enough
        b = cv2.GaussianBlur(w, (0, 0), s); t = todo & (b > 0.12); base[t] = (cv2.GaussianBlur(g, (0, 0), s) / np.maximum(b, 1e-6)[..., None])[t]; todo &= ~t
    fine = out - cv2.GaussianBlur(g, (0, 0), wide) / np.maximum(cv2.GaussianBlur(w, (0, 0), wide), 1e-6)[..., None]
    yy, xx = np.nonzero(hole); my, mx = np.clip(2 * iy[yy, xx] - yy, 0, H - 1), np.clip(2 * ix[yy, xx] - xx, 0, W - 1); ok = ~hole[my, mx] & inside[my, mx]
    out[yy, xx] = base[yy, xx] + fine[my, mx] * ok[:, None]; return out


def view(az, el, zone, seeds=13.0, grow=6.0, dark=False, down=0.0, paint=None):
    """zone(r, u, x, y, picture) returns three masks: where lines are searched, what is filled in any case, where only strong lines count (brows)."""
    global C, Ro, total
    r, u, f = camera(az, el); x, y = np.meshgrid((np.arange(W) - W / 2 + 0.5) * PX, (ROW0 - np.arange(H) - 0.5) * PX - down); o = (x[..., None] * r + y[..., None] * u - f * 400).reshape(-1, 3)
    p, a, b, t = ray.cast(o, np.tile(f, (len(o), 1))); hit = p >= 0; img = np.zeros((H * W, 3), np.float32); ro = np.zeros((H * W, 2), np.float32); ls = np.zeros(H * W, np.float32); facing = np.zeros(H * W, np.float32); depth = np.full(H * W, 1e6)
    uv = interp(U, F, p[hit], a[hit], b[hit]).astype(np.float64); img[hit] = bilinear(C, uv); ro[hit] = bilinear(Ro, uv); ls[hit] = bilinear(lost, uv)[:, 0]; facing[hit] = -normalize(interp(N, F, p[hit], a[hit], b[hit])) @ f; depth[hit] = t[hit]
    img, ro, ls, facing, depth = img.reshape(H, W, 3), ro.reshape(H, W, 2), ls.reshape(H, W), facing.reshape(H, W), depth.reshape(H, W); inside = (depth < 1e5) & (facing > 0.12)
    search, force, hairy = zone(r, u, x, y, dict(lost=ls, facing=facing, inside=inside, depth=depth)); ys, xs = np.nonzero((search | force) & inside)
    if not len(ys): return
    pad = int(26 / PX); cut = np.s_[max(ys.min() - pad, 0):ys.max() + pad, max(xs.min() - pad, 0):xs.max() + pad]; here = inside[cut]        # everything else stays as it is
    _, (iy, ix) = ndimage.distance_transform_edt(~here, return_indices=True); full = img[cut][iy, ix]
    lab = rgb2lab(full / 255).astype(np.float32); enc = np.clip(np.stack([lab[..., 0] * 2.55, lab[..., 1] + 128, lab[..., 2] + 128], -1), 0, 255).astype(np.uint8)
    med = np.stack([cv2.medianBlur(enc[..., c], 71) for c in range(3)], -1).astype(np.float32); e = enc.astype(np.float32) - med; dist = np.sqrt((e[..., 0] / 2.55) ** 2 + 1.3 * e[..., 1] ** 2 + 1.3 * e[..., 2] ** 2); dist = cv2.GaussianBlur(dist, (0, 0), 1.0) / np.where(hairy[cut], 2.0, 1.0)
    if dark: dist[cv2.GaussianBlur(e[..., 0], (0, 0), 1.0) > 0] = 0
    part = apply_hysteresis_threshold(np.where(search[cut], dist, 0), grow, seeds) | force[cut]; part = (cv2.dilate((part & here).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) > 0) & here
    if not part.any(): return
    new, rn, soft = img.copy(), ro.copy(), np.zeros((H, W), np.float32); new[cut], rn[cut] = fill(full, part, here, 9.0), fill(ro[cut].copy(), part, here, 14.0)
    if paint is not None: new[cut][part] = np.array(paint, np.float32) + (full - cv2.GaussianBlur(full, (0, 0), 3))[part].clip(-4, 4)
    soft[cut] = cv2.GaussianBlur(cv2.dilate(part.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 1.6); hole = np.zeros((H, W), bool); hole[cut] = part; full = img
    q = spot(P + down * u, r, u); at = np.nonzero((q[:, 0] > 2) & (q[:, 0] < W - 2) & (q[:, 1] > 2) & (q[:, 1] < H - 2))[0]; uv = q[at] / [W, H]
    behind = np.abs(P[at] @ f + 400 - bilinear(np.where(depth < 1e5, depth, 1e4)[..., None].astype(np.float32), uv)[:, 0]); s = bilinear(soft[..., None], uv)[:, 0] * np.clip((bilinear(facing[..., None], uv)[:, 0] - 0.3) / 0.2, 0, 1) * (behind < 1.5); k = s > 0.01
    ty, tx, s = Y[at[k]], X[at[k]], s[k][:, None]; C[ty, tx] = C[ty, tx] * (1 - s) + bilinear(new, uv[k]) * s; Ro[ty, tx] = Ro[ty, tx] * (1 - s) + bilinear(rn, uv[k]) * s; total += int((s > 0.5).sum())
    # the space between the islands follows its nearest texel
    if debug:
        a, b = full.copy(), new.copy(); a[cv2.morphologyEx(hole.astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > 0] = [40, 90, 255]; a[~inside] = 60; b[~inside] = 60; ys, xs = np.nonzero(hole); y0, y1, x0, x1 = max(ys.min() - 40, 0), min(ys.max() + 40, H), max(xs.min() - 40, 0), min(xs.max() + 40, W)
        k_ = 520 / max(x1 - x0, 1); strip.append(np.concatenate([cv2.resize(np.clip(z[y0:y1, x0:x1], 0, 255).astype(np.uint8), (520, int((y1 - y0) * k_)), interpolation=cv2.INTER_AREA) for z in (a, b)], 0))


def polygon(ids, r, u, grow):
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [cv2.convexHull(spot(face[ids], r, u).round().astype(np.int32))], 1); return cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(grow / PX) + 1,) * 2)) > 0


def along(curves, r, u, reach):
    m = np.ones((H, W), np.uint8)
    for n in curves: cv2.polylines(m, [spot(wire[n], r, u).round().astype(np.int32)], n.startswith("rim"), 0)
    return cv2.distanceTransform(m, cv2.DIST_L2, 5) * PX < reach


def glasses(az):
    near_rim = ["rim_l", "rim_r", "bridge"] if az == 0 else (["rim_l"] if az > 0 else ["rim_r"]) + ([] if abs(az) > 70 else ["bridge"]); temple = ["temple_l"] if az > 0 else ["temple_r"]

    def zone(r, u, x, y, s):
        z = along(near_rim, r, u, 8.0)
        if az: z |= along(temple, r, u, 7.0)
        lids = polygon(LIDS[0], r, u, 1.5) | polygon(LIDS[1], r, u, 1.5); brows = polygon(BROW[0], r, u, 2.5) | polygon(BROW[1], r, u, 2.5); z &= ~lids
        if sum(opt["wire"]) > 180: z &= ~brows                                                  # a bright wire leaves nothing on dark hair
        return z, (s["lost"] > 90) & (along(near_rim + temple if az else near_rim, r, u, 6.0)) & ~lids & ~brows, brows
    return zone


if wire:
    for az in (0, 45, -45, 88, -88): view(az, 0, glasses(az))
for az, el, pts, rad, kind in opt.get("retouch", []):
    stroke = np.full((H, W), 1, np.uint8); pts = np.array(pts, float).reshape(-1, 2); pts = np.vstack([pts, pts[-1:]]); down = max(0.0, -30.0 - pts[:, 1].mean()); pts[:, 1] += down
    cv2.polylines(stroke, [np.stack([W / 2 + pts[:, 0] / PX, ROW0 - pts[:, 1] / PX], 1).round().astype(np.int32)], False, 0); far, (iy, ix) = ndimage.distance_transform_edt(stroke, return_indices=True); disc = far * PX < rad; none = np.zeros((H, W), bool)
    if isinstance(kind, list): view(az, el, lambda r, u, x, y, s: (none, disc & (np.abs(s["depth"] - s["depth"][iy, ix]) < 5), none), down=down, paint=kind)
    elif kind == "patch": view(az, el, lambda *_: (none, disc, none), down=down)
    else: view(az, el, lambda *_: (disc, none, none), abs(kind), abs(kind) * 0.45, kind < 0, down)

_, (iy, ix) = ndimage.distance_transform_edt(~bake["mask"], return_indices=True); C, Ro = C[iy, ix], Ro[iy, ix]
bake["color"], bake["rough"] = np.clip(C + 0.5, 0, 255).astype(np.uint8), np.clip(Ro + 0.5, 0, 255).astype(np.uint8); np.savez(path, **bake)
if debug and strip:
    h = max(len(s) for s in strip); cv2.imwrite(f"{WORK}/{name}_retouch.jpg", np.concatenate([np.pad(s, ((0, h - len(s)), (0, 8), (0, 0))) for s in strip], 1)[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 90])
print(f"{name}: {total} texels retouched")
