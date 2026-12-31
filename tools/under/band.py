"""
The musician of the platforms: an old ticket machine with the horn of a gramophone for a head and two arms that play the drums. Built only in Blender; nothing was loaded.

  blender --background --factory-startup --python tools/under/band.py -- <work> show       pictures of the model
  blender --background --factory-startup --python tools/under/band.py -- <work> <assets>    band.glb

x lies to its left, y up from the platform, z ahead of it, in metres. What moves is a piece of its own around the place it turns at (JOINTS), the same as in src/world/view/UnderBand.ts.
"""
import math, sys
from pathlib import Path
import bpy
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'blender'))
import kit
from kit import JOINTS, KIND, box, look, pack, spin, tube, turn

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, WHAT = Path(argv[0]).resolve(), argv[1]; SHOW = WHAT == 'show'; WORK.mkdir(parents=True, exist_ok=True)
# the numbers are those of PART in src/world/view/UnderShape.ts
KIND.update(lamp=9, metal=10, neon=17, coat=22, poster=24, dark=25, brass=31, face=32, skin=33)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for a in (('lamp', (1, .93, .82), .4, 0, 4), ('metal', (.42, .43, .46), .3, 1), ('neon', (.2, .8, 1), .4, 0, 5), ('coat', (.03, .05, .09), .3, .3), ('poster', (.7, .3, .1), .5, 0, .6), ('dark', (.02, .02, .03), .5, .2), ('brass', (.75, .47, .13), .22, 1), ('face', (.1, .7, .6), .3, 0, 1.4), ('skin', (.75, .78, .8), .45, 0, .3)): look(*a)
SHOULDER, NECK, HAT = (.355, 1.07, .02), (0, 1.235, -.06), (.50, .985, .50)
JOINTS.update(head=NECK, left=SHOULDER, right=(-SHOULDER[0], *SHOULDER[1:]), hat=HAT)

def word(k, x0, x1, y0, y1):
    """The words number `k` in the lower fifth of the picture, see UnderPosters.ts."""
    return lambda p: ((k % 4 + .01 + .98 * min(1, max(0, (p[0] - x0) / (x1 - x0)))) / 4, ((1 - k // 4) + min(1, max(0, (p[1] - y0) / (y1 - y0)))) * .1)

def body(m):
    # the case it stands on, with wheels, corners and a handle
    box((0, .235, -.04), (.70, .27, .50), 'dark', m, by=.012)
    for y in (.105, .365): tube([(x * .35, y, -.04 + z * .25) for x, z in ((1, -1), (1, 1), (-1, 1), (-1, -1), (1, -1))], .011, 'metal', m, n=6)
    for x in (-.35, .35):
        for z in (-.29, .21): tube([(x, .10, z), (x, .37, z)], .011, 'metal', m, n=6)
        for z in (-.20, .12): spin([(0, -.02), (.05, -.02), (.056, 0), (.05, .02), (0, .02)], 'metal', (x * .8, .056, z), m, axis=(1, 0, 0), n=16)
    tube([(-.28, .235, .214), (.28, .235, .214)], .008, 'neon', m, n=6)
    # its trunk: a housing with rounded edges, a frame, and a band of brass around the shoulders
    box((0, .80, -.04), (.58, .86, .40), 'coat', m, by=.035); box((0, 1.20, -.04), (.62, .05, .44), 'brass', m, by=.014); box((0, .395, -.04), (.62, .05, .44), 'brass', m, by=.014)
    for x in (-.285, .285):
        for z in (-.235, .155): tube([(x, .41, z), (x, 1.19, z)], .010, 'brass', m, n=6)
    for x in (-.293, .293):
        for i in range(6): box((x, .55 + i * .055, -.04), (.008, .02, .22), 'metal', m, by=.003)
    # the face: a screen that shows what it plays, and below it all that a ticket machine has
    box((0, 1.035, .163), (.46, .25, .03), 'dark', m, by=.010); box((0, 1.035, .181), (.41, .20, .008), 'face', m, by=0, uv=lambda p: ((p[0] + .205) / .41, (p[1] - .935) / .20))
    tube([(x * .222, 1.035 + y * .117, .180) for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1), (1, -1))], .007, 'neon', m, n=6)
    for i in range(12): box((-.17 + .042 * (i % 3), .855 - .042 * (i // 3), .166), (.031, .031, .018), 'metal', m, by=.005)
    box((.08, .845, .163), (.19, .036, .016), 'metal', m, by=.005); box((.08, .845, .172), (.15, .009, .006), 'dark', m, by=0)
    for i in range(3): spin([(0, 0), (.017, 0), (.017, .010), (.012, .016), (0, .018)], 'neon' if i == 1 else 'lamp', (-.17 + i * .042, .665, .160), m, axis=(0, 0, 1), n=14)
    # a ticket hangs out of the slot
    for i in range(4): box((.09, .826 - i * .034, .180 + .010 * math.sin(i * 1.1)), (.095, .036, .003), 'skin', m, by=0, m=turn(.25 * math.cos(i * 1.1), (1, 0, 0)))
    for x in (-1, 1): spin([(0, -.03), (.066, -.03), (.082, 0), (.066, .035), (0, .04)], 'brass', (x * .315, SHOULDER[1], SHOULDER[2]), m, axis=(x, 0, 0), n=22)
    spin([(.085, 0), (.075, .02), (.05, .035), (.042, .05), (0, .05)], 'brass', (0, 1.222, -.06), m, n=24)

def drums(m):
    # the large one stands on the floor and has a rim of light
    spin([(0, -.13), (.225, -.13), (.235, -.12), (.235, .12), (.225, .13), (0, .13)], 'coat', (0, .245, .46), m, axis=(0, 0, 1), n=40); spin([(0, 0), (.212, 0)], 'skin', (0, .245, .5915), m, axis=(0, 0, 1), n=40)
    box((0, .245, .593), (.33, .13, .006), 'poster', m, by=0, uv=word(7, -.165, .165, .18, .31))
    for z in (.345, .575): spin([(.232, -.012), (.250, -.012), (.250, .012), (.232, .012)], 'brass', (0, .245, z), m, axis=(0, 0, 1), n=40)
    spin([(.196, 0), (.212, .003), (.212, .010), (.196, .010), (.196, 0)], 'neon', (0, .245, .590), m, axis=(0, 0, 1), n=40)
    for x in (-1, 1): tube([(x * .16, .10, .56), (x * .27, .012, .66)], .009, 'metal', m, n=6)
    for i in range(8): w = i * math.pi / 4 + .39; tube([(math.cos(w) * .243, .245 + math.sin(w) * .243, .36), (math.cos(w) * .243, .245 + math.sin(w) * .243, .56)], .005, 'metal', m, n=5)
    # two small ones, turned to it a little
    for x, r, y in ((-.19, .150, .665), (.19, .135, .680)):
        a = (-x * .5, 1, -.28); l = math.sqrt(sum(v * v for v in a)); a = tuple(v / l for v in a); at = (x, y, .47); up = lambda d: tuple(at[i] + a[i] * d for i in range(3))
        spin([(0, -.075), (r, -.075), (r, .062), (r - .012, .062)], 'coat', at, m, axis=a, n=32); spin([(0, .055), (r - .010, .055)], 'skin', at, m, axis=a, n=32)
        for d in (-.066, .058): spin([(r - .004, -.009), (r + .010, -.009), (r + .010, .009), (r - .004, .009)], 'brass', up(d), m, axis=a, n=32)
        spin([(r + .001, -.006), (r + .006, 0), (r + .001, .006)], 'neon', up(-.005), m, axis=a, n=32)
        tube([up(-.075), (x * .75, .50, .455)], .012, 'metal', m, n=8)
    # what carries the cymbal
    x, y, z = HAT; tube([(x, .02, z), (x, y + .045, z)], .009, 'metal', m, n=8); spin([(0, 0), (.014, 0), (.014, .02), (0, .026)], 'metal', (x, y + .03, z), m, n=10)
    for i in range(3): w = i * 2.094 + .5; tube([(x, .22, z), (x + .17 * math.cos(w), .012, z + .17 * math.sin(w))], .008, 'metal', m, n=6)
    # a hat for the money lies in front, and some is in it already
    at = (-.40, 0, .80); spin([(0, .008), (.175, .008), (.180, .014), (.115, .026), (.100, .11), (.092, .125), (.086, .11), (.090, .03), (0, .026)], 'dark', at, m, n=32); spin([(.117, .024), (.120, .040), (.113, .050), (.112, .030)], 'neon', at, m, n=32)
    for i in range(9): w, r = i * 2.4, .018 + .0075 * i; spin([(0, 0), (.020, 0), (.022, .003), (.020, .006), (0, .006)], 'brass', (at[0] + r * math.cos(w), .072 + .004 * (i % 3), at[2] + r * math.sin(w)), m, axis=(.35 * math.sin(i), 1, .35 * math.cos(i * 1.7)), n=14)
    for i, (x, z) in enumerate(((-.16, .86), (-.60, .93), (-.27, 1.0))): spin([(0, 0), (.020, 0), (.022, .003), (.020, .006), (0, .006)], 'brass', (x, .004, z), m, n=14)

def head(m):
    # the horn: a neck that bends, and a bell that opens forwards
    x, y, z = NECK; tube([(0, y - .01, z), (0, y + .10, z - .035), (0, y + .20, z - .055), (0, y + .285, z - .02), (0, y + .325, z + .06)], lambda t: .032 + .014 * t, 'brass', m, n=20)
    spin([(.040, -.012), (.052, -.008), (.052, .008), (.040, .012)], 'metal', (0, y + .10, z - .035), m, axis=(0, 1, -.25), n=20)
    axis = (0, .30, 1); at = (0, y + .318, z + .045); rows = [(.046, 0), (.052, .06), (.066, .13), (.092, .19), (.130, .235), (.178, .265), (.226, .280), (.262, .283)]
    spin(rows + [(.268, .288), (.262, .293)] + [(r - .006, a + .010) for r, a in rows[-2::-1]] + [(0, .012)], 'brass', at, m, axis=axis, n=48); n = math.hypot(.30, 1); d = lambda k: tuple(at[i] + axis[i] / n * k for i in range(3))
    spin([(.263, -.006), (.275, 0), (.263, .006)], 'neon', d(.288), m, axis=axis, n=48); spin([(0, 0), (.030, 0), (.034, .012), (0, .035)], 'neon', d(.05), m, axis=axis, n=18)
    # and the two lamps it looks with
    for s in (-1, 1): spin([(0, -.05), (.026, -.05), (.040, -.02), (.044, .012), (.036, .014), (0, .006)], 'brass', (s * .088, y + .115, z + .075), m, axis=(0, .05, 1), n=22); spin([(0, .008), (.035, .012), (.030, .022), (0, .028)], 'lamp', (s * .088, y + .115, z + .075), m, axis=(0, .05, 1), n=22); tube([(0, y + .10, z - .02), (s * .06, y + .108, z + .01), (s * .088, y + .115, z + .035)], .009, 'metal', m, n=8)

def arm(m, s):
    """Bent, with a stick in its hand; as it is here the stick lies on the drum."""
    x, y, z = SHOULDER; p = lambda a, b, c: (s * a, b, c); elbow, wrist, tip = p(.440, .815, .085), p(.325, .845, .285), p(.195, .770, .500)
    spin([(0, -.045), (.050, -.045), (.060, 0), (.050, .045), (0, .045)], 'metal', p(x + .03, y, z), m, axis=(1, 0, 0), n=20); tube([p(x + .035, y, z), elbow], lambda t: .036 - .008 * t, 'coat', m, n=14); tube([p(x + .068, y - .02, z), p(.472, .84, .075)], .009, 'brass', m, n=8)
    spin([(0, -.040), (.034, -.040), (.044, 0), (.034, .040), (0, .040)], 'brass', elbow, m, axis=(1, 0, 0), n=18); tube([elbow, wrist], lambda t: .030 - .006 * t, 'metal', m, n=14)
    for i in range(3): k = .30 + .2 * i; q = tuple(elbow[j] + (wrist[j] - elbow[j]) * k for j in range(3)); spin([(.026, -.010), (.036, -.006), (.036, .006), (.026, .010)], 'brass', q, m, axis=tuple(wrist[j] - elbow[j] for j in range(3)), n=16)
    # three fingers and a thumb around the stick
    d = [tip[i] - wrist[i] for i in range(3)]; q = lambda k: tuple(wrist[i] + d[i] * k for i in range(3)); box(q(.03), (.062, .050, .062), 'coat', m, by=.014)
    for i in range(3): c = q(.02 + .075 * i); tube([(c[0] - s * .03, c[1] + .014, c[2]), (c[0] - s * .006, c[1] + .030, c[2] + .004), (c[0] + s * .024, c[1] + .012, c[2]), (c[0] + s * .012, c[1] - .018, c[2])], .009, 'metal', m, n=6)
    tube([q(-.30), q(.96)], lambda t: .0095 - .0035 * t, 'brass', m, n=8); spin([(0, -.016), (.012, -.008), (.013, .003), (.007, .014), (0, .017)], 'neon', q(.985), m, axis=tuple(d), n=12)

def hat(m):
    x, y, z = HAT; spin([(0, .022), (.028, .020), (.045, .006), (.120, -.008), (.185, -.020), (.185, -.023), (.120, -.012), (.045, .001), (0, .010)], 'brass', (x, y, z), m, axis=(-.18, 1, -.22), n=40)

body('body'); drums('body'); head('head'); arm('left', 1); arm('right', -1); hat('hat')
if SHOW: pack(''); kit.show(WORK, (('band-vorn', (.9, 1.45, 3.1), (0, .86, .1)), ('band-nah', (-1.15, 1.35, 1.75), (0, .95, .2)), ('band-seite', (2.6, 1.3, .5), (0, .85, .15)), ('band-hinten', (-1.4, 1.7, -2.4), (0, .85, .1))), aim=(0, .9, .1))
else: kit.write(Path(WHAT).resolve() / 'band.glb', pack(''), unit=16000, grain=8192)
