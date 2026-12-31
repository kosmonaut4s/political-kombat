"""
The hover car that flies over the streets, with everything one sees through its glass. Built only in Blender; nothing was loaded.

  blender --background --factory-startup --python tools/sky/glider.py -- <work> show       pictures of the model
  blender --background --factory-startup --python tools/sky/glider.py -- <work> <assets>    glider.glb

Places are those of the game: x to its left, y up, z ahead, in metres, 0 is the lowest point in its middle. Seat, wheel and pedals are where POST in src/world/play/cabin.ts puts hips, hands and feet.
"""
import math, sys
from mathutils import Vector
from pathlib import Path
import bpy
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'blender'))
import kit
from kit import JOINTS, KIND, PARTS, V, box, look, pack, patch, spin, tube, turn

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, WHAT = Path(argv[0]).resolve(), argv[1]; SHOW = WHAT == 'show'; WORK.mkdir(parents=True, exist_ok=True)
KIND.update(paint=0, dark=1, metal=2, rubber=3, cloth=4, trim=5, glass=6, lamp=7, tail=8, neon=9, blade=10, jet=11, burn=12, screen=13, suit=14, visor=15, sign=16, line=17)
# where the driver sits: hips, middle of the wheel and how far it leans, both feet
HIP, WHEEL, TILT, FEET = (.37, .60, -.10), (.37, .95, .36), 24, ((.27, .50, .78), (.50, .47, .72))
JOINTS.update(body=(0, 0, 0), glass=(0, 0, 0), doorL=(1.0, .80, .66), doorR=(-1.0, .80, .66), paneL=(1.0, .80, .66), paneR=(-1.0, .80, .66), seat=HIP, wheel=WHEEL, pilot=(0, 0, 0), sign=(0, 1.47, -.30))
POD = (.84, .37, 1.50), 14
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for a in (('paint', (.10, .02, .16), .22, .5), ('dark', (.018, .018, .022), .35, .3), ('metal', (.35, .36, .40), .28, 1), ('rubber', (.012, .012, .014), .7, 0), ('cloth', (.10, .035, .045), .75, 0), ('trim', (.035, .036, .045), .6, 0), ('lamp', (.75, .9, 1), .3, 0, 9), ('tail', (1, .03, .06), .3, 0, 7),
          ('neon', (.05, .8, 1), .4, 0, 6), ('blade', (.08, .08, .1), .3, 1), ('jet', (.1, .6, 1), .4, 0, 3), ('burn', (1, .45, .15), .4, 0, 5), ('screen', (.1, .6, 1), .4, 0, 2), ('suit', (.09, .10, .14), .7, 0), ('visor', (.9, .5, .1), .1, 1), ('sign', (1, .75, .2), .4, 0, 4), ('line', (.05, .8, 1), .4, 0, 5)): look(*a)
look('glass', (.02, .03, .04), .03, 0); g = kit.LOOK['glass'].node_tree.nodes['Principled BSDF']; g.inputs['Alpha'].default_value = .18


# ---------- the skin: eight points around half of a cut, from the middle of the bottom to the middle of the top, each along the whole length ----------
def curve(*rows):
    """A smooth line through (z, value)."""
    zs, ys = zip(*rows); d = [(ys[min(i + 1, len(ys) - 1)] - ys[max(i - 1, 0)]) / (zs[min(i + 1, len(zs) - 1)] - zs[max(i - 1, 0)]) for i in range(len(zs))]
    def at(z):
        z = min(zs[-1], max(zs[0], z)); i = min(len(zs) - 2, next((k for k in range(len(zs) - 1) if z <= zs[k + 1]), len(zs) - 2)); h = zs[i + 1] - zs[i]; t = (z - zs[i]) / h
        return ys[i] * (2 * t ** 3 - 3 * t * t + 1) + d[i] * h * (t ** 3 - 2 * t * t + t) + ys[i + 1] * (3 * t * t - 2 * t ** 3) + d[i + 1] * h * (t ** 3 - t * t)
    return at
Z = (-2.42, -2.28, -1.98, -1.55, -1.12, -.85, -.30, .40, .85, 1.10, 1.50, 1.92, 2.22, 2.42)
C = lambda *v: curve(*zip(Z, v))
CUT = [
    (lambda z: 0, C(.52, .42, .31, .25, .20, .18, .17, .17, .18, .20, .24, .27, .31, .40)),
    (C(.52, .60, .55, .48, .57, .66, .68, .68, .66, .57, .48, .52, .62, .50), C(.52, .42, .31, .25, .20, .18, .17, .17, .18, .20, .24, .27, .31, .40)),
    (C(.74, .82, .68, .54, .74, .89, .92, .92, .89, .73, .53, .66, .80, .60), C(.56, .47, .40, .38, .28, .23, .22, .22, .23, .28, .38, .35, .35, .42)),
    (C(.86, .93, .82, .60, .80, .88, .87, .86, .86, .78, .58, .78, .90, .70), C(.63, .58, .58, .62, .50, .46, .45, .44, .44, .49, .57, .47, .43, .465)),
    (C(.90, .985, 1.05, 1.09, 1.06, 1.01, .97, .965, .985, 1.02, 1.05, 1.01, .92, .72), C(.75, .78, .81, .815, .80, .78, .745, .715, .70, .695, .68, .625, .56, .505)),
    (C(.80, .86, .90, .92, .90, .87, .84, .82, .82, .83, .84, .80, .72, .56), C(.84, .89, .925, .93, .915, .90, .875, .845, .825, .815, .785, .715, .63, .54)),
    (C(.42, .44, .46, .46, .46, .45, .43, .42, .42, .42, .42, .40, .36, .28), C(.86, .915, .955, .965, .96, .95, .92, .88, .86, .85, .81, .74, .65, .552)),
    (lambda z: 0, C(.865, .92, .96, .97, .965, .955, .925, .885, .865, .855, .815, .745, .655, .556)),
]
def skin(u, z, r=0.0):
    """The left side; `u` goes from 0 below to 7 on top."""
    u = min(7, max(0, u)); i = min(6, int(u)); t = u - i; p = [(CUT[k][0](z), CUT[k][1](z)) for k in (max(i - 1, 0), i, i + 1, min(i + 2, 7))]
    # the same bend goes on over the middle, so that there is no edge
    if i == 0: p[0] = (-p[2][0], p[2][1])
    if i == 6: p[3] = (-p[1][0], p[1][1])
    out = [.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(*p)]
    if r:
        e = 1e-3; a, b = skin(max(0, u - e), z), skin(min(7, u + e), z); n = Vector((b[1] - a[1], a[0] - b[0])); n.normalize(); out = [out[0] + n.x * r, out[1] + n.y * r]
    return out[0], out[1], z
deck = lambda x, z: next(((a[1] + (b[1] - a[1]) * ((a[0] - x) / max(1e-6, a[0] - b[0]))) for a, b in ((skin(4 + k / 16, z), skin(4 + (k + 1) / 16, z)) for k in range(48)) if a[0] >= x >= b[0]), CUT[7][1](z))


def panel(u, z, mat, move='body', n=(8, 8), **k):
    """A plate of the skin on both sides; what goes over the middle on top is one piece."""
    r = k.pop('r', 0.0)
    if u[1] > 7: patch(lambda a, b: skin(a, b, r) if a <= 7 else (lambda p: (-p[0], p[1], p[2]))(skin(14 - a, b, r)), u, z, mat, move, n=n, **k); return
    for s in (1, -1): patch((lambda a, b: skin(a, b, r)) if s > 0 else (lambda a, b: (lambda p: (-p[0], p[1], p[2]))(skin(-a, b, r))), u if s > 0 else (-u[1], -u[0]), z, mat, move if not move.startswith('door') and not move.startswith('pane') else move[:4] + ('L' if s > 0 else 'R'), n=n, **k)


# ---------- the glass: from the skin on both sides over the heads ----------
HIGH = curve((-1.74, .975), (-1.45, 1.13), (-1.05, 1.335), (-.60, 1.452), (-.15, 1.478), (.20, 1.43), (.55, 1.305), (.92, 1.10), (1.30, .865))
WIDE = curve((-1.74, .06), (-1.70, .34), (-1.58, .56), (-1.35, .72), (-1.05, .80), (-.60, .83), (0, .81), (.60, .795), (.88, .77), (1.08, .66), (1.20, .50), (1.27, .30), (1.30, .06))
def dome(a, z, r=0.0):
    """`a`: from 0 at the left edge over 1 in the middle to 2 at the right one."""
    w, y0 = WIDE(z), deck(min(WIDE(z), .84), z); h = max(.004, HIGH(z) - y0); t = a * math.pi / 2; c, s = math.cos(t), math.sin(t)
    return (w + r) * math.copysign(abs(c) ** .74, c), y0 + (h + r) * max(0, s) ** .86, z
def pane(a, z, mat='glass', move='glass', n=(10, 10), t=0, gap=0, **k):
    """On both sides, or over the middle where `a` ends at 2 minus its beginning."""
    if abs(a[0] + a[1] - 2) < 1e-6: patch(dome if not k.get('r') else (lambda x, y, r=k['r']: dome(x, y, r)), a, z, mat, move, n=n, t=t, gap=gap); return
    r = k.get('r', 0)
    for s in (1, -1): patch((lambda x, y: dome(x, y, r)) if s > 0 else (lambda x, y: dome(2 + x, y, r)), a if s > 0 else (-a[1], -a[0]), z, mat, move if move in ('body', 'glass') else move[:4] + ('L' if s > 0 else 'R'), n=n, t=t, gap=gap)


DOOR = (-.52, .66)
def build():
    fine = kit.FINE; L = 26 if fine else 12
    # what is behind the seams: seen from outside the dark ground of the plates, from inside the walls
    # but none where the doors are: one gets in there
    panel((0, 2.15), (-2.40, 2.40), 'trim', n=(9, 40 if fine else 18), t=0, gap=0, r=-.034)
    for z in ((-2.40, DOOR[0]), (DOOR[1], 2.40)): panel((2.15, 5.0), z, 'trim', n=(13, 16 if fine else 8), t=0, gap=0, r=-.034)
    panel((5.0, 9.0), (-2.40, -1.02), 'trim', n=(12, 12), t=0, gap=0, r=-.034); panel((5.0, 9.0), (.80, 2.40), 'trim', n=(12, 12), t=0, gap=0, r=-.034)
    # ---------- plates ----------
    panel((0, 1.0), (-2.36, 2.36), 'dark', n=(3, 24), t=.02)
    for z in ((-2.30, -1.98), (-1.10, DOOR[0]), (DOOR[0], DOOR[1]), (DOOR[1], 1.08), (1.92, 2.34)): panel((1.0, 2.15), z, 'dark', n=(5, 9))
    for z in ((-2.40, -1.98), (-1.10, DOOR[0]), (DOOR[1], 1.08), (1.92, 2.41)): panel((2.15, 3.55), z, 'paint', n=(8, 9))
    # the arches over what carries it
    for z in ((-1.98, -1.10), (1.08, 1.92)): panel((1.0, 3.0), z, 'dark', n=(6, 14))
    for z in ((-2.40, -1.10), (1.08, 2.41)): panel((3.55, 5.0), z, 'paint', n=(8, 20 if fine else 12))
    for z in ((-1.98, -1.10), (1.08, 1.92)): panel((3.0, 3.55), z, 'paint', n=(5, 14))
    for z in ((-1.10, DOOR[0]), (DOOR[1], 1.08)): panel((3.55, 5.0), z, 'paint', n=(8, 6))
    # bonnet, lid behind, both of three plates
    for u in ((5.0, 6.2),): panel(u, (.84, 2.41), 'paint', n=(8, L)); panel(u, (-2.40, -1.06), 'paint', n=(8, L))
    panel((6.2, 7.8), (.84, 2.41), 'paint', n=(8, L)); panel((6.2, 7.8), (-1.62, -1.06), 'dark', n=(8, 8)); panel((6.2, 7.8), (-2.40, -1.62), 'paint', n=(8, 12))
    # nose and stern
    for z, s in ((2.405, 1), (-2.405, -1)):
        ring = [skin(u / 4, z) for u in range(0, 29)]; ring = [(p[0], p[1]) for p in ring]
        for w in (1, -1): patch(lambda a, b, w=w, ring=ring, z=z, s=s: (lambda i, t: (w * (ring[i][0] + (ring[min(28, i + 1)][0] - ring[i][0]) * t) * b, .50 + (.16 if s < 0 else 0) + ((ring[i][1] + (ring[min(28, i + 1)][1] - ring[i][1]) * t) - .50 - (.16 if s < 0 else 0)) * b, z + s * .03 * (1 - b * b)))(int(min(27, a)), min(28, a) - int(min(27, a))), (0, 28), (.02, 1), 'dark', 'body', gap=0, t=0, n=(28, 4))
    # lamps: a line over the whole width that turns back into the wings, and three eyes on each side
    F = lambda x, d=0.0: (x, .478 + .052 * (x / .8) ** 2, 2.452 + d - .11 * (abs(x) / .8) ** 2.6)
    tube([F(-.80 + 1.6 * i / 24) for i in range(25)], .012, 'lamp', 'body', n=8)
    for s in (1, -1):
        for i in range(3): x = s * (.44 + .125 * i); q = F(x, -.012); box((q[0], q[1] - .045, q[2]), (.098, .046, .05), 'metal', 'body', by=.008, m=turn(s * (.10 + .10 * i), (0, 1, 0))); box((q[0], q[1] - .045, q[2] + .022), (.078, .028, .018), 'lamp', 'body', by=.004, m=turn(s * (.10 + .10 * i), (0, 1, 0)))
        tube([(s * a, b, c) for a, b, c in [skin(3.72, z, .008) for z in (2.38, 2.30, 2.20, 2.06)]], lambda k: .013 - .006 * k, 'lamp', 'body', n=8)
        # behind: a red bar around the corners, a fin with a light on its edge, the exhaust of the drive
        tube([(s * a, b, c) for a, b, c in [skin(4.05, z, .006) for z in (-2.41, -2.30, -2.14, -1.94)]], lambda k: .016 - .008 * k, 'tail', 'body', n=8)
        fin = [(-2.02, 0), (-2.34, .27), (-2.50, .29), (-2.40, 0)]; base = lambda z: (.80, deck(.80, z))
        for x0, mat in ((0, 'paint'),): patch(lambda a, b, s=s: (s * (.79 + .10 * b + (.012 if a < 0 else -.012)), deck(.80, max(-2.40, -2.02 - .40 * abs(a))) - .02 + (.31 - .03 * (1 - abs(a))) * b * (min(1, abs(a) * 3.2 + .12) if abs(a) < .28 else 1), -2.02 - .40 * abs(a) - .13 * b), (-1, 1), (0, 1), mat, 'body', gap=0, t=0, n=(20, 6))
        tube([(s * (.79 + .10 * b), deck(.80, -2.40) - .02 + .31 * b, -2.424 - .13 * b) for b in (0.05, .35, .7, 1)], .009, 'neon', 'body', n=6)
        E = (s * .40, .665, -2.44); spin([(.15, .08), (.165, -.02), (.16, -.075), (.145, -.085), (.132, -.075), (.125, .03)], 'metal', E, 'body', axis=(0, 0, 1), n=30, squash=(1.45, .74)); spin([(.126, .005), (0, .005)], 'burn', E, 'body', axis=(0, 0, 1), n=30, squash=(1.45, .74), uv=lambda p, E=E: ((p[0] - E[0]) / .18, (p[1] - E[1]) / .094))
        for i in range(4): box((s * (.20 + i * .135), .455 + .012 * i, -2.36), (.022, .13, .16), 'dark', 'body', by=.005)
        # line of light on the sill, an intake behind the door, a grip
        tube([(s * a, b, c) for a, b, c in [skin(1.62, -.98 + 2.0 * i / 14, .010) for i in range(15)]], .011, 'neon', 'body', n=8)
        q = skin(4.0, -.86, .004); box((s * (q[0] - .015), .635, -.80), (.05, .13, .30), 'dark', 'body', by=.012, m=turn(-s * .10, (0, 1, 0)))
        for i in range(3): box((s * (q[0] + .006), .595 + .04 * i, -.80), (.03, .012, .27), 'metal', 'body', by=.003, m=turn(-s * .10, (0, 1, 0)))
        # mirrors are cameras today
        box((s * .985, .93, .70), (.17, .032, .05), 'dark', 'body', by=.012, m=turn(s * .25, (0, 0, 1))); box((s * 1.075, .952, .705), (.05, .05, .09), 'dark', 'body', by=.016); box((s * 1.075, .952, .755), (.022, .022, .012), 'lamp', 'body', by=.004)
    tube([(x, .800 + .02 * (1 - (x / .86) ** 2), -2.452 + .03 * (x / .86) ** 2) for x in [-.86 + 1.72 * i / 16 for i in range(17)]], .013, 'tail', 'body', n=8)
    box((0, .575, -2.43), (.42, .10, .03), 'metal', 'body', by=.006); box((0, .575, -2.449), (.38, .075, .006), 'screen', 'body', by=0, uv=lambda p: (2.1 + .8 * (.5 - p[0] / .38), .5 + (p[1] - .575) / .075))
    for s in (1, -1): tube([(s * .34, .165, -1.5 + 3.0 * i / 6) for i in range(7)], .016, 'neon', 'body', n=6)
    # ---------- what carries it: a ring with blades that turn, lying in each arch ----------
    (px, py, pz), lean = POD
    for s in (1, -1):
        for e in (1, -1):
            at, a = (s * px, py, e * pz), (s * math.sin(math.radians(lean)), math.cos(math.radians(lean)), 0); k = dict(axis=a, n=40 if fine else 18)
            spin([(.285, .055), (.300, .085), (.325, .092), (.350, .075), (.362, .03), (.362, -.04), (.345, -.085), (.315, -.098), (.292, -.080), (.285, -.045), (.285, .055)], 'metal', at, 'body', **k)
            spin([(.364, .018), (.372, .010), (.372, -.012), (.364, -.020)], 'neon', at, 'body', **k); spin([(.283, -.066), (0, -.066)], 'jet', at, 'body', uv=lambda p, at=at: ((p[0] - at[0]) / .28, (p[2] - at[2]) / .28), **k)
            spin([(.07, -.075), (.075, .02), (.055, .06), (.02, .078), (0, .08)], 'dark', at, 'body', axis=a, n=18 if fine else 8)
            ax = Vector(a); f = Vector((0, 0, 1)); r = f.cross(ax)
            for i in range(7 if fine else 5):
                w = 2 * math.pi * i / (7 if fine else 5); d, q = r * math.cos(w) + f * math.sin(w), f * math.cos(w) - r * math.sin(w)
                # the numbers say around what a blade turns: see the shader
                patch(lambda u, v, at=at, d=d, q=q, ax=ax: tuple(Vector(at) + d * (.06 + .215 * u) + q * (v - .5) * (.085 + .05 * u) + ax * ((.5 - v) * (.07 - .045 * u) + .01)), (0, 1), (0, 1), 'blade', 'body', gap=0, t=.006 if fine else 0, n=(4, 3), by=0, uv=lambda p, s=s, e=e: (s, e))
            for i in range(3): w = 2 * math.pi * (i + .25) / 3; d = r * math.cos(w) + f * math.sin(w); tube([tuple(Vector(at) + d * .06 - ax * .05), tuple(Vector(at) + d * .29 - ax * .05)], .011, 'dark', 'body', n=6)
            box((s * .60, py + .02, e * pz), (.22, .09, .16), 'dark', 'body', by=.02)
    # ---------- doors: they go up like wings ----------
    panel((2.15, 5.0), DOOR, 'paint', 'door', n=(14, 14)); panel((2.35, 4.98), (DOOR[0] + .03, DOOR[1] - .03), 'trim', 'door', n=(10, 8), t=0, gap=0, r=-.075)
    for s, m in ((1, 'doorL'), (-1, 'doorR')):
        tube([(s * a, b, c) for a, b, c in [skin(4.62, z, -.085) for z in (-.40, -.1, .25, .56)]], .008, 'line', m, n=6); q = skin(3.9, -.05, -.10); box((s * q[0], q[1], .02), (.05, .05, .44), 'cloth', m, by=.018); q = skin(4.35, -.30, .010); box((s * q[0], q[1], -.33), (.012, .022, .15), 'metal', m, by=.004)
        tube([(s * a, b, c) for a, b, c in [skin(3.62, z, .002) for z in (-.48, -.2, .2, .62)]], .0055, 'neon', m, n=6)
    pane((0, .60), (DOOR[0] + .02, .52), move='pane', n=(10, 12)); pane((.585, .635), (DOOR[0] + .02, .50), 'dark', 'door', n=(3, 12), t=.02, r=.004); pane((0, .60), (DOOR[0] - .005, DOOR[0] + .035), 'dark', 'door', n=(10, 2), t=.02, r=.004); pane((0, .60), (.50, .535), 'dark', 'door', n=(10, 2), t=.02, r=.004)
    # ---------- the other panes and what holds them ----------
    pane((.02, 1.98), (.56, 1.295), n=(28, 14)); pane((.02, 1.98), (-1.735, -1.03), n=(28, 14)); pane((.02, .60), (-1.0, DOOR[0] - .02), n=(10, 8)); pane((.655, 1.345), (-1.0, .52), n=(16, 20))
    for z in ((.52, .565), (-1.045, -.995)): pane((0, 2), z, 'dark', 'body', n=(32, 2), t=.028, r=.007)
    for z in ((-.995, DOOR[0] - .005), (DOOR[0], .52)): pane((.625, .665), z, 'dark', 'body', n=(3, 12), t=.028, r=.007)
    pane((0, .64), (DOOR[0] - .035, DOOR[0] - .006), 'dark', 'body', n=(12, 2), t=.028, r=.007)
    pane((.96, 1.04), (-1.0, .52), 'dark', 'body', n=(4, 14), t=.024, r=.006)
    for s in (1, -1): tube([(s * (WIDE(z) + .004), deck(min(WIDE(z), .84), z) + .004, z) for z in [1.30 - 3.04 * (i / 40) for i in range(41)] if not DOOR[0] < z < DOOR[1]][:16], .014, 'dark', 'body', n=6); tube([(s * (WIDE(z) + .004), deck(min(WIDE(z), .84), z) + .004, z) for z in [-.54 - 1.20 * (i / 20) for i in range(21)]], .014, 'dark', 'body', n=6)
    if fine: inside()
    # ---------- the sign of a taxi ----------
    box((0, 1.515, -.30), (.62, .125, .10), 'dark', 'sign', by=.028)
    for s in (1, -1): box((0, 1.515, -.30 + s * .052), (.55, .088, .004), 'sign', 'sign', by=0, uv=lambda p, s=s: (.5 - s * p[0] / .55, .5 + (p[1] - 1.515) / .088))


def inside():
    """From far away nobody looks in there: the glass is dark then."""
    fine = True
    box((0, .355, -.18), (1.50, .03, 2.30), 'rubber', 'body', by=0); box((0, .50, .98), (1.40, .56, .04), 'trim', 'body', by=0, m=turn(-.35, (1, 0, 0)))
    # the step in each door, with a line of light
    for s in (1, -1): box((s * .775, .305, .07), (.075, .13, 1.15), 'metal', 'body', by=.012); tube([(s * .775, .373, -.44), (s * .775, .373, .58)], .006, 'line', 'body', n=6)
    # the board: a padded wing from door to door, carbon behind it, below it a shelf, in front of the driver a hood
    prof = [(.80, .40), (.86, .36), (.895, .42), (.905, .52), (.893, .70), (.873, .846)]
    def board(u, v):
        i = min(4, int(u)); t = u - i; w = abs(v - .5) * 2; (y0, z0), (y1, z1) = prof[i], prof[i + 1]; x = (v - .5) * 1.50 * (1 - .012 * u)
        # towards the doors it comes forward, and at the pane it is as round as the bonnet
        return x, y0 + (y1 - y0) * t - .055 * (x / .82) ** 2 * max(0, (u - 3) / 2), z0 + (z1 - z0) * t - .10 * w ** 2.4 * max(0, 1 - u / 3)
    for part, mat in (((0, 2.55), 'cloth'), ((2.55, 5), 'dark')): patch(board, part, (0, 1), mat, 'body', gap=0, t=0, n=(10, 24))
    tube([(x, deck(abs(x), .846) + .004, .846) for x in [-.80 + 1.6 * i / 24 for i in range(25)]], .012, 'rubber', 'body', n=8)
    seam = lambda k: [((-.70 + 1.4 * i / 20), .910 + .004 * k, .468 + .022 * k - .02 * (abs(-1 + .1 * i)) ** 2.4) for i in range(21)]; tube(seam(0), .007, 'metal', 'body', n=6); tube(seam(1), .0045, 'line', 'body', n=6)
    # air for the pane, two vents for whoever sits beside, and their own small display
    for i in range(15): x = -.56 + .08 * i; box((x, .884 - .040 * (x / .82) ** 2, .785), (.055, .006, .030), 'rubber', 'body', by=.002, m=turn(.14, (1, 0, 0)))
    for w in (-.34, -.58):
        z = .386 - .05 * (abs(w) / .75) ** 2.4; spin([(.034, 0), (.037, .010), (.030, .014), (.027, -.002), (0, -.002)], 'metal', (w, .880, z), 'body', axis=(0, .86, -.50), n=24)
        for k in (-1, 0, 1): box((w, .884 + .0075 * k, z - .002 + .013 * k), (.046, .004, .008), 'dark', 'body', by=.001, m=turn(-1.05, (1, 0, 0)))
    box((-.47, .926, .575), (.27, .050, .02), 'dark', 'body', by=.006, m=turn(math.radians(20), (1, 0, 0))); box((-.47, .926, .563), (.25, .034, .004), 'screen', 'body', by=0, m=turn(math.radians(20), (1, 0, 0)), uv=lambda p: (.04 + .9 * (.5 - (p[0] + .47) / .25), .5 + (p[1] - .926) / .034))
    box((0, .735, .56), (1.40, .13, .26), 'trim', 'body', by=.03, m=turn(.2, (1, 0, 0))); tube([(x, .803, .43 - .06 * (abs(x) / .7) ** 2.4) for x in [-.70 + 1.4 * i / 14 for i in range(15)]], .006, 'line', 'body', n=6)
    x, y, z = WHEEL; box((x, .990, z + .295), (.39, .020, .15), 'dark', 'body', by=.009, m=turn(.10, (1, 0, 0))); box((x, .925, z + .240), (.37, .125, .014), 'dark', 'body', by=.006, m=turn(math.radians(20), (1, 0, 0))); box((x, .925, z + .225), (.34, .105, .012), 'screen', 'body', by=0, m=turn(math.radians(20), (1, 0, 0)), uv=lambda p, x=x: (.5 - (p[0] - x) / .34, .5 + (p[1] - .925) / .10))
    box((-.03, .945, z + .215), (.26, .17, .016), 'dark', 'body', by=.006, m=turn(math.radians(22), (1, 0, 0))); box((-.03, .945, z + .205), (.24, .15, .006), 'screen', 'body', by=0, m=turn(math.radians(22), (1, 0, 0)), uv=lambda p: (1.05 + .9 * (.5 - (p[0] + .03) / .24), .5 + (p[1] - .945) / .145))
    # between the seats: a tunnel with a lever for the height, a strip of light and two cups
    box((0, .47, -.10), (.19, .22, 1.06), 'trim', 'body', by=.03); box((0, .588, -.02), (.13, .012, .80), 'dark', 'body', by=.004); spin([(.030, 0), (.034, .02), (.026, .035), (.013, .05), (.011, .13), (.024, .15), (.027, .175), (.018, .195), (0, .20)], 'metal', (0, .59, .17), 'body', axis=(0, 1, -.18), n=16)
    for w in (-.14, -.25): spin([(.036, 0), (.040, .012), (.034, .013), (.031, -.02), (0, -.02)], 'metal', (0, .594, w), 'body', n=18)
    for s in (1, -1): tube([(s * .070, .592, -.42), (s * .070, .592, .36)], .0045, 'line', 'body', n=5)
    for a, b in ((FEET[0], .07), (FEET[1], .10)): box((a[0], a[1] - .085, a[2] + .045), (b, .13, .012), 'metal', 'body', by=.004, m=turn(-.75, (1, 0, 0)))
    # seats: that of the driver is a piece of its own, because it stands where whoever drives needs it
    def seat(cx, move, at=HIP):
        o = (cx, at[1], at[2]); lean_ = math.radians(24)
        def cushion(u, v): w = (u - .5) * 2; return o[0] + w * .235, o[1] - .115 + .055 * abs(w) ** 3 + .035 * v ** 3 - .012 * math.sin(v * math.pi), o[2] - .14 + .53 * v
        def back(u, v, r=0.0): w = (u - .5) * 2; wide = .235 - .07 * max(0, v - .55) * 2; q = .02 + .66 * v; d = -.115 + .075 * abs(w) ** 3 * (1 - .5 * v) + .03 * math.sin(v * math.pi * 1.1) + r; return o[0] - w * wide, o[1] - .06 + q * math.cos(lean_) + d * math.sin(lean_), o[2] - .02 - q * math.sin(lean_) + d * math.cos(lean_)
        N = 14 if fine else 6
        patch(lambda u, v: cushion(u, 1 - v), (0, 1), (0, 1), 'cloth', move, gap=0, t=.09, n=(N, N), by=.022); patch(lambda u, v: back(u, v), (0, 1), (0, 1), 'cloth', move, gap=0, t=.075, n=(N, N), by=.022)
        q = lambda h, d: (o[0], o[1] - .06 + h * math.cos(lean_) + d * math.sin(lean_), o[2] - .02 - h * math.sin(lean_) + d * math.cos(lean_))
        box(q(.79, -.085), (.23, .15, .085), 'cloth', move, by=.03, m=turn(-lean_, (1, 0, 0)))
        for s in (1, -1): a, b = q(.66, -.10), q(.76, -.10); tube([(a[0] + s * .05, a[1], a[2]), (b[0] + s * .05, b[1], b[2])], .009, 'metal', move, n=6); c = [q(.10 + .56 * i / 6, -.045) for i in range(7)]; tube([(p[0] + s * (.170 - .030 * i / 6), p[1], p[2]) for i, p in enumerate(c)], .0045, 'line', move, n=5)
        box((o[0], o[1] - .20, o[2] + .10), (.34, .09, .42), 'trim', move, by=.02)
    seat(HIP[0], 'seat'); seat(-HIP[0], 'body')
    # the bench behind
    for s in (1, -1): box((s * .36, .47, -.86), (.62, .16, .42), 'cloth', 'body', by=.05); box((s * .36, .74, -1.10), (.62, .52, .13), 'cloth', 'body', by=.05, m=turn(-.35, (1, 0, 0))); tube([(s * .10, .56, -.66), (s * .62, .56, -.66)], .005, 'line', 'body', n=5)
    box((0, .945, -1.36), (1.34, .02, .50), 'trim', 'body', by=0)
    # the wheel: open on top
    ax = turn(math.radians(TILT), (1, 0, 0)); P = lambda a, b, c=0.0: tuple(Vector(WHEEL) + Vector((lambda q: (q.x, q.z, -q.y))(ax @ V((a, b, c)))))
    rim = [P(.17 * math.sin(w) * 1.02, .17 * -math.cos(w) * .82) for w in [math.radians(-128 + 256 * i / 28) for i in range(29)]]; tube(rim, .0155, 'rubber', 'wheel', n=10)
    box(WHEEL, (.115, .075, .035), 'dark', 'wheel', by=.012, m=ax)
    for s in (1, -1): tube([P(s * .05, 0), P(s * .165, .008)], .011, 'metal', 'wheel', n=8); tube([P(s * .172, -.035, -.017), P(s * .176, .035, -.017)], .005, 'line', 'wheel', n=5)
    tube([P(0, -.02), P(0, -.138)], .010, 'metal', 'wheel', n=8); box(P(0, .002, -.021), (.05, .022, .004), 'line', 'wheel', by=0, m=ax); tube([P(0, 0, .02), P(0, -.02, .22)], .028, 'dark', 'wheel', n=10)
    # ---------- who flies it when nobody of the players does: with a helmet, both hands on the wheel ----------
    hx, hy, hz = HIP; lean_ = math.radians(20); up = lambda h, d=0.0, w=0.0: (hx + w, hy + h * math.cos(lean_) + d * math.sin(lean_), hz - h * math.sin(lean_) + d * math.cos(lean_)); A = (0, math.cos(lean_), -math.sin(lean_)); m = 26 if fine else 10
    spin([(0, -.10), (.12, -.09), (.155, 0), (.140, .14), (.165, .30), (.178, .40), (.150, .475), (.07, .515), (.055, .56)], 'suit', (hx, hy, hz), 'pilot', axis=A, n=m, squash=(.72, 1.06))
    for s in (1, -1):
        knee = (hx + s * .12, hy + .07, hz + .40); foot = (FEET[0] if s < 0 else FEET[1]); tube([(hx + s * .085, hy - .01, hz + .02), (hx + s * .11, hy + .045, hz + .22), knee], lambda k: .078 - .02 * k, 'suit', 'pilot', n=10); tube([knee, ((knee[0] + foot[0]) / 2, (knee[1] + foot[1]) / 2 + .015, (knee[2] + foot[2]) / 2), foot], lambda k: .056 - .014 * k, 'suit', 'pilot', n=10); box((foot[0], foot[1] - .015, foot[2] + .05), (.085, .075, .22), 'rubber', 'pilot', by=.025, m=turn(-.55, (1, 0, 0)))
        sh, hand = up(.42, 0, s * .185), P(s * .172, 0); elbow = (hx + s * .285, (sh[1] + hand[1]) / 2 - .115, (sh[2] + hand[2]) / 2 - .02); tube([sh, elbow], lambda k: .056 - .012 * k, 'suit', 'pilot', n=10); tube([elbow, hand], lambda k: .044 - .012 * k, 'suit', 'pilot', n=10); spin([(0, -.045), (.034, -.03), (.042, 0), (.034, .032), (0, .045)], 'rubber', hand, 'pilot', n=10); tube([up(.12, .115, s * .06), up(.40, .125, s * .085)], .012, 'line', 'pilot', n=5)
    head = up(.665, .03); spin([(0, -.125), (.075, -.115), (.112, -.06), (.124, .01), (.112, .075), (.070, .122), (0, .138)], 'paint', head, 'pilot', axis=(0, .985, -.17), n=m, squash=(1.12, .94))
    patch(lambda u, v, head=head: (head[0] + .125 * math.sin(u) * math.cos(v * .9) * .985, head[1] + .012 + .115 * math.sin(v), head[2] + .147 * math.cos(u) * math.cos(v * .9) - .004), (1.15, -1.15), (-.42, .52), 'visor', 'pilot', gap=0, t=0, n=(12, 6))


build(); near = pack('near_'); PARTS.clear()
if SHOW:
    kit.show(WORK, (('vorn', (3.6, 2.0, 5.2), (0, .72, .3)), ('seite', (6.6, 1.3, 0), (0, .75, 0)), ('hinten', (3.4, 2.3, -5.4), (0, .75, -.3)), ('oben', (2.6, 5.4, -3.2), (0, .7, 0)), ('innen', (.36, 1.27, -.17), (.20, .86, 1.0)), ('fahrer', (1.8, 1.5, 1.9), (.2, .95, 0))), aim=(0, .7, 0))
else:
    kit.FINE = False; build(); far = pack('far_')
    kit.write(Path(WHAT).resolve() / 'glider.glb', near + far, unit=12000)
