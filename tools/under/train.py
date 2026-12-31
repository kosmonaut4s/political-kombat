"""
The train below the city: a car for the middle and one for the ends, with everything one sees in it, and one leaf of its doors. Built only in Blender; nothing was loaded.

  blender --background --factory-startup --python tools/under/train.py -- <work> show       pictures of the model
  blender --background --factory-startup --python tools/under/train.py -- <work> <assets>    train.glb

Places are those of the game: x to its left, y up from the floor of the hall, z ahead, in metres. The measures are those of CAR in src/world/under/trains.ts: whoever stands or sits in it is held by them.
"""
import math, sys
from pathlib import Path
import bpy
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'blender'))
import kit
from kit import KIND, PARTS, box, look, pack, patch, spin, tube, turn

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, WHAT = Path(argv[0]).resolve(), argv[1]; SHOW = WHAT == 'show'; WORK.mkdir(parents=True, exist_ok=True)
KIND.update(paint=0, dark=1, metal=2, rubber=3, cloth=4, trim=5, glass=6, eye=7, neon=8, line=9, sign=10, plan=11, floor=12, lamp=13, roof=14, edge=15, screen=16)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for a in (('paint', (.85, .48, .02), .3, .1), ('dark', (.02, .021, .026), .3, .3), ('metal', (.42, .43, .46), .3, 1), ('rubber', (.012, .012, .014), .7, 0), ('cloth', (.05, .07, .16), .8, 0), ('trim', (.42, .44, .48), .5, 0), ('eye', (.9, .95, 1), .3, 0, 9), ('neon', (.7, .2, 1), .4, 0, 7), ('line', (.7, .2, 1), .4, 0, 4),
          ('sign', (1, .6, .15), .4, 0, 2), ('plan', (.2, .5, 1), .4, 0, 1.2), ('floor', (.05, .05, .06), .35, 0), ('lamp', (1, .93, .82), .4, 0, 5), ('roof', (.09, .09, .1), .6, .2), ('edge', (.2, 1, .5), .4, 0, 4), ('screen', (.1, .6, 1), .4, 0, 2)): look(*a)
look('glass', (.02, .03, .04), .03, 0); kit.LOOK['glass'].node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .2

# ---------- the measures of the game ----------
LOW, LONG, INNER, DOORS, GAP, CAB, BENCH, PITCH = .95, 8.1, 1.27, (-5.1, 0, 5.1), .75, 6.35, .45, 16.7
HEAD = 7.35                                # where the nose of the first car begins
SILL, WIN0, WIN1, OVER = .93, 1.80, 2.64, 2.96   # heights: where the paint begins, the windows, the top of the doors
X = lambda y: 1.38 - (.085 * ((y - 1.95) / 1.05) ** 2 if y > 1.95 else 0) - (.07 * ((1.15 - y) / .55) ** 2 if y < 1.15 else 0)
def prof(u, r=0.0):
    """The outside, across: `u` is the height up to 3 m, and from there on 3 to 4 the bend over the roof to its middle."""
    if u <= 3: return X(u) + r, u
    t = (u - 3) * math.pi / 2; c, s = math.cos(t), math.sin(t); return (1.295 + r) * max(0, c) ** .8, 3.0 + (.46 + r) * max(0, s) ** .92
mirror = lambda p: (-p[0], p[1], p[2])
def both(f, u, v, mat, move, n=(4, 4), **k):
    """On both sides."""
    patch(f, u, v, mat, move, n=n, **k); patch(lambda a, b: mirror(f(-a, b)), (-u[1], -u[0]), v, mat, move, n=n, **k)
shell = lambda r=0.0: lambda u, z: (*prof(u, r), z)
def side(u, z, mat, move, n=None, r=0.0, **k): both(shell(r), u, z, mat, move, n=n or (max(2, round((u[1] - u[0]) * 6)), 2), **k)

# the nose: a cut through it is a rounded box that gets shorter to the top; `a` goes from 0 on the left over 1 in the middle to 2
DEEP = lambda y: .92 - (.42 * ((y - 1.45) / 1.95) ** 2 if y > 1.45 else .10 * ((1.45 - y) / .85) ** 2)
def nose(u, a, r=0.0):
    if a > 1: return mirror(nose(u, 2 - a, r))
    x, y = prof(u, r); t = a * math.pi / 2; c, s = max(0, math.cos(t)), max(0, math.sin(t)); return x * c ** .62, y, HEAD + (DEEP(y) + r) * s ** .8 * (1 - .75 * max(0, u - 3))
def face(u, a, mat, move, n=(6, 12), r=0.0, **k): patch(lambda p, q: nose(p, q, r), u, a, mat, move, n=n, **k)


def outside(m, end):
    F = kit.FINE; z1 = HEAD if end else 8.0; segs = [(-8.0, DOORS[0] - GAP - .06), (DOORS[0] + GAP + .06, DOORS[1] - GAP - .06), (DOORS[1] + GAP + .06, DOORS[2] - GAP - .06), (DOORS[2] + GAP + .06, z1)]
    for a, b in segs:
        side((.62, SILL - .02), (a, b), 'dark', m, t=.03); side((SILL, 1.70), (a, b), 'paint', m, n=(6, 3)); side((1.70, WIN0), (a, b), 'dark', m); side((WIN1, 2.74), (a, b), 'dark', m); side((2.74, OVER), (a, b), 'paint', m)
        k = 1 if b - a < 2.4 else 2; w = (b - a) / k
        for i in range(k):
            p, q = a + i * w, a + (i + 1) * w; g = (p + (.07 if i else .10), q - (.07 if i < k - 1 else .10)); side((WIN0, WIN1), (p, g[0]), 'dark', m, gap=0); side((WIN0, WIN1), (g[1], q), 'dark', m, gap=0)
            side((WIN0, WIN1), g, 'glass', m.replace('body', 'glass') if F else m, r=-.012, gap=0, t=0, n=(5, 2))
        for s in (1, -1): tube([(s * (X(SILL) + .004), SILL - .012, a), (s * (X(SILL) + .004), SILL - .012, b)], .012, 'neon', m, n=6)
    for d in DOORS:
        for e in (-1, 1): both(lambda x, y, d=d, e=e: (X(x) + .006, x, d + e * (GAP + .03) + .03 * y), (.70, OVER), (-1, 1), 'dark', m, gap=0, n=(6, 1), t=.10)
        for s in (1, -1): box((s * 1.32, SILL - .008, d), (.13, .05, GAP * 2), 'metal', m, by=.004); box((s * 1.33, .77, d), (.05, .28, GAP * 2 + .1), 'dark', m, by=.004)
    # above the doors: where they run, a line of light, and the roof
    side((OVER, 3.06), (-8.0, z1), 'dark', m, n=(3, 4)); side((3.08, 3.42), (-8.0, z1), 'roof', m, n=(5, 4))
    patch(lambda u, z: (*prof(u), z) if u <= 4 else mirror((*prof(8 - u), z)), (3.42, 4.58), (-8.0, z1), 'roof', m, n=(10, 4))
    for s in (1, -1): tube([(s * prof(3.07, .006)[0], prof(3.07, .006)[1], z) for z in (-8.0, 0, z1)], .011, 'neon', m, n=6)
    for z in ((-3.4, 2.9), (3.1, 2.9)):
        box((0, 3.50, z[0]), (1.34, .17, z[1]), 'roof', m, by=.03)
        if F:
            for i in range(7): box((0, 3.592, z[0] - .9 + .3 * i), (1.0, .02, .12), 'dark', m, by=.004)
    # ---------- what carries it ----------
    for e in (-1, 1):
        for s in (1, -1): box((s * .98, .56, e * 5.6), (.11, .20, 2.5), 'dark', m, by=.02); box((s * 1.10, .42, e * 5.6), (.20, .05, .9), 'metal', m, by=.01)
        box((0, .62, e * 5.6), (1.8, .16, .5), 'dark', m, by=.02)
        for w in (-.95, .95):
            tube([(-.8, .50, e * 5.6 + w), (.8, .50, e * 5.6 + w)], .07, 'metal', m, n=8)
            for s in (1, -1): spin([(0, .07), (.26, .07), (.34, .055), (.36, .05), (.36, -.05), (.385, -.052), (.385, -.075), (0, -.075)], 'metal', (s * .72, .50, e * 5.6 + w), m, axis=(s, 0, 0), n=26); box((s * .98, .52, e * 5.6 + w), (.20, .22, .24), 'metal', m, by=.03)
    for x, z, w, l in ((.62, -2.4, 1.1, 2.0), (-.62, -2.2, 1.1, 2.6), (.62, .3, 1.1, 2.4), (-.62, .9, 1.1, 2.0), (.62, 2.7, 1.1, 1.6), (-.62, 3.0, 1.1, 1.5)): box((x, .62, z), (w, .42, l), 'dark', m, by=.03)
    box((0, .86, (z1 - 8.0) / 2), (2.5, .10, z1 + 8.0), 'dark', m, by=0)
    # ---------- its ends: folds that reach to the next car ----------
    for e in (-1,) if end else (-1, 1):
        patch(lambda x, y, e=e: (prof(x)[0] * y * e, prof(x)[1], e * 8.0), (.80, 3.999), (-1, 1), 'dark', m, gap=0, t=0, n=(16, 2))
        for i in range(6 if F else 1):
            w, h, z = .86 - .035 * (i % 2), 3.10 - .035 * (i % 2), 8.0 + (i + .5) * (.345 / (6 if F else 1)); t = .345 / (6 if F else 1)
            for s in (1, -1): box((s * w, (LOW + h) / 2, e * z), (.10, h - LOW, t), 'rubber', m, by=.012)
            box((0, h, e * z), (2 * w + .1, .10, t), 'rubber', m, by=.012); box((0, .88, e * z), (2 * w + .1, .10, t), 'rubber', m, by=0)
    if end: front(m)


def front(m):
    F = kit.FINE; L = 20 if F else 8
    face((.62, SILL - .02), (0, 2), 'dark', m, n=(3, 2 * L), t=.03); face((SILL, 1.50), (0, 2), 'paint', m, n=(5, 2 * L)); face((1.50, 1.62), (0, 2), 'dark', m, n=(2, 2 * L))
    for a in ((0, .20), (1.80, 2)): face((1.62, 3.0), a, 'paint', m, n=(9, 4))
    for a in ((.20, .27), (1.73, 1.80)): face((1.62, 2.98), a, 'dark', m, n=(9, 2), gap=.004)
    face((2.68, 2.98), (.27, 1.73), 'dark', m, n=(4, L), gap=.004); face((1.62, 2.68), (.27, 1.73), 'glass', m.replace('body', 'glass') if F else m, n=(9, L), t=0, gap=0, r=-.01)
    face((3.0, 3.42), (0, 2), 'paint', m, n=(5, 2 * L)); face((3.42, 3.995), (0, 2), 'roof', m, n=(6, 2 * L))
    # where it goes: its name over the pane, and the number of the line beside it
    face((2.72, 2.94), (.42, 1.58), 'sign', m, n=(2, L), t=0, gap=0, r=.004, uv=lambda p: (.5 + p[0] / 2.2, (p[1] - 2.72) / .22))
    # a line of light around the pane, two eyes on each side, the coupling
    ring = [(1.56, .235 + (1.765 - .235) * i / 24) for i in range(25)] + [(1.56 + (3.0 - 1.56) * i / 10, 1.765) for i in range(1, 11)] + [(3.0, 1.765 - (1.765 - .235) * i / 24) for i in range(1, 25)] + [(3.0 - (3.0 - 1.56) * i / 10, .235) for i in range(1, 11)]
    tube([nose(u, a, .008) for u, a in ring], .013, 'neon', m, n=6)
    tube([nose(SILL - .012, 2 * i / 24, .004) for i in range(25)], .012, 'neon', m, n=6)
    for f in (lambda a: a, lambda a: 2 - a):
        tube([nose(1.30, f(.20 + .40 * i / 8), .006) for i in range(9)], .030, 'eye', m, n=8); tube([nose(1.19, f(.24 + .26 * i / 6), .004) for i in range(7)], .012, 'eye', m, n=6)
    box((0, .58, 8.12), (.36, .26, .42), 'metal', m, by=.04); box((0, .58, 8.34), (.44, .34, .08), 'dark', m, by=.02); box((0, .40, 7.98), (1.7, .14, .10), 'dark', m, by=.03)
    if not F: return
    # ---------- the place of the driver ----------
    box((0, 1.45, 7.72), (2.0, .08, .55), 'dark', m, by=.03, m=turn(.22, (1, 0, 0))); box((0, 1.15, 7.86), (2.1, .55, .30), 'trim', m, by=.02)
    for x in (-.55, -.1, .35): box((x, 1.60, 7.80), (.38, .22, .02), 'dark', m, by=.006, m=turn(.5, (1, 0, 0))); box((x, 1.603, 7.786), (.35, .19, .006), 'screen', m, by=0, m=turn(.5, (1, 0, 0)), uv=lambda p, x=x: (.5 + (p[0] - x) / .35, .5 + (p[1] - 1.6) / .19))
    box((.30, 1.36, 6.95), (.50, .12, .48), 'cloth', m, by=.04); box((.30, 1.72, 6.70), (.48, .66, .11), 'cloth', m, by=.04, m=turn(-.12, (1, 0, 0))); box((.30, 1.13, 6.95), (.14, .36, .14), 'metal', m, by=.01)


def seat(m, s, z, w):
    """One place on the bench of the side `s`; its hips are held by CAR.bench."""
    F = kit.FINE; N = 5 if F else 2; o = s * (INNER - .02)
    def cushion(u, v): a = (v - .5) * 2; return (o - s * (.05 + .42 * u)) if s > 0 else (o - s * (.05 + .42 * (1 - u))), LOW + .46 - .009 * (1 - abs(a) ** 3) - .05 * (max(0, (u if s > 0 else 1 - u) - .8) / .2) ** 2, z + (v - .5) * (w - .02)
    def back(u, v): a = (v - .5) * 2; h = u if s < 0 else 1 - u; return o - s * (.085 - .05 * h + .02 * abs(a) ** 3), LOW + .48 + .40 * h, z + (v - .5) * (w - .02)
    patch(lambda u, v: cushion(1 - u, v), (0, 1), (0, 1), 'cloth', m, gap=0, t=.06, n=(N, N), by=.012); patch(back, (0, 1), (0, 1), 'cloth', m, gap=0, t=.04, n=(N, N), by=.010)


def inside(m, end):
    F = kit.FINE; z0, z1 = -7.98, CAB if end else 7.98; segs = [(z0, DOORS[0] - GAP), (DOORS[0] + GAP, DOORS[1] - GAP), (DOORS[1] + GAP, DOORS[2] - GAP), (DOORS[2] + GAP, z1)]
    box((0, LOW - .015, (z0 + z1) / 2), (2.54, .03, z1 - z0), 'floor', m, by=0)
    def wall(y, z, mat='trim', x=INNER, n=(3, 2)):
        for s in (1, -1): patch((lambda u, v: (x, -u, v)) if s > 0 else (lambda u, v: (-x, u, v)), (-y[1], -y[0]) if s > 0 else y, z, mat, m, gap=0, t=0, n=n)
    for a, b in segs:
        wall((LOW, WIN0 - .02), (a, b)); wall((WIN1 + .02, 3.02), (a, b)); k = 1 if b - a < 2.4 else 2; w = (b - a) / k
        for i in range(k):
            p, q = a + i * w, a + (i + 1) * w; wall((WIN0 - .02, WIN1 + .02), (p, p + .13)); wall((WIN0 - .02, WIN1 + .02), (q - .13, q))
            # the depth of the wall around a window
            for s in (1, -1):
                for y in (WIN0 - .02, WIN1 + .02): box((s * 1.315, y, (p + q) / 2), (.10, .012, q - p - .2), 'metal', m, by=0)
        # the bench, what hides below it, a line of light, screens at both ends with a bar to hold
        L = b - a - .2; c = (a + b) / 2
        if L < 1: continue
        k = max(2, round(L / .52)); w = L / k
        for s in (1, -1):
            for i in range(k): seat(m, s, a + .1 + (i + .5) * w, w)
            box((s * (INNER - .17), LOW + .19, c), (.30, .38, L - .1), 'dark', m, by=.02); tube([(s * (INNER - .345), LOW + .36, a + .16), (s * (INNER - .345), LOW + .36, b - .16)], .009, 'line', m, n=6)
            for e in (a, b):
                if abs(abs(e) - 7.98) < .01 or (end and e == CAB): continue
                i = 1 if e == a else -1; z = e + i * .05; tube([(s * (INNER - BENCH - .02), LOW, z), (s * (INNER - BENCH - .02), 3.10, z)], .018, 'metal', m, n=8)
                box((s * (INNER - BENCH / 2), LOW + .98, z), (BENCH - .06, .86, .012), 'glass', m.replace('body', 'glass'), by=0); box((s * (INNER - BENCH / 2), LOW + .52, z), (BENCH - .02, .06, .03), 'metal', m, by=.006); box((s * (INNER - BENCH / 2), LOW + 1.43, z), (BENCH - .02, .03, .03), 'metal', m, by=.006)
            # over the windows: the line with all its stops, or a picture that changes
            box((s * (INNER - .012), WIN1 + .17, c), (.012, .19, min(3.0, L - .3)), 'plan', m, by=0, uv=lambda p, s=s, c=c, L=L: (.5 + s * (p[2] - c) / min(3.0, L - .3), .5 + (p[1] - WIN1 - .17) / .19))
    # over the doors: where it goes next
    for d in DOORS:
        for s in (1, -1):
            box((s * 1.20, 3.02, d), (.10, .19, 1.48), 'dark', m, by=.012, m=turn(s * .22, (0, 0, 1))); box((s * 1.146, 3.012, d), (.004, .15, 1.36), 'sign', m, by=0, m=turn(s * .22, (0, 0, 1)), uv=lambda p, s=s, d=d: (2.5 + s * (p[2] - d) / 1.36, .5 + (p[1] - 3.012) / .15))
            for e in (-1, 1): box((s * 1.30, (LOW + OVER) / 2, d + e * (GAP + .012)), (.14, OVER - LOW, .02), 'metal', m, by=0); tube([(s * 1.24, LOW + .02, d + e * (GAP + .008)), (s * 1.24, OVER - .06, d + e * (GAP + .008))], .008, 'edge', m, n=5)
    # the ceiling with two bands of light, and bars with loops to hold on to
    C = lambda x: 3.17 - .11 * (abs(x) / 1.2) ** 4
    for x in ((-1.27, -.72), (-.52, .52), (.72, 1.27)): patch(lambda u, v: (-u, C(u), v), (-x[1], -x[0]), (z0, z1), 'trim', m, gap=0, t=0, n=(5, 2))
    for s in (1, -1): patch(lambda u, v, s=s: (-u, C(u) + .008, v), (-.72, -.52) if s > 0 else (.52, .72), (z0, z1), 'lamp', m, gap=0, t=0, n=(2, 2)); box((s * .62, C(.62) - .004, (z0 + z1) / 2), (.012, .03, z1 - z0), 'metal', m, by=0)
    box((0, 3.155, (z0 + z1) / 2), (.30, .03, z1 - z0), 'dark', m, by=.006)
    for s in (1, -1):
        for a, b in segs:
            p = [(s * .62, C(.62), a + .3), (s * .62, 2.90, a + .34), (s * .62, 2.88, a + .5), (s * .62, 2.88, b - .5), (s * .62, 2.90, b - .34), (s * .62, C(.62), b - .3)]; tube(p, .015, 'metal', m, n=8)
            for i in range(max(2, round((b - a - 1.2) / .55))):
                z = a + .65 + .55 * i
                if z < b - .5: tube([(s * .62, 2.87, z), (s * .62, 2.74, z)], .010, 'rubber', m, n=5); tube([(s * .62, 2.70 + .042 * math.cos(w), z + .042 * math.sin(w)) for w in [2 * math.pi * k / 14 for k in range(15)]], .008, 'line', m, n=5)
    # the walls at the ends, with a door that stays shut, its pane, and a screen beside it
    for e in (-1, 1):
        z = z0 if e < 0 else z1
        for x, y in (((-1.27, -.42), (LOW, 3.14)), ((.42, 1.27), (LOW, 3.14)), ((-.42, .42), (LOW, 1.75)), ((-.42, .42), (2.62, 3.14))): patch(lambda u, v, e=e, z=z: (-e * u, v, z), x if e < 0 else (-x[1], -x[0]), y, 'trim', m, gap=0, t=0, n=(2, 2))
        for x in (-.43, .43): box((x, 2.03, z - e * .012), (.03, 2.16, .024), 'metal', m, by=.004)
        box((0, 2.18, z + e * .005), (.84, .87, .01), 'glass', m.replace('body', 'glass'), by=0); box((0, 1.98, z - e * .03), (.02, .22, .03), 'metal', m, by=.004)
        for x in (-.86, .86): box((x, 2.25, z - e * .012), (.62, .92, .02), 'dark', m, by=.006); box((x, 2.25, z - e * .024), (.57, .87, .006), 'screen', m, by=0, uv=lambda p, x=x, e=e: (1.5 - e * (p[0] - x) / .57, .5 + (p[1] - 2.25) / .87))


def leaf(m):
    """Half of a door on the left; its middle is 0."""
    F = kit.FINE; W = GAP / 2 - .004; g = m.replace('leaf', 'pane') if F else m; f = shell(.004)
    patch(f, (LOW + .012, 1.72), (-W, W), 'paint', m, gap=0, n=(6, 2), t=.03); patch(f, (2.70, OVER - .01), (-W, W), 'dark', m, gap=0, n=(3, 2), t=.03)
    for z in ((-W, -W + .06), (W - .06, W)): patch(f, (1.72, 2.70), z, 'dark', m, gap=0, n=(6, 1), t=.03)
    patch(shell(-.008), (1.72, 2.70), (-W + .06, W - .06), 'glass', g, gap=0, t=0, n=(6, 2))
    if not F: return
    for y, mat in (((LOW + .012, 1.72), 'trim'), ((2.70, OVER - .01), 'trim')): patch(lambda u, v: (X(-u) - .034, -u, v), (-y[1], -y[0]), (-W, W), mat, m, gap=0, t=0, n=(4, 2))
    for e in (-1, 1): tube([(X(y) + .004, y, e * (W - .012)) for y in (LOW + .05, 1.4, 1.95, 2.4, OVER - .05)], .008, 'edge', m, n=5); tube([(X(y) - .036, y, e * (W - .012)) for y in (LOW + .05, 1.4, 1.95, 2.4, OVER - .05)], .008, 'edge', m, n=5)


def build():
    for name, end in (('mid', False), ('end', True)):
        m = f'{name}body'; outside(m, end)
        if kit.FINE: inside(m, end)
    leaf('leaf')


if SHOW:
    # one car as one stands before it, with its doors open on one side
    only = argv[2] if len(argv) > 2 else 'end'; outside(f'{only}body', only == 'end'); inside(f'{only}body', only == 'end'); leaf('leaf'); pack('near_')
    o = bpy.data.objects['near_leaf'], bpy.data.objects['near_pane']; spots = []
    for d in DOORS:
        for s in (1, -1):
            for e in (-1, 1): spots.append((d, s, e))
    for d, s, e in spots:
        for q in o:
            c = q.copy(); bpy.context.scene.collection.objects.link(c); out = .06 if s > 0 else 0; c.location = (s * out, -(d + e * (GAP / 2 + (GAP - .02 if s > 0 else 0))), 0); c.rotation_euler = (0, 0, 0 if s > 0 else math.pi)
    for q in o: q.hide_render = True
    lights = [((x, 3.05, z), (1, .93, .84), 60, 1.2) for x in (0,) for z in (-6, -3, 0, 3, 5.5)] + [((6, 6, 9), (.8, .9, 1), 900, 4), ((6, 5, -4), (1, .8, .9), 900, 4), ((-6, 5, 2), (.5, .7, 1), 700, 4)]
    kit.show(WORK, (('vorn', (5.2, 2.3, 14.2), (0, 1.8, 6.0)), ('seite', (9.5, 2.4, 1.0), (0, 1.8, 1.0)), ('tuer', (3.4, 2.5, 2.4), (0, 1.9, -.4)), ('innen', (0, 2.55, -6.9), (.1, 1.9, 0)), ('innen2', (.3, 2.5, 5.9), (-.4, 1.7, 2.0)), ('fern', (12, 6, 16), (0, 1.5, 0))), lights=lights, aim=(0, 1.6, 0))
else:
    build(); near = pack('near_'); PARTS.clear(); kit.FINE = False; build(); far = pack('far_'); kit.write(Path(WHAT).resolve() / 'train.glb', near + far, unit=3600, grain=2048)
