"""Fewer triangles for a scan: edges are taken away where that changes the shape least (quadrics after Garland and Heckbert), many at once as long as they do not touch each other. numpy and scipy only."""
import numpy as np
from scipy.sparse import coo_matrix


def face_normals(P, F): return np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
def normals(P, F):
    n, N = face_normals(P, F), np.zeros_like(P)
    for k in range(3):
        for a in range(3): N[:, a] += np.bincount(F[:, k], n[:, a], len(P))
    return N / np.maximum(1e-20, np.linalg.norm(N, axis=1))[:, None]
def tidy(P, F):
    """Only the corners that are used, no triangle twice and none without an area."""
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; n = len(P); assert n < 2 ** 21
    a, b, c = np.sort(F, 1).T.astype(np.int64); _, one = np.unique((a << 42) | (b << 21) | c, return_index=True); F = F[np.sort(one)]
    there = np.zeros(n, bool); there[F.ravel()] = True; used = np.flatnonzero(there); to = np.zeros(n, np.int64); to[used] = np.arange(len(used)); return P[used], to[F], used


def thin(P, F, target, say=None):
    P, F, _ = tidy(P.astype(float), F)
    # the quadric of every corner: ten numbers of the planes around it, weighed by their area
    n = face_normals(P, F); area = np.linalg.norm(n, axis=1); n /= np.maximum(1e-20, area)[:, None]; d = -(n * P[F[:, 0]]).sum(1); p = np.c_[n, d]; i, j = np.triu_indices(4); q = p[:, i] * p[:, j] * area[:, None]
    Q = np.stack([sum(np.bincount(F[:, k], q[:, c], len(P)) for k in range(3)) for c in range(10)], 1)
    def cost(Q, v): x, y, z = v.T; return Q[:, 0] * x * x + 2 * Q[:, 1] * x * y + 2 * Q[:, 2] * x * z + 2 * Q[:, 3] * x + Q[:, 4] * y * y + 2 * Q[:, 5] * y * z + 2 * Q[:, 6] * y + Q[:, 7] * z * z + 2 * Q[:, 8] * z + Q[:, 9]
    # edges that may not go are left alone for some turns, or they would be the cheapest again and again
    turn, idle, shut = 0, 0, np.zeros((0, 2), np.int64)
    while len(F) > target:
        turn += 1; E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); E, times = np.unique(E[:, 0] * len(P) + E[:, 1], return_counts=True); E = np.stack([E // len(P), E % len(P)], 1)
        rim = np.zeros(len(P), bool); rim[E[times != 2].ravel()] = True; E = E[~(rim[E[:, 0]] | rim[E[:, 1]])]
        a, b = E.T; S = Q[a] + Q[b]; mid = (P[a] + P[b]) / 2; long = np.linalg.norm(P[a] - P[b], axis=1)
        def ideal(S, mid, long):
            """Where the new corner changes the shape least; on flat ground that is anywhere, and the middle does."""
            M = np.stack([S[:, [0, 1, 2]], S[:, [1, 4, 5]], S[:, [2, 5, 7]]], 1); t = S[:, 0] + S[:, 4] + S[:, 7]; best = np.linalg.solve(M + np.eye(3) * (1e-3 * t)[:, None, None], (-S[:, [3, 6, 8]] + mid * (1e-3 * t)[:, None])[:, :, None])[:, :, 0]; off = np.linalg.norm(best - mid, axis=1) > long * 1.5; best[off] = mid[off]; return best
        # while there are millions the middle is good enough to tell which edges come first
        rough = len(F) > 500000; best = mid if rough else ideal(S, mid, long); c = np.maximum(0, cost(S, best)) + 1e-9 * long ** 2 * (S[:, 0] + S[:, 4] + S[:, 7])
        if turn % 8 == 0: shut = shut[:0]
        if len(shut): key = a * len(P) + b; no = shut.min(1) * len(P) + shut.max(1); at = np.minimum(np.searchsorted(key, no), len(key) - 1); c[at[key[at] == no]] = np.inf
        # only edges that are the cheapest among all that come near them
        c = c * (1 + 1e-9 * np.arange(len(c)) / len(c)); near = np.full(len(P), np.inf); np.minimum.at(near, a, c); np.minimum.at(near, b, c); wide = near.copy(); np.minimum.at(wide, a, near[b]); np.minimum.at(wide, b, near[a]); pick = (c <= wide[a]) & (c <= wide[b]) & np.isfinite(c)
        # never more than what is still too much, and the cheapest first
        pick = np.flatnonzero(pick); pick = pick[np.argsort(c[pick])][:max(1, min((len(F) - target + 1) // 2, int(len(pick) * .8) + 1))]
        asked = pick
        # two corners may only share the two neighbours of their own edge
        A = coo_matrix((np.ones(len(E) * 2), (np.r_[a, b], np.r_[b, a])), (len(P), len(P))).tocsr(); share = np.asarray(A[a[pick]].multiply(A[b[pick]]).sum(1)).ravel(); pick = pick[share == 2]
        if rough: best = mid.copy(); best[pick] = ideal(S[pick], mid[pick], long[pick])
        # no triangle may turn over
        for _ in range(3):
            to, new = np.arange(len(P)), P.copy(); to[b[pick]] = a[pick]; new[a[pick]] = new[b[pick]] = best[pick]; G = to[F]; stays = (G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2])
            before, after = face_normals(P, F), face_normals(new, F); bad = stays & ((before * after).sum(1) < .25 * np.linalg.norm(before, axis=1) * np.linalg.norm(after, axis=1)); hurt = np.zeros(len(P), bool); hurt[F[bad].ravel()] = True; keep = ~(hurt[a[pick]] | hurt[b[pick]])
            if keep.all(): break
            pick = pick[keep]
        kept = np.ones(len(E), bool); kept[asked] = False; kept[pick] = True; shut = np.r_[shut, E[~kept]]
        if not len(pick): idle += 1
        else: idle = 0
        if idle > 9: break
        to, new = np.arange(len(P)), P.copy(); to[b[pick]] = a[pick]; new[a[pick]] = best[pick]; Q[a[pick]] += Q[b[pick]]; P, F, used = tidy(new, to[F]); Q = Q[used]; back = np.full(len(to), -1); back[used] = np.arange(len(used)); shut = back[to[shut]]; shut = shut[(shut >= 0).all(1) & (shut[:, 0] != shut[:, 1])]
        if say and turn % 10 == 0: say(f'{turn}: {len(F)} triangles')
    return P, F


if __name__ == '__main__':
    # a ball keeps its size and stays closed
    from math import pi
    u, v = np.meshgrid(np.arange(96), np.arange(1, 48), indexing='ij'); P = np.stack([np.sin(v / 48 * pi) * np.cos(u / 48 * pi), np.cos(v / 48 * pi), np.sin(v / 48 * pi) * np.sin(u / 48 * pi)], -1).reshape(-1, 3); P = np.r_[P, [[0, 1, 0], [0, -1, 0]]]; at = lambda i, j: (i % 96) * 47 + j
    F = [f for i in range(96) for j in range(46) for f in ((at(i, j), at(i + 1, j), at(i, j + 1)), (at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)))] + [(len(P) - 2, at(i + 1, 0), at(i, 0)) for i in range(96)] + [(len(P) - 1, at(i, 46), at(i + 1, 46)) for i in range(96)]
    p, f = thin(P, np.array(F), 800); e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); _, n = np.unique(e, axis=0, return_counts=True); r = np.linalg.norm(p, axis=1); assert len(f) <= 800 and (n == 2).all() and r.min() > .97 and r.max() < 1.03, (len(f), r.min(), r.max()); print('ok', len(f), r.min(), r.max())
