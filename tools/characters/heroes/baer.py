"""Balduin Baer: turns the body made by base.py into an upright brown bear in steel and writes helden/baer/baer_raw.glb.

blender -b -P tools/characters/heroes/baer.py -- <folder with base.glb> [render]

The pelt is one signed distance field: the inflated body, a neck, paws and the whole head, meshed and thinned out. The hands keep the mesh of the
body, or their fingers would grow together. Armour is grids thrown at the pelt from the inside, so that every plate has clean edges and a picture of
its own. All places are written as in the game: x to the left hand, y up, z forwards.
"""
import json, math, os, struct, sys
import bpy, bmesh
import numpy as np
import openvdb as vdb
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
DIR = ARGS[0]
R = np.random.default_rng(7)
A3 = lambda *v: np.array(v, float)

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def g2b(p): return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
def b2g(p): return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)
def lin(h): c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def normals(P, T):
    n = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], f)
    return unit(n)
def bvh(*parts):
    P, T, o = [], [], 0
    for p, t in parts: P.append(p); T.append(t + o); o += len(p)
    return BVHTree.FromPolygons(np.concatenate(P).tolist(), np.concatenate(T).tolist())

# ---------------------------------------------------------------- the body
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f"{DIR}/base.glb", bone_heuristic="BLENDER")
RIG = next(o for o in bpy.data.objects if o.type == "ARMATURE")
BONES = [b.name for b in RIG.data.bones]; BI = {n: i for i, n in enumerate(BONES)}
J = {b.name: b2g(np.array(RIG.matrix_world @ b.head_local)) for b in RIG.data.bones}

def load(o):
    me = o.data; n = len(me.vertices)
    bm = bmesh.new(); bm.from_mesh(me); bm.transform(o.matrix_world)
    d = bm.verts.layers.deform.verify()
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update()
    W = np.zeros((len(bm.verts), len(BONES))); names = [g.name for g in o.vertex_groups]
    for v in bm.verts:
        for g, w in v[d].items(): W[v.index, BI[names[g]]] = w
    P = b2g(np.array([v.co for v in bm.verts])); T = np.array([[v.index for v in f.verts] for f in bm.faces])
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bmesh.ops.triangulate(bm, faces=bm.faces)
    C = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    return P, T, W / np.maximum(W.sum(1, keepdims=True), 1e-9), C
SKIN = next(o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("m_skin"))
BP, BT, BW, BC = load(SKIN)
for o in [o for o in bpy.data.objects if o.type == "MESH"]: bpy.data.objects.remove(o)
H = J["head"]; print("Kopf", H.round(3), "Hoehe", BP[:, 1].max().round(3))

KD = KDTree(len(BP))
for i, p in enumerate(BP): KD.insert(p, i)
KD.balance()
def carried(P, k=5):
    W = np.zeros((len(P), len(BONES)))
    for i, p in enumerate(P):
        near = KD.find_n(p, k); w = np.array([1 / (d + .004) for _, _, d in near]); w /= w.sum()
        for (_, j, _), a in zip(near, w): W[i] += BW[j] * a
    return W

# ---------------------------------------------------------------- distance field
VOX = .004
LO = np.floor((BP.min(0) - .14) / VOX).astype(int); HI = np.ceil((np.maximum(BP.max(0), H + A3(.24, .32, .40)) + .06) / VOX).astype(int)
AX = [np.arange(LO[k], HI[k]) * VOX for k in range(3)]
g = vdb.FloatGrid.createLevelSetFromPolygons(BP.astype(np.float32), triangles=BC.astype(np.uint32), transform=vdb.createLinearTransform(VOX), halfWidth=20)
F = np.full(HI - LO, 20 * VOX, np.float32); g.copyToArray(F, ijk=tuple(int(v) for v in LO))
X, Y, Z = AX[0][:, None, None].astype(np.float32), AX[1][None, :, None].astype(np.float32), AX[2][None, None, :].astype(np.float32)

def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def at(c, r):
    s = tuple(slice(max(0, int((c[k] - r) / VOX) - LO[k]), max(0, int((c[k] + r) / VOX) - LO[k] + 1)) for k in range(3))
    return s, X[s[0]] - c[0], Y[:, s[1]] - c[1], Z[:, :, s[2]] - c[2]
def ball(c, r, k, cut=False, turn=None):
    """Ellipsoid, joined smoothly or (cut) taken away; turn = three axes in rows."""
    r = np.array(r, float); s, x, y, z = at(c, r.max() + k + .02)
    if turn is not None: x, y, z = [x * a[0] + y * a[1] + z * a[2] for a in np.array(turn)]
    q = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2); q2 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2)
    d = (q * (q - 1) / np.maximum(q2, 1e-6)).astype(np.float32)
    F[s] = -smin(-F[s], d, k) if cut else smin(F[s], d, k)
def rod(a, b, ra, rb, k, wide=1.0):
    """Capsule from a to b with two radii, wider in x if wanted."""
    a, b = np.array(a, float), np.array(b, float); c = (a + b) / 2; s, x, y, z = at(c, np.linalg.norm(b - a) / 2 + max(ra, rb) * max(1, wide) + k + .02)
    d = b - a; px, py, pz = x + c[0] - a[0], y + c[1] - a[1], z + c[2] - a[2]
    t = np.clip((px * d[0] + py * d[1] + pz * d[2]) / (d @ d), 0, 1)
    e = np.sqrt(((px - d[0] * t) / wide) ** 2 + (py - d[1] * t) ** 2 + (pz - d[2] * t) ** 2) - (ra + (rb - ra) * t)
    F[s] = smin(F[s], e.astype(np.float32), k)

PEL, SP3, NECK = J["pelvis"], J["spine_03"], J["neck_01"]; KNEE, FOOT = J["calf_l"], J["foot_l"]
crotch = J["thigh_l"][1] - .06
F -= (.018 * (1 - .85 * ss(.10, .03, np.abs(X)) * ss(crotch + .10, crotch, Y))).astype(np.float32)
F[:] = np.maximum(F, Y - (NECK[1] + .02))                                  # the head of the human goes
# the mass of a bear: barrel, belly, hump, thick arms and legs
ball(A3(0, SP3[1] + .13, SP3[2] + .015), (.245, .21, .185), .10)
ball(A3(0, PEL[1] + .13, PEL[2] + .045), (.215, .19, .185), .10)
ball(A3(0, NECK[1] - .07, NECK[2] - .085), (.20, .15, .115), .10)
for sx in (1, -1):
    m = A3(sx, 1, 1); sh, e, hd, th = J["upperarm_l"] * m, J["lowerarm_l"] * m, J["hand_l"] * m, J["thigh_l"] * m; kn = KNEE * m
    ball(sh + A3(-sx * .015, .015, -.005), (.122, .115, .118), .07)
    rod(sh, e, .092, .078, .05); rod(e + (hd - e) * .08, hd, .080, .060, .04)
    rod(th + A3(sx * .025, -.05, 0), kn + A3(0, .02, 0), .112, .090, .05); rod(kn + A3(0, -.03, -.018), FOOT * m + A3(0, .10, -.005), .092, .070, .05)
    d = unit(hd - e); s, x, y, z = at(hd, .27)
    F[s] = np.maximum(F[s], (x * d[0] + y * d[1] + z * d[2] + .012).astype(np.float32))   # hands keep their own mesh
    # paws
    f, b = FOOT * m, J["ball_l"] * m; s, x, y, z = at(f - A3(0, .03, 0), .3); F[s] = np.maximum(F[s], (.03 - y).astype(np.float32))
    rod(f + A3(0, .06, 0), f + A3(0, -.010, -.012), .076, .070, .04)
    rod(f + A3(0, -.018, -.03), b + A3(sx * .008, .044, .0), .062, .060, .03, 1.3)
    ball(b + A3(sx * .010, .044, .020), (.100, .056, .078), .03)
    for i in range(5): ball(b + A3(sx * (.010 + (i - 2) * .041), .032, .088 - .010 * abs(i - 1.6) ** 1.5), (.028, .032, .040), .010)
F[:] = np.maximum(F, .002 - Y)

# the head in its own measure, seen from its joint
HS = 1.2
h = lambda *v: H + HS * A3(*v)
def hb(c, r, k, **o): ball(h(*c), HS * A3(*r), HS * k, **o)
def hr(a, b, ra, rb, k, wide=1.0): rod(h(*a), h(*b), HS * ra, HS * rb, HS * k, wide)
rod(A3(0, NECK[1] - .09, NECK[2] - .02), h(0, .01, -.01), .175, .148, .09, 1.1)
hb((0, .095, .010), (.130, .106, .136), .05)
hb((0, .118, .078), (.082, .046, .064), .04)
for sx in (1, -1): hb((sx * .084, .036, .036), (.070, .082, .088), .045)
hr((0, .066, .10), (0, .044, .238), .062, .042, .05, 1.18)
hb((0, .054, .252), (.038, .030, .022), .022)
for sx in (1, -1): hb((sx * .027, .028, .205), (.033, .031, .056), .022)
hr((0, -.008, .05), (0, -.014, .195), .050, .029, .022, 1.12)
hb((0, -.018, .204), (.031, .022, .026), .018)
hr((0, -.01, .03), (0, -.08, -.02), .092, .11, .06)
EAR, EYE, ER = A3(.108, .190, -.022), A3(.049, .090, 0), .0128
for sx in (1, -1):
    out = unit(A3(sx * .45, .1, .9)); up = unit(A3(sx * .45, 1, 0)); up = unit(up - out * (up @ out)); side = np.cross(up, out)
    hb((sx * EAR[0], EAR[1], EAR[2]), (.043, .043, .022), .022, turn=(side, up, out))
    hb(A3(sx * EAR[0], EAR[1] + .004, EAR[2]) + out * .019, (.029, .029, .016), .008, cut=True, turn=(side, up, out))
# eyes sit in the surface as it is now
def front(x, y):
    i, j = int(round(x / VOX)) - LO[0], int(round(y / VOX)) - LO[1]; col = F[i, j]; k = np.nonzero(col < 0)[0].max()
    return (k + LO[2] + col[k] / (col[k] - col[k + 1])) * VOX
EYE[2] = (front(*h(*EYE)[:2]) - H[2]) / HS - .008; print("Auge", EYE.round(3))
for sx in (1, -1):
    hb((sx * EYE[0], EYE[1], EYE[2] + .010), (.019, .015, .015), .014, cut=True)
    hb((sx * (EYE[0] - .002), EYE[1] + .025, EYE[2] - .008), (.026, .011, .017), .024)
# mouth: a slit between the lips, a room behind it
CORNER = .092
lips = lambda z: -.008 + .014 * ss(.14, CORNER - .01, z) + .006 * ss(.19, .24, z)
s, x, y, z = at(h(0, .01, .16), .13); x, yy, zz = x / HS, y / HS + .01, z / HS + .16
slit = np.maximum(np.maximum(np.abs(yy - lips(zz)) - .0026, CORNER - zz), np.abs(x) - .062)
room = np.sqrt((x / .034) ** 2 + ((yy + .004) / .022) ** 2 + ((zz - .152) / .066) ** 2); room = (room - 1) * .022
F[s] = np.maximum(F[s], -HS * smin(slit, room, .006).astype(np.float32))

g = vdb.FloatGrid(); g.copyFromArray(F, ijk=tuple(int(v) for v in LO)); g.transform = vdb.createLinearTransform(VOX)
PP, PQ = g.convertToQuads(0.0); PP = PP.astype(float); PT = np.concatenate([PQ[:, [0, 1, 2]], PQ[:, [0, 2, 3]]]).astype(int)
if (np.cross(PP[PT[:, 1]] - PP[PT[:, 0]], PP[PT[:, 2]] - PP[PT[:, 0]]) * PP[PT[:, 0]]).sum() < 0: PT = PT[:, ::-1]
print("Feld", F.shape, "Netz", len(PT)); del F, g

def thin(P, T, zones):
    """Collapses edges until every zone (test on the middle of a face) has its number of triangles."""
    me = bpy.data.meshes.new("t"); me.from_pydata(P.tolist(), [], T.tolist()); o = bpy.data.objects.new("t", me); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    # crumbs that the field may have left
    bm = bmesh.new(); bm.from_mesh(me); seen, best = set(), []
    for v in bm.verts:
        if v.index in seen: continue
        isle, todo = [], [v]; seen.add(v.index)
        while todo:
            a = todo.pop(); isle.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen: seen.add(b.index); todo.append(b)
        best.append(isle)
    best.sort(key=len)
    for isle in [b for b in best if len(b) < 200]: bmesh.ops.delete(bm, geom=isle, context="VERTS")
    bm.to_mesh(me); bm.free()
    for test, count in zones:
        c = np.zeros(len(me.polygons) * 3); me.polygons.foreach_get("center", c); sel = test(c.reshape(-1, 3))
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_mode(type="FACE"); bpy.ops.mesh.select_all(action="DESELECT"); bpy.ops.object.mode_set(mode="OBJECT")
        me.polygons.foreach_set("select", sel); bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.decimate(ratio=min(1, count / max(1, sel.sum())), use_symmetry=False); bpy.ops.object.mode_set(mode="OBJECT")
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    P = np.array([v.co for v in bm.verts]); T = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free(); bpy.data.objects.remove(o)
    if (np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]) * P[T[:, 0]]).sum() < 0: T = T[:, ::-1]
    return P, T
face = lambda c: (c[:, 1] - H[1]) + .6 * (c[:, 2] - H[2]) > .0
PP, PT = thin(PP, PT, [(lambda c: ~face(c), 5600), (face, 5000)])
PW = carried(PP)

# hands: the mesh of the body, a little thicker
nb = normals(BP, BT); keep = np.zeros(len(BP), bool)
for s in "lr":
    a, b = J[f"lowerarm_{s}"], J[f"hand_{s}"]; d = unit(b - a); keep |= ((BP - b) @ d > -.03) & (np.linalg.norm(BP - b, axis=1) < .28) & (BP[:, 0] * a[0] > 0) & (np.abs(BP[:, 0]) > .25)
fingers = BW[:, [BI[n] for n in BONES if n[-4:-2].isdigit() or "_0" in n and n.split("_")[0] in ("thumb", "index", "middle", "ring", "pinky")]].sum(1)
t = BT[keep[BT].all(1)]; used = np.unique(t); re = np.full(len(BP), -1); re[used] = np.arange(len(used))
HP, HT, HW = BP[used] + nb[used] * (.012 - .0065 * fingers[used])[:, None], re[t], None
HP, HT = thin(HP, HT, [(lambda c: c[:, 0] > -9, 2900)]) ; HW = carried(HP, 2)
print("Pelz", len(PT), "Haende", len(HT))

# the neck belongs to the head as far as the muzzle reaches
sdir = unit(A3(0, .85, .55)); up = ss(.02, .13, (PP - NECK) @ sdir) * (PP[:, 1] > NECK[1] - .12)
PW *= (1 - up)[:, None]; PW[:, BI["head"]] += up
edge = np.unique(np.sort(np.concatenate([PT[:, [0, 1]], PT[:, [1, 2]], PT[:, [2, 0]]]), 1), axis=0)
def soften(W, n):
    for _ in range(n):
        s, c = np.zeros_like(W), np.zeros(len(W))
        np.add.at(s, edge[:, 0], W[edge[:, 1]]); np.add.at(s, edge[:, 1], W[edge[:, 0]]); np.add.at(c, edge[:, 0], 1); np.add.at(c, edge[:, 1], 1)
        W = .5 * W + .5 * s / np.maximum(c, 1)[:, None]
    return W
PW = soften(PW, 5)

# ---------------------------------------------------------------- the face moves
HINGE = h(0, .012, .035)
def turned(P, deg, o=HINGE):
    a = math.radians(deg); y, z = P[:, 1] - o[1], P[:, 2] - o[2]
    return np.stack([P[:, 0], o[1] + y * math.cos(a) - z * math.sin(a), o[2] + y * math.sin(a) + z * math.cos(a)], 1)
def jaw(P):
    q = (P - H) / HS; low = lips(q[:, 2]) - q[:, 1]; soft = .003 + .035 * ss(CORNER + .02, CORNER - .03, q[:, 2])
    return ss(-soft, soft, low) * ss(.02, .10, q[:, 2]) * ss(-.13, -.06, q[:, 1])
def opened(P, deg, w=None): w = jaw(P) if w is None else w; return P + (turned(P, deg) - P) * w[:, None]
def bump(P, c, r): return np.exp(-((((P - H) / HS - np.array(c)) / np.array(r)) ** 2).sum(1))
def keys(P, w=None):
    """Position of every point of the head for the five shape keys. `w`: how much of the jaw it is, if it cannot be read from its place."""
    on = ((P[:, 1] > NECK[1] - .02) & (np.linalg.norm(P - H, axis=1) < .50)).astype(float)[:, None]; mv = {}
    brow = lambda s, c=.040: bump(P, (c * s, EYE[1] + .030, EYE[2]), (.030, .022, .04)); lip = lambda s: bump(P, (.040 * s, .022, .175), (.024, .020, .050)) * (1 - (jaw(P) if w is None else w)); mouth = lambda s: bump(P, (.056 * s, .010, .095), (.030, .030, .04))
    L, Q = brow(1), brow(-1)
    mv["angry"] = (L + Q)[:, None] * A3(0, -.011, .004) - (L - Q)[:, None] * A3(.005, 0, 0) + (lip(1) + lip(-1))[:, None] * A3(0, .011, .002)
    mv["pain"] = (L + Q)[:, None] * A3(0, -.006, 0) + (lip(1) + lip(-1))[:, None] * A3(0, .008, 0) + (opened(P, 9, w) - P)
    mv["smile"] = (mouth(1) + mouth(-1))[:, None] * A3(0, .013, -.006) + ((mouth(1) - mouth(-1))[:, None] * A3(.006, 0, 0)) + (opened(P, 3, w) - P)
    mv["blink"] = np.zeros_like(P)
    mv["open"] = opened(P, 24, w) - P
    return {k: P + v * on for k, v in mv.items()}

# ---------------------------------------------------------------- parts
class Part:
    def __init__(s): s.P, s.T, s.UV, s.C, s.N, s.W, s.K, s.S = [], [], [], [], [], [], [], []; s.n = 0
    def add(s, P, T, uv, W, col=(1, 1, 1), N=None, K=None, sway=None):
        """uv for every vertex or for every corner; W a table or {bone: share}."""
        P, T = np.asarray(P, float), np.asarray(T, int)
        if isinstance(W, dict): w = np.zeros((len(P), len(BONES))); [w.__setitem__((slice(None), BI[b]), v) for b, v in W.items()]; W = w
        uv = np.asarray(uv, float); s.UV.append(uv[T] if uv.ndim == 2 else uv)
        s.P.append(P); s.T.append(T + s.n); s.n += len(P); s.W.append(W); s.N.append(normals(P, T) if N is None else N)
        c = np.ones((len(P), 4)); c[:, :3] = col; s.C.append(c); s.K.append(K or {}); s.S.append(np.zeros(len(P)) if sway is None else sway)
    def done(s):
        for k in "P T UV C N W S".split(): setattr(s, k, np.concatenate(getattr(s, k)))
        names = [k for k in ("angry", "pain", "smile", "blink", "open") if any(k in d for d in s.K)]
        out = {k: s.P.copy() for k in names}; o = 0
        for d in s.K:
            n = len(next(iter(d.values()))) if d else None
            if d:
                for k in names: out[k][s.at[id(d)]:s.at[id(d)] + n] = d[k]
        s.K = out; return s
def finish(p):
    o = 0; p.at = {}
    for P, d in zip(p.P, p.K): p.at[id(d)] = o; o += len(P)
    return p.done()

# ---------------------------------------------------------------- armour: grids thrown at the pelt from the inside
SHAPE = bvh((PP, PT))
ATLAS = 1024
RECT = {"breast": (0, 512, 512, 512), "spine": (512, 768, 256, 256), "lame": (0, 256, 512, 256), "bracer": (512, 512, 512, 256), "belt": (0, 160, 1024, 96), "strap": (0, 96, 1024, 64), "buckle": (768, 768, 256, 256), "gold": (0, 0, 96, 96)}
def shoot(O, D, far=.45):
    r = np.full(O.shape[:2], np.nan)
    for i in np.ndindex(r.shape):
        hit = SHAPE.ray_cast(Vector(O[i]), Vector(D[i]), far)
        if hit[0] is not None: r[i] = hit[3]
    return r
def blur(r, n, loop):
    for _ in range(n):
        q = np.pad(r, 1, mode="edge")
        if loop: q[1:-1, 0], q[1:-1, -1] = r[:, -2], r[:, 1]
        r = (q[1:-1, 1:-1] * 2 + q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) / 6
    return r
def plate(part, rect, ray, nu, nv, W, off=.010, thick=.009, soft=3, flare=None, loop=False, bevel=.03, tight=False, far=.45):
    """ray(u, v) gives start and direction for points of a grid; the plate lies `off` above what the rays hit."""
    ring = lambda n, b: np.concatenate([[0, 0], b + (1 - 2 * b) * np.linspace(0, 1, n + 1), [1, 1]])
    us = np.linspace(0, 1, nu + 1) if loop else ring(nu, bevel); vs = ring(nv, bevel * 1.4)
    deep = lambda n, l: np.zeros(n) if l else np.minimum(np.arange(n), np.arange(n)[::-1]).clip(0, 2)
    du, dv = deep(len(us), loop), deep(len(vs), False); lvl = np.minimum(np.full(len(us), 2) if loop else du, 9)[None, :]; lvl = np.minimum(lvl, dv[:, None])
    V, U = np.meshgrid(vs, us, indexing="ij"); O, D = ray(U, V); D = unit(D); r = shoot(O, D, far)
    if np.isnan(r).any(): r = np.where(np.isnan(r), np.nanmedian(r), r)
    q = blur(r, soft, loop); r = q if tight else blur(np.maximum(q, r - .004), 1, loop)
    if loop: r[:, -1] = r[:, 0]
    r = r + off + (flare(U, V) if flare else 0) - np.where(lvl == 0, thick, np.where(lvl == 1, .0026, 0))
    P = O + D * r[..., None]; n, m = r.shape
    i = (np.arange(n - 1)[:, None] * m + np.arange(m - 1)[None]).ravel(); T = np.concatenate([np.stack([i, i + 1, i + m + 1], 1), np.stack([i, i + m + 1, i + m], 1)])
    Q = P.reshape(-1, 3); N = normals(Q, T)
    if (N * D.reshape(-1, 3)).sum() < 0: T = T[:, ::-1]; N = -N
    N = N.reshape(n, m, 3)
    if loop: N[:, 0] = N[:, -1] = unit(N[:, 0] + N[:, -1])
    x, y, w, h_ = RECT[rect]; uv = np.stack([(x + 2 + U * (w - 4)) / ATLAS, (y + 2 + V * (h_ - 4)) / ATLAS], -1)
    part.add(Q, T, uv.reshape(-1, 2), W, N=N.reshape(-1, 3))
    return P

ARM = Part()
round_ = lambda th: np.stack([np.sin(th), np.zeros_like(th), np.cos(th)], -1)
top, low = NECK[1] - .075, J["spine_02"][1] + .045
def chest(U, V):
    v = V; wide = np.interp(v, [0, .25, .55, .8, 1], [.72, .98, 1.10, .84, .50]); th = (U - .5) * 2 * wide
    y = low - .035 * np.cos(np.clip(th, -1.5, 1.5) * 1.6) * (1 - v) + (top - low) * v - .045 * np.cos(th * 2.2).clip(0) * v ** 3
    return np.stack([0 * th, y, 0 * th + SP3[2] + .01], -1), round_(th) + A3(0, .10, 0) * (v - .3)[..., None]
plate(ARM, "breast", chest, 26, 16, {"spine_03": .72, "spine_02": .28}, off=.016, thick=.014, soft=6, flare=lambda U, V: .010 * ss(.86, 1, V) + .012 * np.exp(-((U - .5) / .05) ** 2) * ss(1, .6, V))
# plates down the spine, each on its own bone
SPINE = [("spine_03", NECK[1] - .055), ("spine_03", NECK[1] - .135), ("spine_03", NECK[1] - .215), ("spine_02", 0), ("spine_01", 0)]
y0, y1 = NECK[1] - .03, PEL[1] + .10; step = (y0 - y1) / 5
for i in range(5):
    a, b = y0 - step * (i + 1) - .012, y0 - step * i + .004; w = [.50, .47, .43, .40, .38][i]
    bone = [{"spine_03": 1}, {"spine_03": 1}, {"spine_03": 1}, {"spine_03": .4, "spine_02": .6}, {"spine_01": .7, "spine_02": .3}][i]
    def ray(U, V, a=a, b=b, w=w):
        th = math.pi + (U - .5) * 2 * w * (1 - .35 * (1 - V) ** 2); return np.stack([0 * U, a + (b - a) * V - .012 * np.cos((U - .5) * math.pi), 0 * U + SP3[2]], -1), round_(th)
    plate(ARM, "spine", ray, 8, 5, bone, off=.012, thick=.012, soft=4, flare=lambda U, V: .018 * np.exp(-((U - .5) / .14) ** 2) + .014 * (1 - V), bevel=.06)
# a strap around the ribs, from plate to plate
yr = low + .075
for sx in (1, -1):
    def ray(U, V, sx=sx):
        th = sx * (.72 + U * (math.pi - .98)); return np.stack([0 * U, yr + (V - .5) * .052 + .02 * np.sin(U * math.pi), 0 * U + SP3[2]], -1), round_(th)
    plate(ARM, "strap", ray, 14, 2, {"spine_03": .75, "spine_02": .25}, off=.005, thick=.012, soft=5, bevel=.02, tight=True)
# belt
def waist(U, V):
    th = U * 2 * math.pi + math.pi; return np.stack([0 * U, PEL[1] + .055 + (V - .5) * .078 - .012 * np.cos(th), 0 * U + PEL[2] + .01], -1), round_(th)
BELT = plate(ARM, "belt", waist, 40, 3, {"pelvis": .8, "spine_01": .2}, off=.015, thick=.016, soft=4, loop=True, bevel=.05)
# bracers
def frame(a, b, ref): d = unit(b - a); u = unit(ref - d * (ref @ d)); return d, u, np.cross(d, u)
for s in "lr":
    a, b = J[f"lowerarm_{s}"], J[f"hand_{s}"]; L = np.linalg.norm(b - a); d, u, w = frame(a, b, A3(0, 1, 0))
    def ray(U, V):
        th = U * 2 * math.pi + math.pi; return a + d * (L * (.30 + .70 * V) + .012 * V)[..., None], u * np.cos(th)[..., None] + w * np.sin(th)[..., None]
    plate(ARM, "bracer", ray, 22, 8, {f"lowerarm_{s}": 1}, off=.007, thick=.012, soft=5, loop=True, bevel=.035, flare=lambda U, V: .012 * ss(.16, 0, V) + .003 * ss(.86, 1, V) + .006 * np.exp(-((V - .45) / .05) ** 2))
# pauldron on the left: three lames, the upper one with a high edge towards the neck
S = J["upperarm_l"]; d, u, w = frame(S, J["lowerarm_l"], A3(1, 1, 0)); C = S - d * .01
for i, (p0, p1, half, o, W) in enumerate([(-.74, .22, 1.25, .030, {"clavicle_l": .55, "upperarm_l": .45}), (.10, .62, 1.18, .022, {"clavicle_l": .25, "upperarm_l": .75}), (.50, .98, 1.08, .014, {"clavicle_l": .1, "upperarm_l": .9})]):
    def ray(U, V):
        ps = p1 + (p0 - p1) * V; ph = (U - .5) * 2 * half * (1 - .22 * V * (i == 0)); k = np.cos(ps)
        return np.broadcast_to(C, U.shape + (3,)), (u * np.cos(ph)[..., None] + w * np.sin(ph)[..., None]) * k[..., None] + d * np.sin(ps)[..., None]
    plate(ARM, "lame", ray, 20, 9 if i == 0 else 5, W, off=o, thick=.012, soft=16 if i == 0 else 8, far=.19, flare=(lambda U, V: .034 * ss(.72, 1, V) ** 1.5 + .006 * ss(.1, 0, V)) if i == 0 else (lambda U, V: .008 * ss(.2, 0, V)), bevel=.03)
# buckle with the mural crown
F0 = np.array(BELT[len(BELT) // 2, np.argmin(np.abs(BELT[len(BELT) // 2, :, 0]) + (BELT[len(BELT) // 2, :, 2] < 0))]); F0[0] = 0
def box(part, c, half, W, rect="gold", bev=.0016):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2)
    for v in bm.verts: v.co = Vector((v.co.x * half[0], v.co.y * half[1], v.co.z * half[2]))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=1, affect="EDGES"); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    P = np.array([v.co for v in bm.verts]); T = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    x, y, w, h_ = RECT[rect]; uv = np.stack([(x + w * (.5 + .4 * P[:, 0] / .06)) / ATLAS, (y + h_ * (.5 + .4 * P[:, 1] / .06)) / ATLAS], 1)
    part.add(P + c, T, uv, W, N=unit(normals(P, T)))
belt_w = {"pelvis": .8, "spine_01": .2}
n = 28; an = np.linspace(0, 2 * math.pi, n, endpoint=False); disc = [(0, .012), (.045, .012), (.058, .0135), (.062, .010), (.063, -.012)]
P = [A3(0, 0, .012)]; uv = [(.5, .5)]
for r, z in disc[1:]:
    for t in an: k = 1 - .10 * abs(math.sin(2 * t)); P.append(A3(math.sin(t) * r * k * 1.05, math.cos(t) * r * k, z)); uv.append((.5 + .49 * math.sin(t) * r / .063, .5 + .49 * math.cos(t) * r / .063))
T = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
for k in range(len(disc) - 2):
    for i in range(n): p, q = 1 + k * n + i, 1 + k * n + (i + 1) % n; T += [(p, q, q + n), (p, q + n, p + n)]
x, y, w, h_ = RECT["buckle"]; P, T = np.array(P), np.array(T); N = normals(P, T)
if N[0, 2] < 0: T, N = T[:, ::-1], -N
ARM.add(P + F0, T, np.array([((x + a * w) / ATLAS, (y + b * h_) / ATLAS) for a, b in uv]), belt_w, N=N)
crown = F0 + A3(0, -.004, .016)
box(ARM, crown + A3(0, -.018, 0), (.034, .0085, .007), belt_w)
for x in (-.026, 0, .026):
    tall = .017 if x == 0 else .012; box(ARM, crown + A3(x, -.010 + tall, 0), (.0085, tall, .006), belt_w)
    for k in (-1, 0, 1): box(ARM, crown + A3(x + k * .0075, -.010 + 2 * tall + .003, 0), (.0024, .0045, .007), belt_w, bev=.0008)
print("Panzer", sum(len(t) for t in ARM.T))


# ---------------------------------------------------------------- what is wet or of horn: nose, mouth, tongue, teeth, claws, pads
WET, EYES = Part(), Part()
def globe(c, r, nu, nv, turn=np.eye(3), shape=None):
    """Sphere with its poles along the third axis of `turn`; `shape` changes the points of the unit sphere."""
    U, V = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); a, b = U * 2 * math.pi, V * math.pi
    q = np.stack([np.sin(b) * np.sin(a), np.sin(b) * np.cos(a), np.cos(b)], -1).reshape(-1, 3)
    if shape: q = shape(q)
    P = np.asarray(c) + (q * np.array(r)) @ np.array(turn); m = nu + 1; i = (np.arange(nv)[:, None] * m + np.arange(nu)[None]).ravel()
    T = np.concatenate([np.stack([i, i + m, i + m + 1], 1), np.stack([i, i + m + 1, i + 1], 1)]); N = normals(P, T).reshape(nv + 1, m, 3)
    N[:, 0] = N[:, -1] = unit(N[:, 0] + N[:, -1]); N[0] = unit(N[1].mean(0)); N[-1] = unit(N[-2].mean(0)); N = N.reshape(-1, 3)
    if (N * (P - c)).sum() < 0: T, N = T[:, ::-1], -N
    area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
    return P, T[area > 1e-12], np.stack([U, V], -1).reshape(-1, 2), N
def horn(a, d, bend, long, r, sides=7, rings=5):
    """Curved claw or tooth from a along d, bent towards `bend`."""
    d = unit(d); bend = unit(bend - d * (bend @ d)); side = np.cross(d, bend); t = np.linspace(0, 1, rings + 1); P = []
    for k in t:
        c = a + d * long * k * (1 - .22 * k) + bend * long * .42 * k * k; q = r * (1 - k) ** .75 + .0004; fw = unit(d * (1 - .44 * k) + bend * .84 * k); o = np.cross(side, fw)
        for j in range(sides + 1): b = 2 * math.pi * j / sides; P.append(c + side * math.cos(b) * q * .8 + o * math.sin(b) * q)
    P = np.array(P); m = sides + 1; i = (np.arange(rings)[:, None] * m + np.arange(sides)[None]).ravel(); T = np.concatenate([np.stack([i, i + 1, i + m + 1], 1), np.stack([i, i + m + 1, i + m], 1)]); N = normals(P, T).reshape(-1, m, 3)
    N[:, 0] = N[:, -1] = unit(N[:, 0] + N[:, -1]); N = N.reshape(-1, 3); ax = a + d * long * .4
    if (N * (P - ax)).sum() < 0: T, N = T[:, ::-1], -N
    return P, T, np.stack([np.tile(np.linspace(0, 1, m), rings + 1), np.repeat(t, m)], 1), N, np.repeat(t, m)
def wet(o, W, col, jawed=0, only=False):
    P, T, uv, N = o[:4]; P = opened(P, -1.5, np.full(len(P), float(jawed))); WET.add(P, T, uv * .2, W, col, N, keys(P, np.full(len(P), float(jawed))))
HEAD = {"head": 1}
def nose(q):
    q = q.copy(); x, y, z = q.T; f = z.clip(0)
    q[:, 0] *= 1 + .16 * y; q[:, 2] -= .30 * np.exp(-(((np.abs(x) - .47) / .17) ** 2 + ((y - .02) / .22) ** 2)) * (z > 0) + .10 * np.exp(-(x / .08) ** 2) * ss(.1, -.2, y) * f; q[:, 1] -= .10 * f; return q
wet(globe(h(0, .062, .272), HS * A3(.031, .0225, .020), 30, 18, shape=nose), HEAD, lin("#141012"))
tongue = lambda q: np.stack([q[:, 0], q[:, 1] * .8 - .25 * np.exp(-(q[:, 0] / .3) ** 2) * (q[:, 1] > 0), q[:, 2]], 1)
wet(globe(h(0, -.020, .142), HS * A3(.021, .008, .052), 12, 8, shape=tongue), HEAD, lin("#b5525a"), 1)
IVORY = lin("#e9dcbc")
for sx in (1, -1):
    wet(horn(h(sx * .0255, lips(.214) + .008, .212), A3(sx * .05, -1, .12), A3(0, 0, -1), HS * .021, HS * .0052), HEAD, IVORY)
    wet(horn(h(sx * .0195, lips(.206) - .012, .212), A3(sx * .10, 1, .10), A3(0, 0, -1), HS * .017, HS * .0046), HEAD, IVORY, 1)
    for k in range(3): wet(horn(h(sx * (.004 + .0062 * k), lips(.232) + .007, .222 - .003 * k), A3(0, -1, .1), A3(0, 0, -1), HS * .0075, HS * .0034, 5, 2), HEAD, IVORY); wet(horn(h(sx * (.003 + .0052 * k), lips(.225) - .011, .214 - .003 * k), A3(0, 1, .1), A3(0, 0, -1), HS * .0065, HS * .0029, 5, 2), HEAD, IVORY, 1)
    for k in range(4): z = .180 - .018 * k; wet(horn(h(sx * (.027 + .002 * k), lips(z) + .009, z), A3(0, -1, 0), A3(0, 0, -1), HS * .010, HS * .0062, 5, 2), HEAD, IVORY); wet(horn(h(sx * (.024 + .002 * k), lips(z) - .012, z - .009), A3(0, 1, 0), A3(0, 0, -1), HS * .008, HS * .0058, 5, 2), HEAD, IVORY, 1)
HORN = lin("#2a211d")
for s in "lr":
    m = A3(1 if s == "l" else -1, 1, 1); palm = unit(np.cross(J[f"index_01_{s}"] - J[f"hand_{s}"], J[f"pinky_01_{s}"] - J[f"hand_{s}"])) * m[0]
    if palm @ (J[f"index_03_{s}"] - J[f"index_01_{s}"] - (J[f"index_02_{s}"] - J[f"index_01_{s}"]) * 2) < 0: palm = -palm
    for f in ("thumb", "index", "middle", "ring", "pinky"):
        b, a = J[f"{f}_03_{s}"], J[f"{f}_02_{s}"]; d = unit(b - a); mine = HP[HW[:, BI[f"{f}_03_{s}"]] > .5]; end = ((mine - b) @ d).max(); mid = mine.mean(0)
        inn = palm if f != "thumb" else unit(np.cross(d, A3(0, 1, 0)) * m[0]) * 1.0; inn = unit(inn - d * (inn @ d))
        tip = b + d * (end - .012) - inn * .001 + (mid - b - d * ((mid - b) @ d)) * .6
        P, T, uv, N, t = horn(tip, d, inn, .036 if f != "pinky" else .030, .0078, 6, 4); wet((P, T, uv, N), {f"{f}_03_{s}": 1}, HORN * (1 + 1.6 * t[:, None] ** 2))
        c = b + d * end * .42 + inn * .0085 + (mid - b - d * ((mid - b) @ d)); wet(globe(c, (.0085, .0125, .0045), 8, 6, (np.cross(d, inn), d, inn)), {f"{f}_03_{s}": 1}, lin("#1d1614"))
    c = (J[f"index_01_{s}"] + J[f"pinky_01_{s}"] + J[f"hand_{s}"]) / 3; d = unit(J[f"middle_01_{s}"] - J[f"hand_{s}"]); q = np.cross(d, palm); flat = HP[(np.linalg.norm(HP - c, axis=1) < .035)]; lift = ((flat - c) @ palm).max()
    wet(globe(c + palm * (lift - .006) + d * .012, (.036, .026, .010), 12, 8, (q, d, palm)), {f"hand_{s}": 1}, lin("#1d1614"))
    b = J[f"ball_l"] * m
    for i in range(5):
        c = b + A3(m[0] * (.010 + (i - 2) * .041), .030, .088 - .010 * abs(i - 1.6) ** 1.5 + .030); P, T, uv, N, t = horn(c, A3(m[0] * (i - 2) * .06, .12, 1), A3(0, -1, 0), .046, .0098, 7, 5); wet((P, T, uv, N), {f"ball_{s}": 1}, HORN * (1 + 1.6 * t[:, None] ** 2))
    # eyes: the iris lies in the picture around the pole that looks forwards
    e = h(m[0] * EYE[0], EYE[1], EYE[2]); look = unit(A3(m[0] * .22, .02, 1)); r = np.cross(A3(0, 1, 0), look); r = unit(r); P, T, uv, N = globe(e, (HS * ER,) * 3, 16, 10, (r, np.cross(look, r), look))
    a, b = uv[:, 0] * 2 * math.pi, uv[:, 1] / .5; EYES.add(P, T, np.stack([.5 + .48 * np.sin(a) * b.clip(0, 1), .5 + .48 * np.cos(a) * b.clip(0, 1)], 1), HEAD, (1, 1, 1), N)
print("Nass", sum(len(t) for t in WET.T))

# ---------------------------------------------------------------- pelt: colour, lids, direction of the hair
STEEL = bvh((np.concatenate(ARM.P), np.concatenate([t for t in ARM.T])))
NOSE = h(0, .06, .29)
def flow(P, N, W):
    """The way hair lies: down the limbs, away from the nose."""
    d = np.zeros_like(P); bw = lambda *n: sum(W[:, BI[k]] for k in n)[:, None]
    for s in "lr":
        for a, b, e in (("upperarm", "lowerarm", 0), ("lowerarm", "hand", 0), ("thigh", "calf", 0), ("calf", "foot", 0), ("foot", "ball", 0)): d += bw(f"{a}_{s}") * unit(J[f"{b}_{s}"] - J[f"{a}_{s}"])
        d += sum(W[:, BI[n]] for n in BONES if n.endswith("_" + s) and n.split("_")[0] in ("hand", "thumb", "index", "middle", "ring", "pinky"))[:, None] * unit(J[f"middle_02_{s}"] - J[f"hand_{s}"]) + bw(f"ball_{s}") * A3(0, -.1, 1) + bw(f"clavicle_{s}") * A3((1 if s == "l" else -1) * .6, -.8, 0)
    away = unit(P - NOSE) * A3(1, .55, 1) + A3(0, -.38, 0); d += bw("head") * unit(away) + bw("neck_01") * A3(0, -.9, -.12) + bw("pelvis", "spine_01", "spine_02", "spine_03") * A3(0, -1, 0)
    d += .5 * np.sign(P[:, :1]) * A3(1, 0, 0) * bw("spine_03") * .4
    return unit(d - N * (d * N).sum(1, keepdims=True))
BROWN, DARK, TAN, GOLD = lin("#b2763f"), lin("#7a4d2b"), lin("#ecc58c"), lin("#d59c58")
def tint(P, N, W, open_=None):
    q = (P - H) / HS; c = np.tile(BROWN, (len(P), 1)); mix = lambda a, k: c * (1 - k[:, None]) + a * k[:, None]
    limbs = sum(W[:, BI[f"{b}_{s}"]] for b in ("foot", "ball", "hand") for s in "lr") + .6 * sum(W[:, BI[f"{b}_{s}"]] for b in ("calf", "lowerarm") for s in "lr"); on = W[:, BI["head"]]
    c = mix(DARK, np.clip(limbs, 0, .92)); c = mix(GOLD, .75 * ss(.3, .9, N[:, 1]) * (1 - np.clip(limbs, 0, 1))); c = mix(GOLD, .55 * ss(-.05, -.2, P[:, 2] - SP3[2]) * ss(SP3[1] - .1, NECK[1], P[:, 1]))
    c = mix(TAN, .85 * ss(SP3[1] - .05, SP3[1] + .1, P[:, 1]) * ss(.02, .10, P[:, 2] - SP3[2]) * ss(.26, .10, np.abs(P[:, 0])) * (1 - on)); c = mix(TAN, .45 * ss(PEL[1] - .05, PEL[1] + .08, P[:, 1]) * ss(.04, .14, P[:, 2] - SP3[2]) * ss(.20, .05, np.abs(P[:, 0])) * (1 - on))
    c = mix(TAN, .95 * on * ss(.115, .175, q[:, 2]) * ss(.125, .095, q[:, 1])); c = mix(TAN, .7 * on * ss(-.0, -.04, q[:, 1]) * ss(.0, .1, q[:, 2]))
    ring = np.exp(-(((np.abs(q[:, 0]) - EYE[0]) / .026) ** 2 + ((q[:, 1] - EYE[1]) / .021) ** 2 + ((q[:, 2] - EYE[2] - .01) / .03) ** 2)); c = mix(lin("#2c1a10"), .92 * np.clip(ring * 1.5, 0, 1) * on)
    lip = np.exp(-((q[:, 1] - lips(q[:, 2])) / .0065) ** 2) * ss(CORNER - .012, CORNER + .01, q[:, 2]) * (np.abs(q[:, 0]) < .066); c = mix(lin("#170e0c"), .95 * np.clip(lip * 1.6, 0, 1) * on)
    inside = on * (np.abs(q[:, 0]) < .036) * ss(.030, .022, np.abs(q[:, 1] + .004)) * (q[:, 2] > .08) * (q[:, 2] < .205) * (0 if open_ is None else ss(.45, .30, open_)); c = mix(lin("#4a1518"), inside * .9)
    ear = np.exp(-(((np.abs(q[:, 0]) - EAR[0]) / .026) ** 2 + ((q[:, 1] - EAR[1]) / .026) ** 2 + ((q[:, 2] - EAR[2] - .012) / .018) ** 2)); c = mix(lin("#6b4630"), ear * .8 * on)
    return c * (1 + .10 * np.sin(P[:, :1] * 23 + 3 * np.sin(P[:, 1:2] * 17)) * np.sin(P[:, 1:2] * 19 + P[:, 2:3] * 13))
def uvs(P, T, W, tile=.27):
    """Hair runs along v. Every limb is unrolled around its own axis."""
    C = P[T]; m = C.mean(1); w = W[T].mean(1); s = lambda *n: sum(w[:, BI[k]] for k in n); fing = [n for n in BONES if n.split("_")[0] in ("hand", "thumb", "index", "middle", "ring", "pinky")]
    share = np.stack([s("pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "clavicle_l", "clavicle_r"), s("upperarm_l", "lowerarm_l"), s("upperarm_r", "lowerarm_r"), s("thigh_l", "calf_l"), s("thigh_r", "calf_r"), s("head"), s("foot_l", "ball_l"), s("foot_r", "ball_r"), s(*[n for n in fing if n[-1] == "l"]), s(*[n for n in fing if n[-1] == "r"])], 1); zone = share.argmax(1); out = np.zeros((len(T), 3, 2))
    for z in range(10):
        k = zone == z
        if not k.any(): continue
        c = C[k]; side = "l" if z in (1, 3, 6, 8) else "r"
        if z == 0: o, d, u, reps = A3(0, NECK[1], SP3[2]), A3(0, -1, 0), A3(0, 0, -1), 5
        elif z in (1, 2): o = J[f"upperarm_{side}"]; d = unit(J[f"hand_{side}"] - o); u = A3(0, -1, 0); reps = 2
        elif z in (3, 4): o = J[f"thigh_{side}"]; d = unit(J[f"foot_{side}"] - o); u = A3(-1 if side == "l" else 1, 0, 0); reps = 3
        elif z == 5: o, d, u, reps = H + A3(0, HS * .06, 0), A3(0, 0, -1), A3(0, -1, 0), 4
        elif z in (6, 7): o = J[f"foot_{side}"] - A3(0, .03, 0); d = A3(0, 0, 1); u = A3(0, -1, 0); reps = 2
        else: o = J[f"hand_{side}"]; d = unit(J[f"middle_01_{side}"] - o); u = A3(0, 0, 1); reps = 1
        u = unit(u - d * (u @ d)); v = np.cross(d, u); q = c - o; along = q @ d; a = np.arctan2(q @ v, q @ u); r = np.hypot(q @ v, q @ u); a = a[:, :1] + (a - a[:, :1] + math.pi) % (2 * math.pi) - math.pi
        out[k, :, 0] = a / (2 * math.pi) * reps; out[k, :, 1] = (np.linalg.norm(c - NOSE, axis=2) if z == 5 else along + (r * .9 if z == 0 else 0)) / tile
    return out
def shade(P, N, scene, rays=20, far=.22):
    """How open every point lies: hits of a few rays, near ones count more."""
    q = R.normal(size=(rays, 3)); q = unit(q); out = np.zeros(len(P))
    for i, (p, n) in enumerate(zip(P, N)):
        k = 0; o = Vector(p + n * .006)
        for d in q:
            hit = scene.ray_cast(o, Vector(unit(d + n * 1.05)), far)
            if hit[0] is not None: k += 1 - hit[3] / far
        out[i] = 1 - k / rays
    return out

PELT = Part()
# below the armour the pelt gives way, so that nothing comes through a plate when the body bends
JAW = jaw(PP); PP = opened(PP, -1.5, JAW); PN = normals(PP, PT); cover = np.zeros(len(PP))
for i, (p, n) in enumerate(zip(PP, PN)):
    hit = STEEL.ray_cast(Vector(p - n * .012), Vector(n), .07); cover[i] = hit[0] is not None
near = cover.copy()
for _ in range(2):
    lo = near.copy(); np.minimum.at(lo, edge[:, 0], near[edge[:, 1]]); np.minimum.at(lo, edge[:, 1], near[edge[:, 0]]); near = .5 * near + .5 * lo
PP2 = PP - PN * (.014 * near)[:, None]; HN = normals(HP, HT); ALL = bvh((PP2, PT), (HP, HT), (np.concatenate(ARM.P), np.concatenate(ARM.T)))
AO = shade(PP2, PN, ALL); HA = shade(HP, HN, ALL)
col = tint(PP, PN, PW, AO) * (.28 + .72 * AO ** 1.2)[:, None]
PELT.add(PP2, PT, uvs(PP, PT, PW), PW, col, PN, keys(PP2, JAW))
PELT.add(HP, HT, uvs(HP, HT, HW), HW, tint(HP, HN, HW) * (.3 + .7 * HA)[:, None], HN)
# lids: part of a globe a little larger than the eye; (upper edge, lower edge) in degrees at the inner and the outer corner
LID = {None: ((13, 24), (-27, -22)), "angry": ((-2, 18), (-20, -16)), "pain": ((2, 2), (-8, -8)), "smile": ((16, 22), (-12, -6)), "blink": ((-13, -13), (-15, -15)), "open": ((20, 30), (-28, -24))}
for sx in (1, -1):
    e = h(sx * EYE[0], EYE[1], EYE[2]); a = np.linspace(-1.45, 1.45, 13); t = np.linspace(0, 1, 6)
    def lid(which, up):
        i, o = LID[which][0 if up else 1]; end = math.radians(120 if up else -120); f = (np.sin(a) * sx + 1) / 2; b0 = np.radians(i + (o - i) * f) * np.cos(a) ** .5 + .0; b = b0[None] + (end - b0[None]) * t[:, None]; r = HS * ER * (1.09 + .10 * np.sin(t * math.pi)[:, None] - .035 * (t[:, None] == 0))
        x, y, z = np.cos(b) * np.sin(a)[None], np.sin(b), np.cos(b) * np.cos(a)[None]; return np.stack([e[0] + r * x, e[1] + r * y, e[2] + r * z], -1).reshape(-1, 3)
    for up in (True, False):
        P = lid(None, up); m = len(a); i = (np.arange(5)[:, None] * m + np.arange(m - 1)[None]).ravel(); T = np.concatenate([np.stack([i, i + 1, i + m + 1], 1), np.stack([i, i + m + 1, i + m], 1)]); N = normals(P, T)
        if (N * (P - e)).sum() < 0: T, N = T[:, ::-1], -N
        PELT.add(P, T, np.stack([np.tile(a, 6) * .02, np.repeat(t, m) * .06], 1), HEAD, lin("#6a4526"), N, {k: lid(k, up) for k in LID if k})
print("Pelz fertig", sum(len(t) for t in PELT.T))

# ---------------------------------------------------------------- tabard in the colours of the city
CLOTH = Part(); BODY = bvh((PP, PT)); cw = 9; ch = 14
for back in (0, 1):
    z = -1 if back else 1; yt, yb = PEL[1] + .045, KNEE[1] + (.0 if back else .05); U, V = np.meshgrid(np.linspace(-1, 1, cw + 1), np.linspace(0, 1, ch + 1)); half = .10 + .022 * V + .012 * back
    X_ = U * half; Y_ = yt + (yb - yt) * V - .045 * (1 - np.abs(U)) * ss(.75, 1, V) + .006 * np.sin(U * 21 + back) * V ** 6; Z_ = np.zeros_like(X_)
    for i in np.ndindex(X_.shape):
        hit = BODY.ray_cast(Vector((X_[i], Y_[i], z * .6)), Vector((0, 0, -z)), 1.0); Z_[i] = z * hit[0].z if hit[0] is not None else -9
    Z_ = np.maximum.accumulate(np.where(Z_ < -5, -9, Z_), 0); Z_[Z_ < -5] = Z_[Z_ > -5].min(); Z_ = np.maximum(Z_, Z_.mean(1, keepdims=True)); Z_ = blur(Z_, 3, False)
    Z_ += .020 + .016 * V + .007 * np.sin(U * 5.2 + 1.1 * back) * ss(.05, .5, V) + .004 * np.sin(U * 11 + V * 3) * V
    P = np.stack([X_, Y_, z * Z_], -1).reshape(-1, 3); m = cw + 1; i = (np.arange(ch)[:, None] * m + np.arange(cw)[None]).ravel(); T = np.concatenate([np.stack([i, i + 1, i + m + 1], 1), np.stack([i, i + m + 1, i + m], 1)]); N = normals(P, T)
    if N[:, 2].mean() * z < 0: T, N = T[:, ::-1], -N
    v = V.ravel(); leg = .42 * ss(.12, .8, v); left = ss(-.09, .09, P[:, 0]); W = np.zeros((len(P), len(BONES))); W[:, BI["pelvis"]] = 1 - leg; W[:, BI["thigh_l"]] = leg * left; W[:, BI["thigh_r"]] = leg * (1 - left)
    CLOTH.add(P, T, np.stack([U.ravel() * .5 + .5, 1 - v], 1), W, .55 + .45 * ss(0, .12, v)[:, None], N, None, np.clip((v - .10) / .9, 0, 1) ** 1.3)

# ---------------------------------------------------------------- tufts
FUR = Part(); CELLS = 4
def tufts(P, T, W, colour, light, want, scale=1.0, hang=None):
    """Cards of hair, rooted in the pelt, lying along it and lifting towards their tips."""
    n0 = normals(P, T); area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1); many = int(want * 9); f = R.choice(len(T), many, p=area / area.sum()); b = R.random((many, 2)); b = np.where(b.sum(1, keepdims=True) > 1, 1 - b, b); b = np.column_stack([1 - b.sum(1), b])
    mix = lambda A: (A[T[f]] * b[:, :, None]).sum(1)
    p, n, w, c, l = mix(P), unit(mix(n0)), mix(W), mix(colour), (light[T[f]] * b).sum(1); d = flow(p, n, w); q = (p - H) / HS; on = w[:, BI["head"]]; bw = lambda *k: sum(w[:, BI[j]] for j in k)
    long = np.full(many, .062) + .012 * bw("neck_01") + .008 * bw("spine_03", "clavicle_l", "clavicle_r") - .020 * bw("hand_l", "hand_r") - .026 * bw("foot_l", "foot_r", "ball_l", "ball_r") + .004 * bw("calf_l", "calf_r")
    cheek = ss(.10, .02, q[:, 2]) * ss(.12, .03, q[:, 1]); ear = q[:, 1] > .155; long = np.where(on > .6, .020 + .050 * cheek + .026 * ss(.06, -.06, q[:, 2]) * ~ear - .002 * ear, long)
    long *= (.8 + .45 * R.random(many)) * scale
    bare = (on > .6) & ((q[:, 2] > .150 - .03 * R.random(many)) & (q[:, 1] > lips(q[:, 2]) - .012) | (np.hypot((np.abs(q[:, 0]) - EYE[0]) / .034, (q[:, 1] - EYE[1]) / .030) < 1) & (q[:, 2] > .05) | (np.abs(q[:, 1] - lips(q[:, 2])) < .010) & (q[:, 2] > CORNER - .015) | (q[:, 2] > .19) & (q[:, 1] > -.03))
    bare |= p[:, 1] < .035; bare |= bw(*[n_ for n_ in BONES if n_.split("_")[0] in ("thumb", "index", "middle", "ring", "pinky")]) > .35
    room = .30 * long + .004; got, grid, cell = [], {}, .03
    for i in range(many):
        if bare[i]: continue
        k = tuple((p[i] / cell).astype(int)); ok = True
        for a in range(-1, 2):
            for e in range(-1, 2):
                for g_ in range(-1, 2):
                    for j in grid.get((k[0] + a, k[1] + e, k[2] + g_), ()):
                        if ((p[i] - p[j]) ** 2).sum() < room[i] ** 2: ok = False; break
        if not ok or STEEL.ray_cast(Vector(p[i] - n[i] * .012), Vector(n[i]), .075)[0] is not None: continue
        rise = .30 + .16 * R.random(); g1 = unit(d[i] * math.cos(rise) + n[i] * math.sin(rise)); hit = STEEL.ray_cast(Vector(p[i]), Vector(g1), long[i] * 1.05)
        if hit[0] is not None: long[i] = hit[3] * .9
        if long[i] < .016: continue
        grid.setdefault(k, []).append(i); got.append(i)
        if len(got) >= want: break
    g_ = np.array(got); p, n, d, w, c, l, long = p[g_], n[g_], d[g_], w[g_], c[g_], l[g_], long[g_]; k = len(g_)
    twist = R.normal(0, .22, k)[:, None]; side = np.cross(n, d); d = unit(d + side * twist); side = np.cross(n, d); rise = (.26 + .20 * R.random(k))[:, None]; wide = (long * .19 + .0055)[:, None]; L = long[:, None]
    rows = [(p - n * .004 - d * L * .06, .80), (p + d * L * .50 + n * L * .50 * np.tan(rise), 1.0), (p + d * L * .98 + n * L * (.62 * np.tan(rise)), .82)]
    Q = np.stack([r + side * wide * s * e for r, s in rows for e in (-1, 1)], 1); cell = R.integers(0, CELLS, k)[:, None]; flip = R.random(k)[:, None] < .5; e = np.array([0, 1, 0, 1, 0, 1])[None]; e = np.where(flip, 1 - e, e)
    uv = np.stack([(cell + .03 + .94 * e) / CELLS, (np.array([0, 0, .52, .52, 1, 1])[None] * .975 + .010 + R.integers(0, 2, k)[:, None]) / 2], -1)
    N = unit(n[:, None] + side[:, None] * (np.array([-1, 1] * 3)[None, :, None] * .38) + d[:, None] * np.array([0, 0, .1, .1, .22, .22])[None, :, None])
    o = np.arange(k)[:, None] * 6; T2 = np.concatenate([o + np.array([t]) for t in ((0, 3, 1), (0, 2, 3), (2, 5, 3), (2, 4, 5))])
    tone = (.88 + .30 * R.random(k))[:, None] * np.array([.62, .62, .95, .95, 1.12, 1.12])[None]; C = c[:, None] * (tone * (.35 + .65 * l)[:, None])[..., None]
    P6 = Q.reshape(-1, 3); face_ = np.repeat(w[:, BI["head"]] > .3, 6); root = np.repeat(p, 6, 0); mv = keys(root, None if hang is None else np.repeat((hang[T[f]] * b).sum(1)[g_], 6)); FUR.add(P6, T2, uv.reshape(-1, 2), np.repeat(w, 6, 0), C.reshape(-1, 3), N.reshape(-1, 3), {a: P6 + (b_ - root) for a, b_ in mv.items()})
    print("Buesche", k)
tufts(PP, PT, PW, tint(PP, PN, PW), AO, 4650, hang=JAW); tufts(HP, HT, HW, tint(HP, HN, HW), HA, 160, .8)

# ---------------------------------------------------------------- pictures, first line at the bottom
def noise(h_, w_, cells, seed):
    r = np.random.default_rng(seed); g_ = r.random((cells[0], cells[1])); y = np.linspace(0, cells[0], h_, endpoint=False); x = np.linspace(0, cells[1], w_, endpoint=False); i, j = y.astype(int), x.astype(int); a, b = ss(0, 1, y - i)[:, None], ss(0, 1, x - j)[None]
    q = lambda u, v: g_[np.ix_((i + u) % cells[0], (j + v) % cells[1])]; return (q(0, 0) * (1 - b) + q(0, 1) * b) * (1 - a) + (q(1, 0) * (1 - b) + q(1, 1) * b) * a
def strands(h_, w_, root, tip, bend, wide, z0, wrap, n):
    """Paints hairs and keeps the uppermost: number of the hair, place along it, place across it."""
    m = len(root); t = np.linspace(0, 1, n)[None, :, None]; dr = tip - root; L = np.linalg.norm(dr, axis=1, keepdims=True); perp = np.stack([-dr[:, 1], dr[:, 0]], 1) / np.maximum(L, 1e-6); best = np.full(h_ * w_, -1, np.int64); across = 7
    js = np.linspace(-1, 1, across)
    for a in range(0, m, 2000):
        s_ = slice(a, a + 2000); c = root[s_, None] + dr[s_, None] * t + perp[s_, None] * (bend[s_, None, None] * np.sin(t * math.pi)); w = np.maximum(wide[s_, None] * (1 - t[..., 0]) ** .55, .45)
        for k, j in enumerate(js):
            q = np.floor(c + perp[s_, None] * (w * j)[..., None]).astype(int); x, y = q[..., 0], q[..., 1]
            if wrap: x %= w_; y %= h_; ok = np.ones(x.shape, bool)
            else: ok = (x >= 0) & (x < w_) & (y >= 0) & (y < h_)
            z = np.clip(z0[s_, None] + .55 * t[..., 0] - .10 * j * j, 0, 3.99); code = (z * 2 ** 18).astype(np.int64) << 40 | (np.arange(m)[s_, None].astype(np.int64) << 20) | (np.round(t[..., 0] * 1000).astype(np.int64) << 4) | k
            np.maximum.at(best, (y * w_ + x)[ok], np.broadcast_to(code, x.shape)[ok])
    hit = best >= 0; best = np.maximum(best, 0); ident = best >> 20 & 0xFFFFF; along = (best >> 4 & 0xFFFF) / 1000; ac = js[np.clip(best & 15, 0, across - 1)]; return hit.reshape(h_, w_), ident.reshape(h_, w_), along.reshape(h_, w_), ac.reshape(h_, w_), dr / np.maximum(L, 1e-6), perp
def hair_picture(h_, w_, clumps, per, long, spread, wrap, seed, bed):
    r = np.random.default_rng(seed); c = clumps; m = len(c) * per; k = np.repeat(np.arange(len(c)), per); a = r.normal(0, 1, m).clip(-2, 2); lean = np.repeat(r.normal(0, .16, len(c)), per); L = long * (.75 + .5 * np.repeat(r.random(len(c)), per)) * (.7 + .3 * r.random(m))
    root = np.stack([c[k, 0] + a * spread, c[k, 1] + r.random(m) * long * .25], 1); tip = np.stack([c[k, 0] + lean * L + a * spread * .22 + r.normal(0, spread * .12, m), c[k, 1] + L], 1)
    hit, i, t, x, d, perp = strands(h_, w_, root, tip, r.normal(0, long * .022, m) + a * spread * .3, r.uniform(1.3, 2.6, m) * w_ / 1024 * bed["wide"], np.repeat(r.random(len(c)) * 1.6, per) + r.random(m) * .35, wrap, int(long * .75) + 8)
    tone = (.80 + .34 * r.random(m))[i]; v = (.26 + .74 * t ** .85) * tone * (1 - .22 * x * x); pale = np.array([1.0, .93, .80]); deep = np.array([.80, .62, .46]); rgb = v[..., None] * (deep + (pale - deep) * t[..., None] ** .8); rgb = np.where(hit[..., None], rgb, bed["base"])
    q = a[i] / 2; nx = perp[i][..., 0] * (x * .55 + q * .42) + d[i][..., 0] * .10; ny = perp[i][..., 1] * (x * .55 + q * .42) + d[i][..., 1] * .12; nx, ny = np.where(hit, nx, 0), np.where(hit, ny, 0); nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, .15, 1)); N = unit(np.stack([nx, ny, nz], -1)); rough = np.where(hit, .78 - .30 * t * tone, .9)
    return rgb, N, rough, hit
def picture(name, rgb, alpha=None, srgb=True):
    h_, w_ = rgb.shape[:2]; im = bpy.data.images.new(name, w_, h_, alpha=alpha is not None); im.colorspace_settings.name = "sRGB" if srgb else "Non-Color"; a = np.ones((h_, w_, 4), np.float32); c = np.clip(rgb, 0, 1)
    a[..., :3] = np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055) if srgb else c
    if alpha is not None: a[..., 3] = alpha
    im.pixels.foreach_set(a.ravel()); im.filepath_raw = f"{DIR}/tex/{name}.png"; im.file_format = "PNG"; im.save(); return im
os.makedirs(f"{DIR}/tex", exist_ok=True); orm = lambda rough, metal: np.stack([np.ones_like(rough), rough, np.broadcast_to(metal, rough.shape)], -1)
S_ = 1024; cl = np.stack([R.random(1100) * S_, R.random(1100) * S_], 1)
rgb, N, rough, _ = hair_picture(S_, S_, cl, 26, 205, 17, True, 3, {"base": np.array([.10, .07, .05]), "wide": 1.0}); IM = {"pelt": (picture("pelz_farbe", rgb), picture("pelz_normal", N * .5 + .5, srgb=False), picture("pelz_orm", orm(rough, 0), srgb=False))}
cw_ = S_ // CELLS; r = np.random.default_rng(5); half = []
for row in range(2):
    cl = np.concatenate([np.stack([cw_ * (i + .5) + np.linspace(-.27, .27, 7) * cw_ + r.normal(0, cw_ * .03, 7), -40 + r.random(7) * 80], 1) for i in range(CELLS)])
    half.append(hair_picture(512, S_, cl, 20, 440, cw_ * .066, False, 9 + row, {"base": np.array([.55, .42, .29]), "wide": 2.1}))
rgb, N, hit = (np.concatenate([q[k] for q in half]) for k in (0, 1, 3)); IM["fur"] = (picture("busch_farbe", rgb, hit.astype(float)), picture("busch_normal", N * .5 + .5, srgb=False), None)

# steel: every plate has a field of its own in the picture, drawn in metres
A = {"c": np.zeros((ATLAS, ATLAS, 3)), "n": np.tile([.5, .5, 1.0], (ATLAS, ATLAS, 1)), "r": np.full((ATLAS, ATLAS), .5), "m": np.ones((ATLAS, ATLAS)), "e": np.zeros((ATLAS, ATLAS, 3))}
def way(x, y, pts):
    d = np.full(x.shape, 9.0)
    for (ax, ay), (bx, by) in zip(pts, pts[1:]): vx, vy = bx - ax, by - ay; t = np.clip(((x - ax) * vx + (y - ay) * vy) / max(vx * vx + vy * vy, 1e-12), 0, 1); d = np.minimum(d, np.hypot(x - ax - vx * t, y - ay - vy * t))
    return d
def steel(rect, wm, hm, seams=(), glow=(), bolts=(), loop=False, seed=0, base="#9097a3", trim=.013, ring=None):
    x0, y0, w, h_ = RECT[rect]; u, v = (np.arange(w) + .5) / w, (np.arange(h_) + .5) / h_; x, y = np.meshgrid(u * wm, v * hm); f = lambda pts: [(a * wm, b * hm) for a, b in pts]
    e = np.minimum(y, hm - y) if loop else np.minimum(np.minimum(x, wm - x), np.minimum(y, hm - y)); e = ring(x, y) if ring else e
    big, mid, fine = noise(h_, w, (4, 4), seed), noise(h_, w, (18, 18), seed + 1), noise(h_, w, (90, 90), seed + 2); hgt = .0016 * ss(trim, trim - .0025, e); wear = ss(.0065, .0, e + .006 * (mid - .45)); dirt = ss(.006, 0, np.abs(e - trim - .002)) * .6; em = np.zeros_like(x)
    for q in seams: d = way(x, y, f(q)); hgt -= .0020 * ss(.0030, .0008, d); wear = np.maximum(wear, .75 * ss(.0055, .003, d) * ss(.0022, .003, d) * (mid > .4)); dirt = np.maximum(dirt, ss(.004, .001, d))
    for q in glow: d = way(x, y, f(q)); hgt -= .0032 * ss(.0060, .0032, d); em = np.maximum(em, ss(.0036, .0016, d)); wear = np.maximum(wear, .85 * ss(.0085, .006, d) * ss(.0045, .006, d) * (mid > .35)); dirt = np.maximum(dirt, .7 * ss(.007, .003, d))
    for a, b in bolts: d = np.hypot(x - a * wm, y - b * hm); hgt += .0018 * np.sqrt(np.clip(1 - (d / .0052) ** 2, 0, 1)); dirt = np.maximum(dirt, .8 * ss(.0075, .0055, d) * (d > .0052)); wear = np.maximum(wear, .8 * ss(.003, .0, d))
    g_ = np.random.default_rng(seed + 9); scr = np.zeros_like(x)
    for _ in range(46): ax, ay, t, l = g_.random() * wm, g_.random() * hm, g_.normal(.5, .7), g_.random() * .05 + .01; d = way(x, y, [(ax, ay), (ax + math.cos(t) * l, ay + math.sin(t) * l)]); scr = np.maximum(scr, ss(.0007, .0001, d) * g_.random())
    hgt -= .0005 * scr; hgt += .0006 * (big - .5) + .00018 * (fine - .5); wear = np.clip(np.maximum(wear * (.55 + .7 * fine), .8 * scr), 0, 1); c = lin(base) * (.75 + .5 * big * .6 + .25 * mid)[..., None]; c = c + (lin("#e6e8ea") - c) * wear[..., None]; grime = np.clip(np.maximum(dirt, .55 * ss(.62, .9, mid * .6 + big * .5)), 0, 1) * (1 - wear); c = c + (lin("#2b2420") - c) * (grime * .8)[..., None]
    px = wm / w; gx, gy = np.gradient(hgt, px * 1.0, axis=1), np.gradient(hgt, hm / h_, axis=0); N = unit(np.stack([-gx, -gy, np.ones_like(gx)], -1)); s_ = (slice(y0, y0 + h_), slice(x0, x0 + w))
    A["c"][s_] = c * (1 - em[..., None]); A["n"][s_] = N * .5 + .5; A["r"][s_] = np.clip(.36 - .13 * wear + .30 * grime + .14 * (mid - .5) + .06 * (fine - .5), .19, .8); A["m"][s_] = np.clip(1 - .55 * grime - em, 0, 1); A["e"][s_] = em[..., None] * np.array([1.0, .032, .010])
sym = lambda *pts: [list(pts), [(1 - a, b) for a, b in pts]]
steel("breast", .56, .44, [[(.5, .27), (.5, .95)], *sym((.10, .20), (.30, .13), (.5, .07)), *sym((.5, .62), (.30, .70), (.12, .66)), *sym((.27, .13), (.31, .34))], [[(.05, .44), (.34, .37), (.5, .25), (.66, .37), (.95, .44)], *sym((.24, .97), (.30, .80), (.22, .70))], [(a, b) for a in (.07, .93) for b in (.12, .3, .56, .72)] + [(.40, .90), (.60, .90), (.42, .16), (.58, .16)], seed=11)
steel("spine", .30, .14, [[(.18, .30), (.5, .16), (.82, .30)]], [[(.10, .80), (.5, .74), (.90, .80)], [(.5, .32), (.5, .56)]], [(.12, .45), (.88, .45), (.30, .5), (.70, .5)], seed=21)
steel("lame", .42, .20, [[(.06, .30), (.94, .30)]], [[(.05, .87), (.95, .87)]], [(a, .14) for a in (.08, .29, .5, .71, .92)] + [(.06, .6), (.94, .6)], seed=31)
steel("bracer", .44, .20, [[(0, .24), (1, .24)], [(0, .78), (1, .78)], [(.25, .24), (.25, .78)], [(.75, .24), (.75, .78)]], [[(0, .55), (.40, .55), (.45, .40), (.55, .40), (.60, .55), (1, .55)]], [(a, .15) for a in np.arange(.05, 1, .1)] + [(a, .88) for a in np.arange(.05, 1, .1)], loop=True, seed=41)
steel("belt", 1.35, .085, [[(0, .22), (1, .22)], [(0, .78), (1, .78)]] + [[(a, .22), (a, .78)] for a in np.arange(.05, 1, .1)], [[(a - .028, .5), (a + .028, .5)] for a in np.arange(.1, .99, .1)], [(a, .36) for a in np.arange(.05, 1, .1)] + [(a, .64) for a in np.arange(.05, 1, .1)], loop=True, seed=51, trim=.009)
steel("strap", .62, .055, [[(0, .5), (1, .5)]], [], [(a, .5) for a in np.arange(.08, 1, .12)], seed=61, base="#7d746c", trim=.008)
steel("buckle", .126, .126, seed=71, ring=lambda x, y: .063 - np.hypot(x - .063, y - .063), trim=.010, base="#70767f")
x0, y0, w, h_ = RECT["buckle"]; yy, xx = np.mgrid[0:h_, 0:w]; d = np.abs(np.hypot(xx / w - .5, yy / h_ - .5) - .385); A["e"][y0:y0 + h_, x0:x0 + w] = ss(.022, .010, d)[..., None] * np.array([1.0, .032, .010])
x0, y0, w, h_ = RECT["gold"]; q = noise(h_, w, (12, 12), 81); A["c"][y0:y0 + h_, x0:x0 + w] = lin("#e0aa4a") * (.75 + .4 * q)[..., None]; A["r"][y0:y0 + h_, x0:x0 + w] = .24 + .2 * q
IM["armor"] = (picture("stahl_farbe", A["c"]), picture("stahl_normal", A["n"], srgb=False), picture("stahl_orm", orm(A["r"], 1) * np.stack([np.ones_like(A["m"]), np.ones_like(A["m"]), A["m"]], -1), srgb=False), picture("stahl_licht", A["e"]))
# cloth: red with white edges, the crown of the city in white
n = 512; v, u = np.mgrid[0:n, 0:n] / n; big, mid, fine = noise(n, n, (5, 5), 91), noise(n, n, (26, 26), 92), noise(n, n, (128, 128), 93); red = lin("#b3140f") * (.55 + .55 * big * .7 + .3 * mid)[..., None]; e = np.minimum(u, 1 - u); white = ss(.055, .065, e) * ss(.115, .105, e); em = lambda x0, x1, y0, y1: (np.abs(u - .5) > x0) & (np.abs(u - .5) < x1) & (v > y0) & (v < y1)
crest = em(-1, .20, .24, .29) | em(-1, .055, .29, .41) | em(.115, .20, .29, .37) | em(-1, .016, .41, .435) | em(.036, .055, .41, .435) | em(.115, .135, .37, .392) | em(.150, .168, .37, .392) | em(.182, .20, .37, .392); door = em(-1, .018, .24, .33); white = np.maximum(white, (crest & ~door).astype(float)) * ss(.12, .42, mid + .3 * fine)
c = red + (lin("#e6dccb") * (.8 + .3 * mid)[..., None] - red) * white[..., None]; c *= (1 - .55 * ss(.16, .0, v) * mid)[..., None]; wv = .5 + .25 * np.sin(u * n * math.pi / 2) + .25 * np.sin(v * n * math.pi / 2); hgt = .35 * wv + 5 * big + 1.6 * mid + .5 * white; gx, gy = np.gradient(hgt, axis=1), np.gradient(hgt, axis=0)
IM["cloth"] = (picture("tuch_farbe", c * (.82 + .18 * wv)[..., None]), picture("tuch_normal", unit(np.stack([-gx * .9, -gy * .9, np.ones_like(gx)], -1)) * .5 + .5, srgb=False), None)
n = 128; yy, xx = (np.mgrid[0:n, 0:n] + .5) / n - .5; r_ = np.hypot(xx, yy) / .5; an = np.arctan2(yy, xx); fib = .7 + .3 * np.sin(an * 23 + 3 * np.sin(an * 7)); iris = lin("#f08a12") * (fib * (1.15 - .5 * ss(.35, .8, r_)))[..., None]; pup = ss(.40, .33, r_); rim = ss(.80, .97, r_); c = iris * (1 - pup)[..., None] * (1 - rim)[..., None] + lin("#1c0d06") * rim[..., None]
IM["eyes"] = (picture("auge_farbe", c + .0), None, None, picture("auge_licht", c * .9))

# ---------------------------------------------------------------- into Blender and out as a file
def make(name, part, kind, rough=.5, metal=0.0, glow=1.0):
    p = finish(part); n, m = len(p.P), len(p.T); me = bpy.data.meshes.new(name); me.vertices.add(n); me.vertices.foreach_set("co", g2b(p.P).astype(np.float32).ravel()); me.loops.add(m * 3); me.loops.foreach_set("vertex_index", p.T.astype(np.int32).ravel()); me.polygons.add(m); me.polygons.foreach_set("loop_start", np.arange(m, dtype=np.int32) * 3); me.update(calc_edges=True)
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", p.UV.astype(np.float32).ravel()); me.color_attributes.new("Farbe", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.clip(p.C, 0, 1).astype(np.float32).ravel())
    if p.S.any(): me.attributes.new("_SWAY", "FLOAT", "POINT").data.foreach_set("value", p.S.astype(np.float32))
    me.shade_smooth(); me.normals_split_custom_set_from_vertices(g2b(p.N).tolist())
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.parent = RIG; o.modifiers.new("Armature", "ARMATURE").object = RIG
    if p.K:
        o.shape_key_add(name="Basis")
        for k in ("angry", "pain", "smile", "blink", "open"): o.shape_key_add(name=k).data.foreach_set("co", g2b(p.K[k]).astype(np.float32).ravel())
    W = p.W; i4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, i4, 1); w4 /= w4.sum(1, keepdims=True); vg = {}
    for i, j, w in zip(np.repeat(np.arange(n), 4).tolist(), i4.ravel().tolist(), w4.ravel().tolist()):
        if w > .004: (vg.get(j) or vg.setdefault(j, o.vertex_groups.new(name=BONES[j]))).add([i], w, "REPLACE")
    mt = bpy.data.materials.new(name[2:]); mt.use_nodes = True; nt = mt.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal; pics = IM.get(kind, (None,) * 4) + (None,) * 4
    def tex(im): t = nt.nodes.new("ShaderNodeTexImage"); t.image = im; return t
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Farbe"
    if pics[0]:
        t = tex(pics[0]); mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs[0].default_value = 1; nt.links.new(t.outputs[0], mx.inputs[6]); nt.links.new(vc.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs["Base Color"])
        if kind == "fur": nt.links.new(t.outputs[1], b.inputs["Alpha"])
    else: nt.links.new(vc.outputs[0], b.inputs["Base Color"])
    if pics[1]: nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(tex(pics[1]).outputs[0], nm.inputs["Color"]); nt.links.new(nm.outputs[0], b.inputs["Normal"])
    if pics[2]: sp = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(tex(pics[2]).outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], b.inputs["Roughness"]); nt.links.new(sp.outputs[2], b.inputs["Metallic"])
    if pics[3]: nt.links.new(tex(pics[3]).outputs[0], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = glow
    me.materials.append(mt); print(f"{name:10s} {m} Dreiecke {n} Punkte"); return o
make("m_pelt", PELT, "pelt"); make("m_x_fur", FUR, "fur", .62); make("m_horn", WET, "", .24); make("m_eyes", EYES, "eyes", .12, glow=.9); make("m_armor", ARM, "armor", glow=3.2); make("m_cloth", CLOTH, "cloth", .86)
RAW = f"{DIR}/baer_raw.glb"
bpy.ops.export_scene.gltf(filepath=RAW, export_format="GLB", export_yup=True, export_extras=True, export_attributes=True, export_animations=False, export_morph=True, export_morph_normal=False, export_image_format="WEBP", export_image_quality=88, export_vertex_color="ACTIVE", export_all_influences=False, export_skins=True)
b = open(RAW, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; js = json.loads(b[20:20 + n])
for m in js["materials"]:
    if m["name"] in ("x_fur", "cloth"): m["doubleSided"] = True
    else: m.pop("doubleSided", None)
    if m["name"] == "x_fur": m["alphaMode"] = "MASK"; m["alphaCutoff"] = .32
    else: m.pop("alphaMode", None)
t = json.dumps(js, separators=(",", ":")).encode(); t += b" " * (-len(t) % 4); rest = b[20 + n:]; open(RAW, "wb").write(struct.pack("<III", 0x46546C67, 2, 20 + len(t) + len(rest)) + struct.pack("<II", len(t), 0x4E4F534A) + t + rest)
print("fertig", RAW, os.path.getsize(RAW) // 1024, "KB", [(m["name"], list(m["primitives"][0]["attributes"])) for m in js["meshes"]])
