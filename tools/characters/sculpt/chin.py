"""Step 15d: hangs a bearded chin on the head. skin.py looks for cloth by colour, and grey stubble right above a black shirt passed for cloth: the underside of such a chin went along
with the trunk by up to a half. In the file the head is bowed and nothing shows; as soon as the figure looks straight ahead the beard is drawn out into a long lobe.
Up to a hand's breadth behind the tip the chin now belongs to the head alone, as with all other figures; from there to the throat the shares pass over evenly into what is right around it.

Usage: chin.py <id,id,...> [folder with the figures] [folder for the results]   (the figures of the game without them; step 16 afterwards)
       chin.py check <id,id,...|all> [folder]   says how far every chin strays from its head when the head goes up or down by 20 degrees
       chin.py paint habeck [folder with the pictures] [folder for the results]   what the bowed head hid: see Paint
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix, diags, identity
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from glb import Glb, bind, which
from lib import normalize, raster

HERE = os.path.dirname(os.path.abspath(__file__)); ASSETS = os.path.join(HERE, '../../../public/assets/characters')
# in millimetres of the face frame (x the figure's left, y up, z out of the face, origin between the eyes): the underside of the chin reaches down to LOW; in front of FIRM all of it is
# as firm as the head; behind BACK the throat begins, which may follow neck and trunk
LOW, FIRM, BACK = -128, -8, -46
WRONG = 0.02  # share of the trunk that has no business at a chin
EVEN = 5  # millimetres over which the border between skin and cloth is smoothed
LONG, MOST = 2, 0.6  # texels longer than this (in millimetres) cannot carry the border well; up to this share of skin their triangle becomes cloth
RIM = 0.014  # how far around the wrong corners the shares are smoothed anew, in metres


class Face:
    """corners of body and face as one surface: where they lie in the face frame, and what they follow"""
    def __init__(s, g):
        js = g.js; s.g, s.names = g, g.joints(); s.parts = [next(js['meshes'][n['mesh']]['primitives'][0] for n in js['nodes'] if n.get('name') == k) for k in ('m_body', 'm_face')]
        V, F, W, n = [], [], [], 0; s.n = []
        for p in s.parts:
            a = p['attributes']; v = g.read(a['POSITION'])[:, :3].astype(float); J, X = g.read(a['JOINTS_0']).astype(int), g.read(a['WEIGHTS_0']).astype(float); w = np.zeros((len(v), len(s.names)))
            np.add.at(w, (np.arange(len(v))[:, None], J), X / X.sum(1, keepdims=True)); V.append(v); W.append(w); F.append(g.read(p['indices']).reshape(-1, 3).astype(int) + n); s.n.append(len(v)); n += len(v)
        V, W, F = np.concatenate(V), np.concatenate(W), np.concatenate(F); _, first, s.at = np.unique(np.round(V / 2e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); s.at = s.at.ravel()
        s.V, s.W, s.F = V[first], W[first], s.at[F]; m = np.array(next(n['extras']['face']['frame'] for n in js['nodes'] if 'face' in n.get('extras', {}))).reshape(3, 4); s.q = s.V @ m[:, :3].T + m[:, 3]
        s.head, s.neck = s.names.index('head'), s.names.index('neck_01'); s.trunk = 1 - s.W[:, s.head] - s.W[:, s.neck]
        # weights of the edges: cotangents, so that shares pass over evenly whatever the shape of the triangles
        i, j, w = [], [], []
        for k in range(3):
            a, b, c = s.F[:, k], s.F[:, (k + 1) % 3], s.F[:, (k + 2) % 3]; u, v = s.V[a] - s.V[c], s.V[b] - s.V[c]
            t = np.clip((u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-12), 0.05, 6); i += [a, b]; j += [b, a]; w += [t, t]
        i, j, w = (np.concatenate(x) for x in (i, j, w)); k = len(s.V); A = coo_matrix((w, (i, j)), shape=(k, k)).tocsr(); s.L = (diags(np.asarray(A.sum(1)).ravel()) - A).tocsc()
        e = np.unique(np.stack([i, j], 1), axis=0); s.G = coo_matrix((np.linalg.norm(s.V[e[:, 0]] - s.V[e[:, 1]], axis=1) + 1e-9, (e[:, 0], e[:, 1])), shape=(k, k)).tocsr()

    def under(s):
        """the chin from below: skin that hangs on the head at least partly, down to the bend of the throat"""
        q = s.q; return (q[:, 1] < -95) & (q[:, 1] > LOW) & (q[:, 2] > BACK) & (s.W[:, s.head] > 0.15)

    def turned(s, look):
        """corners when neck and head are turned by these angles: axis times degrees"""
        from scipy.spatial.transform import Rotation
        B = bind(s.g); at, top = B['neck_01'][:3, 3], B['head'][:3, 3]; n, h = (Rotation.from_rotvec(np.radians(np.array(x, float))).as_matrix() for x in look)
        return s.V * s.trunk[:, None] + ((s.V - at) @ n.T + at) * s.W[:, [s.neck]] + ((s.V - top) @ h.T + (top - at) @ n.T + at) * s.W[:, [s.head]]

    def strays(s, deg):
        """millimetres between where the firm part of the chin goes and where the head would take it"""
        k = np.nonzero(s.under() & (s.q[:, 2] > FIRM))[0]; firm = s.W.copy(); firm[k] = 0; firm[k, s.head] = 1; worst = 0
        for d in (deg, -deg):
            look = ((d * 0.4, 0, 0), (d, 0, 0)); a = s.turned(look); W, t = s.W, s.trunk; s.W, s.trunk = firm, 1 - firm[:, s.head] - firm[:, s.neck]; b = s.turned(look); s.W, s.trunk = W, t; worst = max(worst, np.linalg.norm(a - b, axis=1).max())
        return worst * 1000

    def mend(s):
        wrong = s.under() & ((s.trunk > WRONG) | ((s.q[:, 2] > FIRM) & (s.W[:, s.head] < 0.98)))
        if not wrong.any(): return 0
        near = dijkstra(s.G, indices=np.nonzero(wrong)[0], min_only=True, limit=RIM) < RIM; free = near & (s.W[:, s.head] > 0.15) & (s.q[:, 1] > LOW)
        firm = s.under() & (s.q[:, 2] > FIRM); W = s.W.copy(); W[firm] = 0; W[firm, s.head] = 1; free &= ~firm
        k, r = np.nonzero(free)[0], np.nonzero(~free)[0]; lu = splu(s.L[k][:, k].tocsc()); W[k] = np.clip(lu.solve(-(s.L[k][:, r] @ W[r])), 0, None); W[k] /= W[k].sum(1, keepdims=True); s.W = W; s.trunk = 1 - W[:, s.head] - W[:, s.neck]
        return int((firm | free).sum())

    def store(s):
        """back into the file: four bones for every corner, 255 parts in all"""
        W = s.W[s.at]; at = 0
        for p, n in zip(s.parts, s.n):
            a = p['attributes']; w = W[at:at + n]; at += n; J, X = s.g.read(a['JOINTS_0']).copy(), s.g.read(a['WEIGHTS_0']).copy(); old = np.zeros_like(w); np.add.at(old, (np.arange(n)[:, None], J.astype(int)), X.astype(float) / X.sum(1, keepdims=True))
            i = np.nonzero(np.abs(old - w).max(1) > 1e-3)[0]; top = np.argsort(-w[i], axis=1)[:, :4]; x = np.take_along_axis(w[i], top, 1); x /= x.sum(1, keepdims=True); y = np.floor(x * 255).astype(int)
            for _ in range(4): rest = 255 - y.sum(1); m = np.argmax(x * 255 - y, axis=1); y[np.arange(len(i)), m] += (rest > 0).astype(int)
            top[y == 0] = 0; J[i] = top; X[i] = y; s.g.put(a['JOINTS_0'], J); s.g.put(a['WEIGHTS_0'], X)


class Paint:
    """Neck and jaw of the right side lay on the shoulder in the sculpt. What was hidden there came out as a smooth brown smear without stubble, and skin and shirt ran into each other in
    long teeth. Every texel is a point on the surface that knows its neighbours, across the seams of the picture too. The smear gets the colour of what is around it and the stubble of the
    left cheek; between skin and shirt runs one smooth line; stains on the wrong side of it take the colour next to them. Lengths count as they are when the figure looks straight ahead."""
    def __init__(s, f, im, look):
        g = f.g; s.im = im; s.size = n = len(im['c']); U = np.concatenate([g.read(p['attributes']['TEXCOORD_0'])[:, :2].astype(float) / 65535 for p in f.parts]); at, T = 0, []
        for p, k in zip(f.parts, f.n): T.append(g.read(p['indices']).reshape(-1, 3).astype(int) + at); at += k
        T = np.concatenate(T); s.idx, b = raster(U, T, n, n); y, x = np.nonzero(s.idx >= 0); b = b[y, x].astype(float); b = np.concatenate([1 - b.sum(1, keepdims=True), b], 1); t = f.at[T[s.idx[y, x]]]; q = (f.q[t] * b[..., None]).sum(1)
        k = (q[:, 1] < -45) & (q[:, 1] > -180) & (np.abs(q[:, 0]) < 105) & (q[:, 2] > -130); s.y, s.x, s.q, b, t = y[k], x[k], q[k], b[k], t[k]; mix = lambda a: (a[t] * b[..., None]).sum(1)
        m = np.zeros((len(f.V), 3)); c = np.cross(f.q[f.F[:, 1]] - f.q[f.F[:, 0]], f.q[f.F[:, 2]] - f.q[f.F[:, 0]])
        for i in range(3): np.add.at(m, f.F[:, i], c)
        s.N = normalize(mix(normalize(m))); s.P = mix(f.turned(look)) * 1000
        # neighbours in the picture, and across its seams whatever lies on the same spot
        no = np.full((n, n), -1); no[s.y, s.x] = np.arange(len(s.q)); e = [np.stack([no[:, :-1].ravel(), no[:, 1:].ravel()], 1), np.stack([no[:-1].ravel(), no[1:].ravel()], 1)]; e = np.concatenate([x[(x >= 0).all(1)] for x in e])
        near = lambda e, mm: (np.linalg.norm(s.q[e[:, 0]] - s.q[e[:, 1]], axis=1) < mm) & ((s.N[e[:, 0]] * s.N[e[:, 1]]).sum(1) > 0.3); e = e[near(e, 4)]; rim = np.nonzero(np.bincount(e.ravel(), minlength=len(s.q)) < 4)[0]
        d, i = cKDTree(s.q[rim]).query(s.q[rim], 5, distance_upper_bound=1.3, workers=-1); ok = np.isfinite(d); r = np.repeat(rim, 5).reshape(-1, 5); x = np.stack([r[ok], rim[i[ok]]], 1); x = x[x[:, 0] < x[:, 1]]; e = np.unique(np.concatenate([e, x[near(x, 1.3)]]), axis=0)
        s.e = e; s.w = 1 / np.maximum(np.linalg.norm(s.P[e[:, 0]] - s.P[e[:, 1]], axis=1), 0.25) ** 2

    def lap(s, ok=slice(None)):
        e, w, n = s.e[ok], s.w[ok], len(s.q); A = coo_matrix((np.r_[w, w], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); return (diags(np.asarray(A.sum(1)).ravel()) - A).tocsr()
    def soft(s, mm, L):
        """soft focus along the surface, as a function"""
        lu = splu((identity(len(s.q)) + L * mm * mm / 4).tocsc()); return lambda v: lu.solve(lu.solve(np.asarray(v, float)))
    def grow(s, m, mm):
        if not m.any(): return m.copy()
        d, _ = cKDTree(s.P[m]).query(s.P, distance_upper_bound=mm, workers=-1); return np.isfinite(d)

    def skin(s, lab):
        """how far every texel lies inside the skin, in millimetres; below 0 it is cloth. By colour, with an even border"""
        L, a, _ = lab.T; m = np.clip((L - 22) / 14, 0, 1) * (a > 0); f = s.soft(EVEN, s.lap())
        for _ in range(4): m = (f(m) > 0.5).astype(float)
        return (f(m) - 0.5) * EVEN * np.sqrt(2 * np.pi)
    def span(s, v):
        """how much a value changes across every texel"""
        g = np.full((s.size + 2, s.size + 2), np.nan); g[s.y + 1, s.x + 1] = v; y, x = s.y + 1, s.x + 1; d = lambda a, b: np.fmax(np.abs(g[y + a, x + b] - v), np.abs(g[y - a, x - b] - v)); return np.maximum(np.nan_to_num(d(0, 1)) + np.nan_to_num(d(1, 0)), 0.3)

    def patch(s, good):
        """the largest square of the picture with nothing but good texels: its place and size"""
        m = np.zeros((s.size, s.size)); m[s.y[good], s.x[good]] = 1; c = np.pad(m, ((1, 0), (1, 0))).cumsum(0).cumsum(1)
        for k in range(140, 24, -2):
            v = c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]
            if v.max() >= 0.985 * k * k: y, x = np.unravel_index(v.argmax(), v.shape); return y, x, k
        raise SystemExit('no clean stubble found')

    def strewn(s, k):
        """covers the whole picture with pieces of a square of k texels, each from another spot of it, so that nothing repeats"""
        import cv2
        h, w = s.y.max() - s.y.min() + 1, s.x.max() - s.x.min() + 1; size = k // 2 * 2 - 8; half = size // 2; rnd = np.random.default_rng(7); win = np.sin(np.pi * (np.arange(size) + 0.5) / size) ** 2; win = np.outer(win, win)[..., None]
        spots = [(y, x, *rnd.integers(0, k - size + 1, 2), *rnd.integers(0, 2, 2)) for y in range(-half, h, half) for x in range(-half, w, half)]
        def lay(t):
            t = t.astype(np.float32); t = t - cv2.GaussianBlur(t, (0, 0), 5, borderType=cv2.BORDER_REFLECT); out, sq = np.zeros((h + 2 * size, w + 2 * size, 3)), np.zeros((h + 2 * size, w + 2 * size, 1))
            for y, x, a, b, u, v in spots: c = t[a:a + size, b:b + size]; c = c[::-1] if u else c; c = c[:, ::-1] if v else c; q = slice(y + size, y + 2 * size), slice(x + size, x + 2 * size); out[q] += c * win; sq[q] += win ** 2
            return (out / np.sqrt(np.maximum(sq, 1e-6)))[size:size + h, size:size + w]
        return lay

    def extend(s, v, known, area):
        """goes on evenly over an area with what is known around it"""
        ok = (known | area)[s.e].all(1); M = s.lap(ok); k = np.nonzero(area & (M.diagonal() > 0))[0]; r = np.nonzero(known)[0]; out = v.copy(); out[k] = splu((M[k][:, k] + 1e-9 * identity(len(k))).tocsc()).solve(-(M[k][:, r] @ v[r])); return out

    def run(s):
        from skimage.color import rgb2lab
        px = {k: s.im[k][s.y, s.x].astype(float) for k in s.im}; lab = rgb2lab(px['c'][None] / 255)[0]; L, green = lab[:, 0], lab[:, 1] < -3.5; e = s.e; x, y, z = s.q.T
        # where the bowed head pressed the collar flat a texel is as long as a finger is wide. Triangles like that are cloth as a whole if most of them is, so that the border runs along their edges
        deep = s.skin(lab); size = np.zeros(len(L)); far = np.linalg.norm(s.P[e[:, 0]] - s.P[e[:, 1]], axis=1); np.maximum.at(size, e[:, 0], far); np.maximum.at(size, e[:, 1], far); t = s.idx[s.y, s.x]; n = np.maximum(np.bincount(t), 1); mean = lambda v: (np.bincount(t, v) / n)[t]
        deep = np.where((mean(size) > LONG) & (mean((deep > 0) * 1.0) < MOST) & (z < -20), np.minimum(deep, -9), deep)
        skin = deep > 0; same = skin[e[:, 0]] == skin[e[:, 1]]
        own = s.lap(same); f2, f9 = s.soft(2.2, own), s.soft(9, own); detail = np.sqrt(np.maximum(f2((L - f2(L)) ** 2), 0)); edge = np.zeros(len(L), bool); edge[e[~same].ravel()] = True; edge &= z < -8
        # the smear: skin of the right side and under the chin that shows no stubble at all; its few dots belong to it
        smear = skin & (detail < 1.0) & (x < 22) & (y < -62) & (z < 4); A = own[smear][:, smear]; _, l = connected_components(A, directed=False); big = np.bincount(l) > 1200; m = np.zeros(len(L), bool); m[np.nonzero(smear)[0][big[l]]] = True
        here = skin & (x < 26) & (z < 7); smear = s.grow(~s.grow(~s.grow(m, 5), 5), 2) & here; smear |= ~s.grow(~s.grow(smear | ~skin, 7), 7) & here & s.grow(smear, 12)
        # what lies around the border is drawn anew: every texel takes as much of both as its own area has on either side, so the line stays even where texels are long. Further inside dark stains on the skin and light ones on the cloth
        wide = s.span(deep)
        tie = s.grow(green & s.grow(~s.grow(~green, 1.5), 2), 5); band = s.grow(edge, 9) & ~tie & (np.abs(deep) < 3 + wide); clean = ~s.grow(edge, 4) & ~smear & ~band & ~tie
        have = f9(clean.astype(float)); off = L - f9(L * clean) / np.maximum(have, 1e-4); stain = np.where(skin, ((off < -6) & s.grow(edge, 9)) | ((off < -11) & s.grow(edge, 18)), (off > 5) & s.grow(edge, 9) & ~green) & (have > 1e-4) & ~smear & ~tie & (z < -8); stain = s.grow(stain, 1.2) & ~smear & ~tie
        # the streak on the knot of the tie
        knot = ~s.grow(~s.grow(green & (y < -128), 5), 6.5); streak = s.grow(knot & (L < np.median(L[knot & green]) - 6), 1.5) & s.grow(knot, 1); bad = smear | stain | band | streak; s.maps = dict(deep=deep, smear=smear, stain=stain | band, streak=streak, detail=detail)
        # stubble without its colour, from a clean square of the left cheek
        stubble = skin & ~bad & (x > 8) & ~s.grow(edge, 9) & (detail > 1.5) & (detail < 4.6) & (y < -55); r0, c0, k = s.patch(stubble); s.square = int(r0), int(c0), k; lay = s.strewn(k)
        rough = np.clip(f2((smear | ((x < 4) & (z > -80))).astype(float)), 0, 1); share = np.clip(0.5 + deep / wide, 0, 1); new = {}
        for c in px:
            src = lay(s.im[c][r0:r0 + k, c0:c0 + k])[s.y - s.y.min(), s.x - s.x.min()] * rough[:, None]; base = f2(px[c] * ~bad[:, None]) / np.maximum(f2((~bad).astype(float)), 1e-3)[:, None]
            a = s.extend(base, skin & ~bad & ~tie, (skin & bad) | band) + src; b = s.extend(base, ~skin & ~bad & ~tie & ~green, (~skin & bad) | band)
            if c == 'c': a = a * (1 - 0.3 * np.exp(-np.maximum(deep, 0) / 1.6) * (z < -20))[:, None]
            v = px[c].copy(); w = np.where(band, share, skin)[:, None]; v[bad] = (a * w + b * (1 - w))[bad]; v[streak] = s.extend(base, knot & green & ~streak, streak)[streak]; new[c] = v
        q = new['n'] / 127.5 - 1; q[:, 2] = np.maximum(q[:, 2], 0.2); new['n'] = (normalize(q) + 1) * 127.5; return new, bad

    def put(s, new, on):
        """pictures of the sizes they had; what no triangle uses takes over what lies next to it"""
        from scipy.ndimage import distance_transform_edt
        out = {}; used = s.idx >= 0; done = np.zeros(used.shape, bool); done[s.y[on], s.x[on]] = True; far, (iy, ix) = distance_transform_edt(~used, return_indices=True); g = ~used & (far < 24) & done[iy, ix]
        for k, v in s.im.items(): p = v.astype(float).copy(); p[s.y[on], s.x[on]] = new[k][on]; p[g] = p[iy[g], ix[g]]; out[k] = p
        return out, done | g


def paint(who, src, out):
    from PIL import Image
    from collar import LOOK, save
    import cv2
    f = Face(Glb(f'{ASSETS}/{who}.glb')); raw = {k: np.asarray(Image.open(f'{src}/sculpt_{who}_{k}.webp').convert('RGB')) for k in 'cnm'}; n = len(raw['c']); im = {k: v if len(v) == n else cv2.resize(v, (n, n), interpolation=cv2.INTER_LINEAR) for k, v in raw.items()}
    p = Paint(f, im, LOOK[who]); new, on = p.run(); pic, done = p.put(new, on)
    for k, v in raw.items():
        a = pic[k]
        if len(v) != n: r = n // len(v); a = cv2.resize(a.astype(np.float32), v.shape[1::-1], interpolation=cv2.INTER_AREA); w = cv2.resize(done.astype(np.float32), v.shape[1::-1], interpolation=cv2.INTER_AREA)[..., None]; a = np.where(w > 0, a, v)
        path = f'{out}/sculpt_{who}_{k}.webp'; most = os.path.getsize(f'{src}/sculpt_{who}_{k}.webp'); print(f'{who} {k}: quality {save(a, path, most)}, {most} -> {os.path.getsize(path)} bytes')
    print({k: int(v.sum()) for k, v in p.maps.items() if v.dtype == bool}, 'texels, stubble from', p.square); return p


if __name__ == '__main__':
    arg = sys.argv[1:]
    if arg[0] == 'check':
        folder = arg[2] if len(arg) > 2 else ASSETS
        for who in which(arg[1], folder): f = Face(Glb(f'{folder}/{who}.glb')); print(f'{who:12s} chin strays by {f.strays(20):.1f} mm')
        sys.exit()
    if arg[0] == 'paint': src = arg[2] if len(arg) > 2 else f'{ASSETS}/../textures'; paint(arg[1], src, arg[3] if len(arg) > 3 else src); sys.exit()
    src = arg[1] if len(arg) > 1 else ASSETS; out = arg[2] if len(arg) > 2 else src
    for who in which(arg[0], src):
        g = Glb(f'{src}/{who}.glb'); f = Face(g); before = f.strays(20); n = f.mend()
        if not n: print(f'{who}: nothing to do, chin strays by {before:.1f} mm'); continue
        f.store(); size = g.save(f'{out}/{who}.glb'); print(f'{who}: {n} corners bound anew, chin strays by {before:.1f} -> {Face(Glb(f"{out}/{who}.glb")).strays(20):.1f} mm, {size} bytes')
