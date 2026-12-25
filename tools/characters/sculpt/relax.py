"""Step 15a: brings the arms of a figure from the pose it was modelled in, fists up, into the one it has most of the time: hanging, a little bent. A skin that is
bound there only has to follow half as far, and a shoulder at rest looks like cloth instead of like a raised arm that was turned down. Used by binding.py.

Usage, to look at it: relax.py <id,id,...|all> <picture.jpg> [folder with the figures]
"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.sparse.linalg import splu
import clay
from elastic import Elastic
from figure import Figure
from glb import which
from lib import WORK, normalize, vertex_normals

smooth = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
UP = np.array([0.22, -0.965, 0.06]); FORE = np.array([0.10, -0.90, 0.40])  # the relaxed arm as the chest sees it: outwards, up, forwards
HEAD, KEEP = 0.035, 0.35  # the head of the sleeve: so far around it folds are taken out, and that much of them stays


class Relaxed:
    """what relax() finds: places Q and rotations R of the points, their old places P, triangles F, share of the arm and place along it for both sides, how both parts of the arms moved"""


def relax(f, rounds=60, mesh=None):
    """mesh: the figure after sleeve and jacket were parted, see armpit.py"""
    P, Fw, W = (f.V[f.one], f.f, f.dense()[f.one]) if mesh is None else (mesh.P, mesh.faces(), mesh.weights()); n = len(P); ix = f.ix; B = f.B; C = B['spine_03'][:3, :3]
    C0 = B['spine_03'][:3, 3]
    side = {}
    # where the shoulder joints are when nobody lifts a fist: between both sides, at the height of the lower one
    J = {s: C.T @ (B['upperarm_' + s][:3, 3] - C0) for s in 'lr'}; x = (J['l'][0] - J['r'][0]) / 2; y = min(J['l'][1], J['r'][1]); z = (J['l'][2] + J['r'][2]) / 2 - 0.004
    goal = P.copy(); R = np.tile(np.eye(3), (n, 1, 1)); hold = np.full(n, np.inf); tube = []; out = Relaxed(); out.T = {}; out.info = {}
    head = W[:, ix['head']] + W[:, ix['neck_01']]
    for s, sg in (('l', 1), ('r', -1)):
        a, b, c = (B[k + '_' + s][:3, 3] for k in ('upperarm', 'lowerarm', 'hand')); l1, l2 = np.linalg.norm(b - a), np.linalg.norm(c - b); u, v = (b - a) / l1, (c - b) / l2
        nn = normalize(np.cross(u, v)); beta = np.arccos(np.clip(u @ v, -1, 1))
        L1, L2 = (np.linalg.norm(next(q for q in f.g.js['nodes'] if q.get('name') == k_ + '_' + s)['translation']) for k_ in ('lowerarm', 'hand'))  # as long as the bones of the game are
        a2 = C0 + C @ np.array([sg * x, y, z]); u2 = C @ normalize(UP * [sg, 1, 1]); v2 = C @ normalize(FORE * [sg, 1, 1]); n2 = normalize(np.cross(u2, v2)); beta2 = np.arccos(u2 @ v2)
        b2 = a2 + u2 * L1
        fr = lambda x, k: np.stack([x, np.cross(k, x), k], 1); Ru = fr(u2, n2) @ fr(u, nn).T; Rf = fr(v2, n2) @ fr(v, nn).T
        Tu = lambda p: (p - a + (L1 / l1 - 1) * ((p - a) @ u)[:, None] * u) @ Ru.T + a2; Tf = lambda p: (p - b + (L2 / l2 - 1) * np.minimum((p - b) @ v, l2)[:, None] * v) @ Rf.T + b2
        out.T[s] = (Ru, a, a2, Rf, b, b2)
        arm = [ix[k + '_' + s] for k in ('shoulder_h', 'upperarm_t', 'upperarm', 'elbow_h', 'lowerarm', 'lowerarm_t')]; aw = W[:, arm].sum(1)
        fw = W[:, [ix['lowerarm_' + s], ix['lowerarm_t_' + s]]].sum(1) + 0.5 * W[:, ix['elbow_h_' + s]]; fw = np.where(aw > 1e-3, fw / np.maximum(aw, 1e-3), 0)
        aw = aw if mesh is None else mesh.share(s, aw)
        # --- the bend of the elbow is taken out: a bow of the sleeve becomes a much flatter one
        Rc = min(0.034, 0.095 / np.tan(beta / 2)); Lt = Rc * np.tan(beta / 2); inner = normalize(v - u); O = b + inner * Rc / np.cos(beta / 2); ma = normalize(b - u * Lt - O); q = P - O
        psi = np.arctan2(q @ u, q @ ma)
        Rc2 = Lt / np.tan(beta2 / 2); O2 = b2 + normalize(v2 - u2) * Rc2 / np.cos(beta2 / 2); ma2 = normalize(b2 - u2 * Lt - O2)
        r = np.hypot(q @ u, q @ ma); w = q @ nn; k = np.clip(psi / beta, 0, 1); p2 = beta2 * k
        bow = O2 + (Rc2 + (r - Rc))[:, None] * (np.cos(p2)[:, None] * ma2 + np.sin(p2)[:, None] * u2) + w[:, None] * n2
        # behind the middle of the bow an angle says nothing: there the old weights tell upper arm and forearm apart
        far = (psi < 0) | (psi > beta); up = np.where(far, np.where((psi < 0) & (psi > -np.pi / 2), 0, np.where((psi > beta) & (psi < beta + np.pi / 2), 1, (fw > 0.5) * 1.0)), k)
        sleeve = np.where((up <= 0)[:, None], Tu(P), np.where((up >= 1)[:, None], Tf(P), bow))
        ang = beta * up - beta2 * up
        # turn about the axis of the bend, then with the upper arm
        cs, sn = np.cos(-ang), np.sin(-ang); K = np.array([[0, -nn[2], nn[1]], [nn[2], 0, -nn[0]], [-nn[1], nn[0], 0]])
        rot = np.einsum('ij,njk->nik', Ru, np.eye(3) * cs[:, None, None] + sn[:, None, None] * K + (1 - cs)[:, None, None] * np.outer(nn, nn))
        # --- the share of the arm near the shoulder is only a first guess
        g = smooth((aw - 0.3) / 0.6)[:, None]; goal = goal * (1 - g) + sleeve * g; R = np.where((aw > 0.5)[:, None, None], rot, R)
        t1 = ((P - a) @ u) / l1; t2 = ((P - b) @ v) / l2; t = np.where(up <= 0, np.minimum(t1, 1), np.where(up >= 1, 1 + np.maximum(t2, 0), 1 - Lt / l1 + up * (Lt / l1 + Lt / l2)))
        free = ((aw > 0.004) | (np.linalg.norm(P - a, axis=1) < 0.17) | (False if mesh is None else mesh.loose)) & (head < 0.02); h = np.zeros(n); end = (t > 1.62) & (aw > 0.6)
        h = np.where((aw > 0.9) & (t > 0.45) & (t < 0.7), 0.004, 0); h = np.where((aw > 0.9) & (t > 1.3), 0.004, h); h = np.where(end, np.inf, h); goal = np.where(end[:, None], Tf(P), goal)
        hold = np.where(free, h, hold)
        # --- how thick the sleeve is where it is straight: that is how thick it is at the elbow as well
        e1, e2 = -np.cross(nn, u), nn; g1, g2 = -np.cross(nn, v), nn; rad = []
        for (o, d, l, i, j, lo, hi) in ((a, u, l1, e1, e2, 0.42, 0.66), (b, v, l2, g1, g2, 0.34, 0.62)):
            m = (aw > 0.93) & (((P - o) @ d) > lo * l) & (((P - o) @ d) < hi * l) & ((fw < 0.5) if o is a else (fw > 0.5)); q = P[m] - o - ((P[m] - o) @ d)[:, None] * d; X, Y = q @ i, q @ j
            mid = np.array([(np.percentile(X, 2) + np.percentile(X, 98)) / 2, (np.percentile(Y, 2) + np.percentile(Y, 98)) / 2]); th = np.arctan2(Y - mid[1], X - mid[0])
            rr = np.hypot(X - mid[0], Y - mid[1])
            G = np.linspace(-np.pi, np.pi, 49)[:-1]; pr = np.array([np.average(rr, weights=np.exp(-((np.angle(np.exp(1j * (th - x_)))) / 0.30) ** 2 / 2) + 1e-9) for x_ in G])
            rad.append((mid, pr))
        m = end & (t < 1.72) & (fw > 0.5); q = P[m] - b - ((P[m] - b) @ v)[:, None] * v; X, Y = q @ g1, q @ g2
        mid = np.array([(np.percentile(X, 2) + np.percentile(X, 98)) / 2, (np.percentile(Y, 2) + np.percentile(Y, 98)) / 2]); th = np.arctan2(Y - mid[1], X - mid[0])
        rr = np.hypot(X - mid[0], Y - mid[1])
        rad.append((mid, np.array([np.average(rr, weights=np.exp(-((np.angle(np.exp(1j * (th - x_)))) / 0.25) ** 2 / 2) * (rr > np.median(rr) * 0.9) + 1e-9) for x_ in G])))
        out.info[s] = dict(beta=round(np.degrees(beta)), r=[round(r_.mean() * 100, 1) for _, r_ in rad], mid=[(m * 100).round(1).tolist() for m, _ in rad], shift=round(np.linalg.norm(a2 - a) * 100, 1), longer=[round((L1 / l1 - 1) * 100, 1), round((L2 / l2 - 1) * 100, 1)])
        tube.append(dict(s=s, mask=(aw > 0.93) & ~end, rad=rad, l1=L1, l2=L2, a2=a2, b2=b2, u2=u2, v2=v2, n2=n2, Lt=Lt, Rc2=Rc2, O2=O2, ma2=ma2, beta2=beta2, t=t))
        side[s] = (aw, t)
    k = f.height / 1.75; most = (0.063 * k, 0.052 * k)
    flip = lambda r: np.roll(r[::-1], 1)  # the same angle on the other arm
    for i in (0, 1):
        ra, rb = tube[0]['rad'][i][1], tube[1]['rad'][i][1]; even = (ra + flip(rb)) / 2; low = min(ra.mean(), rb.mean())
        even *= min(1, low / even.mean(), (most[i] + 0.35 * max(0, low - most[i])) / even.mean())
        for tb, r in zip(tube, (even, flip(even))): tb['rad'][i] = (tb['rad'][i][0] * (0.12 if i == 0 else 0.25) * [1, 0.3], r)
    out.r = [tube[0]['rad'][i][1].mean() * 100 for i in (0, 1)]
    def onto(Q, tb, pull):
        """nearest place on the smooth sleeve for the points of one arm"""
        m = np.nonzero(tb['mask'])[0]; p = Q[m]; b2, u2, v2, n2 = tb['b2'], tb['u2'], tb['v2'], tb['n2']; x = p - tb['O2']; psi = np.arctan2(x @ u2, x @ tb['ma2'])
        k = np.clip(psi / tb['beta2'], 0, 1); th = k * tb['beta2']
        o = np.cos(th)[:, None] * tb['ma2'] + np.sin(th)[:, None] * u2  # towards the outside of the bend
        c = np.where((k <= 0)[:, None], b2 - u2 * tb['Lt'] + ((p - (b2 - u2 * tb['Lt'])) @ u2)[:, None] * u2, np.where((k >= 1)[:, None], b2 + v2 * tb['Lt'] + ((p - (b2 + v2 * tb['Lt'])) @ v2)[:, None] * v2, tb['O2'] + o * tb['Rc2']))
        s_ = np.where(k <= 0, 1 - (np.linalg.norm(c - b2, axis=1)) / tb['l1'], np.where(k >= 1, 1 + np.linalg.norm(c - b2, axis=1) / tb['l2'], 1 - tb['Lt'] / tb['l1'] + k * (tb['Lt'] / tb['l1'] + tb['Lt'] / tb['l2'])))
        mix = smooth((s_ - 0.55) / (1.35 - 0.55)); last = smooth((s_ - 1.35) / 0.27); (m0, r0), (m1, r1), (m2, r2) = tb['rad']
        mid = (m0 * (1 - mix)[:, None] + m1 * mix[:, None]) * (1 - last)[:, None] + m2 * last[:, None]; X, Y = ((p - c) * o).sum(1) - mid[:, 0], (p - c) @ n2 - mid[:, 1]
        G = np.linspace(-np.pi, np.pi, 49); per = lambda r, a: np.interp(a, G, np.r_[r, r[0]])
        a = np.arctan2(Y, X); rr = np.hypot(X, Y); want = (per(r0, a) * (1 - mix) + per(r1, a) * mix) * (1 - last) + per(r2, a) * last
        w = pull * smooth((s_ - 0.44) / 0.12) * (1 - 0.6 * last); now = rr + (want - rr) * w; k_ = now / np.maximum(rr, 1e-6)
        Q = Q.copy(); Q[m] = c + (mid[:, 0] + X * k_)[:, None] * o + (mid[:, 1] + Y * k_)[:, None] * n2; return Q
    def fair(X, free):
        """the smooth surface that fills a region between its borders (thin plate); as stiff everywhere as the cloth is at rest"""
        L = diags(E.D) - E.W; M = diags(1 / np.maximum(E.area, 1e-9)); K = (L @ M @ L).tocsr(); i = np.nonzero(free)[0]; o = np.nonzero(~free)[0]
        Y = X.copy(); Y[i] = splu(K[i][:, i].tocsc()).solve(-(K[i][:, o] @ X[o])); return Y
    # a loose piece, a button for example, goes along with the cloth below it
    loose = connected_components(coo_matrix((np.ones(3 * len(Fw)), (Fw.ravel(), np.roll(Fw, 1, 1).ravel())), shape=(n, n)), directed=False)[1]; held = np.zeros(loose.max() + 1)
    np.maximum.at(held, loose, np.where(np.isinf(hold), 1, hold)); hold = np.where(held[loose] == 0, 0.05, hold)
    used = np.zeros(n, bool); used[Fw.ravel()] = True; hold = np.where(used, hold, np.inf); E = Elastic(P, Fw, hold, 0.05); Q = goal.copy()
    for i in range(rounds):
        # cloth keeps its size as well as it can, and lies on the smooth sleeve
        Q, R, _, d = E.solve(goal, R, 2, start=Q)
        for tb in tube: Q = onto(Q, tb, 0.75)
        m = (hold < 1) & (hold > 0); goal = np.where(m[:, None], Q, goal)  # it may slide along the arm
    # --- the head of the sleeve: the folds of a raised arm are taken out of it
    ln = np.linalg.norm(E.e, axis=1); Gd = coo_matrix((np.r_[ln, ln], (np.r_[E.i, E.j], np.r_[E.j, E.i])), shape=(n, n)).tocsr(); keep = np.ones(n); region = np.zeros(n, bool)
    for s, (aw, t) in side.items():
        sleeve = (aw > 0.5) & (t < 0.6); d = dijkstra(Gd, indices=np.nonzero(sleeve)[0], min_only=True, limit=0.1); m = (sleeve | (d < HEAD)) & (hold < 1) & (head < 0.02); region |= m
        keep = np.where(m, np.where(sleeve, KEEP, 1 - (1 - KEEP) * smooth(1 - d / HEAD)), keep)
    b0, b1 = fair(P, region), fair(Q, region); d = np.einsum('nij,nj->ni', R, P - b0); Q = np.where(region[:, None], b1 + keep[:, None] * d, Q)
    out.Q, out.R, out.P, out.F, out.side = Q, R, P, Fw, side; return out


if __name__ == '__main__':
    folder = sys.argv[3] if len(sys.argv) > 3 else f'{WORK}/sleeves'; rows = []; lab = []
    look = lambda V, F, N: [clay.view(V, F, N, None, (0, -0.17, 0), y, 5, 0.85, 300, 300) for y in (0, 45, 90, 180, -45, -90)]
    for who in which(sys.argv[1], folder):
        t0 = time.time(); f = Figure(who, f'{folder}/{who}.glb'); o = relax(f); print(who, '%.1f s' % (time.time() - t0), 'radii', np.round(o.r, 1), o.info)
        C, c = f.chest(); rows += [look((f.V - c) @ C, f.F, f.N @ C), look((o.Q[f.back] - c) @ C, f.F, vertex_normals(o.Q, o.F)[f.back] @ C)]; lab += [who + ' as modelled', 'relaxed']
    clay.sheet(rows, sys.argv[2], lab)
