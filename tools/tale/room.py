"""
The door to room 12: a door of an office with its frame, on the square, without an office. Milk glass in its upper half, a closer that somebody has painted over, and light in
its jambs. Who comes looks at +z; it opens towards them. Built only here, nothing was loaded. y = 0 is the ground.
"""
from craft import *

SIZE, LIDS = 1024, ('leaf',)
W, H, DEEP = .96, 2.08, .17
HINGE = (W / 2 - .004, 0, .045)


def joints(): bones(body=((0, 0, 0), None), leaf=(HINGE, None), grip=((-W / 2 + .085, 1.03, .045), 'leaf'))


def frame_():
    t = dict(twin=True)
    # a step of steel with a grid to wipe one's feet
    box((0, .020, .02), (1.50, .040, .86), 'dark', 'body', by_=.008, seg=2); box((0, .0415, .28), (.96, .004, .26), 'black', 'body', by_=0)
    for i in range(16): box((-.465 + i * .062, .0445, .28), (.008, .007, .25), 'steel', 'body', by_=.001)
    box((0, .0435, .02), (1.20, .007, .20), 'steel', 'body', by_=.002)
    box((0, .024, .452), (1.44, .010, .008), 'light', 'body', by_=0, glow='lampA'); box((.752, .024, .02), (.008, .010, .80), 'light', 'body', by_=0, glow='lampA', **t)
    # jambs of folded sheet, each with a groove of light
    for z, w in ((DEEP / 2 - .004, .105), (-DEEP / 2 + .004, .105)): box((W / 2 + .010 + w / 2, H / 2 + .03, z), (w, H + .06, .008), 'paint', 'body', by_=.0015, glow='tint', **t)
    box((W / 2 + .114, H / 2 + .03, 0), (.008, H + .06, DEEP), 'paint', 'body', by_=.002, glow='tint', **t); box((W / 2 + .014, H / 2 + .03, -.030), (.008, H + .06, .10), 'paint', 'body', by_=.002, glow='tint', **t); box((W / 2 + .004, H / 2 + .03, .004), (.014, H + .05, .016), 'rubber', 'body', by_=.003, **t)
    box((W / 2 + .062, H / 2 + .06, DEEP / 2 + .001), (.016, H - .10, .006), 'light', 'body', by_=0, glow='lampA', **t); [box((W / 2 + .062 + s * .013, H / 2 + .06, DEEP / 2 + .002), (.006, H - .08, .008), 'steel', 'body', by_=.001, **t) for s in (1, -1)]
    # the head: a board says what is behind it, as long as it is known
    box((0, H + .215, 0), (W + .232, .310, DEEP + .012), 'dark', 'body', by_=.006); box((0, H + .215, DEEP / 2 + .008), (1.100, .240, .006), 'black', 'body', by_=0); rim((0, H + .215, DEEP / 2 + .012), 1.090, .230, .014, .022, 'steel', 'body', by_=.003); box((0, H + .052, DEEP / 2 + .002), (W + .12, .010, .006), 'light', 'body', by_=0, glow='lampA')
    box((0, H + .034, -.012), (W + .02, .056, .110), 'paint', 'body', by_=.002, glow='tint')
    studs([(x, H + y, DEEP / 2 + .006) for x in (-.570, .570) for y in (.082, .348)], .006, 'steel', 'body')
    # struts keep it from falling over, as there is no wall
    for p, q, r in (((.545, 1.90, -.085), (.545, .050, -.392), .014), ((.545, .95, -.086), (.545, .048, -.235), .010)): tube([p, q], r, 'steel', 'body', n=10, each=1, **t); spin([(.030, 0), (.030, .006), (.016, .010)], 'dark', (q[0], .040, q[2]), 'body', n=16, **t); box((p[0], p[1], -.088), (.060, .090, .006), 'dark', 'body', by_=.002, **t)
    for y in (.30, 1.04, 1.78): spin([(0, -.045), (.0085, -.044), (.0085, .044), (0, .045)], 'steel', (HINGE[0], y, .058), 'body', n=12); [spin([(.0095, s * .013), (.0095, s * .016)], 'dark', (HINGE[0], y, .058), 'body', n=12) for s in (1, -1)]
    box((-.400, H - .030, .090), (.070, .030, .022), 'steel', 'body', by_=.003)


def leaf():
    x0, mid = W / 2 - .004, 0; w, z = W - .012, .020
    t = dict(glow='tint'); y1, y2 = 1.28, 1.86
    # around the glass
    box((mid, (.012 + y1) / 2 + .004, z), (w, y1 - .004, .044), 'paint', 'leaf', by_=.002, **t); box((mid, (y2 + H) / 2, z), (w, H - y2 - .004, .044), 'paint', 'leaf', by_=.002, **t)
    for s in (1, -1): box((s * (w / 2 - .075), (y1 + y2) / 2, z), (.150, y2 - y1, .044), 'paint', 'leaf', by_=.001, **t)
    for s in (1, -1): rim((0, (y1 + y2) / 2, z + s * .023), w - .300, y2 - y1, .016, .010, 'steel', 'leaf', by_=.003)
    box((0, (y1 + y2) / 2, z), (w - .298, y2 - y1 + .004, .010), 'light', 'leaf', by_=0, glow='lampB')
    # steel where it is kicked, as the hands are always full
    for s in (1, -1): box((0, .135, z + s * .0235), (w - .050, .230, .003), 'steel', 'leaf', by_=.001); studs([(x, y, z + s * .0250) for x in (-.43, -.215, 0, .215, .43) for y in (.035, .235)], .0045, 'steel', 'leaf', axis=(0, 0, s))
    # a plate, a keyhole without a key
    for s in (1, -1): gx = -W / 2 + .085; box((gx, 1.000, z + s * .0250), (.046, .215, .006), 'steel', 'leaf', by_=.002, seg=2); spin([(.0045, 0), (.0045, .0012)], 'black', (gx, .945, z + s * .0278), 'leaf', axis=(0, 0, s), n=12); box((gx, .936, z + s * .0284), (.0036, .016, .0012), 'black', 'leaf', by_=0)
    # the closer with its arm
    box((-.150, H - .060, z + .046), (.250, .056, .046), 'steel', 'leaf', by_=.006, seg=2); spin([(.012, 0), (.012, .012), (0, .013)], 'dark', (-.060, H - .032, z + .046), 'leaf', n=14); tube([(-.060, H - .022, z + .046), (-.220, H - .020, z + .100), (-.395, H - .020, z + .078)], .006, 'dark', 'leaf', n=6, each=1)


def grip():
    gx, z = -W / 2 + .085, .020
    for s in (1, -1): spin([(.0105, .026), (.0105, .060), (0, .062)], 'steel', (gx, 1.03, z), 'grip', axis=(0, 0, s), n=16); tube([(gx, 1.03, z + s * .052), (gx + .030, 1.03, z + s * .060), (gx + .120, 1.028, z + s * .060), (gx + .132, 1.026, z + s * .048)], .0092, 'steel', 'grip', n=12, each=5); spin([(.021, .027), (.0215, .030), (.012, .034)], 'steel', (gx, 1.03, z), 'grip', axis=(0, 0, s), n=22)


def make(): joints(); frame_(); leaf(); grip()
VIEWS = (('vorn', (1.0, 1.65, 3.6), (0, 1.18, 0), 42), ('hinten', (-1.6, 1.7, -3.2), (0, 1.15, 0), 42), ('griff', (-.95, 1.35, 1.1), (-.30, 1.10, .04), 50))
BURNS = (*(((s * .545, y, .115), .012, .012, 3.0) for s in (1, -1) for y in (.35, .9, 1.45, 2.0)), ((0, 2.13, .12), .02, .02, 4), *(((x, .03, .475), .010, .010, 1.6) for x in (-.5, 0, .5)))
SHARE = dict(paint=.9, steel=1.0, dark=.7, black=.12, light=.08, rubber=.3)
FAR = 1100
def CLOSE(p): return 1.5 if p[2] > .05 and p[1] > .8 else .6 if p[2] < -.08 else 1.0
