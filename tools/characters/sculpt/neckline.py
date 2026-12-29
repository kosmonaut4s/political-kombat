"""Step 15f: one clean line between neck and shirt, and one between shirt and jacket. In the sculpts the head is bowed and looks to one side; there the skin of the neck and the collar are pressed
together, and so is their picture. Upright, a texel is up to four millimetres long and lies across the border: whatever is drawn with such texels gets teeth, and collar.py could only blur them.
This step cuts that strip out of the picture, gives it a place of its own with even texels, lays both lines along the surface as smooth arcs and draws anew what is stained around them.

Usage: neckline.py <id,id,...|all> [folder with models and pictures] [folder for the results]      (the figures of the game without them; steps 15e and 16 afterwards)
Only once for every figure: what it has written is no starting point for it.
"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.sparse import coo_matrix, diags, identity
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from skimage.color import rgb2lab
from chin import Face, Paint
from collar import FRONT, LOOK, W as ROUND, save
from glb import Glb, bind, which
from lib import bilinear, cover, normalize, raster

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets')
EVEN, WIDE = 5, 15  # millimetres over which a line is smoothed: near the throat, where the collar has its points, and beside and behind the neck, where it is one wide arc
CLIP = 6  # what is further than so many millimetres on the wrong side of a line pulls it no harder
STRIP, NEAR = 14, 34  # the strip that is cut out: so many millimetres to both sides of a line; skin and shirt with long texels up to there as well
LOW, HIGH = -75, 100  # height of the strip above the joint of the neck
LONG = 2.0  # millimetres from which on a texel counts as long
GAP = 5  # texels between two islands of the picture
STEEP = 1.0  # how far the relief leans at most, as a slope: in a sharp fold it would turn away from every light and leave a black slit
SIZES, FINE = (0.6, 0.65, 0.7, 0.75, 0.8, 0.9, 1.0, 1.1, 1.2), 0.75  # millimetres of a texel in the strip, from the best on; with FINE the search for more room ends
SHOWS = {'merz': 9, 'soeder': 10, 'putin': 8, 'scholz': 7, 'trump': 7, 'gysi': 7, 'pistorius': 8, 'lindner': 8, 'weidel': 7, 'lauterbach': 8}  # how much of the shirt is seen at least between skin and jacket, in millimetres
BLUE = {'gysi', 'lauterbach'}  # whose shirt is not white
HAIR = {'weidel': 0, 'trump': 0, 'merkel': 0}  # lightness up to which a texel can be hair; 0 for those whose hair is light
DEEP = {'merkel': 13, 'merz': 12, 'soeder': 12, 'lauterbach': 10}  # how many millimetres of the skin above the line are drawn anew as well, where it is paler there than the neck above it
ABOVE = {'merkel': (-24, -6)}  # from which height on, in millimetres above the joint of the neck, the part before the throat that is left alone ends farther to the front on the left side, and where: a necklace runs out there
LOOSE = {'habeck'}  # whose collar stands off the neck and is as dark as the hair that lies on it: the inside of the collar is cloth, not hair, and between hair and collar no skin is drawn
BACK = {'soeder': (-96, 180), 'lindner': (-180, 100)}  # between which directions the lines are drawn, in degrees from straight ahead to the left, for those whose nape was clean before


def frames(P, U, T, N, tri):
    """the directions in which three.js leans a normal by the red and the green share of a relief, per texel"""
    f = T[tri]; e1, e2 = P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]; d1, d2 = U[f[:, 1]] - U[f[:, 0]], U[f[:, 2]] - U[f[:, 0]]; a, b = np.cross(e2, N), np.cross(N, e1)
    A, B = a * d1[:, :1] + b * d2[:, :1], a * d1[:, 1:] + b * d2[:, 1:]; s = 1 / np.sqrt(np.maximum(np.maximum((A * A).sum(1), (B * B).sum(1)), 1e-30))[:, None]; return A * s, B * s


class Skin:
    """body and face as one surface with its layout in the picture; places in millimetres, once as in the file and once looking straight ahead"""
    def __init__(s, who, f):
        g = f.g; s.f = f; look = LOOK.get(who, ((0, 0, 0), (0, 0, 0))); s.at = f.at; s.Q, s.V = f.V * 1000, f.turned(look) * 1000; s.o = bind(g)['neck_01'][:3, 3] * 1000; n = 0; U, T = [], []
        for p, k in zip(f.parts, f.n): U.append(g.read(p['attributes']['TEXCOORD_0'])[:, :2].astype(float) / 65535); T.append(g.read(p['indices']).reshape(-1, 3).astype(int) + n); n += k
        s.U, s.T, s.body = np.concatenate(U), np.concatenate(T), len(T[0]); s.src = np.arange(n); s.N = {}
        for k, V in (('file', s.Q), ('up', s.V)):
            m = np.zeros((len(V), 3)); c = np.cross(V[f.F[:, 1]] - V[f.F[:, 0]], V[f.F[:, 2]] - V[f.F[:, 0]]); [np.add.at(m, f.F[:, i], c) for i in range(3)]; s.N[k] = normalize(m)
        lo, hi = ((x / ROUND * 360 + 180) % 360 - 180 for x in FRONT[who]) if who in FRONT else (-28, 28); s.mid, s.half = (lo + hi) / 2, (hi - lo) / 2; s.above = (ABOVE[who][0], hi - ABOVE[who][1]) if who in ABOVE else (0, 0); s.ends = BACK.get(who, (-180, 180))
        c = s.V[s.at[s.T]].mean(1) - s.o; s.near = (np.hypot(c[:, 0], c[:, 2]) < 150) & (c[:, 1] > -110) & (c[:, 1] < 130)

    def beside(s, x, y, z):
        """how many degrees a place lies beside the throat, where nothing is touched"""
        a = (np.degrees(np.arctan2(x, z)) - s.mid + 180) % 360 - 180; up, more = s.above; return np.abs(a) - s.half + np.where(a > 0, more, 0) * np.clip((y - up) / 6, 0, 1)

    def back(s, x, z):
        """how many degrees a place lies before the nape, where nothing is touched"""
        lo, hi = s.ends; a = np.degrees(np.arctan2(x, z)); return np.minimum(a - lo if lo > -180 else 180, hi - a if hi < 180 else 180)

    def length(s, size):
        """longest side of a texel of every triangle, looking straight ahead"""
        U, P, a = s.U * size, s.V, s.at[s.T]; T = s.T; d1, d2 = U[T[:, 1]] - U[T[:, 0]], U[T[:, 2]] - U[T[:, 0]]; det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]; det = np.where(np.abs(det) < 1e-9, 1e-9, det)[:, None]; e1, e2 = P[a[:, 1]] - P[a[:, 0]], P[a[:, 2]] - P[a[:, 0]]
        x, y = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det, (e2 * d1[:, :1] - e1 * d2[:, :1]) / det; E, F, G = (x * x).sum(1), (x * y).sum(1), (y * y).sum(1); return np.sqrt((E + G + np.sqrt((E - G) ** 2 + 4 * F * F)) / 2)


class Strip(Paint):
    """the texels around the neck, where they lie, and which of them lie next to each other on the surface, also across the borders of the islands"""
    def __init__(s, k, im, taken):
        s.k, s.im = k, im; s.size = n = len(im['c']); s.idx, b = raster(k.U, k.T, n, n); s.idx[taken & (s.idx < 0)] = len(k.T); tri = np.nonzero(k.near)[0]; y, x = np.nonzero((s.idx >= 0) & np.isin(s.idx, tri)); b = b[y, x].astype(float); s.b = b = np.concatenate([1 - b.sum(1, keepdims=True), b], 1); s.t = s.idx[y, x]; t = k.at[k.T[s.t]]
        s.y, s.x = y, x; s.mix = mix = lambda a: (a[t] * b[..., None]).sum(1); s.P, Q, s.N, s.n0 = mix(k.V), mix(k.Q), normalize(mix(k.N['up'])), normalize(mix(k.N['file'])); s.head = mix(k.f.W[:, [k.f.head]])[:, 0]; s.Q = s.q = Q
        no = np.full((n, n), -1); no[y, x] = np.arange(len(y)); e = [np.stack([no[:, :-1].ravel(), no[:, 1:].ravel()], 1), np.stack([no[:-1].ravel(), no[1:].ravel()], 1)]; e = np.concatenate([q[(q >= 0).all(1)] for q in e])
        # texels that touch in the picture belong together if they touch on the body too
        near = lambda e, mm: (np.linalg.norm(Q[e[:, 0]] - Q[e[:, 1]], axis=1) < mm) & ((s.N[e[:, 0]] * s.N[e[:, 1]]).sum(1) > 0.2); e = e[(s.t[e[:, 0]] == s.t[e[:, 1]]) | near(e, 6)]; rim = np.nonzero(np.bincount(e.ravel(), minlength=len(Q)) < 4)[0]
        d, i = cKDTree(Q[rim]).query(Q[rim], 7, distance_upper_bound=1.8, workers=-1); ok = np.isfinite(d); r = np.repeat(rim, 7).reshape(-1, 7); q = np.stack([r[ok], rim[i[ok]]], 1); q = q[q[:, 0] < q[:, 1]]; e = np.unique(np.concatenate([e, q[near(q, 1.8)]]), axis=0)
        s.e = e; s.far = np.linalg.norm(s.P[e[:, 0]] - s.P[e[:, 1]], axis=1); s.w = 1 / np.maximum(s.far, 0.25) ** 2; p = s.P - k.o; s.side, s.up = np.minimum(k.beside(*p.T), k.back(p[:, 0], p[:, 2])), p[:, 1]
        s.pic = {q: im[q][y, x].astype(float) for q in im}; s.lab = rgb2lab(s.pic['c'][None] / 255)[0]

    def kinds(s, who):
        """how much every texel is skin, shirt and jacket: by its colour; the jacket by its mask as well"""
        L, a, b = s.lab.T; coat, tie = s.pic['m'][:, 0] / 255, s.pic['m'][:, 2] / 255; white = (b < -6) & (L > 55) if who in BLUE else (L > 80) & (np.hypot(a, b) < 9); med = lambda m: np.median(s.lab[m], 0)
        s.ref = np.array([med((a > 6) & (b > 9) & (L > 45) & (coat < 0.1)), med(white & (coat < 0.1) & (tie < 0.1)) if who in SHOWS else (400, 0, 0), med(coat > 0.95)]); d = np.stack([np.linalg.norm((s.lab - r) * w, axis=-1) for r, w in zip(s.ref, ((.35, 1.2, 1), (.6, 1.3, 1.1), (.75, .8, .8)))], 1)
        s.like = np.exp(-(d - d.min(1, keepdims=True)) / 5); s.like /= s.like.sum(1, keepdims=True); s.tie = tie > 0.4; s.coat = coat
        # hair and beard are as dark as a jacket, but the mask knows the jacket; and they hang together and on the head, unlike a stain at the collar
        dark = (L < HAIR.get(who, 52)) & (coat < 0.25); e = s.e[dark[s.e].all(1)]; _, l = connected_components(coo_matrix((np.ones(len(e)), e.T), shape=(len(L),) * 2), directed=False); size = np.bincount(l, 1 / np.maximum(s.density(), 1e-9)) / 100
        p = s.P - s.k.o; s.inside = (who in LOOSE) & ((s.N[:, 0] * p[:, 0] + s.N[:, 2] * p[:, 2]) < -0.15 * np.hypot(p[:, 0], p[:, 2])) & (s.head < 0.6)  # skin never looks toward the neck
        s.hair = dark & (size[l] > 4) & (np.bincount(l, s.head > 0.95) > 0)[l] & ~s.inside; top = (s.head > 0.6) | s.hair
        s.skin0 = np.where(top, 1.0, s.like[:, 0] * (coat < 0.5)); s.skin0[s.tie | s.inside] = 0; s.jack0 = np.where(s.tie | top, 0, 0.5 * coat + 0.5 * s.like[:, 2])

    def density(s):
        """texels per square millimetre"""
        k, U = s.k, s.k.U * s.size; T, a = k.T, k.at[k.T]; d1, d2 = U[T[:, 1]] - U[T[:, 0]], U[T[:, 2]] - U[T[:, 0]]; full = np.linalg.norm(np.cross(k.V[a[:, 1]] - k.V[a[:, 0]], k.V[a[:, 2]] - k.V[a[:, 0]]), axis=1); return (np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) / np.maximum(full, 1e-6))[s.t]

    def line(s, v):
        """how many millimetres every texel lies inside of a smooth line around what v names, up to about WIDE"""
        L = s.lap(); f, x = s.soft(EVEN, L), v
        for _ in range(3): x = (f(x) > 0.5).astype(float)
        fine = (f(x) - 0.5) * EVEN * np.sqrt(2 * np.pi)
        # beside the throat the mean of the distances around: a stain pulls the line only as far as it is wide. What the mean says about the distance shows a straight line
        z = np.arange(-60, 60.1, 0.5); k = len(z); M = identity(k) + diags([np.full(k - 1, -1.0), np.r_[1, np.full(k - 2, 2.0), 1], np.full(k - 1, -1.0)], (-1, 0, 1)) * WIDE ** 2; t = splu(M.tocsc()); t = t.solve(t.solve(np.clip(z, -CLIP, CLIP)))
        wide = np.interp(s.soft(WIDE, L)(np.clip(fine, -CLIP, CLIP)), t, z); w = np.clip(s.side / 14, 0, 1); s.most = 0.9 * (EVEN * 1.25 * (1 - w) + WIDE * w); return fine * (1 - w) + np.clip(wide, -WIDE, WIDE) * w

    def lines(s, who):
        """distance from skin to cloth and from jacket to shirt, of which at least a little is seen; who wears nothing under the jacket that shows at the neck has only one line"""
        U = s.line(s.skin0)
        if who not in SHOWS: return U, -U
        J = s.line(s.jack0); return U, np.where(-U < s.most, np.minimum(J, -U - SHOWS[who]), J)


def lay_out(k, tri, part):
    """the triangles of every part laid flat, in millimetres: corners of the triangles, their places on the surface, their places on the plane, their island"""
    import xatlas
    I, spot, flat, isle = [], [], [], []; n = m = 0; order = []
    for i in np.unique(part):
        t = tri[part == i]; a = k.at[k.T[t]].ravel(); _, first, same = np.unique(a, return_index=True, return_inverse=True); at = xatlas.Atlas(); at.add_mesh(k.V[a[first]].astype(np.float32), same.reshape(-1, 3).astype(np.uint32))
        c = xatlas.ChartOptions(); c.normal_deviation_weight, c.roundness_weight, c.straightness_weight, c.max_cost, c.max_iterations = 0.6, 0.02, 2, 16, 4; o = xatlas.PackOptions(); o.texels_per_unit, o.padding = 1.0, 2; at.generate(c, o); new, j, uv = at[0]; j = j.astype(int)
        q, l = connected_components(coo_matrix((np.ones(3 * len(j)), (j.ravel(), np.roll(j, 1, 1).ravel())), shape=(len(uv),) * 2), directed=False); order.append(np.nonzero(part == i)[0])
        I.append(j + n); spot.append(a[first][new]); flat.append(uv * (at.width, at.height)); isle.append(l + m); n += len(uv); m += q
    J = np.zeros((len(tri), 3), int); J[np.concatenate(order)] = np.concatenate(I); return J, np.concatenate(spot), np.concatenate(flat), np.concatenate(isle)


def cut(k, tri, full, flat, isle, scale, size):
    """a place in the picture for every island, with even texels of `scale` millimetres, the largest first; None if there is no room"""
    full, out = full.copy(), np.zeros_like(flat); boxes = np.array([np.ptp(flat[isle == i], 0).prod() for i in range(isle.max() + 1)])
    for i in np.argsort(-boxes):
        m = isle == i; q = (flat[m] - flat[m].min(0)) / scale
        for z in (q, q[:, ::-1] * (1, -1) + (0, q[:, 0].max())):
            w, h = np.ceil(z.max(0)).astype(int) + 2; S = cv2.integral(full); y, x = np.nonzero(S[h:, w:] - S[:-h, w:] - S[h:, :-w] + S[:-h, :-w] == 0)
            if len(y): break
        else: return None
        out[m] = z + (x[0] + 1, y[0] + 1); full[max(0, y[0] - GAP):y[0] + h + GAP, max(0, x[0] - GAP):x[0] + w + GAP] = 1
    return out / size


def go_on(s, v, known, area, usual):
    """what is known goes on evenly over an area; where nothing is known around it, it becomes what is usual"""
    area = area & ~known; M = s.lap((known | area)[s.e].all(1)); k, r = np.nonzero(area)[0], np.nonzero(known)[0]; out = v.copy(); eps = 2e-4
    out[k] = splu((M[k][:, k] + eps * identity(len(k))).tocsc()).solve(-(M[k][:, r] @ v[r]) + eps * usual[None]); return out


def slope(s, v):
    """direction on the surface in which a value grows"""
    i, j = s.e.T; d = s.P[j] - s.P[i]; g = np.zeros((len(v), 3)); w = ((v[j] - v[i]) * s.w)[:, None] * d; np.add.at(g, i, w); np.add.at(g, j, w); g -= (g * s.N).sum(1, keepdims=True) * s.N; return normalize(g)


def draw(s, who, long):
    """the pictures anew around both lines, and where. `long` says how long the texels were before that a place was painted with"""
    n = len(s.y); e, lab, tie, hair = s.e, s.lab, s.tie, s.hair; U, J = s.lines(who)
    kind = np.where(U > 0, 0, np.where(J > 0, 2, 1)); kind[tie & (kind != 0)] = 3; own = np.where(s.skin0 > 0.5, 0, np.where((s.jack0 > 0.5) | (who not in SHOWS), 2, 1)); own[tie] = 3
    wide = np.maximum(s.span(U), s.span(J)); lim = 2 + np.maximum(wide, np.minimum(long, 5)); band = ((np.abs(U) < lim) | ((np.abs(J) < lim) & (U < 1)) | ((U > 0) & (U < DEEP.get(who, 0)) & (s.head < 0.9) & ~s.grow(hair, 14))) & ~tie; near = (np.abs(U) < 18) | ((np.abs(J) < 18) & (U < 2))
    in_ = s.lap(kind[e[:, 0]] == kind[e[:, 1]]); f3, f9 = s.soft(3, in_), s.soft(10, in_); wrong = (own != kind) & (kind != 3) & (own != 3); clean = ~wrong & ~band & ~tie; have = f9(clean.astype(float)); mean = f9(lab * clean[:, None]) / np.maximum(have, 1e-4)[:, None]
    off = np.linalg.norm((lab - mean) * (1, .8, .8), axis=1); dirt = np.linalg.norm((lab - s.ref[1]) * (.5, 1.3, 1.1), axis=1) > 9
    stain = near & (kind != 3) & ~hair & (wrong | ((off > np.choose(kind, [np.where(long > LONG, 8, 13), 7, 9, 99])) & (have > 1e-3)) | ((kind == 1) & dirt)); stain = s.grow(stain & ((kind != 0) | (s.head < 0.9)), 1.3) & near & ~tie & ~hair
    how = np.clip(s.side / 8, 0, 1) * np.clip((HIGH - s.up) / 15, 0, 1); bad = (stain | band) & (how > 0) & (kind != 3) & ~hair
    if who in LOOSE: bad &= ~((U > 0) & (own == 2) & (s.inside | s.grow(hair, 8)))
    pure = [(kind == i) & ~stain & ~band & (s.like[:, i] > 0.6) for i in range(3)]; a, b = np.clip(0.5 + U / wide, 0, 1), np.clip(0.5 + J / wide, 0, 1); share = [a, (1 - a) * (1 - b), (1 - a) * b] if who in SHOWS else [a, np.zeros(n), 1 - a]; new = {}
    # where two surfaces meet, little light gets in; and the edge of a cloth is round
    dark = [1 - 0.26 * np.exp(-np.abs(U) / 1.5), (1 - 0.10 * np.exp(-np.abs(U) / 1.0)) * (1 - 0.32 * np.exp(-np.abs(J) / 1.7)), np.ones(n)]; gu, gj = slope(s, U), slope(s, J); lean = [np.zeros((n, 3)), gu * (0.7 * np.exp(np.minimum(U, 0) / 0.9))[:, None], -gj * (0.8 * np.exp(-np.maximum(J, 0) / 1.0))[:, None]]
    A, B = frames(s.k.Q[s.k.at], s.k.U, s.k.T, s.n0, s.t); r = s.pic['n'] / 127.5 - 1; relief = A * r[:, :1] + B * r[:, 1:2]  # the relief in the space of the body: the islands lie turned to each other
    for q in ('c', 'n', 'm'):
        px = relief if q == 'n' else s.pic[q]; v, total = np.zeros_like(px), np.zeros(n)
        for i in range(3):
            area = bad & (share[i] > 0.001); ok = pure[i]
            if not area.any(): continue
            base = f3(px * ok[:, None]) / np.maximum(f3(ok.astype(float)), 1e-3)[:, None]; z = go_on(s, base, ok, area, np.zeros(3) if q == 'n' else np.median(px[ok], 0)); z = z * dark[i][:, None] if q == 'c' else z + lean[i] if q == 'n' else z
            v += np.where(area[:, None], z * share[i][:, None], 0); total += share[i] * area
        out = px.copy(); g = bad & (total > 0.5); out[g] += (v[g] / total[g, None] - px[g]) * how[g, None]; new[q] = out
    # back into the directions of the picture
    z = new['n']; aa, ab, bb = (A * A).sum(1), (A * B).sum(1), (B * B).sum(1); za, zb = (z * A).sum(1), (z * B).sum(1); det = np.maximum(aa * bb - ab * ab, 1e-6); x, y = (za * bb - zb * ab) / det, (zb * aa - za * ab) / det; k = np.minimum(1, STEEP / np.maximum(np.hypot(x, y), 1e-9)); x, y = x * k, y * k; new['n'] = np.where(bad[:, None], (normalize(np.stack([x, y, np.ones(n)], 1)) + 1) * 127.5, s.pic['n'])
    s.maps = dict(U=U, J=J, kind=kind, own=own, stain=stain, band=band, how=how, bad=bad); return new, bad


def spots(k, s, v):
    """a value of the texels at the corners of the surface"""
    d, i = cKDTree(s.Q).query(k.Q, 4, distance_upper_bound=12, workers=-1); ok = np.isfinite(d); w = np.where(ok, 1 / np.maximum(d, 0.2), 0); i = np.where(ok, i, 0); t = w.sum(1); return np.where(t > 0, (v[i] * w).sum(1) / np.maximum(t, 1e-9), np.nan)


def main(who, src, out, look=None):
    t0 = time.time(); g = Glb(f'{src}/characters/{who}.glb'); f = Face(g); k = Skin(who, f); raw = {q: np.asarray(Image.open(f'{src}/textures/sculpt_{who}_{q}.webp').convert('RGB')) for q in 'cnm'}; size = len(raw['c'])
    im = {q: v if len(v) == size else cv2.resize(v, (size, size), interpolation=cv2.INTER_LINEAR) for q, v in raw.items()}; taken = np.zeros((size, size), bool)
    for p in (p for m in g.js['meshes'] for p in m['primitives'] if p not in f.parts and 'TEXCOORD_0' in p['attributes']): taken |= cover(g.read(p['attributes']['TEXCOORD_0'])[:, :2].astype(float) / 65535, g.read(p['indices']).reshape(-1, 3).astype(int), size, size) > 0  # hair of its own has its place in the same picture
    s = Strip(k, im, taken); s.kinds(who); U, J = s.lines(who)
    # the strip: around both lines, and skin and shirt with long texels
    a = k.at[k.T]; mean = lambda v: spots(k, s, v)[a].mean(1); u, j = mean(U), mean(J); c = k.V[a].mean(1) - k.o; ang = (np.degrees(np.arctan2(c[:, 0], c[:, 2])) - k.mid + 180) % 360 - 180; long = k.length(size); ok = k.near & np.isfinite(u) & np.isfinite(j) & (k.beside(*c.T) > -4) & (k.back(c[:, 0], c[:, 2]) > -4) & (c[:, 1] > LOW) & (c[:, 1] < HIGH) & (np.hypot(c[:, 0], c[:, 2]) < 105); big = np.linalg.norm(np.cross(k.V[a[:, 1]] - k.V[a[:, 0]], k.V[a[:, 2]] - k.V[a[:, 0]]), axis=1) / 200
    tri = ok & ((np.abs(u) < STRIP) | ((np.abs(j) < STRIP) & (u < 2)) | ((long > LONG) & (j < 0) & (np.minimum(np.abs(u), np.abs(j)) < NEAR)))
    # without crumbs and holes
    e = np.sort(np.concatenate([a[:, [0, 1]], a[:, [1, 2]], a[:, [2, 0]]]), 1); _, e = np.unique(e, axis=0, return_inverse=True); e = e.ravel(); t = np.tile(np.arange(len(a)), 3); order = np.argsort(e, kind='stable'); pair = order[:-1][e[order][:-1] == e[order][1:]], order[1:][e[order][:-1] == e[order][1:]]; x, y = t[pair[0]], t[pair[1]]
    for want, most in ((True, 5), (False, 5)):
        m = tri == want; w = m[x] & m[y]; n, l = connected_components(coo_matrix((np.ones(w.sum()), (x[w], y[w])), shape=(len(a),) * 2), directed=False); small = np.bincount(l, big)[l] < most; tri[m & small & (want | ok)] = not want
    pick = np.nonzero(tri)[0]; area = big[pick].sum()
    # as few islands as there is room for, with texels as small as possible
    rest = np.ones(len(k.T), bool); rest[pick] = False; full = cv2.dilate(((cover(k.U, k.T[rest], size, size) > 0) | taken).astype(np.uint8), np.ones((2 * GAP + 1,) * 2, np.uint8)); full[:GAP] = full[-GAP:] = 1; full[:, :GAP] = full[:, -GAP:] = 1; best = None
    face = pick >= k.body
    for parts in ((), (0,), (-100, 0, 100), (-140, -100, -60, 0, 60, 100, 140)):
        I, spot, flat, isle = lay_out(k, pick, np.digitize(ang[pick], parts) + 100 * face)
        for scale in SIZES:
            if best and scale >= best[0]: break
            uv = cut(k, pick, full, flat, isle, scale, size)
            if uv is not None: best = scale, I, spot, uv, isle.max() + 1; break
        if best and best[0] <= FINE: break
    if best is None: raise SystemExit(f'{who}: no room in the picture')
    scale, I, spot, uv, isles = best
    old = (k.U.copy(), k.T.copy(), k.length(size)); base = len(k.U); extra = np.zeros(len(spot), int); extra[I.ravel()] = k.T[pick].ravel(); k.U = np.concatenate([k.U, np.round(uv * 65535) / 65535]); k.at = np.concatenate([k.at, spot]); k.T = k.T.copy(); k.T[pick] = I + base
    # the pictures in the new layout: every texel of the strip shows what was there before
    idx, b = raster(k.U, k.T[pick], size, size); y, x = np.nonzero(idx >= 0); b = b[y, x].astype(float); b = np.concatenate([1 - b.sum(1, keepdims=True), b], 1); t = pick[idx[y, x]]; from_ = (old[0][old[1][t]] * b[..., None]).sum(1); im = {q: v.astype(np.float32).copy() for q, v in im.items()}; N = normalize((k.N['file'][k.at[k.T[t]]] * b[..., None]).sum(1)); Q = k.Q[k.at]
    for q in 'cm': im[q][y, x] = bilinear(im[q].copy(), from_)
    A, B = frames(Q[:base], old[0], old[1], N, t); r = bilinear(im['n'].copy(), from_) / 127.5 - 1; lean = A * r[:, :1] + B * r[:, 1:2]; A, B = frames(Q, k.U, k.T, N, t); z = np.stack([(lean * A).sum(1), (lean * B).sum(1), np.maximum(r[:, 2], 0.2)], 1); im['n'][y, x] = (normalize(z) + 1) * 127.5
    s = Strip(k, im, taken); s.kinds(who); new, on = draw(s, who, old[2][s.t]); done = np.isin(s.t, pick) | on; pic, fill = s.put(new, done); os.makedirs(f'{out}/textures', exist_ok=True); os.makedirs(f'{out}/characters', exist_ok=True); told = []
    for q, v in raw.items():
        p = pic[q]
        if len(v) != size: p = cv2.resize(p.astype(np.float32), v.shape[1::-1], interpolation=cv2.INTER_AREA); w = cv2.resize(fill.astype(np.float32), v.shape[1::-1], interpolation=cv2.INTER_AREA)[..., None]; p = np.where(w > 0, p, v)
        path = f'{out}/textures/sculpt_{who}_{q}.webp'; most = os.path.getsize(f'{src}/textures/sculpt_{who}_{q}.webp'); told.append(f'{q} {save(p, path, most * 1.03)}')
    # corners of the new islands at the end of the lists, so that nobody else's number changes; expressions of the face go along
    for p, (lo, hi), n0, tris in zip(f.parts, ((0, f.n[0]), (f.n[0], base)), f.n, (k.T[:k.body], k.T[k.body:])):
        mine = np.nonzero((extra >= lo) & (extra < hi))[0]; src_ = extra[mine] - lo; at = p['attributes']; sway = g.sway(at, n0)
        if not len(mine): continue
        for q, i in at.items():
            if q not in ('TEXCOORD_0', '_SWAY'): z = g.read(i); g.put(i, np.concatenate([z, z[src_]]))
        g.put(at['TEXCOORD_0'], np.concatenate([g.read(at['TEXCOORD_0']), np.round(uv[mine] * 65535).astype('<u2')]))
        if sway is not None: g.put_sway(at, np.concatenate([sway, sway[src_]]))
        for i in {i for x in p.get('targets', []) for i in x.values()}: g.lengthen(i, src_)
        new_at = np.full(len(uv), -1); new_at[mine] = np.arange(len(mine)) + n0; T = tris.copy(); fresh = T >= base; T[~fresh] -= lo; T[fresh] = new_at[T[fresh] - base]; assert T.min() >= 0; g.put(p['indices'], T.reshape(-1, 1).astype(g.read(p['indices']).dtype))
    g.save(f'{out}/characters/{who}.glb')
    print(f'{who}: strip of {area:.0f} cm2 in {isles} islands, {scale} mm per texel instead of up to {long[pick].max():.1f}, {len(extra)} corners more, {int(on.sum())} texels drawn anew, quality {", ".join(told)}, {time.time() - t0:.0f} s', flush=True)
    if look is not None: look.update(s=s, k=k, pick=pick, im=im, new=new)


if __name__ == '__main__':
    src = sys.argv[2] if len(sys.argv) > 2 else ASSETS; out = sys.argv[3] if len(sys.argv) > 3 else src
    for who in which(sys.argv[1], f'{src}/characters'): main(who, src, out)
