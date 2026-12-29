"""Repairs what the MakeHuman parts of the story figure lack as moving clothes. build.py calls it at the end; README.md says what every step does.

Usage: python repair.py <folder with unrepaired *.glb or *.glb.b64> <folder for the result, as *.glb.b64>
"""
from pathlib import Path
import base64
import json
import struct
import sys

import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

TYPE = {5120: 'i1', 5121: 'u1', 5123: '<u2', 5126: '<f4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
SUITS = 3


# ---------------------------------------------------------------- the file
class Model:
    """A GLB whose meshes can be taken out, changed and put back. Everything nobody has touched keeps its bytes."""
    def __init__(self, raw):
        size, = struct.unpack_from('<I', raw, 12)
        self.doc, self.bin = json.loads(raw[20:20 + size]), raw[28 + size:]
        self.names = [self.doc['nodes'][j]['name'] for j in self.doc['skins'][0]['joints']]
        self.joints = -self.read(self.doc['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4)[:, 3, :3].astype(float)

    def read(self, i):
        a = self.doc['accessors'][i]; v = self.doc['bufferViews'][a['bufferView']]
        t, n = np.dtype(TYPE[a['componentType']]), WIDE[a['type']]
        step = v.get('byteStride') or t.itemsize * n
        flat = np.frombuffer(self.bin, t, (step * (a['count'] - 1)) // t.itemsize + n, v.get('byteOffset', 0) + a.get('byteOffset', 0))
        return np.lib.stride_tricks.as_strided(flat, (a['count'], n), (step, t.itemsize)).copy()

    def node(self, name): return next(n for n in self.doc['nodes'] if n['name'] == name)
    def primitive(self, name): return self.doc['meshes'][self.node(name)['mesh']]['primitives'][0]
    def joint(self, name): return self.joints[self.names.index(name)]

    def take(self, name):
        p = self.primitive(name); a = p['attributes']; n = self.read(a['NORMAL']).astype(float)
        w = np.zeros((len(n), len(self.names)))
        np.add.at(w, (np.arange(len(n))[:, None], self.read(a['JOINTS_0']).astype(int)), self.read(a['WEIGHTS_0']) / 255)
        return Cloth(self.read(a['POSITION']).astype(float), n / np.linalg.norm(n, axis=1, keepdims=True), self.read(a['TEXCOORD_0']).astype(float), w, self.read(p['indices']).reshape(-1, 3).astype(int))

    def put(self, name, c):
        """Writes a mesh with new accessors; `save` drops the old ones."""
        p = self.primitive(name); i = np.argsort(-c.w, axis=1, kind='stable')[:, :4]
        w = np.take_along_axis(c.w, i, 1); w = np.round(w / w.sum(1, keepdims=True) * 255).astype(int); w[:, 0] += 255 - w.sum(1); i[w == 0] = 0
        used = np.unique(c.tri); new = np.full(len(c.p), -1); new[used] = np.arange(len(used))
        n = np.pad(np.round(c.n[used] * 127).astype('i1'), ((0, 0), (0, 1)))
        p['attributes'] = {'POSITION': self.add(c.p[used].astype('<f4'), 'VEC3', 5126, span=True), 'NORMAL': self.add(n, 'VEC3', 5120, True),
                           'TEXCOORD_0': self.add(c.uv[used].astype('<f4'), 'VEC2', 5126), 'JOINTS_0': self.add(i[used].astype('u1'), 'VEC4', 5121), 'WEIGHTS_0': self.add(w[used].astype('u1'), 'VEC4', 5121, True)}
        p['indices'] = self.add(new[c.tri].astype('<u2').reshape(-1), 'SCALAR', 5123, target=34963)

    def add(self, a, kind, comp, norm=False, target=34962, span=False):
        self.bin += b'\0' * (-len(self.bin) % 4)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': a.nbytes, 'target': target}
        if kind == 'VEC3' and comp == 5120: v['byteStride'] = 4
        self.bin += a.tobytes(); self.doc['bufferViews'].append(v)
        d = {'bufferView': len(self.doc['bufferViews']) - 1, 'componentType': comp, 'count': len(a), 'type': kind}
        if norm: d['normalized'] = True
        if span: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        self.doc['accessors'].append(d); return len(self.doc['accessors']) - 1

    def save(self):
        doc = self.doc; acc, views, out = [], [], bytearray(); seen_a, seen_v = {}, {}
        def view(i):
            if i not in seen_v:
                v = dict(doc['bufferViews'][i]); out.extend(b'\0' * (-len(out) % 4)); at = v.get('byteOffset', 0)
                v['byteOffset'] = len(out); out.extend(self.bin[at:at + v['byteLength']]); seen_v[i] = len(views); views.append(v)
            return seen_v[i]
        def accessor(i):
            if i not in seen_a:
                a = dict(doc['accessors'][i])
                if 'bufferView' in a: a['bufferView'] = view(a['bufferView'])
                if 'sparse' in a: a['sparse'] = {'count': a['sparse']['count'], **{k: {**a['sparse'][k], 'bufferView': view(a['sparse'][k]['bufferView'])} for k in ('indices', 'values')}}
                seen_a[i] = len(acc); acc.append(a)
            return seen_a[i]
        for m in doc['meshes']:
            for p in m['primitives']:
                p['attributes'] = {k: accessor(i) for k, i in p['attributes'].items()}; p['indices'] = accessor(p['indices'])
                if 'targets' in p: p['targets'] = [{k: accessor(i) for k, i in t.items()} for t in p['targets']]
        for s in doc['skins']: s['inverseBindMatrices'] = accessor(s['inverseBindMatrices'])
        out.extend(b'\0' * (-len(out) % 4)); doc.update(accessors=acc, bufferViews=views, buffers=[{'byteLength': len(out)}])
        meta = json.dumps(doc, separators=(',', ':'), allow_nan=False).encode(); meta += b' ' * (-len(meta) % 4)
        return struct.pack('<5I', 0x46546C67, 2, 28 + len(meta) + len(out), len(meta), 0x4E4F534A) + meta + struct.pack('<2I', len(out), 0x004E4942) + bytes(out)


# ---------------------------------------------------------------- the mesh
class Cloth:
    """Corners as they are drawn, plus `at`: which of them lie at the same place (seams of the picture). What moves, moves all of them."""
    def __init__(self, p, n, uv, w, tri):
        self.p, self.n, self.uv, self.w, self.tri = p, n, uv, w, tri
        _, self.first, self.at = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
        self.at = self.at.ravel(); self.t = self.at[tri]; self.count = len(self.first)
        e = np.concatenate([self.t[:, [0, 1]], self.t[:, [1, 2]], self.t[:, [2, 0]]])
        u, times = np.unique(np.sort(e, 1), axis=0, return_counts=True)
        self.rim = np.zeros(self.count, bool); self.rim[u[times == 1]] = True
        a = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(self.count,) * 2).tocsr(); a.data[:] = 1
        self.near = diags(1 / np.maximum(np.asarray(a.sum(1)).ravel(), 1)) @ a
        _, self.part = connected_components(a, directed=False)

    @property
    def place(self): return self.p[self.first]
    @property
    def bound(self): return self.w[self.first]
    @property
    def out(self): return self.n[self.first]

    def move(self, p, where):
        """New places; the normals are taken from the new shape there."""
        self.p = np.where(where[self.at][:, None], p[self.at], self.p); self.shade(where)
    def shade(self, where):
        n = normals(self.place, self.t); self.n = np.where(where[self.at][:, None], n[self.at], self.n)
    def bind(self, w): self.w = w[self.at]


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def normals(p, t):
    n = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def nearest(q, p, t, n, tries=24):
    """The closest point of a surface for every q: signed distance (positive outside), triangle and its three shares."""
    _, around = cKDTree(p[t].mean(1)).query(q, k=min(tries, len(t)))
    far, tri, share, spot = np.full(len(q), np.inf), np.zeros(len(q), int), np.zeros((len(q), 3)), np.zeros_like(q)
    for k in range(around.shape[1]):
        c = t[around[:, k]]; a, ab, ac = p[c[:, 0]], p[c[:, 1]] - p[c[:, 0]], p[c[:, 2]] - p[c[:, 0]]
        # inside of the triangle, or on one of its three edges
        d = q - a; aa, bb, cc = (ab * ab).sum(1), (ac * ac).sum(1), (ab * ac).sum(1); x, y = (ab * d).sum(1), (ac * d).sum(1); det = np.maximum(aa * bb - cc * cc, 1e-20)
        v, w = (bb * x - cc * y) / det, (aa * y - cc * x) / det; inner = (v >= 0) & (w >= 0) & (v + w <= 1)
        cand = [np.where(inner[:, None], np.c_[1 - v - w, v, w], np.nan)]
        for i, j in ((0, 1), (0, 2), (1, 2)):
            e = p[c[:, j]] - p[c[:, i]]; s = np.clip(((q - p[c[:, i]]) * e).sum(1) / np.maximum((e * e).sum(1), 1e-20), 0, 1); b = np.zeros((len(q), 3)); b[:, i] = 1 - s; b[:, j] = s; cand.append(b)
        for b in cand:
            m = np.einsum('ij,ijk->ik', b, p[c]); r = np.linalg.norm(q - m, axis=1); better = r < far - 1e-12
            far[better], tri[better], share[better], spot[better] = r[better], around[better, k], b[better], m[better]
    side = ((q - spot) * np.einsum('ij,ijk->ik', share, n[t[tri]])).sum(1)
    return np.where(side < 0, -far, far), tri, share


def covered(q, way, p, t, reach=.05):
    """Whether something of a surface lies within `reach` straight ahead of every q."""
    a, ab, ac = p[t[:, 0]], p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]; out = np.zeros(len(q), bool)
    for i, (o, d) in enumerate(zip(q, way)):
        h = np.cross(d, ac); det = (ab * h).sum(1); det = np.where(np.abs(det) < 1e-12, np.nan, det); s = o - a
        with np.errstate(invalid='ignore'):
            u = (s * h).sum(1) / det; k = np.cross(s, ab); v = (k @ d) / det; far = (ac * k).sum(1) / det
            out[i] = ((u >= -1e-3) & (v >= -1e-3) & (u + v <= 1.001) & (far > -.004) & (far < reach)).any()
    return out


# ---------------------------------------------------------------- clothes
def trousers(c):
    """The part of an outfit that reaches down to the feet."""
    return c.part == c.part[c.place[:, 1].argmin()]


def pit(m, side):
    """The middle of the cloth below a shoulder in the pose the model was bound in."""
    top, elbow = m.joint(f'upperarm_{side}'), m.joint(f'lowerarm_{side}'); along = (elbow - top) / np.linalg.norm(elbow - top)
    down = np.array([0., -1, 0]) + along * along[1]
    return top + along * .05 + down / np.linalg.norm(down) * .085


def armpits(m, c):
    """The sleeves were bound for arms held out. Below a hanging arm the few rows of corners between sleeve and body, which change from one
    bone to the other within two centimetres, folded into a pocket with hard edges that looked like a hole. Spread the change and the bend."""
    p, w, low = c.place, c.bound, trousers(c); zone = np.zeros(c.count)
    for s in 'lr': zone = np.maximum(zone, 1 - smooth(.07, .16, np.linalg.norm(p - pit(m, s), axis=1)))
    # hems of sleeves stay where they are
    zone *= smooth(.02, .06, cKDTree(p[c.rim]).query(p)[0]); zone[low] = 0; z = zone[:, None]
    for _ in range(40): w = w + .6 * z * (c.near @ w - w)
    for i in range(12): p = p + (.5 if i % 2 == 0 else -.52) * z * (c.near @ p - p)
    for _ in range(4): p = p + .5 * z ** 2 * (c.near @ p - p)
    c.bind(w); c.move(p, zone > 0)


def hem(m, c):
    """The trousers lay half a centimetre under the jacket. A step or a swing of its hem was enough for them to come through. What nobody
    sees of them moves inwards: most of it far under the jacket, a centimetre at its end, nothing a hand below."""
    p, low = c.place, trousers(c); jacket = c.t[~low[c.t[:, 0]]]; waist = m.joint('pelvis')[1] + .07
    leg = np.flatnonzero(low); far, _, _ = nearest(p[leg], p, jacket, c.out); edge = p[~low & c.rim]; edge = edge[edge[:, 1] < waist]
    end = edge[cKDTree(edge[:, [0, 2]]).query(p[leg][:, [0, 2]])[1], 1]
    want = np.interp(p[leg, 1] - end, [-.10, 0, .04, .10], [0, .014, .03, .036])
    gone = np.zeros(c.count); gone[leg] = np.where(np.abs(far) < .06, np.clip(want - np.maximum(-far, 0), 0, .034), 0)
    for _ in range(10): gone = np.where(low, .5 * gone + .5 * (c.near @ gone), 0)
    c.move(p - c.out * gone[:, None], gone > 1e-5)


def vent(c):
    """The slit in the back of the jacket gapes by three centimetres and by more with every step, black trousers in a coloured jacket. A strip between its
    two edges closes it, as the lower flap of a real one does."""
    p, low = c.place, trousers(c); e = np.concatenate([c.t[:, [0, 1]], c.t[:, [1, 2]], c.t[:, [2, 0]]])
    _, i, times = np.unique(np.sort(e, 1), axis=0, return_index=True, return_counts=True); after = {a: b for a, b in e[i[times == 1]] if not low[a]}; before = {b: a for a, b in after.items()}
    behind = [a for a in after if p[a, 2] < 0 and abs(p[a, 0]) < .03]; top = max(behind, key=lambda a: p[a, 1] if p[a, 1] < p[low, 1].max() + .05 else -1)
    def edge(way):
        """down from the upper end until the hem goes to the side"""
        out = [top]
        while abs(p[way[out[-1]], 0] - p[out[-1], 0]) < max(.006, abs(p[way[out[-1]], 1] - p[out[-1], 1])): out.append(way[out[-1]])
        return out
    a, b = edge(before), edge(after); n = len(c.p); own = np.array(a + b); at = c.first[own]
    # its own corners on a plain piece of the picture beside the slit; at the edges they lie where those of the jacket are
    uv = c.uv[at].copy(); uv[:, 0] = np.where(np.arange(len(own)) < len(a), .150, .158); tri = []; i = j = 0
    while i < len(a) - 1 or j < len(b) - 1:
        left = j == len(b) - 1 or (i < len(a) - 1 and p[a[i + 1], 1] >= p[b[j + 1], 1])
        tri.append((i, i + 1, len(a) + j) if left else (i, len(a) + j + 1, len(a) + j)); i, j = (i + 1, j) if left else (i, j + 1)
    tri = np.array(tri); q = p[own]; f = np.cross(q[tri[:, 1]] - q[tri[:, 0]], q[tri[:, 2]] - q[tri[:, 0]])
    if f[:, 2].sum() > 0: tri = tri[:, ::-1]
    return Cloth(np.r_[c.p, q], np.r_[c.n, c.n[at]], np.r_[c.uv, uv], np.r_[c.w, c.w[at]], np.r_[c.tri, tri + n])


def collar(m, s, c):
    """At the lower end of an open collar the skin stopped where one still looks at it. Its last corners there go two centimetres further, below the cloth."""
    e = np.sort(np.concatenate([s.t[:, [0, 1]], s.t[:, [1, 2]], s.t[:, [2, 0]]]), 1); u, times = np.unique(e, axis=0, return_counts=True); u = u[times == 1]
    q, neck = s.place.copy(), m.joint('neck_01'); mid = q[u].mean(1); way = s.out[u].sum(1); way /= np.linalg.norm(way, axis=1, keepdims=True)
    head = cKDTree(m.take('m_skin').p).query(q)[0] < 1e-3
    bare = (np.linalg.norm(mid - neck, axis=1) < .2) & ~head[u].all(1) & ~covered(mid, way, c.place, c.t)
    for i in np.unique(u[bare]):
        down = np.array([0., -1, 0]); down -= s.out[i] * (down @ s.out[i]); q[i] += down / np.linalg.norm(down) * .022
    return q


def sleeves(m):
    """Skin under a sleeve: what lies more than two centimetres inside of it is never seen and goes. The rest follows the cloth above it and
    lies three millimetres below, or the arm would come through where `armpits` has bound the sleeve anew."""
    for k in range(SUITS):
        s, c = m.take(f'm_skin_{k}'), m.take(f'm_suit_{k}'); q = s.place
        far, tri, share = nearest(q, c.place, c.t, c.out); deep = cKDTree(c.place[c.rim]).query(q)[0]; under = (far < .002) & (deep > .022)
        # in an open collar and at the ankles cloth lies beside the skin, but not above it: that skin is seen
        arm = s.bound[:, [i for i, name in enumerate(m.names) if name.startswith(('upperarm', 'lowerarm'))]].sum(1) > .5; under[under] &= arm[under] | covered(q[under], s.out[under], c.place, c.t)
        keep = ~under[s.t].all(1)
        if not keep.any(): continue  # the suit covers all of it already
        zone = 1 - smooth(.13, .19, np.min([np.linalg.norm(q - pit(m, i), axis=1) for i in 'lr'], 0)); z = (zone * (1 - smooth(.012, .035, np.abs(far))))[:, None]
        s.bind((1 - z) * s.bound + z * np.einsum('ij,ijk->ik', share, c.bound[c.t[tri]]))
        q = collar(m, s, c); push = z[:, 0] * smooth(.012, .03, deep) * np.clip(far + .003, 0, .012); s.move(q - s.out * push[:, None], (push > 1e-5) | (q != s.place).any(1)); s.tri = s.tri[keep]; m.put(f'm_skin_{k}', s)


def repair(raw):
    m = Model(raw); note = m.doc['asset'].setdefault('extras', {})
    if note.get('repaired'): raise SystemExit('This model is repaired already. Every step moves corners: start from the output of build.py without it (STORY_RAW=1).')
    note['repaired'] = True
    for k in range(SUITS):
        c = m.take(f'm_suit_{k}'); c = vent(c) if k == 0 else c; armpits(m, c); hem(m, c); m.put(f'm_suit_{k}', c)
    sleeves(m)
    return m.save()


if __name__ == '__main__':
    src, dst = Path(sys.argv[1]), Path(sys.argv[2]); dst.mkdir(parents=True, exist_ok=True)
    for f in sorted(src.glob('*.glb*')):
        out = repair(base64.b64decode(f.read_text()) if f.suffix == '.b64' else f.read_bytes()); (dst / f'{f.name.split(".")[0]}.glb.b64').write_text(base64.b64encode(out).decode())
        print(f'{f.name}: {len(out) / 1e6:.2f} MB')
