"""Helper of unwrap.py: a clean end for sleeves that were torn when the sculpted hand was cut away ("cuffs": true in figures.json).

A narrow band of cloth lies on the last centimetres of the sleeve and ends in one plane, with a rounded edge and a lining that runs back to
the wrist. Where the hand had taken a piece of the sleeve along, the band is as much wider. Shreds beyond the plane are pushed back under it.
"""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from lib import Ray, interp, normalize, vertex_normals

COLUMNS = 48
rounds = lambda x, w: sum(np.roll(x, k) * np.exp(-0.5 * (k * 360 / COLUMNS / w) ** 2) for k in range(-12, 13)) / sum(np.exp(-0.5 * (k * 360 / COLUMNS / w) ** 2) for k in range(-12, 13))


def hem(V, F, ring, wrist, elbow, hand, mm, note=""):
    """V, F: mesh in sculpt units, ring: open border at the wrist, hand: points of the new hand. Returns moved points and the band."""
    ax = normalize(wrist - elbow); n = len(V); V = V.copy(); N = vertex_normals(V, F)
    e = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0); ln = np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1)
    way = dijkstra(coo_matrix((ln, (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(), directed=False, indices=ring, min_only=True, limit=110 * mm); t = (V - wrist) @ ax; near = np.isfinite(way) & (np.abs(t - np.median(t[ring])) < 85 * mm)
    side = normalize(np.cross(ax, [0.1, 0.2, 1.0])); up = np.cross(ax, side); ph = 2 * np.pi * np.arange(COLUMNS) / COLUMNS; spoke = np.cos(ph)[:, None] * side + np.sin(ph)[:, None] * up
    skin = hand[np.abs((hand - wrist) @ ax - np.median(t[ring]) + 14 * mm) < 9 * mm]; skin = skin if len(skin) > 7 else hand[np.argsort(np.abs((hand - wrist) @ ax - np.median(t[ring])))[:24]]
    flat = lambda p: p - wrist - ((p - wrist) @ ax)[:, None] * ax
    out = near & ((N * normalize(flat(V) - flat(V[ring]).mean(0))).sum(1) > 0.4) & (t > np.median(t[ring]) - 25 * mm)
    c = 0.5 * (flat(V[out]).max(0) + flat(V[out]).min(0)); wc = flat(skin).mean(0); wrad = np.linalg.norm(flat(skin) - wc, axis=1).mean()
    ts = np.arange(-70, 16, 1.5) * mm; f = F[near[F].all(1)]

    def look(v):
        """Radius of the outer surface for every spoke and height, nan where there is no cloth; faces and coordinates of the hits."""
        ray = Ray(v, f); o = (wrist + c + spoke[:, None] * 95 * mm + ax * ts[None, :, None]).reshape(-1, 3); d = np.repeat(-spoke, len(ts), 0); p, a, b, r = ray.cast(o, d, np.full(len(o), 95 * mm)); r = np.where(p >= 0, 95 * mm - r, np.nan)
        return r.reshape(COLUMNS, -1), p.reshape(COLUMNS, -1), a.reshape(COLUMNS, -1), b.reshape(COLUMNS, -1)

    R = look(V)[0]; far = np.linalg.norm(c - wc) + wrad; have = R > max(0.55 * wrad, 6 * mm); end = np.array([ts[np.nonzero(h)[0][-1]] if h.any() else np.nan for h in have]); end = np.where(np.isfinite(end), end, np.nanmin(end))
    # the plane lies where most of the cloth ends: few spokes reach beyond it, few stay far behind
    M = np.stack([np.ones(COLUMNS), np.cos(ph), np.sin(ph)], 1); w = np.ones(COLUMNS)
    for _ in range(60): x = np.linalg.lstsq(M * np.sqrt(w)[:, None], end * np.sqrt(w), rcond=None)[0]; e_ = end - M @ x; w = np.where(e_ > 0, 0.6, 0.4) / np.maximum(np.abs(e_), 0.4 * mm)
    T = M @ x
    # shreds beyond it are pushed back, the order along the sleeve stays
    rel = flat(V) - c; a_ = np.arctan2(rel @ up, rel @ side); lim = x[0] + x[1] * np.cos(a_) + x[2] * np.sin(a_) - 1.2 * mm; soft = 5 * mm; over = near & (t > lim - soft); push = np.where(over, lim - soft + soft * (1 - np.exp(-(t - lim + soft) / soft)) - t, 0); V += push[:, None] * ax
    R, P, A, B = look(V); have = R > max(0.55 * wrad, 6 * mm); k_end = np.array([np.nonzero(h)[0][-1] if h.any() else 0 for h in have]); end = ts[k_end]
    # a step in the radius: all around it is the jacket over a shirt cuff, there the band runs under it; in places it is torn cloth over its own lining
    stop = np.full(COLUMNS, -1e9); torn = k_end.copy()
    for i in range(COLUMNS):
        for k in range(k_end[i], 2, -1):
            if ts[k] < T[i] - 30 * mm: break
            if have[i, k] and have[i, k - 2] and R[i, k - 2] - R[i, k] > 3.0 * mm: stop[i] = ts[k] + 0.5 * mm; torn[i] = k - 2; break
    shirt = (stop > -1e8).mean() > 0.55
    if not shirt: k_end, end, stop = torn, ts[torn], np.full(COLUMNS, -1e9)
    want = np.minimum(end - 7 * mm, T - 9 * mm); low = np.array([want[(np.arange(i - 2, i + 3)) % COLUMNS].min() for i in range(COLUMNS)]); low = np.minimum(rounds(low, 12), want + 2 * mm); low = np.maximum(np.maximum(low, stop - 8 * mm), ts[0] + 8 * mm)               # a shirt cuff goes on under the jacket
    low = np.minimum(low, T - 3 * mm)
    at = lambda i, z: int(np.clip(np.round((z - ts[0]) / (ts[1] - ts[0])), 0, len(ts) - 1))

    # radius of the cloth at its end; where a piece is missing the two sides of the gap are joined
    ring_r = np.array([np.nanmedian(np.where(have[i], R[i], np.nan)[max(k_end[i] - 4, 0):k_end[i] + 1]) if end[i] > T[i] - 9 * mm else np.nan for i in range(COLUMNS)]); known = np.isfinite(ring_r)
    for _ in range(2):                                                       # single spokes that hit something else
        full = np.interp(np.arange(COLUMNS), np.nonzero(known)[0], ring_r[known], period=COLUMNS); mid = np.median(np.stack([np.roll(full, j) for j in range(-4, 5)]), 0); known &= np.abs(full - mid) < 5 * mm
    full = np.interp(np.arange(COLUMNS), np.nonzero(known)[0], ring_r[known], period=COLUMNS); wide = np.maximum(rounds(full, 14), np.where(known, full, 0)) + 0.7 * mm
    hug = np.array([R[i, at(i, low[i])] if have[i, at(i, low[i])] else np.nan for i in range(COLUMNS)]); hug = np.where((np.abs(hug - full) < 7 * mm) & ((hug - full < 2 * mm) | (not shirt)), hug, full); hug = np.maximum(rounds(hug, 8), np.maximum(hug, np.maximum(np.roll(hug, 1), np.roll(hug, -1)) - 0.8 * mm)) + 0.35 * mm
    rows = [(low + (T - low) * s, hug + (wide - hug) * min(1, s * 1.6)) for s in (0, 0.35, 0.7, 1.0)]; r_last = rows[-1][1]
    in_ = np.maximum(r_last - 9 * mm, 0.75 * wrad); rows += [(T + 0.9 * mm, r_last - 0.8 * mm), (T - 0.4 * mm, r_last - 1.9 * mm), (T - 10 * mm, 0.5 * in_ + 0.5 * r_last - 2 * mm), (T - 22 * mm, np.full(COLUMNS, 0.6 * wrad))]
    grid = np.stack([wrist + (c if i < 6 else 0.5 * (c + wc) if i == 6 else wc) + spoke * r[:, None] + ax * z[:, None] for i, (z, r) in enumerate(rows)])
    m_, k_ = len(rows), COLUMNS; idx = np.arange(m_ * k_).reshape(m_, k_); a, b = idx[:-1], idx[1:]; a2, b2 = np.roll(a, -1, 1), np.roll(b, -1, 1); fw = np.concatenate([np.stack([a, a2, b2], -1).reshape(-1, 3), np.stack([a, b2, b], -1).reshape(-1, 3)]); v = grid.reshape(-1, 3)
    fn = np.cross(v[fw[:, 1]] - v[fw[:, 0]], v[fw[:, 2]] - v[fw[:, 0]])
    if (fn[:k_] * spoke).sum() < 0: fw = fw[:, ::-1]
    nr = vertex_normals(v, fw).reshape(m_, k_, 3)
    # the back edge takes over the shading of the sleeve under it
    N = vertex_normals(V, F)
    for i in range(COLUMNS):
        k = at(i, low[i])
        if have[i, k]: nr[0, i] = normalize(interp(N, f, P[i, k:k + 1], A[i, k:k + 1], B[i, k:k + 1])[0]) * 0.8 + nr[0, i] * 0.2
    nr = normalize(nr); v_row = np.array([0, 0.18, 0.36, 0.52, 0.58, 0.64, 0.84, 1.0])
    # one more column, the picture must not run backwards over the last strip
    grid, nr = np.concatenate([grid, grid[:, :1]], 1), np.concatenate([nr, nr[:, :1]], 1); idx = np.arange(m_ * (k_ + 1)).reshape(m_, k_ + 1); a, b = idx[:-1, :-1], idx[1:, :-1]; q = np.concatenate([np.stack([a, a + 1, b + 1], -1).reshape(-1, 3), np.stack([a, b + 1, b], -1).reshape(-1, 3)])
    if (fn[:k_] * spoke).sum() < 0: q = q[:, ::-1]
    print(f"  cuff {note}{' (shirt)' if shirt else ''}: end tilted by {np.degrees(np.arctan2(np.hypot(x[1], x[2]), np.median(r_last))):.0f} degrees, band {((T - low) / mm).min():.0f} to {((T - low) / mm).max():.0f} mm, {int((~known).sum())} of {COLUMNS} spokes without cloth, radius {(r_last / mm).min():.0f} to {(r_last / mm).max():.0f} mm (wrist {wrad / mm:.0f}), shreds pushed back up to {-push.min() / mm:.1f} mm")
    return V, dict(V=grid.reshape(-1, 3), F=q, N=nr.reshape(-1, 3), U=np.stack([np.tile(np.arange(k_ + 1) / k_, m_), np.repeat(v_row, k_ + 1)], 1), edge=wrist + c + spoke * rows[0][1][:, None] + ax * (rows[0][0] - 3 * mm)[:, None], shirt=shirt)
