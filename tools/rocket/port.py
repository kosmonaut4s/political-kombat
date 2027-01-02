"""Builds what stands around the rocket of Berlin: the control centre, the fuel store with its pipes, the stairs up to the deck, masts with lamps and the chain around the apron.
Its surfaces are the pictures of the rocket itself (tools/rocket/hull.py), so the file has none of its own.

    blender -b --factory-startup -P tools/rocket/port.py -- <out.glb>

Metres, z up, around the foot of the axis of the rocket: x looks east, y north. The numbers are those of PORT in src/world/rocket/plan.ts.
"""
import bpy, math, os, random, sys
from mathutils import Vector

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]); random.seed(7)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import F, PI, T, V, at, bend, bolts, box, depth, face, lathe, mesh, move, pack, ring, spin, tube
bpy.ops.wm.read_factory_settings(use_empty=True)
LOW = -.7  # the apron, below the top of the stand
PANES = []

def readable():
    """A plate that lies on its side with its face reversed has its numbers reversed as well: turned round."""
    i = 0
    for f in F:
        t = T[i:i + len(f)]; area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(t, t[1:] + t[:1]))
        if area < 0: m = min(u for u, _ in t) + max(u for u, _ in t); T[i:i + len(f)] = [(m - u, v) for u, v in t]
        i += len(f)
def rail(path, high=1.05, every=1.6):
    """A handrail with posts and a second bar."""
    pts = [Vector(p) for p in path]
    for h, r in ((high, .032), (high * .55, .018)): tube([p + Vector((0, 0, h)) for p in pts], r, 'steel', 6)
    for a, b in zip(pts, pts[1:]):
        n = max(1, round((b - a).length / every))
        for k in range(n + 1): p = a.lerp(b, k / n); tube([p, p + Vector((0, 0, high))], .026, 'steel', 6)

def centre():
    """9 metres deep and 14 wide, the front of glass looks at the rocket. Nobody needs a key."""
    W, D, H = 7.0, 4.5, 4.7
    for i in range(3):
        for k in range(4): box(-3 + i * 3, -5.25 + k * 3.5, .06, 2.98, 3.48, .2, 'plates', .015)
    box(0, 0, -.08, 9.5, 14.5, .24, 'steel', .05)
    for lvl in range(2):
        z = .2 + 1.14 + lvl * 2.28
        for k in range(4): box(D - .17, -5.25 + k * 3.5, z, .34, 3.44, 2.24, 'plates', .03)
        for s in (-1, 1):
            for i in range(3): box(-3 + i * 3, s * (W - .17), z, 2.94, .34, 2.24, 'plates', .03)
    for k in range(5):
        y = -7 + k * 3.5; y = max(-6.8, min(6.8, y)); box(D + .09, y, H / 2, .22, .3, H + .1, 'steel', .04); box(D + .215, y, H / 2, .03, .07, H - .5, 'light', .005)
    for s in (-1, 1):
        for i in range(4): x = -4.35 + i * 2.95; box(x, s * (W + .09), H / 2, .3, .22, H + .1, 'steel', .04); box(x, s * (W + .215), H / 2, .07, .03, H - .5, 'light', .005)
        box(0, s * (W + .1), .55, 8.6, .12, .12, 'hazard', .01)
        # machines of the air, and a cable tray
        with at(move(1.4, s * (W + .62), .1)): box(0, 0, .75, 1.9, .9, 1.5, 'boxes', .05); box(0, s * .47, .8, 1.5, .05, 1.0, 'grille', .01); tube(bend([(-.6, 0, 1.5), (-.6, 0, 2.3), (-.6, -s * .5, 2.3)], .2), .09, 'hose', 8); tube(bend([(.5, 0, 1.5), (.5, 0, 2.7), (.5, -s * .5, 2.7)], .2), .06, 'red', 8)
    # front: leaning panes between ribs, and a door that stands open
    for k in range(7):
        y = -6.85 + k * 2.2833; tube([(-D + .1, y, .15), (-D - .75, y, H)], .085, 'steel', 8)
        if 0 < k < 6 or k == 0:
            q = y + 2.2833
            if k != 1: PANES.append([(-D + .1, y + .08, .22), (-D + .1, q - .08, .22), (-D - .75, q - .08, H - .1), (-D - .75, y + .08, H - .1)]); tube([(-D - .29, y, 2.3), (-D - .29, q, 2.3)], .035, 'steel', 6)
    for y in (-6.85 + 2.2833, -6.85 + 4.5667): box(-D + .02, y, 1.35, .28, .16, 2.6, 'steel', .03); box(-D - .13, y, 1.35, .03, .06, 2.3, 'light', .005)
    box(-D - .1, -6.85 + 3.425, 2.72, .5, 2.4, .2, 'steel', .03); box(-D - .36, -6.85 + 3.425, 2.72, .03, 2.1, .07, 'light', .005)
    # roof with an edge that shines, rails and everything a roof has
    for i in range(3):
        for k in range(4): box(-3.3 + i * 3.25, -5.7 + k * 3.8, H + .16, 3.23, 3.78, .34, 'plates', .03)
    box(-.05, 0, H - .06, 9.9, 15.3, .14, 'steel', .03)
    for s in (-1, 1): box(-.05, s * 7.68, H + .12, 9.6, .05, .08, 'light', .005)
    box(-5.03, 0, H + .12, .05, 14.9, .08, 'light', .005); box(4.93, 0, H + .12, .05, 14.9, .08, 'light', .005)
    for y in (-4.4, -1.47, 1.47, 4.4): box(-.4, y, H - .16, 6.6, .16, .06, 'light', .01)
    rail([(-4.7, -7.35, H + .33), (4.6, -7.35, H + .33), (4.6, 7.35, H + .33), (-4.7, 7.35, H + .33), (-4.7, -7.35, H + .33)], .9, 1.9)
    for x, y, w, d, h in ((2.6, -4.6, 2.4, 1.9, 1.15), (2.7, -1.9, 1.6, 1.6, .8), (-1.6, 5.2, 1.5, 2.2, .7)): box(x, y, H + .33 + h / 2, w, d, h, 'boxes', .05); box(x, y, H + .36 + h, w * .8, d * .8, .05, 'grille', .01)
    for x, y, h in ((3.9, 6.6, 5.2), (3.9, -6.6, 3.8), (3.3, 6.4, 3.1)): tube([(x, y, H + .3), (x, y, H + .3 + h)], .045, 'steel', 8); box(x, y, H + .3 + h * .7, .5, .06, .06, 'steel', .01); box(x, y, H + .3 + h, .1, .1, .12, 'light', .02)
    tube(bend([(2.6, -3.7, H + .8), (2.6, -3.2, H + .8), (2.6, -3.2, H + .45), (-3.6, -3.2, H + .45)], .2), .11, 'hose', 8)
    # inside: a step for the second row, a frame for the screens, racks get their shelf
    [box(1.4, -3.7 + k * 2.35, .24, 2.4, 2.33, .2, 'boxes', .02) for k in range(4)]; box(.19, -.2, .24, .05, 9.3, .06, 'light', .005)
    for y, w in ((-4.3, 3.6), (0, 4.4), (4.3, 3.6)): box(D - .45, y, 2.75, .18, w, 2.3, 'steel', .05); box(D - .5, y, 1.5, .1, w * .8, .1, 'boxes', .02)
    for y in (-6.4, 6.4): tube(bend([(D - .5, y, .2), (D - .5, y, 4.2), (-3.5, y, 4.2)], .25), .08, 'red' if y < 0 else 'hose', 8)

def tank(x, y, r, long, hue):
    """Lies on saddles, with hoops, a manhole and a ladder."""
    z = r + .75; dome = [(r * math.sqrt(max(0, 1 - t * t)), .55 * r * t) for t in (0, .3, .55, .75, .9, .97, 1)]
    with at(move(x, y, z), spin(PI / 2, 'Y')):
        n = max(2, round(long / 2.2)); lathe([(q, -long / 2 - h) for q, h in reversed(dome)], 40, 'plates')
        for k in range(n): a, b = -long / 2 + long * k / n, -long / 2 + long * (k + 1) / n; lathe([(r, a), (r, b)], 40, 'foil' if k % 3 == 1 else 'plates')
        lathe([(q, long / 2 + h) for q, h in dome], 40, 'plates')
        for k in range(n + 1): ring(r, -long / 2 + long * k / n - .06, .12, .05, 40, 'steel')
        ring(r, -.2, .4, .035, 40, hue); ring(r + .03, long * .25, .05, .04, 40, 'light'); ring(r + .03, -long * .25, .05, .04, 40, 'light')
    for k in (-1, 1):
        for s in (-1, 1): box(x + k * long * .33, y + s * r * .55, .48, .5, .5, .98, 'steel', .04)
        box(x + k * long * .33, y, .32, .6, r * 1.9, .4, 'steel', .05)
    with at(move(x - long * .1, y, z + r - .04)): lathe([(.42, 0), (.42, .26), (.5, .27), (.5, .34), (0, .36)], 20, 'steel'); bolts(.44, .3, 10, .03)

def store():
    """Two lying tanks, a cold one that stands, the walk between them, and the pipe to the stand."""
    tank(0, 3.6, 1.9, 9.5, 'red'); tank(0, -2.2, 1.9, 9.5, 'hazard')
    with at(move(7.3, .7, 0)):
        lathe([(1.35, 0), (1.35, .3), (1.2, .35)], 32, 'steel'); lathe([(1.2, .35), (1.2, 2.5)], 32, 'plates'); lathe([(1.2, 2.5), (1.2, 5.0)], 32, 'foil'); lathe([(1.2, 5.0), (1.2, 7.6)], 32, 'plates'); lathe([(1.2, 7.6), (1.05, 8.1), (.7, 8.5), (.25, 8.65), (0, 8.67)], 32, 'red')
        for z in (.4, 2.45, 4.95, 7.55): ring(1.2, z, .12, .06, 32)
        for z in (2.7, 7.3): ring(1.22, z, .05, .05, 32, 'light')
        tube([(0, 0, 8.6), (0, 0, 9.6)], .05, 'steel'); box(0, 0, 9.65, .12, .12, .14, 'light', .02)
        for s in (-.2, .2): tube([(-1.33, s, .2), (-1.33, s, 8.4)], .025, 'steel', 6)
        for k in range(26): tube([(-1.33, -.2, .45 + k * .31), (-1.33, .2, .45 + k * .31)], .016, 'steel', 5)
    for k in range(4): box(-3.3 + k * 2.2, .7, 2.5, 2.16, 1.25, .07, 'grille', .01)
    for x in (-4.2, 0, 4.2):
        for s in (-.5, .5): tube([(x, .7 + s, 0), (x, .7 + s, 2.5)], .06, 'steel', 8)
    rail([(-4.4, .1, 2.53), (4.4, .1, 2.53)]); rail([(-3.4, 1.3, 2.53), (4.4, 1.3, 2.53)])
    for k in range(9): box(-4.55 - k * .28, .7, 2.3 - k * .27, .3, 1.1, .05, 'grille', .01)
    for s in (.1, 1.3): tube([(-4.4, s, 2.5), (-6.9, s, .05)], .06, 'steel', 8); rail([(-4.5, s, 2.45), (-6.8, s, .2)], .95, 1.2)
    for y, a in ((3.6, 'red'), (-2.2, 'hose')): tube(bend([(-5.6, y, 2.65), (-6.3, y, 2.65), (-6.3, y, .5), (-6.3, 6.5, .5)], .3), .13, a, 10); ring_at(-6.3, y, 1.5)
    with at(move(-6.3, 5.4, 0)): box(0, .0, .62, .5, .5, .5, 'red', .05); tube([(0, 0, .8), (0, 0, 1.25)], .04, 'steel'); wheel(1.25)
def wheel(z):
    tube([(.24 * math.cos(k * PI / 8), .24 * math.sin(k * PI / 8), z) for k in range(17)], .025, 'red', 6, False)
    for k in range(3): a = k * PI / 3; tube([(.23 * math.cos(a), .23 * math.sin(a), z), (-.23 * math.cos(a), -.23 * math.sin(a), z)], .016, 'steel', 5)
def ring_at(x, y, z):
    with at(move(x, y, z)): ring(.13, -.06, .12, .07, 16); bolts(.17, .07, 8, .018)
def line():
    """From the store along the northern edge of the apron to the foot of the tower, in two pipes on feet."""
    for dy, r, a in ((0, .15, 'foil'), (.42, .11, 'red')):
        tube(bend([(50.7, 9.3 + dy, LOW + .5), (48.5, 11.1 + dy, LOW + .5), (19.5, 11.1 + dy, LOW + .5), (16.9, 9.6 + dy * .6, .45), (12.9, 5.6 + dy, .45), (12.9, 5.6 + dy, 2.6), (12.2, 5.6 + dy, 2.6)], .5, 5), r, a, 12)
    for k in range(10): x = 47.5 - k * 3; box(x, 11.3, LOW + .16, .22, 1.0, .34, 'steel', .03); box(x, 10.82, LOW + .5, .1, .06, .4, 'hazard', .01); box(x, 11.79, LOW + .5, .1, .06, .4, 'hazard', .01)
    for x in (30, 42):
        with at(move(x, 11.1, LOW + .5)): box(0, 0, 0, .42, .42, .42, 'red', .05); tube([(0, 0, .2), (0, 0, .62)], .035, 'steel'); wheel(.62)

def stairs():
    """Up to the deck of the tower, on its northern side."""
    n, x0, x1, y = 18, 11.9, 3.9, 8.25
    for k in range(n): x = x0 - (k + .5) * (x0 - x1) / n; z = (k + 1) * 5 / n; box(x, y, z - .035, .5, 1.5, .07, 'grille', .01); box(x + .24, y, z - .05, .03, 1.46, .05, 'light', .004)
    box(3.0, y, 4.96, 1.8, 1.6, .08, 'grille', .01)
    for s in (-.8, .8): tube([(x0, y + s, .05), (x1, y + s, 4.9), (2.1, y + s, 4.9)], .075, 'steel', 8)
    rail([(x0, y + .8, .1), (x1, y + .8, 5), (2.1, y + .8, 5), (2.1, y - .7, 5)], 1.05, 1.5); rail([(x0, y - .8, .1), (x1 + .4, y - .8, 4.8)], 1.05, 1.5)
    for x in (2.2, 3.8):
        for s in (-.72, .72): tube([(x, y + s, 0), (x, y + s, 4.9)], .07, 'steel', 8)

MASTS = [(19, -37), (43, -37), (67, -37), (67, -13.5), (67, 11.5), (29, 12.5)]
def mast(x, y):
    with at(move(x, y, LOW)):
        lathe([(.42, 0), (.42, .22), (.3, .3), (.17, .36), (.13, 5), (.095, 10.4), (0, 10.45)], 14, 'steel'); bolts(.35, .25, 8, .025); ring(.16, 1.2, .5, .02, 14, 'hazard'); ring(.14, 3, .05, .03, 14, 'light')
        d = Vector((40 - x, -13 - y)).normalized(); a = math.atan2(d.y, d.x)
        with at(move(0, 0, 10.3), spin(a)):
            box(0, 0, .0, .16, 2.6, .16, 'steel', .03)
            for s in (-.95, 0, .95):
                with at(move(.14, s, .1), spin(.75, 'Y')): box(0, 0, 0, .2, .74, .5, 'boxes', .04); box(.115, 0, 0, .03, .64, .4, 'light', .005)
def chain():
    """Posts with a light around the edge, two cables between them; open where one walks in."""
    run = [[(17.6, -37.3), (30, -37.3)], [(36, -37.3), (67.3, -37.3), (67.3, 11.9), (52, 11.9)]]
    for path in run:
        pts = []
        for a, b in zip(path, path[1:]): n = max(1, round(math.dist(a, b) / 3)); pts += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n)]
        pts.append(path[-1])
        for x, y in pts:
            with at(move(x, y, LOW)): lathe([(.14, 0), (.14, .06), (.065, .1), (.065, .98), (.08, 1.0), (.08, 1.06)], 12, 'steel'); lathe([(.075, 1.06), (.075, 1.15)], 12, 'light'); lathe([(.085, 1.15), (.07, 1.2), (0, 1.21)], 12, 'steel'); ring(.065, .55, .2, .012, 12, 'hazard')
        for h in (.9, .5):
            for a, b in zip(pts, pts[1:]): tube([(a[0], a[1], LOW + h), ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, LOW + h - .09), (b[0], b[1], LOW + h)], .018, 'red' if h > .6 else 'steel', 5, False)

with at(move(36, 4, LOW)): centre()
with at(move(57, 3, LOW)): store()
line(); stairs(); chain()
for m in MASTS: mast(*m)
readable(); solid = mesh('port', F, T); n = len(V); cut = len(F), len(T)
with at(move(36, 4, LOW)):
    for p in PANES: face(p, [(0, 0), (1, 0), (1, 1), (0, 1)])
glass = mesh('glass', F[cut[0]:], T[cut[1]:])
pts = [v.co.copy() for v in solid.data.vertices]; tri = [tuple(p.vertices) for p in solid.data.polygons]
e = len(pts); pts += [Vector(p) for p in ((15, -39, LOW - .01), (69, -39, LOW - .01), (69, 14, LOW - .01), (15, 14, LOW - .01))]; tri += [(e, e + 1, e + 2), (e, e + 2, e + 3)]
depth([solid], pts, tri); depth([glass], pts, tri); bpy.context.view_layer.objects.active = solid
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_materials='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False)
pack(OUT, .0025); print('PORT', os.path.getsize(OUT), len(solid.data.vertices), len(solid.data.polygons))
