"""Shared by the further steps: what lies on top of the subdivided cage, knuckles, tendons, the end of the ulna. In millimetres along the normal."""
import numpy as np
from cage import J, smooth
from rig import FINGERS, SEG, unit


def normals(V, F):
    q = F[:, 3] >= 0; tri = np.concatenate([F[:, :3], F[q][:, [0, 2, 3]]]); c = np.cross(V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]]); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, tri[:, k], c)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def bump(P, c, ax, s): d = P - c; q = sum(((d @ a) / k) ** 2 for a, k in zip(ax, s)); return np.exp(-q)


def line(P, pts, width):
    """nearness to a curve of points and the place along it"""
    best = np.full(len(P), 1e9); at = np.zeros(len(P)); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]; ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); d = np.linalg.norm((P - a - t[:, None] * ab) * [1, 0.35, 1], axis=1); m = d < best
        best[m] = d[m]; at[m] = (l[i] + t[m] * (l[i + 1] - l[i])) / l[-1]
    return np.exp(-(best / width) ** 2), at


def relief(P, N, man=1.0):
    """man: 1 for the hand of a man, 0 for that of a woman"""
    k = 0.55 + 0.45 * man; h = np.zeros(len(P)); back = smooth((N[:, 1] - 0.05) / 0.5)
    for i, f in enumerate(FINGERS):
        j = J[f'{f}_01']; G = SEG[f][0]; u, n, w = G[:, 0], G[:, 1], G[:, 2]; top = j + n * 11.5
        h += back * k * (1.5, 1.9, 1.5, 1.4)[i] * bump(P, top - u * 1.5, (u, w), (8.5, 6.2))  # head of the metacarpal
        h -= back * 0.75 * k * bump(P, top + u * 12.5, (u, w), (5.5, 7))  # the source shows its knuckles too close to the web
        if i < 3: g = J[f'{FINGERS[i+1]}_01']; m = (j + g) / 2 + np.array([5.0, 11, 0]); h -= back * 1.15 * k * bump(P, m, (np.array([1.0, 0, 0]), np.array([0, 0, 1.0])), (12, 4.6))
        # tendon from the knuckle to the wrist
        z0 = (7.5, 2.5, -3.5, -9)[i]; pts = np.array([[14, 16, z0], [45, 16, z0 + (j[2] - z0) * 0.36], [72, 14, z0 + (j[2] - z0) * 0.7], [j[0] - 4, 11, j[2]]]); c, t = line(P, pts, 2.3)
        h += back * 0.62 * k * c * smooth((t - 0.12) / 0.4)
        # joint in the middle of the finger: a little wider at the back, a waist before and behind it
        j2 = J[f'{f}_02']; n2 = SEG[f][1][:, 1]; u2 = unit(SEG[f][0][:, 0] + SEG[f][1][:, 0]); d = P - j2; s = d @ u2
        up = smooth((N @ n2 + 0.2) / 0.7); fin = (np.linalg.norm(d - np.outer(s, u2), axis=1) < 15)
        h += fin * up * 0.45 * k * np.exp(-(s / 6.5) ** 2) - fin * 0.28 * np.exp(-((s - 13) / 6) ** 2) - fin * 0.28 * np.exp(-((s + 15) / 7) ** 2)
    h += back * 2.2 * k * bump(P, np.array([-15.0, 14, -17]), (np.array([1.0, 0, 0]), np.array([0, 0, 1.0])), (9, 8))  # end of the ulna
    # hollow between thumb and index at the back (snuffbox) and the ball of the thumb
    h -= smooth((N[:, 1] - 0.1) / 0.5) * 0.8 * k * bump(P, np.array([20.0, 6, 24]), (np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), np.array([0, 0, 1.0])), (9, 9, 8))
    return h
