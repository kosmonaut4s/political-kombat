"""Step 12c: clean borders between neck, shirt collar and jacket collar. edges.py has drawn them as the upright figure shows them from the side. The groove behind a collar is hidden from
there and kept the frayed colours of the sculpt; it opens as soon as the neck turns or somebody looks from above. This step turns the neck to both sides, unrolls it from above, lays one
smooth line along every groove and paints over what is on the wrong side of it, in colour, relief and mask alike. It works on the finished pictures; a second run finds nothing to do.

Usage: collar.py <id,id,...> [folder with the pictures] [folder for the results]
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from numba import njit
from PIL import Image
from scipy.ndimage import binary_dilation, binary_erosion, distance_transform_edt, gaussian_filter1d
from skimage.color import rgb2lab
from glb import Glb, bind
from lib import Ray, bilinear, normalize, raster

HERE = os.path.dirname(os.path.abspath(__file__)); ASSETS = os.path.join(HERE, '../../../public/assets'); QUALITY = {'c': 90, 'n': 85, 'm': 85}
# rows that the white collar shows at least between skin and jacket; who is not named wears none
SHIRT = {'merz': 18, 'scholz': 5, 'putin': 20, 'soeder': 30, 'weidel': 20, 'trump': 12}
# columns at the throat where there is no groove but a tie, a necklace or an open collar: nothing is touched there
FRONT = {'merz': (30, 195), 'merkel': (1090, 100), 'scholz': (1200, 1420), 'putin': (1370, 245), 'soeder': (75, 300), 'weidel': (50, 340), 'habeck': (80, 260), 'trump': (55, 235)}
# the unrolled neck: columns around it, rows down it, height of the first row above the joint, height of a row, radius it is unrolled at; all in metres
W, H, TOP, ROW, R0 = 1440, 500, 0.13, 0.0004, 0.075
TURN, TILT = (None, 0, 1, -1), 40  # as in the file, looking straight ahead, and turned from there to both sides; how far from above the camera looks
NECK, HEAD = np.radians(7), np.radians(16)  # how far neck and head turn then
# The sculpts look to one side. How neck and head have to turn from there until the figure looks straight ahead as in the game: axis times degrees
LOOK = {'merz': ((-9, 21, 4), (-19, 47, 11)), 'merkel': ((0, -15, 4), (1, -33, 8)), 'scholz': ((-3, -12, -2), (-7, -26, -3)), 'putin': ((-8, 13, 4), (-16, 28, 10)), 'soeder': ((-3, 18, 9), (-6, 40, 20)),
        'weidel': ((-8, 23, 7), (-17, 51, 18)), 'habeck': ((-5, 18, 3), (-10, 40, 6)), 'zelensky': ((2, -11, -1), (5, -25, -2)), 'trump': ((-1, 10, 0), (-1, 22, 1))}
CALM = 16  # columns (4 degrees) over which a line is smoothed
REACH = {'upper': 0.011, 'cloth': 0.026}  # how far from its line a stain is looked for
LAPEL = 300, 1230  # columns between which jacket and shirt meet in a groove; in front of them the lapel lies open, and its edge is clean
LEAST = 3  # cm2 with another colour below which a figure counts as clean: repainting a clean border moves that much


class Neck:
    """all triangles of body and face, and how much every corner follows neck and head"""
    def __init__(s, who):
        s.who = who; g = Glb(f'{ASSETS}/characters/{who}.glb'); B = bind(g); V, F, U, A, L = [], [], [], [], []; n = 0; js = g.js
        kids = {i: x.get('children', []) for i, x in enumerate(js['nodes'])}; below = lambda i: [i] + [k for c in kids[i] for k in below(c)]
        for node in js['nodes']:
            if 'mesh' not in node or 'skin' not in node: continue
            j = js['skins'][node['skin']]['joints']; names = [js['nodes'][i]['name'] for i in j]; up = {k: set(below(j[names.index(k)])) for k in ('neck_01', 'head')}
            on = {k: np.array([i in up[k] for i in j]) for k in up}
            for p in js['meshes'][node['mesh']]['primitives']:
                a = p['attributes']
                if 'TEXCOORD_0' not in a: continue
                v = g.read(a['POSITION'])[:, :3].astype(float); J, X = g.read(a['JOINTS_0']).astype(int), g.read(a['WEIGHTS_0']).astype(float); X = X / X.sum(1, keepdims=True)
                f = g.read(p['indices']).reshape(-1, 3).astype(int); V.append(v); F.append(f + n); U.append(g.read(a['TEXCOORD_0'])[:, :2].astype(float) / 65535); n += len(v)
                A.append(np.stack([(X * on[k][J]).sum(1) for k in ('neck_01', 'head')], 1)); L.append(np.full(len(f), node['name'] == 'm_face'))
        s.V, s.F, s.U, s.A, s.face = (np.concatenate(x) for x in (V, F, U, A, L)); s.at, s.top = B['neck_01'][:3, 3], B['head'][:3, 3]; s.ax = normalize(s.top - s.at)
        f = np.array([0, 0, 1.0]); s.f = normalize(f - s.ax * (f @ s.ax)); s.s = np.cross(s.ax, s.f)
        _, _, s.same = np.unique(np.round(s.V * 20000).astype(int), axis=0, return_index=True, return_inverse=True); s.same = s.same.ravel()

    def turn(s, way):
        """corners and normals with the neck turned"""
        (n, h), k = LOOK[s.who] if way is not None else ((0, 0, 0),) * 2, s.ax * (way or 0); n, h = cv2.Rodrigues(np.radians(n))[0] @ cv2.Rodrigues(k * NECK)[0], cv2.Rodrigues(np.radians(h))[0] @ cv2.Rodrigues(k * HEAD)[0]
        x, own, head = s.V - s.at, s.A[:, :1] - s.A[:, 1:], s.A[:, 1:]; V = s.at + x * (1 - own - head) + x @ n.T * own + ((s.V - s.top) @ h.T + (s.top - s.at) @ n.T) * head
        f = s.same[s.F]; c = np.cross(V[s.F[:, 1]] - V[s.F[:, 0]], V[s.F[:, 2]] - V[s.F[:, 0]]); m = np.zeros((s.same.max() + 1, 3))
        for i in range(3): np.add.at(m, f[:, i], c)
        return V, normalize(m)[s.same]


class View:
    """the neck unrolled from above: what every pixel shows"""
    def __init__(s, n, way):
        s.n = n; s.V, s.N = n.turn(way); t = np.radians(TILT); th = (np.arange(W) + 0.5) / W * 2 * np.pi; TH, HH = np.meshgrid(th, TOP - np.arange(H) * ROW)
        out = np.cos(TH)[..., None] * n.f + np.sin(TH)[..., None] * n.s; s.d = -out * np.cos(t) - n.ax * np.sin(t); o = n.at + HH[..., None] * n.ax + R0 * out - 0.25 * s.d
        pr, u, v, far = Ray(s.V, n.F).cast(o.reshape(-1, 3), s.d.reshape(-1, 3)); s.hit = ((pr >= 0) & (far < 0.45)).reshape(H, W); s.pr = np.maximum(pr, 0).reshape(H, W); b = np.stack([1 - u - v, u, v], 1)
        mix = lambda a: (a[n.F[s.pr.ravel()]] * b[..., None]).sum(1).reshape(H, W, -1); s.P, s.nor, s.uv, s.head = mix(s.V), normalize(mix(s.N)), mix(n.U), mix(n.A)[..., 1]; V, N = n.turn(None); s.first, s.first_nor = mix(V), normalize(mix(N))

    def picture(s, im):
        p = np.zeros((H, W, 3), np.float32); p[s.hit] = bilinear(im, s.uv[s.hit].astype(np.float64)); return p

    def find(s, P, N):
        """row and column where a place is seen, and how openly; 0 if something hides it"""
        n = s.n; q = P - n.at; x, y = q @ n.f, q @ n.s; col = (np.arctan2(y, x) % (2 * np.pi)) / (2 * np.pi) * W - 0.5; row = (TOP - (q @ n.ax - (np.hypot(x, y) - R0) * np.tan(np.radians(TILT)))) / ROW
        r, c = np.round(row).astype(int), np.round(col).astype(int) % W; ok = (r >= 0) & (r < H); r = np.clip(r, 0, H - 1)
        return row, col, np.where(ok & s.hit[r, c] & (np.linalg.norm(s.P[r, c] - P, axis=-1) < 0.0025), np.clip(-(N * s.d[r, c]).sum(-1), 0, 1), 0)


def frame(V, U, F, N, tri):
    """directions in which the red and the green share of a relief lean the normal"""
    f = F[tri]; e1, e2 = V[f[..., 1]] - V[f[..., 0]], V[f[..., 2]] - V[f[..., 0]]; d1, d2 = U[f[..., 1]] - U[f[..., 0]], U[f[..., 2]] - U[f[..., 0]]
    det = d1[..., 0] * d2[..., 1] - d1[..., 1] * d2[..., 0]; det = np.where(np.abs(det) < 1e-12, 1e-12, det)[..., None]
    T, B = (e1 * d2[..., 1:] - e2 * d1[..., 1:]) / det, -(e2 * d1[..., :1] - e1 * d2[..., :1]) / det
    T = normalize(T - N * (T * N).sum(-1, keepdims=True)); return T, normalize(B - N * (B * N).sum(-1, keepdims=True))


@njit(cache=True)
def path(cost, slope, lam):
    """the cheapest line from the left to the right edge"""
    h, w = cost.shape; acc = np.empty((h, w)); back = np.zeros((h, w), np.int64); acc[:, 0] = cost[:, 0]
    for x in range(1, w):
        for y in range(h):
            m = 1e18; at = y
            for k in range(max(0, y - slope), min(h, y + slope + 1)):
                v = acc[k, x - 1] + lam * abs(k - y)
                if v < m: m = v; at = k
            acc[y, x] = m + cost[y, x]; back[y, x] = at
    y = int(np.argmin(acc[:, w - 1])); out = np.empty(w, np.int64)
    for x in range(w - 1, -1, -1): out[x] = y; y = back[y, x]
    return out


def ease(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def blur(a, down, along):
    """soft focus over so many rows and columns; the columns go on around the neck. Wide ones are done on a smaller picture"""
    k = 4 if min(down, along) > 8 else 1; e = 4 * int(np.ceil(along)); a = np.float32(a); a = np.concatenate([a[:, -e:], a, a[:, :e]], 1); h, w = a.shape[:2]
    if k > 1: a = cv2.resize(a, (w // k, h // k), interpolation=cv2.INTER_AREA)
    a = cv2.GaussianBlur(a, (0, 0), along / k, sigmaY=down / k, borderType=cv2.BORDER_REPLICATE)
    return (cv2.resize(a, (w, h), interpolation=cv2.INTER_LINEAR) if k > 1 else a)[:, e:-e]


def cloths(who, v, lab):
    """how much the colour of every pixel is that of skin, hair, shirt and jacket"""
    hit = v.hit; L, chroma = lab[..., 0], np.hypot(lab[..., 1], lab[..., 2]); c = {'skin': np.median(lab[hit & (lab[..., 1] > 6) & (lab[..., 2] > 9) & (L > 45)], 0)}
    c['jacket'] = np.median(lab[H - 110:H - 30, W // 2 - 260:W // 2 + 260][hit[H - 110:H - 30, W // 2 - 260:W // 2 + 260]], 0)
    if who in SHIRT: c['shirt'] = np.median(lab[hit & (L > 82) & (chroma < 9)], 0)
    tuft = np.median(lab[:190, W // 2 - 150:W // 2 + 150][hit[:190, W // 2 - 150:W // 2 + 150]], 0)
    if np.linalg.norm(tuft - c['skin']) > 14: c['hair'] = tuft
    weight = {'skin': (.35, 1.2, 1), 'shirt': (.6, 1.3, 1.1), 'jacket': (.75, .8, .8), 'hair': (.6, 1, 1)}; d = np.stack([np.linalg.norm((lab - c[k]) * weight[k], axis=-1) for k in c], -1)
    like = np.exp(-(d - d.min(-1, keepdims=True)) / 5); like /= like.sum(-1, keepdims=True); like[~hit] = 0; out = {k: like[..., i] for i, k in enumerate(c)}
    out.setdefault('hair', np.zeros((H, W))); out.setdefault('shirt', np.zeros((H, W)));
    return out


def groove(v, N):
    """how sharply the surface folds inwards from row to row"""
    k = 3; a, b = np.zeros(N.shape), np.zeros(N.shape); a[k:-k] = N[2 * k:] - N[:-2 * k]; b[k:-k] = v.P[2 * k:] - v.P[:-2 * k]; far = np.linalg.norm(b, axis=-1)
    g = np.where(far < 0.008, -(a * b).sum(-1) / np.maximum(far, 4e-4), 0); g[~v.hit] = 0; return np.clip(blur(g, 1.2, 6), 0, 1)


def line(above, below, fold, limit=None):
    """row of a border in every column: as few pixels as possible on the wrong side, best in a fold. What is far from it counts less, or a wide stain would pull it out of the fold"""
    up, dn = np.cumsum(1 - above, 0), np.cumsum((1 - below)[::-1], 0)[::-1]; c = np.concatenate([np.zeros((1, W)), up[:-1]]) + dn - 90 * fold; row = np.arange(H)[:, None]
    if limit is not None: c = np.where(row > limit[None], 1e5 + row, c)
    # once around and a bit more: the line has no beginning
    y = path(np.concatenate([c[:, -200:], c, c[:, :200]], 1), 5, 5.0)[200:-200].astype(float); return gaussian_filter1d(y, CALM, mode='wrap')


def spread(a, w, sizes=(4, 9, 20, 45)):
    """carries what the pixels with weight w show to all others, from near by where there is something near by"""
    out = np.zeros(a.shape); left = np.ones(w.shape)
    for s in sizes:
        k = blur(w, s, s); part = left * np.clip(k / 0.12, 0, 1); out += blur(a * w[..., None], s, s) / np.maximum(k, 1e-6)[..., None] * part[..., None]; left = left - part
    k = blur(w, 90, 90); return out + blur(a * w[..., None], 90, 90) / np.maximum(k, 1e-9)[..., None] * left[..., None]


def redraw(who, n, way, im, first=None):
    """the view as it is and as it should be: colour, normal and mask, and how much of that is to be taken. The lines are laid in the `first` view, with the neck as in the file; the
    others take over what belongs to what and only decide about the depth of the groove, which cannot be seen there"""
    v = View(n, way); p, m = v.picture(im['c']), v.picture(im['m']); lab = rgb2lab(np.uint8(np.clip(p, 0, 255))); lab = blur(lab, .6, .6); q = cloths(who, v, lab); hit = v.hit; row = np.arange(H)[:, None]
    T, B = frame(v.V, n.U, n.F, v.nor, v.pr); r = v.picture(im['n']) / 127.5 - 1; full = normalize(T * r[..., :1] + B * r[..., 1:2] + v.nor * r[..., 2:]); fold = 0.6 * groove(v, v.nor) + 0.4 * groove(v, full)
    know = lambda a: np.where(hit, a, 0.5); two = who in SHIRT; cloth = q['jacket'] + q['shirt']
    # length of the way down the surface from a line, in metres; a jump from the chin to the collar counts as a few pixels
    step = np.minimum(np.linalg.norm(np.diff(v.P, axis=0, prepend=v.P[:1]), axis=-1), 0.003); step[~hit] = ROW; way_ = np.cumsum(step, 0); far = lambda y: way_ - np.take_along_axis(way_, np.clip(np.round(y), 0, H - 1).astype(int)[None], 0) + (np.round(y) - y) * ROW
    # columns in which a groove is seen: neither its other side far behind nor the chin in front of it
    def good(y):
        i = lambda k: np.take_along_axis(v.P, np.clip(np.round(y) + k, 0, H - 1).astype(int)[None, :, None], 0)[0]; gap = np.linalg.norm(i(4) - i(-4), axis=-1); up = (np.clip(np.round(y) - 3, 0, H - 1).astype(int), np.arange(W))
        wide = lambda ok, k: distance_transform_edt(np.tile(ok, 3))[W:2 * W] > k
        return wide((y < 350) & (gap < 0.013) & (np.abs(np.gradient(y)) < 1.4), 6) & wide(~((v.head > 0.75) | n.face[v.pr])[up], 28)  # beside hair or chin the line is still pulled towards them
    if first is None:
        lo = line(know(1 - q['jacket']), know(q['jacket']), fold); hi = line(know(1 - cloth), know(cloth), fold * (row < lo - 10), lo - SHIRT[who]) if two else lo
        a, b = far(hi), far(lo); kind = (a > 0).astype(int) + (b > 0) if two else 2 * (b > 0); ga, gb = (np.repeat(good(y)[None], H, 0) for y in (hi, lo))
        if two: gb &= (np.arange(W) > LAPEL[0]) & (np.arange(W) < LAPEL[1])
    else:
        o = first['v']; r_, c_, seen = o.find(v.first, v.first_nor); known = hit & (seen > 0.05); at = np.clip(np.round(r_), 0, H - 1).astype(int), np.round(c_).astype(int) % W; a, b, kind, ga, gb = (first[k][at] for k in ('a', 'b', 'kind', 'ga', 'gb'))
        sure = lambda x, k: np.where(known, np.where(k, 1.0, -3.0), know(x)); hi = lo = line(sure(1 - cloth, kind == 0), sure(cloth, kind > 0), fold * ~known); down = far(hi)
        a, b, kind = np.where(known, a, down), np.where(known, b, -1.0 if two else down), np.where(known, kind, (down > 0) * (1 if two else 2)); ga, gb = np.where(known, ga, good(hi)[None]), np.where(known, gb, False if two else good(hi)[None])
    right = np.choose(kind, [1 - cloth, q['shirt'], q['jacket']]); own = np.choose(kind, [q['skin'], q['shirt'], q['jacket']])
    band = np.choose(kind, [ga & (a > -REACH['upper']), ga | gb, gb & (b < REACH['cloth'])]) & hit & (v.head < 0.75) & ~n.face[v.pr]
    pure = [(kind == k) & hit & (own > 0.8) & (v.head < 0.9) for k in range(3)]; pure = [binary_erosion(x, iterations=2) & (np.minimum(np.abs(a), np.abs(b)) > 0.0008) for x in pure]
    even = [spread(lab, x.astype(float), (9, 20, 45)) for x in pure]; off = np.choose(kind, [np.linalg.norm((lab - e) * (1, .8, .8), axis=-1) for e in even])
    stain = band & ((right < 0.5) | (off > np.choose(kind, [11, 10, 8]))) & ~((kind == 0) & (q['hair'] > 0.35)) ; open_ = (kind == 1) & (q['jacket'] > 0.3) & ~gb; stain &= ~open_; stain &= blur(stain.astype(float), 1, 1) > 0.3
    clean = [x & ~binary_dilation(stain, iterations=3) for x in pure]; w = [x.astype(float) for x in clean]
    # a border cannot be sharper than the texels are where the skin is stretched, or it gets teeth
    d = [np.linalg.norm(np.diff(v.uv, axis=i, prepend=np.take(v.uv, [0], i)), axis=-1) * len(im['c']) for i in (0, 1)]; size = lambda x, y: y / np.clip(blur(np.minimum(x, 3), 4, 8), 0.08, None)
    soft = np.clip(1.3 * blur(np.maximum(size(d[0], ROW), size(d[1], R0 * 2 * np.pi / W)), 4, 8), 0.001, 0.0035)
    share = [1 - ease(a / soft + 0.5), None, ease(b / soft + 0.5)]; share[1] = np.clip(1 - share[0] - share[2], 0, 1) if two else np.zeros((H, W)); total = sum(share)
    # where two surfaces meet, little light gets in
    dark = [1 - 0.30 * np.exp(-np.abs(a) / 0.0014), (1 - 0.12 * np.exp(-np.abs(a) / 0.0012)) * (1 - 0.26 * np.exp(-np.abs(b) / 0.0016)), np.ones((H, W))]
    col = sum((spread(p, w[k]) * (dark[k] * share[k])[..., None] for k in range(3) if two or k != 1)) / total[..., None]; mask = sum(spread(m, w[k]) * share[k][..., None] for k in range(3) if two or k != 1) / total[..., None]
    lean = full - v.nor; nor = normalize(v.nor + sum(spread(lean, w[k], (3, 7, 16, 40)) * share[k][..., None] for k in range(3) if two or k != 1) / total[..., None])
    much = np.clip(blur(binary_dilation(stain, iterations=2).astype(float), 1.6, 1.6) * 1.5, 0, 1) * hit * (v.head < 0.75) * ~n.face[v.pr]
    much[binary_dilation(open_, iterations=3)] = 0  # the lapel, where the line cuts a corner
    if who in FRONT: l, w = FRONT[who][0], (FRONT[who][1] - FRONT[who][0]) % W; x = (np.arange(W) - l) % W; much *= ease(np.where(x < w, 0, np.minimum(x - w, W - x) / 10))
    return dict(v=v, p=p, col=col, mask=mask, nor=nor, much=much, stain=stain, lines=(hi, lo), a=a, b=b, kind=kind, ga=ga, gb=gb)


def clean(who, im, look=None, only='cnm'):
    """new pictures, and on how many cm2 the colour changes visibly"""
    n = Neck(who); near = np.linalg.norm(n.V[n.F].mean(1) - n.at, axis=1) < 0.24; tri = np.nonzero(near)[0]; new, area, views = {}, 0, []
    for way in TURN: views.append(redraw(who, n, way, im, views[0] if views else None))
    if look is not None: look.extend(views)
    for k, v in ((k, im[k]) for k in only):
        size = len(v); idx, b = raster(n.U, n.F[tri], size, size); y, x = np.nonzero(idx >= 0); t = tri[idx[y, x]]; b = b[y, x].astype(float); b = np.concatenate([1 - b.sum(1, keepdims=True), b], 1); mix = lambda a: (a[n.F[t]] * b[..., None]).sum(1)
        sw, sq, best, plain = np.zeros(len(y)), np.zeros((len(y), 3)), np.zeros(len(y)), None
        for o in views:
            N = normalize(mix(o['v'].N)); r, c, seen = o['v'].find(mix(o['v'].V), N); at = (np.float32(np.where(seen > 0, c + 1, 0)), np.float32(np.where(seen > 0, r, 0)))
            get = lambda a: np.stack([cv2.remap(np.float32(np.concatenate([z[:, -1:], z, z[:, :2]], 1)), at[0][None], at[1][None], cv2.INTER_LINEAR)[0] if len(at[0]) < 32000 else np.concatenate([cv2.remap(np.float32(np.concatenate([z[:, -1:], z, z[:, :2]], 1)), at[0][None, i:i + 32000], at[1][None, i:i + 32000], cv2.INTER_LINEAR)[0] for i in range(0, len(at[0]), 32000)]) for z in np.moveaxis(np.atleast_3d(a), 2, 0)], 1)
            # the lines come from the first view: the others only paint what it does not see, or sees too flat
            if plain is None: plain = seen
            else: seen = seen * np.clip(1.5 - plain / 0.2, 0, 1)
            w = get(o['much'])[:, 0] * np.clip(seen / 0.12, 0, 1); q = get({'c': o['col'], 'm': o['mask'], 'n': o['nor']}[k])
            if k == 'n': T, B = frame(o['v'].V, n.U, n.F, N, t); q = normalize(q); q = (normalize(np.stack([(q * T).sum(1), (q * B).sum(1), np.maximum((q * N).sum(1), 0.2)], 1)) + 1) * 127.5
            sw += w * seen; sq += q * (w * seen)[:, None]; best = np.maximum(best, w)
        on = best > 0.02; new[k] = v.astype(np.float32).copy(); q = sq[on] / np.maximum(sw[on], 1e-9)[:, None]; new[k][y[on], x[on]] += (q - new[k][y[on], x[on]]) * best[on, None]
        if k == 'c':
            e, f = n.V[n.F[tri]], n.U[n.F[tri]] * size; f = f[:, 1:] - f[:, :1]; big = np.linalg.norm(np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]), axis=1) / np.maximum(np.abs(f[:, 0, 0] * f[:, 1, 1] - f[:, 0, 1] * f[:, 1, 0]), 1e-9)
            area = ((best > 0.3) & (np.abs(new[k][y, x] - v[y, x]).max(1) > 14)) @ np.minimum(big[idx[y, x]], 4e-6) * 1e4
        # what no triangle uses shines in from the side when the picture gets smaller: there the new colour goes on
        used, _ = raster(n.U, n.F, size, size); used = used >= 0; done = np.zeros((size, size), bool); done[y[on], x[on]] = True; far, (iy, ix) = distance_transform_edt(~used, return_indices=True); g = ~used & (far < 28 * size / 2048) & done[iy, ix]; new[k][g] = new[k][iy[g], ix[g]]
    return new, area


def save(new, path, most):
    """as good as the other steps save it, but not larger than the file that was there"""
    for q in range(QUALITY[path[-6]], 60, -1):
        Image.fromarray(np.clip(new + 0.5, 0, 255).astype(np.uint8)).save(path, quality=q, method=6)
        if os.path.getsize(path) <= most: break
    return q


if __name__ == '__main__':
    src = sys.argv[2] if len(sys.argv) > 2 else f'{ASSETS}/textures'; out = sys.argv[3] if len(sys.argv) > 3 else src; os.makedirs(out, exist_ok=True)
    for who in sys.argv[1].split(','):
        im = {k: np.asarray(Image.open(f'{src}/sculpt_{who}_{k}.webp').convert('RGB')) for k in 'cnm'}; new, area = clean(who, im)
        if area < LEAST: print(f'{who}: clean ({area:.1f} cm2)', flush=True); continue
        print(f'{who}: {area:.1f} cm2 painted over,', ', '.join(f'{k} {os.path.getsize(f"{src}/sculpt_{who}_{k}.webp")} -> quality {save(new[k], f"{out}/sculpt_{who}_{k}.webp", os.path.getsize(f"{src}/sculpt_{who}_{k}.webp"))}' for k in 'cnm'), flush=True)
