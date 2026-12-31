"""
The bear that dances on its cassette player in the squares of the city. Built only in Blender; nothing was loaded.

  blender --background --factory-startup --python tools/fest/bear.py -- <work> show       pictures of the model
  blender --background --factory-startup --python tools/fest/bear.py -- <work> <assets>    bear.glb

Places are those of the game: x to its left, y up, z ahead, in metres. Every moving part is a piece of its own around the place it turns at (JOINTS, the same as in src/world/view/BearShow.ts).
Every corner knows what it is made of or how it glows and how open to the sky it is (`_part`), see FestLook.ts.
"""
import bpy, math, sys
from mathutils import Vector
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'blender'))
import kit
from kit import JOINTS, KIND, PARTS, S, V, box, look, pack, patch, spin, tube, turn

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, WHAT = Path(argv[0]).resolve(), argv[1]; SHOW = WHAT == 'show'; WORK.mkdir(parents=True, exist_ok=True)
KIND.update(gold=0, rose=1, metal=2, rubber=3, seam=4, ring=5, eyeL=6, eyeR=7, slot=8, coin=9, glass=10, fur=11, cream=12, silver=13, screen=14, sign=15, tiles=16, bars=17)
B = 1.70   # how high the player is on which it stands
T = B + .28   # what its trunk, its arms and its head are measured from: so much longer are its legs
W, D = 5.6, 1.9
JOINTS.update({'box': (0, 0, 0), 'coneL': (1.86, .80, D / 2), 'coneR': (-1.86, .80, D / 2), 'reelL': (.36, .98, D / 2), 'reelR': (-.36, .98, D / 2),
               'hips': (0, T + .90, 0), 'chest': (0, T + 1.12, 0), 'head': (0, T + 2.24, .02), 'jaw': (0, T + 2.47, .30), 'tail': (0, T + .98, -.62)})
SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE = (.80, T + 1.98, 0), (1.02, T + 1.48, 0), (1.10, T + 1.04, .10), (.36, B + 1.12, .02), (.43, B + .64, .07), (.44, B + .20, .02)
for s, q in ((1, 'L'), (-1, 'R')):
    for name, p in (('arm', SHOULDER), ('fore', ELBOW), ('thigh', HIP), ('shin', KNEE), ('foot', ANKLE), ('ear', (.37, T + 3.03, .04))): JOINTS[name + q] = (s * p[0], p[1], p[2])
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for a in (('gold', (1, .62, .16), .2, 1), ('rose', (.95, .42, .30), .26, 1), ('metal', (.10, .10, .12), .35, 1), ('rubber', (.015, .015, .018), .7, 0), ('seam', (0, .75, 1), .5, 0, 4), ('ring', (1, .15, .7), .5, 0, 5), ('eyeL', (.2, .9, 1), .3, 0, 5), ('eyeR', (.2, .9, 1), .3, 0, 5), ('slot', (1, .5, .2), .5, 0, 4), ('coin', (1, .66, .2), .24, 1),
          ('glass', (.01, .012, .02), .05, 0), ('fur', (.30, .12, .05), .32, .6), ('cream', (.75, .52, .33), .5, .1), ('silver', (.62, .63, .68), .28, .9), ('screen', (.05, .5, .9), .3, 0, 2), ('sign', (1, .2, .7), .3, 0, 2), ('tiles', (.5, .1, .6), .3, 0, 1.5), ('bars', (.1, .8, 1), .3, 0, 2)): look(*a)


def smooth(rows, y):
    """What stands beside `y` in the rows (y, …), softly."""
    k = max(0, min(len(rows) - 2, next((i for i in range(len(rows) - 1) if rows[i + 1][0] >= y), len(rows) - 2))); a, b, c, d = (rows[max(0, min(len(rows) - 1, k + i))] for i in (-1, 0, 1, 2)); t = max(0, min(1, (y - b[0]) / (c[0] - b[0])))
    return [.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3) for p, q, r, s in zip(a[1:], b[1:], c[1:], d[1:])]
# how wide it is, how deep, and how far ahead its middle
TRUNK = [(.56, .24, .22, 0), (.62, .50, .44, 0), (.80, .70, .61, .02), (1.02, .79, .71, .06), (1.26, .83, .77, .09), (1.50, .83, .74, .08), (1.74, .82, .66, .04), (1.96, .74, .55, .01), (2.12, .56, .43, 0), (2.22, .36, .33, 0), (2.28, .30, .29, 0)]
def trunk(u, v, r=0.0):
    """u goes around once from the front over its left side, v is its height above T."""
    a = 2 * math.pi * u; x, z, m = smooth(TRUNK, v); return (x + r) * S(math.sin(a), .95), T + v, m + (z + r) * S(math.cos(a), .95)
def ball(at, size, flat=1.0):
    """u goes around once from the front over its left side, v from below to the top."""
    def f(u, v, r=0.0): a, w = 2 * math.pi * u, max(1e-4, math.sin(math.pi * min(.9999, max(.0001, v)))) ** .92; return at[0] + (size[0] * w + r) * S(math.sin(a), flat), at[1] - (size[1] + r) * math.cos(math.pi * v), at[2] + (size[2] * w + r) * S(math.cos(a), flat)
    return f
skull = ball((0, T + 2.66, .03), (.575, .50, .50), .95)
def limb(a, b, ra, rb, fat=.0):
    """From one joint to the next, thicker in between."""
    p, q = Vector(a), Vector(b); d = (q - p).normalized(); side = Vector((1, 0, 0)); side = (side - d * side.dot(d)).normalized(); up = d.cross(side)
    def f(u, v, r=0.0): w = -2 * math.pi * u; k = ra + (rb - ra) * v + fat * math.sin(math.pi * min(1, max(0, v))) + r; return tuple(p + (q - p) * v + (side * math.sin(w) + up * -math.cos(w)) * k)
    return f
def armour(f, cuts, rows, mat, move, n=40, gap=.007, t=.028, m=6, seam=.026, ends=None):
    """What glows below, and the plates on it."""
    lo, hi = ends or (rows[0], rows[-1]); patch(lambda u, v: f(u, v, -seam), (0, 1), (lo, hi), 'seam', move, gap=0, t=0, n=(n, max(6, m * len(rows))), closed=True)
    for i, (v0, v1) in enumerate(zip(rows, rows[1:])):
        c = cuts[i % len(cuts)]
        for a, b in zip(c, c[1:]): patch(f, (a, b), (v0, v1), mat, move, gap=gap, t=t, n=(max(4, round((b - a) * n)), m))
SIX, OFF, FOUR = [-1 / 12 + i / 6 for i in range(7)], [i / 6 for i in range(7)], [-.125 + i / 4 for i in range(5)]


def player():
    """The cassette player: as wide as a car, with all that belongs on it."""
    m, H, F = 'box', B, D / 2
    box((0, H / 2 + .04, 0), (W, H - .12, D), 'silver', m, by=.10); box((0, .07, 0), (W - .5, .10, D - .4), 'rubber', m, by=.03)
    tube([(x * (W / 2 - .02), .10, z * (F - .02)) for x, z in ((1, -1), (1, 1), (-1, 1), (-1, -1), (1, -1))], .035, 'ring', m, n=8)
    # the floor on which one dances, with a rail of light around it
    box((0, H - .02, 0), (W - .36, .06, D - .30), 'metal', m, by=.015); box((0, H + .012, 0), (W - .52, .02, D - .44), 'tiles', m, by=0, uv=lambda p: (p[0], p[2]))
    tube([(x * (W / 2 - .15), H + .02, z * (F - .12)) for x, z in ((1, -1), (1, 1), (-1, 1), (-1, -1), (1, -1))], .022, 'ring', m, n=8)
    # corners of rubber, as on everything that has to go on tour
    for x in (1, -1):
        for y in (.13, H - .10):
            for z in (1, -1): box((x * (W / 2 - .16), y, z * (F - .13)), (.40, .24, .34), 'rubber', m, by=.06)
    # the front: a dark plate with two loudspeakers in it
    box((0, .80, F), (W - .62, 1.36, .05), 'metal', m, by=.02)
    for s in (1, -1):
        at = (s * 1.86, .80, F); k = dict(axis=(0, 0, 1), n=56)
        spin([(.70, .0), (.70, .07), (.67, .10), (.61, .10), (.585, .07), (.585, .03)], 'silver', at, m, **k); spin([(.735, .02), (.755, .045), (.735, .07), (.71, .07)], 'ring', at, m, **k); spin([(.585, .02), (.30, -.10), (0, -.10)], 'rubber', at, m, **k)
        for i in range(8): w = math.pi * (i + .5) / 4; spin([(.022, .0), (.022, .012), (.012, .02), (0, .02)], 'gold', (at[0] + .64 * math.cos(w), at[1] + .64 * math.sin(w), at[2] + .098), m, axis=(0, 0, 1), n=10)
        # and one that is small, in the corner
        for q in (1, -1): spin([(.105, 0), (.105, .05), (.085, .06), (.075, .03), (0, .045)], 'metal', (s * 1.02, .80 + q * .50, F + .02), m, axis=(0, 0, 1), n=24); spin([(.112, .03), (.12, .04), (.112, .05), (.105, .05)], 'ring', (s * 1.02, .80 + q * .50, F + .02), m, axis=(0, 0, 1), n=24)
    # the cassette behind its window, keys below it, and above it what the music does
    box((0, .98, F + .02), (1.50, .66, .05), 'silver', m, by=.02); box((0, .98, F + .035), (1.36, .54, .04), 'glass', m, by=.01); box((0, 1.17, F + .06), (1.10, .10, .012), 'cream', m, by=0)
    tube([(x * .66, .98 + y * .25, F + .058) for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1), (1, -1))], .010, 'ring', m, n=6)
    for s in (1, -1): spin([(.165, 0), (.165, .02), (.15, .025), (.135, .025), (.135, .0)], 'cream', (s * .36, .98, F + .05), m, axis=(0, 0, 1), n=32)
    box((0, 1.41, F + .02), (1.62, .22, .05), 'glass', m, by=.01); box((0, 1.41, F + .048), (1.56, .17, .004), 'bars', m, by=0, uv=lambda p: (p[0] / 1.56 + .5, (p[1] - 1.325) / .17))
    for i in range(6): box((-.55 + i * .22, .53, F + .05), (.19, .13, .10), 'gold' if i == 1 else 'silver', m, by=.02)
    box((0, .33, F + .02), (1.70, .20, .05), 'glass', m, by=.01); box((0, .33, F + .048), (1.62, .162, .004), 'sign', m, by=0, uv=lambda p: (p[0] / 1.62 + .5, (p[1] - .249) / .162))
    # the back says it as well, larger
    box((0, .84, -F), (W - 1.0, .62, .05), 'glass', m, by=.015); box((0, .84, -F - .028), (W - 1.1, .45, .004), 'sign', m, by=0, uv=lambda p: (.5 - p[0] / (W - 1.1), (p[1] - .615) / .45))
    for s in (1, -1): box((s * (W / 2), .84, 0), (.05, .86, 1.05), 'metal', m, by=.02); [tube([(s * (W / 2 + .035), .55 + i * .14, -.42), (s * (W / 2 + .035), .55 + i * .14, .42)], .014, 'ring' if i == 2 else 'silver', m, n=6) for i in range(5)]
    # the handle folded back, and two aerials
    tube([(-2.35, H - .06, -F + .16), (-2.35, H + .30, -F - .08), (-2.2, H + .42, -F - .14), (2.2, H + .42, -F - .14), (2.35, H + .30, -F - .08), (2.35, H - .06, -F + .16)], .055, 'silver', m, n=12); tube([(-1.1, H + .42, -F - .14), (1.1, H + .42, -F - .14)], .085, 'rubber', m, n=14)
    for s in (1, -1): a, b = Vector((s * 2.5, H, -.62)), Vector((s * 3.35, H + 1.75, -.95)); tube([tuple(a), tuple(a.lerp(b, .5)), tuple(b)], lambda t: .026 - .014 * t, 'silver', m, n=8); spin([(0, -.05), (.035, -.036), (.05, 0), (.035, .036), (0, .05)], 'ring', tuple(b), m, n=14)


def moving():
    """The membranes, and the wheels of the cassette."""
    for s, q in ((1, 'L'), (-1, 'R')):
        x, y, z = JOINTS['cone' + q]; k = dict(axis=(0, 0, 1), n=48); spin([(.575, .055), (.545, .075), (.515, .055), (.30, -.03), (.215, -.05)], 'rubber', (x, y, z), 'cone' + q, **k); spin([(.225, -.05), (.215, .0), (.15, .045), (0, .065)], 'gold', (x, y, z), 'cone' + q, **k); spin([(.40, .013), (.412, .022), (.42, .024), (.41, .008)], 'ring', (x, y, z), 'cone' + q, **k)
        x, y, z = JOINTS['reel' + q]; spin([(.13, .05), (.13, .07), (.07, .075), (.07, .05)], 'silver', (x, y, z), 'reel' + q, axis=(0, 0, 1), n=28)
        for i in range(6): w = math.pi * i / 3; box((x + .052 * math.cos(w), y + .052 * math.sin(w), z + .062), (.04, .018, .02), 'gold', 'reel' + q, by=0, m=turn(w, (0, 0, 1)))


def bear():
    # ---------- hips and chest: two shells that turn against each other ----------
    armour(trunk, [SIX], [.585, 1.02], 'fur', 'hips', n=42, m=9, ends=(.565, 1.12)); armour(trunk, [SIX], [1.05, 1.80, 2.17], 'fur', 'chest', n=42, m=10, ends=(1.0, 2.27))
    # a belly of cream, and on it the screen that says what to do
    patch(lambda u, v: trunk(-.128 * v * math.sin(2 * math.pi * u), 1.40 + .42 * v * math.cos(2 * math.pi * u), .014), (0, 1), (.02, 1), 'cream', 'chest', gap=0, t=.03, n=(40, 8), closed=True)
    at = (0, T + 1.33, .865); k = dict(axis=(0, .04, 1), n=48); spin([(.39, -.14), (.39, .04), (.375, .06), (.345, .065), (.325, .05), (.325, .02)], 'metal', at, 'chest', **k); spin([(.402, .010), (.414, .022), (.402, .034), (.385, .034)], 'ring', at, 'chest', **k)
    spin([(.326, .040), (.26, .055), (.13, .064), (0, .067)], 'screen', at, 'chest', uv=lambda p: ((p[0] - at[0]) / .652 + .5, (p[1] - at[1]) / .652 + .5), **k)
    for i in range(8): w = math.pi * (i + .5) / 4; spin([(.018, .0), (.018, .012), (.009, .018), (0, .018)], 'gold', (at[0] + .36 * math.cos(w), at[1] + .36 * math.sin(w), at[2] + .063), 'chest', axis=(0, 0, 1), n=8)
    # a chain with a coin on it, and the cross from the ballot on the coin
    def lies(w): return trunk(w / (2 * math.pi), 2.13 - .24 * max(0, math.cos(w)) ** 2, .045)
    for i in range(34): w = 2 * math.pi * i / 34; n, m = Vector(lies(w - .05)), Vector(lies(w + .05)); spin([(.026, -.055), (.044, -.03), (.044, .03), (.026, .055), (.014, .055), (.014, -.055), (.026, -.055)], 'coin', lies(w), 'chest', axis=tuple(m - n), n=9)
    c = trunk(0, 1.80, .035); spin([(.125, -.03), (.138, .0), (.125, .032), (.105, .032), (.10, .02), (0, .02)], 'coin', c, 'chest', axis=(0, .12, 1), n=30)
    for w in (1, -1): box((c[0], c[1] + .003, c[2] + .030), (.14, .034, .022), 'rose', 'chest', by=.005, m=turn(-.12, (1, 0, 0)) @ turn(w * math.pi / 4, (0, 0, 1)))
    # a tail like a ball
    x, y, z = JOINTS['tail']; patch(ball((x, y + .03, z - .09), (.17, .16, .16)), (0, 1), (.02, .98), 'cream', 'tail', gap=0, t=0, n=(18, 10), closed=True)
    # ---------- the head ----------
    armour(skull, [OFF], [.10, .62, .93], 'fur', 'head', n=40, m=9, ends=(.05, .97))
    patch(ball((0, T + 2.905, .03), (.30, .262, .30)), (0, 1), (.90, .999), 'fur', 'head', gap=0, t=0, n=(24, 4), closed=True)
    spin([(.31, -.06), (.33, .0), (.31, .06), (.27, .07)], 'rubber', (0, T + 2.23, .01), 'chest', n=36)
    # its muzzle of cream, a nose that shines, and a line down from it
    patch(ball((0, T + 2.575, .44), (.285, .175, .27)), (0, 1), (.02, .98), 'cream', 'head', gap=0, t=0, n=(30, 14), closed=True)
    patch(ball((0, T + 2.70, .665), (.115, .080, .085)), (0, 1), (.02, .98), 'glass', 'head', gap=0, t=0, n=(18, 10), closed=True); tube([(0, T + 2.63, .708), (0, T + 2.54, .712), (0, T + 2.485, .685)], .010, 'rubber', 'head', n=6)
    def lip(a, d): w = math.sqrt(1 - (d / .175) ** 2); return .288 * w * math.sin(a), T + 2.575 + d, .44 + .273 * w * math.cos(a)
    tube([lip(-1.15 + 2.3 * i / 20, -.095 + .115 * abs(-1 + i / 10) ** 2.2) for i in range(21)], .012, 'rubber', 'head', n=6)
    # the jaw below, with a tongue, and what glows in its throat
    patch(ball((0, T + 2.415, .40), (.215, .085, .235)), (0, 1), (.02, .98), 'cream', 'jaw', gap=0, t=0, n=(30, 14), closed=True); patch(ball((0, T + 2.462, .43), (.125, .042, .185)), (0, 1), (.4, .98), 'rose', 'jaw', gap=0, t=0, n=(22, 8), closed=True); patch(ball((0, T + 2.50, .33), (.19, .07, .20)), (0, 1), (.02, .98), 'slot', 'head', gap=0, t=0, n=(24, 10), closed=True)
    for s in (1, -1): spin([(.022, 0), (.018, .03), (0, .055)], 'silver', (s * .10, T + 2.475, .565), 'jaw', n=10)
    # eyes: a dark lens in a frame; what is seen on it is made in the game
    for s, m in ((1, 'eyeL'), (-1, 'eyeR')):
        E = skull(s * .072, .60, .0); d = tuple(Vector((s * .30, .10, .95)).normalized()); spin([(.150, -.10), (.150, .024), (.138, .038), (.124, .038), (.118, .024), (.118, -.02)], 'metal', E, 'head', axis=d, n=32)
        z = V(d); up = (Vector((0, 0, 1)) - z * z.z).normalized(); right = up.cross(z)
        def eye(p, z=z, up=up, right=right, E=E): q = V(p) - V(E); return q.dot(right) / .118, q.dot(up) / .118
        spin([(.118, .010), (.098, .022), (.066, .030), (.030, .035), (0, .036)], m, E, 'head', axis=d, n=30, uv=eye)
        # a brow of armour above it
        tube([tuple(Vector(E) + Vector((s * x, y, z2))) for x, y, z2 in ((-.085, .185, .035), (-.03, .222, .02), (.04, .225, -.01), (.10, .195, -.05))], lambda t: .012 + .020 * math.sin(math.pi * (.15 + .7 * t)), 'rubber', 'head', n=8)
    # headphones: a band over the head behind its ears, and two shells with a ring of light
    arc = [(.625 * math.cos(w), T + 2.64 + .60 * math.sin(w), .02 - .17 * math.sin(w)) for w in [math.pi * i / 24 for i in range(25)]]; tube(arc, .042, 'metal', 'head', n=10); tube([(x * 1.055, T + 2.64 + (y - B - 2.64) * 1.062, z) for x, y, z in arc[2:-2]], .016, 'ring', 'head', n=8)
    for s in (1, -1):
        q = (s * .565, T + 2.62, .02); k = dict(axis=(s, 0, 0), n=36); spin([(.0, -.05), (.205, -.05), (.225, .0), (.205, .045), (.19, .05)], 'rubber', q, 'head', **k); spin([(.19, .045), (.19, .115), (.165, .14), (.09, .145), (.08, .13), (0, .13)], 'silver', q, 'head', **k); spin([(.150, .137), (.142, .152), (.118, .152), (.110, .138)], 'ring', q, 'head', **k)
    # round ears, cream inside
    for s, m in ((1, 'earL'), (-1, 'earR')):
        J = JOINTS[m]; a = tuple(Vector((s * .22, .06, 1)).normalized()); k = dict(axis=a, n=34); at = (J[0] + s * .045, J[1] + .115, J[2]); spin([(0, -.075), (.12, -.07), (.185, -.035), (.20, .0), (.185, .035), (.150, .045), (.135, .02)], 'fur', at, m, **k); spin([(.140, .012), (.10, -.005), (0, -.012)], 'cream', at, m, **k)
    # ---------- arms and legs ----------
    for s, q in ((1, 'L'), (-1, 'R')):
        p = lambda c: (s * c[0], c[1], c[2])
        arm, m = limb(p(SHOULDER), p(ELBOW), .225, .165, .035), 'arm' + q; patch(ball(p(SHOULDER), (.235, .235, .235)), (0, 1), (.02, .98), 'fur', m, gap=0, t=0, n=(24, 12), closed=True); armour(arm, [FOUR], [.30, .93], 'fur', m, n=24, ends=(.22, 1.0), m=9); patch(ball(p(ELBOW), (.150, .150, .150)), (0, 1), (.02, .98), 'rubber', m, gap=0, t=0, n=(18, 10), closed=True)
        fore, m = limb(p(ELBOW), p(WRIST), .160, .190, .035), 'fore' + q; armour(fore, [FOUR], [.16, .58, .90], 'fur', m, n=24, ends=(.12, .96), m=6)
        spin([(.205, -.035), (.222, -.02), (.222, .02), (.205, .035)], 'gold', p((WRIST[0] - .004, WRIST[1] + .035, WRIST[2] - .01)), m, axis=p((.08, -.44, .10)), n=32); spin([(.224, -.008), (.230, 0), (.224, .008)], 'ring', p((WRIST[0] - .004, WRIST[1] + .035, WRIST[2] - .01)), m, axis=p((.08, -.44, .10)), n=32)
        # a paw with four fingers, a thumb, claws of gold and pads inside
        c = p((WRIST[0] + .015, WRIST[1] - .16, WRIST[2] + .03)); patch(ball(c, (.150, .190, .205)), (0, 1), (.02, .98), 'fur', m, gap=0, t=0, n=(24, 12), closed=True); patch(ball((c[0] - s * .105, c[1] - .01, c[2]), (.065, .10, .11)), (0, 1), (.02, .98), 'cream', m, gap=0, t=0, n=(18, 12), closed=True)
        for i in range(4):
            z = c[2] - .135 + i * .09; y = c[1] - .155 - .03 * math.sin(math.pi * (i + .5) / 4); patch(ball((c[0], y, z), (.075, .085, .056)), (0, 1), (.02, .98), 'fur', m, gap=0, t=0, n=(12, 7), closed=True); spin([(.026, 0), (.024, .03), (.014, .06), (0, .085)], 'gold', (c[0] - s * .01, y - .06, z), m, axis=(-s * .25, -1, .05), n=10)
        patch(ball((c[0] - s * .06, c[1] + .02, c[2] + .185), (.07, .10, .075)), (0, 1), (.02, .98), 'fur', m, gap=0, t=0, n=(12, 7), closed=True)
        thigh, m = limb(p(HIP), p(KNEE), .305, .215, .02), 'thigh' + q; patch(ball(p(HIP), (.30, .27, .31)), (0, 1), (.02, .98), 'fur', m, gap=0, t=0, n=(24, 12), closed=True); armour(thigh, [FOUR], [.30, .96], 'fur', m, n=28, ends=(.2, 1.0), m=8); patch(ball(p(KNEE), (.185, .170, .190)), (0, 1), (.02, .98), 'rubber', m, gap=0, t=0, n=(18, 10), closed=True)
        spin([(.10, -.03), (.10, .02), (.075, .045), (0, .05)], 'gold', p((KNEE[0], KNEE[1], KNEE[2] + .165)), m, axis=(0, 0, 1), n=24)
        shin, m = limb(p(KNEE), p(ANKLE), .200, .225, .015), 'shin' + q; armour(shin, [FOUR], [.20, .86], 'fur', m, n=28, ends=(.15, .95), m=8)
        # trainers, with a sole that lights up
        m = 'foot' + q; x, y0, z = p((ANKLE[0], B, ANKLE[2] + .13)); sole = lambda k, h: (lambda u, v: (x + (.215 * k) * S(math.sin(2 * math.pi * u), .72) * (1 - .10 * math.cos(2 * math.pi * u) * -1 * .5), y0 + h[0] + (h[1] - h[0]) * v, z + (.395 * k) * S(math.cos(2 * math.pi * u), .72)))
        for k, h, mat in ((1.0, (.0, .035), 'rubber'), (1.035, (.035, .085), 'ring'), (1.0, (.085, .125), 'silver')): patch(sole(k, h), (0, 1), (0, 1), mat, m, gap=0, t=0, n=(48, 2), closed=True); patch(lambda u, v, k=k, h=h: tuple((lambda a: (x + (a[0] - x) * (1 - v), y0 + h[1], z + (a[2] - z) * (1 - v)))(sole(k, h)(u, 1))), (0, 1), (0, .92), mat, m, gap=0, t=0, n=(48, 1), closed=True)
        def shoe(u, v): a = 2 * math.pi * u; k = math.cos(v * math.pi / 2) ** .62; back = .5 - .5 * math.cos(a); return x + .20 * k * S(math.sin(a), .8) + 0, y0 + .12 + (.13 + .11 * back) * math.sin(v * math.pi / 2), z - .13 * (1 - k) * 1.0 + (.375 * k) * S(math.cos(a), .8)
        patch(shoe, (0, 1), (0, .97), 'cream', m, gap=0, t=0, n=(48, 14), closed=True); patch(lambda u, v: tuple(Vector(shoe(u, v)) + Vector((0, .010, .010))), (-.13, .13), (0, .52), 'gold', m, gap=0, t=.012, n=(16, 6))
        spin([(.215, -.03), (.235, .0), (.225, .05), (.20, .06)], 'rubber', p((ANKLE[0], ANKLE[1] + .035, ANKLE[2])), m, n=32)
        for i in range(3): tube([(x + e * .085, y0 + .262 + .012 * i - .018 * abs(e), z + .115 - .062 * i + .01) for e in (-1, -.4, .4, 1)], .013, 'ring' if i == 1 else 'silver', m, n=6)


def build(): player(); moving(); bear()
build(); near = pack('near_'); PARTS.clear()
if SHOW:
    kit.show(WORK, (('baer-vorn', (3.4, 3.4, 8.6), (0, 2.35, 0)), ('baer-seite', (8.2, 3.2, 2.0), (0, 2.35, 0)), ('baer-hinten', (-4.4, 4.4, -7.2), (0, 2.35, 0)), ('baer-nah', (1.5, 4.5, 3.9), (0, 3.75, .1)), ('baer-fuss', (1.6, 2.7, 3.6), (.1, 1.85, .2))),
             lights=(((5, 7, 6), (1, .85, .7), 1300, 5), ((-6, 6, 4), (.35, .7, 1), 1100, 5), ((-3, 6, -6), (1, .3, .8), 1000, 4), ((5, 5, -5), (.6, .8, 1), 800, 4)), aim=(0, 2.4, 0))
else:
    kit.FINE = False; build(); far = pack('far_'); PARTS.clear(); kit.write(Path(WHAT).resolve() / 'bear.glb', near + far, unit=7800, grain=4096)
