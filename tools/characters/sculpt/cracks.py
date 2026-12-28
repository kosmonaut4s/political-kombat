"""Paints over what a supplied model has left behind in its cloth: colour, relief and roughness are filled in from around it.

Usage: cracks.py <id> [out]                (without `out` the pictures of the game are replaced)
    A crack. Only the finished textures are needed. The lines are given in texture coordinates of the 2048 pictures, each with half its width
    in pixels. What touches such a band without being of the same cloth, a white cuff for instance, does not run into it.
       cracks.py ends <id,id,...|all> [out]
    The last centimetres of the sleeves, after step 14 (sleeves.py): the old shirt cuff has left a glow on the cloth that now meets the new hem,
    and some closed holes are painted black inside. The sleeve is rolled out flat, what is far too bright near the new hem or stands in SPOTS is
    filled in there, and it goes back to where the triangles of the sleeve take it from. The models are only read.
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import spsolve

from glb import Glb, bind, which

T = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'public', 'assets', 'textures')
# where the crack runs; Merz: once round the left upper arm, 14 cm below the shoulder
LINES = {
    'merz': [
        ([(276, 1040), (266, 1068), (258, 1092), (250, 1112), (246, 1130), (232, 1152), (220, 1172), (208, 1192), (200, 1204)], 15),
        ([(406, 322), (400, 336), (396, 352), (392, 374), (391, 392), (394, 406)], 16),
    ],
}
# closed holes that are dark inside, and stains: arm, degrees around it, millimetres from the wrist (minus: towards the elbow), how far to look around in mm
SPOTS = {
    'zelensky': [('l', 3, -21, 13)], 'wagenknecht': [('l', 309, -45, 18), ('r', 136, -23, 6)], 'baerbock': [('l', 200, -22, 16), ('r', 151, -13, 11)],
    'lindner': [('l', 127, -43, 14), ('l', 277, -45, 5), ('r', 151, -46, 10), ('r', 139, -35, 6), ('r', 222, -49, 7)], 'trump': [('r', 26, -72, 9)],
}
QUALITY = {'c': 90, 'n': 85, 'm': 85}


def band(lines, size):
    k = size / 2048
    m = np.zeros((size, size), np.uint8)
    for line, half in lines: cv2.polylines(m, [np.int32(np.round(np.float32(line) * k))], False, 255, max(1, round(2 * half * k)))
    return m


def lines(who, out):
    light = np.asarray(Image.open(f'{T}/sculpt_{who}_c.webp').convert('L')).astype(np.float32)
    full = band(LINES[who], light.shape[0]) > 0
    foreign = cv2.dilate((np.abs(light - np.median(light[full])) > 26).astype(np.uint8), np.ones((5, 5), np.uint8))
    for key in 'cnm':
        path = f'{T}/sculpt_{who}_{key}.webp'
        im = np.asarray(Image.open(path).convert('RGB')).copy()
        size = im.shape[0]
        mask = band(LINES[who], size)
        other = cv2.resize(foreign, (size, size), interpolation=cv2.INTER_NEAREST) * 255
        near = cv2.dilate(mask, np.ones((61, 61), np.uint8))
        new = cv2.inpaint(im, mask | (other & near), 4 * size / 2048, cv2.INPAINT_TELEA).astype(np.float32)
        # a filled strip is too smooth: it gets the weave of the cloth next to it
        soft = cv2.GaussianBlur(im.astype(np.float32), (0, 0), 3 * size / 2048)
        weave = im - soft
        shift = round(34 * size / 2048)
        for sx, sy in ((shift, shift // 2), (-shift, -shift // 2)): new += 0.5 * np.roll(weave, (sy, sx), (0, 1)) * (np.abs(np.roll(weave, (sy, sx), (0, 1))).max(-1, keepdims=True) < 10)
        a = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 1.5 * size / 2048)[..., None]
        new = im * (1 - a) + new * a
        if key == 'n':
            v = new / 127.5 - 1
            new = (v / np.maximum(1e-3, np.linalg.norm(v, axis=-1, keepdims=True)) + 1) * 127.5
            new = np.where(a > 0, new, im)
        res = Image.fromarray(np.clip(new + 0.5, 0, 255).astype(np.uint8))
        res.save(f'{out}/sculpt_{who}_{key}.webp', quality=QUALITY[key], method=6)
        back = np.asarray(Image.open(f'{out}/sculpt_{who}_{key}.webp').convert('RGB')).astype(np.float32)
        far = a[..., 0] == 0
        print(who, key, size, f'{(mask > 0).sum()} pixels filled, {os.path.getsize(f"{out}/sculpt_{who}_{key}.webp") // 1024} KB, elsewhere off by {np.abs(back - im)[far].mean():.2f} of 255')


WIDE, FINE = 720, 0.4  # the sleeve laid out flat: columns around the arm, millimetres for a row
TOP, END = -110, 6     # from here to there, in millimetres from the wrist


def cover(xy, shape, z=None):
    """Which triangle covers a pixel, a little beyond its edges too (-1: none), and where in it the middle of the pixel lies. Of several the one with the largest z wins, or
    else the one that has the middle inside. With z the picture goes on at its sides."""
    h, w = shape; tri, best, bary = np.full(shape, -1), np.full(shape, -np.inf), np.zeros((h, w, 3)); lo, hi = np.floor(xy.min(1)).astype(int) - 1, np.ceil(xy.max(1)).astype(int) + 1
    a, b, c = xy[:, 0], xy[:, 1], xy[:, 2]; d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1]); tall = np.abs(d) / np.maximum(np.linalg.norm(xy - np.roll(xy, 1, 1), axis=2).max(1), 1e-9)
    for i in np.nonzero(tall > 0.02)[0]:
        x, y = np.arange(lo[i, 0], hi[i, 0] + 1), np.arange(max(lo[i, 1], 0), min(hi[i, 1], h - 1) + 1); px, py = x[None] + 0.5 - c[i, 0], y[:, None] + 0.5 - c[i, 1]
        l0 = ((b[i, 1] - c[i, 1]) * px + (c[i, 0] - b[i, 0]) * py) / d[i]; l1 = ((c[i, 1] - a[i, 1]) * px + (a[i, 0] - c[i, 0]) * py) / d[i]; l = np.stack([l0, l1, 1 - l0 - l1], -1); out = l.min(-1) * tall[i]
        r = l @ z[i] if z is not None else np.minimum(out, 0); at = np.ix_(y, x % w) if z is not None else np.ix_(y, np.clip(x, 0, w - 1)); ok = (out > (-0.05 if z is not None else -1.1)) & (r > best[at])
        for f, v in ((tri, i), (best, r), (bary, l)): q = f[at]; q[ok] = v if np.isscalar(v) else v[ok]; f[at] = q
    return tri, bary


def around(f, x, sigma):
    """blurs a picture of the sleeve that goes on at its sides, only over the places x"""
    s = lambda a: gaussian_filter(a, (sigma, sigma * 1.2), mode=('nearest', 'wrap')); w = s(x.astype(float)); return np.stack([s(np.where(x, f[..., i], 0)) for i in range(f.shape[-1])], -1) / np.maximum(w, 1e-6)[..., None]


def bridge(f, hole, known):
    """fills the hole as smoothly as a skin of soap from everything known around it"""
    h, w = hole.shape; n = np.full(h * w, -1); y, x = np.nonzero(hole); n[y * w + x] = np.arange(len(y)); rows, cols, val, rhs, diag = [], [], [], np.zeros((len(y), f.shape[-1])), np.full(len(y), 1e-6)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        yy, xx = y + dy, (x + dx) % w; ok = (yy >= 0) & (yy < h); yy = np.clip(yy, 0, h - 1); i = ok & hole[yy, xx]; k = ok & known[yy, xx] & ~hole[yy, xx]
        rows.append(np.nonzero(i)[0]); cols.append(n[yy[i] * w + xx[i]]); val.append(np.full(i.sum(), -1.0)); diag += i | k; rhs[k] += f[yy[k], xx[k]]
    m = coo_matrix((np.concatenate(val + [diag]), (np.concatenate(rows + [np.arange(len(y))]), np.concatenate(cols + [np.arange(len(y))])))).tocsc(); s = spsolve(m, rhs); out = f.copy(); out[y, x] = s.reshape(len(y), -1); return out


def pull(f, x, y):
    """the picture of the sleeve at these places"""
    q = np.pad(f, ((0, 0), (4, 4)) + ((0, 0),) * (f.ndim - 2), mode='wrap').astype(np.float32); return cv2.remap(q, np.float32(x % WIDE + 3.5)[None], np.float32(y - 0.5)[None], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[0]


def ends(who, out):
    g = Glb(f'{T}/../characters/{who}.glb'); pr = g.body(); at = pr['attributes']; F = g.read(pr['indices']).reshape(-1, 3).astype(int); P = g.read(at['POSITION'])[:, :3].astype(float) * 1000
    U = g.read(at['TEXCOORD_0'])[:, :2].astype(float) / 65535; J = g.read(at['JOINTS_0']); lead = J[np.arange(len(P)), g.read(at['WEIGHTS_0']).argmax(1)]; names = g.joints(); B = bind(g)
    im = {k: np.asarray(Image.open(f'{T}/sculpt_{who}_{k}.webp').convert('RGB')).astype(np.float32) for k in 'cnm'}; new = {k: v.copy() for k, v in im.items()}; near = {k: np.zeros(v.shape[:2], bool) for k, v in im.items()}
    rows = round((END - TOP) / FINE); level, wide = np.mgrid[0:rows, 0:WIDE]; report = []
    for s in 'lr':
        # the sleeve laid out flat, seen from outside
        wr, el = B['hand_' + s][:3, 3] * 1000, B['lowerarm_' + s][:3, 3] * 1000; ax = (wr - el) / np.linalg.norm(wr - el); a = np.cross(ax, [0, 0, 1.0]); a /= np.linalg.norm(a); b = np.cross(ax, a)
        d = P - wr; t = d @ ax; fl = d - t[:, None] * ax; r = np.linalg.norm(fl, axis=1); turn = np.arctan2(fl @ b, fl @ a) / (2 * np.pi) % 1 * WIDE
        arm = np.isin(lead, [names.index(n + s) for n in ('lowerarm_t_', 'lowerarm_', 'elbow_h_', 'hand_') if n + s in names]) & (np.linalg.norm(d, axis=1) < 170); f = F[arm[F].all(1)]
        x = turn[f]; x = np.where((np.ptp(x, 1) > WIDE / 2)[:, None] & (x < WIDE / 2), x + WIDE, x); xy = np.stack([x, (t[f] - TOP) / FINE], -1); tri, bary = cover(xy, (rows, WIDE), r[f]); there = tri >= 0
        # hem, lining and cuff of step 14 are rings that take their colour from tiny plain spots of the pictures; everything else is the old sleeve
        _, part = connected_components(coo_matrix((np.ones(3 * len(f)), (f.ravel(), np.roll(f, 1, 1).ravel())), shape=(len(P),) * 2), False); fresh = np.zeros(len(f), bool)
        for q in np.unique(part[f[:, 0]]): k = part[f[:, 0]] == q; v = np.unique(f[k]); size = np.linalg.norm(np.ptp(P[v], 0)); fresh[k] = size > 40 and np.linalg.norm(np.ptp(U[v], 0)) * 2048 < 0.35 * size
        cloth = there & ~fresh[tri]
        # how the relief of a triangle lies on the sleeve: across, along
        E = np.stack([np.stack([x[:, i] - x[:, 0], xy[:, i, 1] - xy[:, 0, 1]], -1) for i in (1, 2)], 1) * np.stack([r[f].mean(1) * 2 * np.pi / WIDE, np.full(len(f), FINE)], -1)[:, None]; D = np.stack([U[f[:, i]] - U[f[:, 0]] for i in (1, 2)], 1) * 2048
        det = np.linalg.det(D)
        G = np.linalg.solve(np.where(np.abs(det)[:, None, None] > 1e-6, D, np.eye(2)), E); G /= np.maximum(np.linalg.norm(G, axis=2, keepdims=True), 1e-9); G = np.stack([G[:, 0], -G[:, 1]], -1); G[np.abs(np.linalg.det(G)) < 0.2] = np.eye(2)
        uv = (U[f[tri]] * bary[..., None]).sum(2); flat = {k: cv2.remap(v, np.float32(uv[..., 0] * len(v) - 0.5), np.float32(uv[..., 1] * len(v) - 0.5), cv2.INTER_LINEAR) for k, v in im.items()}
        flat['n'] = np.where(cloth[..., None], np.einsum('...ij,...j->...i', G[tri], flat['n'][..., :2] / 127.5 - 1), 0)
        # what the cloth looks like a little further up, all around the arm
        have = cloth.any(0); cut = np.where(have, rows - 1 - cloth[::-1].argmax(0), 0); cut = np.interp(np.arange(WIDE), np.nonzero(have)[0], cut[have], period=WIDE); up = (cut - level) * FINE; at_ = np.clip(np.round(cut - np.arange(14, 32, 1.5)[:, None] / FINE).astype(int), 0, rows - 1), np.arange(WIDE)
        own = np.where(cloth[at_][..., None], np.concatenate([flat['c'], flat['m']], -1)[at_], np.nan); own = np.nanmedian(np.concatenate([np.roll(own, k, 1) for k in range(-16, 17, 4)]), 0); own = gaussian_filter(np.where(np.isfinite(own), own, np.nanmedian(own, 0)), (14, 0), mode='wrap'); light = lambda c: c @ np.array([0.299, 0.587, 0.114])
        far = around(np.stack([light(flat['c']) - light(own[..., :3]), own[..., 3] - flat['m'][..., 0]], -1), cloth, 1.6) / np.stack([light(own[..., :3]) + 8, np.full(WIDE, 90)], -1); dark = -far[..., 0]; far = far.max(-1)
        seed = cloth & (up < 8) & (far > 0.3); grow = cloth & (up < 26) & (far > 0.11); bad = np.zeros_like(cloth)
        for _ in range(60):
            more = grow & (cv2.dilate(np.pad(seed, 8, mode='wrap').astype(np.uint8), np.ones((5, 5), np.uint8))[8:-8, 8:-8] > 0)
            if (more <= seed).all(): break
            seed |= more
        # beside the light runs the shadow of the old edge
        bad |= seed | cloth & (up < 26) & (dark > 0.2) & (cv2.dilate(np.pad(seed, 24, mode='wrap').astype(np.uint8), np.ones((25, 31), np.uint8))[24:-24, 24:-24] > 0)
        for arm_, deg, mm, reach in SPOTS.get(who, []):
            if arm_ != s: continue
            away = np.hypot(((wide - deg / 360 * WIDE + WIDE / 2) % WIDE - WIDE / 2) * 0.31, TOP + level * FINE - mm); beside = np.median(flat['c'][cloth & (away > reach) & (away < reach + 9)], 0)
            bad |= cloth & (away < reach) & (np.linalg.norm(flat['c'] - beside, axis=-1) > 0.22 * np.linalg.norm(beside) + 4)
        if bad.sum() * FINE * 0.31 < (2 if any(q[0] == s for q in SPOTS.get(who, [])) else 100): report.append(f'{s}: nothing to do'); continue
        disc = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 9)); fat = lambda q: cv2.dilate(np.pad(q, 16, mode='wrap').astype(np.uint8), disc)[16:-16, 16:-16] > 0
        hole = fat(bad) & cloth; hole |= cloth & (up < 3) & fat(hole & (up < 4)); known = cloth & ~hole; hem = there & ~cloth & (up > -1.6) & (np.abs(light(flat['c']) - light(own[..., :3])) < 0.5 * light(own[..., :3]) + 8)
        full = np.concatenate([flat['c'], flat['m'], flat['n']], -1); soft = around(full, known, 2.5); fine = np.where(known[..., None], full - soft, 0); fill = bridge(np.where(hem[..., None], full, soft), hole, known | hem)
        # the weave of the cloth above, mirrored down into the filled place
        top = np.where(hole.any(0), hole.argmax(0), 0); src = np.clip(2 * top - level - 3, 0, rows - 1); fill = np.where(hole[..., None], fill + 0.9 * fine[src, wide], full)
        q = np.pad(known, ((0, 0), (40, 40)), mode='wrap'); a_ = np.where(hole, np.clip(distance_transform_edt(~q, sampling=(FINE, 0.31))[:, 40:-40] / 1.3, 0, 1), 0); a_ = a_ * a_ * (3 - 2 * a_)
        q = np.pad(cloth, ((0, 0), (40, 40)), mode='wrap'); iy, ix = distance_transform_edt(~q, return_distances=False, return_indices=True); iy, ix = iy[:, 40:-40], (ix[:, 40:-40] - 40) % WIDE; fill, a_ = fill[iy, ix], a_[iy, ix]
        # and back to where the triangles take it from
        place = {}; use = np.unique(tri[cloth & (up < 34)]); before, after = light(flat['c'])[bad], light(fill[..., :3])[bad]
        for k, v in im.items():
            size = len(v)
            if size not in place: place[size] = cover(U[f[use]] * size, (size, size))
            to, w = place[size]; y, x = np.nonzero(to >= 0); j = use[to[y, x]]; p = (xy[j] * w[y, x][..., None]).sum(1); a = pull(a_, p[:, 0], p[:, 1])[:, None]; near[k][y, x] |= (a[:, 0] > 0) | (np.interp(p[:, 0] % WIDE, np.arange(WIDE), cut) - p[:, 1] < 4 / FINE)
            c = pull(fill[..., {'c': slice(0, 3), 'm': slice(3, 6), 'n': slice(6, 8)}[k]], p[:, 0], p[:, 1])
            if k == 'n': c = np.linalg.solve(G[j], c[..., None])[..., 0]; c *= np.minimum(1, 0.95 / np.maximum(np.linalg.norm(c, axis=1), 1e-6))[:, None]; c = (np.concatenate([c, np.sqrt(1 - (c ** 2).sum(1, keepdims=True))], 1) + 1) * 127.5
            new[k][y, x] = np.where(a > 0, new[k][y, x] * (1 - a) + c * a, new[k][y, x])
        report.append(f'{s}: {bad.sum() * FINE * 0.31 / 100:.1f} cm2, brightness {np.percentile(before, 2):.0f}..{np.percentile(before, 98):.0f} became {np.percentile(after, 2):.0f}..{np.percentile(after, 98):.0f}, cloth {np.median(light(own[..., :3])):.0f}')
    if all('nothing' in r for r in report): print(who, '; '.join(report), flush=True); return
    print(who, '; '.join(report + store(g, who, out, im, new, near)), flush=True)


def taken(g, size):
    """which texels any triangle uses; face and hair are meshes of their own that share the pictures"""
    used = np.zeros((size, size), np.uint8); every = np.concatenate([(g.read(p['attributes']['TEXCOORD_0'])[:, :2].astype(float) / 65535)[g.read(p['indices']).reshape(-1, 3).astype(int)] for m in g.js['meshes'] for p in m['primitives'] if 'TEXCOORD_0' in p['attributes']])
    for q in np.int32(np.round((every * size - 0.5) * 16)): cv2.fillConvexPoly(used, q, 1, cv2.LINE_8, 4)
    return used > 0


def store(g, who, out, im, new, near, grow=np.inf):
    """writes the pictures `new`, which differ from `im` at the places `near`; no file gets more than `grow` times as big as it is"""
    report = []
    for k, v in im.items():
        # what no triangle uses shines in from the side when the picture gets smaller: there the cloth goes on
        size = len(v); used = taken(g, size); dist, (iy, ix) = distance_transform_edt(~used, return_indices=True); m = ~used & (dist < 28 * size / 2048) & near[k][iy, ix]; new[k][m] = new[k][iy[m], ix[m]]
        same = (new[k] == v).all(-1); path = f'{out}/sculpt_{who}_{k}.webp'; most = os.path.getsize(f'{T}/sculpt_{who}_{k}.webp') * grow; quality = QUALITY[k]
        while True:
            Image.fromarray(np.clip(new[k] + 0.5, 0, 255).astype(np.uint8)).save(path, quality=quality, method=6)
            if os.path.getsize(path) <= most or quality < 60: break
            quality -= 4
        back = np.asarray(Image.open(path).convert('RGB')).astype(np.float32); report.append(f'{k} {os.path.getsize(path) // 1024} KB, elsewhere off by {np.abs(back - v)[same].mean():.2f}')
    return report


if __name__ == '__main__':
    if sys.argv[1] == 'ends':
        for who in which(sys.argv[2], f'{T}/../characters'): ends(who, sys.argv[3] if len(sys.argv) > 3 else T)
    else: lines(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else T)
