"""Shared by the steps that bind the shoulders: how the shoulder girdle goes along with a hand, and the directions of the arm the binding is made for.
follow() and girdle() are copies of follow() and girdle() in src/game/animation/arms.ts with the numbers of GIRDLE and LIMIT there: whoever changes those has to
change them here and bind the figures again."""
import numpy as np
from lib import normalize
from relax import smooth

D = np.pi / 180; I3 = np.eye(3)


def frame(x, bend):
    """axes of a bone that points along x and bends towards `bend`"""
    x = normalize(x); z = normalize(np.cross(x, bend)); return np.stack([x, np.cross(z, x), z], 1)


def about(k, a):
    """turn by an angle about an axis"""
    k = normalize(k); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); return I3 * np.cos(a) + np.sin(a) * K + (1 - np.cos(a)) * np.outer(k, k)


def between(a, b, part=1.0):
    """the shortest turn from one direction to another, or a part of it"""
    a, b = normalize(a), normalize(b); k = np.cross(a, b); s = np.linalg.norm(k); return I3 if s < 1e-7 else about(k, np.arctan2(s, a @ b) * part)


ramp = lambda x, a, b: smooth(np.array((x - a) / (b - a)))


def follow(want, sg):
    """degrees by which the shoulder goes forwards and up; `want` is the hand as seen from the resting joint, in lengths of the arm"""
    far = max(1e-4, np.linalg.norm(want)); t = (want[1] / far + 0.3) / 1.3; x = want[0] * sg; up = 0 if far < 0.2 or t <= 0 else 30 * t * t * (3 - 2 * t) * min(1, far * 1.6)
    up -= 3 * max(0, -want[1] / far); out = min(1, far * 1.7)
    ahead = 27 * ramp(far, 0.5, 1.02) * max(0, want[2] / far) + 10 * max(0, -x / far) * out - 16 * max(0, -want[2] / far) * out; return float(ahead), float(up)


girdle = lambda ahead, up, sg: about([0, 1, 0], -sg * np.clip(ahead, -22, 34) * D) @ about([0, 0, 1], sg * np.clip(up, -8, 38) * D)
# what the arms do most: directions of upper arm and forearm as the chest sees them (outwards, up, forwards) and how much the pose counts
POSES = dict(
    hang=((0.06, -1, -0.03), (0.03, -0.97, 0.2), 2), guard=((0.3, -0.8, 0.5), (-0.35, 0.65, 0.65), 3), ready=((0.42, -0.86, 0.2), (-0.3, 0.5, 0.8), 2),
    straight=((0.02, -0.12, 1), (-0.05, -0.02, 1), 2), hook=((0.9, -0.15, 0.35), (-0.6, 0.05, 0.8), 1.5), side=((1, -0.02, 0.05), (1, 0, 0.1), 1),
    up=((0.42, 0.88, 0.2), (0.05, 1, 0.1), 0.8), folded=((0.05, -0.8, 0.6), (-0.95, 0.12, 0.3), 2), hip=((0.68, -0.7, -0.2), (-0.65, -0.5, 0.55), 2),
    back=((0.25, -0.8, -0.55), (0.1, -0.95, -0.25), 1), forward=((0.15, -0.66, 0.73), (-0.1, 0.1, 1), 2), slant=((0.25, 0.5, 0.83), (-0.1, 0.8, 0.6), 1),
)


def axis(A, C, s):
    """the frame of the relaxed upper arm: along, outwards, forwards"""
    q = A[s]; u = q['u']; out = C @ np.array([q['sg'], 0, 0.0]); out = normalize(out - (out @ u) * u); front = np.cross(u, out); fw = C @ np.array([0, 0, 1.0])
    front = front if front @ fw > 0 else -front; return q['a'], u, out, front


def new_bones(f, o):
    """the pose of the skeleton that belongs to the relaxed figure, as the game would put it"""
    B = {k: v.copy() for k, v in f.B.items()}; N = {n.get('name'): n for n in f.g.js['nodes']}; t = lambda b: np.array(N[b].get('translation', [0, 0, 0]), float); C = B['spine_03'][:3, :3]
    z = np.array([0, 0, 1.0]); A = {}
    for s, sg in (('l', 1), ('r', -1)):
        Ru, a, a2, Rf, b, b2 = o.T[s]; hand = B['hand_' + s][:3, 3]; c2 = (hand - b) @ Rf.T + b2; pc = B['clavicle_' + s][:3, 3]; d1, d2 = t('lowerarm_' + s), t('hand_' + s)
        L = np.linalg.norm(d1) + np.linalg.norm(d2); off = C.T @ (a2 - pc); base = off
        for _ in range(4): ah, up = follow((C.T @ (c2 - pc) - off) / L, sg); G = girdle(ah, up, sg); off = G.T @ base
        line = normalize(c2 - a2); out = (b2 - a2) - ((b2 - a2) @ line) * line; bu = np.eye(4); bu[:3, :3] = frame(b2 - a2, -out) @ frame(d1, z).T; bu[:3, 3] = a2
        assert np.abs(a2 + bu[:3, :3] @ d1 - b2).max() < 2e-4, 'the arm of the figure is not as long as its bones'
        B['clavicle_' + s][:3, :3] = C @ G
        for n in ('upperarm', 'shoulder_h', 'upperarm_t'): B[f'{n}_{s}'] = bu.copy()
        low = np.eye(4); low[:3, :3] = Rf; low[:3, 3] = b2 - Rf @ b
        for n in f.names:
            if n.endswith('_' + s) and (n[:-2] in ('lowerarm', 'elbow_h', 'lowerarm_t', 'hand') or n.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb')): B[n] = low @ B[n]
        A[s] = dict(sg=sg, off=off, old=t('upperarm_' + s), L=L, l1=np.linalg.norm(d1), l2=np.linalg.norm(d2), pc=pc, a=a2, b=b2, c=c2, u=normalize(b2 - a2), v=normalize(c2 - b2), G=G)
    return B, A, C


def pose(A, C, s, u, v):
    """transforms of collar bone, half-way bone and upper arm: a pair of turn and shift each"""
    q = A[s]; sg = q['sg']; m = np.array([sg, 1, 1]); u, v = C @ normalize(np.array(u) * m), C @ normalize(np.array(v) * m); pc = q['pc']
    hand = pc + C @ q['off'] + u * q['l1'] + v * q['l2']
    ah, up = follow((C.T @ (hand - pc) - q['off']) / q['L'], sg); K = C @ girdle(ah, up, sg) @ q['G'].T @ C.T; a = pc + K @ (q['a'] - pc); Rs = between(K @ q['u'], u)
    Rh = between(K @ q['u'], u, 0.5)
    return [(K, pc - K @ pc), (Rh @ K, a - Rh @ K @ q['a']), (Rs @ K, a - Rs @ K @ q['a'])], (ah, up)


def simplex(w):
    """nearest shares that are not negative and add up to one"""
    u = -np.sort(-w, 1); c = (np.cumsum(u, 1) - 1) / np.arange(1, w.shape[1] + 1); k = (u > c).sum(1) - 1; return np.maximum(w - c[np.arange(len(w)), k][:, None], 0)
