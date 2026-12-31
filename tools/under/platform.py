"""
What stands on the platforms below the city: a bench for both sides, a kiosk and a pair of vending machines. Built only in Blender; nothing was loaded.

  blender --background --factory-startup --python tools/under/platform.py -- <work> show       pictures of the models
  blender --background --factory-startup --python tools/under/platform.py -- <work> <assets>    platform.glb

x lies across the platform, y up from it, z along it, in metres. The measures are those of BENCH and STANDS in src/world/under/area.ts.
"""
import math, random, sys
from pathlib import Path
import bpy
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'blender'))
import kit
from kit import KIND, PARTS, box, look, pack, patch, spin, tube, turn

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, WHAT = Path(argv[0]).resolve(), argv[1]; SHOW = WHAT == 'show'; WORK.mkdir(parents=True, exist_ok=True)
# the numbers are those of PART in src/world/view/UnderShape.ts
KIND.update(lamp=9, metal=10, neon=17, slat=21, coat=22, goods=23, poster=24, dark=25, glass=26)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for a in (('lamp', (1, .93, .82), .4, 0, 4), ('metal', (.42, .43, .46), .3, 1), ('neon', (.2, .8, 1), .4, 0, 5), ('slat', (.30, .13, .05), .45, 0), ('coat', (.03, .05, .09), .3, .3), ('goods', (.7, .25, .15), .4, 0, .4), ('poster', (.7, .3, .6), .5, 0, 1), ('dark', (.02, .021, .026), .4, .2), ('glass', (.02, .03, .04), .03, 0)): look(*a)
kit.LOOK['glass'].node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .12
dice = random.Random(7)

def label(k, z0, z1, y0, y1, flip=False):
    """The words number `k` in the lower fifth of the picture with the posters, see UnderPosters.ts: four in a row, two rows."""
    def uv(p): u = (p[2] - z0) / (z1 - z0); u = 1 - u if flip else u; return ((k % 4 + .01 + .98 * min(1, max(0, u))) / 4, ((1 - k // 4) + min(1, max(0, (p[1] - y0) / (y1 - y0)))) * .1)
    return uv
def sheet(k, z0, z1, y0, y1, flip=False):
    """The poster number `k`: four in a row, three rows above the words."""
    def uv(p): u = (p[2] - z0) / (z1 - z0); u = 1 - u if flip else u; return ((k % 4 + min(1, max(0, u))) / 4, .2 + ((2 - k // 4) + min(1, max(0, (p[1] - y0) / (y1 - y0)))) * .8 / 3)
    return uv
def panel(x, z0, z1, y0, y1, uv, m, s):
    """A flat picture that looks to the side `s`."""
    box((x, (y0 + y1) / 2, (z0 + z1) / 2), (.012, y1 - y0, z1 - z0), 'poster', m, by=0, uv=uv)

def bottle(x, y, z, m, tall=.24, r=.034):
    i = dice.randrange(1, 60) / 64; f = lambda p, i=i: (i, (p[1] - y) / tall); spin([(0, 0), (r * .92, 0), (r, .012), (r, tall * .56), (r * .42, tall * .76), (r * .36, tall * .95), (r * .44, tall * .955), (r * .44, tall), (0, tall)], 'goods', (x, y, z), m, n=10, uv=f)
def can(x, y, z, m, tall=.13, r=.034):
    i = dice.randrange(1, 60) / 64; f = lambda p, i=i: (i, (p[1] - y) / tall); spin([(0, .004), (r * .8, .004), (r, .014), (r, tall - .014), (r * .8, tall - .002), (0, tall - .006)], 'goods', (x, y, z), m, n=10, uv=f)
def bag(x, y, z, m, s, tall=.20, w=.13):
    i = dice.randrange(1, 60) / 64; f = lambda p, i=i: (i, (p[1] - y) / tall)
    for e in (1, -1): patch(lambda u, v, e=e: (x + e * s * .035 * max(0, 1 - (2 * u - 1) ** 4) ** .8 * max(0, 1 - (2 * v - 1) ** 6) ** .5, y + tall * u, z + (v - .5) * w * (1 - .06 * math.sin(u * 9))), (0, 1), (0, 1) if e * s > 0 else (1, 0), 'goods', m, gap=0, t=0, n=(5, 4), uv=None)
    for o in PARTS[m][-2:]:
        lay = o.data.uv_layers.active
        for l in o.data.loops: v = o.data.vertices[l.vertex_index].co; lay.data[l.index].uv = f((v.x, v.z, -v.y))


def bench(m):
    L = 1.1
    for s in (1, -1):
        for i in range(5):
            x = .125 + i * .068; box((s * x, .455 + .012 * abs(i - 1.6) / 2, 0), (.058, .030, 2 * L), 'slat', m, by=.009, m=turn(-s * (.10 if i < 2 else -.07 * (i - 2)), (0, 0, 1)))
        for i in range(4): box((s * (.070 - .013 * i), .545 + i * .092, 0), (.022, .074, 2 * L), 'slat', m, by=.008, m=turn(s * .14, (0, 0, 1)))
        tube([(s * .425, .425, -L + .02), (s * .425, .425, L - .02)], .012, 'neon', m, n=6)
        tube([(s * .17, .02, -.8), (s * .17, .02, .8)], .008, 'neon', m, n=6)
    for z in (-.98, 0, .98):
        box((0, .435, z), (.80, .035, .055), 'metal', m, by=.008); box((0, .68, z), (.050, .50, .045), 'metal', m, by=.008)
        for s in (1, -1): tube([(s * .06, .67, z), (s * .20, .69, z), (s * .36, .685, z), (s * .405, .66, z), (s * .41, .60, z), (s * .40, .45, z)], .016, 'metal', m, n=8)
    for z in (-.72, .72):
        spin([(0, 0), (.17, 0), (.17, .012), (.06, .035), (.045, .10), (.045, .34), (.075, .40), (.075, .425), (0, .425)], 'metal', (0, 0, z), m, n=20)
    tube([(0, .935, -L), (0, .935, L)], .017, 'metal', m, n=8)


def machine(m, s, z, k):
    """One of the two: it looks to the side `s`, its middle is at `z`."""
    W, X, H = .46, .40, 1.94; f = lambda x: s * x
    box((0, .06, z), (.70, .12, 2 * W - .08), 'dark', m, by=.01); box((f(-.09), 1.03, z), (.60, 1.82, 2 * W), 'coat', m, by=.025)
    # the frame at the front, and what lies behind the pane
    for y0, y1, z0, z1 in ((.12, .50, -W, W), (1.74, H, -W, W), (.50, 1.74, -W, -W + .05), (.50, 1.74, .19, W)): box((f(.30), (y0 + y1) / 2, z + (z0 + z1) / 2), (.20, y1 - y0, z1 - z0), 'coat', m, by=.012)
    a, b = z - W + .05, z + .19; box((f(.206), 1.12, (a + b) / 2), (.012, 1.24, b - a), 'dark', m, by=0)
    for i in range(5):
        y = .53 + i * .24; box((f(.29), y - .012, (a + b) / 2), (.17, .016, b - a), 'metal', m, by=.003); tube([(f(.375), y - .012, a + .01), (f(.375), y - .012, b - .01)], .006, 'lamp', m, n=5)
        for j in range(6):
            q = a + (j + .5) * (b - a) / 6
            if i == 4: bag(f(.30), y, q, m, s, .19, .088) if j % 2 == 0 else can(f(.30), y, q, m)
            elif i % 2: can(f(.29), y, q, m); can(f(.29), y + .1, q, m, .06, .02) if j == 3 else None
            else: bottle(f(.29), y, q, m, .20)
    box((f(.388), 1.12, (a + b) / 2), (.004, 1.23, b - a - .004), 'glass', m + 'glass', by=0)
    # where one pays: a screen, keys, a slot, a place for the card, and the flap below
    c = z + .325; panel(f(.402), c - .10, c + .10, 1.42, 1.58, label(5, c - .10, c + .10, 1.42, 1.58, s > 0), m, s); box((f(.398), 1.50, c), (.012, .19, .23), 'dark', m, by=.004)
    for i in range(12): box((f(.404), 1.34 - .045 * (i // 3), c - .045 + .045 * (i % 3)), (.012, .032, .032), 'metal', m, by=.004)
    box((f(.404), 1.10, c), (.014, .09, .15), 'dark', m, by=.006); tube([(f(.412), 1.10, c - .05), (f(.412), 1.10, c + .05)], .005, 'neon', m, n=5); box((f(.404), .98, c), (.012, .05, .02), 'metal', m, by=.003)
    box((f(.404), .32, (a + b) / 2), (.014, .20, .50), 'dark', m, by=.008); box((f(.414), .33, (a + b) / 2), (.012, .13, .44), 'metal', m, by=.005, m=turn(-s * .12, (0, 0, 1)))
    # its head shines, and so do its edges
    panel(f(.404), z - W + .03, z + W - .03, 1.77, 1.915, label(k, z - W + .03, z + W - .03, 1.77, 1.915, s > 0), m, s)
    tube([(f(.402), y, z + e) for y, e in ((.14, -W + .01), (1.93, -W + .01), (1.93, W - .01), (.14, W - .01))], .009, 'neon', m, n=6)
    # behind it hang two posters
    for i, y in enumerate((.60, 1.20)): panel(f(-.396), z - .40, z + .40, y, y + .533, sheet(k * 3 + i * 4 - 4, z - .40, z + .40, y, y + .533, s < 0), m, -s); box((f(-.392), y + .267, z), (.012, .58, .85), 'metal', m, by=.004)


def stall(m):
    """The kiosk: shelves full of light on both sides, a counter in its middle, papers at its ends."""
    L, X = 1.75, .56
    box((0, .05, 0), (2 * X - .10, .10, 2 * L - .10), 'dark', m, by=.01); box((0, .50, 0), (2 * X - .02, .80, 2 * L - .02), 'coat', m, by=.03)
    for s in (1, -1):
        for i in range(24): box((s * (X + .002), .50, -L + .10 + (i + .5) * (2 * L - .2) / 24), (.022, .72, .085), 'slat', m, by=.007)
        tube([(s * (X - .01), .115, -L + .05), (s * (X - .01), .115, L - .05)], .010, 'neon', m, n=6)
        box((s * (X - .03), .925, 0), (.22, .045, 2 * L), 'metal', m, by=.012); box((s * (X + .05), .935, 0), (.20, .035, .96), 'slat', m, by=.010)
    box((0, 1.46, 0), (.03, 1.04, 2 * L - .12), 'dark', m, by=0)
    for z in (-L + .04, -.50, .50, L - .04):
        for s in (1, -1): box((s * (X - .04), 1.46, z), (.045, 1.06, .045), 'metal', m, by=.008)
        box((0, 1.46, z), (2 * X - .1, 1.04, .018), 'dark', m, by=0)
    # the shelves
    for s in (1, -1):
        for e in (-1, 1):
            z0, z1 = (.53, L - .07) if e > 0 else (-L + .07, -.53)
            for i, y in enumerate((.96, 1.23, 1.50, 1.75)):
                if i: box((s * .27, y - .010, (z0 + z1) / 2), (.42, .014, z1 - z0), 'metal', m, by=.003)
                tube([(s * .475, y - .008, z0 + .02), (s * .475, y - .008, z1 - .02)], .006, 'lamp', m, n=5); n = 11 if i in (0, 1) else 9
                for j in range(n):
                    q = z0 + (j + .5) * (z1 - z0) / n
                    if i == 0: bottle(s * .39, y, q, m, .235); bottle(s * .24, y, q + .03, m, .235) if j % 2 else None
                    elif i == 1: can(s * .40, y, q, m); can(s * .40, y + .13, q, m) if j % 3 else None; can(s * .28, y, q + .02, m)
                    elif i == 2: bag(s * .37, y, q, m, s, .205, .115)
                    else: h = dice.uniform(.07, .16); k = dice.randrange(1, 60) / 64; box((s * .36, y + h / 2, q), (.12, h, .095), 'goods', m, by=.006, uv=lambda p, k=k, y=y, h=h: (k, (p[1] - y) / h))
            box((s * (X - .035), 1.46, (z0 + z1) / 2), (.004, .98, z1 - z0), 'glass', m + 'glass', by=0)
        # the middle: a machine for coffee, cups, a jar, and a list of what there is
        box((s * .24, 1.14, .18), (.32, .36, .40), 'metal', m, by=.02); box((s * .405, 1.22, .18), (.012, .12, .30), 'dark', m, by=.004); tube([(s * .412, 1.17, .06), (s * .412, 1.17, .30)], .006, 'neon', m, n=5); box((s * .42, 1.07, .18), (.06, .05, .16), 'dark', m, by=.01); box((s * .42, .965, .18), (.11, .012, .22), 'dark', m, by=.004)
        for i in range(3): spin([(0, 0), (.026, 0), (.036, .085), (.030, .083), (.022, .01), (0, .01)], 'goods', (s * .40, .957, -.10 - i * .085), m, n=12, uv=lambda p, i=i: ((3 + i * 7) / 64, .5))
        for i in range(4): spin([(0, 0), (.028, 0), (.038, .09), (0, .09)], 'goods', (s * .22, 1.32 + i * .018, .10 + .16 * (i % 2)), m, n=10, uv=lambda p: (11 / 64, .5))
        spin([(0, 0), (.065, 0), (.07, .02), (.07, .15), (.05, .18), (.055, .185), (.055, .21), (0, .215)], 'goods', (s * .40, .957, -.40), m, n=16, uv=lambda p: (23 / 64, (p[1] - .957) / .21))
        panel(s * .06, -.44, .44, 1.56, 1.90, label(6, -.44, .44, 1.56, 1.90, s > 0), m, s)
    # the roof with its names and its light
    box((0, 1.995, 0), (2 * X + .10, .05, 2 * L + .10), 'metal', m, by=.015); box((0, 2.16, 0), (2 * X, .30, 2 * L), 'coat', m, by=.03); box((0, 2.33, 0), (2 * X + .12, .045, 2 * L + .12), 'metal', m, by=.015)
    box((0, 1.965, 0), (2 * X - .30, .012, 2 * L - .30), 'lamp', m, by=0)
    for s in (1, -1):
        panel(s * (X + .006), -.95, .95, 2.035, 2.295, label(4, -.95, .95, 2.035, 2.295, s > 0), m, s)
        for z in (-1.34, 1.34): panel(s * (X + .006), z - .34, z + .34, 2.06, 2.27, label(0 if z < 0 else 1, z - .34, z + .34, 2.06, 2.27, s > 0), m, s)
    for y in (2.028, 2.302): tube([(x * (X + .035), y, z * (L + .035)) for x, z in ((1, -1), (1, 1), (-1, 1), (-1, -1), (1, -1))], .012, 'neon', m, n=6)
    # papers at both ends
    for e in (-1, 1):
        z = e * (L + .01); box((0, 1.42, z), (.94, .98, .03), 'dark', m, by=.008)
        for i in range(3):
            y = 1.05 + i * .30; box((0, y - .012, z + e * .055), (.88, .016, .09), 'metal', m, by=.004); tube([(-.43, y + .07, z + e * .095), (.43, y + .07, z + e * .095)], .006, 'metal', m, n=5)
            for j in range(4):
                x = -.33 + j * .22; k = (i * 4 + j + (6 if e > 0 else 0)) % 12
                box((x, y + .125, z + e * .045), (.185, .25, .012), 'poster', m, by=0, m=turn(-e * .16, (1, 0, 0)), uv=lambda p, x=x, y=y, k=k, e=e: ((k % 4 + min(1, max(0, .5 + e * (p[0] - x) / .185))) / 4, .2 + ((2 - k // 4) + min(1, max(0, (p[1] - y) / .25))) * .8 / 3))


def build(): bench('bench'); machine('machine', 1, .5, 2); machine('machine', -1, -.5, 3); stall('stall')

if SHOW:
    only = argv[2] if len(argv) > 2 else 'stall'
    dict(bench=lambda: bench('bench'), stall=lambda: stall('stall'), machine=lambda: (machine('machine', 1, .5, 2), machine('machine', -1, -.5, 3)))[only](); pack('')
    kit.show(WORK, ((f'{only}-vorn', (3.6, 1.7, 1.6), (0, .95, 0)), (f'{only}-nah', (1.7, 1.5, .5), (0, 1.0 if only != 'bench' else .5, .2)), (f'{only}-ende', (1.6, 1.6, 4.2), (0, 1.0, 0))))
else:
    build(); kit.write(Path(WHAT).resolve() / 'platform.glb', pack(''), unit=9000, grain=8192)
