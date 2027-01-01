"""
What stands before the Chancellery for the coalition talks, all of it from Poly Haven, CC0: "Round Wooden Table 01" (Ulan Cabanilla), "Arm Chair 01" and "Chandelier 03" (Kirill Sannikov),
"Vintage Grandfather Clock 01" (Yann Kervran, James Ray Cock), and one volume of "Book Encyclopedia Set 01" (John Malcolm) as the treaty.

  python -I tools/deal/parts.py <site-packages with numpy, PIL> <folder with the five downloads, and in duenn/ what thin.py has written> <assets>

  deal.glb (table, chair, lamp, glass, lamp-far, glass-far, tips with one corner for each flame, clock with its hour and minute hand, book, and a thin one for the piles), and for table, chair, lamp, clock and book a picture with colour and metal, one (-n) with normal, rough and hollow, and both with -low
  `_LAMP`: of the chandelier, which of its six arms a corner belongs to (1 to 6, in sixths), and 1 for a candle; of the book, 1 in the third place for its pages
"""
import json, struct, sys
sys.path.append(sys.argv[1]); sys.path.insert(0, __file__.replace('\\', '/').rsplit('/', 2)[0] + '/vote')
from pathlib import Path
import numpy as np
from PIL import Image
from glb import write

FROM, TO = Path(sys.argv[2]), Path(sys.argv[3]); TO.mkdir(parents=True, exist_ok=True); out = []
def load(path):
    """Every part of a file: what its corners have, its triangles, the number of its material."""
    b = path.read_bytes()
    if path.suffix == '.glb': n = struct.unpack_from('<I', b, 12)[0]; g, data = json.loads(b[20:20 + n]), b[28 + n:]
    else: g = json.loads(b); data = (path.parent / g['buffers'][0]['uri']).read_bytes()
    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; w = dict(SCALAR=1, VEC2=2, VEC3=3)[a['type']]; kind = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
        return np.frombuffer(data, kind, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    for node in g['nodes']:
        if 'mesh' not in node: continue
        assert 'rotation' not in node and 'scale' not in node and 'matrix' not in node, node
        for p in g['meshes'][node['mesh']]['primitives']: at = p['attributes']; yield node['name'], p.get('material', 0), read(at['POSITION']).astype(float) + np.array(node.get('translation', (0, 0, 0))), read(at['NORMAL']).astype(float), read(at['TEXCOORD_0']).astype(float), read(p['indices']).reshape(-1, 3).astype(int)
def put(name, P, N, U, F, lamp=None):
    N = N / np.linalg.norm(N, axis=1, keepdims=True); out.append((name, dict(POSITION=P, NORMAL=N, TEXCOORD_0=U, _LAMP=np.zeros((len(P), 4)) if lamp is None else lamp), F)); print(name, len(P), len(F), 'from', P.min(0).round(3), 'to', P.max(0).round(3))
def paint(name, diff, nor, arm, dots=1024):
    # never quite see-through: some browsers forget the colour where the alpha is 0
    part = lambda a: (64 + a.astype(float) * 191 / 255).round().astype(np.uint8); colour = np.dstack([diff, part(255 - arm[:, :, 2])]); rest = np.dstack([nor[:, :, 0], nor[:, :, 1], arm[:, :, 1], part(arm[:, :, 0])])
    for file, a, q in ((name, colour, 74), (f'{name}-n', rest, 78)):
        for end, size in (('', dots), ('-low', dots // 2)): p = TO / f'{file}{end}.webp'; Image.fromarray(a, 'RGBA').resize((size, size), Image.LANCZOS).save(p, quality=q, alpha_quality=40, method=6, exact=True); print(p.name, p.stat().st_size)
pictures = lambda folder, name: [np.asarray(Image.open(FROM / folder / 'textures' / f'{name}_{k}_2k.jpg').convert('RGB')) for k in ('diff', 'nor_gl', 'arm')]

# the table is as high as a bar: lower, so that somebody can sit at it, and a little wider
for name, folder, art, size in (('table', 'round_wooden_table_01', 'round_wooden_table_01', (1.16, 0.76, 1.16)), ('chair', 'ArmChair_01', 'Armchair_01', (1, 1, 1))):
    P, N, U, F = [], [], [], []; n = 0
    for _, _, p, q, u, f in load(FROM / folder / f'{folder}.gltf'): P.append(p); N.append(q); U.append(u); F.append(f + n); n += len(p)
    P, N, U, F = (np.concatenate(a) for a in (P, N, U, F)); P = P * size; P[:, 1] -= P[:, 1].min(); put(name, P, N / size, U, F); paint(name, *pictures(folder, art))

# the chandelier: three candles to each of six arms
art = pictures('Chandelier_03', 'Chandelier_03'); paint('lamp', *art); near = list(load(FROM / 'Chandelier_03' / 'Chandelier_03.gltf')); glass = near[1][2]
turn = lambda p: np.arctan2(p[:, 2], p[:, 0]); around = np.sort(np.unique(turn(glass).round(2))); far = list(load(FROM / 'duenn' / 'lamp-far.glb')); foot = near[0][2][:, 1].min()
white = lambda u: (lambda c: ((c.max(1) - c.min(1) < 14) & (c.min(1) > 140)))(art[0][np.clip((u[:, 1] * 2047).astype(int), 0, 2047), np.clip((u[:, 0] * 2047).astype(int), 0, 2047)].astype(int))
# the six candles that stand higher are the middles of the arms
P, U = near[0][2], near[0][4]; high = P[white(U) & (P[:, 1] > -0.62)]; first = turn(high[:1])[0]; step = np.pi / 3; middles = np.angle(np.exp(1j * (turn(high) - first) * 6)).mean() / 6 + first; print('arms from', np.degrees(middles), 'candles above', len(high))
for end, parts in (('', near), ('-far', far)):
    for name, (_, _, P, N, U, F) in zip(('lamp', 'glass'), sorted(parts, key=lambda p: p[1])):
        r = np.hypot(P[:, 0], P[:, 2]); arm = np.round((turn(P) - middles) / step).astype(int) % 6; lamp = np.zeros((len(P), 4)); lamp[:, 0] = np.where(r > 0.13, (arm + 1) / 6, 0); lamp[:, 1] = white(U) & (r > 0.13) if name == 'lamp' else 0
        put(name + end, P - (0, foot, 0), N, U, F, lamp); print('  candles', sorted({int(round(a * 6)) for a in lamp[lamp[:, 1] > 0][:, 0]}), int(lamp[:, 1].sum()))

# where the flames are: the top of every candle
P, U = near[0][2], near[0][4]; left = P[white(U) & (np.hypot(P[:, 0], P[:, 2]) > 0.13)]; tips = []
while len(left): c = left[np.argmax(left[:, 1])]; tips.append(c); left = left[np.hypot(left[:, 0] - c[0], left[:, 2] - c[2]) > 0.03]
tips = np.array(tips); assert len(tips) == 18, len(tips); lamp = np.zeros((18, 4)); lamp[:, 0] = (np.round((turn(tips) - middles) / step).astype(int) % 6 + 1) / 6; assert all(np.bincount((lamp[:, 0] * 6).round().astype(int))[1:] == 3), lamp[:, 0]
put('tips', tips - (0, foot, 0), np.tile([0., 1, 0], (18, 1)), np.zeros((18, 2)), np.arange(18).reshape(6, 3), lamp)

# the clock without its pane, and its hands around their own axis
clock = {(name.rsplit('_', 1)[1], m): (P, N, U, F) for name, m, P, N, U, F in load(FROM / 'vintage_grandfather_clock_01' / 'vintage_grandfather_clock_01.gltf')}; paint('clock', *pictures('vintage_grandfather_clock_01', 'vintage_grandfather_clock_01'))
put('clock', *clock['Body', 0]); axis = np.array((0, 1.7319388, 0.1255319))
for name, part in (('hour', 'HourHand'), ('minute', 'MinuteHand')): P, N, U, F = clock[part, 0]; put(name, P - axis, N, U, F)

# one volume: its leather is cut out of the large picture, and what stood on its back is covered with leather
folder = FROM / 'book_encyclopedia_set_01'; (_, _, P, N, U, F), (_, _, P2, N2, U2, F2) = [p for p in load(folder / 'book_encyclopedia_set_01.gltf') if p[0].endswith('book13')]; art = [a.copy() for a in pictures('book_encyclopedia_set_01', 'book_encyclopedia_set_01_cover')]
_, w = np.unique(U.round(5), axis=0, return_inverse=True); w = w.ravel(); up = np.arange(w.max() + 1)
def root(x):
    while up[x] != x: up[x] = up[up[x]]; x = up[x]
    return x
for t in w[F]: r = root(t[0]); up[root(t[1])] = r; up[root(t[2])] = r
island = np.array([root(x) for x in w]); D = 2048; cuts = []
for i in np.unique(island): u = U[island == i] * D; a, b = np.floor(u.min(0)).astype(int) - 3, np.ceil(u.max(0)).astype(int) + 3; cuts.append((i, np.clip(a, 0, D), np.clip(b, 0, D)))
cuts.sort(key=lambda c: -(c[2] - c[1])[1]); S = 768; sheet = [np.zeros((S, S, 3), np.uint8) for _ in art]; x = y = row = 0; V = U.copy(); where = []; big = max(cuts, key=lambda c: np.prod(c[2] - c[1])); print('islands', len(cuts), 'largest', big[2] - big[1])
for i, a, b in cuts:
    wide, tall = b - a
    if x + wide > S: x, y, row = 0, y + row, 0
    assert y + tall <= S, 'the sheet is full'
    for s, t in zip(sheet, art):
        cut = t[a[1]:b[1], a[0]:b[0]]
        if t is art[0] and a[1] < D * 0.16 and a[0] > D * 0.57: m = t[big[1][1] + 20:big[2][1] - 20, big[1][0] + 20:big[2][0] - 20]; cut = np.tile(m, (tall // len(m) + 1, wide // m.shape[1] + 1, 1))[:tall, :wide]; print('back', wide, tall)
        s[y:y + tall, x:x + wide] = cut
    where.append((x, y)); V[island == i] = (U[island == i] * D - a + (x, y)) / S; x += wide; row = max(row, tall)

def bound(a, b, V): lamp = np.zeros((len(a[0]) + len(b[0]), 4)); lamp[len(a[0]):, 2] = 1; P = np.concatenate([a[0], b[0]]); return P - mid, np.concatenate([a[1], b[1]]), np.concatenate([V, b[2] * 0]), np.concatenate([a[3], b[3] + len(V)]), lamp
def packed(u):
    # the thinner one has the same picture: which cut a corner is in says where it has gone
    V = u.copy(); done = np.zeros(len(u), bool)
    for (i, a, b), (x, y) in zip(cuts, where): q = u * D; hit = ~done & (q >= a).all(1) & (q <= b).all(1); V[hit] = (q[hit] - a + (x, y)) / S; done |= hit
    assert done.all(); return V
box = np.concatenate([P, P2]); mid = (box.min(0) + box.max(0)) / 2; put('book', *bound((P, N, U, F), (P2, N2, U2, F2), V)); paint('book', *sheet, 512)
a, b = [p[2:] for p in sorted(load(FROM / 'duenn' / 'book-far.glb'), key=lambda p: p[1])]; put('thin', *bound(a, b, packed(a[2])))
write(TO / 'deal.glb', out, unit=10000); print('deal.glb', (TO / 'deal.glb').stat().st_size)
