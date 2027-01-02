"""Builds Berlin's rocket: four boosters with their engines, a gold tank, three floors of offices with a balcony, and a dome of glass and mirrors on top.
The measures are those of the free model "Multistage Launch Rocket" (mint.gg, CC0), the surfaces come from tools/rocket/hull.py.

    blender -b --factory-startup -P tools/rocket/cyber.py -- <folder with hull_*.png> <out.glb> [folder for pictures]

Metres, feet on 0, z up. The glass of the dome is not in the file: the game draws it (src/world/view/RocketLook.ts, CAP).
"""
import bpy, math, os, random, runpy, sys
import numpy as np
from mathutils import Matrix, Vector

SKIN, OUT, *SEE = (os.path.abspath(p) for p in sys.argv[sys.argv.index('--') + 1:]); random.seed(38); PI = math.pi
AREAS = {'booster': (4, 4, 442, 2040, 110.0), 'core': (454, 4, 934, 1876, 150.0), 'badge': (454, 1888, 934, 156, 150.0), 'plates': (1396, 4, 648, 640, 150.0), 'foil': (1396, 652, 648, 440, 150.0), 'steel': (1396, 1100, 648, 250, 150.0), 'red': (1396, 1358, 648, 190, 150.0),
         'grille': (1396, 1556, 648, 130, 150.0), 'hazard': (1396, 1694, 648, 64, 150.0), 'hose': (1396, 1766, 648, 64, 150.0), 'light': (1396, 1838, 648, 32, 150.0), 'boxes': (1396, 1878, 648, 166, 150.0)}
V, F, T = [], [], []
AT = [Matrix.Identity(4)]
def uv(area, x, z): l, t, w, h, d = AREAS[area]; return ((l + min(max(x * d, 1), w - 1)) / 2048, 1 - (t + h - min(max(z * d, 1), h - 1)) / 2048)
def size(area): _, _, w, h, d = AREAS[area]; return w / d, h / d
def face(pts, uvs): i = len(V); V.extend(AT[-1] @ Vector(p) for p in pts); F.append(tuple(range(i, i + len(pts)))); T.extend(uvs)
class at:
    """Everything inside is built around another place."""
    def __init__(s, *m): s.m = m
    def __enter__(s):
        k = AT[-1]
        for m in s.m: k = k @ m
        AT.append(k)
    def __exit__(s, *_): AT.pop()
def move(x, y, z): return Matrix.Translation((x, y, z))
def spin(a, axis='Z'): return Matrix.Rotation(a, 4, axis)

def lathe(profile, n, area, exact=False, a0=0., a1=2 * PI, z0=0., shift=0.):
    """Turns a line of (radius, height) around z. `exact`: the area goes round half of it, and its heights are the real ones."""
    W, H = size(area); long = [0]
    for (r, z), (q, y) in zip(profile, profile[1:]): long.append(long[-1] + math.hypot(q - r, y - z))
    fit = min(1, (H - shift) / max(1e-6, long[-1])); rim = max(r for r, _ in profile) * (a1 - a0) / n; run = max(1, int(W / rim)); thin = 1 if run > 1 or rim <= W else W / rim
    for i in range(n):
        a, b = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
        if exact: h = n // 2; u0, u1 = (i % h) / h * W, (i % h + 1) / h * W
        else: u0 = (i % run) * rim * thin; u1 = u0 + rim * thin
        for k in range(len(profile) - 1):
            (r, z), (q, y) = profile[k], profile[k + 1]; v0, v1 = (z - z0, y - z0) if exact else (shift + long[k] * fit, shift + long[k + 1] * fit); p = [(r * math.cos(a), r * math.sin(a), z), (r * math.cos(b), r * math.sin(b), z), (q * math.cos(b), q * math.sin(b), y), (q * math.cos(a), q * math.sin(a), y)]; t = [uv(area, u0, v0), uv(area, u1, v0), uv(area, u1, v1), uv(area, u0, v1)]
            if r < 1e-5: p, t = p[1:], t[1:]
            elif q < 1e-5: p, t = p[:3], t[:3]
            face(p, t)
def ring(r, z, high, out, n=48, area='steel'): e = min(.03, out * .5, high * .3); lathe([(r - .02, z), (r + out - e, z), (r + out, z + e), (r + out, z + high - e), (r + out - e, z + high), (r - .02, z + high)], n, area)
def bolts(r, z, n, s=.035, a0=0., a1=2 * PI):
    for i in range(n):
        with at(spin(a0 + (a1 - a0) * (i + .5) / n), move(r, 0, z), spin(PI / 2, 'Y')): lathe([(s, 0), (s, .022), (s * .6, .03), (0, .03)], 6, 'steel')
def box(x, y, z, w, d, h, area='plates', edge=.02, whole=False):
    """Around a middle, with edges cut off; every side takes its own piece of the area, or with `whole` the entire area on the front (+x)."""
    a, b, c = w / 2, d / 2, h / 2; e = min(edge, a * .6, b * .6, c * .6); W, H = size(area); o = Vector((x, y, z))
    for ax in range(3):
        for s in (-1, 1):
            i, j = (ax + 1) % 3, (ax + 2) % 3; half = (a, b, c); p = []
            for m, k in ((-1, -1), (1, -1), (1, 1), (-1, 1)): q = [0, 0, 0]; q[ax] = s * half[ax]; q[i] = m * (half[i] - e); q[j] = k * (half[j] - e); p.append(o + Vector(q))
            up = 1 if ax != 2 else 0; L = [(half[i], half[j]), (half[j], half[i])][0]; wide, tall = (2 * L[0], 2 * L[1]) if ax != 1 else (2 * L[1], 2 * L[0]); k = min(1, W / wide, H / tall); wide *= k; tall *= k; u, v = random.uniform(0, W - wide), random.uniform(0, H - tall)
            if whole and ax == 0: n = random.randrange(4); u, v, wide, tall = n * W / 4 + .03, .05, W / 4 - .06, H - .1
            t = [(u, v), (u + wide, v), (u + wide, v + tall), (u, v + tall)]; t = [t[0], t[3], t[2], t[1]] if ax == 1 else t; t = [uv(area, *q) for q in t]
            if s < 0: p.reverse(); t.reverse()
            face(p, t)
    spot = uv(area, W * .5, H * .5); tiny = lambda n: [uv(area, W * .45 + (q % 2) * e, H * .3 + (q // 2) * .1) for q in range(n)]
    for ax in range(3):
        i, j = (ax + 1) % 3, (ax + 2) % 3; half = (a, b, c)
        for s in (-1, 1):
            for m in (-1, 1):
                def P(k, which): q = [0, 0, 0]; q[ax] = k * (half[ax] - e); q[i] = s * (half[i] - (0 if which == 0 else e)); q[j] = m * (half[j] - (e if which == 0 else 0)); return o + Vector(q)
                p = [P(-1, 0), P(1, 0), P(1, 1), P(-1, 1)]; p = p if s * m < 0 else p[::-1]; face(p, tiny(4))
    for s in (-1, 1):
        for m in (-1, 1):
            for k in (-1, 1): p = [o + Vector((s * a, m * (b - e), k * (c - e))), o + Vector((s * (a - e), m * b, k * (c - e))), o + Vector((s * (a - e), m * (b - e), k * c))]; face(p if s * m * k > 0 else p[::-1], tiny(3))
def tube(path, r, area='hose', n=8, caps=True):
    path = [Vector(p) for p in path]; W, H = size(area); wide = min(H * .9, 2 * PI * r); dirs = [(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized() for i in range(len(path))]; side = dirs[0].orthogonal().normalized(); rows = []; u = 0
    for i, (p, t) in enumerate(zip(path, dirs)): side = (side - t * side.dot(t)).normalized(); up = t.cross(side); rows.append([p + (side * math.cos(a) + up * math.sin(a)) * r for a in (2 * PI * k / n for k in range(n))])
    for i in range(len(path) - 1):
        l = min(W * .98, (path[i + 1] - path[i]).length)
        if u + l > W: u = 0
        for k in range(n): q = (k + 1) % n; face([rows[i][k], rows[i][q], rows[i + 1][q], rows[i + 1][k]], [uv(area, u, k / n * wide), uv(area, u, (k + 1) / n * wide), uv(area, u + l, (k + 1) / n * wide), uv(area, u + l, k / n * wide)])
        u += l
    if caps: mid = [uv(area, .1 + .5 * r * math.cos(2 * PI * k / n), H / 2 + .5 * r * math.sin(2 * PI * k / n)) for k in range(n)]; face(rows[0][::-1], mid); face(rows[-1], mid)
def bend(pts, r=.12, n=4):
    """Rounds the corners of a path."""
    pts = [Vector(p) for p in pts]; out = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        k = min(r, (b - a).length * .45, (c - b).length * .45); p, q = b + (a - b).normalized() * k, b + (c - b).normalized() * k; out += [p.lerp(b, t).lerp(b.lerp(q, t), t) for t in (i / n for i in range(n + 1))]
    return out + [pts[-1]]
def slab(outline, thick, area='plates', edge=.02):
    """A flat shape in the x-z plane, `thick` along y, with its edge cut off. The outline runs against the clock seen from -y."""
    c = Vector((sum(p[0] for p in outline) / len(outline), 0, sum(p[1] for p in outline) / len(outline))); W, H = size(area); x0, z0 = min(p[0] for p in outline), min(p[1] for p in outline); k = min(1, W / (max(p[0] for p in outline) - x0), H / (max(p[1] for p in outline) - z0)); n = len(outline)
    out = [Vector((x, 0, z)) for x, z in outline]; inn = []
    for i in range(n): p, a, b = out[i], (out[i - 1] - out[i]).normalized(), (out[(i + 1) % n] - out[i]).normalized(); m = a + b; m = m.normalized() if m.length > 1e-4 else (c - p).normalized(); m = m if m.dot(c - p) > 0 else -m; inn.append(p + m * edge * 1.4)
    for s in (-1, 1):
        y = Vector((0, s * thick / 2, 0)); w = Vector((0, s * (thick / 2 - edge), 0)); p = [q + y for q in inn]; t = [uv(area, (q.x - x0) * k, (q.z - z0) * k) for q in inn]; face(p if s < 0 else p[::-1], t if s < 0 else t[::-1])
        for i in range(n): j = (i + 1) % n; q = [inn[i] + y, out[i] + w, out[j] + w, inn[j] + y]; z = [uv(area, .1, .1), uv(area, .1, .12), uv(area, .4, .12), uv(area, .4, .1)]; face(q if s < 0 else q[::-1], z)
    w = Vector((0, thick / 2 - edge, 0))
    for i in range(n): j = (i + 1) % n; l = min(W * .9, (out[j] - out[i]).length); face([out[i] - w, out[i] + w, out[j] + w, out[j] - w][::-1], [uv(area, 0, .05), uv(area, 0, .05 + thick), uv(area, l, .05 + thick), uv(area, l, .05)][::-1])
def bell(x, y, top, exit_, throat, long, n=40, ribs=3):
    """An engine: dome and pump above the throat, a bell with hoops, and its inside."""
    with at(move(x, y, top)):
        line = [(throat + (exit_ - throat) * math.sin(t / 9 * PI / 2) ** .8, -long * (t / 9) ** 1.12) for t in range(10)]; lathe([(r, z) for r, z in reversed(line)], n, 'steel'); inner = [(r - .035, z) for r, z in line]; lathe([(inner[0][0], inner[0][1])] + inner[1:] + [(exit_, -long)], n, 'steel')
        for k in range(ribs): i = 4 + k * 2; r, z = line[min(9, i)]; ring(r, z - (.0 if i < 9 else 0), .055, .035, n)
        ring(exit_ - .01, -long, .07, .04, n); lathe([(throat, 0), (throat * 1.25, .05), (throat * 1.5, .2), (throat * 1.4, .34), (throat * .5, .42)], 20, 'steel')
        for a in range(3):
            q = a * 2 * PI / 3 + .4; c, s = math.cos(q), math.sin(q); tube(bend([(exit_ * .97 * c, exit_ * .97 * s, -long + .18), (exit_ * 1.12 * c, exit_ * 1.12 * s, -long * .5), (throat * 1.9 * c, throat * 1.9 * s, .15), (throat * .8 * c, throat * .8 * s, .36)], .15), exit_ * .055, 'hose' if a else 'red', 6)

R = 1.28; OFF = 3.27
def booster():
    """Its axis is the middle, +x looks away from the tank."""
    lathe([(0, 1.62), (.9, 1.6), (R - .04, 1.55)][::1], 32, 'grille')
    nose = [(R * math.sqrt(max(0, 1 - ((z - 15.1) / 2.95) ** 1.9)), z) for z in (15.1, 15.5, 15.9, 16.3, 16.7, 17.1, 17.45, 17.7, 17.88, 17.98)]; lathe([(R + .1, 1.5), (R + .1, 1.62), (R, 2.3), (R, 8), (R, 15.1)] + nose[1:] + [(0, 18.05)], 48, 'booster', True, -PI / 2 - 0)
    for z, h, o in ((1.5, .16, .15), (2.62, .14, .06), (5.16, .1, .035), (13.6, .12, .05), (14.26, .1, .07), (15.04, .1, .07), (16.3, .05, .02)): ring(R if z > 2.3 else R + .02, z, h, o)
    bolts(R + .06, 2.69, 28); bolts(R + .05, 13.66, 28)
    lathe([(.05, 18.0), (.05, 18.12), (.02, 18.2), (.018, 19.0), (0, 19.05)], 8, 'steel')
    bell(0, 0, 1.45, .88, .3, 1.42)
    for a in range(4):
        q = PI / 4 + a * PI / 2; bell(.98 * math.cos(q), .98 * math.sin(q), 1.45, .21, .08, .62, 16, 1)
        with at(spin(a * PI / 2), move(.98, 0, 1.2)): lathe([(0, -.3), (.14, -.24), (.2, -.1), (.2, .12), (.12, .26), (0, .3)], 14, 'foil' if a % 2 else 'red')
        tube(bend([(.98 * math.cos(q), .98 * math.sin(q), 1.55), (.6 * math.cos(q + .3), .6 * math.sin(q + .3), 1.35), (.3 * math.cos(q + .6), .3 * math.sin(q + .6), 1.6)], .1), .04, 'hose', 6)
    for s in (-1, 1):
        # fins on which it stands, with a line of light along the edge
        with at(spin(s * .86)):
            fin = [(R - .05, 1.75), (1.95, .18), (2.42, .18), (2.42, 1.15), (R + .5, 3.6), (R - .05, 4.9)]; slab(fin, .17, 'plates', .035); slab([(1.9, .0), (2.5, .0), (2.5, .2), (1.9, .2)], .46, 'steel', .03)
            for y in (-.1, .1): tube([(2.28, y, .4), (2.28, y, 1.08), (R + .43, y, 3.42), (R + .05, y, 4.5)], .022, 'light', 5)
            slab([(R - .02, 2.0), (R + .34, 1.35), (R + .34, 3.5), (R - .02, 4.3)], .24, 'hazard', .02); box(R + .2, 0, 3.0, .34, .34, .5, 'boxes', .03, True)
        # cable duct and pipes
        with at(spin(s * 1.28)):
            box(R + .05, 0, 8.3, .17, .3, 10.4, 'plates', .03)
            for k in range(9): box(R + .07, 0, 3.5 + k * 1.2, .2, .36, .09, 'steel', .015)
        for k, (w, r, area) in enumerate(((1.5, .05, 'steel'), (1.6, .035, 'red'), (1.68, .05, 'hose'))):
            c, n = math.cos(s * w), math.sin(s * w); q = R + .075; tube(bend([(R * .96 * c, R * .96 * n, 3.1 + k * .3), (q * c, q * n, 3.1 + k * .3), (q * c, q * n, 13.0 - k * .35), (R * .96 * c, R * .96 * n, 13.0 - k * .35)], .08), r, area, 7)
            for h in range(5): z = 4.4 + h * 2; box((R + .05) * c, (R + .05) * n, z, .1, .1, .07, 'steel', .01)
        # steering flaps of wire
        with at(spin(s * .98), move(R + .1, 0, 12.55)): box(0, 0, 0, .12, .92, 1.0, 'grille', .03); box(-.02, 0, -.62, .22, .3, .24, 'red', .03); [box(.0, y, 0, .17, .05, 1.06, 'steel', .012) for y in (-.47, .47)]
        # arms to the tank
        for z in (3.2, 13.3): tube([(-.75, s * 1.02, z), (-OFF + 1.2, s * 1.5, z + .5)], .075, 'red', 8); tube([(-.75, s * 1.02, z + 1.05), (-OFF + 1.2, s * 1.5, z + .5)], .06, 'steel', 8); box(-.72, s * 1.08, z + .5, .3, .22, 1.4, 'steel', .03)
    for k in range(14):
        w = random.choice((-1, 1)) * random.uniform(.5, .78); z = random.uniform(5.6, 11.6)
        with at(spin(w), move(R + .03, 0, z)): h = random.uniform(.18, .5); box(0, 0, 0, random.uniform(.08, .18), random.uniform(.14, .3), h, random.choice(['boxes', 'boxes', 'plates', 'grille', 'red']), .015, True)
    for s in (-1, 1): tube([(R * math.cos(s * .37) + .03, R * math.sin(s * .37), 5.4), (R * math.cos(s * .37) + .03, R * math.sin(s * .37), 13.5)], .03, 'steel', 6)

C = 1.98; Z = 16.6
def core():
    for k in range(6): z = 1.5 + k * 2.52; lathe([(C - .05, z), (C - .05, z + 1.26), (C - .05, z + 2.52)], 48, 'foil'); ring(C - .05, z + 2.44, .16, .07)
    lathe([(0, 1.5), (C - .05, 1.5)], 32, 'grille'); ring(C - .05, 1.42, .3, .1); bolts(C + .04, 1.57, 28)
    bell(0, 0, 1.45, .62, .22, 1.3)
    for a in range(4): q = PI / 4 + a * PI / 2; bell(1.3 * math.cos(q), 1.3 * math.sin(q), 1.45, .48, .17, 1.15, 30)
    for a in range(4): # what runs up between the boosters
        with at(spin(PI / 4 + a * PI / 2)):
            box(C + .04, 0, 8.9, .2, .34, 14.2, 'plates', .03); [box(C + .07, 0, 2.6 + k * 1.4, .24, .42, .1, 'steel', .015) for k in range(10)]
            for s in (-1, 1):
                tube(bend([(C - .1, s * .36, 2.2), (C + .06, s * .36, 2.2), (C + .06, s * .36, 15.9), (C - .1, s * .36, 15.9)], .1), .065, 'steel' if s > 0 else 'red', 8)
                tube(bend([(C - .12, s * .58, 2.6), (C + .02, s * .58, 2.6), (C + .02, s * .58, 15.4), (C - .12, s * .58, 15.4)], .1), .035, 'hose', 6)
            tube([(C + .155, 0, 2.3), (C + .155, 0, 15.9)], .024, 'light', 5)
    L = lambda f: 2.6 + f * 1.5; line = [(C + .1, 0), (C + .1, .12), (C, .24), (C, 1.32), (C - .05, 1.42), (C - .05, 2.56)]
    for f in range(4): line += [(C + .12, L(f)), (C + .12, L(f) + .18), (C, L(f) + .24)]
    line += [(C, 7.34), (C - .05, 7.4), (C - .05, 8.62), (C, 8.7), (C, 11.55), (C + .05, 11.6), (C + .05, 12.16), (C + .12, 12.24), (C + .12, 12.42), (C - .2, 12.5)]; lathe([(r, z + Z) for r, z in line], 84, 'core', True, z0=Z)
    for z in (1.36, 2.52, 7.3, 8.66): ring(C - .03, Z + z - .03, .07, .05, 56)
    ring(C, Z - .12, .18, .16, 64); bolts(C + .14, Z - .03, 28); bolts(C + .1, Z + 12.33, 28)
    n = 14; step = 2 * PI / n; w = size('core')[0] / 7 - .3; h = .96
    for f in range(3):
        for i in range(n):
            with at(spin((i + .5) * step), move(C, 0, Z + L(f) + .36)):
                for s in (-1, 1): box(.015, s * (w / 2 + .035), h / 2, .09, .05, h + .1, 'steel', .012)
                box(.015, 0, h + .03, .09, w + .12, .05, 'steel', .012); box(.05, 0, -.03, .17, w + .14, .05, 'steel', .012)
                if (i * 5 + f * 3) % 7 == 1: box(.13, .1, -.2, .24, .42, .24, 'grille', .02); tube(bend([(.05, -.1, -.2), (.08, -.24, -.2), (.03, -.24, -.34)], .04), .018, 'hose', 5)
            with at(spin(i * step), move(C + .03, 0, Z + L(f) + .84)): box(0, 0, 0, .09, .12, 1.26, 'plates', .025)
    # the balcony from which everything is announced: a floor, a rail, a desk with too many microphones
    with at(spin(step * .5), move(0, 0, Z + L(1) + .2)):
        r0, r1 = C - .05, C + .78; a = .42; arc = lambda r, t: (r * math.cos(t), r * math.sin(t)); m = 10
        for i in range(m):
            p, q = -a + 2 * a * i / m, -a + 2 * a * (i + 1) / m
            for z, up in ((.0, True), (-.12, False)): f4 = [(*arc(r0, p), z), (*arc(r1, p), z), (*arc(r1, q), z), (*arc(r0, q), z)]; t = [uv('grille' if up else 'plates', .2 + i * .1, .05), uv('grille' if up else 'plates', .2 + i * .1, .8), uv('grille' if up else 'plates', .3 + i * .1, .8), uv('grille' if up else 'plates', .3 + i * .1, .05)]; face(f4 if up else f4[::-1], t if up else t[::-1])
            face([(*arc(r1, p), -.12), (*arc(r1, q), -.12), (*arc(r1, q), 0), (*arc(r1, p), 0)], [uv('hazard', .2 + i * .18, .05), uv('hazard', .38 + i * .18, .05), uv('hazard', .38 + i * .18, .3), uv('hazard', .2 + i * .18, .3)])
        for s in (-1, 1): face([(*arc(r0, s * a), -.12), (*arc(r1, s * a), -.12), (*arc(r1, s * a), 0), (*arc(r0, s * a), 0)][::s], [uv('plates', .1, .1), uv('plates', .9, .1), uv('plates', .9, .2), uv('plates', .1, .2)][::s]); tube([(*arc(C - .1, s * a * .8), -.85), (*arc(r1 - .1, s * a * .8), -.14)], .045, 'red', 7)
        for z, r in ((.62, .03), (.42, .014), (.24, .014)): tube([(*arc(r0, -a * .98), z)] + [(*arc(r1 - .04, -a * .98 + 2 * a * .98 * i / 12), z) for i in range(13)] + [(*arc(r0, a * .98), z)], r, 'light' if r > .02 else 'steel', 6)
        for i in range(9): t = -a * .98 + 2 * a * .98 * i / 8; tube([(*arc(r1 - .04, t), 0), (*arc(r1 - .04, t), .62)], .016, 'steel', 5)
        box(C + .5, 0, .24, .2, .34, .48, 'red', .025); box(C + .5, 0, .5, .3, .42, .04, 'plates', .01)
        for i in range(6): y = (i - 2.5) * .06; tube(bend([(C + .5, y, .5), (C + .5, y, .6 + .02 * (i % 3)), (C + .4, y * .7, .68 + .02 * (i % 3))], .04, 3), .006, 'hose', 4); box(C + .39, y * .7, .69 + .02 * (i % 3), .07, .03, .03, ['red', 'foil', 'hose', 'steel'][i % 4], .008)
    # a rim around each ballot, dishes, aerials, thrusters for steering
    for k in range(4):
        q = PI / 4 + k * PI / 2; r = 1.1; tube([((C + .02) * math.cos(q + r * math.cos(t) / C), (C + .02) * math.sin(q + r * math.cos(t) / C), Z + 10.05 + r * math.sin(t)) for t in (2 * PI * i / 32 for i in range(33))], .045, 'steel', 6, False)
        with at(spin(k * PI / 2), move(C, 0, Z + 10.3)):
            box(.06, 0, 0, .22, .44, .5, 'boxes', .04, True)
            for s in (-1, 1):
                with at(move(.1, s * .22, 0), spin(-s * PI / 2, 'X')): lathe([(.05, 0), (.07, .05), (.12, .2)], 12, 'steel'); lathe([(.1, .2), (.05, .05), (0, .04)], 12, 'steel')
            with at(move(.1, 0, .25)): lathe([(.05, 0), (.07, .05), (.12, .2)], 12, 'steel'); lathe([(.1, .2), (.05, .05), (0, .04)], 12, 'steel')
            box(.05, 0, -.75, .14, .3, .6, 'plates', .03); tube([(.1, .0, -1.0), (.34, .0, -.95), (.36, 0, .0 - .5)], .014, 'steel', 5)
    for k, s in ((.9, .42), (3.9, .3)):
        with at(spin(k), move(C, 0, Z + 9.0)):
            tube(bend([(-.05, 0, 0), (.3, 0, 0), (.42, 0, .22)], .1), .04, 'steel', 7)
            with at(move(.45, 0, .3), spin(.95, 'Y')): lathe([(.03, 0), (s * .5, .04), (s * .85, .13), (s, .22)], 24, 'plates'); lathe([(s, .22), (s * .83, .15), (s * .48, .06), (0, .025)], 24, 'steel'); [tube([(s * .8 * math.cos(t), s * .8 * math.sin(t), .14), (0, 0, .45)], .009, 'steel', 4) for t in (0, 2.1, 4.2)]; lathe([(.05, .42), (.05, .5), (0, .52)], 8, 'red')
    lathe([(C + .125, Z + 12.28), (C + .125, Z + 12.38)], 64, 'light')
CAP = {'y': 29.1, 'r': 1.9, 'high': 2.35}
def rim(y): return CAP['r'] * math.sqrt(max(0, 1 - (max(0, y) / CAP['high'] * .97) ** 2.3))
def dome():
    with at(move(0, 0, CAP['y'])):
        lathe([(C - .1, -.02), (C - .1, .06), (1.9, .08), (1.9, .14), (1.8, .14), (1.8, .03), (0, .03)], 48, 'steel'); top = 2.2
        for i in range(16): a = 2 * PI * i / 16; tube([(rim(y) * math.cos(a), rim(y) * math.sin(a), y) for y in [top * (1 - (1 - t / 7) ** 1.6) for t in range(8)]], .024, 'steel', 4)
        for y in (.42, .84, 1.24, 1.6, 1.88): lathe([(rim(y) - .012, y - .012), (rim(y) + .014, y), (rim(y) - .012, y + .014)], 48, 'steel')
        ring(rim(top) - .05, top - .03, .1, .07, 24); lathe([(.12, .03), (.14, .4), (.24, .85), (.46, 1.2), (.78, 1.46), (.8, 1.5), (0, 1.5)], 20, 'steel'); lathe([(.805, 1.46), (.805, 1.5)], 32, 'light')
        for s in (0, PI): # two ways up, wound into each other
            n = 36; a = lambda i: s + i / n * 2.6 * PI; y = lambda i: .1 + 1.3 * i / n; o = lambda i: rim(y(i) + .12) - .1
            for i in range(n):
                for z, up in ((0, True), (-.035, False)): p = [(r * math.cos(a(k)), r * math.sin(a(k)), y(k) + z) for k, r in ((i, o(i) - .3), (i, o(i)), (i + 1, o(i + 1)), (i + 1, o(i + 1) - .3))]; t = [uv('grille', .1 + i % 20 * .14, .1), uv('grille', .1 + i % 20 * .14, .4), uv('grille', .24 + i % 20 * .14, .4), uv('grille', .24 + i % 20 * .14, .1)]; face(p if up else p[::-1], t if up else t[::-1])
            tube([((o(i) - .3) * math.cos(a(i)), (o(i) - .3) * math.sin(a(i)), y(i) + .13) for i in range(n + 1)], .013, 'light', 4)
        lathe([(.1, top), (.1, top + .16), (.04, top + .24), (.028, top + .9), (.016, top + 1.2), (0, top + 1.24)], 10, 'steel'); lathe([(.06, top + .62), (.075, top + .68), (.06, top + .74)], 10, 'light')
with at(move(OFF, 0, 0)): booster()
own = len(F); core(); dome()

bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
import bmesh
from mathutils.bvhtree import BVHTree
def mesh(name, faces, uvs):
    """One of the two shapes: the booster is in the file once, and the game sets it up four times."""
    used = sorted({i for f in faces for i in f}); new = {i: k for k, i in enumerate(used)}; me = bpy.data.meshes.new(name); me.from_pydata([V[i][:] for i in used], [], [tuple(new[i] for i in f) for f in faces]); me.uv_layers.new(name='uv').data.foreach_set('uv', np.array(uvs, np.float32).ravel())
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.0005); bmesh.ops.dissolve_degenerate(b, dist=.0005, edges=b.edges); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(me); b.free(); me.validate(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38)); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.select_set(True); return o
cut = sum(len(f) for f in F[:own]); parts = [mesh('booster', F[:own], T[:cut]), mesh('core', F[own:], T[cut:])]; bpy.context.view_layer.objects.active = parts[1]
# how deep each corner lies between the others: rays into the half of space in front of it, with all four boosters around
pts, tri = [], []
for o, turns in ((parts[0], 4), (parts[1], 1)):
    for k in range(turns): n = len(pts); pts += [spin(k * PI / 2) @ v.co for v in o.data.vertices]; tri += [tuple(n + i for i in p.vertices) for p in o.data.polygons]
tree = BVHTree.FromPolygons(pts, tri, all_triangles=True); RAYS = [Vector((math.sqrt(q) * math.cos(i * 2.39996), math.sqrt(q) * math.sin(i * 2.39996), math.sqrt(1 - q))) for i in range(20) for q in ((i + .5) / 20,)]; FAR = 1.3
for o in parts:
    me = o.data; k = np.ones((len(me.vertices), 4), np.float32)
    for v in me.vertices:
        m = v.normal.to_track_quat('Z', 'X').to_matrix(); start = v.co + v.normal * .012; lost = 0
        for r in RAYS:
            d = tree.ray_cast(start, m @ r, FAR)[3]
            if d is not None: lost += 1 - (d / FAR) ** .7
        k[v.index, :3] = max(0, 1 - lost / len(RAYS))
    ao = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); ao.data.foreach_set('color', k.ravel()); me.color_attributes.active_color = ao; me.color_attributes.render_color_index = 0; print('AO', o.name, k[:, 0].min(), k[:, 0].mean(), len(me.polygons), 'triangles', len(me.vertices), 'corners')
mat = bpy.data.materials.new('rocket'); mat.use_nodes = True; [o.data.materials.append(mat) for o in parts]; N, L = mat.node_tree.nodes, mat.node_tree.links; main = N['Principled BSDF']
def pic(name, srgb): i = bpy.data.images.load(os.path.join(SKIN, f'hull_{name}.png')); i.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; t = N.new('ShaderNodeTexImage'); t.image = i; return t
c, s, m = pic('c', True), pic('n', False), pic('m', False); part = N.new('ShaderNodeSeparateColor'); bump = N.new('ShaderNodeNormalMap'); L.new(c.outputs[0], main.inputs['Base Color']); L.new(m.outputs[0], part.inputs[0]); L.new(part.outputs[1], main.inputs['Roughness']); L.new(part.outputs[2], main.inputs['Metallic']); L.new(s.outputs[0], bump.inputs['Color']); L.new(bump.outputs[0], main.inputs['Normal'])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_image_format='WEBP', export_image_quality=84, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
def pack(path):
    """The same file with whole numbers in place of floats: places in steps of a millimetre, directions in a byte, and no more corners than 16 bits can count."""
    import json, struct
    raw = open(path, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + n]); old = raw[28 + n:]; out = bytearray(); views, accs = [], []
    def read(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; return np.frombuffer(old, t, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    def view(b, **more): out.extend(b'\0' * (-len(out) % 4)); views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(b), **more}); out.extend(b); return len(views) - 1
    def put(a, kind, comp, **more): accs.append({'bufferView': view(a.tobytes(), target=34963 if kind == 'SCALAR' else 34962, **({} if kind == 'SCALAR' else {'byteStride': a.strides[0]})), 'componentType': comp, 'count': len(a), 'type': kind, **more}); return len(accs) - 1
    for m in j['meshes']:
        q = m['primitives'][0]; A = q['attributes']; P, N_, U, C_ = (read(A[k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0')); I = read(q['indices'])[:, 0]; assert len(P) < 65536, len(P)
        four = lambda a, t: np.c_[a, np.zeros(len(a))].astype(t); mm = four((P * 1000).round(), '<i2'); depth = C_[:, 0].astype(float) / (1 if C_.dtype.kind == 'f' else np.iinfo(C_.dtype).max)
        q['attributes'] = {'POSITION': put(mm, 'VEC3', 5122, min=[int(x) for x in mm[:, :3].min(0)], max=[int(x) for x in mm[:, :3].max(0)]), 'NORMAL': put(four((N_ * 127).round(), 'i1'), 'VEC3', 5120, normalized=True), 'TEXCOORD_0': put((U.clip(0, 1) * 65535).round().astype('<u2'), 'VEC2', 5123, normalized=True), 'COLOR_0': put(np.repeat((depth * 255).round()[:, None], 4, 1).astype('u1'), 'VEC4', 5121, normalized=True)}; q['indices'] = put(I.astype('<u2'), 'SCALAR', 5123)
    for i in j['images']: v = j['bufferViews'][i['bufferView']]; i['bufferView'] = view(old[v['byteOffset']:v['byteOffset'] + v['byteLength']])
    for x in j['nodes']: x['scale'] = [.001] * 3
    for k in ('extensionsUsed', 'extensionsRequired'): j[k] = [*j.get(k, []), 'KHR_mesh_quantization']
    out.extend(b'\0' * (-len(out) % 4)); j['accessors'], j['bufferViews'], j['buffers'] = accs, views, [{'byteLength': len(out)}]; t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4); open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(out)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
pack(OUT); print('ROCKET', os.path.getsize(OUT))
if SEE:
    scene.world = bpy.data.worlds.new('w')
    for k in (1, 2, 3): q = parts[0].copy(); q.rotation_euler.z = k * PI / 2; scene.collection.objects.link(q)
    light = N.new('ShaderNodeSeparateColor'); mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 4; L.new(s.outputs[0], light.inputs[0]); L.new(light.outputs[2], mul.inputs[0]); L.new(c.outputs[0], main.inputs['Emission Color']); L.new(mul.outputs[0], main.inputs['Emission Strength'])
    flat = N.new('ShaderNodeCombineColor'); L.new(light.outputs[0], flat.inputs[0]); L.new(light.outputs[1], flat.inputs[1]); flat.inputs[2].default_value = 1; L.new(flat.outputs[0], bump.inputs['Color'])
    w = scene.world; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.12, .14, .3, 1); scene.view_settings.view_transform = 'AgX'; scene.render.engine = 'BLENDER_EEVEE'
    for e, col, where in ((9000, (1, .85, .7), (14, -14, 10)), (7000, (.2, .7, 1), (-16, -8, 22)), (7000, (1, .25, .7), (12, 16, 20)), (2500, (1, .9, .8), (6, -9, 28))): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = col; l.size = 5; q = bpy.data.objects.new('l', l); q.location = where; q.rotation_euler = (Vector((0, 0, 14)) - Vector(where)).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(q)
    cam = bpy.data.cameras.new('c'); q = bpy.data.objects.new('c', cam); scene.collection.objects.link(q); scene.camera = q
    for name, eye, to, lens, x, y in (('all', (34, -34, 12), (0, 0, 16.3), 42, 700, 1300), ('tail', (8.5, -7.5, 1.2), (.4, 0, 2.6), 30, 1300, 900), ('mid', (6.5, -4.5, 21.5), (0, 0, 21.3), 30, 1300, 1000), ('tip', (3.9, -5.6, 31), (0, 0, 29.4), 32, 1300, 1000), ('side', (8, -3, 9.5), (2.4, 0, 9), 28, 1000, 1300)):
        q.location = eye; cam.lens = lens; q.rotation_euler = (Vector(to) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); scene.render.resolution_x, scene.render.resolution_y = x, y; scene.render.filepath = os.path.join(SEE[0], f'schiff-{name}.png'); bpy.ops.render.render(write_still=True)
