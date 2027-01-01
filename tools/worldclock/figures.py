"""
What the light above the clock is made of: `python -I tools/worldclock/figures.py <folder>` writes figures.bin, 128 x 128 points for the earth and as many for each of the SIGHTS in src/world/city/worldClock.ts, four bytes each: x, y, z from -1.25 to 1.25 and how bright.
For the earth the fourth is how much light people make there at night. The points are shuffled, so the first few thousand already show the whole thing. Also writes figures-look.png.
"""
import json, math, os, re, site, sys
sys.path.append(site.getusersitepackages()); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from land import land

N = 128 * 128; tau = math.tau; plan = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/world/city/worldClock.ts'), encoding='utf8').read(); out = sys.argv[1]
read = lambda n: json.loads(re.search(rf'\b{n} = (\[.*?\n\]) as const', plan, re.S)[1]); CITIES, SIGHTS = read('CITIES'), read('SIGHTS'); rng = np.random.default_rng(7)


def earth():
    many = N * 6; i = np.arange(many) + .5; y = 1 - 2 * i / many; a = i * math.pi * (1 + 5 ** .5); r = np.sqrt(1 - y * y); lon = (a % tau) / tau * 360 - 180; lat = np.degrees(np.arcsin(y)); m = land(); on = m[np.clip(((90 - lat) * 10).astype(int), 0, 1799), np.clip(((lon + 180) * 10).astype(int), 0, 3599)] > .5
    lat, lon = lat[on], lon[on]; pick = rng.permutation(len(lat)); lat, lon = lat[pick], lon[pick]; ice = (lat < -62) & (rng.random(len(lat)) < .6); lat, lon = lat[~ice], lon[~ice]
    # a third of them right on the coasts: that is what makes the continents easy to tell
    m = np.pad(land(1440, 720) > .5, 1, mode='edge'); y, x = np.nonzero(m[1:-1, 1:-1] & ~(m[:-2, 1:-1] & m[2:, 1:-1] & m[1:-1, :-2] & m[1:-1, 2:])); la, lo = 90 - (y + rng.random(len(y))) / 4, (x + rng.random(len(x))) / 4 - 180; w = np.cos(np.radians(la)) * np.where(la < -62, .3, 1); at = rng.choice(len(y), N // 3, replace=False, p=w / w.sum())
    lat, lon = np.concatenate([la[at], lat[:N - N // 3]]), np.concatenate([lo[at], lon[:N - N // 3]]); assert len(lat) == N, len(lat); mix = rng.permutation(N); lat, lon = lat[mix], lon[mix]
    p = np.stack([np.cos(np.radians(lat)) * np.cos(np.radians(lon)), np.sin(np.radians(lat)), -np.cos(np.radians(lat)) * np.sin(np.radians(lon))], 1)
    # where many people live: the cities of the list, and rough centres of the crowded parts of the world
    crowd = [(c[1], c[2], 2.6, 1.) for c in CITIES] + [(50, 8, 7, .8), (52, -1.5, 3, .8), (45, 10, 5, .6), (40, -78, 7, .8), (37, -88, 9, .5), (32, -97, 5, .5), (35, -119, 3, .8), (26, 80, 7, .8), (19, 74, 3.5, .8), (12, 78, 4, .7), (33, 115, 7, .8), (24, 113, 4, .8), (35.5, 137, 4, 1), (37, 127, 2, 1), (-7, 110, 4, .8), (-23, -46.5, 4, .9), (-34.5, -58.5, 2.5, .9), (19.5, -99, 3, .9), (7, 5, 5, .6), (28.5, 31, 2.5, 1), (-26, 28, 3, .7), (55.7, 38, 4, .8), (40.5, 30, 3, .8), (31, 35, 2, .9), (25, 53, 4, .7), (-37.5, 145, 2, .9), (5, -75, 3, .6), (14, 121, 2, .9), (14, 101, 3, .7), (59, 18, 4, .5), (52, 21, 6, .5)]
    q = lambda la, lo: np.array([math.cos(math.radians(la)) * math.cos(math.radians(lo)), math.sin(math.radians(la)), -math.cos(math.radians(la)) * math.sin(math.radians(lo))]); full = sum(s * np.exp(-(np.degrees(np.arccos(np.clip(p @ q(la, lo), -1, 1))) / w) ** 2) for la, lo, w, s in crowd)
    return np.concatenate([p, np.clip(full * (.35 + .65 * rng.random(N)) + (rng.random(N) < .05) * .45, .04, 1)[:, None]], 1)


class Heap:
    """lines and faces with their size; at the end each gets as many points as it deserves"""
    def __init__(s): s.parts = []
    def put(s, f, size, bright=1.): s.parts.append((f, size, bright))
    def line(s, *pts, w=1., b=1.):
        pts = np.array(pts, float); l = np.linalg.norm(np.diff(pts, axis=0), axis=1); at = np.concatenate([[0], np.cumsum(l)])
        s.put(lambda n: np.stack([np.interp(rng.random(n) * at[-1] if n < 3 else (np.arange(n) + .5) / n * at[-1], at, pts[:, i]) for i in range(3)], 1), at[-1] * w, b)
    def face(s, o, u, v, w=.12, b=.45): o, u, v = (np.array(q, float) for q in (o, u, v)); s.put(lambda n: o + rng.random((n, 1)) * u + rng.random((n, 1)) * v, np.linalg.norm(np.cross(u, v)) * w * 10, b)
    def box(s, x, y, z, dx, dy, dz, w=1., b=1., face=.06):
        """from the middle of its floor"""
        c = [(x + i * dx / 2, z + j * dz / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for k in range(4): (p, q), (r, t) = c[k], c[(k + 1) % 4]; s.line((p, y, q), (r, y, t), w=w, b=b); s.line((p, y + dy, q), (r, y + dy, t), w=w, b=b); s.line((p, y, q), (p, y + dy, q), w=w, b=b); s.face((p, y, q), (r - p, 0, t - q), (0, dy, 0), face)
        s.face((x - dx / 2, y + dy, z - dz / 2), (dx, 0, 0), (0, 0, dz), face)
    def ring(s, x, y, z, r, a0=0., a1=tau, n=64, w=1., b=1.): s.line(*[(x + r * math.cos(a0 + (a1 - a0) * i / n), y, z + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)], w=w, b=b)
    def lathe(s, x, z, prof, ribs=12, w=1., b=1., skin=.05, twist=0., rings=()):
        prof = np.array(prof, float); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]); at = lambda t: (np.interp(t * l[-1], l, prof[:, 0]), np.interp(t * l[-1], l, prof[:, 1]))
        for k in range(ribs): s.line(*[(x + at(t)[0] * math.cos(k / ribs * tau + twist * t), at(t)[1], z + at(t)[0] * math.sin(k / ribs * tau + twist * t)) for t in np.linspace(0, 1, 28)], w=w, b=b)
        def f(n): t = rng.random(n * 4); r, y = at(t); t = np.flatnonzero(rng.random(n * 4) * (prof[:, 0].max() + 1e-6) < r)[:n]; t = np.resize(t, n) if len(t) else np.zeros(n, int); a = rng.random(n) * tau; return np.stack([x + r[t] * np.cos(a), y[t], z + r[t] * np.sin(a)], 1)
        s.put(f, l[-1] * prof[:, 0].mean() * tau * skin * 10, b * .55)
        for i in rings: s.ring(x, prof[i][1], z, prof[i][0], w=w, b=b)
    def arch(s, c, half, up, r, w=1., b=1.):
        """an opening in the plane of `c` + half: the two sides up to `up`, and a round top"""
        c, half = np.array(c, float), np.array(half, float); h = np.linalg.norm(half); s.line(c - half, c - half + (0, up, 0), *[c + (0, up, 0) - half * math.cos(t) + np.array([0, h * r * math.sin(t), 0]) for t in np.linspace(0, math.pi, 14)], c + half + (0, up, 0), c + half, w=w, b=b)
    def cloud(s, high=1.72):
        """all of it `high`, its middle in the middle"""
        size = np.array([p[1] for p in s.parts]); n = np.maximum(1, np.floor(size / size.sum() * N)).astype(int); n[np.argmax(n)] += N - n.sum(); a = np.concatenate([np.concatenate([f(k), np.full((k, 1), b) * rng.uniform(.75, 1, (k, 1))], 1) for (f, _, b), k in zip(s.parts, n)])
        lo, hi = a[:, :3].min(0), a[:, :3].max(0); k = min(high / (hi - lo)[1], 2.45 / max((hi - lo)[0], (hi - lo)[2])); a[:, :3] = (a[:, :3] - (lo + hi) / 2) * k; return a[rng.permutation(N)]


def eiffel(h):
    half = lambda y: 62.5 * math.exp(-y / 88) + (2.2 if y > 116 else 0); arm = lambda y: max(1.2, (62.5 - half(y)) * 0 + 12.5 * math.exp(-y / 120)); ys = np.concatenate([np.linspace(0, 57, 7), np.linspace(57, 116, 7)[1:]])
    for i, j in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        legs = [[(i * (half(y) - u * 2 * arm(y)), y, j * (half(y) - v * 2 * arm(y))) for y in ys] for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))]
        for l in legs: h.line(*l, w=1.5)
        for a, b in zip(legs, legs[1:] + legs[:1]):
            for k in range(len(ys) - 1): h.line(a[k], b[k + 1], w=.8, b=.7); h.line(b[k], a[k + 1], w=.8, b=.7); h.line(a[k], b[k], w=.6, b=.7)
    ys = np.linspace(116, 276, 17); q = lambda y, i: ((half(y) + 1) * (1, 1, -1, -1)[i % 4], y, (half(y) + 1) * (1, -1, -1, 1)[i % 4])
    for i in range(4):
        h.line(*[q(y, i) for y in ys], w=2)
        for a, b in zip(ys, ys[1:]): h.line(q(a, i), q(b, i + 1), w=.9, b=.7); h.line(q(a, i + 1), q(b, i), w=.9, b=.7)
    for y, k, t in ((57, 1.12, 5), (116, 1.2, 4), (276, 2.2, 5)): r = half(y) * k; h.box(0, y - t / 2, 0, 2 * r, t, 2 * r, w=3, face=.012)
    for a in range(4):
        c, s_ = (1, 0, -1, 0)[a], (0, 1, 0, -1)[a]; r = 37
        for up in (0, 5): h.line(*[(x * c - 56 * s_ * (1 - .1 * math.sin(t)), 12 + up + (r - 4) * math.sin(t), x * s_ + 56 * c * (1 - .1 * math.sin(t))) for t in np.linspace(0, math.pi, 26) for x in [r * math.cos(t)]], w=1.6)
    h.lathe(0, 0, [(6, 279), (5, 288), (1.5, 294), (.4, 296), (.4, 324)], 6, w=1.4, rings=(0, 1))


def pyramids(h):
    for x, z, a, y in ((0, 0, 115, 146), (-190, 140, 108, 136), (-330, 262, 54, 65), (-250, 330, 22, 28), (-300, 345, 20, 26)):
        for t in np.linspace(0, .985, 40 if a > 60 else 16): r = a * (1 - t); h.line((x - r, y * t, z - r), (x + r, y * t, z - r), (x + r, y * t, z + r), (x - r, y * t, z + r), (x - r, y * t, z - r), w=.5 if t else 1.4, b=.8)
        for i, j in ((1, 1), (1, -1), (-1, 1), (-1, -1)): h.line((x + i * a, 0, z + j * a), (x, y, z), w=3)
    for x in range(-420, 160, 24): h.line((x, -2, 420), (x + 30, -2, -160), w=.12, b=.3)


def heaven(h):
    for r, y in ((45, 0), (38, 2.4), (31, 4.8)): h.lathe(0, 0, [(r, y), (r, y + 2)], 36, w=.8, rings=(0, 1)); h.ring(0, y + 3.2, 0, r, w=1.4)
    for r, y, up, eave in ((12.5, 7, 9, 18), (9.5, 19.5, 4.5, 14.5), (6.6, 28, 4, 11)):
        h.lathe(0, 0, [(r, y), (r, y + up)], 24, w=1.2, rings=(1,)); top = y + up; h.lathe(0, 0, [(eave, top - .5), (eave - 1.5, top + .5), (r + 1.6, top + 2.6), (r * .72, top + 4.6)] if r > 7 else [(eave, top - .5), (eave - 2, top + .8), (6, top + 3.6), (2.6, top + 6.6), (1.1, top + 8)], 48, w=1., skin=.12, rings=(0,))
        h.ring(0, top - .9, 0, eave, w=2)
    h.lathe(0, 0, [(1, 40), (1.7, 41.2), (1, 42.6), (.2, 44)], 10, w=1.6)


def gate(h):
    for i in range(6):
        x = (-13.75, -8.6, -2.9, 2.9, 8.6, 13.75)[i]
        for z in (-4.6, 4.6): h.lathe(x, z, [(1.12, 0), (1.12, .5), (.9, .8), (.76, 12.6), (1.05, 13.5)], 12, w=.8, rings=(0, 1, 4))
        h.face((x, 0, -4.4), (0, 0, 8.8), (0, 13.4, 0), .05); h.line((x, 0, -4), (x, 0, 4), w=.8)
    h.box(0, 13.5, 0, 31, 2.2, 12, w=1.4, face=.14); h.box(0, 15.7, 0, 32.6, .7, 13.6, w=1.4); h.box(0, 16.4, 0, 21, 2.6, 9, w=1.4, face=.14); h.box(0, 19, 0, 22, .6, 10, w=1.2); h.box(0, 19.6, 0, 8, 1.2, 6)
    for x in np.linspace(-14.5, 14.5, 18): h.line((x, 13.9, 6), (x, 15.4, 6), w=.7); h.line((x, 13.9, -6), (x, 15.4, -6), w=.7)
    for i in range(4):  # the four horses with their heads high, the car, and who drives it
        x = (-2.7, -.9, .9, 2.7)[i]; lean = (i - 1.5) * .25; h.line((x, 22.4, -.6), (x, 22.7, 1.2), (x + lean, 24.2, 2.1), (x + lean, 24.5, 2.4), (x + lean * 1.2, 23.9, 3), w=5)
        h.line((x, 22.2, 1.1), (x, 21.6, 2), (x, 21.2, 1.7), w=2.4); h.line((x + .3, 22.2, 1), (x + .3, 20.8, 1.1), w=2.4); h.line((x, 22.3, -.6), (x, 21.6, -1), (x, 20.8, -.8), w=2.4)
    for x in (-1.5, 1.5): h.put((lambda x: lambda n: np.stack([np.full(n, x), 21.8 + np.cos(q := rng.random(n) * tau), -2.4 + np.sin(q)], 1))(x), 12)
    h.box(0, 21.8, -2.4, 2.2, 1.4, 1.6); h.line((0, 22.4, -2.4), (0, 25.4, -2.3), w=8); h.put(lambda n: rng.normal(size=(n, 3)) * .17 + (0, 25.9, -2.3), 5); h.line((-.2, 24.9, -2.3), (1.2, 24.6, -1.6), w=3); h.line((1.2, 21.8, -1.6), (1.2, 27.8, -1.6), w=2)
    for s in (-1, 1):
        x = s * 22; h.box(x, 0, 2, 9, 9.4, 17, w=1.1, face=.05); h.box(x, 9.4, 2, 10, .7, 18)
        for z in (-5, -1, 3, 7): h.lathe(x - s * 3.6, z + 1, [(.5, 0), (.42, 8.4)], 8, w=.7)
        h.line((x - 5, 10.1, 11), (x, 12.6, 11), (x + 5, 10.1, 11), w=1.4); h.line((x - 5, 10.1, -7), (x, 12.6, -7), (x + 5, 10.1, -7), w=1.4); h.line((x, 12.6, 11), (x, 12.6, -7))


def empire(h):
    def block(dx, dz, y0, y1, step=3.4):
        h.box(0, y0, 0, dx, y1 - y0, dz, w=2, face=.03)
        for n, (a, b) in enumerate(((dx, dz), (dz, dx))):
            for v in np.arange(-a / 2 + step, a / 2 - .5, step):
                for s in (-1, 1): p = (v, y0, s * b / 2) if n == 0 else (s * b / 2, y0, v); h.line(p, (p[0], y1, p[2]), w=.42, b=.7)
    block(118, 57, 0, 22, 6); block(92, 50, 22, 74); block(80, 46, 74, 100); block(66, 41, 100, 260); block(56, 36, 260, 300); block(44, 30, 300, 320); h.box(0, 320, 0, 26, 12, 22, w=2.4, face=.2)
    for a in range(4): c, s_ = math.cos(a * tau / 4 + tau / 8), math.sin(a * tau / 4 + tau / 8); h.line((c * 9, 332, s_ * 9), (c * 6.5, 368, s_ * 6.5), (c * 3, 380, s_ * 3), w=3)
    h.lathe(0, 0, [(6.5, 332), (6, 366), (5, 373), (2, 381)], 12, w=1.2, rings=(1, 2)); h.line((0, 381, 0), (0, 443, 0), w=5); h.ring(0, 400, 0, 1.6, w=3)


def taj(h):
    h.box(0, 0, 0, 95, 5.5, 95, w=1.6, face=.02); o = 28.5; c = 9; pts = [(-o + c, -o), (o - c, -o), (o, -o + c), (o, o - c), (o - c, o), (-o + c, o), (-o, o - c), (-o, -o + c)]
    for (x, z), (u, v) in zip(pts, pts[1:] + pts[:1]):
        h.line((x, 5.5, z), (u, 5.5, v), w=1.4); h.line((x, 26, z), (u, 26, v), w=2); h.line((x, 5.5, z), (x, 28.5, z), w=2); h.face((x, 5.5, z), (u - x, 0, v - z), (0, 20.5, 0), .06); d = np.array([u - x, 0, v - z], float); l = np.linalg.norm(d); d /= l; n = np.array([d[2], 0, -d[0]])
        for t in ((.16, .84) if l > 20 else (.5,)):
            m = np.array([x, 0, z]) + d * l * t
            for y in (7, 16.5): h.arch(m + (0, y, 0), d * 2.5, 4.4, 1.5, w=1.3)
        if l > 20: m = np.array([x, 5.5, z]) + d * l / 2; h.line(*[m + d * i * 9.6 + (0, j, 0) for i, j in ((-1, 0), (-1, 27.5), (1, 27.5), (1, 0))], w=2.2); h.arch(m, d * 6.6, 13, 1.35, w=2.4); h.arch(m, d * 5.4, 12.5, 1.35, w=1)
    onion = lambda r, y: [(r * a, y + r * b) for a, b in ((.93, 0), (1.0, .22), (1.03, .55), (.98, .9), (.82, 1.2), (.55, 1.5), (.28, 1.75), (.1, 1.95), (.03, 2.35))]
    h.lathe(0, 0, [(9.4, 27), (9.4, 34)], 24, w=1., rings=(0, 1)); h.lathe(0, 0, onion(10.2, 34), 32, w=1.2, skin=.2, rings=(0, 1))
    for i, j in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        h.lathe(i * 15, j * 15, [(4, 27), (4, 32.5), (5, 33)], 8, w=1.2, rings=(1, 2)); h.lathe(i * 15, j * 15, onion(4.1, 33), 14, w=1.1, skin=.14, rings=(0,)); h.lathe(i * 45, j * 45, [(2.9, 0), (2.1, 38)], 10, w=1., skin=.07, rings=(0, 1))
        for y in (13, 25.5, 38): h.ring(i * 45, y, j * 45, 3.3, w=2)
        h.lathe(i * 45, j * 45, onion(2.1, 41), 10, w=1.2, skin=.14); h.lathe(i * 45, j * 45, [(1.7, 38), (1.7, 41)], 8)


def bigben(h):
    a = 12; h.box(0, 0, 0, a, 52, a, w=2.2, face=.04)
    for s in (-1, 1):
        for v in np.linspace(-a / 2, a / 2, 9)[1:-1]: h.line((v, 2, s * a / 2), (v, 52, s * a / 2), w=.9, b=.75); h.line((s * a / 2, 2, v), (s * a / 2, 52, v), w=.9, b=.75)
    for y in (9, 18, 27, 36, 45): h.box(0, y, 0, a + .5, .5, a + .5, w=1.1, face=0.001)
    h.box(0, 52, 0, a + 1.8, 11.5, a + 1.8, w=2.6, face=.06); r = 3.55
    for k in range(4):
        c, s_ = (1, 0, -1, 0)[k], (0, 1, 0, -1)[k]; at = lambda u, y: (u * c - 6.95 * s_, y, u * s_ + 6.95 * c)
        for q, w in ((r, 4), (r * .92, 1.4), (r * .66, 1)): h.line(*[at(q * math.cos(t), 57.7 + q * math.sin(t)) for t in np.linspace(0, tau, 60)], w=w)
        for i in range(12): t = i / 12 * tau; h.line(at(r * .68 * math.cos(t), 57.7 + r * .68 * math.sin(t)), at(r * .9 * math.cos(t), 57.7 + r * .9 * math.sin(t)), w=2.4)
        h.line(at(0, 57.7), at(2.1, 58.9), w=6); h.line(at(0, 57.7), at(0, 60.9), w=5)  # ten past... two o'clock, as on every advertisement
        for i in range(7): h.arch(at(-5.6 + i * 1.86, 64), np.array((c, 0, s_)) * .7, 3, 1.2, w=1.3)
    h.box(0, 63.5, 0, a + .6, 5.4, a + .6, w=1.6)
    q = lambda y, r: [(r, y, r), (r, y, -r), (-r, y, -r), (-r, y, r), (r, y, r)]
    for y0, r0, y1, r1 in ((69, 6.6, 78, 3.3), (82, 3.5, 93, .4)):
        for t in np.linspace(0, 1, 12): h.line(*q(y0 + (y1 - y0) * t, r0 + (r1 - r0) * t), w=.9 if 0 < t < 1 else 2.2)
        for i in range(4): h.line(q(y0, r0)[i], q(y1, r1)[i], w=2.6)
    h.box(0, 78, 0, 6.6, 4, 6.6, w=1.6)
    for i in range(4):
        x, _, z = q(0, 6.9)[i]; h.line((x, 63, z), (x, 72.5, z), w=2.4)
    h.line((0, 93, 0), (0, 97, 0), w=4)


def colosseum(h):
    A, Bz = 94, 78; at = lambda t, k, y: (A * k * math.cos(t), y, Bz * k * math.sin(t)); rows = ((0, 10.5, 1.0), (12, 11, .985), (24, 11, .97)); n = 80
    whole = lambda t: math.sin(t - .5) > -.25  # one side of the outer wall has fallen down
    for y, up, k in rows:
        for i in range(n):
            t = (i + .5) / n * tau
            if not whole(t) and y > 0: continue
            d = np.array(at(t + .01, k, 0)) - np.array(at(t - .01, k, 0)); d /= np.linalg.norm(d); h.arch(np.array(at(t, k, y)), d * 2.2, 5.6, 1., w=1.2); p, q = at(t + tau / n / 2, k, y), at(t + tau / n / 2, k, y + up); h.line(p, q, w=.9, b=.8)
    run = [t for t in np.linspace(-.5, tau - .5, 400) if whole(t)]
    for y, k in ((11, 1.01), (23.4, 1.), (35.6, .985), (48.5, .98), (47, .98)): r = [t for t in np.linspace(.25, .25 + tau, 400) if whole(t) or y < 12]; r = sorted(r); [h.line(at(a, k, y), at(b, k, y), w=1.6) for a, b in zip(r, r[1:]) if b - a < .05]
    for i in range(n * 1):
        t = (i + .5) / n * tau
        if whole(t): h.line(at(t, .98, 36), at(t, .98, 48.5), w=.9, b=.7); h.line(at(t - .012, .98, 41), at(t + .012, .98, 41), at(t + .012, .98, 44), at(t - .012, .98, 44), at(t - .012, .98, 41), w=.7)
    for k, y in ((.86, 32), (.86, 24), (.78, 26), (.7, 20), (.62, 15), (.54, 10), (.46, 5), (.45, 0)): h.line(*[at(t, k, y) for t in np.linspace(0, tau, 160)], w=1.3, b=.8)
    for i in range(60): t = i / 60 * tau; h.line(at(t, .86, 32), at(t, .46, 5), w=.45, b=.6)


def pagoda(h):
    for i in range(5):
        y = 6 + i * 6.2; a = 9 - i * .9; e = a + 5.2 - i * .35; h.box(0, y, 0, a, 4, a, w=1.8, face=.1); h.box(0, y + .1, 0, a + 2.2, 1, a + 2.2, w=1.1, face=.02); c = [(1, 1), (1, -1), (-1, -1), (-1, 1)]
        for (p, q), (r, s) in zip(c, c[1:] + c[:1]):
            edge = [((p + (r - p) * t) * e / 2, y + 4.1 + .9 * abs(2 * t - 1) ** 2.4, (q + (s - q) * t) * e / 2) for t in np.linspace(0, 1, 15)]; h.line(*edge, w=3.4); inn = [((p + (r - p) * t) * a * .42, y + 6.3, (q + (s - q) * t) * a * .42) for t in np.linspace(0, 1, 15)]
            for u, v in zip(edge, inn): h.line(u, tuple((np.array(u) + v) / 2 - (0, .45, 0)), v, w=.9, b=.8)
            for k in (.5,): h.line(*[tuple(np.array(u) * (1 - k) + np.array(v) * k - (0, .45, 0)) for u, v in zip(edge, inn)], w=1, b=.8)
            h.arch((np.array([(p + r) / 2, 0, (q + s) / 2]) * a / 2) + (0, y, 0), np.array([r - p, 0, s - q]) * .5 * 1.3, 2.4, .6, w=1.2)
    y = 6 + 4 * 6.2 + 6.3; h.line((0, y, 0), (0, y + 15, 0), w=5)
    for i in range(9): h.ring(0, y + 2.4 + i * 1.05, 0, 1.35 - i * .06, w=2.4)
    h.lathe(0, 0, [(.2, y + 12), (.7, y + 13), (.1, y + 14.4)], 8); h.box(0, 0, 0, 21, 6, 21, w=1.6, face=.05)
    for v in np.linspace(-10.5, 10.5, 9):
        for s in (-1, 1): h.line((v, 0, s * 10.5), (v, 6, s * 10.5), w=1); h.line((s * 10.5, 0, v), (s * 10.5, 6, v), w=1)


def basil(h):
    onion = lambda r, y: [(r * a, y + r * b) for a, b in ((.72, 0), (1.0, .38), (1.08, .8), (.98, 1.25), (.7, 1.75), (.36, 2.15), (.12, 2.5), (.04, 3.1))]; rng_ = np.random.default_rng(3)
    def tower(x, z, r, y, big, twist, ribs): h.lathe(x, z, [(r * 1.15, 0), (r * 1.1, y * .5), (r, y * .55), (r, y)], 8, w=1.2, skin=.05, rings=(0, 1, 3)); [h.arch((x + r * 1.03 * math.cos(k / 8 * tau), y * .62, z + r * 1.03 * math.sin(k / 8 * tau)), (-math.sin(k / 8 * tau) * r * .28, 0, math.cos(k / 8 * tau) * r * .28), y * .16, 1.2, w=1.2) for k in range(8)]; h.lathe(x, z, onion(big, y), ribs, w=1.5, skin=.14, twist=twist, rings=(0,)); h.line((x, y + 3.1 * big, z), (x, y + 3.9 * big, z), w=2)
    for k in range(4): a = k * tau / 4; tower(14 * math.cos(a), 14 * math.sin(a), 3.6, 27 + (k == 3) * 1, 4.6, (2.2, -2.6, 0, 3.1)[k], (16, 14, 20, 18)[k]); a += tau / 8; tower(11.6 * math.cos(a), 11.6 * math.sin(a), 2.7, 19 + k % 2 * 1.5, 3.3, (0, 2.8, -2.2, 0)[k], (16, 12, 14, 18)[k])
    h.lathe(0, 0, [(6.5, 0), (6, 26), (5.4, 27), (5.4, 33)], 8, w=1.6, skin=.05, rings=(1, 2, 3)); h.lathe(0, 0, [(5.6, 33), (1.5, 50), (1.5, 52.5)], 8, w=2.4, skin=.12, rings=(0, 1, 2)); h.lathe(0, 0, onion(2, 52.5), 12, w=1.5, skin=.14); h.line((0, 58.6, 0), (0, 62, 0), w=3)
    for y in (0, 6.4): h.lathe(0, 0, [(21, y), (21, y + .7)], 8, w=2, rings=(0, 1))
    for k in range(32): a = k / 32 * tau; h.arch((21 * math.cos(a), 0, 21 * math.sin(a)), (-math.sin(a) * 1.6, 0, math.cos(a) * 1.6), 3.4, 1., w=1.2)


def harbour(h):
    n = 28; half = 251.5; low = lambda x: 116 * (1 - (x / half) ** 2); high = lambda x: 134 * (1 - (x / half) ** 2) ** 1. * .84 + 18 * (abs(x) / half) ** 2 + 21.5 * (1 - (x / half) ** 2) + 39 * (abs(x) / half) ** 4; xs = np.linspace(-half, half, n + 1)
    for z in (-15, 15):
        h.line(*[(x, low(x) + 8, z) for x in xs], w=3); h.line(*[(x, high(x) + 8, z) for x in xs], w=3)
        for i, x in enumerate(xs):
            h.line((x, low(x) + 8, z), (x, high(x) + 8, z), w=1.2)
            if i < n: y = xs[i + 1]; h.line((x, high(x) + 8, z), (y, low(y) + 8, z), w=1) if x < 0 else h.line((x, low(x) + 8, z), (y, high(y) + 8, z), w=1)
            if low(x) + 8 > 56: h.line((x, 56, z), (x, low(x) + 8, z), w=.9, b=.7)
        h.line((-400, 52, z * 1.6), (400, 52, z * 1.6), w=2.4); h.line((-400, 57, z * 1.6), (400, 57, z * 1.6), w=1.6)
    for x in xs[1:-1]: h.line((x, high(x) + 8, -15), (x, high(x) + 8, 15), w=.9); h.line((x, 52, -24), (x, 52, 24), w=.5, b=.6)
    for s in (-1, 1):
        for z in (-26, 26): h.box(s * 272, 0, z, 22, 89, 15, w=3, face=.016); h.box(s * 272, 78, z, 24, 4, 17, w=1.6, face=.01)
        for x in (300, 335, 370, 400): h.box(s * x, 0, 0, 5, 52, 34, w=1.6, face=.008)
    for k in range(9): h.line(*[(x, 2.2 * math.sin(x * .05 + k * 1.7), -90 + k * 22) for x in np.linspace(-400, 400, 60)], w=.45, b=.35)


def parthenon(h):
    L, B = 69.5, 30.9
    for i, y in enumerate((0, .55, 1.1)): h.box(0, y, 0, L + 1.6 - i * .8, .55, B + 1.6 - i * .8, w=1.2, face=.02)
    cols = [(-L / 2 + 1 + i * (L - 2) / 16, s * (B / 2 - 1)) for i in range(17) for s in (-1, 1)] + [(s * (L / 2 - 1), -B / 2 + 1 + i * (B - 2) / 7) for i in range(1, 7) for s in (-1, 1)] + [(s * (L / 2 - 6), -B / 2 + 5.5 + i * (B - 11) / 5) for i in range(6) for s in (-1, 1)]
    for x, z in cols: h.lathe(x, z, [(.95, 1.65), (.75, 11.2), (1.15, 11.8), (1.15, 12.1)], 10, w=.62, skin=.05, rings=(0, 1, 3))
    h.box(0, 12.1, 0, L, 1.35, B, w=1.8, face=.03); h.box(0, 13.45, 0, L, 1.35, B, w=1.8, face=.03); h.box(0, 14.8, 0, L + 1.4, .5, B + 1.4, w=1.8, face=.02)
    for i in range(33): x = -L / 2 + i * L / 32; [h.line((x, 13.5, s * B / 2), (x, 14.7, s * B / 2), w=1) for s in (-1, 1)]
    for i in range(15): z = -B / 2 + i * B / 14; [h.line((s * L / 2, 13.5, z), (s * L / 2, 14.7, z), w=1) for s in (-1, 1)]
    for s in (-1, 1):
        x = s * (L / 2 + .6); h.line((x, 15.3, -B / 2 - .7), (x, 19.4, 0), (x, 15.3, B / 2 + .7), w=3.4); h.line((x - s, 15.4, -B / 2), (x - s, 18.9, 0), (x - s, 15.4, B / 2), w=1.6)
        for z in np.linspace(-9, 9, 11): y = 15.4 + (1 - abs(z) / 15) * 2.4; h.line((x - s * .5, 15.4, z), (x - s * .5, y, z + .3), w=2.4)
        for t in np.linspace(.06, .3, 5): h.line((s * (L / 2 - t * 20), 15.3, -B / 2), (s * (L / 2 - t * 20), 19.2, 0), (s * (L / 2 - t * 20), 15.3, B / 2), w=.7, b=.7)
    h.box(0, 1.65, 0, 46, 9.5, 19, w=.8, b=.6, face=.02)


def sugarloaf(h):
    hills = ((0, 0, 150, 396, 2.6, 1.15), (-560, 60, 190, 220, 2.2, 1.7), (-250, 130, 120, 60, 2, 1.4), (-790, -20, 150, 90, 2, 1.3), (170, 90, 70, 40, 2, 1.))
    for y in np.arange(4, 392, 13):  # lines of height, as a map draws them
        for a, b, r, top, p, k in hills:
            if y < top: q = r * (1 - y / top) ** (1 / p); wob = lambda t: 1 + .05 * math.sin(5 * t + y * .02) + .03 * math.sin(11 * t - y * .05); h.line(*[(a + q * k * wob(t) * math.cos(t), y, b + q * wob(t) * math.sin(t)) for t in np.linspace(0, tau, 70)], w=.55, b=.9)
    for a, b, r, top, p, k in hills[:2]:
        for i in range(22): t = i / 22 * tau; h.line(*[(a + r * k * (1 - f) ** (1 / p) * math.cos(t + .1 * math.sin(f * 9 + i)), top * f, b + r * (1 - f) ** (1 / p) * math.sin(t + .1 * math.sin(f * 9 + i))) for f in np.linspace(0, .995, 24)], w=.4, b=.6)
    for z in (-6, 6): h.line(*[(-560 + 560 * t, 226 + 178 * t - 62 * t * (1 - t) * 4 * .5, 60 - 60 * t + z) for t in np.linspace(0, 1, 40)], w=1.6); h.line(*[(-1080 + 520 * t, 20 + 206 * t - 40 * t * (1 - t) * 2, 160 - 100 * t + z) for t in np.linspace(0, 1, 40)], w=1.4)
    t = .56; h.box(-560 + 560 * t, 226 + 178 * t - 31 * 4 * t * (1 - t) - 30, 60 - 60 * t, 34, 22, 20, w=6, face=.08); h.box(0, 394, 0, 60, 12, 30, w=2.6, face=.02); h.box(-560, 220, 60, 80, 10, 40, w=2, face=.02)
    for k in range(9): h.line(*[(x, 3 * math.sin(x * .02 + k), 190 + k * 26 - 90 * math.cos(x * .004)) for x in np.linspace(-1000, 340, 70)], w=.3, b=.35)


SHAPES = dict(zip([s[1] for s in SIGHTS], (eiffel, pyramids, heaven, gate, empire, taj, bigben, colosseum, pagoda, basil, harbour, parthenon, sugarloaf))); clouds = [earth()]
for name, f in SHAPES.items(): h = Heap(); f(h); clouds.append(h.cloud(1.9)); print(name, len(h.parts), 'parts', clouds[-1][:, :3].min(0).round(2), clouds[-1][:, :3].max(0).round(2))
a = np.stack(clouds); assert np.abs(a[..., :3]).max() < 1.25; b = np.zeros(a.shape, np.uint8); b[..., :3] = np.round((a[..., :3] / 2.5 + .5) * 255); b[..., 3] = np.round(np.clip(a[..., 3], 0, 1) * 255); open(f'{out}/figures.bin', 'wb').write(b.tobytes()); print(b.shape, b.nbytes // 1024, 'kB')

from PIL import Image
S = 480; cols = 5; sheet = np.zeros((S * 3, S * cols), np.float32)
for i, c in enumerate(clouds):
    t = .5 if i else 1.2; x = c[:, 0] * math.cos(t) - c[:, 2] * math.sin(t); z = c[:, 0] * math.sin(t) + c[:, 2] * math.cos(t); y = c[:, 1] * .97 - z * .22; keep = z > -.2 if i == 0 else np.ones(N, bool); u = ((x[keep] / 2.6 + .5) * S).astype(int); v = ((.5 - y[keep] / 2.6) * S).astype(int); np.add.at(sheet, (v + i // cols * S, u + i % cols * S), c[keep, 3] * .5 + .3)
Image.fromarray((np.clip(sheet, 0, 1) ** .7 * 255).astype(np.uint8)).save(f'{out}/figures-look.png')
