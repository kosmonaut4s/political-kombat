"""
The entrance of the chancellery: a porch of steel and glass with a light above it, and two doors that slide to the sides when somebody has something to announce.
What is before it is at +z, the wall of the house at z = 0, where the picture of the hall hangs. The two plants are a model of Poly Haven (CC0), see ASSET_REGISTER.md. y = 0 is the ground.
"""
from craft import *

SIZE = 1024
RAW = Path(__file__).resolve().parents[3] / 'roh-nacht' / 'moebel'
of = lambda n: RAW / n / f'{n}.gltf'
W, H, DEEP, LEAF = 2.0, 3.10, 1.20, 1.02   # half of the opening, its height, how deep the porch is, and half of what both doors cover
DOOR = DEEP - .10


def joints(): bones(body=((0, 0, 0), None), left=((-W / 2, 0, DOOR), None), right=((W / 2, 0, DOOR), None))


def porch():
    for s in (1, -1):
        # two posts on each side, with a pane between them that stands in rails
        for z, d in ((.06, .16), (DEEP, .18)): box((s * (W + .11), H / 2 + .02, z), (.20, H + .04, d), 'dark', 'body', by_=.012, seg=2); box((s * (W + .11), .05, z), (.25, .10, d + .05), 'steel', 'body', by_=.006, seg=2)
        for y in (.13, H - .04): box((s * (W + .11), y, DEEP / 2 + .03), (.07, .06, DEEP - .20), 'steel', 'body', by_=.004)
        sheet(lambda u, v, s=s: (s * (W + .11), .16 + (H - .23) * v, .14 + (DEEP - .23) * u), 'pane', 'body', n=(1, 1), t=.012, glow='pane')
        for y in (.9, 1.02): tube([(s * (W + .06), y, .16), (s * (W + .06), y, DEEP - .10)], .011, 'brass', 'body', n=10, each=1)
        # a line of light runs up the front of each post
        box((s * (W + .11), H / 2 + .10, DEEP + .094), (.035, H - .50, .010), 'light', 'body', by_=0, glow='lampA'); rim((s * (W + .11), H / 2 + .10, DEEP + .094), .035, H - .50, .010, .016, 'steel', 'body', by_=.002)
        # lamps that look down at whoever waits there
        x, z = s * (W + .62), DEEP - .12; spin([(0, 0), (.085, 0), (.095, .012), (.095, .20), (.088, .215), (.070, .215), (.066, .19)], 'dark', (x, H - .02, z), 'body', axis=(0, -1, 0), n=30, smooth=40); spin([(.066, .192), (0, .192)], 'light', (x, H - .02, z), 'body', axis=(0, -1, 0), n=26, glow='lampA')
    # the roof: thick at the wall, thin at its edge, with a joint all around
    sheet(lambda u, v: (-2.95 + 5.9 * u, H + .40 - .16 * v * v, .0 + 2.05 * v), 'dark', 'body', n=(2, 12), t=.02, edge=.004); box((0, H + .075, 1.00), (5.84, .15, 2.02), 'dark', 'body', by_=.014, seg=2); box((0, H + .185, 1.02), (5.90, .10, 2.06), 'steel', 'body', by_=.010, seg=2)
    for s in (1, -1): sheet(lambda u, v, s=s: (s * 2.93, H + .22 + (.17 - .16 * u * u) * v, 2.03 * u), 'dark', 'body', n=(12, 1), t=.02)
    for x in (-1.45, 0, 1.45): box((x, H - .004, .62), (1.05, .012, .075), 'light', 'body', by_=0, glow='lampA')
    for z, w in ((1.80, 5.3), (.18, 3.8)): box((0, H - .004, z), (w, .012, .045), 'light', 'body', by_=0, glow='lampA')
    # what the writing above it hangs on
    for x in (-1.9, 0, 1.9): box((x, H + .62, 1.42), (.09, .78, .07), 'steel', 'body', by_=.006); tube([(x, H + .95, 1.39), (x, H + .32, .42)], .017, 'steel', 'body', n=10, each=1)
    box((0, H + .80, 1.50), (4.64, .90, .10), 'black', 'body', by_=.014, seg=2); rim((0, H + .80, 1.548), 4.50, .76, .045, .024, 'steel', 'body', by_=.004)
    # the beam the doors run in, and the eye that sees somebody come
    box((0, H - .085, DOOR), (2 * W + .02, .16, .15), 'steel', 'body', by_=.008, seg=2); box((0, H - .085, DOOR + .085), (.24, .070, .030), 'black', 'body', by_=.008, seg=2); spin([(0, .010), (.014, .006), (.018, 0)], 'light', (.07, H - .085, DOOR + .10), 'body', axis=(0, 0, 1), n=16, glow='lampB')
    studs([(x, H - .03, DOOR + .076) for x in [-1.85 + i * .37 for i in range(11)]], .009, 'steel', 'body')


def floor():
    box((0, .010, .62), (2 * W + .02, .020, 1.16), 'rubber', 'body', by_=.002)
    for i in range(24): box((0, .022, .10 + i * .0455), (2 * W - .16, .008, .016), 'steel', 'body', by_=.001)
    box((0, .012, DOOR), (2 * W + .2, .026, .09), 'steel', 'body', by_=.004); box((0, .012, DEEP + .62), (3.2, .024, .92), 'hide', 'body', by_=.008, seg=2)
    # the bell, and a list of names with room for more
    box((W + .36, 1.30, DEEP - .02), (.20, .42, .05), 'steel', 'body', by_=.010, seg=3); box((W + .36, 1.42, DEEP + .007), (.150, .110, .006), 'black', 'body', by_=.002); tube([(W + .36, .02, DEEP - .03), (W + .36, 1.10, DEEP - .03)], .028, 'steel', 'body', n=16, each=1); spin([(0, 0), (.07, 0), (.07, .012), (0, .014)], 'steel', (W + .36, .0, DEEP - .03), 'body', n=22)
    for i in range(3): spin([(0, .007), (.014, .006), (.017, 0)], 'brass', (W + .31 + i * .05, 1.315, DEEP + .005), 'body', axis=(0, 0, 1), n=16)
    for i in range(5): box((W + .36, 1.27 - i * .026, DEEP + .006), (.140, .018, .003), 'paper', 'body', by_=.001)
    spin([(0, .006), (.011, .005), (.014, 0)], 'light', (W + .42, 1.15, DEEP + .005), 'body', axis=(0, 0, 1), n=14, glow='lampB')


def doors():
    for bone, s in (('left', -1), ('right', 1)):
        x = s * W / 2
        for dx, w in ((-LEAF / 1 + .035, .070), (LEAF - .035, .070)): box((x + dx * .985, H / 2 - .07, DOOR), (w, H - .22, .052), 'dark', bone, by_=.006, seg=2)
        for y, h in ((.10, .13), (H - .205, .09)): box((x, y, DOOR), (2 * LEAF * .985 - .1, h, .052), 'dark', bone, by_=.005)
        sheet(lambda u, v, x=x: (x - .93 + 1.86 * u, .165 + (H - .415) * v, DOOR), 'pane', bone, n=(1, 1), t=.012, glow='pane')
        # a long handle, although they open by themselves
        hx = x - s * .86
        for d in (1, -1): tube([(hx, .62, DOOR + d * .075), (hx, 1.66, DOOR + d * .075)], .017, 'brass', bone, n=18, each=1); [tube([(hx, y, DOOR), (hx, y, DOOR + d * .075)], .009, 'steel', bone, n=10, each=1) for y in (.74, 1.54)]
        # a strip so that nobody walks into the pane
        for k in range(9): box((x - .80 + k * .20, 1.10, DOOR + .010), (.10, .10, .002), 'paper', bone, by_=0)


def plants():
    # its leaves and its pot have sheets of their own
    for s in (1, -1):
        for name, only, tris in (('leaves', '_leaves', 3600), ('pot', '02_pot', 1200), ('pot', '_dirt', 500)): found(of('potted_plant_02'), name, (s * (W + 1.06), 0, 1.02), None, 'body', tris, only=(only,), lie=Matrix.Rotation(.6 * s, 4, 'Z') @ Matrix.Scale(1.75, 4))


def make(): joints(); porch(); floor(); doors(); plants()
VIEWS = (('vorn', (2.6, 1.8, 8.2), (0, 1.9, .6), 38), ('nah', (1.9, 1.7, 3.9), (1.0, 1.6, .8), 36), ('unten', (-2.9, .9, 3.4), (.4, 2.6, .5), 30))
BURNS = tuple(((x, H - .03, .62), .5, .05, 26) for x in (-1.45, 0, 1.45)) + tuple(((s * (W + .62), H - .25, DEEP - .12), .06, .06, 9) for s in (1, -1))
SHARE = dict(leaves=.9, pot=.6, steel=.5, dark=.55, black=.25, light=.1, rubber=.4, hide=.5, brass=.9, paper=.7, pane=.3)
FAR = 5200
def CLOSE(p): return 1.0 if p[1] < 2.3 else .7
