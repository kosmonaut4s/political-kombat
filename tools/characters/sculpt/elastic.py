"""Shared by the steps that bind the shoulders: how cloth over a joint would really go along. Elastic deformation of a surface, as rigid as possible and with
neighbouring turns kept alike (Levi and Gotsman 2015)."""
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu


def polar(S):
    """nearest rotation R with R @ rest = now, for S = sum of rest x now"""
    U, _, Vt = np.linalg.svd(S); d = np.sign(np.linalg.det(np.einsum('nij,njk->nik', U, Vt))); U = U.copy(); U[:, :, 2] *= d[:, None]; return np.einsum('nji,nkj->nik', Vt, U)


class Elastic:
    def __init__(s, P, F, hold, stiff=0.05):
        """P points at rest, F triangles, `hold` how strongly every point is held at its goal (inf: fixed)"""
        s.P, s.F = P, F; n = s.n = len(P); I = np.concatenate([F[:, [0, 1, 2]], F[:, [1, 2, 0]], F[:, [2, 0, 1]]])  # edge i-j, opposite k
        u, w = P[I[:, 0]] - P[I[:, 2]], P[I[:, 1]] - P[I[:, 2]]; cr = np.linalg.norm(np.cross(u, w), axis=1); c = np.clip((u * w).sum(1) / np.maximum(cr, 1e-12) / 2, 0.03, 6)
        s.i, s.j, s.k, s.c = I[:, 0], I[:, 1], I[:, 2], c
        s.e = P[s.i] - P[s.j]; W = coo_matrix((np.r_[c, c], (np.r_[s.i, s.j], np.r_[s.j, s.i])), shape=(n, n)).tocsr(); s.W = W; s.D = np.asarray(W.sum(1)).ravel()
        s.area = np.bincount(F.ravel(), np.repeat(np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) / 6, 3), n)
        s.fix = np.isinf(hold); s.free = np.nonzero(~s.fix)[0]; s.h = np.where(s.fix, 0, hold * s.D); L = (diags(s.D + s.h) - W).tocsr(); s.Lff = splu(L[s.free][:, s.free].tocsc())
        s.Lfc = L[s.free][:, np.nonzero(s.fix)[0]]; s.ci = np.nonzero(s.fix)[0]
        s.a = stiff * s.area.sum()
        # sums over the edges around every point, and over the two ends of every edge
        m = len(I); o = np.ones(m); q = np.arange(m); s.around = coo_matrix((np.r_[o, o, o], (np.r_[s.i, s.j, s.k], np.r_[q, q, q])), shape=(n, m)).tocsr()
        s.ends = coo_matrix((np.r_[o, -o], (np.r_[s.i, s.j], np.r_[q, q])), shape=(n, m)).tocsr()
    def solve(s, goal, R, n=40, start=None):
        """goal places, first guess of the rotations; returns places, rotations, number of rounds and the last step"""
        Q = (goal if start is None else start).copy(); R = R.copy()
        for it in range(n):
            # every point looks at all edges of the triangles around it
            C = (s.around @ ((s.e * s.c[:, None])[:, :, None] * (Q[s.i] - Q[s.j])[:, None, :]).reshape(-1, 9)).reshape(s.n, 3, 3)
            if s.a > 0:
                Rt = R.transpose(0, 2, 1).reshape(s.n, 9); C += s.a * (s.W @ Rt).reshape(s.n, 3, 3)
            R = polar(C)
            m = (R[s.i] + R[s.j] + R[s.k]) / 3; b = s.ends @ (np.einsum('nij,nj->ni', m, s.e) * s.c[:, None]) + s.h[:, None] * goal; rhs = b[s.free] - s.Lfc @ goal[s.ci]; q = s.Lff.solve(rhs); d = np.abs(q - Q[s.free]).max(); Q[s.free] = q; Q[s.ci] = goal[s.ci]
            if d < 2e-5: break
        return Q, R, it + 1, d
