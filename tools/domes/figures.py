"""
The gilded figures on the domes at Gendarmenmarkt and a woman of stone who sits, dressed by gravity: `blender -b -P figures.py -- religion|virtue|seated <folder>` writes <folder>/<who>.blend
with everything as separate closed or open sheets; cast.py makes one piece of metal out of it for the game.
Sources: photos on Wikimedia Commons, only looked at. The body is the CC0 MakeHuman one of a hero of the game.
"""
import bpy, math, os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from person import Person, V
from cloth import drape, points, solid, still, tree
from garments import bodice, envelope, over, relax, skirt, strip, veil, wrap
import poses, props

T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f}]', *a, flush=True); frame = lambda f: bpy.context.scene.frame_set(f); TAU = math.tau
BODY = os.path.join(HERE, '../../public/assets/heroes/viktoria.glb')


def person(pose, hands, up=0):
    """She in her pose, and two closed bodies in it: what cloth falls on, and what it is cut from."""
    s = Person(BODY); s.lift = (0, up, 0); chest = lambda P: np.clip((P[:, 1] - 1.12) / .06, 0, 1) * np.clip((1.44 - P[:, 1]) / .05, 0, 1) * (np.abs(P[:, 0]) < .17)
    fall, cut = s.solid(.018), s.solid(.012)
    for o, n in ((fall, 30), (cut, 60)): P, F = points(o, False); P = relax(P, F, n, only=chest(P)); o.data.vertices.foreach_set('co', np.stack([P[:, 0], -P[:, 2], P[:, 1]], -1).ravel()); o.data.update()
    pose(s); s.key(1, 0); s.key(40, 1); frame(40); [poses.grip(s, e) for e in hands]; s.key(40, 1); frame(1); solid(fall); return s, fall, cut


def flat(s):
    """The chest below the gown, so that only the folds are seen and nothing comes through."""
    s.p = relax(s.p, [tuple(f) for f in s.f], 60, only=np.clip((s.p[:, 1] - 1.10) / .06, 0, 1) * np.clip((1.42 - s.p[:, 1]) / .05, 0, 1) * (np.abs(s.p[:, 0]) < .19))


def ground(y=0.):
    o = still('ground', [(-2, y, -2), (2, y, -2), (2, y, 2), (-2, y, 2)], [(3, 2, 1, 0)]); solid(o); return o


def add(name, PF): return still(name, *PF)
def on(s, bone, P): return np.array([s.at(bone, p) for p in np.asarray(P).reshape(-1, 3)])      # places at rest that go with a bone
def ringed(R, c, y, out, n=160, tilt=lambda u: 0): return [(c[0] + math.cos(u * TAU) * (R(u, y + tilt(u)) + out), y + tilt(u), c[2] + math.sin(u * TAU) * (R(u, y + tilt(u)) + out)) for u in np.linspace(0, 1, n)]


def hair(s, long, seed, many=1.):
    """Locks from the parting over the temples to behind the ears; `long` more points take them on from there."""
    c = np.array((0, 1.678, .030)); r = np.array((.083, .128, .108)); W = []
    for e in (-1, 1):
        for k in range(int(17 * many)):                 # from the forehead over the crown to the nape, one lock beside the other
            z = k / 16; go, end, side = mix(64, -78, z), mix(-12, -118, z), mix(100, 12, z ** 1.4); w = []
            for t in (0, .18, .4, .65, .85, 1.): g = math.radians(mix(go, end, t)); h = math.radians(mix(3, side, t ** .8)); w.append(c + r * (e * math.sin(h), math.cos(h) * math.cos(g), (math.cos(h) if z > .4 else 1) * math.sin(g)) * (1.03 + .05 * math.sin(t * math.pi)))
            W.append(w + long(e, z, w[-1]))
    return on_all(s, 'head', W), seed
def on_all(s, bone, W): return [on(s, bone, w) for w in W]
mix = lambda a, b, k: a + (b - a) * k


def religion():
    s, fall, cut = person(poses.religion, 'r'); fl = ground(); c = np.array([0, 1.13, .02])
    top = bodice(s, cut, .95, 1.135, {'l': .43, 'r': .36}, 1.455); say('gown above')
    frame(1); R0 = envelope(tree(fall), c, 1.05); sk = skirt(s, R0, c, 1.17, 4, 13, hem=lambda u: 1 - .16 * math.exp(-((u - .15) / .075) ** 2)); say('gown below'); frame(101)
    for o in (top, sk): solid(o, .004, .003)
    R = envelope(tree(fall, top, sk), c + (0, .02, 0), 1.0); W = wrap(R, c + (0, .02, 0), 9, 9, lambda u: .60 + .26 * math.cos((u - .60) * TAU), top=lambda u: -.05 + .05 * math.cos((u - .1) * TAU), shear=.32); say('mantle'); solid(W, .004, .003)
    t = tree(fall, top, sk, W); back = np.array([[y, max([0] + [(.0 - (h[0].y * -1)) for x in (-.1, 0, .1) if (h := t.ray_cast(V((x, y, -1)), V((0, 0, 1)), 2))[0]])] for y in np.linspace(0, 1.6, 40)]); behind = lambda y: float(np.interp(y, back[:, 0], np.maximum.accumulate(back[::-1, 1])[::-1]))
    h = s.at('head', s.rest['head'] + (0, .055, -.005)); v = veil(h, math.radians(6), behind, 5, right=46, low=.12); say('veil'); solid(v, .004, .003)
    el, ha = s.at('lowerarm_l'), s.at('hand_l'); o = over(el + (ha - el) * .02, el + (ha - el) * .80, 3, .20, .82, slant=-.26, many=4, lift=.075); say('over the arm')
    s.build(); H, sd = hair(s, lambda e, z, p: [p + (e * -.004, -.02, .004)], 2, .36); add('hair', props.locks(H, .0115, wave=.004))
    r = R0(0, 1.135); add('cord', props.rope(ringed(R, c, 1.13, .010), .0085, 34)); k = np.array(ringed(R, c, 1.13, .016)[int(160 * .30)]); add('knot', props.ball(k, (.022, .017, .017), 20, 14))
    for i, (dx, l) in enumerate(((-.02, .30), (.018, .37))): q = [k, k + (dx * .5, -.03, .015)] + [np.array((k[0] + dx * (1 + j * .5), y := k[1] - l * (j + 1) / 4, c[2] + math.sin(.30 * TAU) * (R(.30, y) + .022))) for j in range(4)]; C = props.curve(q, 80); add('cord end', props.rope(C, .0062, 26)); add('tassel', props.tassel(C[-1]))
    # the palm in her raised hand, and the book in the other
    m, i, p, th = (s.at(b) for b in ('middle_01_r', 'index_02_r', 'pinky_02_r', 'thumb_02_r')); g = (i + p) / 2 * .62 + s.at('hand_r') * .08 + th * .30; a = props.unit(i - p); a = props.unit(a * .75 + np.array((.10, 1, .02))); say('stem', a.round(2))
    add('palm', props.palm([g - a * .11, g, g + a * .2, g + a * .42 + (.02, 0, -.02), g + a * .64 + (.08, -.02, -.06)], .21, 18, .24, .0135, 3, (.25, 0, 1)))
    hl = s.at('hand_l'); m = s.at('middle_01_l'); add('book', props.book(m + (-.02, .050, .015), (.96, .05, .30), (-.27, .42, .82)))
    f = s.at('ball_l'); say('foot', f.round(3)); add('skull', props.skull((f[0] - .005, max(.062, f[1] - .092), f[2] + .02), .080, .45))
    for x in (fall, cut, fl): bpy.data.objects.remove(x)


def virtue():
    r = .40; s, fall, cut = person(poses.virtue, 'l'); c = np.array([0, 1.13, .02]); g = still('globe', *props.ball((0, -r + .03, .02), (r, r, r), 96, 64)); solid(g)
    top = bodice(s, cut, 1.085, 1.13, {'l': .17, 'r': .17}, 1.47, grow=.12, loose=.026, sleeve=.034); say('tunic above')
    frame(1); R0 = envelope(tree(fall), c, 1.05); sk = skirt(s, R0, c, 1.07, 14, 14, deep=.055, wide=.03, hem=lambda u: 1 + .018 * math.sin(u * TAU * 3 + 1)); say('tunic below'); frame(101)
    for o in (top, sk): solid(o, .004, .003)
    R = envelope(tree(fall, top, sk), c + (0, .0, 0), 1.0); W = wrap(R, c + (0, .0, 0), 19, 8, lambda u: .58 + .30 * math.cos((u - .45) * TAU), top=lambda u: -.09 + .07 * math.cos((u - .55) * TAU), shear=-.34, wide=.04); say('mantle'); solid(W, .004, .003)
    sh = s.at('upperarm_r', s.rest['upperarm_r'] + (.045, .055, .0)); t = tree(fall, top, sk, W); rear = lambda x, y: -.035 - (lambda h: h[0].y if h[0] else .1)(t.ray_cast(V((x, y, -1)), V((0, 0, 1)), 2))
    ahead = lambda x, y: .035 - (lambda h: h[0].y if h[0] else -.1)(t.ray_cast(V((x, y, 1)), V((0, 0, -1)), 2))
    q = [(-.09, 1.115, ahead(-.09, 1.115) - .022), (-.14, 1.30, ahead(-.13, 1.30)), sh + (.01, .004, .055), sh + (.01, .034, .0), sh + (.01, .004, -.06), (-.08, 1.28, rear(-.08, 1.28)), (.05, 1.13, rear(.05, 1.13)), (.12, 1.05, rear(.12, 1.05) + .03)]
    st = strip(props.curve(q, 40), props.curve([(.13, 0, 0), (.13, 0, 0), (.12, .02, 0), (.12, .02, 0), (.13, .02, 0), (.18, .10, 0), (.12, .13, 0), (.07, .12, .03)], 40), 6, many=5, deep=.016, pins=(0, 1), n=(50, 110), frames=40); say('over the shoulder'); solid(st, .004, .003)
    t = tree(fall, top, sk, W, st); e = [(-.15, 1.475, rear(-.14, 1.44) + .035), (-.165, 1.36, rear(-.14, 1.36)), (-.17, 1.10, rear(-.13, 1.10) - .02), (-.18, .8, rear(-.12, .8) - .03), (-.20, .42, rear(-.12, .42) - .05)]
    ta = strip(props.curve(e, 40), props.curve([(.06, 0, .0), (.11, .0, .02), (.20, 0, .05), (.27, .0, .06), (.33, .05, .08)], 40), 26, many=6, deep=.05, pins=(0,), n=(80, 110), frames=70); say('the end behind')
    flat(s); s.build(); H, sd = hair(s, lambda e, z, p: [p + (e * .012, -.045, -.010), p + (e * .004, -.10, -.022), p + (e * -.004 + (.0 if z < .5 else 0), -.15 - .03 * math.sin(z * 9), -.030 + .02 * z)], 7); add('hair', props.locks(H, .0125, wave=.011, twist=3.2, seed=7))
    c0 = np.array((0, 1.678, .030)); lift = lambda w: math.radians(30 - 13 * math.sin(w)); band = [c0 + np.array((.083, .128, .108)) * 1.17 * (math.cos(w) * math.cos(lift(w)), math.sin(lift(w)), math.sin(w) * math.cos(lift(w))) for w in np.linspace(0, TAU, 80)]; add('band', props.tube(on(s, 'head', band), .009, 10, 1.6))
    for y, k in ((1.112, .007), (1.13, .013), (1.148, .007)): add('belt', props.tube(ringed(R0, c, y, .026), k, 10, 1.1))
    add('roll', props.tube(ringed(R, c, 1.13, .022, 220, lambda u: -.09 + .07 * math.cos((u - .55) * TAU)), .022, 20, 1.2, bump=lambda t, w: 1 + .2 * np.cos(w * 3 + t * 60) + .08 * np.sin(t * 31 + w)))
    i, p, th = (s.at(b) for b in ('index_02_l', 'pinky_02_l', 'thumb_02_l')); g0 = (i + p) / 2 * .6 + s.at('hand_l') * .1 + th * .3; tip = s.at('upperarm_l', s.rest['upperarm_l'] + (.03, .09, .075)); say('stem', g0.round(2), tip.round(2)); d = props.unit(tip - g0)
    add('palm', props.palm([g0 - d * .20, g0, g0 + (tip - g0) * .5 + (.012, 0, .02), tip, tip + d * .26 + (.02, 0, -.03)], .36, 17, .20, .0125, 5, (.5, 0, 1)))
    add('snake', props.snake(r, (0, -r + .03, .02), [(-150, -62), (-80, -56), (0, -44), (90, -30), (180, -18), (265, -12), (330, 2), (372, 21), (396, 25), (414, 19)], .056)); add('seam', props.tube([(math.cos(w) * r, -r + .03 - .07, .02 + math.sin(w) * r) for w in np.linspace(0, TAU, 120)], .004, 6))
    for x in (fall, cut): bpy.data.objects.remove(x)



def seated():
    s, fall, cut = person(poses.seated, 'r', -.40); fl = ground(); c = np.array([0, 1.13, .02]); lap = c - (0, .40, 0)
    top = bodice(s, cut, 1.02, 1.13, {'l': .20, 'r': .20}, 1.455, grow=.10, loose=.024, sleeve=.032); say('gown above')
    frame(1); R0 = envelope(tree(fall), c, 1.05); sk = skirt(s, R0, c, 1.03, 9, 13, frames=99); say('gown below'); frame(101)       # she sits down in it
    for o in (top, sk): solid(o, .004, .003)
    # the mantle begins at her waist, lies on the lap and falls over the knees; the arm at her side stays free
    out, waist = envelope(tree(fall, top, sk), lap, .74, cap=4), envelope(tree(top), lap + (0, .03, 0), .06); room = lambda u: .25 + .40 * max(0, math.sin(u * TAU)) ** 1.5
    R = lambda u, y: mix(waist(u, y), min(out(u, y), room(u)), min(1, max(0, (lap[1] + .01 - y) / .10))); W = wrap(R, lap, 5, 9, lambda u: .36 + .20 * math.cos((u - .22) * TAU), top=lambda u: -.01 + .02 * math.cos((u - .8) * TAU), shear=.3, wide=.015, deep=.045, held=.02); say('mantle')
    flat(s)
    s.build(); H, sd = hair(s, lambda e, z, p: [p + (e * -.004, -.012, -.008), p + (e * -.014, -.010, -.026)], 5); add('hair', props.locks(H, .0125, wave=.008, twist=2.4, seed=5)); add('hair', props.ball(s.at('head', s.rest['head'] + (0, .035, -.098)), (.042, .038, .036), 20, 14))
    for y, k in ((.745, .008), (.760, .012), (.776, .008)): add('belt', props.tube(ringed(waist, lap, y, .018), k, 10, 1.1))
    i, p = (s.at(b) for b in ('index_02_r', 'pinky_02_r')); g = (i + p) / 2 * .62 + s.at('hand_r') * .12 + s.at('thumb_02_r') * .26; a = props.unit(i - p); add('scroll', props.tube([g + a * k for k in np.linspace(-.13, .16, 12)], .021, 14))
    def box(x, y0, y1, z0, z1): q = [(a, y, z) for y in (y0, y1) for a, z in ((-x, z0), (x, z0), (x, z1), (-x, z1))]; return q, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    for b in ((.46, 0, .06, -.36, .26), (.41, .05, .37, -.31, .20), (.44, .36, .425, -.34, .23)): add('seat', box(*b))
    for x in (fall, cut, fl): bpy.data.objects.remove(x)


if __name__ == '__main__':
    who, out = sys.argv[sys.argv.index('--') + 1:][:2]; bpy.ops.wm.read_factory_settings(use_empty=True); {'religion': religion, 'virtue': virtue, 'seated': seated}[who]()
    frame(101); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, who + '.blend')); say('done')
