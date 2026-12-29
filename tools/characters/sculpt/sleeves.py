"""Step 14: clean ends for the sleeves of the finished figures. The torn cloth at the wrists goes, a new hem, a lining and a shirt cuff come, wide enough for the
new hands. They look like the cloth beside them: every new piece gets its texture coordinates from a plain spot in the pictures of the figure.

Usage: sleeves.py <id,id,...|all> [folder with the figures without hands] [folder for the results]   (SCULPT_WORK/bare and SCULPT_WORK/sleeves without them; needs worn.mjs)
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from scipy.interpolate import RegularGridInterpolator
from scipy.ndimage import median_filter
from glb import Glb, bind, which
from lib import WORK, Ray, normalize, vertex_normals

T = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/textures/sculpt_')); SIZE = 2048; COL = 36; PH = 2 * np.pi * np.arange(COL) / COL
DEG = np.pi / 180
# whose cloth is torn far up the sleeve, who wears a shirt with cuffs, who wears knitwear, whose hem stands off from what is below it
TORN = ['lindner']; SHIRT = 'scholz merz habeck soeder weidel putin trump lindner gysi lauterbach pistorius'.split(); KNIT = ['zelensky']; STEP = SHIRT + ['merkel']


def smooth(x, w):
    """values around the arm, blurred over w degrees"""
    return sum(np.roll(x, k) * np.exp(-0.5 * (k * 360 / len(x) / w) ** 2) for k in range(-len(x) // 3, len(x) // 3 + 1)) / sum(np.exp(-0.5 * (k * 360 / len(x) / w) ** 2) for k in range(-len(x) // 3, len(x) // 3 + 1))


def raster(tri):
    """where the pictures of a figure hold something"""
    m = np.zeros((SIZE, SIZE), np.uint8)
    for t in tri: cv2.fillConvexPoly(m, np.round(t * SIZE * 16).astype(np.int32), 255, lineType=cv2.LINE_8, shift=4)
    return m


class Cloth:
    """finds plain spots of cloth in the pictures of a figure"""
    def __init__(s, who, tri):
        s.im = [cv2.resize(cv2.imread(T + who + f'_{k}.webp', cv2.IMREAD_UNCHANGED)[..., :3], (SIZE, SIZE), interpolation=cv2.INTER_AREA).astype(np.float32) for k in 'cnm']
        s.mask = raster(tri); s.blur = {}
    def seen(s, uv):
        """colour and mask at these places"""
        y, x = np.clip((uv[:, 1] * SIZE).astype(int), 0, SIZE - 1), np.clip((uv[:, 0] * SIZE).astype(int), 0, SIZE - 1); return s.im[0][y, x], s.im[2][y, x]
    def spot(s, colour, mask, half):
        """the plainest square of 2 * half + 1 texels that looks like that: middle, half its size, colour, mask, how good it is"""
        k = (2 * half + 1,) * 2
        if half not in s.blur:
            var = lambda a: np.sqrt(np.maximum((cv2.blur(a * a, k) - cv2.blur(a, k) ** 2).sum(2), 0)); c, n, m = s.im
            s.blur[half] = (cv2.erode(s.mask, np.ones((2 * half + 7,) * 2, np.uint8)) > 0, cv2.blur(c, k), cv2.blur(m, k), var(c) + 0.3 * var(n) + 0.4 * var(m) + 0.25 * np.linalg.norm(cv2.blur(n, k) - [255, 128, 128], axis=2))
        ok, c, m, rest = s.blur[half]; score = np.where(ok, rest + 1.2 * np.linalg.norm(c - colour, axis=2) + 0.35 * np.linalg.norm(m - mask, axis=2), 1e9)
        y, x = np.unravel_index(score.argmin(), score.shape); return np.array([x + 0.5, y + 0.5]) / SIZE, half / SIZE * 0.8, c[y, x], m[y, x], score[y, x]


def grid(rows, frame, seam=None):
    """rows: list of (height for every spoke, radius for every spoke); rings around the arm joined to a skin, seen from outside. One more column so the picture does not run backwards."""
    wr, ax, a, b = frame; sp = np.cos(PH)[:, None] * a + np.sin(PH)[:, None] * b; g = np.stack([wr + sp * r[:, None] + ax * t[:, None] for t, r in rows]); m = len(rows)
    i = np.arange(m * COL).reshape(m, COL); p, q = i[:-1], i[1:]; p2, q2 = np.roll(p, -1, 1), np.roll(q, -1, 1)
    f = np.concatenate([np.stack([p, p2, q2], -1).reshape(-1, 3), np.stack([p, q2, q], -1).reshape(-1, 3)]); v = g.reshape(-1, 3)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); turn = (fn[:COL] * sp).sum() < 0
    n = vertex_normals(v, f[:, ::-1] if turn else f).reshape(m, COL, 3); g, n = np.concatenate([g, g[:, :1]], 1), np.concatenate([n, n[:, :1]], 1)
    i = np.arange(m * (COL + 1)).reshape(m, COL + 1); p, q = i[:-1, :-1], i[1:, :-1]
    f = np.concatenate([np.stack([p, p + 1, q + 1], -1).reshape(-1, 3), np.stack([p, q + 1, q], -1).reshape(-1, 3)]); return g, n, (f[:, ::-1] if turn else f)


def hands(g, who):
    """both new hands in the pose the figure was modelled in, with wrists and elbows there; what worn.mjs wrote"""
    r = json.load(open(f'{WORK}/worn/{who}.json')); p = np.fromfile(f'{WORK}/worn/{who}.bin', '<f4').reshape(-1, 3).astype(float)
    f = np.fromfile(f'{WORK}/worn/faces.bin', '<u4').reshape(-1, 3); n = len(p) // 2; f = f[(f < n).all(1)]; B = bind(g); out = {}
    for h, s in enumerate('lr'): m = B['hand_' + s]; out[s] = ((p[h * n:(h + 1) * n] - np.array(r['rest']['hand_' + s])) @ m[:3, :3].T + m[:3, 3], m[:3, 3], B['lowerarm_' + s][:3, 3])
    return out, f, r['scale'], r['rest'], B


def polar(V, f, frame, ts, mm, ph, far=110):
    """distance of the first cloth or skin from the axis of the forearm, seen from outside: for every angle and height"""
    wr, ax, a, b = frame; sp = np.cos(ph)[:, None] * a + np.sin(ph)[:, None] * b; o = (wr + sp[:, None] * far * mm + ax * ts[None, :, None]).reshape(-1, 3); d = np.repeat(-sp, len(ts), 0)
    p, u, v, r = Ray(V, f).cast(o, d, np.full(len(o), (far + 30) * mm)); r = np.where(p >= 0, far * mm - r, np.nan)
    return r.reshape(len(ph), -1), p.reshape(len(ph), -1), np.stack([1 - u - v, u, v], -1).reshape(len(ph), -1, 3)


def path(S, cost):
    """the way around the arm along which S is largest, without jumps"""
    n, m = S.shape; d = np.abs(np.arange(m)[:, None] - np.arange(m)[None]) * cost
    acc = np.zeros((2 * n, m)); back = np.zeros((2 * n, m), int)
    for i in range(2 * n):
        if i: c = acc[i - 1][None] - d; back[i] = c.argmax(1); acc[i] = c.max(1) + S[i % n]
        else: acc[i] = S[0]
    k = acc[-1].argmax(); way = [k]
    for i in range(2 * n - 1, 0, -1): k = back[i][k]; way.append(k)
    way = np.array(way[::-1]); mid = n // 2; return np.roll(way[mid:mid + n], mid)


def plane(h, ph, limit):
    """the straight cut that fits a line around the arm best, no steeper than `limit`"""
    M = np.stack([np.ones(len(ph)), np.cos(ph), np.sin(ph)], 1); w = np.ones(len(ph))
    for _ in range(60): x = np.linalg.lstsq(M * np.sqrt(w)[:, None], h * np.sqrt(w), rcond=None)[0]; w = 1 / np.maximum(np.abs(h - M @ x), 5e-4)
    k = np.hypot(x[1], x[2]); x[1:] *= min(1, limit / max(k, 1e-9)); return x


def look(who, g, P=None):
    """what both arms look like now"""
    pr = g.body(); at = pr['attributes']; P = g.read(at['POSITION']).astype(float) if P is None else P; F = g.read(pr['indices']).reshape(-1, 3).astype(int); J = g.read(at['JOINTS_0'])
    w = g.read(at['WEIGHTS_0']).astype(float); names = g.joints(); H, hf, sc, rest, B = hands(g, who); mm = 0.001 * sc; arms = {}
    lead = J[np.arange(len(P)), w.argmax(1)]
    for s in 'lr':
        q, wr, el = H[s]; ax = normalize(wr - el); R = B['hand_' + s][:3, :3]; at_ = lambda n: R @ (np.array(rest[n + '_' + s]) - np.array(rest['hand_' + s]))
        along, across = normalize(at_('middle_01')), at_('index_01') - at_('pinky_01'); back = np.cross(along, across) * (1 if s == 'r' else -1)
        a = normalize(back - (back @ ax) * ax); b = np.cross(ax, a); b *= np.sign(b @ across); frame = (wr, ax, a, b)
        arm = np.isin(lead, [names.index(k + s) for k in ('lowerarm_t_', 'lowerarm_', 'elbow_h_')]); f = F[arm[F].all(1) & (np.linalg.norm(P[F].mean(1) - wr, axis=1) < 0.17)]
        ph = np.arange(0, 360, 3) * DEG; ts = np.arange(-100, 20, 0.5) * mm; r, p, bc = polar(P, f, frame, ts, mm, ph); skin, _, _ = polar(q, hf, frame, ts, mm, ph, 60)
        arms[s] = dict(frame=frame, arm=arm, f=f, ph=ph, ts=ts, r=r, p=p, bc=bc, skin=skin, q=q)
    return dict(P=P, F=F, J=J, w=w, names=names, mm=mm, arms=arms, at=at, pr=pr)


def lines(who, o):
    """where the old hem runs around the arm, and where the cloth ends"""
    mm = o['mm']
    for s, A in o['arms'].items():
        r, ts = A['r'], A['ts']; wrist = np.nanmean(A['skin'][:, np.abs(ts + 10 * mm) < 8 * mm]); have = np.isfinite(r) & (r > 0.9 * np.where(np.isfinite(A['skin']), A['skin'], wrist))
        end = np.array([ts[np.nonzero(h)[0][-1]] if h.any() else np.nan for h in have]); end = np.where(np.isfinite(end), end, np.nanmedian(end))
        if who in STEP:
            k = 3; c = np.where(have, r, np.nan); up = np.full_like(r, np.nan); up[:, k:-k] = c[:, :-2 * k] - c[:, 2 * k:]; S = np.clip(np.nan_to_num(up / mm, nan=-0.5), -1, 6)
            S[:, ts > 8 * mm] -= 5; S[:, ts < -80 * mm] -= 5; h = ts[path(S, 0.12)]
        else: h = end.copy()
        A.update(end=end, h=h, wrist=wrist); x = plane(h, A['ph'], np.inf)
        tilt = np.degrees(np.arctan2(np.hypot(x[1], x[2]), np.nanmedian(r[:, 100])))
        print(f"  {who} {s}: wrist {wrist/mm:.0f} mm, hem {np.median(h)/mm:.0f} ({h.min()/mm:.0f}..{h.max()/mm:.0f}) tilt {tilt:.0f}, cloth ends {np.median(end)/mm:.0f} ({end.min()/mm:.0f}..{end.max()/mm:.0f}), top of the hem line at {np.degrees(A['ph'][h.argmin()]):.0f} deg")


at36 = lambda x, ph: np.interp(PH, ph, x, period=2 * np.pi)


def fill(x, ph):
    """closes gaps in values around the arm"""
    k = np.isfinite(x); return np.interp(ph, ph[k], x[k], period=2 * np.pi)


def tailor(who, o):
    """The sleeves hang wide below the raised arms the figures were modelled with; towards the wrist they are taken in, folds and all"""
    P, N, mm = o['P'].copy(), o['N'].copy(), o['mm']
    for s, A in o['arms'].items():
        wr, ax, a, b = A['frame']; ph, ts, r, skin = A['ph'], A['ts'], A['r'], A['skin']; k = np.abs(ts - (np.median(A['h']) - 10 * mm)) < 8 * mm
        base = smooth(fill(np.nanmedian(np.where(r > A['wrist'] * 0.9, r, np.nan)[:, k], 1), ph), 12); k = np.abs(ts + 22 * mm) < 8 * mm
        sk = smooth(fill(np.nanmedian(skin[:, k], 1), ph), 14)
        low = 0.5 - 0.5 * np.cos(ph - 75 * DEG); aim = sk + ((10 + 9 * low) if who not in KNIT else (6 + 2 * low)) * mm; q = smooth(np.clip(aim / base, 0.5, 1), 14)
        on = np.nonzero(A['arm'] & (np.linalg.norm(P - wr, axis=1) < 0.32))[0]; start = -(170 if who not in KNIT else 75) * mm; stop = -(35 if who not in KNIT else 45) * mm
        def move(p):
            d = p - wr; t = d @ ax; fl = d - t[:, None] * ax; an = np.arctan2(fl @ b, fl @ a) % (2 * np.pi); u = np.clip((t - start) / (stop - start), 0, 1); u = u * u * (3 - 2 * u)
            return wr + t[:, None] * ax + fl * (1 + (np.interp(an, ph, q, period=2 * np.pi) - 1) * u)[:, None]
        thick = np.where(np.isfinite(skin), skin, np.nan)
        prof = np.array([np.interp(ts, ts[np.isfinite(k)], k[np.isfinite(k)]) if np.isfinite(k).any() else np.full(len(ts), A['wrist']) for k in thick])
        prof = np.maximum.accumulate(prof[:, ::-1], 1)[:, ::-1]; prof = np.stack([smooth(prof[:, j], 9) for j in range(len(ts))], 1); room = (6.5 if who in SHIRT else 3.5) * mm
        least = RegularGridInterpolator((np.append(ph, 2 * np.pi), ts), np.concatenate([prof, prof[:1]]) + room, bounds_error=False, fill_value=None); inner = move
        # and nowhere may they lie on the skin
        def move(p):
            v = inner(p); d = v - wr; t = d @ ax; fl = d - t[:, None] * ax; rad = np.linalg.norm(fl, axis=1); an = np.arctan2(fl @ b, fl @ a) % (2 * np.pi)
            lo = least(np.stack([an, np.clip(t, ts[0], 0)], 1)); w = np.clip((t + 0.105) / 0.025, 0, 1) * (t < 0.012); x = (rad - lo) / (1.5 * mm)
            soft = lo + 1.5 * mm * np.where(x > 8, x, np.log1p(np.exp(np.minimum(x, 8))))
            return wr + t[:, None] * ax + fl * (1 + (np.maximum(soft, rad) / np.maximum(rad, 1e-6) - 1) * w * keep)[:, None]
        d0 = P[on] - wr; t0 = d0 @ ax; f0 = d0 - t0[:, None] * ax
        keep = ((np.linalg.norm(f0, axis=1) > 0.55 * np.interp(np.arctan2(f0 @ b, f0 @ a) % (2 * np.pi), ph, base, period=2 * np.pi)) & ((N[on] * f0).sum(1) > 0)).astype(float)
        p = P[on]; e = 2e-4; Jm = np.stack([(move(p + e * np.eye(3)[i]) - move(p - e * np.eye(3)[i])) / (2 * e) for i in range(3)], -1)
        N[on] = normalize(np.linalg.solve(np.transpose(Jm, (0, 2, 1)), N[on][..., None])[..., 0]); P[on] = move(p)
        print(f"  {who} {s}: sleeve taken in to {q.min()*100:.0f}..{q.max()*100:.0f} % at the wrist")
    o['P'], o['N'] = P, N


def torn(who, A, mm, cloth, uv):
    """what is no good any more on the way down the sleeve: shirt that shows through, holes with something inside, flaps that stand off"""
    r, p, bc, ts = A['r'], A['p'], A['bc'], A['ts']; w = int(20 * mm / (ts[1] - ts[0])); q = np.where(np.isfinite(r), r, 0)
    base = median_filter(np.concatenate([q[-16:], q, q[:16]]), size=(31, w), origin=(0, w // 2 - 2), mode='nearest')[16:-16]; u = (uv[A['f'][np.maximum(p, 0)]] * bc[..., None]).sum(2)
    c, m = cloth.seen(u.reshape(-1, 2)); lum = (c @ np.array([0.114, 0.587, 0.299])).reshape(r.shape); dye = np.maximum(m[:, 0], m[:, 2]).reshape(r.shape)
    own = np.median(lum[(p >= 0) & (dye > 200)]) if ((p >= 0) & (dye > 200)).any() else 40; white = (p >= 0) & (dye < 140) & (lum > own + 38) if who in SHIRT else np.zeros_like(r, bool)
    off = (p >= 0) & ((r > base + 6 * mm) | (r < base - 6 * mm)); return ~np.isfinite(r) | white | off if who in TORN else white


def shape(who, o, cloth, uv):
    """where hem, lining and cuff of both arms run"""
    mm = o['mm']; kind = 'shirt' if who in SHIRT else 'knit' if who in KNIT else 'plain'; mids = []
    for s, A in o['arms'].items():
        x = plane(A['h'], A['ph'], np.inf); mids.append(x[0])
    goal = {'shirt': (-25, -18), 'plain': (-26, -15), 'knit': (-5, -3)}[kind]; mid = np.clip(np.mean(mids), goal[0] * mm, goal[1] * mm)
    for s, A in o['arms'].items():
        ph, ts, r, h, skin = A['ph'], A['ts'], A['r'], A['h'], A['skin']; idx = lambda t: np.clip(np.round((t - ts[0]) / (ts[1] - ts[0])).astype(int), 0, len(ts) - 1)
        R = np.nanmedian(r[:, idx(np.array([-45 * mm]))[0]]); x = plane(h, ph, R * np.tan(4 * DEG)); x[0] = mid; tilt = x[1] * np.cos(ph) + x[2] * np.sin(ph); top = x[0] + tilt
        # the old cloth is good up to a little before its end; there the new one begins
        low = np.minimum(h - (5 if kind != 'knit' else 9) * mm, top - 9 * mm); bad = torn(who, A, mm, cloth, uv); up = []
        for i in range(len(ph)):
            k0, k1 = idx(np.array([-84 * mm, low[i]])); b = bad[i, k0:k1 + 4]; k = np.nonzero(b[:-1] & b[1:])[0]
            if len(k): x_ = max(ts[k0 + k[0]] - 6 * mm, -82 * mm); up.append((round(np.degrees(ph[i])), round(x_ / mm))); low[i] = min(low[i], x_)
        if up: print(f"  {who} {s}: cut higher where it is torn: " + ' '.join(f'{a}:{b}' for a, b in up))
        low = np.array([low[(np.arange(i - 3, i + 4)) % len(ph)].min() for i in range(len(ph))]); low = np.minimum(smooth(low, 7), low + 1.5 * mm)
        if who in TORN: low = np.interp(ph, PH, at36(low, ph), period=2 * np.pi)  # the new cloth has no corners in between
        c = np.where((r > 0.9 * np.where(np.isfinite(skin), skin, A['wrist'])) & ~bad, r, np.nan)
        on = np.array([np.nanmedian(c[i, max(k - 2, 0):k + 3]) if np.isfinite(c[i, max(k - 2, 0):k + 3]).any() else np.nan for i, k in enumerate(idx(low))]); on = fill(on, ph)
        from_ = np.array([on[(np.arange(i - 6, i + 7)) % len(ph)].max() for i in range(len(ph))]); shut = np.array([from_[(np.arange(i - 6, i + 7)) % len(ph)].min() for i in range(len(ph))])
        on = smooth(np.maximum(shut, on), 4)
        # how far the old cloth goes on below the new one. Where it is cut out steeply the two would hardly overlap across the line, and gaps open between them
        steep = np.abs(np.roll(low, -1) - np.roll(low, 1)) / (2 * (ph[1] - ph[0]) * on) if who in TORN else np.zeros(len(ph)); lap = (2 + 1.5 * np.minimum(steep, 1)) * mm * np.sqrt(1 + steep ** 2)
        # how wide the sleeve is at its end: as at its old end, where the vent stood open as beside it
        end = np.minimum(h, top) - 2.5 * mm
        wide = np.array([np.nanmedian(c[i, max(k - 4, 0):k + 1]) if np.isfinite(c[i, max(k - 4, 0):k + 1]).any() else np.nan for i, k in enumerate(idx(end))]); wide = fill(wide, ph)
        wide = 0.5 * smooth(wide, 16) + 0.5 * smooth(np.median(np.stack([np.roll(wide, j) for j in range(-4, 5)]), 0), 10)
        sk = np.array([np.nanmedian(skin[i, idx(np.array([-22 * mm]))[0] - 10:idx(np.array([-22 * mm]))[0] + 10]) for i in range(len(ph))]); sk = smooth(fill(sk, ph), 12)
        wide = np.maximum(wide, sk + (9 if kind == 'shirt' else 6) * mm)
        A.update(kind=kind, top=top, low=low, lap=lap, lip=who in TORN, on=on, wide=wide, sk=sk, shirt=top + 13 * mm if kind == 'shirt' else None)
        inside = lambda at: smooth(fill(np.array([np.nanmin(c[i, max(k - 3, 0):k + 4]) if np.isfinite(c[i, max(k - 3, 0):k + 4]).any() else np.nan for i, k in enumerate(idx(np.minimum(at, low)))]), ph), 6)
        A['up26'], A['up12'] = np.minimum(inside(top - 26 * mm), wide) - 1.6 * mm, np.minimum(np.where(top - 12 * mm < low, inside(top - 12 * mm), on + (wide - on) * np.clip((top - 12 * mm - low) / (top - low), 0, 1)), wide) - 1.6 * mm
        gap = np.maximum(wide - 4.2 * mm, sk + 3.5 * mm); A['cuff'] = smooth(np.clip(0.45 * (sk + 5.5 * mm) + 0.55 * gap, sk + 4 * mm, gap), 18)
        print(f"  {who} {s} ({kind}): old hem {np.median(h)/mm:.0f}, new {mid/mm:.0f} mm, band {((top-low)/mm).min():.0f}..{((top-low)/mm).max():.0f} mm,"
              f" sleeve {wide.min()/mm:.0f}..{wide.max()/mm:.0f}, cuff {A['cuff'].min()/mm:.0f}..{A['cuff'].max()/mm:.0f}, skin {sk.min()/mm:.0f}..{sk.max()/mm:.0f}")


def rows(A, mm):
    """the new pieces as rings around the arm: cloth, lining, shirt cuff and its inside"""
    ph = A['ph']; g = lambda x: at36(x, ph); top, low, on, wide, sk = (g(A[k]) for k in ('top', 'low', 'on', 'wide', 'sk')); L = top - low; parts = []; ease = lambda x: x * x * (3 - 2 * x)
    body = [(low + L * k, on + 0.35 * mm + (wide - on) * ease(k)) for k in (0, 0.25, 0.5, 0.75)] + [(top - 1.2 * mm, wide + 0.3 * mm), (top - 0.35 * mm, wide), (top, wide - 0.75 * mm), (top - 0.35 * mm, wide - 1.5 * mm)]
    if A['kind'] == 'knit':
        body = [(low, on + 0.35 * mm), (low + 0.8 * mm, on + 0.9 * mm)] + [(low + L * k, on + 0.9 * mm + (wide - on) * ease(k)) for k in (0.35, 0.7)] + \
               [(top - 1.4 * mm, wide + 0.9 * mm), (top - 0.4 * mm, wide + 0.4 * mm), (top, wide - 0.8 * mm), (top - 0.4 * mm, wide - 2 * mm)]
    if A['lip']: body = [(low - 0.3 * mm, on - 3 * mm)] + body  # its upper edge turns in: where it stands off the old cloth, no gap opens below it
    parts.append(('cloth', body)); inner = top - 1.2 * mm, wide - 1.9 * mm
    if A['kind'] == 'shirt':
        end, cu = g(A['shirt']), g(A['cuff'])
        parts.append(('lining', [inner, (top - 12 * mm, np.minimum(0.5 * (wide - 1.9 * mm + cu) + 0.4 * mm, g(A['up12']))), (top - 26 * mm, np.minimum(cu + 0.2 * mm, g(A['up26'])))]))
        # the outer end of the cuff lies over the inner one: along the little finger there is a small step
        seam = 262 * DEG; way = (PH - seam) % (2 * np.pi); lap = 1.5 * mm * ease(np.clip((way - 285 * DEG) / (75 * DEG), 0, 1)); cu = cu + lap
        parts.append(('shirt', [(top - 26 * mm, np.minimum(cu + 0.6 * mm, g(A['up26']) + 0.2 * mm)), (top - 12 * mm, np.minimum(cu + 0.45 * mm, g(A['up12']) - 0.4 * mm)), (top - 3 * mm, cu + 0.3 * mm),
                                (end - 6.3 * mm, cu), (end - 5.6 * mm, cu - 0.35 * mm), (end - 4.9 * mm, cu), (end - 1.1 * mm, cu), (end - 0.3 * mm, cu - 0.3 * mm), (end, cu - 1 * mm), (end - 0.3 * mm, cu - 1.7 * mm)]))
        parts.append(('inside', [(end - 1.1 * mm, cu - 2 * mm), (end - 11 * mm, 0.5 * (cu + sk) - 1 * mm), (end - 24 * mm, 0.9 * sk)]))
    else: parts.append(('lining', [inner, (top - 12 * mm, 0.5 * (wide + sk) - 1 * mm), (top - 26 * mm, 0.9 * sk)]))
    return parts


def crossing(P, i, j, f, arms):
    """where the edge between two corners meets the line, which may be bent between them; f is the answer for a straight one"""
    A = min(arms, key=lambda A: np.linalg.norm(P[i] - A['frame'][0])); wr, ax, a, b = A['frame']; x = np.linspace(0, 1, 33); d = P[i] + (P[j] - P[i]) * x[:, None] - wr; t = d @ ax; fl = d - t[:, None] * ax
    an = np.arctan2(fl @ b, fl @ a) % (2 * np.pi); h = t - np.interp(an, A['ph'], A['low'] + A['lap'], period=2 * np.pi); k = np.nonzero((h[:-1] > 0) != (h[1:] > 0))[0]
    if not len(k): return f
    k = k[np.abs(x[k] - f).argmin()]; return x[k] + (x[k + 1] - x[k]) * h[k] / (h[k] - h[k + 1])


def cut(o, bent):
    """takes the old ends off along the line where the new cloth begins"""
    P, F, mm = o['P'], o['F'], o['mm']; n = len(P); g = np.full(n, -1.0); N = o['N']; gone = np.zeros(n, bool)
    for s, A in o['arms'].items():
        wr, ax, a, b = A['frame']; d = P - wr; t = d @ ax; fl = d - t[:, None] * ax; rad = np.linalg.norm(fl, axis=1); an = np.arctan2(fl @ b, fl @ a) % (2 * np.pi)
        near = A['arm'] & (np.linalg.norm(d, axis=1) < 0.17); line = np.interp(an, A['ph'], A['low'], period=2 * np.pi) + np.interp(an, A['ph'], A['lap'], period=2 * np.pi); g = np.where(near, (t - line), g)
        # what lies inside the sleeve: old linings
        i = np.round(an / (2 * np.pi) * len(A['ph'])).astype(int) % len(A['ph']); k = np.clip(np.round((t - A['ts'][0]) / (A['ts'][1] - A['ts'][0])).astype(int), 0, len(A['ts']) - 1)
        out = A['r'][i, k]; inside = near & (t > line - 40 * mm) & (rad < np.where(np.isfinite(out), out, A['wrist'] * 1.3) - 6 * mm) & ((N * fl).sum(1) < 0.3 * rad)
        gone |= inside & (rad < 0.8 * np.where(np.isfinite(out), out, A['wrist'] * 1.3))
    up = g[F] > 0; k = up.sum(1); full = F[(k == 0) & ~gone[F].all(1)]; cross = F[((k == 1) | (k == 2)) & ~gone[F].all(1)]; add = []; new = []; memo = {}
    def mid(i, j):
        key = (min(i, j), max(i, j))
        if key not in memo: memo[key] = n + len(add); i, j = key; f = g[i] / (g[i] - g[j]); add.append((i, j, crossing(P, i, j, f, o['arms'].values()) if bent else f))
        return memo[key]
    for t in cross:
        t = list(t); u = [g[i] > 0 for i in t]; k = sum(u)
        while u[0] != (k == 1) or (u[1] == u[0]): t = t[1:] + t[:1]; u = u[1:] + u[:1]
        a, b, c = t
        if k == 1: x, y = mid(a, b), mid(a, c); new += [[x, b, c], [x, c, y]]
        else: new.append([a, mid(a, b), mid(a, c)])
    return np.concatenate([full, np.array(new, int).reshape(-1, 3)]), add


def sew(o, V, N):
    """the old cloth meets the new one: along the cut its folds come out to where the new cloth begins"""
    V, N, mm = V.copy(), N.copy(), o['mm']
    for A in o['arms'].values():
        wr, ax, a, b = A['frame']; d = V - wr; t = d @ ax; fl = d - t[:, None] * ax; rad = np.maximum(np.linalg.norm(fl, axis=1), 1e-6); an = np.arctan2(fl @ b, fl @ a) % (2 * np.pi)
        g = lambda x: np.interp(an, A['ph'], x, period=2 * np.pi); low, lap, on = g(A['low']), g(A['lap']), g(A['on']); line = low + lap; w = np.clip(1 - (low + 2 * mm - t) / (16 * mm), 0, 1)
        w = w * w * (3 - 2 * w) * ((np.linalg.norm(d, axis=1) < 0.17) & (t < line + 9 * mm) & (rad > 0.5 * on) & (rad < 1.6 * on))
        i = np.round(an / (2 * np.pi) * len(A['ph'])).astype(int) % len(A['ph'])
        k = np.clip(np.round((np.minimum(t, line - 1 * mm) - A['ts'][0]) / (A['ts'][1] - A['ts'][0])).astype(int), 0, len(A['ts']) - 1)
        shell = np.nanmax(np.stack([A['r'][(i + x) % len(A['ph']), k] for x in (-1, 0, 1)]), 0); shell = np.where(np.isfinite(shell), shell, 0)
        lining = (rad < shell - 6 * mm) | ((N * fl).sum(1) < -0.35 * rad) & (rad < shell - 3 * mm)
        deep = np.where(lap > 2.01 * mm, np.clip((t - low) / lap, 0, 1), 0) * 0.6 * mm  # a long way below the new cloth: not a hair's breadth from it
        to = np.where(lining, np.minimum(rad, on - 2.2 * mm), on + 0.15 * mm - deep); V += fl * ((to - rad) / rad * w)[:, None]; out = fl / rad[:, None]
        wrong = ((N * out).sum(1) < -0.2) & ~lining
        N = np.where((~lining & (w > 0))[:, None], normalize(np.where(wrong[:, None], out, N) * (1 - 0.7 * w[:, None]) + out * (0.7 * w[:, None])), N)
    return V, N


def dress(who, path, out):
    g = Glb(path); o = look(who, g); at, pr, mm = o['at'], o['pr'], o['mm']; o['N'] = g.read(at['NORMAL'])[:, :3] / 127.0; uv = g.read(at['TEXCOORD_0']) / 65535.0; lines(who, o)
    tailor(who, o); N = o['N']; before = o['arms']; o = look(who, g, o['P']); o['N'] = N
    for s in 'lr': o['arms'][s].update({k: before[s][k] for k in ('h', 'end', 'wrist')})
    cloth = Cloth(who, uv[o['F']]); shape(who, o, cloth, uv); n = len(o['P']); names = o['names']
    sway = g.sway(at, n)
    F, add = cut(o, who in TORN); I = np.array([a[0] for a in add], int); K = np.array([a[1] for a in add], int); f = np.array([a[2] for a in add])[:, None]; mix = lambda a: a[I] * (1 - f) + a[K] * f
    dense = np.zeros((n, len(names))); np.add.at(dense, (np.repeat(np.arange(n), 4), o['J'].ravel()), o['w'].ravel())
    arm = np.logical_or.reduce([A['arm'] for A in o['arms'].values()]); P = [o['P'].copy(), mix(o['P'])]; N = [o['N'].copy(), normalize(mix(o['N']))]
    P[0][arm], N[0][arm] = sew(o, P[0][arm], N[0][arm]); P[1], N[1] = sew(o, P[1], N[1]); U = [uv, mix(uv)]; W = [dense, mix(dense)]
    Y = [sway, mix(sway[:, None])[:, 0]] if sway is not None else None; tri = [F]; base = n + len(add)
    want = None; info = []
    for s, A in o['arms'].items():
        wr, ax, a, b = A['frame']; d = o['P'] - wr; t = d @ ax; fl = d - t[:, None] * ax; an = np.arctan2(fl @ b, fl @ a) % (2 * np.pi)
        lo = np.interp(an, A['ph'], A['low'], period=2 * np.pi); side = (o['N'] * fl).sum(1); near = A['arm'] & (side > 0) & (t > lo - 35 * mm) & (t < lo + 5 * mm); w = dense[near].mean(0)
        top4 = np.argsort(-w)[:4]; ww = np.zeros(len(names)); ww[top4] = w[top4] / w[top4].sum()
        ts = A['ts'][None]; ok = A['p'] >= 0; at_ = lambda k: (uv[A['f'][A['p'][k]]] * A['bc'][k][..., None]).sum(1); light = np.array([0.114, 0.587, 0.299])
        c, m = cloth.seen(at_(ok & (ts > A['low'][:, None] - 25 * mm) & (ts < A['low'][:, None]))); p = np.maximum(m[:, 0], m[:, 2]) > 128; c, m = c[p], m[p]; lum = c @ light
        p = (lum >= np.percentile(lum, 25)) & (lum <= np.percentile(lum, 75)); jacket = (np.median(c[p], 0), np.median(m[p], 0))
        if A['kind'] == 'shirt':
            c, m = cloth.seen(at_(ok & (ts > A['h'][:, None] + 3 * mm) & (ts < A['end'][:, None] - 1 * mm))); p = np.maximum(m[:, 0], m[:, 2]) < 60
            c, m = (c[p], m[p]) if p.mean() > 0.3 else (c, m); lum = c @ light; p = lum >= np.percentile(lum, 60); mine = (np.median(c[p], 0), np.median(m[p], 0))
            want = mine if want is None or mine[0].sum() > want[0].sum() else want
        A.update(ww=ww, jacket=jacket)
    for s, A in o['arms'].items():
        spots = {'cloth': cloth.spot(*A['jacket'], 5), 'lining': cloth.spot(A['jacket'][0] * (0.5 if who != 'merkel' else 0.3), A['jacket'][1] if who != 'merkel' else np.array([0, 150, 0]), 4)}
        if want is not None: spots['shirt'] = cloth.spot(*want, 6); spots['inside'] = cloth.spot(want[0] * 0.5, want[1], 4)
        for name, rw in rows(A, mm):
            v, nr, fa = grid(rw, A['frame']); m = len(rw); middle, half, _, _, _ = spots[name]
            if name == 'cloth' and A['lip']: nr[0] = nr[1] = grid(rw[1:], A['frame'])[1][0]  # lit as if it were not there
            u = np.stack(np.broadcast_arrays(np.abs(np.arange(COL + 1) / COL * 2 - 1)[None] * 2 - 1, (np.linspace(-1, 1, m))[:, None]), -1) * half + middle
            P.append(v.reshape(-1, 3)); N.append(nr.reshape(-1, 3)); U.append(u.reshape(-1, 2)); W.append(np.tile(A['ww'], (m * (COL + 1), 1)))
            if Y is not None: Y.append(np.zeros(m * (COL + 1)))
            tri.append(fa + base); base += m * (COL + 1)
        info.append(s + ': ' + ', '.join(f"{k} {v[2].round().astype(int).tolist()} {v[3].round().astype(int).tolist()} ({v[4]:.0f})" for k, v in spots.items()))
    P, N, U, W = (np.concatenate(x) for x in (P, N, U, W)); tri = np.concatenate(tri); used = np.zeros(len(P), bool); used[tri] = True; to = np.cumsum(used) - 1; tri = to[tri]
    P, N, U, W = P[used], N[used], U[used], W[used]
    j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1); w /= w.sum(1, keepdims=True); q = np.floor(w * 255); q[:, 0] += 255 - q.sum(1); j = np.where(q > 0, j, 0)
    g.put_corners(at, P, N, U, j, q)
    if Y is not None: g.put_sway(at, np.concatenate(Y)[used])
    before = g.js['accessors'][pr['indices']]['count'] // 3; g.put(pr['indices'], tri.astype('<u2').reshape(-1, 1)); size = g.save(out); print('   ' + '\n   '.join(info))
    print(f'  {who}: {n} -> {len(P)} points, {before} -> {len(tri)} triangles, {g.size//1024} -> {size//1024} KB')


if __name__ == '__main__':
    here, there = (sys.argv[2:] + [f'{WORK}/bare', f'{WORK}/sleeves'][len(sys.argv) - 2:])[:2]; os.makedirs(there, exist_ok=True)
    for who in which(sys.argv[1], here): dress(who, f'{here}/{who}.glb', f'{there}/{who}.glb')
