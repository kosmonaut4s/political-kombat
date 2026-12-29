"""Step 15e: closes fine cracks in the skin. Along the borders of the texture islands a corner is stored several times, once for every island. When only one of them has been bound
anew, the skin opens there as soon as something moves: at the collar one side went along with the collar bone and the other did not. All corners that lie on one spot get the same
shares, the mean of what they had. Nothing else in the file changes, and a second run finds nothing any more.

Usage: weld.py <id,id,...|all> [folder with the figures] [folder for the results]   (public/assets/characters without them)
       weld.py check <id,id,...|all> [folder with the figures]
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from glb import Glb, which

GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/characters')


def weld(g):
    """gives every spot one set of shares; how many corners that has changed"""
    parts = [p['attributes'] for m in g.js['meshes'] for p in m['primitives'][:1] if 'WEIGHTS_0' in p['attributes']]
    P = np.concatenate([g.read(a['POSITION'])[:, :3] for a in parts]); first = np.cumsum([0] + [len(g.read(a['POSITION'])) for a in parts]); W = np.zeros((len(P), len(g.joints())))
    for a, at in zip(parts, first): J, X = g.read(a['JOINTS_0']).astype(int), g.read(a['WEIGHTS_0']).astype(float); np.add.at(W, (at + np.arange(len(J))[:, None], J), X)
    spot = np.unique(np.round(P * 2e4).astype(int), axis=0, return_inverse=True)[1].ravel(); n = np.bincount(spot); mean = np.zeros((len(n), W.shape[1])); np.add.at(mean, spot, W); mean /= n[:, None]
    off = np.nonzero(np.bincount(spot, np.abs(W - mean[spot]).max(1) > 1e-6))[0]
    if not len(off): return 0
    top = np.argsort(-mean[off], 1)[:, :4]; w = np.take_along_axis(mean[off], top, 1); w *= 255 / w.sum(1, keepdims=True); x = np.floor(w)
    for r, k in zip(range(len(x)), (255 - x.sum(1)).astype(int)): x[r, np.argsort(x[r] - w[r])[:k]] += 1
    top[x == 0] = 0; row = np.full(len(n), -1); row[off] = np.arange(len(off)); mine = row[spot]
    for a, at, end in zip(parts, first, first[1:]):
        r = mine[at:end]; i = np.nonzero(r >= 0)[0]
        if len(i): J, X = g.read(a['JOINTS_0']).copy(), g.read(a['WEIGHTS_0']).copy(); J[i, :4] = top[r[i]]; X[i, :4] = x[r[i]]; g.put(a['JOINTS_0'], J); g.put(a['WEIGHTS_0'], X)
    return int((mine >= 0).sum())


if __name__ == '__main__':
    check = sys.argv[1] == 'check'; ids, *folders = sys.argv[1 + check:]; src = folders[0] if folders else GAME; out = folders[1] if len(folders) > 1 else src
    for who in which(ids, src):
        g = Glb(os.path.join(src, who + '.glb')); n = weld(g)
        if n and not check: g.save(os.path.join(out, who + '.glb'))
        print(who, n, 'corners', 'apart' if check else 'welded')
