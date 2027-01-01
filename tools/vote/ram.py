"""
The ram of the "Hammelsprung" and the one who hangs on below it: out of the scan of an ancient statue, without its plinth, as light as the game needs it.

  python -I tools/vote/ram.py <site-packages with numpy, scipy, PIL> <scan.stl> <work> show       pictures of what has become of it
  python -I tools/vote/ram.py <site-packages with numpy, scipy, PIL> <scan.stl> <work> <assets>   ram.glb

The scan is in millimetres, z up, and it looks to -y. In the game it is in metres, y up, looks to +z and stands on 0. Every corner knows whose it is, how open to the sky it is, whether it lies in
a hollow or on a ridge (`_part`), and how much it goes with the front legs, the hind legs and the neck (`_bone`), see VoteLook.ts.
"""
import sys
sys.path.append(sys.argv[1]); sys.path.insert(0, __file__.replace('\\', '/').rsplit('/', 1)[0])
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from glb import write
from thin import normals, thin, tidy

SCAN, WORK, WHAT = Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4]; WORK.mkdir(parents=True, exist_ok=True)
soft = lambda v, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1))


def load():
    """The scan with its corners joined, the plinth taken away below the hooves and the cuts closed."""
    v = np.fromfile(SCAN, dtype=np.dtype([('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')]), offset=84)['v'].reshape(-1, 3); q = np.round((v - v.min(0)) * 500).astype(np.int64)
    _, one, back = np.unique((q[:, 0] << 42) | (q[:, 1] << 21) | q[:, 2], return_index=True, return_inverse=True); P, F, _ = tidy(v[one].astype(float), back.reshape(-1, 3)); N = normals(P, F)
    top = np.flatnonzero((N[:, 2] > .93) & (P[:, 2] > 105) & (P[:, 2] < 185))[::40]; d, i = cKDTree(P[top][:, :2]).query(P[:, :2], k=5, distance_upper_bound=260, workers=2); h = np.where(np.isfinite(d), P[np.r_[top, 0]][np.minimum(i, len(top)), 2], np.nan); ground = np.nanmedian(h, axis=1)
    low = P[:, 2] < np.where(np.isfinite(ground), ground, 190) + 10; F = F[~low[F].any(1)]; P, F, _ = tidy(P, F)
    _, part = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (len(P), len(P))), directed=False); P, F, _ = tidy(P, F[part[F[:, 0]] == np.bincount(part).argmax()])
    # every hole gets a lid
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); there = set(map(int, E[:, 0] * len(P) + E[:, 1])); rim = {int(b): int(a) for a, b in E if int(b) * len(P) + int(a) not in there}; lids, extra = [], []
    while rim:
        start = at = next(iter(rim)); loop = []
        while at in rim: loop.append(at); at = rim.pop(at)
        c = len(P) + len(extra); extra.append(P[loop].mean(0)); lids += [(a, b, c) for a, b in zip(loop, loop[1:] + loop[:1])]; print('lid', len(loop), extra[-1].round())
    return np.r_[P, extra], np.r_[F, lids]


# ---------- whose is it? Places on him and on the ram, as seen from both sides, and from there on up to the folds between them ----------
HIM = {1: ((330, 690), (380, 660), (430, 690), (420, 740), (480, 710), (360, 740), (400, 640), (460, 670), (485, 460), (505, 420), (520, 440), (545, 420), (565, 430), (545, 480), (550, 540), (560, 600), (560, 660), (540, 720), (500, 760), (530, 790), (560, 740), (620, 740), (660, 780), (700, 730), (700, 800), (640, 850),
               (600, 830), (580, 860), (680, 880), (750, 880), (740, 830), (500, 830), (780, 720), (800, 800), (830, 700), (850, 640), (860, 600), (880, 620), (840, 800), (870, 680), (900, 660), (920, 690), (950, 730), (980, 770), (1000, 800), (1010, 840), (980, 860), (1060, 830), (1090, 815), (1030, 830)),
       -1: ((700, 400), (720, 420), (745, 385), (775, 425), (715, 480), (700, 560), (690, 640), (700, 700), (680, 760), (730, 760), (780, 760), (720, 820), (800, 740), (845, 740), (580, 740), (600, 780), (570, 820), (600, 850), (560, 880), (660, 870), (740, 870), (620, 890), (500, 740), (490, 680), (500, 820), (430, 640), (440, 700),
            (450, 780), (390, 620), (380, 680), (460, 860), (340, 680), (300, 730), (250, 790), (230, 840), (190, 840), (130, 840), (250, 850))}
RAM = {1: ((700, 500), (900, 450), (1000, 600), (300, 550), (420, 560), (650, 620), (740, 640), (1000, 680), (1050, 700), (960, 620), (930, 600), (1040, 740), (1040, 900), (1040, 960), (1110, 900), (1190, 900), (350, 820), (240, 800), (230, 700), (360, 900), (250, 350), (340, 580), (450, 600), (480, 570), (470, 530), (620, 560), (600, 480), (500, 540), (640, 680),
               (800, 600), (460, 430), (520, 375), (600, 400), (1120, 800), (1130, 700)),
       -1: ((500, 500), (300, 450), (250, 550), (190, 600), (230, 680), (200, 700), (600, 660), (800, 650), (770, 600), (640, 560), (760, 520), (850, 680), (900, 700), (930, 800), (1030, 800), (170, 920), (240, 920), (90, 900), (560, 660), (520, 620), (680, 380), (660, 480), (810, 420), (800, 380), (170, 760), (460, 600), (330, 620))}
def whose(P, F, N):
    """1 where it is he: a walk from every corner ends sooner on his side or on the ram's, and it does not like to cross a fold."""
    tree, seeds = {}, {}
    for s in (1, -1):
        seen = np.flatnonzero(N[:, 0] * s > .15); tree[s] = (seen, cKDTree(P[seen][:, 1:]))
        for value, places in ((1, HIM[s]), (0, RAM[s])):
            for x, y in places:
                at = (s * (x - 640) / .62, 872 + (600 - y) / .62); near = np.array(tree[s][1].query_ball_point(at, 16), int); near = seen[near]
                if len(near): near = near[P[near, 0] * s > (P[near, 0] * s).max() - 25]; seeds.update({int(i): value for i in near})
    E = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0); a, b = E.T; way = P[b] - P[a]; long = np.linalg.norm(way, axis=1); fold = np.maximum(0, ((N[a] - N[b]) * way).sum(1) / long); w = np.exp(-7 * fold) / long + 1e-7
    n = len(P); A = coo_matrix((np.r_[w, w], (np.r_[a, b], np.r_[b, a])), (n, n)).tocsr(); L = diags(np.asarray(A.sum(1)).ravel()) - A; known = np.zeros(n, bool); value = np.zeros(n)
    for i, v in seeds.items(): known[i] = True; value[i] = v
    # nobody hangs on above the back, before the chest or below the hocks
    side, y, h = np.abs(P[:, 0]), P[:, 1], P[:, 2]; back = (h < 460) & (y > -240) & (y < 300); toes = (y > 680) & (y < 850) & (h > 440) & (h < 560) & (side > 165)
    far = ((h > 1215) | (y < -640) | (h < 440) | (y > 740)) & ~back & ~toes; known |= far | back; value[far] = 0; value[back] = 1
    free = ~known; value[free] = spsolve(L[free][:, free].tocsc(), -L[free][:, known] @ value[known]); return value


def sky(P, N, H, n=180, W=720, off=7.0):
    """How much of the sky every corner sees: the scan `H` is looked at from many sides, and who is not in front there is in its shadow."""
    k = np.arange(n) + .5; up = 1 - 1.25 * k / n; a = k * 2.399963; r = np.sqrt(np.maximum(0, 1 - up * up)); D = np.stack([r * np.cos(a), r * np.sin(a), up], 1); got, all_ = np.zeros(len(P)), np.zeros(len(P)); Q = P + N * off; mid = H.mean(0); size = np.ptp(H, axis=0).max() * 1.25
    for d in D:
        u = np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0]); u /= np.linalg.norm(u); v = np.cross(d, u); at = lambda X: (((X - mid) @ u / size + .5) * W).astype(int) * W + (((X - mid) @ v / size + .5) * W).astype(int)
        deep = np.full(W * W, -np.inf); np.maximum.at(deep, at(H), H @ d); c = np.maximum(0, N @ d); got += c * (Q @ d > deep[at(Q)] - 5); all_ += c
    return got / np.maximum(1e-9, all_)


def look(P, F, H, HN, tree):
    """What the scan knows about the corners of the light one."""
    _, i = tree.query(P, workers=2); N = HN[i].copy(); own = normals(P, F); odd = (N * own).sum(1) < .2; N[odd] = own[odd]; _, near = tree.query(P, k=160, distance_upper_bound=26, workers=2)
    ok = near < len(H); rel = ((H[np.minimum(near, len(H) - 1)] - P[:, None]) * N[:, None]).sum(2) * ok; hollow = rel.sum(1) / np.maximum(1, ok.sum(1)); return N, sky(P, N, H), np.clip(.5 + hollow / 9, 0, 1)


say = lambda *a: print(*a, flush=True)
cache, raw = WORK / 'ram.npz', WORK / 'scan.npz'
if not raw.exists(): P, F = load(); np.savez(raw, P=P, F=F)
if not cache.exists():
    z = np.load(raw); H, HF = z['P'], z['F']; say('scan', len(H), len(HF)); HN = normals(H, HF); tree = cKDTree(H); out = {}; P, F = H, HF
    for name, most in (('near', 34000), ('far', 5200)):
        P, F = thin(P, F, most, say); N, open_, hollow = look(P, F, H, HN, tree); out.update({f'{name}P': P, f'{name}F': F, f'{name}N': N, f'{name}O': open_, f'{name}H': hollow}); say(name, len(P), len(F))
    np.savez(cache, **out)
z = np.load(cache); him = None; meshes = []
for name in ('near', 'far'):
    P, F, N, O, H = (z[name + k] for k in 'PFNOH')
    if him is None: him = whose(P, F, N); first = cKDTree(P); mine = him
    else: d, i = first.query(P, k=3); w = 1 / (d + 1); mine = (him[i] * w).sum(1) / w.sum(1)
    mine = soft(mine, .42, .58); x, y, h = P.T
    # the legs move from the shoulder and the hip on, he holds on to the body, and only his feet go with the hind legs
    front = soft(h, 780, 470) * soft(y, -230, -350) * (1 - mine); hind = soft(h, 760, 470) * soft(y, 330, 560); neck = soft(h + .35 * -(y + 480), 1130, 1480) * soft(y, -250, -420)
    base = P[:, 2].min(); pos = np.stack([x - 20, h - base, -y], 1) / 1000; no = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1); part = np.stack([mine, O, H, 0 * O], 1); bone = np.stack([front, hind, neck, 0 * O], 1); meshes.append((name, pos, F, no, part, bone)); print(name, len(P), len(F), 'size', np.ptp(pos, axis=0).round(3), 'his', round(float(mine.mean()), 3))

if WHAT == 'show':
    from PIL import Image
    for name, P, F, N, part, bone in meshes:
        # every triangle as many dots, so that nothing is seen through
        r = np.random.default_rng(1); a = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1); t = r.choice(len(F), 1500000, p=a / a.sum()); u = r.random((len(t), 2)); u = np.where(u.sum(1, keepdims=True) > 1, 1 - u, u); k = np.c_[1 - u.sum(1), u]; mix = lambda A: (A[F[t]] * k[:, :, None]).sum(1); S, n, p, b = mix(P), mix(N), mix(part), mix(bone); rows = []
        for col in (lambda: (np.array([1, .7, .3]) * (1 - p[:, :1]) + np.array([.95, .95, 1]) * p[:, :1]) * (.25 + .75 * p[:, 1:2]) * (1.25 - .9 * p[:, 2:3]), lambda: np.c_[b[:, 0], b[:, 1], b[:, 2]] * .8 + .2):
            tiles = []
            for right, up in (((0, 0, -1), (0, 1, 0)), ((0, 0, 1), (0, 1, 0)), ((-.7, 0, -.7), (0, 1, 0)), ((0, 0, -1), (-1, 0, 0))):
                right, up = np.array(right, float), np.array(up, float); right /= np.linalg.norm(right); to = np.cross(right, up); W = 560; c = np.array([0, .8, 0]); px, py = ((S - c) @ right * 260 + W / 2).astype(int), (W / 2 - (S - c) @ up * 260).astype(int); o = np.argsort(S @ to); l = right * .5 + up * .8 + to * .6; l /= np.linalg.norm(l); im = np.zeros((W, W, 3)); im[np.clip(py[o], 0, W - 1), np.clip(px[o], 0, W - 1)] = (col() * (np.clip(n @ l, 0, 1) * .85 + .15)[:, None])[o]; tiles.append(im)
            rows.append(np.hstack(tiles))
        Image.fromarray((np.clip(np.vstack(rows), 0, 1) * 255).astype(np.uint8)).save(WORK / f'ram-{name}.png')
else:
    write(Path(WHAT) / 'ram.glb', [(name, dict(POSITION=P, NORMAL=N, _PART=part, _BONE=bone), F) for name, P, F, N, part, bone in meshes])
