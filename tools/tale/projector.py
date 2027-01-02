"""
What an election poster made of light comes out of: a long projector between two masts, held down by bags of cement as a poster stand in the street would be, with a generator behind it that is not quite enough.
Bags and generator are models of Poly Haven (CC0), see ASSET_REGISTER.md. Readers are at +z, y = 0 is the ground.
"""
from craft import *
from studio import CLEAN

SIZE = 2048
RAW = Path(__file__).resolve().parents[3] / 'roh-plakat' / 'moebel'
of = lambda n: RAW / n / f'{n}.gltf'
LONG, TOP, MAST = 3.10, .640, 1.72


def joints(): bones(body=((0, 0, 0), None))


def foot():
    # two girders across, and two along that the projector stands on
    for x in (-1.28, 1.28):
        for y, h, w in ((.012, .024, .16), (.136, .024, .16), (.074, .100, .022)): box((x, y, 0), (w, h, 1.46), 'dark', 'body', by_=.003)
        for z in (-.70, .70): box((x, .074, z), (.15, .10, .016), 'dark', 'body', by_=.002)
        studs([(x + dx, .149, z) for dx in (-.055, .055) for z in (-.62, -.36, .36, .62)], .013, 'steel', 'body', axis=(0, 1, 0), n=6)
    for z in (-.17, .17): box((0, .175, z), (3.52, .052, .070), 'steel', 'body', by_=.004)


def housing():
    # one long body with a back that falls away, closed at both ends by cheeks that stand out a little
    shape = [(.285, .205), (.300, .225), (.300, .440), (.262, .560), (.205, TOP), (-.205, TOP), (-.262, .560), (-.300, .440), (-.300, .225), (-.285, .205)]; n = len(shape)
    for x0, x1 in ((-LONG / 2, -.525), (-.515, .515), (.525, LONG / 2)): sheet(lambda u, v, x0=x0, x1=x1: (x0 + (x1 - x0) * u, shape[round(v * n) % n][1], shape[round(v * n) % n][0]), 'night', 'body', n=(1, n), smooth=12)
    for s in (-1, 1):
        for k, big in ((0, 1.045), (.030, 1.0)):
            x = s * (LONG / 2 + k); ring = [(z * big, .42 + (y - .42) * big) for z, y in shape]; sheet(lambda u, v, x=x, ring=ring, s=s: (x + s * .030 * u, ring[round(v * n) % n][1], ring[round(v * n) % n][0]), 'silver' if not k else 'night', 'body', n=(1, n), smooth=12)
            bm = bmesh.new(); bm.faces.new([bm.verts.new(V((x + s * .030, y, z))) for z, y in ring]); part(bm, 'silver' if not k else 'night', 'body', st=lambda p: (p[2], p[1]))
        studs([(s * (LONG / 2 + .060), y, z) for y, z in ((.26, .22), (.26, -.22), (.42, .24), (.42, -.24), (.57, .15), (.57, -.15))], .012, 'steel', 'body', axis=(s, 0, 0), n=6)
        # a handle on each end
        tube([(s * 1.605, .50, -.10), (s * 1.665, .50, -.10), (s * 1.665, .50, .10), (s * 1.605, .50, .10)], .011, 'rubber', 'body', n=10, each=3)
    # the front: louvres on both sides, and a brass frame around the field that says what it is
    for s in (-1, 1):
        rim((s * 1.03, .330, .300), .80, .165, .016, .012, 'silver', 'body', by_=.002)
        for i in range(7): sheet(lambda u, v, i=i, s=s: (s * 1.03 - .40 + .80 * u, .262 + i * .0235 + .012 * v, .2965 + .017 * (1 - v)), 'dark', 'body', n=(1, 1), t=.003)
        box((s * 1.03, .330, .2985), (.80, .165, .004), 'black', 'body', by_=0)
        studs([(s * 1.03 + dx, .330 + dy, .307) for dx in (-.408, .408) for dy in (-.0905, .0905)], .007, 'brass', 'body', n=6)
    rim((0, .330, .300), .84, .150, .018, .014, 'brass', 'body', by_=.003); box((0, .330, .2990), (.84, .150, .005), 'gloss', 'body', by_=0); studs([(dx, .330 + dy, .308) for dx in (-.429, .429) for dy in (-.084, .084)], .008, 'steel', 'body', n=6)
    # and a line of light along its shoulder
    for x0, x1 in ((-LONG / 2 + .03, -.53), (-.505, .505), (.53, LONG / 2 - .03)): box(((x0 + x1) / 2, .476, .2905), (x1 - x0, .010, .012), 'light', 'body', by_=0, glow='lampA', axis=(0, .30, 1))


def lenses():
    # the slot that the picture comes out of, and in it nine eyes
    for z in (-.118, .118): box((0, TOP + .014, z), (LONG - .10, .030, .024), 'silver', 'body', by_=.004)
    for x in (-LONG / 2 + .062, LONG / 2 - .062): box((x, TOP + .014, 0), (.024, .030, .260), 'silver', 'body', by_=.004)
    box((0, TOP + .002, 0), (LONG - .12, .004, .22), 'gloss', 'body', by_=0)
    for i in range(9):
        x = -1.36 + .34 * i; spin([(.098, 0), (.100, .018), (.094, .030), (.082, .032), (.080, .020), (.078, .004)], 'brass' if i % 2 == 0 else 'silver', (x, TOP + .003, 0), 'body', n=28, smooth=40); spin([(.080, .006), (.066, .024), (.040, .036), (0, .041)], 'light', (x, TOP + .003, 0), 'body', n=24, glow='lampA', smooth=80)
        if i < 8: box((x + .17, TOP + .010, 0), (.120, .012, .030), 'light', 'body', by_=0, glow='lampA')


def masts():
    for s in (-1, 1):
        x = s * MAST; spin([(0, 0), (.072, 0), (.072, .018), (.046, .022), (.044, .060), (0, .060)], 'dark', (x, .200, 0), 'body', n=24, smooth=40); spin([(.030, .04), (.030, .70), (.024, .705), (.024, 1.06)], 'steel', (x, .200, 0), 'body', n=18, smooth=40); spin([(.038, 0), (.041, .006), (.041, .050), (.038, .056)], 'brass', (x, .870, 0), 'body', n=20, smooth=40)
        tube([(x, .74, .0), (x, .205, -.17)], .012, 'steel', 'body', n=8, each=1); tube([(x, .74, 0), (x, .205, .17)], .012, 'steel', 'body', n=8, each=1)
        # the head on it throws the edge of the picture upwards
        d = (-s * .34, 1, 0); box((x, 1.315, 0), (.190, .150, .150), 'night', 'body', by_=.016, seg=2, axis=(0, 0, 1), up=(s * .26, 1, 0)); at = Vector((x, 1.315, 0)) + Vector((s * .26, 1, 0)).normalized() * .076
        spin([(.064, -.01), (.066, .020), (.056, .026), (.052, .010)], 'brass', tuple(at), 'body', axis=(s * .26, 1, 0), n=24, smooth=40); spin([(.053, .008), (.036, .018), (0, .024)], 'light', tuple(at), 'body', axis=(s * .26, 1, 0), n=20, glow='lampB', smooth=80)
        for k in range(5): box((x + s * .088, 1.268 + k * .022, 0), (.030, .007, .118), 'dark', 'body', by_=.001, up=(s * .26, 1, 0))
        tube([(x, 1.235, -.075), (x + s * .05, 1.16, -.10), (x + s * .035, .95, -.06), (x + s * .03, .60, -.05), (x - s * .02, .33, -.10), (s * 1.57, .30, -.16)], .0075, 'rubber', 'body', n=8, each=6)


def ballast():
    for x, z, t, y in ((-1.30, .54, .10, .150), (-1.24, -.52, -.16, .150), (1.27, .55, -.08, .150), (1.31, -.50, .22, .150)): found(of('cement_bag'), 'bag', (x, y, z), .60, 'body', 1500, turn=t)
    found(of('portable_generator'), 'motor', (.28, 0, -.84), .62, 'body', 7000, turn=math.pi)
    tube([(.02, .22, -.66), (-.10, .10, -.62), (-.24, .012, -.70), (-.52, .012, -.86), (-.74, .012, -.66), (-.66, .014, -.46), (-.50, .10, -.36), (-.46, .30, -.305)], .0095, 'cable', 'body', n=8, each=8)
    spin([(.026, -.010), (.026, .030), (.018, .036), (.014, .060)], 'rubber', (-.46, .315, -.300), 'body', axis=(0, 0, -1), n=14)


def make():
    for k, f in CLEAN.items(): stuff(k, f, prints='')
    joints(); foot(); housing(); lenses(); masts(); ballast()
VIEWS = (('vorn', (1.7, 1.9, 4.6), (0, .6, 0), 26), ('hinten', (-2.9, 1.3, -1.6), (-1.2, .75, 0), 30), ('nah', (1.0, 1.25, 1.3), (.75, .55, 0), 45))
SHARE = dict(night=.9, silver=.8, gloss=.5, black=.08, light=.1, steel=.6, dark=.6, rubber=.4, cable=.3, brass=1.0, bag=1.0, motor=1.25)
BURNS = tuple(((-1.36 + .34 * i, TOP + .05, 0), .05, .05, 12) for i in range(9)) + tuple(((s * 1.745, 1.42, 0), .04, .04, 9) for s in (1, -1))
FAR = 5200
def CLOSE(p): return 1.0
