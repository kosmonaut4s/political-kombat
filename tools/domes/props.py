"""What the figures hold and stand on, as corners and faces in the axes of the game."""
import math
import numpy as np

TAU = math.tau
unit = lambda v: np.array(v, float) / np.linalg.norm(v)
mix = lambda a, b, k: a + (b - a) * k


class Parts:
    def __init__(s): s.P, s.F, s.n = [], [], 0
    def add(s, P, F): P = np.array(P, float).reshape(-1, 3); s.P.append(P); s.F += [tuple(int(i) + s.n for i in f) for f in F]; s.n += len(P); return s
    def get(s): return np.concatenate(s.P), s.F


def lattice(m, k, closed=True, caps=True):
    F = [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i) for j in range(k - 1) for i in range(m if closed else m - 1)]
    return F + ([tuple(range(m))[::-1], tuple(range((k - 1) * m, k * m))] if caps else [])


def curve(points, n):
    """A smooth way through some points (Catmull-Rom), evenly walked."""
    p = np.array(points, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for i in range(len(p) - 1):
        for t in np.linspace(0, 1, 24, endpoint=False): a, b, c, d = q[i:i + 4]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.array(out + [p[-1]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]; return np.array([np.interp(np.linspace(0, s[-1], n), s, out[:, i]) for i in range(3)]).T


def frames(C, up=(0, 1, 0)):
    """Two directions across a way, that do not spin on it."""
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; a = np.cross(up, T[0]); a = unit(a if np.linalg.norm(a) > .05 else np.cross((1, 0, .1), T[0])); A = [a]
    for t in T[1:]: a = a - t * (a @ t); a = unit(a); A.append(a)
    A = np.array(A); return T, A, np.cross(T, A)


def tube(C, r, m=12, flat=1., up=(0, 1, 0), bump=None):
    """A round body along a way; `r`: one radius or one per point; `flat`: how thick it is the other way."""
    C = np.array(C, float); r = np.broadcast_to(r, len(C)); T, A, B = frames(C, up); w = np.arange(m) / m * TAU; k = np.ones((len(C), m)) if bump is None else bump(np.linspace(0, 1, len(C))[:, None], w[None]); P = C[:, None] + (np.cos(w)[None] * k * r[:, None])[..., None] * A[:, None] + (np.sin(w)[None] * k * r[:, None] * flat)[..., None] * B[:, None]
    return P.reshape(-1, 3), lattice(m, len(C))


def leaf(base, way, side, long, wide, bend, thick=.0035, n=12):
    """A long pointed leaf with a keel."""
    way, side = unit(way), unit(side); side = unit(side - way * (side @ way)); up = np.cross(way, side); P = []
    for i in range(n):
        t = i / (n - 1); c = np.array(base) + way * long * t + np.array(bend) * long * t * t; w = wide * (.35 + .65 * math.sin(min(1, t * 2.2) * math.pi / 2)) * (1 - t ** 2.6) + .0012
        P += [c - side * w, c + up * (w * .35 + thick), c + side * w, c + up * (w * .35 - thick) - up * thick]
    return np.array(P), lattice(4, n)


def palm(C, first=.3, pairs=17, long=.27, wide=.0125, seed=1, face=(0, 0, 1), rib=.011):
    """A palm branch: leaves on both sides of a rib, all of them apart from each other."""
    o = Parts(); C = curve(C, 60); o.add(*tube(C, np.linspace(rib, rib * .35, 60), 8)); T, *_ = frames(C); rng = np.random.default_rng(seed)
    for k in range(pairs):
        t = first + (1 - first) * (k / (pairs - 1)) ** .92; i = min(59, int(t * 59)); w = unit(T[i]); a = unit(np.cross(w, face)); f = np.cross(a, w); q = (t - first) / (1 - first); open_ = mix(math.radians(48), math.radians(12), q ** 1.2)
        for e in (-1, 1): d = w * math.cos(open_ + rng.uniform(-.05, .05)) + a * e * math.sin(open_) + f * rng.uniform(-.1, .16); L = long * (.62 + .38 * math.sin(min(1, q * 1.6 + .25) * math.pi / 2)) * mix(1, .72, q ** 3) * rng.uniform(.92, 1.06); o.add(*leaf(C[i], d, a * w.dot(w) * math.cos(open_) - w * e * math.sin(open_), L, wide * rng.uniform(.9, 1.1), w * .10 - a * e * .10 + np.array((0, -.05, 0))))
    o.add(*leaf(C[-2], T[-1], unit(np.cross(T[-1], face)), long * .75, wide, (0, 0, 0))); return o.get()


def book(at, right, up, w=.125, h=.185, thick=.022, open_=16):
    """An open book: two blocks of paper that rise from the fold, on their covers. `up`: to the top edge of the page."""
    r, u = unit(right), unit(up); n = np.cross(r, u); o = Parts(); m = 26
    for e in (-1, 1):
        for cover in (0, 1):
            top, low = [], []
            for i in range(m):
                t = i / (m - 1); x = t * (w + cover * .007); y = math.tan(math.radians(open_)) * x; hump = thick * (1 - (1 - min(1, t * 5)) ** 2) * (1 - .18 * t); top.append((x, y + (hump if not cover else .0)) ); low.append((x, y - (.007 if cover else .0)))
            ring = top + low[::-1]; H = h / 2 + cover * .006; P = [np.array(at) + r * e * x + n * y + u * z for z in ((-H, H) if not cover else (-H, H)) for x, y in ring]; F = lattice(len(ring), 2); o.add(P, F if e > 0 else [f[::-1] for f in F])
        for j in range(9):                              # lines of writing, just deep enough to catch the light
            z = h * (.34 - j * .082); a, b = .022, w - .014; k = [np.array(at) + r * e * x + n * (math.tan(math.radians(open_)) * x + thick * (1 - .18 * x / w) * (1 - (1 - min(1, x / w * 5)) ** 2) + .0002) + u * z for x in np.linspace(a, b * (1 if j < 8 else .6), 10)]; o.add(*tube(k, .0017, 5))
    o.add(*tube([np.array(at) - n * .004 + u * z for z in (-h / 2 - .006, h / 2 + .006)], .010, 10)); return o.get()


def ball(c, r, m=48, k=32, f=None):
    """A round body; `r`: three radii; f(direction) gives how much further out or in it is there."""
    P = []
    for j in range(k + 1):
        a = math.pi * j / k
        for i in range(m): w = i / m * TAU; d = np.array((math.sin(a) * math.cos(w), math.cos(a), math.sin(a) * math.sin(w))); P.append(d * (1 + (f(d) if f else 0)))
    return np.array(P) * np.array(r) + np.array(c), lattice(m, k + 1)[:-2]


def skull(c, size=.1, turn=0):
    """It looks ahead (z) before it is turned."""
    bump = lambda d, a, k: math.exp(-(1 - d @ unit(a)) * k)
    def f(d):
        low = max(0, -d[1] - .15); q = -.30 * bump(d, (.42, -.02, .9), 60) - .30 * bump(d, (-.42, -.02, .9), 60) - .2 * bump(d, (0, -.36, .93), 130) + .07 * bump(d, (0, .16, 1), 30) + .08 * bump(d, (.72, -.28, .62), 40) + .08 * bump(d, (-.72, -.28, .62), 40)
        if d[2] > 0: q += low * .55 * d[2] + (.018 * math.cos(math.atan2(d[0], d[2]) * 34) * math.exp(-((d[1] + .66) / .09) ** 2))
        else: q -= low * .5
        return q - .10 * abs(d[0]) ** 3
    P, F = ball((0, 0, 0), (size * .80, size * .92, size), 120, 80, f); a, b = math.cos(turn), math.sin(turn); return np.stack([P[:, 0] * a + P[:, 2] * b, P[:, 1], P[:, 2] * a - P[:, 0] * b], -1) + np.array(c), F


def rope(C, r, turns, closed=False, m=8):
    """Two cords laid around each other."""
    C = np.array(C, float); n = len(C); T, A, B = frames(C); o = Parts()
    for e in (0, math.pi): w = np.linspace(0, turns * TAU, n) + e; o.add(*tube(C + (np.cos(w)[:, None] * A + np.sin(w)[:, None] * B) * r * .62, r * .68, m))
    return o.get()


def tassel(at, r=.014, long=.07):
    o = Parts(); o.add(*ball(at, (r, r, r), 16, 10)); at = np.array(at)
    for i in range(14): w = i / 14 * TAU; d = np.array((math.cos(w), 0, math.sin(w))) * r; o.add(*tube([at + d * .5, at + d * 1.0 - (0, long * .5, 0), at + d * 1.15 - (0, long, 0)], [r * .28, r * .3, r * .3], 6))
    return o.get()


def locks(paths, r=.009, m=8, twist=2.5, wave=.006, seed=2, n=46, tip=.35):
    """Strands of hair, each of them wavy and grooved."""
    o = Parts(); rng = np.random.default_rng(seed)
    for p in paths:
        C = curve(p, n); T, A, B = frames(C); w = np.linspace(0, twist * TAU, n) + rng.uniform(0, TAU); k = np.linspace(.25, 1, n)[:, None] * wave; C = C + (np.cos(w)[:, None] * A + np.sin(w)[:, None] * B * .6) * k; R = r * rng.uniform(.85, 1.15) * np.interp(np.linspace(0, 1, n), [0, .12, .75, 1], [.55, 1, .95, tip]); o.add(*tube(C, R, 14, .8, bump=lambda t, a: 1 + .13 * np.cos(a * 5 + t * 9)))
    return o.get()


def snake(R, c, path, r, scales=(16, 120)):
    """A snake that lies on a ball: `path`: (turn around it, height above its middle) in degrees from the tail on; the head comes off it at the end."""
    q = curve([(a, b, 0) for a, b in path], 700); C = []
    for a, b, _ in q: a, b = math.radians(a), math.radians(b); C.append((math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b)))
    t = np.linspace(0, 1, 700); rr = r * np.interp(t, [0, .1, .35, .88, .925, .955, .985, 1], [.12, .4, .9, 1, .74, 1.12, .72, .3]); C = np.array(C) * (R + rr * .72 + .10 * np.clip((t - .9) / .1, 0, 1) ** 1.5)[:, None] + np.array(c); k, l = scales
    def bump(u, w): a, b = w / TAU * k + u * 0, u * l; x = np.abs(((a + b) % 1) - .5) * 2; y = np.abs(((a - b) % 1) - .5) * 2; return 1 + .10 * (1 - np.maximum(x, y) ** 3) * np.clip((.97 - u) * 40, 0, 1)
    return tube(C, rr, 64, .86, bump=bump)
