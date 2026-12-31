"""
What the rain of files is made of: the briefcase that bursts over a square, a file, and the stamp that falls from the sky at the end. Built only in Blender; nothing was loaded.

  blender --background --factory-startup --python tools/fest/files.py -- <work> show       pictures of the models
  blender --background --factory-startup --python tools/fest/files.py -- <work> <assets>    files.glb

Places are those of the game: x to the left, y up, z ahead, in metres. The case hangs around its middle and the lid turns at its hinges (JOINTS); a file lies on its back around its middle; the stamp stands
on its rubber. Every corner knows what it is made of and how open to the sky it is (`_part`), see FileRain.ts.
"""
import bpy, math, random, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'blender'))
import kit
from kit import JOINTS, KIND, PARTS, box, look, pack, spin, tube, turn

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, WHAT = Path(argv[0]).resolve(), argv[1]; SHOW = WHAT == 'show'; WORK.mkdir(parents=True, exist_ok=True)
KIND.update(leather=0, gold=1, lining=2, paper=3, card=4, mark=5, wood=6, rubber=7, stitch=8, metal=9, ring=10, art=11)
W, D, LOW, HIGH = 7.0, 4.9, 1.05, .85   # how wide the case is, how deep, and how high its two halves are
JOINTS.update({'base': (0, 0, 0), 'lid': (0, 0, -D / 2), 'file': (0, 0, 0), 'stamp': (0, 0, 0)})
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for a in (('leather', (.16, .035, .022), .42, 0), ('gold', (1, .62, .16), .2, 1), ('lining', (1, .55, .2), .6, 0, 1.4), ('paper', (.9, .88, .8), .7, 0), ('card', (.75, .5, .22), .6, 0), ('mark', (.9, .03, .05), .5, 0, .6), ('wood', (.35, .13, .045), .25, 0),
          ('rubber', (.5, .02, .03), .7, 0), ('stitch', (.85, .6, .3), .7, 0), ('metal', (.1, .1, .12), .35, 1), ('ring', (.1, .8, 1), .5, 0, 4), ('art', (.78, .55, .27), .6, 0)): look(*a)
random.seed(7)


def half(move, y0, y1, up):
    """One half of the case: `y0` is where it is open, `y1` its outer face; `up` 1 for the lid."""
    t, h, mid, s = .11, abs(y1 - y0), (y0 + y1) / 2, 1 if up else -1; flat = y1 - s * t / 2
    box((0, flat, 0), (W, t, D), 'leather', move, by=.05); box((0, y1 - s * (t + .02), 0), (W - .22, .05, D - .22), 'lining', move, by=0)
    for q in (1, -1):
        box((q * (W - t) / 2, mid, 0), (t, h, D), 'leather', move, by=.05); box((0, mid, q * (D - t) / 2), (W, h, t), 'leather', move, by=.05)
        box((q * (W / 2 - t - .02), mid, 0), (.04, h - .1, D - .22), 'lining', move, by=0); box((0, mid, q * (D / 2 - t - .02)), (W - .22, h - .1, .04), 'lining', move, by=0)
        # a rim of gold where the halves meet
        box((q * (W / 2 - .06), y0 - s * -.03, 0), (.16, .07, D + .02), 'gold', move, by=.02); box((0, y0 - s * -.03, q * (D / 2 - .06)), (W + .02, .07, .16), 'gold', move, by=.02)
        # corners of metal with rivets
        for r in (1, -1):
            x, z = q * (W / 2 - .27), r * (D / 2 - .27)
            box((x, y1 - s * .26, z), (.62, .60, .62), 'gold', move, by=.12)
            if kit.FINE:
                for u, v in ((-.14, .14), (.14, -.14), (-.14, -.14)): spin([(.045, 0), (.04, .02), (.02, .034), (0, .036)], 'metal', (x + q * -u * 0 + u, y1 + s * .035, z + v), move, axis=(0, s, 0), n=10)
    # two straps over it, sewn on
    for q in (1, -1):
        x = q * W * .27; box((x, y1 + s * .03, 0), (.46, .07, D + .10), 'leather', move, by=.02); box((x, mid, D / 2 + .03), (.46, h, .07), 'leather', move, by=.02); box((x, mid, -D / 2 - .03), (.46, h, .07), 'leather', move, by=.02)
        if kit.FINE:
            for k in range(26):
                for e in (.18, -.18): box((x + e, y1 + s * .072, -D / 2 + .16 + k * (D - .32) / 25), (.025, .016, .11), 'stitch', move, by=0)
    if kit.FINE:
        for k in range(40):
            for e in (1, -1): box((-W / 2 + .75 + k * (W - 1.5) / 39, y1 + s * .008, e * (D / 2 - .22)), (.10, .018, .024), 'stitch', move, by=0)


def case():
    half('base', 0, -LOW, False); half('lid', 0, HIGH, True)
    # hinges at the back
    for x in (-2.4, 0, 2.4): spin([(0, -.42), (.09, -.42), (.09, .42), (0, .42)], 'gold', (x, 0, -D / 2 - .10), 'base', axis=(1, 0, 0), n=16)
    # locks with wheels of numbers, broken open, and the handle
    for q in (1, -1):
        x = q * W * .27; box((x, -.26, D / 2 + .12), (.62, .46, .13), 'gold', 'base', by=.03); box((x, .16, D / 2 + .12), (.40, .26, .11), 'gold', 'lid', by=.03); box((x, .02, D / 2 + .16), (.22, .20, .07), 'metal', 'lid', by=.02)
        for k in range(3): spin([(0, -.05), (.10, -.05), (.10, .05), (0, .05)], 'ring', (x + (k - 1) * .15, -.28, D / 2 + .135), 'base', axis=(1, 0, 0), n=16)
        box((q * .95, -.42, D / 2 + .10), (.30, .30, .14), 'gold', 'base', by=.04)
    arc = [(-.95 + 1.9 * i / 20, -.42 - .06 * math.sin(math.pi * i / 20), D / 2 + .14 + .62 * math.sin(math.pi * i / 20) ** .55) for i in range(21)]
    tube(arc, .085, 'metal', 'base', n=12); tube(arc[5:16], .15, 'leather', 'base', n=14)
    # feet
    for q in (1, -1):
        for r in (1, -1): spin([(.17, 0), (.15, .08), (.08, .12), (0, .13)], 'gold', (q * 2.3, -LOW, r * 1.6), 'base', axis=(0, -1, 0), n=16)
    # the sign on the lid: a ballot paper's cross in a ring
    y = HIGH + .02; spin([(.86, 0), (.86, .07), (.80, .10), (.72, .10), (.68, .06), (.68, 0)], 'gold', (0, y, 0), 'lid', n=44); spin([(.66, .03), (0, .03)], 'metal', (0, y, 0), 'lid', n=44)
    for w in (1, -1): box((0, y + .07, 0), (1.05, .09, .19), 'gold', 'lid', by=.03, m=turn(w * math.radians(45), (0, 1, 0)))
    # what is still in it: heaps of paper and the backs of files in the pocket of the lid
    for x, z, w, d, n in ((-2.0, .3, 2.1, 2.9, 5), (.4, -.4, 2.3, 3.0, 7), (2.4, .5, 1.6, 2.6, 4)):
        for k in range(n): box((x + random.uniform(-.12, .12), -LOW + .2 + k * .12, z + random.uniform(-.12, .12)), (w, .10, d), 'paper' if k % 3 else 'card', 'base', by=0, m=turn(random.uniform(-.14, .14), (0, 1, 0)))
    box((0, HIGH - .22, .35), (W - 1.0, .08, 2.2), 'leather', 'lid', by=.02)
    for i, x in enumerate((-2.1, -.9, .5, 1.8)): box((x, HIGH - .30 - .03 * (i % 2), -.55 - .12 * (i % 3)), (1.15, .05, 1.5), 'card' if i % 2 else 'paper', 'lid', by=0, m=turn((i - 1.5) * .05, (0, 1, 0)))


def file():
    """As large as a poster, or nobody would find it at night. It lies on its back, its head to the back."""
    w, h = .92, 1.22; art = lambda p: ((p[0] / w + .5), (.5 - p[2] / h))
    box((0, -.034, 0), (w, .016, h), 'art', 'file', by=0, uv=art); box((.01, 0, .01), (w - .07, .046, h - .07), 'paper', 'file', by=0)
    box((0, .034, 0), (w, .016, h), 'art', 'file', by=0, uv=art, m=turn(math.radians(1.6), (0, 0, 1)))
    box((.22, -.034, -h / 2 - .035), (.34, .016, .085), 'card', 'file', by=0); box((-w / 2 + .09, .004, 0), (.045, .094, h + .012), 'mark', 'file', by=0)
    for k, x in enumerate((.10, .24, .33)): box((x, .008, -h / 2 + .012 - .02 * k), (.10, .008, .09), 'mark' if k == 1 else 'paper', 'file', by=0)


def stamp():
    box((0, .13, 0), (5.0, .26, 2.7), 'rubber', 'stamp', by=.03); box((0, .30, 0), (5.3, .10, 3.0), 'metal', 'stamp', by=.02); box((0, .66, 0), (5.2, .62, 2.9), 'wood', 'stamp', by=.14)
    for z in (1, -1): box((0, .64, z * 1.46), (3.3, .34, .05), 'gold', 'stamp', by=.02)
    spin([(1.10, .95), (1.12, 1.05), (.98, 1.16), (.62, 1.26), (.50, 1.42), (.50, 1.62), (.60, 1.72), (.66, 1.80)], 'gold', (0, 0, 0), 'stamp', n=44)
    spin([(.60, 1.76), (.50, 2.05), (.47, 2.45), (.55, 2.95), (.76, 3.45), (.98, 3.95), (1.06, 4.4), (.98, 4.85), (.72, 5.2), (.36, 5.4), (0, 5.46)], 'wood', (0, 0, 0), 'stamp', n=44)
    for y, r in ((2.02, .52), (3.44, .78)): spin([(r, -.07), (r + .06, -.04), (r + .06, .04), (r, .07)], 'ring' if y > 3 else 'gold', (0, y, 0), 'stamp', n=44)


if SHOW:
    case(); stamp(); file(); pack('')
    for name, at, turned in (('lid', (0, 3, -D / 2), -1.9), ('stamp', (8, 0, 0), 0), ('file', (0, 1.2, 6), .9)):
        o = bpy.data.objects[name]; o.location = kit.V(at); o.rotation_euler = (turned, 0, 0)
        if name == 'file': o.scale = (2, 2, 2)
    bpy.data.objects['base'].location = kit.V((0, 3, 0)); big = tuple(((a[0] * 3, a[1] * 2.5, a[2] * 3), c, p * 9, 6) for a, c, p, _ in kit.LIGHTS)
    kit.show(WORK, (('koffer', (6, 8.5, 13), (1.5, 2.6, 0)), ('unten', (-5, .7, 9), (0, 3, 0)), ('akte', (1.6, 3.2, 9.6), (0, 1.2, 6)), ('stempel', (13.5, 5, 9), (8, 2.6, 0))), lights=big, aim=(2, 2, 0))
else:
    case(); near = pack('near_'); PARTS.clear(); kit.FINE = False; case(); far = pack('far_'); PARTS.clear(); kit.FINE = True; file(); stamp(); bits = pack('')
    kit.write(Path(WHAT).resolve() / 'files.glb', near + far + bits, unit=4000, grain=4096)
