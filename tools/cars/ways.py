"""
Finds the ways of the boats and of the tram in the pieces of the city and prints them for src/world/city/ways.ts.

  python tools/cars/ways.py [picture folder]

Boats: the middle of the water between two places. Tram: a ring of streets, as far as possible from every kerb, lamp and trunk. tests/unit/rides.test.ts proves what comes out.
"""
import gzip, json, struct, sys
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

DIR = Path(__file__).parents[2] / 'public/assets/world'
TYPES = {'i8': 'i1', 'u8': 'u1', 'i16': '<i2', 'u16': '<u2', 'u32': '<u4'}
BOATS = {
    'spree': [(-2234, -455), (-2041, -349), (-1855, -75), (-1635, 112), (-1492, 156), (-1283, 90), (-1107, -53), (-932, -130), (-855, -173), (-709, -336), (-590, -418), (-508, -458), (-440, -462), (-200, -300), (-145, -136), (91, -36), (382, -136), (570, -285), (617, -331), (660, -350), (818, -364), (1182, -327), (1418, -200)],
    'insel': [(1487, -120), (1580, 40), (1607, 80), (1693, 233), (1720, 267), (1790, 365)],
    'fischer': [(1645, 835), (1800, 872), (1980, 790), (2130, 680), (2200, 630)],
    # further to the west and east its bridges are too low
    'landwehr': [(-1440, 1340), (-1151, 1452), (-976, 1419), (-745, 1430), (-509, 1551), (-428, 1650), (-317, 1799), (-196, 1925), (-108, 2133), (-60, 2175)],
}
RINGS = {'tram': [(1980, -243), (2084, -315), (2112, -338), (2102, -361), (2050, -390), (1933, -450), (1867, -463), (1800, -457), (1733, -433), (1707, -400), (1733, -340), (1753, -293), (1700, -263), (1650, -233), (1667, -187), (1747, -93), (1773, -73), (1813, -107)]}


def read(name):
    b = gzip.decompress((DIR / name).read_bytes()); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); s = 8 + ((n + 3) & ~3)
    def whole(t, o, c, *steps):
        a = np.frombuffer(b, TYPES[t], c, s + o).copy()
        # only the difference to the value so many places before is stored, see src/world/city/format.ts
        for k in steps[::-1]: a = np.cumsum(np.pad(a, (0, -c % k)).reshape(-1, k), axis=0, dtype=a.dtype).ravel()[:c]
        return a
    return h['info'], {k: whole(*v) for k, v in h['list'].items()}


PIECES = [read(f) for f in json.loads((DIR / 'manifest.json').read_text())['chunks'].values()]


def field(plane, x0, z0, x1, z1):
    """One layer of the ground, a sample every half metre: metres inside, at most 16."""
    out = np.full(((z1 - z0) * 2 + 1, (x1 - x0) * 2 + 1), -16.0)
    for i, a in PIECES:
        ox, oz = (i['cx'] * 250 - x0) * 2, (i['cz'] * 250 - z0) * 2; s = (a['surf'].reshape(4, 501, 501)[plane].astype(float) - 128) / 8
        r0, r1, c0, c1 = max(0, oz), min(out.shape[0], oz + 501), max(0, ox), min(out.shape[1], ox + 501)
        if r0 < r1 and c0 < c1: out[r0:r1, c0:c1] = s[r0 - oz:r1 - oz, c0 - ox:c1 - ox]
    return out


def posts(x0, z0, x1, z1):
    out = []
    # the lamps of a foot-bridge stand in the Spree; the game leaves them out, see lamps in src/world/city/City.ts
    dry = lambda i, a, u, v: i['water'] is None or a['surf'].reshape(4, 501, 501)[2][int((v - i['cz'] * 250) * 2), int((u - i['cx'] * 250) * 2)] < 136
    for i, a in PIECES:
        for name, wide in (('trees', 6), ('lamps', 6), ('props', 5)):
            p = a[name].reshape(-1, wide) / 100; x, z = p[:, 0] + i['cx'] * 250, p[:, 2] + i['cz'] * 250
            out += [(u, v) for u, v in zip(x, z) if x0 < u < x1 and z0 < v < z1 and (name != 'lamps' or dry(i, a, u, v))]
    return out


def way(cost, a, b):
    h, w = cost.shape; idx = np.arange(h * w).reshape(h, w); rows, cols, vals = [], [], []
    for dz, dx in ((0, 1), (1, 0), (1, 1), (1, -1), (1, 2), (2, 1), (1, -2), (2, -1)):
        p = (slice(0, h - dz), slice(max(0, -dx), w - max(0, dx))); q = (slice(dz, h), slice(max(0, dx), w - max(0, -dx)))
        rows.append(idx[p].ravel()); cols.append(idx[q].ravel()); vals.append(((cost[p] + cost[q]) / 2 * np.hypot(dx, dz)).ravel())
    g = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (h * w, h * w)).tocsr()
    to = dijkstra(g, False, idx[a], return_predecessors=True)[1]; k = idx[b]; out = [k]
    while k != idx[a]: k = to[k]; out.append(k)
    return [divmod(int(k), w) for k in out[::-1]]


def even(p, step, ring=False):
    p = np.asarray(p, float); p = np.vstack([p, p[:1]]) if ring else p; s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; n = max(2, round(s[-1] / step)); t = np.linspace(0, s[-1], n + 1)
    q = np.c_[np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])]; return q[:-1] if ring else q


def smooth(p, wide, ring=False):
    q = nd.gaussian_filter1d(p, wide, axis=0, mode='wrap' if ring else 'nearest')
    if not ring: q[0], q[-1] = p[0], p[-1]
    return q


def find(name, marks, ring):
    pad = 40; x0, z0 = [int(min(m[k] for m in marks)) - pad for k in (0, 1)]; x1, z1 = [int(max(m[k] for m in marks)) + pad for k in (0, 1)]
    inside = field(0 if ring else 2, x0, z0, x1, z1)
    for u, v in posts(x0, z0, x1, z1):
        j, i = int((v - z0) * 2), int((u - x0) * 2); r = 12 if ring else 28; zz, xx = np.mgrid[max(0, j - r):min(inside.shape[0], j + r), max(0, i - r):min(inside.shape[1], i + r)]
        s = (slice(zz[0, 0], zz[-1, 0] + 1), slice(xx[0, 0], xx[0, -1] + 1)); inside[s] = np.minimum(inside[s], np.hypot(xx / 2 + x0 - u, zz / 2 + z0 - v) - 0.6)
    f = inside if ring else inside[::2, ::2]; per = 2 if ring else 1; full = 3.2 if ring else 15.0
    # below a bridge there is no water in the picture of the ground: it costs more, so one goes straight through
    cost = 1 + 6 * np.clip(1 - f / full, 0, 1) ** 2 + np.where(f < (1.6 if ring else 0), 25 if ring else 9, 0)
    at = [(int((z - z0) * per), int((x - x0) * per)) for x, z in marks]; line = []
    for a, b in zip(at, at[1:] + at[:1] if ring else at[1:]): line += way(cost, a, b)[:-1]
    if not ring: line.append(at[-1])
    p = np.array([(x0 + i / per, z0 + j / per) for j, i in line])
    p = even(p, 2, ring)
    g = nd.gaussian_filter(np.maximum(f, -4), 1.5 * per); gz, gx = np.gradient(g)
    look = lambda q, a: nd.map_coordinates(a, [(q[:, 1] - z0) * per, (q[:, 0] - x0) * per], order=1, mode='nearest')
    # shorter and rounder, but pushed back to where there is room
    for _ in range(120 if ring else 60):
        p = smooth(p, 1.5 if ring else 6, ring); near = look(p, f); push = np.clip((2.4 if ring else 14) - near, 0, 1)[:, None] * (1 if ring else 0.6); on = (near > (-4 if ring else 1))[:, None]
        d = np.c_[look(p, gx), look(p, gz)]; d /= np.maximum(1e-3, np.hypot(d[:, 0], d[:, 1]))[:, None]; p = p + d * push * on; p = even(p, 2, ring)
    p = smooth(p, 1 if ring else 8, ring); out = even(p, 4 if ring else 12, ring); h = look(even(p, 1, ring), f)
    print(f'// {name}: {np.hypot(*np.diff(p, axis=0).T).sum():.0f} m, room {np.sort(h)[:5].round(1)}, {(h < 0).mean():.1%} beside it', file=sys.stderr)
    print(f"  {name}: [{', '.join(f'{v:.1f}'.rstrip('0').rstrip('.') for q in out for v in q)}],")
    if len(sys.argv) > 1:
        from PIL import Image, ImageDraw
        im = Image.fromarray(np.clip(128 + f * 8, 0, 255).astype('u1')).convert('RGB'); d = ImageDraw.Draw(im); q = [((x - x0) * per, (z - z0) * per) for x, z in out]; d.line(q + (q[:1] if ring else []), fill=(255, 60, 0), width=2); im.save(f'{sys.argv[1]}/weg-{name}.png')


for n, m in BOATS.items(): find(n, m, False)
for n, m in RINGS.items(): find(n, m, True)
