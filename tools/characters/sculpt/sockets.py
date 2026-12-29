"""Step 15g: closes a cavity behind an eye. The sculpt of Pistorius is hollow behind the pupil of the right eye, three centimetres deep. The drawn eye hides the opening, a closed lid does
not: at every blink one looked into a dark pit. The shortest ring around the opening is found, everything behind it is taken out, and the ring is closed with the corners it has. Nothing
else in the file changes, and a second run finds nothing any more.

Usage: sockets.py <id,id,...|all> [folder with the figures] [folder for the results]   (public/assets/characters without them; step 16 afterwards)
       sockets.py check <id,id,...|all> [folder with the figures]
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import breadth_first_order, maximum_flow
from chin import ASSETS, Face
from glb import Glb, which

DEEP, FAR = 12, 45  # millimetres behind the middle of an eye from which on a place lies in a cavity, and around it from which on a place is certainly the outside


def pocket(f, eye):
    """the triangles behind the shortest ring that parts the depth from the outside, and the edges of that ring"""
    C, F, n = np.array(eye['center']), f.F, len(f.F); m = f.q[F].mean(1); d = m - C; deep = np.nonzero((np.abs(d[:, 0]) < eye['half']) & (np.abs(d[:, 1]) < 12) & (d[:, 2] < -DEEP) & (d[:, 2] > -60))[0]
    if not len(deep): return None
    far = np.nonzero((np.linalg.norm(d, axis=1) > FAR) & (d[:, 2] > -20) & (np.abs(m[:, 1]) < 150))[0]; e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); t = np.tile(np.arange(n), 3)
    u, i, c = np.unique(e, axis=0, return_inverse=True, return_counts=True); o = np.argsort(i.ravel(), kind='stable'); at = np.r_[0, np.cumsum(c)][:-1][c == 2]; u = u[c == 2]; a, b = t[o[at]], t[o[at + 1]]
    long = np.maximum(1, np.linalg.norm(f.q[u[:, 0]] - f.q[u[:, 1]], axis=1) * 1000).astype(np.int32); inf = lambda k: np.full(len(k), 10 ** 8, np.int32)
    G = coo_matrix((np.r_[long, long, inf(deep), inf(far)], (np.r_[a, b, np.full(len(deep), n), far], np.r_[b, a, deep, np.full(len(far), n + 1)])), shape=(n + 2,) * 2).tocsr()
    flow = maximum_flow(G, n, n + 1); G = G - flow.flow; G.data[G.data < 0] = 0; G.eliminate_zeros(); behind = np.zeros(n + 2, bool); behind[breadth_first_order(G, n, return_predecessors=False)] = True; behind = behind[:n]
    ring = u[behind[a] != behind[b]]; assert np.linalg.norm(f.q[ring] - C, axis=2).max() < eye['half'], 'the opening is not in the eye'; return behind, ring


def lid(f, T, behind, ring):
    """triangles that close the ring. Around it lie one or two islands of the picture; every side is closed with corners of its own island"""
    edge = {tuple(x) for x in ring.tolist()}; step = {}
    for t in np.nonzero(~behind & (np.isin(f.F, ring).sum(1) > 1))[0]:
        for i, j in ((0, 1), (1, 2), (2, 0)):
            if tuple(sorted((int(f.F[t, i]), int(f.F[t, j])))) in edge: step[int(T[t, j])] = int(T[t, i])  # the other way round than the neighbour goes
    chains = []
    for i in (k for k in step if k not in step.values()):
        c = [i]
        while c[-1] in step: c.append(step[c[-1]])
        chains.append(c)
    if not chains: c = [next(iter(step))]; [c.append(step[c[-1]]) for _ in range(len(step) - 1)]; chains = [c]
    assert len(chains) < 3 and sum(map(len, chains)) == len(ring) + (len(chains) if len(chains) > 1 else 0), 'the ring falls into too many pieces'
    out = np.array([(c[0], c[k], c[k + 1]) for c in chains for k in range(1, len(c) - 1)]); q = f.q[f.at[out]]; assert (np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])[:, 2] > 0).all(), 'a lid that looks inwards'; return out


def close(g, check=False):
    f = Face(g); found = []
    for side, eye in next(n['extras']['face'] for n in g.js['nodes'] if 'face' in n.get('extras', {}))['eyes'].items():
        p = pocket(f, eye)
        if p is None: continue
        behind, ring = p; body, face = (g.read(x['indices']).reshape(-1, 3) for x in f.parts); T = np.concatenate([body.astype(int), face.astype(int) + f.n[0]]); new = lid(f, T, behind, ring); assert new.min() >= f.n[0]
        found.append(f'{side}: {behind.sum()} triangles behind a ring of {len(ring)} edges, {eye["center"][2] - f.q[f.F[behind]][..., 2].min():.0f} mm deep, closed with {len(new)}'); keep = ~behind
        if check: continue
        for x, old, more in zip(f.parts, (body, face), (new[:0], new - f.n[0])): k = keep[:len(body)] if old is body else keep[len(body):]; g.put(x['indices'], np.concatenate([old[k], more.astype(old.dtype)]).reshape(-1, 1))
        f = Face(g)
    return found


if __name__ == '__main__':
    check = sys.argv[1] == 'check'; ids, *folders = sys.argv[1 + check:]; src = folders[0] if folders else ASSETS; out = folders[1] if len(folders) > 1 else src
    for who in which(ids, src):
        g = Glb(os.path.join(src, who + '.glb')); found = close(g, check)
        if found and not check: g.save(os.path.join(out, who + '.glb'))
        print(who, '; '.join(found) or 'nothing hollow behind the eyes')
