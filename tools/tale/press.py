"""
Where the press waits before the chancellery: a film camera on a tripod, two lamps on a stand, and a stool with something warm in a flask, as this takes eight hours.
What is filmed is ahead, at +z. Camera, lamps and stool are models of Poly Haven (CC0), see ASSET_REGISTER.md; tripod, flask, cup and cables are built here. y = 0 is the ground.
"""
from craft import *

SIZE = 1024
RAW = Path(__file__).resolve().parents[3] / 'roh-nacht' / 'moebel'
of = lambda n: RAW / n / f'{n}.gltf'
HEAD, LAMPS, LEAN, STOOL = 1.40, (-1.02, 0, .10), .22, (.74, 0, -.30)


def joints(): bones(body=((0, 0, 0), None), head=((0, HEAD, 0), None))


def tripod():
    # three legs in two lengths each, with a star between them
    for k in range(3):
        a = .25 + k * TAU / 3; s, c = math.sin(a), math.cos(a); hip, knee, foot = (.050 * s, HEAD - .165, .050 * c), (.270 * s, .66, .270 * c), (.500 * s, .020, .500 * c)
        for w in (1, -1): d = (w * .020 * c, 0, -w * .020 * s); tube([tuple(p + q for p, q in zip(hip, d)), tuple(p + q for p, q in zip(knee, d))], .0125, 'dark', 'body', n=10, each=1)
        tube([tuple(h + (k_ - h) * .8 for h, k_ in zip(hip, knee)), foot], .0125, 'steel', 'body', n=10, each=1); d = Vector(knee) - Vector(hip); spin([(0, -.030), (.034, -.030), (.036, -.026), (.036, .026), (.034, .030), (0, .030)], 'lacquer', knee, 'body', axis=tuple(d), n=16)
        spin([(0, -.022), (.021, -.020), (.024, .004), (.016, .022), (0, .022)], 'rubber', foot, 'body', n=14); tube([(0, .42, 0), (.345 * s, .455, .345 * c)], .006, 'dark', 'body', n=8, each=1)
    spin([(0, .400), (.022, .402), (.022, .438), (0, .440)], 'dark', (0, 0, 0), 'body', n=16); spin([(.014, .440), (.014, HEAD - .16)], 'steel', (0, 0, 0), 'body', n=12)
    spin([(0, -.215), (.046, -.210), (.066, -.180), (.072, -.135), (.072, -.108), (.050, -.100), (.050, -.088), (0, -.088)], 'dark', (0, HEAD, 0), 'body', n=30, smooth=40); spin([(.0725, -.128), (.0735, -.127), (.0735, -.118), (.0725, -.117)], 'light', (0, HEAD, 0), 'body', n=30, glow='lampA')
    # the head it is turned with, and its long handle
    box((0, HEAD - .050, 0), (.092, .070, .120), 'dark', 'head', by_=.010, seg=2); spin([(0, -.062), (.040, -.062), (.043, -.058), (.043, .058), (.040, .062), (0, .062)], 'steel', (0, HEAD - .050, 0), 'head', axis=(1, 0, 0), n=26); box((0, HEAD - .006, .010), (.110, .014, .200), 'steel', 'head', by_=.003)
    tube([(.052, HEAD - .050, -.030), (.075, HEAD - .070, -.14), (.090, HEAD - .145, -.440)], .0085, 'steel', 'head', n=10, each=4); tube([(.0865, HEAD - .128, -.370), (.0912, HEAD - .151, -.470)], .0150, 'rubber', 'head', n=12, each=1)


def camera():
    found(of('vintage_video_camera'), 'camera', (0, HEAD, .020), .390, 'head', 5200)
    # it runs: the lamp on top of it says so
    spin([(.011, 0), (.011, .010), (.007, .016), (0, .018)], 'light', (.055, HEAD + .388, .02), 'head', n=14, glow='lampB'); spin([(.015, -.004), (.015, .005), (.0115, .006)], 'steel', (.055, HEAD + .388, .02), 'head', n=14)


def lamps():
    x, y, z = LAMPS; s, c = math.sin(LEAN), math.cos(LEAN); found(of('flood_lights'), 'lamps', LAMPS, 1.79, 'body', 9000, turn=LEAN, only=('standing_double_a_stand', 'standing_double_a_bar', 'standing_double_a_supp', 'standing_double_a_li', 'standing_double_a_ha'))
    for u in (-.143, .258): box((x + u * c + .066 * s, 1.573, z - u * s + .066 * c), (.158, .106, .006), 'light', 'body', by_=0, glow='lampA', axis=(s, .06, c))
    tube([(x + .02, 1.40, z), (x + .05, .9, z - .06), (x + .09, .30, z - .10), (x + .16, .012, z - .16), (x + .45, .010, z - .36), (x + .85, .010, z - .30), (x + 1.3, .010, z - .62), (x + 1.55, .010, z - 1.15)], .0085, 'cable', 'body', n=8, each=6)


def stool():
    x, y, z = STOOL; found(of('folding_wooden_stool'), 'stool', STOOL, .55, 'body', 2600, turn=.5); top = .441
    # a flask, its cup, and a second one that somebody has forgotten
    spin([(0, 0), (.046, 0), (.050, .004), (.050, .030), (.0485, .032), (.0485, .215), (.050, .217), (.050, .226), (.036, .246), (.030, .256)], 'lacquer', (x - .06, top, z + .05), 'body', n=32, smooth=50); spin([(.033, .250), (.036, .252), (.036, .318), (.030, .326), (0, .327)], 'steel', (x - .06, top, z + .05), 'body', n=28, smooth=50)
    for px, pz in ((.085, -.03), (.02, -.15)): spin([(0, .003), (.030, .003), (.0385, .088), (.0400, .088), (.0315, 0), (0, 0)], 'china', (x + px, top, z + pz), 'body', n=24, smooth=60); spin([(.0355, .070), (0, .070)], 'black', (x + px, top, z + pz), 'body', n=20)
    for i in range(4): box((x + .10, .012 + i * .004, z + .42), (.212, .0036, .297), 'paper', 'body', by_=.0005, axis=(.2 + .1 * i, 0, 1))


def make(): joints(); tripod(); camera(); lamps(); stool()
VIEWS = (('vorn', (1.9, 1.5, 2.7), (-.15, .9, 0), 40), ('hinten', (1.6, 1.9, -2.5), (-.15, .9, 0), 40), ('kamera', (.75, 1.75, .95), (0, 1.52, 0), 50))
BURNS = tuple(((LAMPS[0] + u, 1.573, LAMPS[2] + .11), .05, .04, 3.0) for u in (-.14, .26))
SHARE = dict(camera=1.5, lamps=.55, stool=.8, steel=.6, dark=.7, black=.12, light=.1, cable=.2, lacquer=1.1, rubber=.4, china=.9, paper=.7)
FAR = 4200
def CLOSE(p): return 1.1 if p[1] > 1.0 else .8
