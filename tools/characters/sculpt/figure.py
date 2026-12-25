"""Shared by the steps that bind the shoulders: the body of a finished figure with its skin."""
import numpy as np
from glb import Glb, bind


class Figure:
    def __init__(s, who, path):
        s.who, s.path = who, path; g = s.g = Glb(path); m = g.body(); a = m['attributes']; s.V = g.read(a['POSITION']).astype(float); s.N = g.read(a['NORMAL'])[:, :3] / 127.0
        s.uv = g.read(a['TEXCOORD_0']) / 65535.0; s.J = g.read(a['JOINTS_0']).astype(int); s.W = g.read(a['WEIGHTS_0']).astype(float); s.W /= s.W.sum(1, keepdims=True)
        s.F = g.read(m['indices']).reshape(-1, 3).astype(int); s.names = g.joints(); s.ix = {n: i for i, n in enumerate(s.names)}; s.B = bind(g)
        s.height = next(x['extras']['height'] for x in g.js['nodes'] + g.js['scenes'] if 'height' in x.get('extras', {}))
        # corners that share a place are one point: seams of the texture. `one` is the first corner of every point, `back` the point of every corner, `f` the triangles over points
        _, s.one, s.back = np.unique(np.round(s.V * 20000).astype(int), axis=0, return_index=True, return_inverse=True); s.back = s.back.ravel(); f = s.back[s.F]
        s.f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    def dense(s):
        """shares of all bones for every corner"""
        W = np.zeros((len(s.V), len(s.names))); np.add.at(W, (np.arange(len(s.V))[:, None], s.J), s.W); return W
    def chest(s):
        """how the chest is turned, and the middle between the shoulder joints"""
        return s.B['spine_03'][:3, :3], (s.B['upperarm_l'][:3, 3] + s.B['upperarm_r'][:3, 3]) / 2
