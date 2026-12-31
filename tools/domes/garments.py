"""What the figures on the domes wear."""
import bpy, math
import numpy as np
from cloth import V, drape, grid, points, reach, still

TAU = math.tau
mix = lambda a, b, k: a + (b - a) * k
ease = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))


def relax(P, F, n, k=.5, only=None):
    """The corners move towards the middle of their neighbours, so what is crumpled gets calm."""
    E = np.unique(np.sort(np.array([(f[i], f[(i + 1) % len(f)]) for f in F for i in range(len(f))]), axis=1), axis=0); a, b = np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]]; d = np.bincount(a, minlength=len(P)).astype(float); w = (k * (d > 0) * (1 if only is None else only))[:, None]; d[d == 0] = 1
    for _ in range(n):
        s = np.stack([np.bincount(a, P[b, i], len(P)) for i in range(P.shape[1])], -1); P = P + (s / d[:, None] - P) * w
    return P


def tidy(P, F, W):
    """The biggest piece only, with calm edges."""
    at = np.arange(len(P)); f = np.array([(q[0], q[1], q[2], q[-1]) for q in F])
    while True:
        low = at[f].min(1); new = at.copy(); [np.minimum.at(new, f[:, i], low) for i in range(4)]
        if (new == at).all(): break
        at = new
    big = np.bincount(at).argmax(); keep = np.flatnonzero(at == big); new = -np.ones(len(P), int); new[keep] = np.arange(len(keep)); F = [tuple(int(new[i]) for i in q) for q in F if at[q[0]] == big]; P, W = P[keep], W[keep]
    n = {}
    for q in F:
        for i in range(len(q)): k = tuple(sorted((q[i], q[(i + 1) % len(q)]))); n[k] = n.get(k, 0) + 1
    E = [k for k, c in n.items() if c == 1]; rim = np.zeros(len(P)); rim[list({i for k in E for i in k})] = 1
    return relax(relax(P, [*E], 24), F, 3, only=1 - rim), F, W


def folds(seed, many, low=.55, high=1.45):
    """A wave around a garment, 0…1, whose folds are not all as wide or as deep as each other."""
    rng = np.random.default_rng(seed); at = np.r_[0, np.cumsum(rng.uniform(low, high, many))]; at /= at[-1]; deep = rng.uniform(.55, 1, many + 1); deep[-1] = deep[0]
    def f(u): u %= 1; return (.5 + .5 * math.sin(np.interp(u, at, np.arange(many + 1)) * TAU)) * float(np.interp(u, at, deep))
    return f


def envelope(t, c, down, n=96, rows=12, far=.6, cap=1.5):
    """How far the outside is from an upright axis, all around and at every height below `c`: a cloth that starts there starts outside of everything."""
    a = np.arange(n) / n * TAU; R = np.array([[reach(t, (c[0], c[1] - down * j / rows, c[2]), (math.cos(q), 0, math.sin(q)), far, 0) for q in a] for j in range(rows + 1)])
    for j in range(rows + 1): m = np.median(R[j][R[j] > 0]) if (R[j] > 0).any() else .1; R[j] = np.clip(R[j], m * .55, m * cap)
    for j in range(1, rows + 1): R[j] = np.maximum(R[j], R[j - 1] * .97)
    k = np.array([1, 2, 3, 4, 3, 2, 1.]) / 16; R = np.array([np.maximum(np.convolve(np.r_[r[-3:], r, r[:3]], k, 'valid'), r * .97) for r in R]); R = np.concatenate([R, R[:, :1]], 1)
    def f(u, y):
        x, j = (u % 1) * n, min(rows - 1e-6, max(0, (c[1] - y) / down * rows)); i, q = int(x), int(j); p, z = x - i, j - q; return (R[q, i] * (1 - p) + R[q, i + 1] * p) * (1 - z) + (R[q + 1, i] * (1 - p) + R[q + 1, i + 1] * p) * z
    return f


def bodice(s, body, low, waist, arms, neck, grow=.08, loose=.02, sleeve=.03, frames=60, bend=6, keep_edge=True):
    """Cloth on the chest and the arms, cut out of the surface of the person. `arms`: how far down it goes on each arm (metres from the shoulder on), `neck`: how high.
    It is held at the neck, at the ends of the sleeves and at the belt, and hangs free below that."""
    bpy.context.scene.frame_set(1); P, F = points(body); W = s.near(P, s.p, s.w); no, r = s.no, s.rest; keep = (P[:, 1] > low) & (P[:, 1] < neck + .25 * np.maximum(0, np.abs(P[:, 0]) - .06) - .5 * np.maximum(0, P[:, 2] - .06)); on = np.zeros(len(P)); end = np.zeros(len(P), bool)
    for e in 'lr':
        sh, el, ha = r['upperarm_' + e], r['lowerarm_' + e], r['hand_' + e]; L = np.linalg.norm(el - sh); w = W[:, [i for b, i in no.items() if b.endswith('_' + e) and b.startswith(('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]].sum(1); arm = w > .5
        along = np.where(W[:, no['lowerarm_' + e]] + W[:, no['hand_' + e]] < .5, (P - sh) @ (el - sh) / L, L + (P - el) @ (ha - el) / np.linalg.norm(ha - el)); keep &= ~(arm & (along > arms[e])); on = np.maximum(on, w * np.clip(along / .1, 0, 1)); end |= arm & (along > arms[e] - .02)
    n = np.zeros(len(P) * 3); body.data.vertices.foreach_get('normal', n); n = n.reshape(-1, 3); n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], -1); n = relax(n, F, 6)
    hips = np.clip((waist - P[:, 1]) / .1, 0, 1) * (1 - on); belt = np.exp(-((P[:, 1] - waist) / .022) ** 2) * (on < .3); P2 = P + n * (mix(loose, sleeve, on) + .045 * hips - .012 * belt)[:, None]
    ids = np.flatnonzero(keep); new = -np.ones(len(P), int); new[ids] = np.arange(len(ids)); F = [tuple(int(new[i]) for i in f) for f in F if keep[list(f)].all()]
    pin = np.where((belt > .6) | (end & keep_edge) | (P[:, 1] > neck + .25 * np.maximum(0, np.abs(P[:, 0]) - .06) - .5 * np.maximum(0, P[:, 2] - .06) - .02) & (on < .5), 1., 0.)
    P3, F, W3 = tidy(P2[ids], F, np.c_[W[ids], pin[ids]]); return drape('bodice', P3, F, W3[:, -1], s, W3[:, :-1], frames=frames, grow=grow, stiff=20, bend=bend, quality=6)


def skirt(s, R, c, long, seed, many, wide=.07, deep=.07, hip=.02, bone='spine_01', frames=70, n=(200, 60), hem=lambda u: 1, **k):
    """A gown from the belt on, in pleats."""
    w = folds(seed, many)
    def f(u, v): a = u * TAU; y = c[1] - v * long * hem(u); r = R(u, y) + .012 + hip * math.sin(min(1, v * 4) * math.pi / 2) + wide * v + w(u) * mix(.014, deep, min(1, v * 2.2)); return (c[0] + math.cos(a) * r, y, c[2] + math.sin(a) * r)
    P, F, uv = grid(f, *n, True); W = np.zeros((len(P), len(s.bones))); W[:, s.no[bone]] = 1
    return drape('skirt', P, F, (uv[:, 1] < .012) * 1., s, W, frames=frames, quality=5, bend=3, **k)


def wrap(R, c, seed, many, long, top=lambda u: 0, shear=.25, wide=.03, deep=.06, frames=45, start=101, n=(200, 56), held=.012, bend=4, **k):
    """A second cloth over the hips, whose folds run askew. `long`, `top`: how it goes on, and how high it sits, all around."""
    w = folds(seed, many)
    def f(u, v): a = u * TAU; y = c[1] + top(u) - v * long(u); r = R(u, y) + .014 + wide * ease(0, .5, v) + w(u + shear * v) * mix(.012, deep, min(1, v * 1.8)); return (c[0] + math.cos(a) * r, y, c[2] + math.sin(a) * r)
    P, F, uv = grid(f, *n, True); return drape('wrap', P, F, (uv[:, 1] < held) * 1., frames=frames, start=start, quality=5, bend=bend, **k)


def veil(head, turn, back, seed, right=62, left=100, low=.06, frames=60, start=101, many=11, front=.085, n=(120, 120), wide=(.23, .33), crown=(.108, .128), gap=.02):
    """A cloth over the head that falls down the back. `head`: its middle; `back`: how far behind it the outside is at a height; `right`, `left`: how far round it reaches (degrees)."""
    w = folds(seed, many); cy, sy = math.cos(turn), math.sin(turn)
    def f(u, v):
        k = ease(0, .24, v); tau = k * math.pi / 2; q = math.radians(mix(-(mix(125, right, ease(.12, .36, v))), mix(125, left, ease(.12, .36, v)), u)); down = max(0, v - .2) / .8; d = mix(front, -.02, ease(0, .2, v)) - down * (head[1] - low)
        sh = ease(.0, .16, down); y0 = head[1] + d; rx = mix(crown[0], mix(*wide, down), sh) + w(u) * .05 * ease(.02, .3, down); rz = mix(crown[1], back(y0) + gap, sh) + w(u) * .05 * ease(.02, .3, down)
        x, e = math.sin(q) * rx, math.cos(q) * rz; y, z = e * math.cos(tau) + d * math.sin(tau), -e * math.sin(tau) + d * math.cos(tau); g = 1 - ease(.2, .5, v); a, b = x * cy + z * sy, z * cy - x * sy
        return (head[0] + mix(x, a, g), head[1] + y, head[2] + mix(z, b, g))
    P, F, uv = grid(f, *n); return drape('veil', P, F, ((uv[:, 1] < .10) & (np.abs(uv[:, 0] - .5) < .42)) * 1., frames=frames, start=start, quality=6, bend=4)


def over(a, b, seed, inner, outer, wide=1.7, frames=60, start=101, many=6, n=(70, 90), side=(1, 0, 0), lift=.062, slant=0, held=False):
    """A cloth that lies over an arm from a to b and hangs down on both sides of it."""
    w = folds(seed, many); a, b, side = np.array(a), np.array(b), np.array(side, float); r = lift; total = inner + outer + math.pi * r
    def f(u, v):
        m = u - .5; d = v * (total + slant * m) - inner
        if d < 0: x, y = -r, d
        elif d < math.pi * r: q = d / r; x, y = -r * math.cos(q), r * math.sin(q)
        else: x, y = r, -(d - math.pi * r)
        low = max(0, -y); return a + (b - a) * (.5 + m * mix(.95, wide, min(1, low * 3))) + side * (x + math.copysign(1, x) * w(u) * .06 * min(1, low * 5)) + np.array([0, y, 0])
    P, F, uv = grid(f, *n); top = np.abs(uv[:, 1] * total - inner - math.pi * r / 2) < .02; return drape('over', P, F, top * 1. if held else None, frames=frames, start=start, quality=6, bend=4)


def strip(path, width, seed, many=6, deep=.05, n=(90, 60), pins=(0, 1), frames=50, start=101, up=(0, 1, 0), bend=4, edge=.03, **k):
    """A cloth along a way of points. `width`: how wide it is there and which way (vector per point); pinned at the ends named by `pins`."""
    path, width = np.array(path, float), np.array(width, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; t /= t[-1]; w = folds(seed, many); at = lambda A, v: np.array([np.interp(v, t, A[:, i]) for i in range(3)])
    def f(u, v): p, q = at(path, v), at(width, v); d = at(path, min(1, v + .01)) - at(path, max(0, v - .01)); o = np.cross(q, d); o /= np.linalg.norm(o) + 1e-9; return p + q * (u - .5) + o * w(u) * deep * mix(.4, 1, math.sin(v * math.pi))
    P, F, uv = grid(f, *n); pin = np.zeros(len(P))
    if 0 in pins: pin[uv[:, 1] < edge] = 1
    if 1 in pins: pin[uv[:, 1] > 1 - edge] = 1
    return drape('strip', P, F, pin, frames=frames, start=start, quality=6, bend=bend, **k)
