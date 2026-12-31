"""
What hangs below the airship: its cabin with a bridge and a lounge, and one of its four engines. Built only in Blender; nothing was loaded. The hull itself is made in src/world/view/city/SkyShip.ts.

  blender --background --factory-startup --python tools/sky/airship.py -- <work> show       pictures of the model
  blender --background --factory-startup --python tools/sky/airship.py -- <work> <assets>    airship.glb

Places are those of the game: x to its left, y up, z ahead, in metres, 0 is the lowest point in the middle of the ship. Seat and wheel are where SHIP in src/world/play/cabin.ts puts hips and hands.
"""
import math, sys
from mathutils import Vector
from pathlib import Path
import bpy
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'blender'))
import kit
from kit import JOINTS, KIND, PARTS, V, box, look, pack, patch, spin, tube, turn

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, WHAT = Path(argv[0]).resolve(), argv[1]; SHOW = WHAT == 'show'; WORK.mkdir(parents=True, exist_ok=True)
KIND.update(paint=0, dark=1, metal=2, rubber=3, cloth=4, trim=5, glass=6, lamp=7, tail=8, neon=9, blade=10, jet=11, burn=12, screen=13, suit=14, visor=15, sign=16, line=17, wood=18, warm=19, face=20)
HIP, WHEEL, TILT, FEET = (0, 1.86, 17.10), (0, 2.12, 17.52), 30, ((-.12, 1.51, 17.70), (.12, 1.51, 17.70))
JOINTS.update(body=(0, 0, 0), room=(0, 0, 0), glass=(0, 0, 0), seat=HIP, wheel=WHEEL, pilot=(0, 0, 0), pod=(0, 0, 0), prop=(0, 0, 0))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for a in (('paint', (.16, .15, .20), .3, .4), ('dark', (.018, .018, .022), .35, .3), ('metal', (.35, .36, .40), .28, 1), ('rubber', (.012, .012, .014), .7, 0), ('cloth', (.20, .03, .05), .75, 0), ('trim', (.05, .05, .062), .6, 0), ('lamp', (.75, .9, 1), .3, 0, 9), ('tail', (1, .03, .06), .3, 0, 7),
          ('neon', (1, .1, .5), .4, 0, 6), ('blade', (.08, .08, .1), .3, 1), ('jet', (.1, .6, 1), .4, 0, 3), ('screen', (.1, .6, 1), .4, 0, 2), ('suit', (.09, .10, .14), .7, 0), ('line', (.05, .8, 1), .4, 0, 5), ('wood', (.16, .07, .03), .4, 0), ('face', (.55, .36, .27), .6, 0), ('warm', (1, .62, .28), .4, 0, 5)): look(*a)
look('glass', (.02, .03, .04), .03, 0); g = kit.LOOK['glass'].node_tree.nodes['Principled BSDF']; g.inputs['Alpha'].default_value = .16

FLOOR, SILL, HEAD, ROOF, MID = .95, 1.75, 3.62, 4.25, 8.0


# ---------- the shell: once around it, `a` from 0 in the middle of the back over 1 at the bow to 2, and up from the keel to the hull, `v` from 0 to 7 ----------
WAY = [(0, -5.0), (1.25, -4.88), (2.15, -4.2), (2.62, -2.6), (2.82, 0), (2.90, 3), (2.92, 6), (2.92, 9), (2.88, 12), (2.72, 14.8), (2.32, 17.2), (1.62, 19.0), (.82, 19.95), (0, 20.2)]
def bend(p0, p1, p2, p3, t): return [.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)]
def fine_way():
    P = [(-WAY[1][0], WAY[1][1])] + WAY + [(-WAY[-2][0], WAY[-2][1])]; out = []
    for i in range(len(WAY) - 1): out += [bend(*P[i:i + 4], k / 24) for k in range(24)]
    out.append(list(WAY[-1])); far = [0]
    for p, q in zip(out, out[1:]): far.append(far[-1] + math.dist(p, q))
    return out, far
LINE_, FAR = fine_way()
def plan(a):
    a %= 2; s = 1 if a <= 1 else -1; a = a if s > 0 else 2 - a; d = a * FAR[-1]; lo, hi = 0, len(FAR) - 1
    while hi - lo > 1:
        m = (lo + hi) // 2
        if FAR[m] <= d: lo = m
        else: hi = m
    t = (d - FAR[lo]) / max(1e-9, FAR[hi] - FAR[lo]); p, q = LINE_[lo], LINE_[hi]; return s * (p[0] + (q[0] - p[0]) * t), p[1] + (q[1] - p[1]) * t
RISE = [(0.0, .34), (.08, .66), (.42, .92), (1.02, 1.0), (SILL, 1.0), (HEAD, .945), (ROOF, .87), (5.45, .70)]
def shell(a, v, r=0.0):
    v = min(7, max(0, v)); i = min(6, int(v)); t = v - i
    # the panes are flat from the sill to the head
    if i == 4: y, k = (RISE[4][j] + (RISE[5][j] - RISE[4][j]) * t for j in (0, 1))
    else: y, k = bend(*[RISE[min(7, max(0, j))] for j in (i - 1, i, i + 1, i + 2)], t)
    x, z = plan(a); y, k = max(0, y), min(1.004, k); p = Vector((x * k, y, MID + (z - MID) * (1 - (1 - k) * .42)))
    if r:
        e = 1e-3; q = Vector(shell(a + e, v)) - Vector(shell(a - e, v)); w = Vector(shell(a, min(7, v + e))) - Vector(shell(a, max(0, v - e))); n = q.cross(w).normalized(); p += n * r * (1 if n.dot(Vector((x, 0, z - MID))) > 0 else -1)
    return tuple(p)
def at_z(z):
    """Where on the left side it is that far ahead."""
    lo, hi = 0.0, 1.0
    for _ in range(30): m = (lo + hi) / 2; lo, hi = (m, hi) if plan(m)[1] < z else (lo, m)
    return lo
STEP = 2 / 34


def ring(v, r, mat, thick, n=136, move='body', a0=0.0, a1=2.0): tube([shell(a0 + (a1 - a0) * i / n, v, r) for i in range(n + 1)], thick, mat, move, n=8 if kit.FINE else 5)


def outside():
    fine = kit.FINE; m = 4 if fine else 2
    # what is behind the seams
    patch(lambda a, v: shell(a, v, -.035), (0, 2), (0, 4.0), 'trim', 'body', gap=0, t=0, n=(136 if fine else 60, 14)); patch(lambda a, v: shell(a, v, -.035), (0, 2), (5.0, 7), 'trim', 'body', gap=0, t=0, n=(136 if fine else 60, 8))
    for k in range(17):
        a = (2 * k * STEP, 2 * (k + 1) * STEP); patch(shell, a, (1.0, 2.42), 'dark', 'body', n=(2 * m, 6), t=.03, gap=.016); patch(shell, a, (2.42, 3.93), 'paint', 'body', n=(2 * m, 6), t=.03, gap=.016)
        patch(shell, a, (5.06, 6.0), 'paint', 'body', n=(2 * m, 5), t=.03, gap=.016); patch(shell, a, (6.0, 7), 'paint', 'body', n=(2 * m, 5), t=.03, gap=.016)
    # the bottom: plates across, a keel of light on both sides
    for k in range(9):
        z0, z1 = k / 9, (k + 1) / 9; patch(lambda u, w: (lambda p, q: tuple(Vector(p).lerp(Vector(q), u)))(shell(.02 + .96 * w, 1.0), shell(2 - (.02 + .96 * w), 1.0)), (0, 1), (z0, z1), 'dark', 'body', n=(8, 5), t=.03, gap=.016)
    for s in (0, 1): tube([shell((lambda q: q if s == 0 else 2 - q)(.10 + .80 * i / 40), 1.0, .012) for i in range(41)], .022, 'neon', 'body', n=6)
    ring(3.96, .012, 'dark', .034); ring(5.03, .012, 'dark', .034); ring(3.60, .014, 'neon', .017); ring(6.02, .02, 'warm', .02)
    # posts between the panes, and the panes
    for k in range(34):
        a = k * STEP; patch(shell, (a - .0016, a + .0016), (3.95, 5.05), 'dark', 'body', n=(2, 6), t=.09, gap=0, by=.008, lift=.012)
        patch(shell, (a, a + STEP), (3.98, 5.02), 'glass', 'glass', n=(m, 4), t=0, gap=0)
    # lamps at the bow, a large one that can be turned, red and green at the sides, white behind
    for s in (1, -1):
        for i in range(3): p = Vector(shell(1 - s * (.036 + .03 * i), 2.9, .02)); n = (p - Vector((0, p.y, MID + 6))).normalized(); spin([(.12, -.05), (.13, .02), (.105, .045), (.10, .02)], 'metal', tuple(p), 'body', axis=tuple(n), n=20); spin([(.10, .025), (.06, .045), (0, .05)], 'lamp', tuple(p), 'body', axis=tuple(n), n=20)
        p = shell((.80 if s > 0 else 1.20), 3.2, .03); box(p, (.10, .10, .26), 'dark', 'body', by=.02); box((p[0] + s * .05, p[1], p[2]), (.03, .06, .20), 'tail' if s > 0 else 'line', 'body', by=.01)
        p = shell((.03 if s > 0 else 1.97), 3.0, .02); box(p, (.30, .10, .05), 'tail', 'body', by=.015)
    spin([(.16, 0), (.20, .05), (.12, .11), (.08, .13), (.08, .22), (0, .22)], 'dark', (0, .05, 15.4), 'body', axis=(0, -1, 0), n=20); spin([(0, -.20), (.13, -.19), (.21, -.10), (.235, .06), (.235, .16), (.215, .17), (.205, .13)], 'metal', (0, -.28, 15.42), 'body', axis=(0, -.45, .89), n=26); spin([(.205, .13), (.12, .115), (0, .11)], 'lamp', (0, -.28, 15.42), 'body', axis=(0, -.45, .89), n=26)
    # the hatch in its middle, through which it takes somebody up
    spin([(.80, .03), (.92, .0), (.95, -.05), (.90, -.08), (.78, -.06), (.76, .02)], 'metal', (0, .02, 0), 'body', n=44); spin([(.77, -.02), (0, -.02)], 'jet', (0, .02, 0), 'body', n=44, uv=lambda p: (p[0] / .77, p[2] / .77))
    for i in range(12): w = math.pi * i / 6; box((.86 * math.sin(w), -.055, .86 * math.cos(w)), (.06, .02, .06), 'warm', 'body', by=.006)
    # rails for whoever cleans the windows, a mast with sensors, air for the lounge
    if fine:
        for s in (0, 1):
            P = [shell((lambda q: q if s == 0 else 2 - q)(.16 + .62 * i / 60), 3.05, .17) for i in range(61)]; tube(P, .016, 'metal', 'body', n=6)
            for p, q in zip(P[::5], [shell((lambda q: q if s == 0 else 2 - q)(.16 + .62 * i / 60), 3.05, .0) for i in range(0, 61, 5)]): tube([p, q], .011, 'metal', 'body', n=5)
        for i in range(6): p = shell(.30 + .06 * i, 5.6, .02); box(p, (.05, .16, .70), 'dark', 'body', by=.012); p = shell(1.70 - .06 * i, 5.6, .02); box(p, (.05, .16, .70), 'dark', 'body', by=.012)
    for x, l in ((-.22, .9), (0, 1.35), (.22, .7)): tube([(x, .06, 18.0), (x, .06 - .35 * l, 18.35 + .3 * l)], lambda k: .014 - .009 * k, 'metal', 'body', n=6)
    # what is above the cabin goes into the hull
    for k in range(5): z = -1.5 + 4.6 * k; box((0, 5.35, z), (3.3, .5, .14), 'dark', 'body', by=.03)


def inside():
    G = lambda a, k, y: (lambda p: (p[0] * k, y, MID + (p[1] - MID) * (1 - (1 - k) * .55)))(plan(a))
    # floor of planks with a line of light around it, ceiling with two rows of lamps, walls below the windows
    patch(lambda a, k: G(a, k, FLOOR), (0, 2), (0, .985), 'wood', 'room', gap=0, t=0, n=(120, 6)); patch(lambda a, k: G(a, k * .95, HEAD + .16), (0, 2), (.985, 0), 'trim', 'room', gap=0, t=0, n=(120, 6))
    patch(lambda a, v: shell(a, v, -.085), (0, 2), (2.95, 4.0), 'trim', 'room', gap=0, t=0, n=(136, 6)); patch(lambda a, v: shell(a, v, -.085), (0, 2), (5.0, 5.35), 'trim', 'room', gap=0, t=0, n=(136, 3))
    tube([shell(2 * i / 136, 3.06, -.12) for i in range(137)], .012, 'line', 'room', n=6); ring(3.98, -.10, 'metal', .022, move='room')
    for s in (1, -1):
        for i in range(9): box((s * 1.35, HEAD + .135, -2.6 + 1.85 * i), (.10, .03, 1.2), 'warm', 'room', by=.008)
        tube([(s * .62, HEAD + .13, -3.4), (s * .62, HEAD + .13, 13.4)], .013, 'line', 'room', n=5)
    for i in range(12): z = -3.4 + 1.55 * i; tube([(x, HEAD + .05 + .09 * (1 - (x / 2.6) ** 2), z) for x in [-2.6 + 5.2 * k / 16 for k in range(17)]], .035, 'metal', 'room', n=7)

    # ---------- the lounge: sofas that look out, small round tables with a lamp, a bar at the back ----------
    def sofa(x, z, s, long=1.55):
        w = lambda c, size, by=.05, a=0.0: box((x + s * c[0], FLOOR + c[1], z + c[2]), size, 'cloth', 'room', by=by, m=turn(s * a, (0, 0, 1)))
        box((x, FLOOR + .10, z), (.66, .12, long - .1), 'dark', 'room', by=.02); n = 2
        for i in range(n): q = (i - (n - 1) / 2) * long / n; w((.03, .30, q), (.70, .22, long / n - .02), .06); w((-.34, .62, q), (.20, .62, long / n - .02), .07, .16)
        for e in (1, -1): w((0, .38, e * (long / 2 + .06)), (.74, .46, .14), .05)
    def table(x, z):
        spin([(.24, 0), (.24, .02), (.05, .035), (.035, .10), (.035, .66), (.10, .70), (.36, .705), (.38, .72), (.37, .735), (0, .735)], 'metal', (x, FLOOR, z), 'room', n=28); spin([(.05, .735), (.055, .75), (.018, .76), (.018, .86), (.07, .87), (.10, .95), (.085, .965), (0, .97)], 'warm', (x, FLOOR, z), 'room', n=16)
        for a in (.6, 2.8): spin([(.035, .735), (.036, .74), (.006, .745), (.006, .80), (.034, .84), (.038, .89), (.032, .89), (.028, .845), (0, .82)], 'metal', (x + .22 * math.sin(a), FLOOR, z + .22 * math.cos(a)), 'room', n=12)
    for i in range(4):
        z = 1.3 + 2.95 * i
        for s in (1, -1): sofa(s * 1.05, z, s); table(s * 1.95, z)
    # the bar: a counter with a line of light, stools, a shelf with bottles before the glass
    P = [(-1.45 + 2.9 * i / 20) for i in range(21)]; arc = lambda x: -2.25 - .55 * (x / 1.45) ** 2
    patch(lambda u, v: (-1.45 + 2.9 * u, FLOOR + .02 + 1.0 * v, arc(-1.45 + 2.9 * u) + .05 * math.sin(v * math.pi)), (0, 1), (0, 1), 'wood', 'room', gap=0, t=.05, n=(20, 6)); patch(lambda u, v: (-1.6 + 3.2 * u, FLOOR + 1.04, arc(-1.6 + 3.2 * u) + .16 - .56 * v), (0, 1), (0, 1), 'metal', 'room', gap=0, t=.05, n=(20, 3))
    tube([(x, FLOOR + .97, arc(x) + .09) for x in P], .013, 'warm', 'room', n=6); tube([(x, FLOOR + .22, arc(x) + .20) for x in P], .02, 'metal', 'room', n=8)
    for x in (-1.05, -.35, .35, 1.05): z = arc(x) + .52; spin([(.19, 0), (.19, .02), (.03, .035), (.026, .62), (.15, .66)], 'metal', (x, FLOOR, z), 'room', n=20); spin([(.15, .66), (.18, .69), (.18, .74), (.14, .77), (0, .775)], 'cloth', (x, FLOOR, z), 'room', n=20)
    for h in (.78, 1.12): box((0, FLOOR + h, -3.95), (2.1, .03, .22), 'metal', 'room', by=.006); tube([(-1.03, FLOOR + h + .02, -4.05), (1.03, FLOOR + h + .02, -4.05)], .008, 'warm', 'room', n=5)
    for i in range(22):
        x, h, r = -.98 + .0935 * i, .795 if i % 2 else 1.135, .026 + .008 * ((i * 7) % 3); t = .15 + .05 * ((i * 5) % 3); spin([(r, 0), (r, t), (r * .4, t + .05), (r * .36, t + .11), (0, t + .11)], ('metal', 'neon', 'warm', 'line', 'dark')[(i * 3) % 5] if i % 4 else 'metal', (x, FLOOR + h, -3.94), 'room', n=12)

    # ---------- the wall before the bridge: open in the middle, with a sign of light over the way ----------
    zb = 13.55; half = 2.62
    for s in (1, -1): box((s * (half + .85) / 2, (FLOOR + HEAD + .16) / 2, zb), (half - .85, HEAD + .16 - FLOOR, .07), 'trim', 'room', by=.012); box((s * .85, (FLOOR + HEAD) / 2, zb), (.09, HEAD - FLOOR, .13), 'metal', 'room', by=.02); tube([(s * .79, FLOOR + .05, zb), (s * .79, HEAD - .22, zb)], .010, 'line', 'room', n=6); box((s * 1.75, FLOOR + 1.45, zb - .05), (1.1, .70, .02), 'dark', 'room', by=.01); box((s * 1.75, FLOOR + 1.45, zb - .064), (1.04, .64, .01), 'screen', 'room', by=0, uv=lambda p, s=s: ((1.05 if s > 0 else .05) + .9 * (.5 + (p[0] - s * 1.75) / 1.04), .5 + (p[1] - FLOOR - 1.45) / .64))
    box((0, HEAD - .03, zb), (1.78, .36, .12), 'metal', 'room', by=.02)

    # ---------- the bridge: a step up, the console along the glass, wheel and seat in the middle ----------
    step = .26; y0 = FLOOR + step
    patch(lambda u, w: (lambda p, q: tuple(Vector(p).lerp(Vector(q), u)))((lambda g: (g[0], y0, g[2]))(G(at_z(14.75) + (1 - at_z(14.75)) * w, .97, y0)), (lambda g: (-g[0], y0, g[2]))(G(at_z(14.75) + (1 - at_z(14.75)) * w, .97, y0))), (0, 1), (0, .999), 'rubber', 'room', gap=0, t=0, n=(10, 26))
    e = G(at_z(14.75), .97, y0); box((0, FLOOR + step / 2, 14.75), (e[0] * 2, step, .05), 'trim', 'room', by=.008); tube([(-e[0] + .05, y0 - .012, 14.72), (e[0] - .05, y0 - .012, 14.72)], .011, 'line', 'room', n=6)
    A = at_z(15.6); desk = lambda a, k: (lambda p, h: (p[0] * h, 1.965 - .20 * (k - .0) - .02, MID + (p[1] - MID) * (1 - (1 - h) * (.42 + .75 * abs(1 - a)))))(plan(a), .975 - .235 * (1 - k))
    # `k` is 1 at the glass and 0 at the edge towards the seat
    patch(lambda a, k: desk(a, 1 - k), (A, 2 - A), (0, 1), 'dark', 'room', gap=0, t=.05, n=(48, 5), by=.012); low = lambda a, v: (lambda p: (p[0] * (1 + .03 * v), p[1] - (p[1] - y0) * v, p[2] + .16 * v))(desk(a, .06))
    patch(low, (A, 2 - A), (0, 1), 'trim', 'room', gap=0, t=.04, n=(48, 4)); E = [desk(A + (2 - 2 * A) * i / 48, -.02) for i in range(49)]; tube([(p[0], p[1] + .005, p[2]) for p in E], .026, 'cloth', 'room', n=10); tube([(p[0], p[1] - .045, p[2] + .02) for p in E], .008, 'line', 'room', n=6)
    # displays along it, those in the middle for whoever steers; rows of small switches between them and the edge
    for i, a in enumerate([1 + .058 * k for k in (-3, -2, -1, 1, 2, 3)]):
        p, q = Vector(desk(a, .62)), Vector(desk(a, .10)); d = Vector((p.x - q.x, 0, p.z - q.z)).normalized(); yaw = math.atan2(d.x, d.z); m = turn(yaw, (0, 1, 0)) @ turn(math.radians(24), (1, 0, 0)); c = (p.x, p.y + .15, p.z); w = .50 if abs(i - 2.5) < 1 else .58
        box(c, (w, .29, .022), 'dark', 'room', by=.010, m=m); n = Vector((-d.x * math.cos(.42), .40, -d.z * math.cos(.42))).normalized() * .016; side = Vector((d.z, 0, -d.x)); u = .05 if i in (1, 4) else 1.05
        box((c[0] + n.x, c[1] + n.y, c[2] + n.z), (w - .03, .26, .006), 'screen', 'room', by=0, m=m, uv=lambda p, c=c, side=side, w=w, u=u: (u + .9 * (.5 - ((p[0] - c[0]) * side.x + (p[2] - c[2]) * side.z) / (w - .03)), .5 + (p[1] - c[1]) / .24))
        for j in range(7): s = desk(a + (j - 3) * .0065, .20); box((s[0], s[1] + .012, s[2]), (.030, .022, .030), ('metal', 'line', 'metal', 'tail', 'metal', 'warm', 'metal')[(i + j) % 7], 'room', by=.005)
    # a compass, and both levers for the engines at the right hand
    spin([(.075, 0), (.085, .03), (.085, .07), (.07, .085)], 'metal', (.40, 1.88, 17.92), 'room', n=26); spin([(.07, .083), (0, .083)], 'screen', (.40, 1.88, 17.92), 'room', n=26, uv=lambda p: (1.5 - (p[0] - .40) / .155, .5 + (p[2] - 17.92) / .155))
    box((-.46, y0 + .40, 17.18), (.24, .80, .52), 'trim', 'room', by=.03); box((-.46, y0 + .81, 17.18), (.20, .02, .46), 'dark', 'room', by=.006)
    for x in (-.51, -.41): box((x, y0 + .823, 17.18), (.016, .006, .36), 'line', 'room', by=0); tube([(x, y0 + .82, 17.20), (x, y0 + .98, 17.25)], .010, 'metal', 'room', n=8); spin([(.0, -.05), (.026, -.045), (.030, 0), (.026, .045), (0, .05)], 'dark', (x, y0 + 1.0, 17.255), 'room', axis=(1, 0, 0), n=14)
    # over the heads a panel with switches, and a bell
    box((0, HEAD - .10, 17.3), (1.5, .10, .60), 'dark', 'room', by=.02, m=turn(-.12, (1, 0, 0)))
    for i in range(12):
        for j in range(3): box((-.62 + .113 * i, HEAD - .158 + .02 * j, 17.12 + .17 * j), (.035, .016, .05), ('metal', 'line', 'metal', 'metal', 'warm')[(i * 2 + j) % 5], 'room', by=.004)
    spin([(.075, 0), (.070, .02), (.045, .06), (.040, .10), (.02, .115), (0, .115)], 'metal', (.55, HEAD - .33, 16.6), 'room', n=20); tube([(.55, HEAD - .22, 16.6), (.55, HEAD + .1, 16.6)], .006, 'metal', 'room', n=6)
    # where the feet are, and what the wheel stands on
    for f in FEET: box((f[0], f[1] - .085, f[2] + .05), (.13, .02, .26), 'metal', 'room', by=.006, m=turn(-.35, (1, 0, 0)))
    box((0, y0 + .13, 17.80), (.5, .26, .10), 'trim', 'room', by=.02); tube([(0, y0, 17.86), (0, WHEEL[1] - .10, 17.66)], .045, 'dark', 'room', n=12)
    # two seats at the sides for whoever watches with them
    for s in (1, -1): seat((s * 1.35, HIP[1] - .02, 16.0), 'room', s * .30, y0)
    seat(HIP, 'seat', 0, y0)

    # ---------- the wheel: spokes with grips around it, as on a ship ----------
    x, y, z = WHEEL; ax = Vector((0, math.sin(math.radians(TILT)), -math.cos(math.radians(TILT)))); up = Vector((0, math.cos(math.radians(TILT)), math.sin(math.radians(TILT)))); o = Vector(WHEEL); R = .20
    tube([tuple(o + (Vector((1, 0, 0)) * math.cos(w) + up * math.sin(w)) * R) for w in [2 * math.pi * i / 40 for i in range(41)]], .015, 'wood', 'wheel', n=9); spin([(.05, -.03), (.055, .01), (.035, .03), (0, .035)], 'metal', WHEEL, 'wheel', axis=tuple(ax), n=20)
    for i in range(8): w = 2 * math.pi * (i + .5) / 8; d = Vector((1, 0, 0)) * math.cos(w) + up * math.sin(w); tube([tuple(o + d * k) for k in (.03, .12, R)], .0085, 'metal', 'wheel', n=7); tube([tuple(o + d * k) for k in (R, .235, .262, .285)], lambda k: .010 + .006 * math.sin(k * math.pi), 'wood', 'wheel', n=7)


def seat(at, move, yaw, y0):
    """A chair on a column; `yaw` turns it to the side."""
    m0 = turn(yaw, (0, 1, 0)); lean = math.radians(9); W = lambda c, size, by, a=0.0: box(_put(at, yaw, c), size, 'cloth', move, by=by, m=m0 @ turn(a, (1, 0, 0)))
    W((0, -.14, .10), (.50, .10, .50), .035); W((0, .22, -.17), (.48, .62, .10), .04, -lean); W((0, .62, -.225), (.28, .17, .085), .035, -lean)
    for s in (1, -1): box(_put(at, yaw, (s * .29, .07, .06)), (.07, .045, .36), 'dark', move, by=.015, m=m0); box(_put(at, yaw, (s * .29, -.03, -.05)), (.03, .18, .05), 'metal', move, by=.008, m=m0); tube([_put(at, yaw, (s * .235, -.06 + .55 * k, -.105 - .55 * k * math.tan(lean))) for k in (0, .33, .66, 1)], .005, 'line', move, n=5)
    spin([(.26, 0), (.26, .02), (.07, .05), (.055, .09), (.055, at[1] - y0 - .22), (.14, at[1] - y0 - .19)], 'metal', (at[0], y0, at[2]), move, n=24)
def _put(at, yaw, c): s, k = math.sin(yaw), math.cos(yaw); return at[0] + c[0] * k + c[2] * s, at[1] + c[1], at[2] - c[0] * s + c[2] * k


# ---------- one engine: its middle is 0, what holds it goes up to the hull ----------
def engine():
    fine = kit.FINE; n = 44 if fine else 20
    spin([(0, 2.35), (.30, 2.28), (.62, 1.95), (.82, 1.35), (.88, .5), (.86, -.6), (.74, -1.5), (.52, -2.2), (.40, -2.45), (.34, -2.40)], 'paint', (0, 0, 0), 'pod', axis=(0, 0, 1), n=n); spin([(.34, -2.40), (.2, -2.3), (0, -2.28)], 'jet', (0, 0, 0), 'pod', axis=(0, 0, 1), n=n, uv=lambda p: (p[0] / .36, p[1] / .36))
    for z, r in ((1.55, .785), (.35, .90), (-.75, .865)): spin([(r - .01, -.03), (r + .012, -.02), (r + .012, .02), (r - .01, .03)], 'dark', (0, 0, z), 'pod', axis=(0, 0, 1), n=n)
    spin([(.905, -.03), (.92, 0), (.905, .03)], 'neon', (0, 0, .12), 'pod', axis=(0, 0, 1), n=n)
    # the ring around the blades, held by four arms
    Z = -1.35; spin([(1.98, .55), (2.06, .62), (2.17, .56), (2.22, .25), (2.17, -.25), (2.07, -.52), (2.0, -.55), (1.97, -.2), (1.95, .2), (1.98, .55)], 'paint', (0, 0, Z), 'pod', axis=(0, 0, 1), n=60 if fine else 24); spin([(2.225, .10), (2.24, .06), (2.24, -.02), (2.225, -.06)], 'neon', (0, 0, Z), 'pod', axis=(0, 0, 1), n=60 if fine else 24)
    for i in range(4): w = math.pi * (i + .5) / 2; patch(lambda u, v, w=w: (math.sin(w) * (.6 + 1.42 * u) + math.cos(w) * .05 * math.sin(v * 2 * math.pi), math.cos(w) * (.6 + 1.42 * u) - math.sin(w) * .05 * math.sin(v * 2 * math.pi), Z + .42 + .16 * math.cos(v * 2 * math.pi)), (0, 1), (0, 1), 'dark', 'pod', gap=0, t=0, n=(3, 10))
    # up into the hull, thick as a wing
    for s in (1, -1): patch(lambda u, v, s=s: (s * .75 * u + s * .28 + .10 * math.sin(v * 2 * math.pi), .55 + 4.6 * u, .15 + .75 * (1 - .25 * u) * math.cos(v * 2 * math.pi)), (0, 1), (0, 1), 'paint', 'pod', gap=0, t=0, n=(5, 18))
    for i in range(5 if fine else 0): box((0, .885 - .02 * i, 1.5 - .24 * i), (.62, .05, .10), 'dark', 'pod', by=.01)
    # blades, with a cap; they turn around z
    for i in range(6): w = 2 * math.pi * i / 6; patch(lambda u, v, w=w: (lambda d, q, c, tw: (d[0] * (.42 + 1.48 * u) + q[0] * (v - .5) * c * math.cos(tw), d[1] * (.42 + 1.48 * u) + q[1] * (v - .5) * c * math.cos(tw), Z - .02 + (v - .5) * c * math.sin(tw)))((math.sin(w), math.cos(w)), (math.cos(w), -math.sin(w)), .40 - .16 * u, .95 - .65 * u), (0, 1), (0, 1), 'blade', 'prop', gap=0, t=.025 if fine else 0, n=(7, 4), by=.004)
    spin([(.60, .30), (.60, -.02), (.52, -.30), (.42, -.42)], 'metal', (0, 0, Z), 'prop', axis=(0, 0, 1), n=30 if fine else 14)


def pilot():
    """Whoever steers it while nobody has it: a plain figure in a dark coat with a peaked cap, seen from outside only."""
    x, y, z = HIP; T = lambda p, r, m, n=12: tube([(x + a, y + b, z + c) for a, b, c in p], r, m, 'pilot', n=n)
    T([(0, -.05, -.02), (0, .12, -.05), (0, .34, -.09), (0, .50, -.09)], lambda k: .155 + .035 * math.sin(k * math.pi) - .04 * k, 'suit', 16)
    for s in (1, -1):
        T([(s * .10, -.03, .02), (s * .12, .0, .24), (s * .12, -.02, .42)], .075, 'suit'); T([(s * .12, -.02, .42), (s * .12, -.18, .50), (s * .12, -.30, .58)], .055, 'suit'); T([(s * .12, -.34, .54), (s * .12, -.33, .70)], .045, 'dark')
        T([(s * .19, .44, -.08), (s * .27, .30, .02), (s * .24, .20, .14)], .052, 'suit'); T([(s * .24, .20, .14), (s * .20, .25, .28), (s * .18, .28, .38)], .040, 'suit'); T([(s * .18, .28, .37), (s * .18, .30, .42)], .036, 'face')
    T([(0, .50, -.09), (0, .60, -.08)], .050, 'face'); spin([(0, -.13), (.06, -.115), (.092, -.04), (.098, .03), (.08, .09), (0, .12)], 'face', (x, y + .69, z - .055), 'pilot', n=18, squash=(.9, 1.08))
    spin([(.100, .035), (.112, .05), (.135, .095), (.12, .115), (0, .12)], 'suit', (x, y + .69, z - .055), 'pilot', n=20); patch(lambda u, v: (x + (u - .5) * .19, y + .725 - .02 * v - .03 * ((u - .5) * 2) ** 2, z + .03 + .085 * v * (1 - .5 * ((u - .5) * 2) ** 2)), (0, 1), (0, 1), 'dark', 'pilot', gap=0, t=.008, n=(8, 3), by=.002)


def every():
    outside(); engine()
    if kit.FINE: inside(); pilot()


if __name__ == '__main__':
    if SHOW:
        kit.FINE = True; every()
        # the engine beside it, only for the pictures
        for m in ('pod', 'prop'):
            for o in PARTS[m]: o.location = V((8.5, 2.6, 6))
        pack('near_')
        for m in ('pod', 'prop'):
            for o in [o for o in bpy.data.objects if o.name == 'near_' + m]: o.location = V((8.5, 2.6, 6))
        lights = (((14, 10, 26), (1, .85, .7), 2600, 8), ((-14, 12, 14), (.3, .7, 1), 2600, 8), ((-8, 4, -14), (1, .3, .8), 2200, 8), ((0, HEAD, 6), (1, .75, .5), 90, 3), ((0, HEAD - .1, 16.5), (.6, .8, 1), 40, 1.5))
        P = dict(front=((9, 3.4, 29), (0, 2.2, 14)), side=((22, 4, 8), (0, 2.4, 7)), eyes=((0, 2.62, 17.0), (0, 2.2, 19)), bridge=((1.7, 3.1, 14.2), (-.2, 1.9, 18.2)), lounge=((.2, 2.9, 12.8), (0, 1.9, 0)), engine=((13.5, 4.6, 12), (8.5, 2.9, 6)))
        names = argv[2:] or list(P); kit.show(WORK, [(k, *P[k]) for k in names], lights=lights, aim=(0, 2, 9))
    else:
        out = []
        for fine, prefix in ((True, 'near_'), (False, 'far_')): kit.FINE = fine; PARTS.clear(); every(); out += pack(prefix)
        kit.write(Path(WHAT).resolve() / 'airship.glb', out, unit=1300, grain=1024)
