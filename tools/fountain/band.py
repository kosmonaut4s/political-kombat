"""
The band of enamel around the raised basin, 38 m long and 1.2 m high: `python -I tools/fountain/band.py <folder>`. A picture of our own in the manner of the real one, which is by
Walter Womacka: trees, birds, fish, flowers and a sun in fired colours, two rows of 48 plates. Needs Pillow, numpy and scipy. Writes band.png and band-fine.png (slopes in red and
green, how much it shines in blue), each as four rows with the quarters of the ring, and strip.jpg to look at.
"""
import math, os, site, sys
sys.path.append(site.getusersitepackages())
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates, zoom

out = sys.argv[1]; os.makedirs(out, exist_ok=True); W, H, M = 16320, 500, 16320 / 38.013; rng = np.random.default_rng(1969); tau = math.tau
hexed = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32) ** 2.2
C = {k: hexed(v) for k, v in dict(white='e9e6da', cream='e3d8b4', sky='6fb0c9', blue='1f63b0', deep='143a86', night='0d1b3a', teal='17858f', mint='6fc0a8', green='2f7a45', olive='78812f', yellow='e2b21c', gold='c98a12', orange='d9641a', red='b81f1b', wine='6d1420', brown='4a2a1c', black='14141a', pink='d98a94', violet='54377f', grey='8a8d90').items()}


def noise(cell, seed, ratio=1.):
    """Soft clouds between 0 and 1 that close around the ring; `cell` in pixels, `ratio` stretches them upwards."""
    r = np.random.default_rng(seed); nx, ny = max(4, round(W / cell)), max(3, int(H / (cell * ratio)) + 3); g = r.random((ny, nx)).astype(np.float32); g = np.concatenate([g[:, -2:], g, g[:, :3]], 1)
    x = 2 + np.arange(W) * nx / W; y = np.arange(H) / (cell * ratio) + .5; return map_coordinates(g, np.meshgrid(y, x, indexing='ij'), order=3, mode='nearest').astype(np.float32)


def clouds(cell, seed, octaves=4, ratio=1.):
    a = sum(noise(max(3, cell / 2 ** i), seed + i, ratio) * .5 ** i for i in range(octaves)); return (a - a.mean()) / a.std()


step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mix = lambda a, b, t: a + (b - a) * (t[..., None] if np.ndim(t) else t)
# where the ground of the picture has which colours, along the ring in twentieths
ZONES = [('blue', 'sky', 'deep'), ('sky', 'white', 'blue'), ('teal', 'mint', 'white'), ('deep', 'teal', 'sky'), ('mint', 'cream', 'teal'), ('yellow', 'gold', 'cream'), ('white', 'pink', 'grey'), ('red', 'orange', 'wine'), ('red', 'wine', 'orange'), ('night', 'deep', 'violet'), ('deep', 'night', 'teal'), ('cream', 'white', 'sky'), ('white', 'sky', 'mint'), ('yellow', 'orange', 'gold'), ('gold', 'yellow', 'olive'), ('olive', 'green', 'yellow'), ('green', 'teal', 'mint'), ('violet', 'wine', 'blue'), ('wine', 'red', 'violet'), ('orange', 'cream', 'sky')]
u = (np.arange(W)[None] / W * len(ZONES) + .5 * clouds(330, 1) * .8) % len(ZONES); i0 = np.floor(u).astype(int) % len(ZONES); t = step(.32, .68, u - np.floor(u)); Z = np.array([[C[c] for c in z] for z in ZONES], np.float32); a, b = clouds(150, 11), clouds(70, 21)
pal = lambda k: mix(Z[i0, k], Z[(i0 + 1) % len(ZONES), k], t)
P = mix(pal(0), pal(1), step(-.1, .9, a)); P = mix(P, pal(2), step(.35, 1.2, b) * .85); runs = clouds(26, 31, 3, 7.); P *= (1 + .16 * clouds(12, 41, 3))[..., None]; P = mix(P, C['white'], step(1.1, 2.4, runs + .5 * a) * .55); P = np.clip(P, 0.004, 1); D = (.25 * clouds(40, 51, 3)).astype(np.float32); print('ground', flush=True)


def poly(pts, fill, tip=None, line=None, lw=2.2, lift=1., alpha=.96, halo=None):
    """A field of colour with a raised line around it. Points in metres, y upwards from the lower edge; from the first point to the middle of the row it turns from `fill` to `tip`."""
    global P, D
    fill, tip, line, halo = [C[c] if isinstance(c, str) else c for c in (fill, tip, line, halo)]; q = np.array(pts, float) * M; q[:, 1] = H - q[:, 1]; pad = 6; x0, y0 = np.floor(q.min(0)).astype(int) - pad; x1, y1 = np.ceil(q.max(0)).astype(int) + pad; w, h = x1 - x0, y1 - y0; k = 3
    if w < 3 or h < 3 or y1 < 0 or y0 > H: return
    im = Image.new('L', (w * k, h * k)); d = ImageDraw.Draw(im); g = [tuple(p) for p in (q - (x0, y0)) * k]; d.polygon(g, fill=255); m = np.asarray(im.resize((w, h), Image.BOX), np.float32) / 255
    s0, s1 = max(0, -y0), h - max(0, y1 - H); xs = np.arange(x0, x1) % W; ys = slice(y0 + s0, y0 + s1); at = np.ix_(np.arange(y0 + s0, y0 + s1), xs); m = m[s0:s1]; col = np.broadcast_to(fill, (*m.shape, 3))
    if tip is not None: ax = q[len(q) // 2] - q[0]; l = max(1e-6, float(ax @ ax)); X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0 + s0, y0 + s1)); f = np.clip(((X - q[0, 0]) * ax[0] + (Y - q[0, 1]) * ax[1]) / l, 0, 1); col = mix(np.broadcast_to(fill, (*m.shape, 3)), tip, f.astype(np.float32))
    grain = .86 + .14 * np.clip(b[at] * .7 + 1, 0, 2); base = P[at]
    if halo is not None: e = np.clip(gaussian_filter(m, 3.2) * 2.6, 0, 1) - m; base = mix(base, halo, np.clip(e, 0, 1) * .8)
    new = mix(base, col * grain[..., None], m * alpha); H_ = D[at] * (1 - m * .7) + lift * gaussian_filter(m, 2.2) * m
    if line is not None:
        im = Image.new('L', (w * k, h * k)); ImageDraw.Draw(im).line(g + g[:2], fill=255, width=max(1, round(lw * k)), joint='curve'); e = np.asarray(im.resize((w, h), Image.BOX), np.float32)[s0:s1] / 255; new = mix(new, line, e * .92); H_ = H_ + .9 * gaussian_filter(e, .8)
    P[at] = new; D[at] = H_


def stroke(pts, w, fill, **k):
    """A line that gets thinner: `w` in metres at its beginning and its end."""
    p = np.array(pts, float); d = np.gradient(p, axis=0); d /= np.maximum(1e-9, np.linalg.norm(d, axis=1))[:, None]; n = np.stack([-d[:, 1], d[:, 0]], -1); r = np.linspace(w[0], w[1], len(p))[:, None] / 2; poly(np.concatenate([p + n * r, (p - n * r)[::-1]]), fill, **k)


bow = lambda x, y, a, l, bend=0., n=9: [(x + l * t * math.cos(a) - bend * l * 4 * t * (1 - t) * math.sin(a), y + l * t * math.sin(a) + bend * l * 4 * t * (1 - t) * math.cos(a)) for t in np.linspace(0, 1, n)]
pick = lambda *c: C[c[rng.integers(len(c))]]


def leaf(x, y, a, l, w, fill, tip, line=None, vein=None, full=.42, **k):
    t = np.linspace(0, 1, 9); r = w / 2 * np.sin(np.pi * t ** (math.log(.5) / math.log(full))) ** .85; bend = rng.normal(0, .06); c, s = math.cos(a), math.sin(a); f = lambda t, o: (x + l * t * c - (o + bend * l * 4 * t * (1 - t)) * s, y + l * t * s + (o + bend * l * 4 * t * (1 - t)) * c)
    poly([f(p, q) for p, q in zip(t, r)] + [f(p, -q) for p, q in zip(t[::-1][1:-1], r[::-1][1:-1])], fill, tip, line, **k)
    if vein is not None: stroke([f(p, 0) for p in np.linspace(.05, .85, 5)], (.007, .002), vein, lift=.6)


def twig(x, y, a, l, n, size, fills, tip, line=None, stem='brown', bend=.12, vein=None, halo=None):
    way = bow(x, y, a, l, bend, 24); stroke(way, (.022, .006), C[stem], lift=.9, halo=halo)
    for i in range(n):
        k = 2 + int((i + 1) / (n + 1) * 21); px, py = way[k]; qx, qy = way[k - 1]; d = math.atan2(py - qy, px - qx); s = 1 if i % 2 else -1; g = size * (1.15 - .5 * i / n) * rng.uniform(.85, 1.15); leaf(px, py, d + s * rng.uniform(.55, .95), g, g * .36, pick(*fills), C[tip], line, vein, halo=halo)
    leaf(*way[-1], d, size * .7, size * .24, pick(*fills), C[tip], line, vein)


def disc(x, y, r, rings, line='black', wob=.05):
    n = 26; ph = rng.random(3) * tau; e = lambda q: [(x + q * (1 + wob * math.sin(2 * a + ph[0]) + wob * .6 * math.sin(3 * a + ph[1])) * math.cos(a), y + q * (1 + wob * math.sin(2 * a + ph[0]) + wob * .6 * math.sin(3 * a + ph[1])) * math.sin(a)) for a in np.arange(n) / n * tau]
    for i, c in enumerate(rings): poly(e(r * (1 - i / len(rings) * .82)), C[c], line=C[line] if i == 0 and line else None, lw=2, lift=.5)


def blossom(x, y, r, n, fill, tip, heart, line=None, turn=0., fat=.62, layers=1, halo=None):
    for k in range(layers):
        for i in range(n): a = i / n * tau + turn + k * math.pi / n; q = r * (1 - .3 * k); leaf(x + r * .1 * math.cos(a), y + r * .1 * math.sin(a), a, q * rng.uniform(.9, 1.06), q * fat, C[fill], C[tip], line, full=.62, halo=halo if k == 0 else None)
    disc(x, y, r * .2, heart, None)
    for i in range(9): a = rng.random() * tau; q = r * rng.uniform(.2, .36); disc(x + q * math.cos(a), y + q * math.sin(a), r * .035, (heart[0],), None)


def poppy(x, y, r, line='wine'):
    for i, a in enumerate(rng.random() * tau + np.arange(5) * tau / 5):
        n = 14; cx, cy = x + r * .42 * math.cos(a), y + r * .42 * math.sin(a); ph = rng.random() * tau; e = [(cx + r * .62 * (1 + .1 * math.sin(4 * t + ph)) * math.cos(t), cy + r * .56 * (1 + .1 * math.sin(3 * t + ph)) * math.sin(t)) for t in a + math.pi + np.arange(n) / n * tau]; poly(e, C['wine'], pick('red', 'red', 'orange'), C[line], lw=2.4, lift=1.)
    disc(x, y, r * .2, ('black', 'night', 'olive'), None)
    for i in range(16): a = i / 16 * tau; stroke(bow(x, y, a, r * .34, 0, 3), (.006, .004), C['black'], lift=.8); disc(x + r * .35 * math.cos(a), y + r * .35 * math.sin(a), .009, ('gold',), None)


def tree(x, h, bark, leaves, tip, line=None, size=.17, spread=.62, many=4, fruit=None, halo=None, lean=0.):
    """Grows from the lower edge; at the ends of its boughs leaves, or fruit like discs of glass."""
    ends = []
    def bough(px, py, a, l, w, deep):
        way = bow(px, py, a, l, rng.normal(0, .07), 10); stroke(way, (w, w * .62), C[bark], line=C[line] if line else None, lw=1.6, lift=1.1, halo=halo); ex, ey = way[-1]
        if deep == 0: ends.append((ex, ey, a)); return
        for i in range(2 if deep < many - 1 else 3): bough(ex, ey, a + (i - (.5 if deep < many - 1 else 1)) * spread * rng.uniform(.8, 1.2) + (math.pi / 2 - a) * .12, l * rng.uniform(.68, .84), w * .62, deep - 1)
        if deep < many: ends.append((*way[6], a + rng.choice((-1, 1)) * .8))
    bough(x, -.02, math.pi / 2 + lean, h * .36, h * .075, many - 1); rng.shuffle(ends)
    for ex, ey, a in ends:
        if fruit: disc(ex + rng.normal(0, .02), ey + rng.normal(0, .02), size * rng.uniform(.32, .6), [fruit[(int(rng.integers(3)) + i) % len(fruit)] for i in range(4)])
        for k in range(1 if fruit else 5): leaf(ex, ey, a + (k - 2) * .55 + rng.normal(0, .15), size * rng.uniform(.75, 1.1), size * .34, pick(*leaves), C[tip], C[line] if line else None, halo=halo)


def bird(x, y, s, d, body, wing, tip, line='night', lift=.3):
    """Flies to the side `d`, its wings up."""
    f = lambda q: [(x + d * a * s, y + b * s) for a, b in q]; h = C['white'] if body != 'white' else None
    for k in range(7): a = 1.95 + k * .13 + lift; q = 1.05 - .07 * k; leaf(x - d * .02 * s - d * .07 * k * s, y + .06 * s, a if d > 0 else math.pi - a, .82 * q * s, .15 * s, C[wing], C[tip], C[line], full=.6)
    for k in range(5): a = math.pi + (k - 2) * .15; leaf(x - d * .34 * s, y - .02 * s, a if d > 0 else math.pi - a, .42 * s, .09 * s, C[wing], C[tip], C[line], full=.7)
    poly(f([(-.42, .0), (-.2, .1), (.1, .13), (.28, .2), (.36, .24), (.45, .23), (.5, .17), (.6, .14), (.5, .11), (.44, .02), (.26, -.12), (.0, -.16), (-.25, -.1)]), C[body], C[tip], C[line], lw=2.4, halo=h); disc(x + d * .45 * s, y + .18 * s, .016 * s * 2, ('black',), None)
    for k in range(8): a = 1.2 + k * .16 + lift; q = .92 - .06 * k; leaf(x + d * .12 * s - d * .06 * k * s, y + .06 * s, a if d > 0 else math.pi - a, .74 * q * s, .15 * s, C[tip], C[wing], C[line], full=.62)


def fish(x, y, s, d, c1, c2, line='night'):
    t = np.linspace(0, 1, 13); r = .2 * np.sin(np.pi * t ** .8) ** .8; f = lambda a, b: (x + d * (a - .5) * s, y + b * s)
    for k in range(4): leaf(*f(.04, 0), (math.pi + (k - 1.5) * .42) if d > 0 else (-(k - 1.5) * .42), .3 * s, .1 * s, C[c2], C[c1], C[line], full=.7)
    for k in range(4): leaf(*f(.4 + .1 * k, .15), (2.2 if d > 0 else .94), .16 * s, .07 * s, C[c2], C[c1], C[line])
    poly([f(a, b) for a, b in zip(t, r)] + [f(a, -b) for a, b in zip(t[::-1], r[::-1])], C[c1], C[c2], C[line], lw=2.6, halo=C['white'])
    for i in range(6):
        for j in range(-2, 3): a = .16 + i * .09 + (.045 if j % 2 else 0); g = .2 * math.sin(math.pi * a ** .8) ** .8; b = j * .075; (abs(b) < g * .72) and poly([(f(a, b)[0] + d * .042 * s * math.cos(q), f(a, b)[1] + .036 * s * math.sin(q)) for q in np.linspace(-1.5, 1.5, 7)], C[c2] * .9, C['white'], C[line], lw=1.2, lift=.6)
    disc(*f(.86, .045), .032 * s, ('white', 'black'), None)


def sun(x, y, r):
    for k in range(2):
        for i in range(18): a = (i + k * .5) / 18 * tau; leaf(x + r * .95 * math.cos(a), y + r * .95 * math.sin(a), a, r * (.95 if k else .65), r * .2, C['orange' if k else 'red'], C['yellow'], C['wine'] if k else None, full=.3)
    disc(x, y, r, ('red', 'orange', 'yellow', 'gold', 'white'), 'wine', .02)
    for i in range(24): a = i / 24 * tau; disc(x + r * .82 * math.cos(a), y + r * .82 * math.sin(a), r * .05, ('white',), None)


def butterfly(x, y, s, a, c1, c2):
    for d in (-1, 1): leaf(x, y, a + d * .75, .62 * s, .4 * s, C[c1], C[c2], C['night'], full=.66, halo=C['white']); leaf(x, y, a + d * 1.95, .42 * s, .3 * s, C[c2], C[c1], C['night'], full=.62); disc(x + .4 * s * math.cos(a + d * .75), y + .4 * s * math.sin(a + d * .75), .07 * s, ('night', 'white'), None)
    stroke(bow(x - .16 * s * math.cos(a), y - .16 * s * math.sin(a), a, .5 * s, 0, 5), (.05 * s, .02 * s), C['black'])


def waves(x0, x1, y0, y1, n, cols):
    for i in range(n): y = y0 + (y1 - y0) * (i + .5) / n; ph, l = rng.random() * tau, rng.uniform(.22, .5); a = rng.uniform(x0, x0 + .5), rng.uniform(x1 - .5, x1); xs = np.arange(*a, .025); env = np.sin(np.clip((xs - a[0]) / (a[1] - a[0]), 0, 1) * math.pi) ** .5; stroke([(x, y + .035 * math.sin(x / l * tau + ph) + .02 * math.sin(x / l * 5 + ph)) for x in xs], (.028 * rng.uniform(.6, 1.5), .008), C[cols[i % len(cols)]], lift=.8, alpha=.85)


L = 38.013; at = lambda k: (k + .5) / 20 * L
# plants, beasts and stars in the order of the zones
waves(-1.6, 2.6, .06, 1.1, 16, ('white', 'sky', 'deep', 'teal')); fish(.35, .78, .62, 1, 'orange', 'yellow'); fish(1.75, .34, .5, 1, 'red', 'pink'); fish(-.75, .4, .46, -1, 'yellow', 'white')
for x in (-1.25, 1.1, 2.5): tree(x, rng.uniform(.6, .85), 'white', ('white', 'pink'), 'white', 'blue', .06, .8, 5)
bird(3.6, .72, .62, 1, 'white', 'white', 'sky'); twig(3.98, .84, -.2, .3, 6, .1, ('green', 'olive'), 'mint', None, 'olive'); bird(5.25, .42, .46, 1, 'white', 'sky', 'white')
for i in range(7): twig(4.75 + i * .42, .02, 1.5 + rng.normal(0, .15), rng.uniform(.6, 1.05), 12, .16, ('white', 'mint', 'sky'), 'deep', 'night', 'night', rng.normal(0, .12), halo=None)
for i in range(5): twig(7.2 + i * .33, 1.24, -1.35 - i * .1, rng.uniform(.6, .95), 14, .15, ('night', 'deep', 'black'), 'blue', None, 'night', .1)
tree(8.35, 1.32, 'wine', ('green', 'teal'), 'mint', 'black', .24, .6, 4, ('blue', 'teal', 'mint', 'deep', 'sky')); tree(9.55, 1.1, 'brown', ('olive', 'green'), 'yellow', None, .2, .66, 4, ('deep', 'blue', 'green', 'sky')); sun(11.0, .7, .24)
for i in range(26): x = 9.95 + i * .1; h = rng.uniform(.3, .62); stroke(bow(x, 0, 1.5 + rng.normal(0, .06), h, .05), (.012, .005), C['gold'], lift=.8); [leaf(x + .01, h * (.72 + .045 * k), 1.5 + s * .5, .085, .03, C['orange'], C['yellow'], C['brown'], lw=1.2) for k in range(7) for s in (-1, 1)]
tree(12.75, 1.3, 'white', ('red', 'wine', 'black', 'red'), 'orange', 'white', .24, .66, 4, halo=C['cream'])
for i in range(16): x = rng.uniform(13.9, 16.6); y = rng.uniform(.15, 1.05); s = rng.uniform(.07, .13); [leaf(x, y, .3 + k * tau / 7, s, s * .5, C['black'], C['wine'], C['orange'], lw=1.6) for k in range(7)] if i % 2 else disc(x, y, s, ('wine', 'orange', 'yellow', 'red'), 'black')
bird(14.9, .62, .6, -1, 'yellow', 'orange', 'white', 'wine')
for i in range(9): x = 16.9 + i * .42; twig(x, 0, 1.55 + rng.normal(0, .12), rng.uniform(.55, 1.0), 8, .17, ('teal', 'blue', 'green'), 'mint', 'sky', 'mint', rng.normal(0, .1), 'white'); y = rng.uniform(.5, 1.0); blossom(x + .12, y, rng.uniform(.12, .2), 6, *(('white', 'pink'), ('blue', 'white'), ('red', 'white'), ('violet', 'pink'))[i % 4], ('gold', 'red', 'yellow'), 'white', rng.random(), .5)
disc(18.8, .94, .15, ('white', 'cream', 'white'), 'sky', .02); [disc(rng.uniform(16.8, 20.6), rng.uniform(.5, 1.16), .012 * rng.uniform(.6, 1.8), ('white',), None) for _ in range(70)]
for x, y, r in ((21.0, .8, .25), (21.5, .42, .22), (21.95, .86, .2), (22.35, .52, .27), (22.9, .88, .19), (23.05, .36, .18), (21.05, .27, .14), (23.5, .62, .15)): stroke(bow(x, 0, math.pi / 2, y, rng.normal(0, .05)), (.02, .012), C['green']); poppy(x, y, r)
for i in range(12): twig(20.8 + i * .3, 0, 1.57 + rng.normal(0, .3), rng.uniform(.25, .5), 7, .11, ('green', 'olive', 'teal'), 'night', None, 'green')
butterfly(24.1, .82, .5, .9, 'blue', 'sky'); butterfly(24.75, .4, .36, 2.0, 'orange', 'yellow'); butterfly(23.85, .3, .3, 1.2, 'violet', 'pink')
for x, y, r in ((25.6, .74, .26), (26.35, .48, .21), (26.95, .82, .24), (27.6, .55, .22), (28.15, .9, .16)):
    stroke(bow(x + .05, 0, math.pi / 2 + .05, y, .03), (.03, .02), C['green'], line=C['night'], lw=1.5); [leaf(x + .03, y * k, math.pi / 2 + s * 1.1, .24, .12, C['green'], C['olive'], C['night'], C['mint']) for k, s in ((.3, 1), (.45, -1), (.6, 1))]; blossom(x, y, r, 15, 'orange', 'yellow', ('brown', 'black', 'gold', 'brown'), 'brown', rng.random(), .27, 2)
tree(29.6, 1.25, 'brown', ('green', 'olive', 'yellow'), 'mint', 'night', .17, .62, 5, halo=C['cream']); bird(30.75, .6, .5, -1, 'blue', 'teal', 'white'); bird(28.95, .95, .3, 1, 'red', 'orange', 'yellow')
for i in range(12): twig(30.3 + i * .27, 0, 1.57 + rng.normal(0, .18), rng.uniform(.4, .95), 11, .15, ('mint', 'white', 'teal', 'green'), 'yellow', 'night', 'night', rng.normal(0, .12))
for x, y in ((33.0, .95), (33.75, .8), (34.4, 1.0), (32.45, .7)):
    twig(x - .5, y + .22, -.05, .7, 5, .24, ('green', 'olive'), 'yellow', 'night', 'brown', .05, 'mint')
    for r in range(6):
        for k in range(6 - r): disc(x + (k - (5 - r) / 2) * .078 + rng.normal(0, .005), y - .06 - r * .072, .043, ('violet', 'blue', 'sky') if (k + r) % 3 else ('wine', 'pink', 'white'), 'black', .02)
for i in range(7): x = 34.9 + i * .3; blossom(x, rng.uniform(.25, 1.0), rng.uniform(.12, .22), 5 + i % 3, *(('red', 'pink'), ('white', 'orange'), ('yellow', 'red'))[i % 3], ('black', 'gold', 'yellow'), 'wine', rng.random(), .66)
bird(36.4, .8, .5, 1, 'white', 'pink', 'red', 'wine'); waves(35.4, 38.4, .05, .5, 9, ('white', 'orange', 'sky')); print('drawn', flush=True)

# fired: the edges run a little, every plate has come out of the oven on its own, and fifty winters have knocked pieces off
sx, sy = noise(22, 71) - .5, noise(22, 81) - .5; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X += sx * 7; Y += sy * 7; P = np.stack([map_coordinates(P[..., k], (Y, X), order=1, mode='grid-wrap') for k in range(3)], -1); D = map_coordinates(D, (Y, X), order=1, mode='grid-wrap')
n = 48; col = (np.arange(W) * n // W); row = (np.arange(H) * 2 // H); r = np.random.default_rng(5); tone = r.normal(1, .07, (2, n, 1)) * r.normal(1, .035, (2, n, 3)); P *= tone[row][:, col].astype(np.float32)
pit = clouds(5, 91, 2); P *= (1 - .28 * step(.9, 2.2, pit))[..., None]; dx = np.abs((np.arange(W) * n / W + .5) % 1 - .5) * W / n; dy = np.minimum(np.abs(np.arange(H) - H / 2), np.minimum(np.arange(H), H - 1 - np.arange(H))); edge = np.minimum(dx[None], dy[:, None]).astype(np.float32)
lime = step(.2, 1.6, clouds(17, 101, 3, 9.)) * step(.45, 1, np.arange(H) / H)[:, None]; P = mix(P, C['white'] * .8, lime * .34); low = step(.72, 1.02, np.arange(H)[:, None] / H + .12 * clouds(60, 111)); P = mix(P, hexed('8f9a8c'), low * .3)
chip = step(1.75, 1.9, clouds(24, 121, 4) + 1.3 * np.exp(-edge / 8) - .2); bare = mix(np.broadcast_to(hexed('3a3029'), P.shape), hexed('7d5a41'), np.clip(.5 + .4 * clouds(9, 131), 0, 1)); ringed = np.clip(gaussian_filter(chip, 2.2) * 2.2, 0, 1) - chip; P = mix(P, hexed('c9c4b4'), np.clip(ringed, 0, 1) * .55); P = mix(P, bare, chip * .92); D = D * (1 - chip) - chip * 1.1
bolts = np.zeros((H, W), np.float32)
for i in range(n):
    for j in range(2):
        for q in (.2, .8): cx, cy = (i + q) * W / n, (j + .5) * H / 2 + rng.normal(0, 60); xs = np.arange(int(cx) - 9, int(cx) + 10) % W; ys = np.arange(max(0, int(cy) - 9), min(H, int(cy) + 10)); dd = np.hypot(np.arange(int(cx) - 9, int(cx) + 10)[None] - cx, ys[:, None] - cy); bolts[np.ix_(ys, xs)] = np.maximum(bolts[np.ix_(ys, xs)], 1 - step(5.5, 7, dd))
P = mix(P, hexed('77736a'), bolts * .85); D += gaussian_filter(bolts, 1.2) * 1.4; gap = 1 - step(1.2, 2.6, edge); D -= step(0, 1, 1 - edge / 5) * 1.2; P = mix(P, hexed('0e0e10'), gap * .95); P = np.clip(P, 0, 1); D += .12 * clouds(7, 141, 2)
gx = (np.roll(D, -1, 1) - np.roll(D, 1, 1)) * .5; gy = np.gradient(D, axis=0); shine = np.clip(1 - chip - gap - .55 * bolts - .4 * lime * .6 - .35 * low, 0, 1); fine = np.stack([np.clip(.5 - gx * .55, 0, 1), np.clip(.5 + gy * .55, 0, 1), shine], -1)


def rows(a, name):
    """Four quarters of the ring one below the other, each with the beginning of its neighbours around it."""
    q = W // 4; sheet = np.concatenate([np.pad(np.take(a, np.arange(k * q - 8, (k + 1) * q + 8) % W, 1), ((6, 6), (0, 0), (0, 0)), 'edge') for k in range(4)]); Image.fromarray((np.clip(sheet, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(out, name)); print(name, sheet.shape, flush=True)


S = P ** (1 / 2.2); rows(S, 'band.png'); rows(fine, 'band-fine.png'); im = Image.fromarray((S * 255).astype(np.uint8)); v = Image.new('RGB', (4080, 2000)); [v.paste(im.crop((k * 4080, 0, k * 4080 + 4080, 500)), (0, k * 500)) for k in range(4)]; v.resize((2040, 1000), Image.LANCZOS).save(os.path.join(out, 'strip.jpg'), quality=90); im.crop((3000, 0, 4000, 500)).save(os.path.join(out, 'near.png'))
