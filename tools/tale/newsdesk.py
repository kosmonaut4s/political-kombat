"""
What stands in the studio of the news (studio.py): the desk with what nobody has cleared away, a chair for a guest who never comes, a low table, and the plate that pictures of light stand on.
What is on the desk and the chair are models of Poly Haven (CC0), see ASSET_REGISTER.md. Viewers are at +z, y = 0 is the floor.
"""
from craft import *
from studio import BURNS, CLEAN

SIZE = 2048
RAW = Path(__file__).resolve().parents[3] / 'roh-lage'
of = lambda n: RAW / n / f'{n}.gltf'
DESK = dict(z=-1.12, r=1.30, half=math.radians(66), deep=.62, high=1.03)
HOLO, CHAIR = (2.62, 0, -.55), (-2.75, 0, -.62)


def joints(): bones(body=((0, 0, 0), None))


def desk():
    d = DESK; on = lambda a, r=0.0, y=0.0: ((d['r'] + r) * math.sin(a), y, d['z'] + (d['r'] + r) * math.cos(a)); h, half, deep = d['high'], d['half'], d['deep']; band = lambda r0, r1, y, t, mat, g=half, **k: sheet(lambda u, v: on(-g + 2 * g * u, r0 + (r1 - r0) * v, y), mat, 'body', n=(40, 1), t=t, **k)
    band(-deep * .55, deep * .45, h, .045, 'gloss', edge=.006); band(-deep * .55 + .006, deep * .45 + .010, h - .046, .014, 'silver', half + .006, edge=.003); band(-deep * .40, deep * .45 - .035, h - .062, .012, 'light', half - .02, glow='lampA')
    # its front: slats of oak before something dark, with a field in the middle for the name of the programme
    sheet(lambda u, v: on(-half + .03 + (2 * half - .06) * u, .165, .13 + (h - .21) * v), 'night', 'body', n=(40, 1), t=.03); n = 62
    for i in range(n):
        a = -half + .035 + (2 * half - .07) * i / (n - 1)
        if abs(a) < .415: continue
        x, _, z = on(a, .192); box((x, .13 + (h - .215) / 2, z), (.022, h - .225, .034), 'oak', 'body', by_=.003, axis=(math.sin(a), 0, math.cos(a)))
    sheet(lambda u, v: on(-.405 + .81 * u, .200, .165 + (h - .285) * v), 'gloss', 'body', n=(14, 1), t=.03); g = .405
    for y in (.155, h - .110): sheet(lambda u, v, y=y: on(-g - .008 + (2 * g + .016) * u, .196 + .020 * v, y), 'silver', 'body', n=(14, 1), t=.012)
    for s in (1, -1): x, _, z = on(s * (g + .004), .204); box((x, .13 + (h - .215) / 2, z), (.014, h - .255, .026), 'silver', 'body', by_=.002, axis=(math.sin(s * g), 0, math.cos(s * g)))
    band(-.02, .15, .125, .03, 'silver', edge=.003); sheet(lambda u, v: on(-half + .05 + (2 * half - .10) * u, .10, .02 + .070 * v), 'night', 'body', n=(40, 1), t=.02); band(.118, .145, .090, .006, 'light', half - .05, glow='lampA')
    for s in (1, -1): a = s * (half - .022); x, _, z = on(a, .00); box((x, (h - .05) / 2, z), (.045, h - .05, .44), 'night', 'body', by_=.008, seg=2, axis=(math.sin(a), 0, math.cos(a)))
    # inside: a shelf with what is never shown
    band(-.16, .14, .62, .02, 'night', half - .06)


def things():
    d = DESK; h = d['high'] + .001; T = Matrix.Translation; spot = lambda a, r=0.0: ((d['r'] + r) * math.sin(a), h, d['z'] + (d['r'] + r) * math.cos(a))
    x, y, z = spot(.16, -.06)
    for i, (t, dx) in enumerate(((.10, 0), (-.05, .012), (.02, -.006), (.16, .004))): box((x - .16 + dx, y + .002 + i * .0042, z), (.212, .0036, .297), 'paper', 'body', by_=.0005, axis=(math.sin(t), 0, math.cos(t)))
    big = Matrix.Scale(1.2, 4); found(of('stationery_supplies'), 'pen', (x + .06, y + .0165, z + .02), None, 'body', 420, only=('pen_fancy',), lie=Matrix.Rotation(.9, 4, 'Z') @ T((.06, 0, -.058)))
    found(of('tea_set_01'), 'tea', spot(-.58, -.03), None, 'body', 700, only=('saucer_circular_04',), lie=big @ T((-.153, -.189, .001))); tx, ty, tz = spot(-.58, -.03); found(of('tea_set_01'), 'tea', (tx, ty + .006, tz), None, 'body', 1900, only=('cup_small_01',), lie=Matrix.Rotation(2.2, 4, 'Z') @ big @ T((-.153, .061, 0))); spin([(.050, .066), (0, .067)], 'oak', (tx, ty + .006, tz), 'body', n=24)
    lap = Matrix.Rotation(math.pi + .72, 4, 'Z') @ Matrix.Scale(.5, 4)
    for name, mat, tris in (('laptop', 0, 3400), ('dos', 1, 40)): found(of('classic_laptop'), name, spot(.72, -.06), None, 'body', tris, mat=mat, lie=lap)
    found(of('clipboard'), 'clip', spot(-.27, -.10), None, 'body', 1500, lie=Matrix.Rotation(.34, 4, 'Z') @ T((0, 0, .003)))
    found(of('round_spectacles'), 'specs', (x - .20, y + .024, z - .01), None, 'body', 2400, mat=0, lie=Matrix.Rotation(.4, 4, 'Z'))
    for name, mat, tris in (('chair', 0, 2600), ('pillow', 1, 3000)): found(of('modern_arm_chair_01'), name, CHAIR, None, 'body', tris, mat=mat, lie=Matrix.Rotation(1.02, 4, 'Z'))
    # a low table beside the chair, with a glass of water that nobody has touched
    x, y, z = -3.45, 0, .18; spin([(0, 0), (.19, 0), (.20, .006), (.19, .014), (.024, .022), (.020, .44), (.030, .46), (.225, .462), (.235, .470), (.235, .482), (.225, .488), (0, .488)], 'night', (x, y, z), 'body', n=40, smooth=40); spin([(0, .004), (.027, .004), (.033, .125), (.0345, .125), (.0285, 0), (0, 0)], 'pane', (x + .05, .488, z + .04), 'body', n=24, glow='pane'); box((x - .06, .535, z + .05), (.17, .085, .010), 'gloss', 'body', by_=.003, axis=(.42, .25, .9))


def holo():
    x, y, z = HOLO; spin([(.66, 0), (.68, .012), (.66, .070), (.56, .085), (.54, .10), (.54, .20), (.60, .245), (.62, .262), (.62, .292), (.60, .305), (.545, .306)], 'night', HOLO, 'body', n=56, smooth=40); spin([(.625, .264), (.632, .267), (.632, .287), (.625, .290)], 'silver', HOLO, 'body', n=56)
    spin([(.545, .300), (.520, .296), (.500, .300)], 'light', HOLO, 'body', n=56, glow='lampB'); spin([(.500, .302), (.480, .306), (.30, .296), (0, .290)], 'gloss', HOLO, 'body', n=48, smooth=60)
    for i in range(12): a = TAU * i / 12; spin([(.030, .300), (.034, .310), (.022, .314), (0, .314)], 'light', (x + .40 * math.sin(a), y, z + .40 * math.cos(a)), 'body', n=12, glow='lampB')


def make():
    for k, f in CLEAN.items(): stuff(k, f, prints='')
    joints(); desk(); things(); holo()
VIEWS = (('tisch', (.6, 1.75, 1.3), (0, 1.0, -.2), 32), ('gast', (-.6, 1.5, 2.2), (-2.9, .8, -.5), 35))
SHARE = dict(night=.5, silver=.7, gloss=.62, light=.1, oak=.7, paper=1.3, pane=.1, laptop=1.7, dos=1.4, clip=1.2, specs=1.6, chair=.9, pillow=.8, tea=2.2, pen=1.6)
FAR = 5000
def CLOSE(p): return 1.3 if abs(p[0]) < 1.4 and p[1] > .9 else .8
