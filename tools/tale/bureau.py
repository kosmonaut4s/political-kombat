"""
The desk of the consultation hour on the Gendarmenmarkt: an office desk of grey steel that somebody has put outside, with everything on it that the people of this city need.
Whoever sits there is at -z, the people stand ahead. Desk, lamp, clock, watering can, wrench, cake, duck and megaphone are models of Poly Haven (CC0), see ASSET_REGISTER.md;
stamp, pad, plate, cup, papers and the board on its back are built here. y = 0 is the ground.
"""
from craft import *

SIZE = 2048
RAW = Path(__file__).resolve().parents[3] / 'roh-amt-pult'
of = lambda n: RAW / n / f'{n}.gltf'
TOP, CLOCK = .789, (.012, .789, .285)
# from the left of whoever sits there to the right, as the keys are
AT = dict(can=(.735, TOP, .150), wrench=(.445, TOP, .165), cake=(.165, TOP, .135), duck=(-.135, TOP, .150), horn=(-.420, TOP, .150), stamp=(-.715, TOP, .120))
DIAL = (CLOCK[0], TOP + .0845, CLOCK[2] - .024)


def joints(): bones(body=((0, 0, 0), None), **{k: ((x, y + (.03 if k == 'wrench' else 0), z), None) for k, (x, y, z) in AT.items()}, hour=(DIAL, None), minute=(DIAL, None))


def desk():
    found(of('metal_office_desk'), 'desk', (0, 0, 0), 2.0, 'body', 3800, turn=math.pi)
    # light below its edge and along its feet, glued on since
    for s in (1, -1): box((0, .742, s * .452), (1.900, .007, .010), 'light', 'body', by_=0, glow='lampA'); box((0, .750, s * .452), (1.930, .010, .016), 'steel', 'body', by_=.002)
    # the board on its back says who is next
    z = .478; box((0, .430, z), (1.420, .360, .018), 'black', 'body', by_=0); rim((0, .430, z + .008), 1.400, .340, .016, .034, 'steel', 'body', by_=.004)
    studs([(x, y, z + .024) for x in (-.708, .708) for y in (.262, .598)], .006, 'dark', 'body')
    for x in (-.45, .45): tube([(x, .262, z - .004), (x, .180, .462), (x * 1.02, .060, .420), (x * 1.1, .012, .330), (x * 1.3, .009, .05), (x * 1.5, .009, -.40), (x * 1.7, .009, -.75)], .009, 'cable', 'body', n=8, each=5)


def lamp():
    at = (-.800, TOP - .060, .330); found(of('desk_lamp_arm_01'), 'lamp', at, .700, 'body', 4200, turn=-math.pi / 2, first=True)


def clock():
    x, y, z = CLOCK; found(of('alarm_clock_01'), 'clock', CLOCK, .220, 'body', 3000, turn=math.pi, only=('alarm_clock_01',), first=True)
    a = dict(axis=(0, 0, -1)); px, py, pz = DIAL
    box((px, py + .016, pz - .001), (.0052, .040, .0016), 'black', 'hour', by_=.0004); box((px, py + .023, pz - .003), (.0036, .060, .0016), 'black', 'minute', by_=.0004); spin([(.0045, 0), (.0045, .0025), (0, .003)], 'brass', (px, py, pz - .003), 'minute', n=14, **a)


def things():
    x, y, z = AT['can']; found(of('watering_can_metal_01'), 'can', (x, y, z), .335, 'can', 3200, turn=1.25)
    # a wrench for pipes stands among the pencils
    x, y, z = AT['wrench']; spin([(0, .004), (.046, .004), (.047, .118), (.0505, .120), (.0505, .112), (.0505, .006), (.049, .001), (0, 0)], 'dark', (x, y, z), 'body', n=34, smooth=50); spin([(.0512, .060), (.0518, .061), (.0518, .071), (.0512, .072)], 'light', (x, y, z), 'body', n=34, glow='lampB')
    found(of('adjustable_wrench'), 'wrench', (x - .004, y + .008, z), .335, 'wrench', 3400, turn=math.pi - .35, lie=Matrix.Rotation(.09, 4, 'Y'))
    for i, (a, r, h, m) in enumerate(((.6, .030, .172, 'lacquer'), (1.9, .033, .185, 'brass'), (2.7, .028, .160, 'oak'), (4.2, .034, .178, 'lacquer'), (5.3, .030, .190, 'oak'))):
        p = Vector((x + r * math.sin(a), y + .008, z + r * math.cos(a))); d = Vector((.10 * math.sin(a), 1, .10 * math.cos(a))).normalized(); spin([(0, 0), (.0036, .001), (.0036, h - .014), (.0008, h), (0, h)], m, tuple(p), 'body', axis=tuple(d), n=6, smooth=20)
    x, y, z = AT['cake']; spin([(0, .003), (.070, .003), (.108, .011), (.132, .016), (.134, .013), (.108, .005), (.060, 0), (0, 0)], 'china', (x, y, z), 'cake', n=48, smooth=60); found(of('strawberry_chocolate_cake'), 'cake', (x, y + .004, z), .216, 'cake', 6500, turn=2.6)
    spin([(0, 0), (.0032, 0), (.0032, .062), (0, .063)], 'glaze', (x + .01, y + .076, z + .005), 'cake', n=10); spin([(.0034, .012), (.0038, .013), (.0038, .020), (.0034, .021)], 'lacquer', (x + .01, y + .076, z + .005), 'cake', n=10); tube([(x + .01, y + .138, z + .005), (x + .0105, y + .147, z + .006)], .0007, 'black', 'cake', n=5, each=2)
    x, y, z = AT['duck']; found(of('rubber_duck_toy'), 'duck', (x, y, z), .190, 'duck', 3000, turn=math.pi + .75)
    x, y, z = AT['horn']; found(of('Megaphone_01'), 'horn', (x, y, z), .300, 'horn', 4200, turn=-.45)


def stamp():
    """The stamp: it stands on its pad, and it is the largest one that was ever made."""
    x, y, z = AT['stamp']
    box((x, y + .008, z), (.190, .016, .130), 'steel', 'body', by_=.005, seg=2); box((x, y + .0165, z), (.166, .004, .106), 'hide', 'body', by_=.001); sheet(lambda u, v: (x - .095 + .190 * u, y + .012 + .120 * v, z + .068 + .034 * v), 'steel', 'body', n=(1, 1), t=.004, edge=.001)
    y += .019; box((x, y + .006, z), (.126, .012, .070), 'rubber', 'stamp', by_=.001); box((x, y + .0235, z), (.134, .025, .078), 'oak', 'stamp', by_=.006, seg=2); box((x, y + .0235, z - .0395), (.090, .012, .001), 'brass', 'stamp', by_=.0003)
    spin([(.0235, .034), (.0265, .036), (.0265, .044), (.020, .048)], 'brass', (x, y, z), 'stamp', n=28); spin([(.0190, .046), (.0165, .060), (.0135, .082), (.0145, .100), (.0225, .118), (.0285, .136), (.0270, .154), (.0165, .167), (0, .171)], 'lacquer', (x, y, z), 'stamp', n=32, smooth=70)


def papers():
    # what has been applied for, in the order in which nobody will read it
    for i in range(11): a = .07 * math.sin(i * 2.3); box((.640 + .005 * math.sin(i * 3.1), TOP + .0016 + i * .0031, -.230 + .004 * math.cos(i * 1.9)), (.212, .0030, .297), 'paper', 'body', by_=.0006, axis=(a, 0, 1))
    for i, (x, z, a) in enumerate(((.300, -.250, .12), (.335, -.235, -.05))): c, s = math.cos(a), math.sin(a); sheet(lambda u, v, x=x, z=z, c=c, s=s, i=i: (x + (u - .5) * .210 * c + (v - .5) * .297 * s, TOP + .0012 + i * .0014 + .0025 * (u * v) ** 4, z - (u - .5) * .210 * s + (v - .5) * .297 * c), 'paper', 'body', n=(6, 6), t=.0004)
    d = (-.55, .03, .80); spin([(0, -.070), (.0016, -.068), (.0042, -.056), (.0048, -.040), (.0048, .030), (.0052, .032), (.0052, .066), (.0036, .072), (0, .073)], 'lacquer', (.330, TOP + .0095, -.240), 'body', axis=d, n=12); spin([(.0054, .028), (.0054, .033)], 'brass', (.330, TOP + .0095, -.240), 'body', axis=d, n=12)
    # the numbers that are drawn, on a roll without an end
    spin([(.014, 0), (.052, 0), (.052, .034), (.014, .034)], 'paper', (-.300, TOP + .002, -.265), 'body', n=34, smooth=40); box((-.386, TOP + .0015, -.262), (.120, .0008, .034), 'paper', 'body', by_=0)
    # a plate for a name that is never there for long
    for s in (1, -1): sheet(lambda u, v, s=s: (.12 - .190 * u * s - (.190 if s < 0 else 0) + (.0 if s > 0 else 0), TOP + .002 + .070 * v, .395 + s * .034 * (1 - v)), 'brass', 'body', n=(1, 1), t=.003, edge=.0005)


def make(): joints(); desk(); lamp(); clock(); things(); stamp(); papers()
VIEWS = (('sitz', (-.45, 1.75, -1.95), (.02, .86, .10), 38), ('vorn', (1.5, 1.45, 2.6), (0, .55, 0), 42), ('sachen', (0, 1.28, -.95), (.36, .85, .15), 40), ('sachen2', (-.05, 1.28, -.95), (-.42, .85, .15), 40))
BURNS = ((( -.52, TOP + .52, .30), .035, .035, 42), *(((x, .742, s * .470), .012, .012, 2.0) for x in (-.75, -.25, .25, .75) for s in (1, -1)))
SHARE = dict(desk=.62, lamp=.9, clock=1.5, can=1.5, wrench=1.5, cake=1.8, duck=1.3, horn=1.4, steel=.7, black=.12, light=.1, cable=.35, dark=1.2, paper=1.1, brass=1.3, lacquer=1.3, oak=1.3, china=1.2, rubber=.4, hide=.8, glaze=1.0)
FAR = 5200
def CLOSE(p): return .45 if p[1] < .70 and p[2] < .40 else 1.15 if p[1] > TOP - .01 else .9
