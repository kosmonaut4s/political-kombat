"""Step 3a: turns raw landmarks into clean measurements by looking at the mesh itself.

Joints are centred in the limb, feet get a sole plane, the head gets an orientation.
Usage: measure.py <id>
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from lib import WORK, normalize

name = sys.argv[1]
d = np.load(f"{WORK}/{name}_mesh.npz")
V, F = d["V"].astype(np.float64), d["F"]
b = {k: np.array(v["p"]) for k, v in json.load(open(f"{WORK}/{name}_body.json")).items()}
hands = json.load(open(f"{WORK}/{name}_hands.json"))
face = np.array(json.load(open(f"{WORK}/{name}_face.json")))


def section(p, n, radius=0.16):
    """Closed outlines of the mesh in the plane through p: list of (centroid, area, contains p)."""
    n = normalize(n)
    x = normalize(np.cross(n, [0.3, 1, 0.2])); y = np.cross(n, x)
    near = np.linalg.norm(V[F[:, 0]] - p, axis=1) < radius
    f = F[near]
    s = (V[f] - p) @ n
    pos = s > 0
    f = f[(pos.sum(1) > 0) & (pos.sum(1) < 3)]; s = (V[f] - p) @ n
    ends, keys = [], []
    for a, c in ((0, 1), (1, 2), (2, 0)):
        cross = (s[:, a] > 0) != (s[:, c] > 0)
        t = np.where(cross, s[:, a] / np.where(cross, s[:, a] - s[:, c], 1), 0)
        q = V[f[:, a]] + (V[f[:, c]] - V[f[:, a]]) * t[:, None]
        lo, hi = np.minimum(f[:, a], f[:, c]), np.maximum(f[:, a], f[:, c])
        ends.append((cross, q, lo * len(V) + hi, s[:, a] > 0))
    # start: the edge that goes from + to -, end: from - to +  (consistent orientation)
    st = np.zeros((len(f), 3)); en = np.zeros((len(f), 3)); ks = np.zeros(len(f), np.int64); ke = np.zeros(len(f), np.int64)
    for cross, q, k, down in ends:
        i = cross & down; st[i] = q[i]; ks[i] = k[i]
        i = cross & ~down; en[i] = q[i]; ke[i] = k[i]
    u, inv = np.unique(np.concatenate([ks, ke]), return_inverse=True)
    m = len(f)
    _, lab = connected_components(coo_matrix((np.ones(m), (inv[:m], inv[m:])), shape=(len(u), len(u))), directed=False)
    out = []
    A = np.stack([(st - p) @ x, (st - p) @ y], 1); B = np.stack([(en - p) @ x, (en - p) @ y], 1)
    for l in np.unique(lab):
        i = lab[inv[:m]] == l
        if i.sum() < 20: continue
        c = A[i, 0] * B[i, 1] - B[i, 0] * A[i, 1]
        area = c.sum() / 2
        if abs(area) < 1e-4: continue
        g = ((A[i] + B[i]) * c[:, None]).sum(0) / (6 * area)
        ang = np.arctan2(c, (A[i] * B[i]).sum(1)).sum()
        gap = len(np.setdiff1d(ks[i], ke[i]))
        out.append((p + g[0] * x + g[1] * y, abs(area), abs(ang) > np.pi, gap))
    return out


def centre(p, n, amax, rounds=3):
    for _ in range(rounds):
        s = [q for q in section(p, n) if q[2] and q[3] <= 2 and q[1] < amax]
        if not s: return p, None
        q = min(s, key=lambda q: q[1])
        p = q[0]
    return p, q[1]


def axis(a, c, amax, lo, hi):
    """Centre line of a limb between two joints: point and direction, or None."""
    n, q = normalize(c - a), []
    for t in np.linspace(lo, hi, 6):
        p, area = centre(a + (c - a) * t, n, amax, 2)
        if area: q.append(p)
    if len(q) < 3: return None
    q = np.array(q); m = q.mean(0)
    e = np.linalg.svd(q - m)[2][0]
    return m, e * np.sign(e @ n)


def hinge(a, j, c, amax, ra, rc):
    """Joint of a bent limb: where the centre lines of its two halves meet. Falls back to the section for straight limbs."""
    A, C = axis(a, j, amax, *ra), axis(j, c, amax, *rc)
    bend = np.degrees(np.arccos(np.clip(normalize(j - a) @ normalize(c - j), -1, 1)))
    flat = centre(j, normalize(j - a) + normalize(c - j), amax * 1.6)[0]
    if A is None or C is None or bend < 25: return flat, bend, 0.0
    (p, u), (q, v) = A, C
    k = u @ v; w = p - q; den = 1 - k * k
    s_, t_ = (k * (v @ w) - u @ w) / den, (v @ w - k * (u @ w)) / den
    x = (p + s_ * u + q + t_ * v) / 2
    g = np.clip((bend - 25) / 30, 0, 1)
    x = flat * (1 - g) + x * g
    far = np.linalg.norm(x - j)
    if far > 0.05: x = j + (x - j) * 0.05 / far
    return x, bend, float(np.linalg.norm(p + s_ * u - q - t_ * v))


J, info = {}, {}
for s, S in (("l", "LEFT_"), ("r", "RIGHT_")):
    sh, el, wr, hip, kn, an = (b[S + k] for k in ("SHOULDER", "ELBOW", "WRIST", "HIP", "KNEE", "ANKLE"))
    h = [np.array(q["p"]) for q in hands[s]]
    # the hand detector sees the wrist more precisely than the body detector
    wr = h[0] if np.linalg.norm(h[0] - wr) < 0.08 else wr
    wr2, a2 = centre(wr, wr - el, 0.012)
    el2, ba, ga = hinge(sh, el, wr2, 0.022, (0.45, 0.8), (0.25, 0.8))
    kn2, bk, gk = hinge(hip, kn, an, 0.045, (0.5, 0.85), (0.2, 0.7))
    J.update({f"sh_{s}": sh, f"el_{s}": (el + el2) / 2, f"wr_{s}": wr2, f"hip_{s}": hip, f"kn_{s}": (kn + kn2) / 2, f"an_{s}": an})  # both estimates err in different ways
    info[s] = f"elbow bend {ba:.0f} moved {np.linalg.norm(el2 - el):.3f} gap {ga:.3f} | wrist moved {np.linalg.norm(wr2 - wr):.3f} area {a2 or 0:.4f} | knee bend {bk:.0f} moved {np.linalg.norm(kn2 - kn):.3f} gap {gk:.3f}"

# ---- feet: everything that touches the ground around the ankle
feet = {}
ground = V[:, 1].min()
for s, S in (("l", "LEFT_"), ("r", "RIGHT_")):
    an, heel, toe = J[f"an_{s}"], b[S + "HEEL"], b[S + "FOOT_INDEX"]
    dirn = toe - heel; dirn[1] = 0; dirn = normalize(dirn)
    side = np.array([dirn[2], 0, -dirn[0]])
    rel = V - an
    lo = V[:, 1] < an[1] - 0.02
    k = lo & (np.abs(rel @ side) < 0.09) & (rel @ dirn > -0.13) & (rel @ dirn < 0.3)
    q = V[k]
    for _ in range(3):  # direction of the shoe: main axis of its outline near the ground
        low = q[q[:, 1] < q[:, 1].min() + 0.03][:, [0, 2]]
        c = low.mean(0); w, e = np.linalg.eigh(np.cov((low - c).T)); ax = e[:, 1]
        if ax @ dirn[[0, 2]] < 0: ax = -ax
        dirn = np.array([ax[0], 0, ax[1]]); side = np.array([dirn[2], 0, -dirn[0]])
    a = q @ dirn; lat = q @ side
    back, front = a.min(), a.max()
    # lowest points along the shoe describe the sole
    bins = np.linspace(back, front, 25); prof = []
    for i in range(24):
        z = (a >= bins[i]) & (a < bins[i + 1])
        prof.append(q[z][:, 1].min() if z.any() else np.nan)
    prof = np.array(prof)
    heel_y, ball_y = np.nanmin(prof[1:6]), np.nanmin(prof[14:20])
    span = (front - back) * (16.5 - 3) / 24
    pitch = np.degrees(np.arctan2(heel_y - ball_y, span))
    mid = np.median(lat)
    feet[s] = dict(dir=dirn.tolist(), yaw=float(np.degrees(np.arctan2(dirn[0], dirn[2]))), pitch=float(pitch), back=float(back), front=float(front), lat=float(mid),
                   heel_y=float(heel_y), ball_y=float(ball_y), len=float(front - back), width=float(np.percentile(lat, 99) - np.percentile(lat, 1)), ankle_along=float(an @ dirn), ankle_lat=float(an @ side))

# ---- head
can = np.array([[float(x) for x in l.split()[1:4]] for l in open(f"{WORK}/canonical_face_model.obj") if l.startswith("v ")])
L = face[:468, :3]
w = 1 / (0.002 + face[:468, 3]) ** 2; w /= w.sum()
mc, ml = w @ can, w @ L
U_, S_, Vt = np.linalg.svd(((L - ml) * w[:, None]).T @ (can - mc))
R = U_ @ np.diag([1, 1, np.sign(np.linalg.det(U_ @ Vt))]) @ Vt
k = np.trace(R.T @ ((L - ml) * w[:, None]).T @ (can - mc)) / (w @ ((can - mc) ** 2).sum(1))
fit = (can - mc) @ R.T * k + ml
ear = (b["LEFT_EAR"] + b["RIGHT_EAR"]) / 2
up = R[:, 1]
head = V[(V - ear) @ up > -0.02]; head = head[np.linalg.norm(head - ear, axis=1) < 0.25]
top = ((head - ear) @ up).max()
eye = (L[[33, 133, 159, 145]].mean(0) + L[[263, 362, 386, 374]].mean(0)) / 2
out = dict(joints={k: v.tolist() for k, v in J.items()}, feet=feet, ground=float(ground),
           head=dict(R=R.tolist(), scale=float(k), ear=ear.tolist(), eye=eye.tolist(), top=float(top), err=float(np.sqrt((w[:, None] * (fit - L) ** 2).sum()))),
           hand={s: dict(size=float(np.linalg.norm(np.array(hands[s][9]["p"]) - np.array(hands[s][0]["p"])))) for s in "lr"})
json.dump(out, open(f"{WORK}/{name}_measure.json", "w"), indent=1)
D = lambda a, c: round(float(np.linalg.norm(J[a] - J[c])), 3)
yaw = np.degrees(np.arctan2(R[0, 2], R[2, 2])); pit = np.degrees(np.arcsin(-R[1, 2])); rol = np.degrees(np.arctan2(R[1, 0], R[1, 1]))
print(f"{name:9s} up {D('sh_l','el_l')}/{D('sh_r','el_r')} fore {D('el_l','wr_l')}/{D('el_r','wr_r')} th {D('hip_l','kn_l')}/{D('hip_r','kn_r')} calf {D('kn_l','an_l')}/{D('kn_r','an_r')} shw {D('sh_l','sh_r')} hipw {D('hip_l','hip_r')} hand {out['hand']['l']['size']:.3f}/{out['hand']['r']['size']:.3f}")
for s in "lr": print("          ", s, info[s])
if "-v" in sys.argv: print("           feet", {s: {k: round(v, 3) for k, v in f.items() if k in ("yaw", "pitch", "heel_y", "ball_y", "len", "width")} for s, f in feet.items()}, "ground", round(float(ground), 3))
print(f"           head yaw {yaw:.0f} pitch {pit:.0f} roll {rol:.0f} face scale {k:.4f} err {out['head']['err']:.4f} ear->top {top:.3f}")
