"""Step 15: binds the shoulders of the finished figures anew. The arms are relaxed first (relax.py) and sleeve and jacket are parted (armpit.py). Then an elastic cloth shows
how the shoulder would go along with an arm in a dozen directions, and the shares of trunk, collar bone, half-way bone and arm that come closest to that are the
new weights. The figure is stored with its arms down: pose, places of the joints and corners change, everything else in the file stays.

Usage: binding.py <id,id,...|all> [folder with the figures] [folder for the results]   (SCULPT_WORK/sleeves and SCULPT_WORK/bound without them)
"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix, diags, identity, kron
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.sparse.linalg import splu
from armpit import TOP, distance, tailored
from elastic import Elastic, polar
from figure import Figure
from girdle import I3, POSES, new_bones, pose, simplex
from glb import which
from lib import WORK, Ray, normalize, vertex_normals
from relax import smooth

ARM = ('shoulder_h', 'upperarm_t', 'upperarm', 'elbow_h', 'lowerarm', 'lowerarm_t'); TRUNK = ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head')
BELOW = ('hip_h', 'thigh', 'thigh_t', 'knee_h', 'calf', 'foot', 'ball')  # coat tails hang on these: they keep them
# how far around the joint the skin is bound anew; how smooth the weights are; step and rounds of the search for shares that are not negative; how strongly the elastic cloth is
# held on the trunk and on the arm; price for shares of bones that are not neighbours in the chain from trunk to arm
REACH, SMOOTH, RHO, ADMM, HOLD, GRIP, CHAIN = 0.19, 1e-9, 6e-4, 60, 0.02, 0.12, 8e-4
# Shoulder pads that the sculpt carries further out than those of the other side (wagenknecht 26 mm, lauterbach 9 mm) although the joints sit evenly: as soon as the upper arm goes
# in across the chest, such a cap stands out above it like a puffed sleeve. How far it is drawn in, in metres for a height of 1.75 m
PAD = {('wagenknecht', 'l'): 0.013, ('lauterbach', 'l'): 0.006}
class Fit: pass


def along(f, m, A, s, W0):
    """share of the arm, and the place along it: 0 shoulder, 1 elbow, 2 wrist"""
    q = A[s]; d = m.Q - q['b']; y = (d @ q['v']) / q['l2']
    return m.share(s, W0[:, [f.ix[b + '_' + s] for b in ARM]].sum(1)), np.where(d @ (q['u'] + q['v']) > 0, 1 + np.maximum(y, 0), np.minimum(((m.Q - q['a']) @ q['u']) / q['l1'], 1))


def level(f, m, A, C):
    """draws the caps of PAD in: fully on the outer side of the joint, not at all towards the collar, the armpit and the elbow"""
    for (who, s), much in PAD.items():
        if who != f.who: continue
        k = f.height / 1.75; x = ((m.Q - A[s]['a']) @ C) * [A[s]['sg'], 1, 1] / k; w = smooth((x[:, 0] + 0.01) / 0.05) * (1 - smooth((-x[:, 1] - 0.04) / 0.1)); m.Q = m.Q - np.outer(w * much * k, C[:, 0] * A[s]['sg'])


def cutout(P, F, hold, free, E, rings=8):
    """the elastic cloth needs only what moves freely and some triangles around it, not the whole figure"""
    m = free.copy()
    for _ in range(rings): m[F[m[F].any(1)]] = True
    b = np.nonzero(m)[0]; to = np.cumsum(m) - 1; s = Elastic(P[b], to[F[m[F].all(1)]], hold[b], 0.05); s.a = 0.05 * E.area.sum(); return b, s


def fit(f, o, A, C, rounds=40):
    """shares of trunk, collar bone, half-way bone and arm for every point"""
    t0 = time.time(); who = f.who; m = o.mesh; P, F = m.Q, m.faces(); n = len(P); k = f.height / 1.75; W0 = m.weights(); head = W0[:, f.ix['head']] + W0[:, f.ix['neck_01']]
    side = {s: along(f, m, A, s, W0) for s in 'lr'}
    free = np.zeros(n, bool); fixarm = np.zeros(n, bool)
    for s in 'lr':
        aw, t = side[s]; q = A[s]; x = ((P - q['a']) @ q['u']) / q['l1']; d = np.linalg.norm(P - q['a'], axis=1); far = (aw > 0.6) & ((x > 0.5) | (t > 0.75)); fixarm |= far
        free |= ((aw > 0.004) | (d < REACH * k)) & ~far & (head < 0.02)
    e0 = np.r_[F[:, 0], F[:, 1], F[:, 2]]; e1 = np.r_[F[:, 1], F[:, 2], F[:, 0]]; ln = np.linalg.norm(P[e0] - P[e1], axis=1); Gd = coo_matrix((ln + 1e-9, (e0, e1)), shape=(n, n)).tocsr()
    Gd = Gd.maximum(Gd.T); side_ = np.zeros(n); col = np.zeros(n)
    for s in 'lr':
        aw, t = side[s]; q = A[s]; x = ((P - q['a']) @ C) * [q['sg'], 1, 1] / k; m = 0.93 * x[:, 0] - 0.36 * x[:, 1] - 0.004; near1 = np.linalg.norm(x, axis=1) < 0.3
        sleeve = near1 & np.where(x[:, 1] > 0.02 - TOP, m > 0, aw > 0.5) | (aw > 0.9) & (t > 0.5); mine = (P - (A['l']['a'] + A['r']['a']) / 2) @ C[:, 0] * q['sg'] > 0
        cut = (sleeve[e0] != sleeve[e1]) & mine[e0] & mine[e1]; seeds = np.unique(np.r_[e0[cut], e1[cut]]); d = dijkstra(Gd, indices=seeds, min_only=True, limit=0.5)
        d = np.where(np.isinf(d), 0.5, d) / k; side_ = np.where(mine, np.where(sleeve, d, -d), side_)
        tr = W0[:, [f.ix[b] for b in ('spine_03', 'spine_02', 'spine_01', 'pelvis')]].sum(1); cl = W0[:, f.ix['clavicle_' + s]]
        col = np.where(mine, cl / np.maximum(cl + tr, 1e-6) * ((cl + tr) > 1e-3), col)
    # what the old weights say about the collar bone, carried on to where they only knew the arm
    known = (col > 0) | (W0[:, [f.ix[b] for b in ('spine_03', 'spine_02', 'spine_01', 'pelvis')]].sum(1) > 0.05)
    hold = np.where(free, np.where(side_ < 0, HOLD * smooth((-side_ - 0.015) / 0.09) * known, GRIP * smooth((side_ - 0.012) / 0.06)), np.inf)
    loose = connected_components(coo_matrix((np.ones(3 * len(F)), (F.ravel(), np.roll(F, 1, 1).ravel())), shape=(n, n)), directed=False)[1]; held = np.zeros(loose.max() + 1)
    np.maximum.at(held, loose, np.where(np.isinf(hold), 1, 0)); hold = np.where((held[loose] == 0) & free, 0.05, hold)
    used = np.zeros(n, bool); used[F.ravel()] = True; hold = np.where(used, hold, np.inf); E = Elastic(P, F, hold, 0.05); free = ~E.fix; patch = cutout(P, F, hold, free, E); i = np.nonzero(free)[0]; c = np.nonzero(~free)[0]
    Lp = (diags(E.D) - E.W).tocsr(); h = fixarm.astype(float); h[i] = splu((Lp[i][:, i] + 1e-9 * identity(len(i))).tocsc()).solve(-(Lp[i][:, c] @ h[c])); h = np.clip(h, 0, 1)
    print(who, 'relaxed after %.1f s;' % (time.time() - t0), len(i), 'free points'); T = {}; softarm = free & (side_ > 0); softbody = free & (side_ <= 0)
    near = {s: np.linalg.norm(P - A[s]['a'], axis=1) < np.linalg.norm(P - A['r' if s == 'l' else 'l']['a'], axis=1) for s in 'lr'}
    lbs = lambda X, Ts, w: sum(w[:, [j]] * (X @ R.T + t) for j, (R, t) in enumerate(Ts)); ident = (I3, np.zeros(3))
    for name, (u, v, imp) in POSES.items():
        Ts = {s: pose(A, C, s, u, v) for s in 'lr'}; goal = P.copy(); start = P; R = np.tile(I3, (n, 1, 1))
        for s in 'lr':
            m = near[s]; w = np.stack([np.clip(1 - 2 * h, 0, 1), 0 * h, 1 - np.abs(2 * h - 1), np.clip(2 * h - 1, 0, 1)], 1); X = [ident] + Ts[s][0]; goal[m] = lbs(P[m], X, w[m])
            R[m] = polar(sum(w[m][:, j, None, None] * X[j][0].T for j in range(4)))
            start = np.where(near[s][:, None], goal, start)
            m = (fixarm | softarm) & near[s]; goal[m] = P[m] @ X[3][0].T + X[3][1]; m = softbody & near[s]
            goal[m] = P[m] * (1 - col[m])[:, None] + (P[m] @ X[1][0].T + X[1][1]) * col[m][:, None]
        m = ~free & ~fixarm; goal[m] = P[m]
        start[~free] = goal[~free]; b, Eb = patch; q, _, it, d = Eb.solve(goal[b], R[b], rounds, start=start[b]); Q = goal.copy(); Q[b] = q; T[name] = (Q, Ts)
    print('  elastic after %.1f s, last step %.2f mm' % (time.time() - t0, d * 1e3))
    # --- shares of trunk, collar bone, half-way bone and upper arm that come closest
    w = np.zeros((n, 4)); w[:, 0] = 1; w[fixarm] = [0, 0, 0, 1]; m = len(i); H = np.zeros((m, 4, 4)); tot = 0
    for name, (u, v, imp) in POSES.items():
        Q, Ts = T[name]; d = np.zeros((m, 3, 4)); d[:, :, 0] = P[i] - Q[i]
        for s in 'lr':
            z = near[s][i]
            for j, (R, t) in enumerate(Ts[s][0]): d[z, :, j + 1] = P[i][z] @ R.T + t - Q[i][z]
        H += imp * np.einsum('nki,nkj->nij', d, d); tot += imp
    H /= tot; M = diags(1 / np.maximum(E.area, 1e-9)); K = (Lp @ M @ Lp).tocsr(); smo = SMOOTH * k ** 4
    Kii, Kic = K[i][:, i], K[i][:, c]; ar = E.area[i]; rho = RHO
    big = coo_matrix(((H * ar[:, None, None]).ravel(), (np.repeat(np.arange(m * 4).reshape(m, 4), 4, 1).ravel(), np.tile(np.arange(m * 4).reshape(m, 4), (1, 4)).ravel())), shape=(4 * m, 4 * m)).tocsc() + kron(Kii * smo, identity(4)).tocsc() + diags(np.repeat(ar * rho, 4))
    lu = splu(big.tocsc()); rhs0 = -(Kic @ w[c]) * smo; z = simplex(w[i]); y = np.zeros_like(z)
    turn_ = np.array([0, 0, 0.5, 1])
    for it in range(ADMM * 6):
        # a corner that belongs half to something that stands still and half to something that has turned by a right angle shrinks: neighbours in the chain are better
        if it % ADMM == 0: mean = (z @ turn_)[:, None]; price = CHAIN * (turn_[None] - mean) ** 2 * ar[:, None]
        x = lu.solve((rhs0 - price + rho * ar[:, None] * (z - y)).ravel()).reshape(m, 4); z = simplex(x + y); y += x - z
    w[i] = z; err = {}
    for name in POSES:
        Q, Ts = T[name]; L = np.zeros((m, 3))
        for s in 'lr': q = near[s][i]; L[q] = lbs(P[i][q], [ident] + Ts[s][0], z[q])
        e = np.linalg.norm(L - Q[i], axis=1) * 1000; err[name] = (e.mean(), np.percentile(e, 95), e.max())
    print('  bound after %.1f s, gap %.4f; mm from the elastic cloth, mean / 95 %% / most: ' % (time.time() - t0, np.abs(x - z).max()) + ', '.join(f'{a} {b[0]:.1f}/{b[1]:.0f}/{b[2]:.0f}' for a, b in err.items()))
    r = Fit(); r.w, r.near, r.free, r.fixarm, r.E, r.W0, r.T = w, near, free, fixarm, E, W0, T; return r


def shares(f, m, A, r):
    """weights of all bones for every point"""
    k = f.height / 1.75; ix = f.ix; n = len(m.Q); W0, w = r.W0, r.w; out = np.zeros((n, len(f.names))); tr = [ix[b] for b in TRUNK] + [j for b, j in ix.items() if b[:-2] in BELOW]
    T0 = W0[:, tr]; s0 = T0.sum(1); have = s0 > 0.05; T = np.where(have[:, None], T0 / np.maximum(s0, 1e-6)[:, None], 0)
    # above the cloth that never belonged to the trunk its bones share as beside it
    W = r.E.W; L = (diags(r.E.D + 1e-9) - W).tocsr(); i = np.nonzero(~have)[0]; c = np.nonzero(have)[0]; T[i] = splu(L[i][:, i].tocsc()).solve(np.asarray(-(L[i][:, c] @ T[c])))
    T = np.maximum(T, 0); bad = T.sum(1) < 1e-3; T[bad] = 0; T[bad, 3] = 1; T /= T.sum(1, keepdims=True)
    rest = ~r.free & ~r.fixarm; moved = [ix[b + '_' + s] for s in 'lr' for b in ('clavicle',) + ARM]; out[rest] = W0[rest]; lost = out[:, moved].sum(1); out[:, moved] = 0
    out[:, ix['spine_03']] += np.where(rest, lost, 0); on = ~rest; out[np.ix_(on, tr)] += T[on] * w[on, :1]
    for s in 'lr':
        q = A[s]; mine = on & r.near[s]; d = m.Q - q['b']; u, v = q['u'], q['v']; e = normalize(u + v); tip = normalize(u - v)
        wide = (5.3 - 1.1 * np.clip((d @ tip) / (0.05 * k), -1, 1)) * 0.01 * k; ph = smooth((d @ e / wide + 1) / 2); up = np.clip(1 - 2 * ph, 0, 1); lo = np.clip(2 * ph - 1, 0, 1)
        half = 1 - up - lo
        x = ((m.Q - q['a']) @ u) / q['l1']; y = (d @ v) / q['l2']; tw = 0.92 * smooth((x - 0.08) / 0.84); fw = 0.08 + 0.92 * smooth((y - 0.08) / 0.66); a_ = w[:, 3]
        for b, val in (('clavicle', w[:, 1]), ('shoulder_h', w[:, 2]), ('upperarm_t', a_ * up * (1 - tw)), ('upperarm', a_ * up * tw), ('elbow_h', a_ * half), ('lowerarm', a_ * lo * (1 - fw)), ('lowerarm_t', a_ * lo * fw)):
            out[mine, ix[b + '_' + s]] += val[mine]
    return out


def bent(m, r, name):
    """the bound cloth in one of the poses, and what turns the normals there"""
    L = m.Q.copy(); M = np.tile(I3, (len(L), 1, 1))
    for s, (Ts, *_) in r.T[name][1].items():
        q = r.near[s]; w = r.w[q]; X = [(I3, np.zeros(3))] + Ts; L[q] = sum(w[:, [j]] * (m.Q[q] @ R.T + t) for j, (R, t) in enumerate(X)); M[q] = sum(w[:, j, None, None] * R for j, (R, t) in enumerate(X))
    return L, M


def facing(m, r, geo, rays=32):
    """Directions for the corners in the armpit. The shares change so fast there that a corner which looks right with hanging arms looks into the sky as soon as they are raised:
    a bright strip along the seam. With hanging arms nobody sees it, so it takes the direction that is right where it can be seen. Returns directions and how far they count."""
    F = m.faces(); i = np.nonzero(r.free)[0]; n = len(i); H = np.zeros((n, 3, 3)); b = np.zeros((n, 3)); z = 1 - (np.arange(rays) + 0.5) / rays; a = np.arange(rays) * 2.39996; ring = np.sqrt(1 - z * z); ball = np.stack([ring * np.cos(a), ring * np.sin(a), z], 1)
    for name, (_, _, imp) in POSES.items():
        L, M = bent(m, r, name); N = vertex_normals(L, F)[i]; x = normalize(np.cross(N, np.where(np.abs(N[:, :1]) < 0.8, [[1.0, 0, 0]], [[0, 1.0, 0]]))); y = np.cross(N, x)
        d = ball[None, :, :1] * x[:, None] + ball[None, :, 1:2] * y[:, None] + ball[None, :, 2:] * N[:, None]; o = np.repeat(L[i] + N * 0.002, rays, 0); p, *_ = Ray(L, F).cast(o, d.reshape(-1, 3), np.full(len(o), 0.4))
        seen = ((p < 0).reshape(n, rays) * ball[:, 2]).sum(1) / ball[:, 2].sum(); w = imp * seen ** 2 + 1e-4; M = M[i]; H += w[:, None, None] * np.einsum('nki,nkj->nij', M, M); b += w[:, None] * np.einsum('nki,nk->ni', M, N)
        if name == 'hang': much = 1 - smooth((seen - 0.12) / 0.3)
    D = normalize(np.linalg.solve(H + 1e-6 * I3, b[:, :, None])[:, :, 0]); g = geo[i]; c = (D * g).sum(1); flat = normalize(D - c[:, None] * g); D = np.where((c < 0.1)[:, None], flat * 0.995 + g * 0.1, D)
    N, much_ = geo.copy(), np.zeros(len(geo)); N[i] = D; much_[i] = much; return N, much_


def put(f, m, A, B, W, out, r):
    """writes points, normals, weights, bones and places of the joints into the file"""
    g = f.g; node = {n.get('name'): n for n in g.js['nodes']}; pr = g.body(); at = pr['attributes']; n = len(m.pt); fl = m.faces()
    # normals: as the sculptor wanted them, turned along with the cloth
    old = np.isfinite(m.P).all(1); fo = fl[old[fl].all(1)]; n0 = vertex_normals(np.nan_to_num(m.P), fo); n1 = vertex_normals(m.Q, fl); R = m.R[m.pt]; geo = n1[m.pt]
    N = np.einsum('nij,nj->ni', R, m.nold) + geo - np.einsum('nij,nj->ni', R, n0[m.pt]); N = normalize(N)
    seeds = np.nonzero(m.new > 0)[0]; plain_ = np.zeros(len(m.Q))
    if len(seeds): d = distance(m.Q, fl, seeds, 0.06); plain_ = np.where(np.isinf(d), 0, 1 - smooth((d - 0.008) / 0.03)); plain_[seeds] = 1
    p = plain_[m.pt][:, None]; p = np.where((np.abs(m.nold).sum(1) < 1e-6)[:, None], 1, p); N = normalize(N * (1 - p) + geo * p)
    n2, p = (x[m.pt] for x in facing(m, r, n1)); N = normalize(N * (1 - p[:, None]) + n2 * p[:, None])
    used = np.zeros(n, bool); used[m.F] = True; to = np.cumsum(used) - 1; tri = to[m.F]; bad = (m.pt[m.F][:, 0] == m.pt[m.F][:, 1]) & (m.pt[m.F][:, 1] == m.pt[m.F][:, 2]); tri = tri[~bad]
    w = W[m.pt][used]; j = np.argsort(-w, 1)[:, :4]; w = np.take_along_axis(w, j, 1); w /= w.sum(1, keepdims=True); q = np.floor(w * 255 + 0.5); q[:, 0] += 255 - q.sum(1)
    j = np.where(q > 0, j, 0)
    g.put_corners(at, m.Q[m.pt][used], N[used], m.uv[used], j, q)
    if m.sway is not None: g.put_sway(at, m.sway[used])
    before = g.js['accessors'][pr['indices']]['count'] // 3; g.put(pr['indices'], tri.astype('<u2').reshape(-1, 1)); i = g.js['skins'][0]['inverseBindMatrices']
    g.put(i, np.stack([np.linalg.inv(B[b]).T for b in f.names]).astype('<f4').reshape(-1, 16))
    for s in 'lr':
        for b in ('upperarm', 'shoulder_h', 'upperarm_t'): node[f'{b}_{s}']['translation'] = [float(x) for x in A[s]['off'].astype(np.float32)]
    size = g.save(out)
    print(f'  {f.who}: {len(f.V)} -> {used.sum()} corners, {before} -> {len(tri)} triangles, {size//1024} KB; most bones per corner before the limit {(W[m.pt][used]>.004).sum(1).max()}, share lost at most {(1-np.sort(W[m.pt][used],1)[:,-4:].sum(1)).max():.3f}')


if __name__ == '__main__':
    here, there = (sys.argv[2:] + [f'{WORK}/sleeves', f'{WORK}/bound'][len(sys.argv) - 2:])[:2]; os.makedirs(there, exist_ok=True)
    for who in which(sys.argv[1], here):
        f = Figure(who, f'{here}/{who}.glb'); o = tailored(f); B, A, C = new_bones(f, o); level(f, o.mesh, A, C); r = fit(f, o, A, C); put(f, o.mesh, A, B, shares(f, o.mesh, A, r), f'{there}/{who}.glb', r)
