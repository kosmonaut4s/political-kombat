"""Paints the skin of Berlin's rocket: plates, rivets, hatches, offices with light in them, soot and scratches, out of scanned surfaces (ambientCG, CC0).

    python -P tools/rocket/hull.py <folder with the scans> <folder for hull_c.png, hull_n.png, hull_m.png>

Three pictures of 2048: colour; slopes in red and green with what shines by itself in blue; shade, roughness and metal. Painted at twice the size. The areas are those of AREAS, in the same metres as
tools/rocket/cyber.py, which builds the shape and lays it on them.
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, uniform_filter1d, map_coordinates

SRC, OUT = sys.argv[1:3]; N, K = 2048, 2; R = np.random.default_rng(49)
# left, top, width, height in pixels of 2048, and pixels for a metre
AREAS = {'booster': (4, 4, 442, 2040, 110.0), 'core': (454, 4, 934, 1876, 150.0), 'badge': (454, 1888, 934, 156, 150.0), 'plates': (1396, 4, 648, 640, 150.0), 'foil': (1396, 652, 648, 440, 150.0), 'steel': (1396, 1100, 648, 250, 150.0), 'red': (1396, 1358, 648, 190, 150.0),
         'grille': (1396, 1556, 648, 130, 150.0), 'hazard': (1396, 1694, 648, 64, 150.0), 'hose': (1396, 1766, 648, 64, 150.0), 'light': (1396, 1838, 648, 32, 150.0), 'boxes': (1396, 1878, 648, 166, 150.0)}
scans = {}
def scan(name, kind):
    k = (name, kind)
    if k not in scans: im = Image.open(os.path.join(SRC, name, f'{name}_1K-JPG_{kind}.jpg')).convert('RGB' if kind == 'Color' else 'L'); scans[k] = np.asarray(im, np.float32) / 255
    return scans[k]
def lin(c): return c ** 2.2
def noise(h, w, size, seed):
    g = np.random.default_rng(seed).random((int(h / size) + 3, int(w / size) + 3)); y, x = np.mgrid[0:h, 0:w] / size; return map_coordinates(g, [y, x], order=1, mode='nearest')
def fbm(h, w, size, seed, n=4): return sum(noise(h, w, max(2, size / 2 ** i), seed + i) / 2 ** i for i in range(n)) / (2 - 2 ** (1 - n))

class Sheet:
    """One area while it is painted. Metres from its left and its lower edge."""
    def __init__(s, name, scale_of=1.0):
        _, _, w, h, d = AREAS[name]; s.w, s.h, s.d = w * K, h * K, d * K; s.W, s.H = w / d, h / d
        s.high = np.zeros((s.h, s.w), np.float32); s.c = np.zeros((s.h, s.w, 3), np.float32); s.r = np.full((s.h, s.w), .5, np.float32); s.m = np.zeros((s.h, s.w), np.float32); s.e = np.zeros((s.h, s.w), np.float32); s.wear = np.zeros((s.h, s.w), np.float32)
    def box(s, x0, z0, x1, z1): return slice(max(0, round(s.h - z1 * s.d)), min(s.h, round(s.h - z0 * s.d))), slice(max(0, round(x0 * s.d)), min(s.w, round(x1 * s.d)))
    def tile(s, name, kind, metres, b=None):
        b = b or (slice(0, s.h), slice(0, s.w)); im = scan(name, kind); k = im.shape[0] / (metres * s.d); ys, xs = np.arange(b[0].start, b[0].stop) * k, np.arange(b[1].start, b[1].stop) * k; return im[np.ix_(ys.astype(int) % im.shape[0], xs.astype(int) % im.shape[1])]
    def paint(s, b, scan_name, metres, tint=None, rough=None, metal=None, relief=.0006, keep=.5):
        """A surface out of a scan; `tint` its own colour, with only the lights and darks of the scan left."""
        c = lin(s.tile(scan_name, 'Color', metres, b)); g = c.mean(2, keepdims=True); g = g / max(1e-4, g.mean())
        s.c[b] = c if tint is None else np.asarray(tint) * (1 - keep + keep * g); q = s.tile(scan_name, 'Roughness', metres, b); s.r[b] = q if rough is None else np.clip(rough + (q - q.mean()) * .8, .05, 1)
        s.m[b] = (s.tile(scan_name, 'Metalness', metres, b) if metal is None else metal); s.high[b] += (s.tile(scan_name, 'Displacement', metres, b) - .5) * relief
    def rect(s, x0, z0, x1, z1, up, round_=.03, soft=.004):
        """Lifts or sinks a field with round corners; returns how much of each pixel is in it."""
        b = s.box(x0 - .03, z0 - .03, x1 + .03, z1 + .03); y, x = np.mgrid[b[0], b[1]]; px, pz = (x + .5) / s.d, (s.h - y - .5) / s.d
        q = np.stack([np.abs(px - (x0 + x1) / 2) - (x1 - x0) / 2 + round_, np.abs(pz - (z0 + z1) / 2) - (z1 - z0) / 2 + round_]); far = np.hypot(*np.maximum(q, 0)) + np.minimum(q.max(0), 0) - round_; k = np.clip(.5 - far / soft, 0, 1); s.high[b] += up * k; return b, k, far
    def groove(s, x0, z0, x1, z1, wide=.008, deep=.004):
        b, k, far = s.rect(x0, z0, x1, z1, 0); g = np.clip(1 - np.abs(far) / wide, 0, 1); s.high[b] -= deep * g; s.wear[b] = np.maximum(s.wear[b], np.exp(-np.maximum(0, np.abs(far) - wide) / .012) * (far < .002))
    def dots(s, places, r=.008, up=.0026):
        for x, z in places:
            b = s.box(x - 2 * r, z - 2 * r, x + 2 * r, z + 2 * r)
            if b[0].stop <= b[0].start or b[1].stop <= b[1].start: continue
            y, q = np.mgrid[b[0], b[1]]; far = np.hypot((q + .5) / s.d - x, (s.h - y - .5) / s.d - z) / r; s.high[b] += up * np.sqrt(np.clip(1 - far ** 2, 0, 1)) - .0012 * np.exp(-((far - 1.25) / .25) ** 2); s.r[b] = np.where(far < 1, s.r[b] * .7, s.r[b])
    def rivets(s, x0, z0, x1, z1, step=.11, inset=.03):
        nx, nz = max(1, round((x1 - x0 - 2 * inset) / step)), max(1, round((z1 - z0 - 2 * inset) / step)); xs, zs = np.linspace(x0 + inset, x1 - inset, nx + 1), np.linspace(z0 + inset, z1 - inset, nz + 1)
        s.dots([(x, z) for x in xs for z in (zs[0], zs[-1])] + [(x, z) for z in zs[1:-1] for x in (xs[0], xs[-1])])
    def write(s, text, x, z, high, colour, turn=0, shine=0., up=0.):
        f = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', max(6, int(high * s.d * 1.35))); f.set_variation_by_name('Bold Condensed') if True else None; l, t, r, d = f.getbbox(text); im = Image.new('L', (r - l + 8, d - t + 8)); ImageDraw.Draw(im).text((4 - l, 4 - t), text, font=f, fill=255); a = np.asarray(im.rotate(turn, expand=True), np.float32) / 255
        y0, x0 = int(s.h - z * s.d - a.shape[0] / 2), int(x * s.d - a.shape[1] / 2); y1, x1 = max(0, y0), max(0, x0); a = a[y1 - y0:s.h - y0, x1 - x0:s.w - x0]; b = (slice(y1, y1 + a.shape[0]), slice(x1, x1 + a.shape[1])); worn = a * np.clip((fbm(*a.shape, 26, int(x * 99 + z * 7)) - .28) * 5, .15, 1)
        s.c[b] = s.c[b] * (1 - worn[..., None]) + np.asarray(colour) * worn[..., None]; s.m[b] *= 1 - worn; s.r[b] = s.r[b] * (1 - worn) + .5 * worn; s.e[b] = np.maximum(s.e[b], a * shine); s.high[b] += a * up
    def split(s, x0, z0, x1, z1, least, seed=0, deepest=5):
        """Cuts a field into plates of different sizes."""
        w, h = x1 - x0, z1 - z0
        if deepest == 0 or (w < 2 * least and h < 2 * least) or (deepest < 4 and R.random() < .12): return [(x0, z0, x1, z1)]
        k = R.uniform(.36, .64)
        if (h > w * .8 and h > 2 * least) or w < 2 * least: q = z0 + h * k; return s.split(x0, z0, x1, q, least, 0, deepest - 1) + s.split(x0, q, x1, z1, least, 0, deepest - 1)
        q = x0 + w * k; return s.split(x0, z0, q, z1, least, 0, deepest - 1) + s.split(q, z0, x1, z1, least, 0, deepest - 1)
    def plate(s, p, kind):
        x0, z0, x1, z1 = p; b = s.box(*p); tone = R.uniform(.8, 1.25)
        if kind == 'carbon': s.paint(b, 'Fabric004', .32, np.array((.016, .017, .021)) * tone, .34, .0, .0011, .85)
        elif kind == 'steel': s.paint(b, 'Metal009', .9, np.array((.3, .31, .335)) * tone, .36, .95, .0005, .8)
        elif kind == 'red': s.paint(b, 'PaintedMetal002', 1.1, np.array((.36, .012, .016)) * tone, .33, .05, .0012, .55)
        else: s.paint(b, 'PaintedMetal002', 1.3, np.array((.032, .035, .044)) * tone, .36 + R.uniform(-.07, .1), .25, .0012, .55)
        s.high[b] += R.uniform(-.0012, .0016); s.groove(*p); s.rivets(*p, step=R.choice([.09, .12, .15]))
        if R.random() < .55 and x1 - x0 > .4 and z1 - z0 > .4: s.extra(p)
    def extra(s, p):
        x0, z0, x1, z1 = p; w, h = x1 - x0, z1 - z0; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; k = R.integers(0, 6)
        if k == 0: # a flap with a lock
            a, e = min(.34, w * .33), min(.3, h * .33); s.rect(cx - a, cz - e, cx + a, cz + e, .006, .05, .008); s.groove(cx - a, cz - e, cx + a, cz + e, .006, .004); b, q, _ = s.rect(cx + a - .14, cz - .035, cx + a - .05, cz + .035, -.007, .02); s.c[b] *= (1 - .6 * q)[..., None]; s.dots([(cx - a + .04, cz + e * .6), (cx - a + .04, cz - e * .6)], .012, .004)
        elif k == 1: # slots for air
            a = min(.3, w * .32); n = int(min(7, h * .6 / .06))
            for i in range(n): z = cz + (i - (n - 1) / 2) * .06; b, q, _ = s.rect(cx - a, z - .016, cx + a, z + .016, -.011, .014, .006); s.c[b] *= (1 - .85 * q)[..., None]; s.m[b] *= 1 - q
        elif k == 2: s.write(R.choice(['A 38', '§ 7', 'BER 0815', '§ 218b', 'B 20/3', 'TOP 11', '49 %']), cx, cz, min(.16, h * .25), (.5, .5, .48))
        elif k == 3: # a lamp behind glass
            b, q, _ = s.rect(x0 + .07, cz - .012, x1 - .07, cz + .012, -.003, .01); hue = [(.05, .75, 1.), (1., .55, .08), (1., .05, .03)][R.integers(0, 3)]; s.c[b] = s.c[b] * (1 - q[..., None]) + np.asarray(hue) * q[..., None]; s.e[b] = np.maximum(s.e[b], q * .8)
        elif k == 4: # a round filler cap
            r = min(.16, w * .3, h * .3); b = s.box(cx - r * 1.3, cz - r * 1.3, cx + r * 1.3, cz + r * 1.3); y, x = np.mgrid[b[0], b[1]]; far = np.hypot((x + .5) / s.d - cx, (s.h - y - .5) / s.d - cz); s.high[b] += .007 * np.clip((r - far) / .006, 0, 1) - .006 * np.clip((r * .72 - far) / .006, 0, 1); s.dots([(cx + r * .86 * np.cos(a), cz + r * .86 * np.sin(a)) for a in np.arange(8) * np.pi / 4], .011, .004); s.c[b] = np.where((far < r * .72)[..., None], np.array((.35, .22, .05)), s.c[b]); s.m[b] = np.where(far < r, .9, s.m[b])
        else: s.groove(x0 + .09, z0 + .09, x1 - .09, z1 - .09, .005, .002)
    def done(s, soot=None, dirt=1.):
        """Scratches at edges, dirt in the corners and in streaks below them, soot."""
        rough = fbm(s.h, s.w, 90, 5); fine = fbm(s.h, s.w, 14, 11); edge = np.clip((s.wear * (.1 + .7 * fine + .55 * rough) - .8) * 7, 0, 1) * (1 - np.clip(s.e * 3, 0, 1)) * .8
        bare = np.array((.42, .43, .46)) * (.7 + .5 * fine[..., None]); s.c = s.c * (1 - edge[..., None]) + bare * edge[..., None]; s.m = np.maximum(s.m, edge * .95); s.r = s.r * (1 - edge) + .38 * edge
        low = gaussian_filter(s.high, .03 * s.d) - s.high; s.ao = np.clip(1 - np.clip(low, 0, .02) * 75 - np.clip(gaussian_filter(s.high, .1 * s.d) - s.high, 0, .03) * 12, .25, 1)
        run = np.clip(low * 120, 0, 1); run = uniform_filter1d(run, int(.5 * s.d), axis=0, origin=-int(.24 * s.d)) * (fbm(s.h, s.w, 9, 31, 2) * .4 + .6 * np.repeat(noise(1, s.w, 5, 71), s.h, 0)); d = np.clip(run * 1.9 + .35 * np.clip(rough - .5, 0, 1), 0, .75) * dirt * (1 - np.clip(s.e * 2, 0, 1))
        s.c *= (1 - .62 * d)[..., None]; s.r = np.clip(s.r + .3 * d, .05, 1); s.m *= 1 - .4 * d
        if soot is not None: z = (s.h - np.arange(s.h)[:, None]) / s.d; q = np.clip(1 - (z - soot * .15) / soot + (fbm(s.h, s.w, 60, 77) - .5) * .9, 0, 1) ** 1.5 * .93; s.c = s.c * (1 - q[..., None]) + np.array((.011, .0095, .009)) * q[..., None]; s.r = s.r * (1 - q) + .82 * q; s.m *= 1 - .8 * q
        return s

def booster():
    s = Sheet('booster'); W = s.W
    # down the middle a dark field behind glass: the game lets a word run over it
    a, e = W / 2 - .5, W / 2 + .5
    for p in s.split(0, 2.7, a, 14.3, .42) + s.split(e, 2.7, W, 14.3, .42) + [(a, 2.7, e, 4.1), (a, 4.1, e, 5.3), (a, 13.6, e, 14.3)]: s.plate(p, R.choice(['lack', 'lack', 'lack', 'carbon', 'carbon', 'steel']))
    b = s.box(a, 5.3, e, 13.6); s.paint(b, 'Metal009', .9, (.16, .165, .18), .32, .95, .0005, .7); s.rivets(a, 5.3, e, 13.6, .15, .035); q, k, _ = s.rect(a + .08, 5.4, e - .08, 13.5, -.012, .05, .006); s.c[q] = s.c[q] * (1 - k[..., None]) + .006 * k[..., None]; s.m[q] *= 1 - k; s.r[q] = s.r[q] * (1 - k) + .12 * k
    for i in range(6): s.plate((W * i / 6, 1.2, W * (i + 1) / 6, 2.7), 'steel')
    s.paint(s.box(0, 0, W, 1.2), 'Metal009', .9, (.2, .19, .18), .45, .9)
    # the tip is white lacquer here and gets its colour from the shape
    b = s.box(0, 15.1, W, s.H); s.paint(b, 'PaintedMetal002', 1.1, (.62, .62, .62), .26, .1, .0008, .35)
    for z in (15.1, 16.3, 17.4): s.groove(-.1, z - 3, W + .1, z, .008, .004); s.rivets(0, z + .005, W, z + .1, .1, .03)
    for i in range(5): s.groove(W * i / 5, 15.1, W * (i + 1) / 5, 16.3)
    b = s.box(0, 14.3, W, 15.1); s.plate((0, 14.3, W, 15.1), 'carbon'); q = s.box(0, 14.58, W, 14.82); s.c[q] = .9; s.e[q] = 1; s.high[q] -= .006; s.m[q] = 0
    for i in range(16): x = W * i / 16; q = s.box(x, 14.56, x + .03, 14.84); s.c[q] = .02; s.e[q] = 0
    return s.done(2.6)

def office(s, x, z, w, h, k):
    """One window of the offices: a room with somebody in it, or a blind."""
    b, q, _ = s.rect(x - .05, z - .05, x + w + .05, z + h + .05, .014, .05, .006); s.c[b] = s.c[b] * (1 - q[..., None]) + np.array((.33, .34, .37)) * q[..., None]; s.m[b] = np.maximum(s.m[b], q * .95); s.r[b] = s.r[b] * (1 - q) + .3 * q
    b, q, _ = s.rect(x, z, x + w, z + h, -.03, .03, .005); H, L = q.shape; d = s.d; im = Image.new('RGB', (L, H)); p = ImageDraw.Draw(im); m = .03 * d; lit = k % 7 not in (3,)
    wall = [(255, 190, 104), (255, 206, 138), (150, 222, 255), (255, 170, 84), (255, 214, 160), (255, 120, 190)][(k * 5) % 6] if lit else (10, 14, 24); g = np.linspace(1.05, .5, H)[:, None, None] * np.asarray(wall) ; im = Image.fromarray(np.clip(g.repeat(L, 1), 0, 255).astype(np.uint8)); p = ImageDraw.Draw(im); X = lambda v: m + v * w * d; Y = lambda v: m + (1 - v) * h * d; dark = tuple(int(c * .13) for c in wall)
    if lit:
        p.rectangle([X(.1), Y(.93), X(.9), Y(.9)], fill=(255, 255, 240)); kind = (k * 3) % 5
        for i in range(3): p.rectangle([X(.62), Y(.72 - i * .13), X(.94), Y(.7 - i * .13)], fill=dark); [p.rectangle([X(.64 + j * .05), Y(.81 - i * .13), X(.675 + j * .05), Y(.72 - i * .13)], fill=[(150, 40, 40), (40, 60, 120), (190, 150, 60), (60, 90, 60)][(i + j + k) % 4]) for j in range(5)]
        if kind in (0, 2): # somebody at the window with a cup, or behind towers of files
            cx = .3 + .08 * (k % 3); p.ellipse([X(cx) - .062 * d, Y(.74), X(cx) + .062 * d, Y(.74) + .155 * d], fill=dark); p.rectangle([X(cx) - .025 * d, Y(.6), X(cx) + .025 * d, Y(.54)], fill=dark); p.rounded_rectangle([X(cx) - .14 * d, Y(.555), X(cx) + .14 * d, Y(-.2)], .055 * d, fill=dark); p.polygon([(X(cx) - .035 * d, Y(.555)), (X(cx) + .035 * d, Y(.555)), (X(cx), Y(.44))], fill=(225, 225, 230)); p.polygon([(X(cx), Y(.53)), (X(cx) - .014 * d, Y(.36)), (X(cx), Y(.32)), (X(cx) + .014 * d, Y(.36))], fill=(190, 20, 26))
        if kind in (1, 2, 3):
            for j, n in enumerate((6, 9, 4)): [p.rectangle([X(.08 + j * .17 + (i % 3) * .008), Y(.1 + i * .045), X(.22 + j * .17 + (i % 3) * .008), Y(.065 + i * .045)], fill=(235, 228, 205) if i % 2 else (190, 120, 50)) for i in range(n)]
        if kind == 4: p.rectangle([X(.1), Y(.34), X(.6), Y(.3)], fill=dark); p.rectangle([X(.2), Y(.62), X(.5), Y(.36)], fill=(90, 220, 255)); [p.ellipse([X(.7 + .05 * i), Y(.4 + .06 * (i % 2)), X(.8 + .05 * i), Y(.28 + .06 * (i % 2))], fill=(20, 80, 40)) for i in range(3)]
        if k % 4 == 1:
            for i in range(15): p.rectangle([X(0), Y(1 - i * .045), X(1), Y(.978 - i * .045)], fill=tuple(int(c * .55) for c in wall))
    a = lin(np.asarray(im, np.float32) / 255); s.c[b] = s.c[b] * (1 - q[..., None]) + a * q[..., None]; s.m[b] *= 1 - q; s.r[b] = s.r[b] * (1 - q) + .07 * q; s.e[b] = s.e[b] * (1 - q) + q * (.85 if lit else .02)
    b = s.box(x + w / 2 - .012, z, x + w / 2 + .012, z + h); s.c[b] = (.1, .1, .12); s.e[b] = 0; s.high[b] += .018; s.m[b] = .9

def core():
    """z from 16.6, where the gold ends, to 29.1 at the foot of the dome."""
    s = Sheet('core'); W = s.W; n = 7; step = W / n
    for p in s.split(0, 0, W / 2, 1.4, .5) + s.split(W / 2, 0, W, 1.4, .5): s.plate(p, R.choice(['lack', 'carbon']))
    b = s.box(0, 1.4, W, 2.6); s.paint(b, 'Fabric004', .32, (.012, .013, .016), .3, 0, .001, .8)
    # three floors of offices between ledges
    b = s.box(0, 2.6, W, 7.1); s.paint(b, 'PaintedMetal002', 1.3, (.05, .054, .066), .33, .3, .0012, .5)
    for f in range(3):
        z = 2.6 + f * 1.5; s.rect(-.2, z, W + .2, z + .2, .022, .02, .008); s.rivets(0, z + .01, W, z + .19, .12, .04); q = s.box(0, z + .09, W, z + .115); s.c[q] = (.95, .62, .16) if f != 1 else (.05, .75, 1.); s.e[q] = .75
        for i in range(n): office(s, i * step + .15, z + .36, step - .3, .96, f * n + i + f * 2); s.rect(i * step - .035, z + .2, i * step + .035, z + 1.5, .03, .015, .008)
    s.rect(-.2, 7.1, W + .2, 7.3, .02, .02, .008)
    b = s.box(0, 7.3, W, 8.7); s.paint(b, 'Fabric004', .32, (.012, .013, .016), .3, 0, .001, .8)
    for p in s.split(0, 8.7, W / 2, 11.5, .7) + s.split(W / 2, 8.7, W, 11.5, .7): s.plate(p, 'carbon' if R.random() < .7 else 'lack')
    # black, red and gold in light
    for i, (hue, e) in enumerate((((.01, .01, .012), 0), ((1., .02, .025), 1), ((1., .58, .03), 1))): q = s.box(0, 11.98 - i * .17, W, 12.12 - i * .17); s.c[q] = hue; s.e[q] = e; s.high[q] -= .005; s.m[q] = 0
    b = s.box(0, 12.12, W, s.H); s.paint(b, 'Metal009', .9, (.3, .31, .33), .3, .95)
    for x in (W * .25, W * .75): # the cross on the ballot, as large as two people
        z, r = 10.05, 1.02; b = s.box(x - r - .1, z - r - .1, x + r + .1, z + r + .1); y, q = np.mgrid[b[0], b[1]]; px, pz = (q + .5) / s.d - x, (s.h - y - .5) / s.d - z; far = np.hypot(px, pz); ring = np.clip((.045 - np.abs(far - r)) / .008 + .5, 0, 1); a = np.clip((.075 * (1.1 - .5 * np.abs(pz + px) / r) - np.abs(px - pz * .86)) / .008 + .5, 0, 1) * (np.abs(pz) < r * .78); c = np.clip((.075 * (1.1 - .5 * np.abs(pz - px) / r) - np.abs(px + pz * .92)) / .008 + .5, 0, 1) * (np.abs(pz) < r * .74); k = np.maximum(a, c)
        disc = (far < r)[..., None]; s.c[b] = np.where(disc, np.array((.012, .013, .016)), s.c[b]); s.m[b] *= 1 - disc[..., 0]; s.r[b] = np.where(far < r, .25, s.r[b]); s.c[b] = s.c[b] * (1 - ring[..., None]) + np.array((.9, .95, 1.)) * ring[..., None]; s.c[b] = s.c[b] * (1 - k[..., None]) + np.array((1., .03, .05)) * k[..., None]; s.e[b] = np.maximum(s.e[b], np.maximum(ring * .8, k)); s.high[b] -= .004 * np.maximum(ring, k)
    return s.done(None, .8)

def plates():
    s = Sheet('plates')
    for p in s.split(0, 0, s.W, s.H, .55): s.plate(p, R.choice(['lack', 'steel', 'carbon']))
    return s.done()
def plain(name, scan_name, metres, tint, rough, metal, relief, keep=.5, more=None, dirt=.6):
    s = Sheet(name); s.paint((slice(0, s.h), slice(0, s.w)), scan_name, metres, tint, rough, metal, relief, keep)
    if more: more(s)
    return s.done(None, dirt)
def grille(s):
    for i in range(int(s.W / .09) + 1):
        for j in range(8): b, q, _ = s.rect(i * .09 + (j % 2) * .045 - .03, .06 + j * .1, i * .09 + (j % 2) * .045 + .03, .12 + j * .1, -.02, .02, .006); s.c[b] *= (1 - .9 * q)[..., None]; s.m[b] *= 1 - q
def hazard(s): y, x = np.mgrid[0:s.h, 0:s.w] / s.d; k = ((x + y) / .22 % 1 < .5)[..., None]; s.c = np.where(k, np.array((.75, .4, .012)) * (.7 + s.c / max(1e-4, s.c.mean()) * .3), np.array((.015, .015, .016))).astype(np.float32); s.m *= .2
def hose(s): x = np.arange(s.w) / s.d; s.high += .012 * np.sqrt(np.abs(np.sin(x / .05 * np.pi)))[None]
def light(s): s.c[:] = .95; s.e[:] = 1; s.m[:] = 0
def boxes(s):
    for i in range(4): x = i * s.W / 4; p = (x + .03, .05, x + s.W / 4 - .03, s.H - .05); s.plate(p, 'lack'); s.extra(p); q = s.box(x + .12, .12, x + .3, .16); s.c[q] = [(.1, 1., .3), (1., .5, .05), (.05, .7, 1.), (1., .05, .03)][i]; s.e[q] = 1
def badge(s): s.write('KOALITION 1  ·  BERLIN', s.W / 2, s.H / 2, .55, (.85, .87, .9), 0, .0)

sheets = {'booster': booster(), 'core': core(), 'plates': plates(), 'badge': plain('badge', 'Fabric004', .32, (.012, .013, .016), .3, 0, .001, .8, badge), 'foil': plain('foil', 'Foil002', 2.9, (.92, .5, .12), .2, .97, .05, .9, None, 0), 'steel': plain('steel', 'Metal009', .9, (.38, .39, .42), .26, .97, .0006, .8), 'red': plain('red', 'PaintedMetal002', 1.1, (.4, .012, .016), .3, .05, .0012),
          'grille': plain('grille', 'Metal009', .9, (.16, .165, .18), .4, .9, .0006, .8, grille), 'hazard': plain('hazard', 'PaintedMetal002', 1.1, (.5, .5, .5), .45, .1, .001, .5, hazard), 'hose': plain('hose', 'Fabric004', .2, (.02, .02, .024), .5, .1, .001, .8, hose), 'light': plain('light', 'Metal009', 1, (1, 1, 1), .4, 0, 0, 0, light), 'boxes': plain('boxes', 'PaintedMetal002', 1.1, (.03, .033, .04), .4, .3, .001, .5, boxes)}
C, S, M = (np.zeros((N, N, 3), np.float32) for _ in range(3)); S[..., :2] = .5; M[..., 1] = .5
def put(to, a, x, y):
    a = a.reshape(a.shape[0] // K, K, a.shape[1] // K, K, -1).mean((1, 3)); p = 3; a = np.pad(a, ((p, p), (p, p), (0, 0)), 'edge'); y0, x0 = max(0, y - p), max(0, x - p); a = a[y0 - y + p:, x0 - x + p:][:N - y0, :N - x0]; to[y0:y0 + a.shape[0], x0:x0 + a.shape[1]] = a
for name, s in sheets.items():
    x, y, *_ = AREAS[name]; gy, gx = np.gradient(s.high * s.d); n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    put(C, np.clip(s.c, 0, 1), x, y); put(S, np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(s.e, 0, 1)]), x, y); put(M, np.dstack([s.ao, np.clip(s.r, .04, 1), np.clip(s.m, 0, 1)]), x, y)
os.makedirs(OUT, exist_ok=True)
for name, a in (('c', np.clip(C, 0, 1) ** (1 / 2.2)), ('n', S), ('m', M)): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, f'hull_{name}.png'))
print('painted', OUT)
